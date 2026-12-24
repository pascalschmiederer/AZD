"""Firmware changes of the coordinator and the before/after comparison in the core.

Detection: every changed ``bridge/info`` of the mirror goes through the tracker. A
change of revision, release or type gives one ``firmware_changed`` event with both
versions. The last known version lives in ``azd-firmware.json``, so a restart of AZD
neither repeats an event nor misses an update made while AZD was stopped. An event
that could not be stored before a stop is stored at the next start (same id).

Comparison (``firmware/compare``): only data AZD already has (statistics, events,
ZeroStack history); nothing is sent to Zigbee2MQTT or the coordinator, so there is no
radio traffic. Both commands are ``read``. Contract: docs/API.md, "Firmware comparison".
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from collections.abc import Mapping
from dataclasses import replace
from functools import partial
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError, ApiUnavailableError, command
from ..metrics.compute import merge_aggregates, summarize
from ..model import (
    Certainty,
    DiagnosticEvent,
    EventQuery,
    EventType,
    ModelError,
    ObservationKind,
    Resolution,
    StatsQuery,
)
from ..params import instance_param, int_param, time_param
from ..routing.chains import parse_chain
from ..statefile import load_json, state_path, write_atomic
from ..storage import StorageError
from ..zerostack.history import ZsQuery, combine, merge_values
from .compare import (
    FIGURES,
    MIN_COVERAGE_PCT,
    MIN_EVENTS,
    MIN_REQUESTS,
    MIN_SENT,
    THRESHOLD_PCT,
    SideState,
    compare_figure,
    from_metric,
    limit_by_coverage,
    overall,
    per_day,
    share,
    side,
)
from .tracker import MAX_STATE_BYTES, STATE_FILE, FirmwareChange, FirmwareTracker

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

HOUR_MS = 3_600_000
DAY_MS = 24 * HOUR_MS
#: Length of each compared period.
MIN_SPAN_MS = HOUR_MS
MAX_SPAN_MS = 14 * DAY_MS
#: Up to this length the 5-minute values are read, beyond the hourly ones (as stats).
FIVE_MINUTE_MAX_SPAN_MS = 2 * DAY_MS
#: How long a change found before the history is open waits for it (seconds).
HISTORY_WAIT_S = 120.0
#: Pages read at most per query (statistics buckets and events).
MAX_PAGES = 50
EVENT_PAGE = 1000

#: Events that count as a disturbance of the network ("Netzwerkstabilität"); planned
#: interruptions and AZD's own capture problems are no disturbance.
DISTURBANCE_TYPES = (
    EventType.INFRASTRUCTURE_PROBLEM,
    EventType.MASS_OUTAGE,
    EventType.COMMUNICATION_INTERRUPTED,
    EventType.COORDINATOR_RESET,
    EventType.TRANSPORT_FAILURE,
    EventType.STACK_STATUS,
)


def _version_text(version: Mapping[str, Any]) -> str:
    release, revision = version.get("release"), version.get("revision")
    if release and revision:
        return f"{release} ({revision})"
    return str(release or revision or "unknown")


def is_disturbance(event: DiagnosticEvent) -> bool:
    """Whether an event starts a disturbance (an end phase or an expected reset does not)."""
    details = event.details
    if details.get("phase") == "end":
        return False
    if event.type is EventType.COORDINATOR_RESET and details.get("expected") is True:
        return False
    if event.type is EventType.STACK_STATUS:
        return details.get("status_name") == "network_down"
    return True


class FirmwareService:
    """Tracker, state file, event of a change and the comparison command."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.tracker = FirmwareTracker()
        self._path: Path | None = None
        self._loaded = False
        self._tasks: set[asyncio.Task[None]] = set()
        self._save_lock = asyncio.Lock()

    # -- state file -----------------------------------------------------------------

    async def load(self) -> None:
        """Read ``azd-firmware.json``; store events a stop interrupted."""
        if self._loaded:
            return
        self._loaded = True
        self._path = state_path(self.core.services.storage, STATE_FILE)
        await load_json(self._path, MAX_STATE_BYTES, self.tracker.apply, "firmware state")
        for change in self.tracker.unpublished():
            self._spawn(self._publish(change, notify=True))

    async def _save(self) -> None:
        if self._path is None:
            return
        async with self._save_lock:
            text = json.dumps(self.tracker.to_dict(), sort_keys=True)
            try:
                await asyncio.to_thread(write_atomic, self._path, text)
            except OSError:
                _LOGGER.exception("writing %s failed", self._path)

    async def settle(self) -> None:
        """Wait until every pending write and event is done (tests, export)."""
        while self._tasks:
            await asyncio.gather(*list(self._tasks), return_exceptions=True)

    async def close(self) -> None:
        """Let pending writes finish (the storage closes after this service)."""
        for task in list(self._tasks):
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await asyncio.wait_for(asyncio.shield(task), 5.0)
        for task in list(self._tasks):
            task.cancel()

    def count_instance(self, instance_id: str) -> int:
        entry = self.tracker.instances.get(instance_id)
        return 0 if entry is None else 1 + len(entry.get("changes") or [])

    def instance_ids(self) -> set[str]:
        return set(self.tracker.instances)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the known firmware and changes of a deleted instance and write the file.

        Stopping an instance (also reloading its HA entry) keeps them: a change made
        meanwhile is still detected, and the comparison keeps its history.
        """
        removed = self.tracker.remove_instance(instance_id)
        if removed:
            await self._save()
        return removed

    def _spawn(self, coro: Any) -> None:
        try:
            task = asyncio.get_running_loop().create_task(coro)
        except RuntimeError:
            coro.close()
            return
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    # -- detection --------------------------------------------------------------------

    def on_info(
        self, instance_id: str, info: Mapping[str, Any] | None, release: str | None = None
    ) -> FirmwareChange | None:
        """A changed ``bridge/info`` of the mirror, with the coordinator release the
        mirror keeps apart; returns a detected change."""
        coordinator = (info or {}).get("coordinator")
        if isinstance(coordinator, Mapping):
            coordinator = {**coordinator, "release": release}
        dirty, change = self.tracker.observe(
            instance_id, coordinator, self.core.services.clock.now_ms()
        )
        if change is not None:
            # Written before the event: a crash in between stores the event at the next
            # start instead of reporting the change a second time.
            self._spawn(self._save_then_publish(change))
        elif dirty:
            self._spawn(self._save())
        return change

    async def _save_then_publish(self, change: FirmwareChange) -> None:
        await self._save()
        await self._publish(change, notify=True)

    async def _publish(self, change: FirmwareChange, *, notify: bool) -> None:
        with contextlib.suppress(TimeoutError, RuntimeError):
            await asyncio.wait_for(self.core.storage_ready(), HISTORY_WAIT_S)
        before, after = change.before, change.after
        event = DiagnosticEvent(
            instance_id=change.instance_id,
            type=EventType.FIRMWARE_CHANGED,
            at=change.at,
            certainty=Certainty.OBSERVED,
            summary=(
                f"Coordinator firmware changed from {_version_text(before)} "
                f"to {_version_text(after)}."
            ),
            details={
                "from_type": before.get("type"),
                "from_revision": before.get("revision"),
                "from_release": before.get("release"),
                "to_type": after.get("type"),
                "to_revision": after.get("revision"),
                "to_release": after.get("release"),
            },
            id=change.event_id,
        )
        try:
            # The storage ignores an id it already has, so a repeat after a crash is safe.
            await self.core.services.storage.append_events([event])
        except Exception:
            _LOGGER.exception("firmware change event could not be stored")
            return
        if notify:
            self.core.services.events.publish(event)
        if self.tracker.mark_published(change.instance_id, change.event_id):
            await self._save()

    # -- commands ---------------------------------------------------------------------

    async def cmd_history(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        return {"instance_id": instance_id, **self.tracker.view(instance_id)}

    async def cmd_compare(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        span = int_param(params, "span_ms", MIN_SPAN_MS, MAX_SPAN_MS)
        before_from = time_param(params, "before_from")
        after_from = time_param(params, "after_from")
        now = self.core.services.clock.now_ms()
        if before_from + span > after_from:
            raise ApiInputError("the period before must end before the period after starts")
        if after_from >= now:
            raise ApiInputError("the period after must start in the past")
        if not self.core.storage_is_ready:
            raise ApiUnavailableError("storage is not ready yet")
        caps = self._capabilities(instance_id)
        try:
            before = await self._window(instance_id, before_from, before_from + span, now, caps)
            after = await self._window(instance_id, after_from, after_from + span, now, caps)
        except ModelError as err:
            raise ApiInputError(str(err)) from err
        except StorageError as err:
            raise ApiUnavailableError(str(err)) from err
        figures = [
            compare_figure(spec, before["figures"][spec.key], after["figures"][spec.key])
            for spec in FIGURES
        ]
        return {
            "instance_id": instance_id,
            "span_ms": span,
            "at": now,
            "change": self.tracker.change_between(instance_id, before_from + span - 1, after_from),
            "before": before["period"],
            "after": after["period"],
            "limits": {
                "min_coverage_pct": MIN_COVERAGE_PCT,
                "min_requests": MIN_REQUESTS,
                "min_sent": MIN_SENT,
                "min_events": MIN_EVENTS,
                "threshold_pct": THRESHOLD_PCT,
            },
            "figures": figures,
            "counts": overall(figures),
        }

    def _capabilities(self, instance_id: str) -> dict[str, str]:
        status = next((i for i in self.core.status()["instances"] if i["id"] == instance_id), None)
        return {c["name"]: c["state"] for c in (status or {}).get("capabilities") or []}

    # -- one period -------------------------------------------------------------------

    async def _window(
        self, instance_id: str, start: int, end: int, now: int, caps: Mapping[str, str]
    ) -> dict[str, Any]:
        """Figures of one period; a period reaching into the future ends now."""
        until = min(end, now)
        storage = self.core.services.storage
        result = await storage.query_stats(StatsQuery(instance_id, start, until, summary_only=True))
        summary = await asyncio.to_thread(
            partial(
                summarize,
                result,
                settings=self.core.config.metrics,
                capabilities=caps,
                ingest=None,
                with_devices=False,
            )
        )
        net = summary["network"]
        aligned = max(1, int(result["end"]) - int(result["start"]))
        recorded = int(result.get("recorded_intervals") or 0) * int(result["bucket_ms"] or 0)
        coverage = min(100.0, 100 * recorded / aligned)
        covered_ms = int((until - start) * coverage / 100)

        def merged(kind: str) -> dict[str, Any] | None:
            return merge_aggregates(
                item["summary"] for item in result["series"] if item["kind"] == kind
            )

        figures: dict[str, dict[str, Any]] = {
            "response_median": from_metric(net.get("response_time"), "p50", "n"),
            "response_p95": from_metric(net.get("response_time"), "p95", "n"),
            "unanswered_share": from_metric(net.get("unanswered_requests"), "share", "attempts"),
            "retries_per_request": from_metric(net.get("retries"), "rate", "requests"),
            "report_loss_share": self._report_loss(
                merged("report_sequence"), merged("reports_missed"), caps
            ),
            "rejoins_per_day": self._counted(
                int((merged("join_parent") or {}).get("count") or 0),
                covered_ms,
                caps.get("join_parent"),
                "the collector does not report joins for this adapter",
            ),
        }
        routes, route_note = await self._route_changes(instance_id, start, until)
        if route_note is not None:
            figures["route_changes_per_day"] = side(SideState.INSUFFICIENT, route_note)
        else:
            figures["route_changes_per_day"] = self._counted(
                routes,
                covered_ms,
                caps.get("route_records"),
                "the collector does not report route records for this adapter",
            )
        figures["disturbances_per_day"] = per_day(
            await self._disturbances(instance_id, start, until), covered_ms
        )
        figures.update(await self._zerostack(instance_id, start, until, caps))
        figures = {key: limit_by_coverage(item, coverage) for key, item in figures.items()}
        return {
            "period": {
                "from": start,
                "to": end,
                "until": until,
                "coverage_pct": round(coverage, 1),
                "recorded_ms": covered_ms,
                "complete": bool(result["complete"]) and until == end,
                "gaps": len(result.get("gaps") or []),
            },
            "figures": figures,
        }

    @staticmethod
    def _counted(count: int, covered_ms: int, capability: str | None, why: str) -> dict[str, Any]:
        if count == 0 and capability == "unsupported":
            return side(SideState.NOT_AVAILABLE, why)
        return per_day(count, covered_ms)

    def _report_loss(
        self,
        seq: Mapping[str, Any] | None,
        missed: Mapping[str, Any] | None,
        caps: Mapping[str, str],
    ) -> dict[str, Any]:
        """Lost reports from the numbering of all devices, trusted like ``report_gaps``."""
        values = dict((seq or {}).get("values") or {})
        counted = sum(int(v) for v in values.values())
        ok = int(values.get("ok", 0))
        lost = int((missed or {}).get("sum") or 0)
        settings = self.core.config.metrics
        if not counted:
            if caps.get("sequence") == "unsupported":
                return side(SideState.NOT_AVAILABLE, "the adapter delivers no report numbering")
            return side(SideState.NO_DATA, "no numbered report frame", n=0)
        if counted < settings.reports_min_counted:
            return side(
                SideState.INSUFFICIENT,
                f"too few counted frames ({counted} of {settings.reports_min_counted})",
                n=counted,
            )
        if ok * 100 < settings.reports_min_ok_pct * counted:
            return side(
                SideState.NOT_AVAILABLE,
                "report numbering does not behave like a counter",
                n=counted,
            )
        return share(lost, counted + lost, settings.reports_min_counted, "report frames")

    async def _route_changes(
        self, instance_id: str, start: int, end: int
    ) -> tuple[int, str | None]:
        """Path changes of all devices, counted from the stored route record values.

        Read from the 5-minute values up to two days, beyond from the hourly ones, the
        same for both periods. Several paths inside one interval count as at least one
        change each; a new interval with none of the paths before is one more. That is
        a lower bound, equal in both periods.
        """
        resolution = (
            Resolution.FIVE_MINUTES if end - start <= FIVE_MINUTE_MAX_SPAN_MS else Resolution.HOUR
        )
        query = StatsQuery(
            instance_id, start, end, kind=ObservationKind.ROUTE_RECORD, resolution=resolution
        )
        coordinator = self._coordinator(instance_id)
        storage = self.core.services.storage
        page = await storage.query_stats(query)
        if any(g.get("reason") == "retention" for g in page.get("gaps") or []):
            return 0, "the stored values of this period were deleted (retention)"
        series = list(page["series"])
        pages = 1
        while page.get("next_cursor") and pages < MAX_PAGES:
            page = await storage.query_stats(replace(query, cursor=page["next_cursor"]))
            series.extend(page["series"])
            pages += 1
        if page.get("next_cursor"):
            return 0, "too many route records to count"
        changes = 0
        for item in series:
            previous: set[str] = set()
            for bucket in sorted(item.get("buckets") or [], key=lambda b: int(b["start"])):
                keys = {
                    chain.key
                    for value in (bucket.get("values") or {})
                    if (chain := parse_chain(value, coordinator)) is not None
                }
                if not keys:
                    continue
                changes += len(keys) - 1
                if previous and previous.isdisjoint(keys):
                    changes += 1
                previous = keys
        return changes, None

    def _coordinator(self, instance_id: str) -> str | None:
        info = self.core.bridge_mirror(instance_id).info or {}
        coordinator = info.get("coordinator") or {}
        ieee = coordinator.get("ieee") if isinstance(coordinator, Mapping) else None
        return ieee if isinstance(ieee, str) else None

    async def _disturbances(self, instance_id: str, start: int, end: int) -> int:
        storage = self.core.services.storage
        query = EventQuery(
            instance_id=instance_id,
            types=DISTURBANCE_TYPES,
            start=start,
            end=end,
            limit=EVENT_PAGE,
        )
        count = 0
        for _ in range(MAX_PAGES):
            page = await storage.list_events(query)
            count += sum(1 for event in page.events if is_disturbance(event))
            if not page.next_cursor:
                break
            query = replace(query, cursor=page.next_cursor)
        return count

    async def _zerostack(
        self, instance_id: str, start: int, end: int, caps: Mapping[str, str]
    ) -> dict[str, dict[str, Any]]:
        """MAC retries and missing ACKs of the coordinator's first hop (ZeroStack only)."""
        query = ZsQuery(instance_id, start, end)
        try:
            stored = await self.core.services.storage.query_zerostack(query)
        except StorageError, RuntimeError, NotImplementedError:
            stored = None
        totals: dict[str, int] = {}
        if stored is not None:
            rows = combine(stored, self.core.zerostack.history.open_rows(query), None)
            for row in rows.series:
                merge_values(totals, row.values, instance=False)
        sent = totals.get("sent", 0)
        if not sent:
            if caps.get("zerostack") != "available":
                why = "only with ZeroStack coordinator telemetry"
                return {
                    "mac_retry_share": side(SideState.NOT_AVAILABLE, why),
                    "noack_share": side(SideState.NOT_AVAILABLE, why),
                }
            empty = side(SideState.NO_DATA, "no ZeroStack telemetry in this period", n=0)
            return {"mac_retry_share": empty, "noack_share": dict(empty)}
        retried = totals.get("mac1", 0) + totals.get("mac2", 0) + totals.get("mac3", 0)
        incomplete = stored is not None and stored.purged_before > start
        out = {
            "mac_retry_share": share(retried, sent, MIN_SENT, "sent frames"),
            "noack_share": share(totals.get("noack", 0), sent, MIN_SENT, "sent frames"),
        }
        if incomplete:
            why = "ZeroStack values of this period were deleted (retention)"
            out = {k: side(SideState.INSUFFICIENT, why, n=sent) for k in out}
        return out


def register_firmware_commands(core: Core) -> FirmwareService:
    """Register ``firmware/history`` and ``firmware/compare`` (read, no radio traffic)."""
    service = FirmwareService(core)
    core.api.register_all(
        command(
            "firmware/history",
            "read",
            "Current coordinator firmware and the changes AZD has seen.",
            service.cmd_history,
        ),
        command(
            "firmware/compare",
            "read",
            "Compare two equally long periods before and after a firmware change.",
            service.cmd_compare,
        ),
    )
    return service


__all__ = ["DISTURBANCE_TYPES", "FirmwareService", "is_disturbance", "register_firmware_commands"]
