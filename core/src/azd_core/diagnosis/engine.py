"""Diagnosis engine: device ratings, rating change events, settling time.

Ratings are computed on request from the stored summaries and the profiles in force at
that moment: no rating is stored, so a changed profile changes every
rating at once and stored values stay untouched. Only the rating change events
and failed pairings are stored, as diagnostic events.

Background: every ``evaluate_every_min`` the engine rates each instance over the
default period and reports a change of level (normal, warning, critical) after it held
``hysteresis_evaluations`` evaluations. In replay mode this runs on the replay
clock from the ingest path, so a data set gives the same events everywhere. The
hysteresis state outlives a restart in ``azd-diagnosis.json`` (:mod:`.state`).
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from functools import partial
from typing import TYPE_CHECKING, Any

from ..api import ApiEvent
from ..backend import Feature
from ..metrics.commands import _capabilities, _known_devices, without_devices
from ..metrics.compute import Disturbance, stable_since, summarize
from ..metrics.histogram import class_range
from ..model import (
    Certainty,
    DiagnosticEvent,
    EventQuery,
    EventType,
    ObservationKind,
    Resolution,
    StatsQuery,
)
from ..model.observation import Observation
from ..outages import summary as outage_summary
from ..ports import InboundMessage
from ..profiles.classify import classify
from ..profiles.fields import AUTO, BUILTIN_PROFILES, NONE
from ..profiles.model import flat, instance_layers, resolve
from ..statefile import state_path
from ..storage.aggregate import ANSWER_KIND, LIFE_SIGN_KINDS
from .health import NetworkHealth
from .power import FIELD as UNPOWERED_FIELD
from .power import (
    SILENT_MIN_MS,
    Ranges,
    failures_within,
    life_starts,
    powered_metrics,
    silent_ranges,
    within,
)
from .rules import (
    CATEGORY_ORDER,
    NOT_DEVICE_FAILURES,
    Category,
    DeviceInput,
    Level,
    add_reasons,
    assess,
    rate,
    relay_reasons,
    unpowered_router_reason,
)
from .settings import PERIOD_MS, EngineSettings, effective
from .state import STATE_FILE, Track, TrackFile

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Push event after every background evaluation (counts per category).
EVENT_UPDATED = "diagnosis_updated"
#: Raw values are kept at most this long (stats/query: ``raw`` up to 2 days).
RAW_MAX_MS = 2 * 86_400_000
#: Up to this span disturbance durations are read in 5-minute values, beyond hourly.
FIVE_MINUTES_MAX_MS = 2 * 86_400_000
#: Rating change events read for "stable since" and to restore the last level.
MAX_RATING_EVENTS = 20_000
#: Devices rated before the evaluation yields to the event loop once.
YIELD_EVERY = 20
#: Devices whose last sign of life is remembered (all instances).
MAX_ALIVE = 20_000
#: Bridge ``online`` transitions remembered per instance.
MAX_RESTARTS = 100
#: Restart events that start a settling time, with the cause reported for them.
RESTART_CAUSES = {
    EventType.Z2M_RESTARTED: "z2m_online",
    EventType.ZHA_RESTARTED: "zha_online",
    EventType.COORDINATOR_RESET: "coordinator_reset",
}


@dataclass(slots=True)
class _Pass:
    """Shared input of one evaluation pass over the devices of an instance."""

    instance_id: str
    eng: EngineSettings
    now: int
    live: bool
    start: int
    end: int
    series: Mapping[str, Mapping[str, Mapping[str, Any]]]
    since: Mapping[str, Mapping[str, Mapping[str, Any]]]
    restart: Mapping[str, Any] | None
    pairing: Mapping[str, list[dict[str, Any]]]
    layers: Mapping[str, Any]
    #: Whether the backend can measure answers.
    answers: bool


def evidence_from_series(series: Mapping[str, Mapping[str, Any]]) -> int:
    """Measurements of a device in a period, from its raw summaries (as ``evidence_of``)."""
    counts = [
        sum(dict((series.get("request_outcome") or {}).get("values") or {}).values()),
        int((series.get("link_quality") or {}).get("numeric_count") or 0),
        int((series.get("signal_strength") or {}).get("numeric_count") or 0),
        int((series.get("hop_count") or {}).get("numeric_count") or 0),
        int((series.get("report_sequence") or {}).get("count") or 0),
        int((series.get("round_trip_time") or {}).get("numeric_count") or 0),
    ]
    return max(counts)


def longest_run(starts: list[int], width: int) -> int | None:
    """Length (ms) of the longest run of consecutive interval starts; ``None`` without any."""
    best = run = 0
    previous: int | None = None
    for at in starts:
        run = run + width if previous is not None and at - previous == width else width
        best = max(best, run)
        previous = at
    return best or None


def _role(record: Mapping[str, Any] | None) -> str | None:
    kind = (record or {}).get("type")
    if kind == "Router":
        return "router"
    if kind == "EndDevice":
        return "end_device"
    return None


class DiagnosisEngine:
    """Ratings, events and network health of every instance of one core."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self._health: dict[str, NetworkHealth] = {}
        self._bridge_state: dict[str, str] = {}
        #: Times at which Zigbee2MQTT came back online after being offline.
        self._online_again: dict[str, list[int]] = {}
        self._tracks: dict[tuple[str, str], Track] = {}
        #: Last sign of life per (instance, IEEE) from the collector.
        self._alive: dict[tuple[str, str], int] = {}
        self._restored: set[str] = set()
        #: Instances whose state is being restored (not yet in the saved snapshot).
        self._restoring: set[str] = set()
        self._next_due: dict[str, int] = {}
        #: First background evaluation of this run per instance ("stable since").
        self._started_at: dict[str, int] = {}
        self._lock = asyncio.Lock()
        self._tasks: set[asyncio.Task[Any]] = set()
        #: Last background result per instance (counts only).
        self.last: dict[str, dict[str, Any]] = {}
        self.evaluations = 0
        self.failures = 0
        #: Hysteresis state kept across restarts (written rarely, see :mod:`.state`).
        self.state_file = TrackFile(self._track_snapshot)
        core.subscribe_updates(self._on_update)

    async def load(self) -> None:
        """Read ``azd-diagnosis.json`` next to the database (memory only without one)."""
        path = state_path(self.core.services.storage, STATE_FILE)
        # Every saved instance stays, also one not configured yet: HA starts the core
        # without instances and adds them afterwards. The tracks are taken over at the
        # first evaluation of the instance; only remove_instance deletes them.
        await self.state_file.load(path, self.core.services.clock.now_ms)

    def _track_snapshot(self) -> dict[str, dict[str, Track]]:
        """Tracks of every instance taken over in this run (also those without any)."""
        out: dict[str, dict[str, Track]] = {i: {} for i in self._restored}
        for (instance_id, ieee), track in self._tracks.items():
            if instance_id in out:
                out[instance_id][ieee] = track
        return out

    # -- settings -------------------------------------------------------------------

    @property
    def settings(self) -> EngineSettings:
        """Effective engine settings (``diagnostics.engine``)."""
        return effective(self.core.config.diagnostics)

    def health(self, instance_id: str) -> NetworkHealth:
        """Health state of an instance (created on first use)."""
        return self._health.setdefault(instance_id, NetworkHealth())

    def forget(self, instance_id: str) -> None:
        """Instance stopped (also on every reload of its HA entry).

        The in-memory state goes; the hysteresis tracks stay in the file as if loaded,
        so the instance continues from them when it comes back (deleted only on
        request, :meth:`remove_instance`).
        """
        self._health.pop(instance_id, None)
        self._bridge_state.pop(instance_id, None)
        self._online_again.pop(instance_id, None)
        self._next_due.pop(instance_id, None)
        tracks = {
            key[1]: self._tracks.pop(key)
            for key in [k for k in self._tracks if k[0] == instance_id]
        }
        if instance_id in self._restored:
            self._restored.discard(instance_id)
            now = self.core.services.clock.now_ms()
            kept = {ieee: track for ieee, track in tracks.items() if not track.plain}
            self.state_file.kept[instance_id] = (now, kept)
            self.state_file.changed()

    def count_instance(self, instance_id: str) -> int:
        """Kept tracks of a stopped instance."""
        kept = self.state_file.kept.get(instance_id)
        return 0 if kept is None else max(1, len(kept[1]))

    def instance_ids(self) -> set[str]:
        return set(self.state_file.kept) | self._restored

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the kept tracks of a deleted instance and write the file."""
        self.forget(instance_id)
        removed = self.count_instance(instance_id)
        if self.state_file.kept.pop(instance_id, None) is not None:
            self.state_file.changed()
            await self.state_file.save()
        return removed

    # -- input ----------------------------------------------------------------------

    def on_bridge_message(self, instance_id: str, base_topic: str, message: InboundMessage) -> None:
        """``bridge/state``, ``bridge/health`` and ``bridge/event`` of an instance."""
        topic = message.topic
        now = self.core.services.clock.now_ms()
        if topic == f"{base_topic}/bridge/state":
            state = self.core.inventory(instance_id).state
            previous = self._bridge_state.get(instance_id)
            if state is not None:
                self._bridge_state[instance_id] = state
                if previous == "offline" and state == "online":
                    times = self._online_again.setdefault(instance_id, [])
                    times.append(now)
                    del times[:-MAX_RESTARTS]
        elif topic == f"{base_topic}/bridge/health":
            self.health(instance_id).on_health(message.payload, now)
        elif topic == f"{base_topic}/bridge/event":
            self._found_pairing(
                instance_id,
                self.health(instance_id).on_event(message.payload, now, self._leave_window()),
            )

    def on_membership(self, instance_id: str, ieee: str, *, joined: bool) -> None:
        """A device joined or left, from a backend without MQTT."""
        now = self.core.services.clock.now_ms()
        kind = "device_joined" if joined else "device_leave"
        self._found_pairing(
            instance_id,
            self.health(instance_id).on_membership(kind, ieee, now, self._leave_window()),
        )

    def _leave_window(self) -> tuple[int, int]:
        eng = self.settings
        return eng.pairing_leave_min_s, eng.pairing_leave_max_s

    def _found_pairing(self, instance_id: str, finding: Mapping[str, Any] | None) -> None:
        if finding is not None:
            self._spawn(self._store_pairing(instance_id, finding))

    def _spawn(self, coro: Any) -> None:
        task = asyncio.get_running_loop().create_task(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _store_pairing(self, instance_id: str, finding: Mapping[str, Any]) -> None:
        event = DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.PAIRING_FAILED,
            at=int(finding["left_at"]),
            certainty=Certainty.SUSPECTED,
            summary=(
                f"Joining failed: the device left {finding['left_after_s']} s after joining "
                "(likely the key exchange)."
            ),
            devices=(finding["ieee"],),
            details={
                "joined_at": finding["joined_at"],
                "left_after_s": finding["left_after_s"],
                "pairing_leave_min_s": finding["reference"]["pairing_leave_min_s"],
                "pairing_leave_max_s": finding["reference"]["pairing_leave_max_s"],
            },
        )
        await self._publish(event)

    async def _publish(self, event: DiagnosticEvent) -> None:
        await self.core.services.storage.append_events([event])
        self.core.services.events.publish(event)

    def _on_update(self, event: ApiEvent) -> None:
        # A changed profile or engine setting is rated at the next opportunity.
        if event.type == "diagnostics_changed":
            self._next_due.clear()

    # -- evaluation -----------------------------------------------------------------

    async def _restart(self, instance_id: str, start: int, end: int) -> dict[str, Any] | None:
        """Latest restart of Zigbee2MQTT or the coordinator in the period.

        A new collector run alone (reinstalled or updated extension while Zigbee2MQTT
        stays online) changes nothing in the radio network: no settling. Its recording
        gap stays a ``data_gap`` event. A restart of Zigbee2MQTT starts a new collector
        run too, but is found through ``bridge/state`` (offline, then online).
        """
        page = await self.core.services.storage.list_events(
            EventQuery(
                instance_id=instance_id,
                types=tuple(RESTART_CAUSES),
                start=start,
                end=end + 1,
                limit=1,
            )
        )
        found: dict[str, Any] | None = None
        if page.events:
            event = page.events[0]
            found = {"at": event.at, "cause": RESTART_CAUSES[event.type]}
        for at in self._online_again.get(instance_id, ()):
            if start <= at <= end and (found is None or at > found["at"]):
                found = {"at": at, "cause": "z2m_online"}
        return found

    # -- devices cut from power regularly ------------------------------------------------

    def unpowered_devices(self, instance_id: str) -> set[str]:
        """Devices of the inventory whose profile says ``regularly_unpowered``."""
        layers = instance_layers(self.core.config.diagnostics, instance_id)
        own = self.core.config.diagnostics.get("global") or {}
        settings = [own, layers["settings"]]
        settings += [p.get("settings") or {} for p in layers["profiles"].values()]
        settings += [d.get("settings") or {} for d in layers["devices"].values()]
        # Built-in profiles with the option are only ever chosen by hand.
        chosen = {d.get("profile") for d in layers["devices"].values()}
        settings += [p.settings for pid, p in BUILTIN_PROFILES.items() if pid in chosen]
        if not any(s.get(UNPOWERED_FIELD) for s in settings):
            return set()  # The usual case, without resolving every device.
        return {
            ieee
            for ieee in self.core.inventory(instance_id).devices
            if self._profile(instance_id, ieee, layers)[1].get(UNPOWERED_FIELD)
        }

    def unmonitored_devices(self, instance_id: str, ieees: Iterable[str]) -> set[str]:
        """Those of ``ieees`` the user excluded: availability not checked in the profile,
        or cut from power regularly."""
        layers = instance_layers(self.core.config.diagnostics, instance_id)
        found = set()
        for ieee in ieees:
            values = self._profile(instance_id, ieee, layers)[1]
            if not values.get("availability_check", True) or values.get(UNPOWERED_FIELD):
                found.add(ieee)
        return found

    async def _intervals(
        self, instance_id: str, ieee: str, start: int, end: int
    ) -> tuple[list[Mapping[str, Any]], int]:
        """Every stored series of a device in intervals, and their width."""
        resolution = (
            Resolution.FIVE_MINUTES if end - start <= FIVE_MINUTES_MAX_MS else Resolution.HOUR
        )
        result = await self.core.services.storage.query_stats(
            StatsQuery(instance_id, start, end, ieee=ieee, resolution=resolution)
        )
        return result["series"], resolution.bucket_ms

    async def silent_times(self, instance_id: str, ieee: str, start: int, end: int) -> Ranges:
        """Times without a sign of life of a device."""
        series, width = await self._intervals(instance_id, ieee, start, end)
        return silent_ranges(life_starts(series), start, end, width)

    async def _silent(
        self, ctx: _Pass, dev: str, last_seen: int | None
    ) -> tuple[dict[str, Any], Ranges]:
        """Failures in the unpowered time of a device and since when it is silent."""
        series, width = await self._intervals(ctx.instance_id, dev, ctx.start, ctx.end)
        ranges = silent_ranges(life_starts(series), ctx.start, ctx.end, width)
        silent = failures_within(series, ranges)
        last = [r for r in ranges if r[1] >= ctx.end]
        silent["open"] = bool(last and failures_within(series, last)["failed"]) and (
            last_seen is None or ctx.now - last_seen >= SILENT_MIN_MS
        )
        silent["since"] = None
        if last_seen is None and ctx.live:
            # After a restart of the core only the storage knows. Without any sign of life
            # there, the oldest value of the device tells how long it was asked in vain.
            older, width = await self._intervals(
                ctx.instance_id, dev, ctx.now - PERIOD_MS["14d"], ctx.now
            )
            alive = life_starts(older)
            asked = [int(b["start"]) for item in older for b in item.get("buckets") or ()]
            if alive:
                silent["since"] = min(ctx.now, alive[-1] + width)
            elif asked:
                silent["since"] = min(asked)
        return silent, ranges

    async def _unpowered_routers(self, ctx: _Pass, ratings: list[dict[str, Any]]) -> None:
        """Note at every regularly unpowered device that others send through."""
        wanted = self.unpowered_devices(ctx.instance_id) & {r["ieee"] for r in ratings}
        if not wanted:
            return
        used = await self.core.routing.dependents(
            ctx.instance_id, ctx.start, ctx.end, self.settings
        )
        for rating in ratings:
            count = used.get(rating["ieee"], 0)
            if rating["ieee"] in wanted and count:
                reason = unpowered_router_reason(count, ctx.start, ctx.end)
                add_reasons(rating, [reason], ())

    async def _route_searches(
        self,
        instance_id: str,
        ieee: str,
        agg: Mapping[str, Any],
        start: int,
        end: int,
        silent: Ranges,
    ) -> tuple[int, bool]:
        """Confirms with a route search over the threshold: ``(count, estimated)``.

        Confirms in the ``silent`` times of an unpowered device do not count.
        """
        limit = self.settings.route_search_ms
        if agg.get("max") is None or float(agg["max"]) < limit:
            return 0, False
        storage = self.core.services.storage
        raw_start = max(start, end - RAW_MAX_MS + 1)
        result = await storage.query_stats(
            StatsQuery(
                instance_id,
                raw_start,
                end,
                ieee=ieee,
                kind=ObservationKind.NO_ROUTE_CONFIRM_TIME,
                resolution=Resolution.RAW,
            )
        )
        exact = sum(
            1
            for item in result["series"]
            for point in item.get("points") or ()
            if isinstance(point.get("value"), int | float)
            and point["value"] >= limit
            and not within(int(point["at"]), silent)
        )
        covered = raw_start == start and not any(
            g.get("reason") == "retention" for g in result.get("gaps") or ()
        )
        if covered and not result.get("truncated"):
            return exact, False
        # Older values only as duration classes: count every class that may hold one.
        estimate = 0
        for key, count in (agg.get("histogram") or {}).items():
            _low, high = class_range(int(key))
            if high is None or high > limit:
                estimate += int(count)
        return max(exact, estimate), True

    async def _route_changes(
        self, instance_id: str, ieee: str, start: int, end: int
    ) -> dict[str, Any]:
        """Route changes from consecutive route records (raw values, at most 2 days):
        total, most in a sliding hour and in the flapping window."""
        return await self.core.routing.route_changes(instance_id, ieee, start, end, self.settings)

    async def _spans(
        self,
        instance_id: str,
        ieee: str,
        needs: Mapping[str, tuple[str, ...]],
        settings: Mapping[str, Any],
        start: int,
        end: int,
        role: str | None = None,
        silent: Ranges | None = None,
    ) -> dict[str, int | None]:
        """Longest run of consecutive disturbed intervals per reason, without the failures
        in the ``silent`` times of an unpowered device."""
        storage = self.core.services.storage
        resolution = (
            Resolution.FIVE_MINUTES if end - start <= FIVE_MINUTES_MAX_MS else Resolution.HOUR
        )
        buckets: dict[str, list[Mapping[str, Any]]] = {}
        for kind in sorted({k for kinds in needs.values() for k in kinds}):
            result = await storage.query_stats(
                StatsQuery(
                    instance_id,
                    start,
                    end,
                    ieee=ieee,
                    kind=ObservationKind(kind),
                    resolution=resolution,
                )
            )
            buckets[kind] = [b for item in result["series"] for b in item.get("buckets") or ()]
        width = resolution.bucket_ms

        skip = {"ok", *NOT_DEVICE_FAILURES}
        if role != "end_device":
            skip.discard("expired")

        def bad(kind: str, bucket: Mapping[str, Any]) -> bool:
            if kind in ("request_outcome", "retries") and within(
                int(bucket["start"]), silent or []
            ):
                return False
            # An interval is disturbed when it alone would cross the profile limit.
            if kind == "request_outcome":
                values = bucket.get("values") or {}
                counted = sum(int(v) for k, v in values.items() if k not in skip or k == "ok")
                failed = sum(int(v) for k, v in values.items() if k not in skip)
                return bool(counted) and 100 * failed / counted >= settings["failed_pct"]
            if kind == "retries":
                count = int(bucket.get("count") or 0)
                return bool(count) and 100 * float(bucket.get("sum") or 0) / count >= float(
                    settings["retry_pct"]
                )
            if kind == "reports_missed":
                return bool(bucket.get("sum"))
            if kind == "round_trip_time":
                high, mean = bucket.get("max"), bucket.get("mean")
                return (high is not None and high >= settings["response_p95_ms"]) or (
                    mean is not None and mean >= settings["response_ms"]
                )
            return False

        spans: dict[str, int | None] = {}
        for code, kinds in needs.items():
            starts = sorted(
                {int(b["start"]) for kind in kinds for b in buckets.get(kind, ()) if bad(kind, b)}
            )
            spans[code] = longest_run(starts, width)
        return spans

    def _profile(
        self, instance_id: str, ieee: str, layers: Mapping[str, Any]
    ) -> tuple[dict[str, Any], dict[str, Any], bool]:
        """``(profile info, flat effective values, custom min_samples)`` of a device."""
        mirror = self.core.inventory(instance_id)
        record = mirror.devices.get(ieee)
        auto = classify(record, mirror.profile_tokens_of(ieee) if record else ())
        stored = layers["devices"].get(ieee) or {}
        choice = stored.get("profile", AUTO)
        if choice == AUTO:
            pid, mode = auto.profile, "auto"
        elif choice == NONE:
            pid, mode = None, "none"
        else:
            pid, mode = choice, "manual"
        eff = resolve(
            self.core.config.diagnostics,
            instance_id,
            profile_id=pid,
            device=stored.get("settings") or {},
        )
        info = {"id": pid, "mode": mode, "automatic": auto.profile}
        return info, flat(eff), eff["min_samples"]["source"] != "default"

    def on_observations(self, observations: Iterable[Observation]) -> None:
        """Remember the last sign of life per device: a frame or an answer, not a
        failed request (memory only, like the collector time of ``device/get``)."""
        for observation in observations:
            kind = observation.kind.value
            if observation.value is None or (kind not in LIFE_SIGN_KINDS and kind != ANSWER_KIND):
                continue
            key = (observation.device.instance_id, observation.device.ieee)
            if key not in self._alive and len(self._alive) >= MAX_ALIVE:
                continue
            if observation.at > self._alive.get(key, -1):
                self._alive[key] = observation.at

    def _last_seen(self, instance_id: str, ieee: str) -> int | None:
        """Last sign of life: collector frame or answer, or Zigbee2MQTT ``last_seen``."""
        mirror = self.core.inventory(instance_id)
        z2m = mirror.state_of(ieee)["values"].get("last_seen")
        times = [t for t in (self._alive.get((instance_id, ieee)), z2m) if isinstance(t, int)]
        return max(times) if times else None

    def report_status(
        self, instance_id: str, devices: Iterable[str], now: int
    ) -> dict[str, dict[str, Any]]:
        """Expected report interval and last sign of life per device (``missing_reports``)."""
        layers = instance_layers(self.core.config.diagnostics, instance_id)
        out = {}
        for ieee in devices:
            _info, values, _custom = self._profile(instance_id, ieee, layers)
            out[ieee] = {
                "interval_min": values.get("report_interval_min"),
                "last_seen": self._last_seen(instance_id, ieee),
                "now": now,
            }
        return out

    async def _pairing(self, instance_id: str, start: int, end: int) -> list[dict[str, Any]]:
        page = await self.core.services.storage.list_events(
            EventQuery(
                instance_id=instance_id,
                types=(EventType.PAIRING_FAILED,),
                start=start,
                end=end + 1,
                limit=1000,
            )
        )
        return [
            {
                "ieee": e.devices[0] if e.devices else None,
                "at": e.at,
                "event_id": e.id,
                "joined_at": e.details.get("joined_at"),
                "left_after_s": e.details.get("left_after_s"),
                "certainty": e.certainty.value,
                "reference": {
                    "pairing_leave_min_s": e.details.get("pairing_leave_min_s"),
                    "pairing_leave_max_s": e.details.get("pairing_leave_max_s"),
                },
            }
            for e in page.events
        ]

    def _settling(self, ctx: _Pass, dev: str, min_samples: int) -> dict[str, Any] | None:
        """Settling state after the latest restart in the period."""
        restart = ctx.restart
        if restart is None:
            return None
        samples = evidence_from_series(ctx.since.get(dev, {}))
        remaining = max(0, restart["at"] + ctx.eng.settle_min * 60_000 - ctx.end)
        # Without measurable answers there may never be enough samples: the time decides.
        if remaining <= 0 and (samples >= min_samples or not ctx.answers):
            return None
        return {
            "since": restart["at"],
            "cause": restart["cause"],
            "remaining_ms": remaining,
            "samples": samples,
            "min_samples": min_samples,
        }

    async def _routing_input(
        self,
        ctx: _Pass,
        dev: str,
        entry: Mapping[str, Any],
        values: Mapping[str, Any],
        custom: bool,
    ) -> dict[str, Any]:
        """Last hops of the period and, for a ``far`` candidate, the hop basis."""
        last_hops = dict((ctx.series.get(dev, {}).get("last_hop") or {}).get("values") or {})
        out: dict[str, Any] = {"last_hops": last_hops}
        hops = entry["metrics"].get("hop_count") or {}
        minimum = int(values["min_samples"]) if custom else ctx.eng.far_min_samples
        mean = hops.get("mean")
        if (
            hops.get("state") == "ok"
            and hops.get("estimated")
            and mean is not None
            and mean >= values["max_hops"]
            and int(hops.get("n") or 0) >= minimum
        ):
            # Only then are the raw values read: are the estimates confirmed?
            info = await self.core.routing.hop_info(ctx.instance_id, dev, ctx.start, ctx.end)
            out.update(hop_basis=info["basis"], hop_mode=info["mode"], hop_votes=info["votes"])
        return out

    def _relays_of(self, ctx: _Pass, dev: str) -> tuple[list[str], str, str | None]:
        """Relays to check for ``slow_route`` and the main relay (at least half of the
        frames): ``(relays, via, main relay)``. Unresolved addresses are skipped."""
        last_hops = (ctx.series.get(dev, {}).get("last_hop") or {}).get("values") or {}
        total = sum(int(v) for v in last_hops.values())
        main = None
        for value, count in last_hops.items():
            if (
                value != "self"
                and not value.startswith("nwk:")
                and total
                and 2 * int(count) >= total
            ):
                main = value
        chain = self.core.routing.current_route(ctx.instance_id, dev, ctx.end)
        if chain is not None and chain.relays:
            relays = [r for r in chain.relays if not r.startswith("nwk:") and r != dev]
            return relays, "route_record", main
        return ([main] if main else []), "last_hop", main

    async def _relay_pass(
        self, ctx: _Pass, ratings: list[dict[str, Any]], single: str | None
    ) -> None:
        """``slow_route`` and ``behind_weak_relay`` from the relays' ratings."""
        by_ieee = {r["ieee"]: r for r in ratings}
        extra: dict[str, dict[str, Any] | None] = {}
        for rating in ratings:
            dev = rating["ieee"]
            relays, via, main = self._relays_of(ctx, dev)
            wanted = list(dict.fromkeys([*relays, *([main] if main else [])]))
            reasons: list[dict[str, Any]] = []
            for relay in wanted:
                found = by_ieee.get(relay) or extra.get(relay)
                if found is None and single is not None:
                    # Only one device was asked for: rate its relays too.
                    if relay not in _known_devices(self.core, ctx.instance_id):
                        continue
                    other = await self.evaluate(
                        ctx.instance_id, ctx.start, ctx.end, ieee=relay, relay_pass=False
                    )
                    found = extra[relay] = other["devices"][0] if other["devices"] else None
                if found is None:
                    continue
                for reason in relay_reasons(
                    found,
                    via if relay in relays else "last_hop",
                    ctx.start,
                    ctx.end,
                    slow=relay in relays,
                    weak=relay == main,
                ):
                    if reason["code"] not in {r["code"] for r in reasons}:
                        reasons.append(reason)
            if reasons:
                _info, values, _custom = self._profile(ctx.instance_id, dev, ctx.layers)
                add_reasons(rating, reasons, list(values.get("excluded_warnings") or ()))

    async def _rate_device(self, ctx: _Pass, entry: Mapping[str, Any]) -> dict[str, Any]:
        """Rating of one device of an evaluation pass."""
        eng, instance_id, end, period_start = ctx.eng, ctx.instance_id, ctx.end, ctx.start
        mirror = self.core.inventory(instance_id)
        dev = entry["ieee"]
        dev_series = ctx.series.get(dev, {})
        profile, values, custom = self._profile(instance_id, dev, ctx.layers)
        last_seen = self._last_seen(instance_id, dev)
        metrics = entry["metrics"]
        silent: dict[str, Any] | None = None
        ranges: Ranges = []
        if values.get(UNPOWERED_FIELD):
            silent, ranges = await self._silent(ctx, dev, last_seen)
            metrics = powered_metrics(metrics, silent, int(values["min_samples"]))
        searches, estimated = (0, False)
        confirm = dev_series.get("no_route_confirm_time")
        if confirm is not None and silent is not None and confirm.get("histogram"):
            confirm = {
                **confirm,
                "histogram": {
                    k: int(v) - silent["confirms"].get(k, 0)
                    for k, v in confirm["histogram"].items()
                },
            }
        if confirm is not None:
            searches, estimated = await self._route_searches(
                instance_id, dev, confirm, period_start, end, ranges
            )
        route_changes = None
        routes = dev_series.get("route_record")
        minimum = (
            min(eng.route_events_min, int(values["min_samples"]))
            if custom
            else eng.route_events_min
        )
        if (
            routes is not None
            and len(routes.get("values") or {}) >= 2
            and int(routes.get("count") or 0) >= minimum
        ):
            route_changes = await self._route_changes(instance_id, dev, period_start, end)
        routing = await self._routing_input(ctx, dev, entry, values, custom)
        device = DeviceInput(
            ieee=dev,
            name=mirror.name_of(dev),
            role=_role(mirror.devices.get(dev)),
            metrics=metrics,
            series=dev_series,
            settings=values,
            custom_min_samples=custom,
            profile=profile,
            availability=mirror.availability(dev),
            availability_source=mirror.availability_source,
            outages=outage_summary(
                [
                    o
                    for o in self.core.outages.outages(instance_id, dev, period_start, end)
                    # One that lasts is the reason ``offline``.
                    if o.end is not None or not ctx.live
                ]
            ),
            last_seen=last_seen,
            silent=silent,
            route_searches=searches,
            route_changes=route_changes,
            routing=routing,
            health=self.health(instance_id).device(dev, period_start, end),
            pairing=ctx.pairing.get(dev, ()),
            debounced=self.core.infrastructure.monitor.debounced(instance_id, dev),
            settling=self._settling(ctx, dev, int(values["min_samples"])),
            live=ctx.live,
            answers_measurable=ctx.answers,
        )
        assessment = assess(device, eng, start=period_start, end=end, now=ctx.now)
        needs = assessment.needs_persistence()
        spans = (
            await self._spans(
                instance_id, dev, needs, values, period_start, end, device.role, ranges
            )
            if needs
            else {}
        )
        rating = rate(assessment, eng, spans)
        if estimated:
            for reason in rating["reasons"]:
                if reason["code"] == "route_search":
                    reason["values"]["estimated"] = True
        return rating

    async def evaluate(
        self,
        instance_id: str,
        start: int,
        end: int,
        *,
        ieee: str | None = None,
        relay_pass: bool = True,
        previous: bool = True,
    ) -> dict[str, Any]:
        """Ratings of every device (or one) of an instance for ``[start, end)``.

        ``previous``: a device that is only settling after a restart shows its rating of
        the same span ending at the restart (``before_restart``), if that one was rated.
        """
        core = self.core
        eng = self.settings
        now = core.services.clock.now_ms()
        live = end >= now - 60_000
        storage = core.services.storage
        result = await storage.query_stats(
            StatsQuery(instance_id, start, end, ieee=ieee, summary_only=True)
        )
        capabilities, ingest = _capabilities(core, instance_id)
        known = _known_devices(core, instance_id)
        if ieee is not None:
            known = {ieee}
        else:
            hidden = core.hidden_devices(instance_id)
            known -= hidden
            result = without_devices(result, hidden)
        summary = await asyncio.to_thread(
            partial(
                summarize,
                result,
                settings=core.config.metrics,
                capabilities=capabilities,
                ingest=ingest,
                devices=sorted(known),
            )
        )
        series: dict[str, dict[str, Mapping[str, Any]]] = {}
        for item in result["series"]:
            series.setdefault(item["ieee"], {})[item["kind"]] = item["summary"]
        restart = await self._restart(instance_id, int(result["start"]), end)
        since: dict[str, dict[str, Mapping[str, Any]]] = {}
        if restart is not None and restart["at"] < end:
            later = await storage.query_stats(
                StatsQuery(instance_id, restart["at"], end, ieee=ieee, summary_only=True)
            )
            for item in later["series"]:
                since.setdefault(item["ieee"], {})[item["kind"]] = item["summary"]
        pairing = await self._pairing(instance_id, int(result["start"]), end)
        by_device: dict[str, list[dict[str, Any]]] = {}
        for finding in pairing:
            if finding["ieee"]:
                by_device.setdefault(finding["ieee"], []).append(finding)
        layers = instance_layers(core.config.diagnostics, instance_id)
        period_start = int(result["start"])
        ctx = _Pass(
            instance_id=instance_id,
            eng=eng,
            now=now,
            live=live,
            start=period_start,
            end=end,
            series=series,
            since=since,
            restart=restart,
            pairing=by_device,
            layers=layers,
            answers=core.has_feature(instance_id, Feature.RESPONSE_TIMES),
        )
        ratings = []
        for number, entry in enumerate(summary["devices"] or ()):
            if number % YIELD_EVERY == YIELD_EVERY - 1:
                # Rules are cheap but many: let other work run in between.
                await asyncio.sleep(0)
            ratings.append(await self._rate_device(ctx, entry))
        if relay_pass:
            await self._relay_pass(ctx, ratings, ieee)
            await self._unpowered_routers(ctx, ratings)
        before = 0
        if previous and restart is not None:
            before = await self._before_restart(ctx, ratings, ieee, end - start)
        # While the capture, Zigbee2MQTT or the coordinator fail, devices cannot be rated;
        # a mass outage concerns its devices only.
        overrides = (
            core.infrastructure.monitor.apply_to_ratings(instance_id, ratings) if live else []
        )
        rank = {c.value: i for i, c in enumerate(CATEGORY_ORDER)}
        ratings.sort(key=lambda r: (rank[r["category"]], str(r["name"] or ""), r["ieee"]))
        counts = {
            c.value: 0 for c in CATEGORY_ORDER if c is not Category.LIMITED or not ctx.answers
        }
        for rating in ratings:
            counts[rating["category"]] += 1
        return {
            "instance_id": instance_id,
            "ieee": ieee,
            "requested_start": result["requested_start"],
            "requested_end": result["requested_end"],
            "start": result["start"],
            "end": result["end"],
            "resolution": result["resolution"],
            "complete": result["complete"],
            "gaps": result["gaps"],
            "live": live,
            "generated_at": now,
            "counts": counts,
            "restart": restart,
            "before_restart": before,
            "findings": pairing,
            "infrastructure": overrides,
            "settings": {key: getattr(eng, key) for key in eng.__slots__},
            "devices": ratings,
        }

    async def _before_restart(
        self, ctx: _Pass, ratings: list[dict[str, Any]], ieee: str | None, span: int
    ) -> int:
        """Show the last rating before the restart for devices that are only settling.

        Such a device has no reason of its own (facts like ``offline`` would make it
        rated) and would read "too few data". Its rating over the same span ending at
        the restart is computed from the stored values, like every rating, and marked
        with ``before_restart``; the settling reason comes last. Without such a rating
        (no data before, or still settling from an earlier restart) nothing changes.
        Returns the number of devices shown that way.
        """
        restart = ctx.restart
        waiting = [
            r
            for r in ratings
            if r.get("settling") is not None and r["category"] == Category.INSUFFICIENT.value
        ]
        if restart is None or not waiting:
            return 0
        at = int(restart["at"])
        # Up to just before the restart: the restart itself must not count as settling.
        earlier = await self.evaluate(
            ctx.instance_id, max(0, at - 1 - span), at - 1, ieee=ieee, previous=False
        )
        old = {r["ieee"]: r for r in earlier["devices"]}
        shown = 0
        for rating in waiting:
            last = old.get(rating["ieee"])
            if last is None or last["category"] == Category.INSUFFICIENT.value:
                continue
            settling = [r for r in rating["reasons"] if r["code"] == "settling"]
            rating.update(
                category=last["category"],
                level=last["level"],
                flags=list(last["flags"]),
                notes=list(last["notes"]),
                reasons=[*last["reasons"], *settling],
                excluded=list(last["excluded"]),
                suppressed=list(last["suppressed"]),
                unrated=list(last["unrated"]),
                recommendations=list(last["recommendations"]),
                evidence=dict(last["evidence"]),
                certainty=dict(last["certainty"]),
                start=last["start"],
                end=last["end"],
                before_restart={
                    "restart_at": at,
                    "cause": restart["cause"],
                    "start": last["start"],
                    "end": last["end"],
                },
            )
            shown += 1
        return shown

    # -- background and events --------------------------------------------------------

    async def _restore(self, instance_id: str) -> None:
        """Hysteresis state after a restart: the kept file, then newer stored events.

        The newest ``rating_changed`` event of a device after the file was written (or
        any, without a file entry) sets its reported level and drops a waiting one.
        """
        if instance_id in self._restored or instance_id in self._restoring:
            return
        # Only a complete restore joins the saved snapshot: a write while the events
        # are read must not store a partial state as newer than those events.
        # The file entry stays in place (and is written as it was) until then.
        self._restoring.add(instance_id)
        kept = self.state_file.kept.get(instance_id)
        since = None if kept is None else kept[0] + 1
        try:
            events = await self._rating_events(instance_id, since)
        finally:
            self._restoring.discard(instance_id)
        self.state_file.take(instance_id)
        if kept is not None:
            for ieee, track in kept[1].items():
                self._tracks.setdefault((instance_id, ieee), track)
        seen: set[str] = set()
        for event in events:
            for ieee in event.devices:
                to = event.details.get("to_level")
                if ieee in seen or to not in {lvl.value for lvl in Level}:
                    continue
                seen.add(ieee)
                self._tracks[(instance_id, ieee)] = Track(Level(str(to)))
        self._restored.add(instance_id)
        if (kept is not None and seen) or (
            kept is None
            and any(not t.plain for (i, _ieee), t in self._tracks.items() if i == instance_id)
        ):
            # Newer events than the file, or restored from events only: keep the
            # result in the file in case the events are deleted.
            self.state_file.changed()

    async def _rating_events(self, instance_id: str, start: int | None) -> list[DiagnosticEvent]:
        """Rating change events of an instance, newest first (bounded)."""
        storage = self.core.services.storage
        out: list[DiagnosticEvent] = []
        cursor = None
        while len(out) < MAX_RATING_EVENTS:
            page = await storage.list_events(
                EventQuery(
                    instance_id=instance_id,
                    types=(EventType.RATING_CHANGED,),
                    start=start,
                    limit=1000,
                    cursor=cursor,
                )
            )
            out.extend(page.events)
            cursor = page.next_cursor
            if not cursor:
                break
        return out

    async def tick(self, instance_id: str) -> dict[str, Any]:
        """One background evaluation: rate, apply the hysteresis, store events."""
        eng = self.settings
        now = self.core.services.clock.now_ms()
        self._started_at.setdefault(instance_id, now)
        await self._restore(instance_id)
        result = await self.evaluate(instance_id, max(0, now - eng.period_ms), now)
        events = []
        changed = False
        # During an infrastructure problem no rating change is reported for the devices
        # it concerns: one infrastructure event instead of many device events.
        frozen = self.core.infrastructure.monitor.frozen(instance_id) or set()
        for rating in result["devices"]:
            key = (instance_id, rating["ieee"])
            if "*" in frozen or rating["ieee"] in frozen:
                continue
            if rating.get("before_restart") is not None:
                # The rating before a restart is shown again: it reports nothing new,
                # neither a change nor a recovery while the device settles.
                continue
            level = Level(rating["level"])
            track = self._tracks.get(key)
            if track is None:
                track = self._tracks[key] = Track(Level.NORMAL)
            if level == track.confirmed:
                changed = changed or track.candidate is not None
                track.candidate, track.count = None, 0
                continue
            changed = True
            if track.candidate == level:
                track.count += 1
            else:
                track.candidate, track.count = level, 1
            if track.count >= eng.hysteresis_evaluations:
                events.append(self._change_event(instance_id, rating, track.confirmed, now))
                track.confirmed, track.candidate, track.count = level, None, 0
        rated = {rating["ieee"] for rating in result["devices"]}
        for key in [k for k in self._tracks if k[0] == instance_id and k[1] not in rated]:
            # Device no longer known (removed): close an open disturbance, drop the state.
            track = self._tracks.pop(key)
            changed = changed or not track.plain
            if track.confirmed is not Level.NORMAL:
                events.append(self._gone_event(instance_id, key[1], track.confirmed, now))
        if changed:
            self.state_file.changed()  # before publishing: a stop may cancel it
        for event in events:
            await self._publish(event)
        self.evaluations += 1
        self.last[instance_id] = {"at": now, "counts": result["counts"], "events": len(events)}
        self.core.push_update(
            ApiEvent(
                EVENT_UPDATED, {"instance_id": instance_id, "at": now, "counts": result["counts"]}
            )
        )
        return result

    def _gone_event(self, instance_id: str, ieee: str, before: Level, now: int) -> DiagnosticEvent:
        return DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.RATING_CHANGED,
            at=now,
            certainty=Certainty.OBSERVED,
            summary=f"{ieee}: no longer rated (device removed or hidden), was {before.value}.",
            devices=(ieee,),
            details={
                "from_level": before.value,
                "to_level": Level.NORMAL.value,
                "category": "removed",
                "flags": "",
                "facts": "",
                "suspicions": "",
                "hysteresis_evaluations": self.settings.hysteresis_evaluations,
            },
        )

    def _change_event(
        self, instance_id: str, rating: Mapping[str, Any], before: Level, now: int
    ) -> DiagnosticEvent:
        level = Level(rating["level"])
        worse = [r for r in rating["reasons"] if r["severity"] in ("critical", "warning")]
        driving = worse or rating["reasons"]
        # Fact when every reason that sets the level was observed, else a suspicion.
        observed = all(r["certainty"] == "observed" for r in driving) if driving else True
        name = rating["name"] or rating["ieee"]
        summary = (
            f"{name}: rating changed from {before.value} to {level.value}"
            + (f" ({', '.join(r['code'] for r in worse)})" if worse else "")
            + "."
        )
        return DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.RATING_CHANGED,
            at=now,
            certainty=Certainty.OBSERVED if observed else Certainty.SUSPECTED,
            summary=summary,
            devices=(rating["ieee"],),
            details={
                "from_level": before.value,
                "to_level": level.value,
                "category": rating["category"],
                "flags": ",".join(rating["flags"]),
                "facts": ",".join(rating["certainty"]["observed"]),
                "suspicions": ",".join(rating["certainty"]["suspected"]),
                "period_start": rating["start"],
                "period_end": rating["end"],
                "hysteresis_evaluations": self.settings.hysteresis_evaluations,
            },
        )

    def _due(self, instance_id: str, now: int) -> bool:
        due = self._next_due.get(instance_id)
        return due is None or now >= due

    async def evaluate_if_due(self, instance_id: str) -> None:
        """Run :meth:`tick` when the evaluation interval passed (replay clock or real)."""
        if self.core.config.instance(instance_id) is None or not self.core.storage_is_ready:
            return
        now = self.core.services.clock.now_ms()
        if not self._due(instance_id, now) or self._lock.locked():
            return
        async with self._lock:
            self._next_due[instance_id] = now + self.settings.evaluate_every_min * 60_000
            # Pairing findings are stored in the background; the rating must see them
            # (deterministic replay).
            await self._drain()
            try:
                await self.tick(instance_id)
            except Exception:
                self.failures += 1
                _LOGGER.exception("diagnosis of instance %s failed", instance_id)

    async def run(self, poll_s: float = 30.0) -> None:
        """Background loop outside replay: check every ``poll_s`` seconds what is due."""
        while True:
            await asyncio.sleep(poll_s)
            for instance in self.core.config.instances:
                await self.evaluate_if_due(instance.id)

    async def _drain(self) -> None:
        """Wait for pending event writes."""
        if self._tasks:
            await asyncio.gather(*list(self._tasks), return_exceptions=True)

    async def close(self) -> None:
        """Wait for pending event writes and write the hysteresis state if it changed."""
        await self._drain()
        await self.state_file.close()

    # -- stable since -----------------------------------------------------------

    async def stable_since(
        self,
        instance_id: str,
        now: int,
        gaps: Iterable[tuple[int | None, int | None]],
        min_history_ms: int,
    ) -> dict[str, Any]:
        """Network "stable since" from the rating change events and recording gaps."""
        events = await self._rating_events(instance_id, now - PERIOD_MS["14d"])
        started = self._started_at.get(instance_id)
        if started is None and not events:
            return {
                "since": None,
                "qualifier": None,
                "stable": None,
                "state": "insufficient_data",
                "reason": "no rating of the diagnosis engine yet",
            }
        history_start = min([e.at for e in events] + ([started] if started is not None else []))
        disturbances: list[Disturbance] = []
        open_since: dict[str, int] = {}
        open_level: dict[str, str] = {}
        for event in sorted(events, key=lambda e: e.at):
            for ieee in event.devices:
                to = event.details.get("to_level")
                if to in (Level.WARNING.value, Level.CRITICAL.value):
                    open_since.setdefault(ieee, event.at)
                    open_level[ieee] = to
                elif ieee in open_since:
                    open_level.pop(ieee, None)
                    disturbances.append(Disturbance(open_since.pop(ieee), event.at, ieee))
                else:
                    # Back to normal without a known start: disturbed until then.
                    disturbances.append(Disturbance(history_start, event.at, ieee))
        # Hidden since the last evaluation: the next one closes their disturbance.
        hidden = self.core.hidden_devices(instance_id)
        disturbances.extend(
            Disturbance(at, None, ieee, open_level[ieee])
            for ieee, at in open_since.items()
            if ieee not in hidden
        )
        # Open and closed infrastructure incidents count as disturbances too.
        disturbances.extend(
            await self.core.infrastructure.monitor.disturbance_periods(
                instance_id, now - PERIOD_MS["14d"]
            )
        )
        # Disturbed longer than the events reach back (e.g. a dead device for weeks).
        for (inst, ieee), track in self._tracks.items():
            if (
                inst == instance_id
                and track.confirmed is not Level.NORMAL
                and ieee not in open_since
                and ieee not in hidden
            ):
                disturbances.append(Disturbance(history_start, None, ieee, track.confirmed.value))
        all_gaps = list(gaps)
        if started is not None and history_start < started:
            # Not rated while AZD was not running: at least since this run.
            all_gaps.append((started - 1, started))
        return {
            **stable_since(
                now=now,
                history_start=history_start,
                disturbances=disturbances,
                gaps=all_gaps,
                min_history_ms=min_history_ms,
            ),
            # The ratings behind it use this period, whatever period a page shows.
            "rating_period": self.settings.period,
        }


__all__ = ["Category", "DiagnosisEngine", "evidence_from_series"]
