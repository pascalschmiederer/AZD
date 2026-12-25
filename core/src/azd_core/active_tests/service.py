"""Active tests: device, network, wake-up and end-to-end test.

Every test is a task of the operations framework: it runs in the core, shows
progress and the reason it waits, can be cancelled, frees everything at its end and is
kept in the history ("Verlauf"). Tests only read: over the collector's read channel
with a request id when the collector offers it, else as fallback ``<device>/get`` or
the basic read for a device without a readable value (see :mod:`.probe`); the query
kind is part of every result;
they need ``write`` because they send radio traffic and are refused in
replay.

* **Device test** (``device_test``): a mains powered device, ``device_test_queries``
  queries one after the other (3), each answer on its own, median, verdict by the
  device's profile. A battery device is pointed to the wake-up test.
* **Network test** (``network_test``): all routers or a selection, offline routers
  last; holds the radio for the whole test, so no background check slips in.
  At most one per instance, then a lock of ``network_test_min_interval_s`` that is
  read from the history and so survives a restart.
* **Wake-up test** (``wake_test``): waits passively for a battery device to send by
  itself, without holding the radio; then one query when the radio is free; up to
  ``wake_test_samples`` measurements within ``wake_test_max_s``; ends with
  ``no_answer`` after ``wake_test_max_no_answer`` unanswered queries.
* **End-to-end test** (``e2e_test``): one query to the router next to the coordinator,
  split into the measurable sections; a failure is the event ``test_failed``.

Failure codes come from :func:`..management.classify_failure`; "vermutlich
offline" only when the device was not heard passively either.
"""

from __future__ import annotations

import asyncio
import logging
import statistics
from collections.abc import Mapping, Sequence
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    Impact,
    command,
)
from ..bridge import BridgeMirror
from ..diagnosis.rules import rate_test
from ..management import ASLEEP_CODES, RADIO_WAIT_S, _battery
from ..model import CapabilityState
from ..operations import PRIORITY_URGENT, TaskContext, TaskPlan, TaskRefused, TaskState
from ..operations.manager import Refusal
from ..operations.model import Origin
from ..params import ieee_param, text_param
from ..ports import SafetyError
from ..profiles.model import instance_layers
from .probe import (
    BASIC_READ,
    CHANNEL_MARGIN_S,
    COLLECTOR_READ,
    COLLECTOR_SETTLE_S,
    COORDINATOR_CODES,
    PROPERTY,
    READ_CAPABILITY,
    Answer,
    Probe,
    Prober,
    choose_probe,
    probe_attribute,
)

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

TYPE_DEVICE_TEST = "device_test"
TYPE_NETWORK_TEST = "network_test"
TYPE_WAKE_TEST = "wake_test"
TYPE_E2E_TEST = "e2e_test"
TEST_TYPES = (TYPE_DEVICE_TEST, TYPE_NETWORK_TEST, TYPE_WAKE_TEST, TYPE_E2E_TEST)

#: After the answer time limit a query stays open this long for a late answer or the
#: late failure of Zigbee2MQTT, so neither lands on the next query (s, see Prober.query).
#: Not for a device already reported offline when the test starts (coordinator decision
#: of 2026-12-23): it would cost about 90 s per router and tells nothing new; such a
#: device is asked once and, without an answer, not again (see ``_run_devices``).
LATE_DRAIN_S = 20.0
#: Pause between the queries to one device and between two devices (s).
QUERY_GAP_S = 0.5
DEVICE_GAP_S = 1.0
#: After an answer of a wake-up test, messages this long do not trigger the next query:
#: the answer itself is no wake-up.
WAKE_QUIET_MS = 2000.0
#: A wake-up older than this when the radio becomes free is no chance any more: the
#: device sleeps again. The test waits for the next wake-up instead of asking.
WAKE_RADIO_MAX_MS = 3000.0
#: Most devices in a network test selection.
MAX_SELECTION = 500
#: "Erste Antwort deutlich langsamer": first answer at least this factor over the
#: median of the others and at least this many ms (hint, certainty "suspected").
FIRST_SLOW_FACTOR = 3.0
FIRST_SLOW_MIN_MS = 100.0
#: Collector batches count as current for this long (ms, like the self-diagnosis).
COLLECTOR_BATCH_MS = 5 * 60_000
#: Codes that are not the device's fault (never rated); the coordinator codes come from
#: the collector's ``request_done`` (see ``COORDINATOR_CODES``).
#: ``not_in_inventory``: Zigbee2MQTT does not know the device (any more), no radio failure.
NOT_RATED = (
    frozenset(
        {
            "not_readable",
            "needs_collector",
            "not_sent",
            "not_in_inventory",
            "channel_timeout",
            "channel_error",
        }
    )
    | COORDINATOR_CODES
)


def _main_reason(failures: list[Answer], reasons: Mapping[str, int]) -> dict[str, Any] | None:
    """Most common failure code with the first status seen for it, or ``None``."""
    if not failures:
        return None
    code = max(reasons, key=lambda c: reasons[c])
    status = next(
        (
            a.error.get("status")
            for a in failures
            if a.error and a.error["code"] == code and a.error.get("status")
        ),
        None,
    )
    return {"code": code, "status": status}


def _hints(answers: list[Answer], times: list[float]) -> list[dict[str, Any]]:
    """``first_slow``: the first answer much slower than the rest (suspected)."""
    hints = []
    if len(times) >= 3:
        rest = _median(times[1:])
        if (
            answers[0].ok
            and rest
            and times[0] >= FIRST_SLOW_FACTOR * rest
            and times[0] >= FIRST_SLOW_MIN_MS
        ):
            hints.append({"code": "first_slow", "certainty": "suspected"})
    return hints


def _median(values: list[float]) -> float | None:
    return round(statistics.median(values), 1) if values else None


class ActiveTests:
    """Tests of all instances (``core.active_tests``)."""

    def __init__(self, core: Core) -> None:
        self.core = core
        clock = core.services.clock
        self.prober = Prober(clock.now_ms, clock.monotonic_ms, core.management._publish)
        #: Scale of all waiting times (tests make them short).
        self.time_scale = 1.0
        #: Last end-to-end result per instance (for the infrastructure).
        self.last_e2e: dict[str, dict[str, Any]] = {}
        from .background import BackgroundChecks  # noqa: PLC0415 - avoids an import cycle

        self.background = BackgroundChecks(self)

    # -- hooks of the core --------------------------------------------------------------

    def on_message(self, instance_id: str, mirror: BridgeMirror, message: Any) -> None:
        self.prober.on_message(instance_id, mirror, message)

    def on_collector(self, observations: Any) -> None:
        self.prober.on_collector(observations)

    def on_response(self, instance_id: str, message: Any) -> None:
        """An answer on the collector's read channel (``bridge/azd/response``)."""
        self.prober.on_response(instance_id, message)

    def last_e2e_result(self, instance_id: str) -> dict[str, Any] | None:
        """Last end-to-end test ``{at, ok, code}`` of an instance or ``None``."""
        last = self.last_e2e.get(instance_id)
        if not last:
            return None
        return {"at": last["at"], "ok": last["ok"], "code": last.get("code")}

    def forget(self, instance_id: str) -> None:
        self.last_e2e.pop(instance_id, None)
        self.background.forget(instance_id)

    @property
    def settings(self) -> Any:
        return self.core.config.operations

    def wake_tests(self, instance_id: str | None = None) -> dict[tuple[str, str], str]:
        """Active wake-up tests per device: task id. Derived from the tasks, so a test
        that ended in any way (also before it ran) leaves nothing behind."""
        return {
            (t.instance_id, str(t.target.get("ieee"))): t.id
            for t in self.core.operations.active(instance_id)
            if t.type == TYPE_WAKE_TEST
        }

    def collector_ready(self, instance_id: str) -> bool:
        """The collector reports round trip times of this instance now.

        Recent radio times, or a recent batch (the collector sends one at least every
        minute) while the capability ``round_trips`` is not ``unsupported``.
        """
        if self.prober.collector_active(instance_id):
            return True
        normalizer = self.core.normalizer(instance_id)
        last = normalizer.stats.last_batch_at if normalizer is not None else None
        if last is None or self.core.services.clock.now_ms() - last > COLLECTOR_BATCH_MS:
            return False
        caps = self.core._capabilities.get(instance_id)
        return caps is None or caps.state("round_trips") is not CapabilityState.UNSUPPORTED

    def channel_ready(self, instance_id: str, capability: str = READ_CAPABILITY) -> bool:
        """The running collector offers the read channel (or another part of the query
        channel named by ``capability``, e.g. ``table_requests`` of the map scan).

        A recent batch, and the capability reported ``available`` by the current
        collector: its report must not be older than the one of ``frames``, which every
        collector reports; so a stale entry of a newer collector replaced by an older one
        (without the channel) does not count.
        """
        normalizer = self.core.normalizer(instance_id)
        last = normalizer.stats.last_batch_at if normalizer is not None else None
        if last is None or self.core.services.clock.now_ms() - last > COLLECTOR_BATCH_MS:
            return False
        caps = self.core._capabilities.get(instance_id)
        if caps is None:
            return False
        items = {c.name: c for c in caps.all()}
        channel = items.get(capability)
        if channel is None or channel.state is not CapabilityState.AVAILABLE:
            return False
        frames = items.get("frames")
        return frames is None or channel.detected_at >= frames.detected_at

    def probe_for(self, instance_id: str, mirror: BridgeMirror, ieee: str) -> Probe | None:
        """What a test asks this device, or ``None`` (``needs_collector``)."""
        channel = self.channel_ready(instance_id)
        collector = channel or self.collector_ready(instance_id)
        return choose_probe(mirror.readable_of(ieee), collector, channel)

    def query_timeout_s(self, probe: Probe | None) -> float:
        """Answer time limit of one query; the basic read waits for the next batch, the
        channel for the collector's answer after its own limit."""
        timeout_s = float(self.settings.test_answer_timeout_s)
        if probe is not None and probe.query == BASIC_READ:
            timeout_s += COLLECTOR_SETTLE_S
        if probe is not None and probe.query == COLLECTOR_READ:
            timeout_s += CHANNEL_MARGIN_S
        return timeout_s

    def _fallback_probe(self, instance_id: str, mirror: BridgeMirror, ieee: str) -> Probe | None:
        """What a test asks this device without the read channel."""
        return choose_probe(mirror.readable_of(ieee), self.collector_ready(instance_id), False)

    def late_s(self, probe: Probe | None) -> float:
        """Late wait after the time limit: none over the channel, whose answers carry the
        request id and so can never land on the next query."""
        return 0.0 if probe is not None and probe.query == COLLECTOR_READ else LATE_DRAIN_S

    def wake_slots_used(self) -> int:
        """Wake-up tests plus battery reads and pings waiting to wake up (shared limit)."""
        pings = sum(
            1
            for t in self.core.operations.active()
            if t.type == TYPE_DEVICE_TEST and (t.wait or {}).get("code") == "device_asleep"
        )
        return len(self.wake_tests()) + self.core.management.waiting_reads() + pings

    # -- checks before a start ---------------------------------------------------------

    def _live(self, instance_id: str) -> BridgeMirror:
        mirror = self.core.bridge_mirror(instance_id)
        self.core.management._live_transport(instance_id)  # replay, no connection
        if mirror.state == "offline":
            raise ApiUnavailableError("Zigbee2MQTT is offline")
        return mirror

    def _device(self, params: Mapping[str, Any]) -> tuple[str, str, BridgeMirror, dict[str, Any]]:
        instance_id = text_param(params, "instance_id")
        mirror = self.core.bridge_mirror(instance_id)
        ieee = ieee_param(params, "ieee")
        device = mirror.devices.get(ieee)
        if device is None:
            raise ApiNotFoundError(f"device {ieee} is not in the Zigbee2MQTT inventory")
        if device.get("type") == "Coordinator":
            raise ApiInputError("not possible for the coordinator")
        if device.get("disabled"):
            raise ApiInputError("the device is disabled in Zigbee2MQTT")
        return instance_id, ieee, mirror, device

    def _submit(self, plan: TaskPlan) -> dict[str, Any]:
        """Start a task; a refusal is an answer with ``code`` and ``retry_at``, no error."""
        try:
            task = self.core.operations.submit(plan)
        except TaskRefused as err:
            return err.refusal.to_dict()
        return {"started": True, "reason": None, "task": task.to_dict(), "retry_at": None}

    # -- device test ----------------------------------------------------------

    async def start_device(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id, ieee, mirror, device = self._device(params)
        battery = _battery(device)
        probe = self.probe_for(instance_id, mirror, ieee)
        if probe is None:
            raise ApiInputError(
                "needs_collector: nothing readable on this device; "
                "it can only be tested with the collector"
            )
        self._live(instance_id)
        queries = self.settings.device_test_queries
        timeout_s = self.query_timeout_s(probe)
        bound = queries * (timeout_s + self.late_s(probe) + QUERY_GAP_S) + RADIO_WAIT_S + 30
        if battery:
            bound += self.settings.wake_test_max_s + timeout_s
        plan = TaskPlan(
            type=TYPE_DEVICE_TEST,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target={"ieee": ieee, **probe.to_dict(), "queries": queries},
            run=lambda ctx: (
                self._run_battery(ctx, mirror, ieee, probe)
                if battery
                else self._run_devices(ctx, mirror, [ieee], probe_of={ieee: probe})
            ),
            key=f"{TYPE_DEVICE_TEST}:{instance_id}:{ieee}",
            max_duration_s=bound * self.time_scale,
            priority=PRIORITY_URGENT,
        )
        return self._submit(plan)

    async def _run_battery(
        self, ctx: TaskContext, mirror: BridgeMirror, ieee: str, probe: Probe
    ) -> None:
        """Device test of a battery device: ask at once; asleep, ask when it wakes up."""
        instance_id = ctx.task.instance_id
        s = self.settings
        clock = self.core.services.clock
        started = ctx.now_ms()
        expires_at = started + s.wake_test_max_s * 1000
        deadline = clock.monotonic_ms() + s.wake_test_max_s * 1000 * self.time_scale
        answers: list[Answer] = []
        switched = False
        asleep = True
        code = "timeout"
        while asleep:
            async with ctx.radio():
                answers = []
                for query in range(s.device_test_queries):
                    if query:
                        await asyncio.sleep(QUERY_GAP_S * self.time_scale)
                    ctx.progress(
                        0,
                        1,
                        ieee=ieee,
                        query=query + 1,
                        queries=s.device_test_queries,
                        since=ctx.now_ms(),
                        timeout_ms=int(self.query_timeout_s(probe) * 1000),
                        late_ms=0,
                    )
                    answer = await self._ask(mirror, instance_id, ieee, probe, late_s=0.0)
                    fallback = self._fallback_probe(instance_id, mirror, ieee)
                    if _channel_silent(answer) and fallback is not None:
                        probe, switched = fallback, True
                        answer = await self._ask(mirror, instance_id, ieee, probe, late_s=0.0)
                    answers.append(answer)
                    if not answer.ok:
                        break
            asleep = not answers[0].ok and (answers[0].error or {}).get("code") in ASLEEP_CODES
            if not asleep:
                break
            if self.wake_slots_used() >= s.max_wake_waiting:
                code = "wake_limit"
                break
            remaining = deadline - clock.monotonic_ms()
            if remaining <= 0:
                break
            ctx.waiting("device_asleep", expires_at=expires_at)
            if await self.prober.wait_wake(instance_id, ieee, remaining / 1000) is None:
                break
        await self.prober.settle(instance_id, self.time_scale)
        row = self._row(instance_id, ieee, probe, answers, started, wake=True, switched=switched)
        if asleep:
            row["verdict"] = None  # a sleeping device is no failing one
        result = _summary([row], s.device_test_queries, 1)
        ctx.set_times(**_times([row]))
        if asleep:
            ctx.finish(TaskState.TIMED_OUT, result=result, reason={"code": code, "status": None})
        else:
            ctx.finish(TaskState.SUCCEEDED, result=result)

    # -- network test ---------------------------------------------------------

    def routers(self, instance_id: str) -> list[str]:
        """Mains powered routers of the inventory (not disabled), sorted by IEEE."""
        mirror = self.core.bridge_mirror(instance_id)
        return sorted(
            ieee
            for ieee, d in mirror.devices.items()
            if d.get("type") == "Router" and not d.get("disabled") and not _battery(d)
        )

    def mains_devices(self, instance_id: str) -> list[str]:
        """Mains powered routers and end devices (not disabled), sorted by IEEE."""
        mirror = self.core.bridge_mirror(instance_id)
        return sorted(
            ieee
            for ieee, d in mirror.devices.items()
            if d.get("type") in ("Router", "EndDevice")
            and not d.get("disabled")
            and not _battery(d)
        )

    async def start_network(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = text_param(params, "instance_id")
        mirror = self.core.bridge_mirror(instance_id)
        selection = params.get("ieees")
        if selection is None:
            targets = self.routers(instance_id)
        else:
            if not isinstance(selection, list) or not selection or len(selection) > MAX_SELECTION:
                raise ApiInputError(f"ieees must be a list of 1..{MAX_SELECTION} devices")
            targets = []
            for raw in selection:
                ieee = ieee_param({"ieee": raw}, "ieee")
                device = mirror.devices.get(ieee)
                if device is None:
                    raise ApiNotFoundError(f"device {ieee} is not in the Zigbee2MQTT inventory")
                if device.get("type") == "Coordinator" or _battery(device):
                    raise ApiInputError(f"{ieee}: only mains powered devices can be tested")
                if device.get("disabled"):
                    raise ApiInputError(f"{ieee}: the device is disabled in Zigbee2MQTT")
                if ieee not in targets:
                    targets.append(ieee)
        probe_of = {i: p for i in targets if (p := self.probe_for(instance_id, mirror, i))}
        if not targets:
            raise ApiInputError("no_routers: the network has no mains powered router to test")
        self._live(instance_id)
        retry_at = self._locked_until(instance_id)
        if retry_at is not None:
            return Refusal("too_soon", retry_at=retry_at).to_dict()
        # Offline routers last.
        targets.sort(key=lambda i: _offline(mirror, i))  # stable: order kept otherwise
        queries = self.settings.device_test_queries
        timeout_s = max((self.query_timeout_s(p) for p in probe_of.values()), default=0.0)
        timeout_s = max(timeout_s, self.query_timeout_s(None))
        per_device = queries * (timeout_s + LATE_DRAIN_S + QUERY_GAP_S) + DEVICE_GAP_S
        plan = TaskPlan(
            type=TYPE_NETWORK_TEST,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target={
                "devices": len(targets),
                "selection": selection is not None,
                "queries": queries,
                "basic_read": sum(1 for p in probe_of.values() if p.query == BASIC_READ),
                "collector_read": sum(1 for p in probe_of.values() if p.query == COLLECTOR_READ),
            },
            run=lambda ctx: self._run_devices(ctx, mirror, targets, probe_of=probe_of),
            key=f"{TYPE_NETWORK_TEST}:{instance_id}",
            max_duration_s=(len(targets) * per_device + RADIO_WAIT_S + 60) * self.time_scale,
        )
        return self._submit(plan)

    def _locked_until(self, instance_id: str) -> int | None:
        """End of the lock after the last network test, from the (persistent) history."""
        lock_s = self.settings.network_test_min_interval_s
        if lock_s <= 0:
            return None
        for task in self.core.operations.history():
            if (
                task.type == TYPE_NETWORK_TEST
                and task.instance_id == instance_id
                and task.origin is Origin.AZD
                and task.finished_at is not None
            ):
                retry_at = task.finished_at + lock_s * 1000
                return retry_at if self.core.operations.now_ms() < retry_at else None
        return None

    async def _run_devices(
        self,
        ctx: TaskContext,
        mirror: BridgeMirror,
        targets: list[str],
        *,
        probe_of: Mapping[str, Probe],
    ) -> None:
        """Device and network test: ask every target ``queries`` times, holding the radio."""
        instance_id = ctx.task.instance_id
        queries = self.settings.device_test_queries
        started = ctx.now_ms()
        # Reported offline before the start: asked once (see _ask_queries).
        offline_before = {i for i in targets if _offline(mirror, i)}
        rows: list[dict[str, Any]] = []
        asked: list[tuple[str, Probe | None, list[Answer], bool]] = []
        # After the first query the collector left unanswered, the rest of the run uses
        # the fallback (a silent channel would otherwise cost every device its time limit).
        channel_lost = False
        ctx.task.result = _summary(rows, queries, len(targets))
        async with ctx.radio():
            for index, ieee in enumerate(targets):
                if index:
                    await asyncio.sleep(DEVICE_GAP_S * self.time_scale)
                    await ctx.yield_radio()
                probe = probe_of.get(ieee)
                switched = False
                if channel_lost and probe is not None and probe.query == COLLECTOR_READ:
                    probe = self._fallback_probe(instance_id, mirror, ieee)
                    switched = True
                answers: list[Answer] = []
                if probe is None:
                    # Nothing readable and no collector: only time limits could come back.
                    answers = [
                        Answer(
                            False,
                            error={"code": "needs_collector", "status": None},
                            at=ctx.now_ms(),
                        )
                    ]
                else:
                    probe, answers, lost = await self._ask_queries(
                        ctx, mirror, ieee, probe, (index, len(targets)), ieee in offline_before
                    )
                    if lost:
                        channel_lost = switched = True
                asked.append((ieee, probe, answers, switched))
                rows.append(
                    self._row(
                        instance_id, ieee, probe, answers, started, wake=False, switched=switched
                    )
                )
                ctx.task.result = _summary(rows, queries, len(targets))
                ctx.progress(index + 1, len(targets), ieee=None)
        # Radio times of the collector arrive in batches; they correct answer times that
        # came from an unrelated message of the device (real test 2026-12-23).
        await self.prober.settle(instance_id, self.time_scale)
        rows = [
            self._row(instance_id, ieee, probe, answers, started, wake=False, switched=switched)
            for ieee, probe, answers, switched in asked
        ]
        result = _summary(rows, queries, len(targets))
        ctx.set_times(**_times(rows))
        ctx.finish(TaskState.SUCCEEDED, result=result)

    async def _ask_queries(
        self,
        ctx: TaskContext,
        mirror: BridgeMirror,
        ieee: str,
        probe: Probe,
        position: tuple[int, int],
        once: bool,
    ) -> tuple[Probe, list[Answer], bool]:
        """``queries`` queries to one device: the probe asked last, the answers and whether
        the read channel fell silent (then the remaining queries use the fallback).

        ``once``: reported offline before the start: asked once without the late wait
        after the time limit; without an answer no further query is sent (a late failure
        of Zigbee2MQTT could otherwise land on the next query to the same device).
        """
        instance_id = ctx.task.instance_id
        queries = self.settings.device_test_queries
        timeout_s = self.query_timeout_s(probe)
        late_s = 0.0 if once else self.late_s(probe)
        answers: list[Answer] = []
        lost = False
        for query in range(queries):
            if query:
                await asyncio.sleep(QUERY_GAP_S * self.time_scale)
            ctx.progress(
                position[0],
                position[1],
                ieee=ieee,
                query=query + 1,
                queries=queries,
                since=ctx.now_ms(),
                timeout_ms=int(timeout_s * 1000),
                late_ms=int(late_s * 1000),
            )
            answer = await self._ask(mirror, instance_id, ieee, probe, late_s=late_s)
            answers.append(answer)
            if _channel_silent(answer):
                lost = True
                fallback = self._fallback_probe(instance_id, mirror, ieee)
                if fallback is None:
                    break  # nothing to ask without the channel
                probe = fallback
                timeout_s = self.query_timeout_s(probe)
                late_s = 0.0 if once else self.late_s(probe)
                continue
            if once:
                if not answer.ok:
                    break
                once = False
                late_s = self.late_s(probe)  # back online: ask as usual
        return probe, answers, lost

    async def _ask(
        self,
        mirror: BridgeMirror,
        instance_id: str,
        ieee: str,
        probe: Probe,
        *,
        late_s: float | None = None,
    ) -> Answer:
        timeout_s = self.query_timeout_s(probe)
        if late_s is None:
            late_s = self.late_s(probe)
        try:
            return await self.prober.query(
                mirror,
                instance_id,
                ieee,
                probe,
                timeout_s * self.time_scale,
                drain_s=late_s * self.time_scale,
                read_timeout_ms=int(self.settings.test_answer_timeout_s * 1000),
            )
        except (ApiUnavailableError, SafetyError) as err:
            _LOGGER.info("test query to %s not sent: %s", ieee, err)
            return Answer(
                False,
                error={"code": "not_sent", "status": None},
                at=self.core.services.clock.now_ms(),
            )

    def _row(
        self,
        instance_id: str,
        ieee: str,
        probe: Probe | None,
        answers: list[Answer],
        started: int,
        *,
        wake: bool,
        switched: bool = False,
    ) -> dict[str, Any]:
        """Result of one device: every answer, counts, median, verdict, hints.

        ``switched``: the collector's read channel fell silent in this run, so this device
        was (partly) asked over the fallback; every answer names its own query kind.
        """
        times = [a.response_ms for a in answers if a.ok and a.response_ms is not None]
        failures = [a for a in answers if not a.ok and a.error]
        # Not the device's fault: nothing to read, no collector, not sent; for a sleeping
        # device also "went back to sleep" (MAC_TRANSACTION_EXPIRED), which is its state.
        ignored = set(NOT_RATED) | ({"transaction_expired"} if wake else set())
        rated = [a for a in failures if a.error and a.error["code"] not in ignored]
        reasons: dict[str, int] = {}
        for answer in failures:
            code = (answer.error or {}).get("code", "other")
            reasons[code] = reasons.get(code, 0) + 1
        main = _main_reason(failures, reasons)
        offline = None
        if not times and rated:
            offline = self._quiet(instance_id, ieee, started)
        hints = _hints(answers, times)
        return {
            "ieee": ieee,
            "attribute": probe.attribute if probe else None,
            "query": probe.query if probe else None,
            # Not over the collector's read channel: answers matched by time and content.
            "fallback": probe.query != COLLECTOR_READ if probe else None,
            "channel_lost": switched,
            "answers": [a.to_dict() for a in answers],
            "answered": len(times),
            "total": len(answers),
            "median_ms": _median(times),
            "max_ms": round(max(times), 1) if times else None,
            "reason": main,
            "reasons": reasons,
            # True: not heard passively either; None: unknown (never guessed).
            "offline_suspected": offline,
            "hints": hints,
            "verdict": self._verdict(instance_id, ieee, times, len(rated), wake=wake),
        }

    def _quiet(self, instance_id: str, ieee: str, started: int) -> bool | None:
        """Not heard passively within ``offline_quiet_s`` before the test."""
        times = []
        try:
            seen = self.core.diagnosis._last_seen(instance_id, ieee)
            if isinstance(seen, int):
                times.append(seen)
        except Exception:  # the diagnosis is optional here
            _LOGGER.debug("last sign of life of %s unknown", ieee)
        at = self.core.bridge_mirror(instance_id).state_of(ieee)["at"]
        if isinstance(at, int):
            times.append(at)
        if not times:
            return None
        return bool(max(times) < started - self.settings.offline_quiet_s * 1000)

    def _verdict(
        self, instance_id: str, ieee: str, times: list[float], failures: int, *, wake: bool
    ) -> dict[str, Any] | None:
        """Rating by the device's profile; ``None`` without profiles."""
        engine = getattr(self.core, "diagnosis", None)
        if engine is None:
            return None
        try:
            layers = instance_layers(self.core.config.diagnostics, instance_id)
            info, values, custom = engine._profile(instance_id, ieee, layers)
            attempts = len(times) + failures
            if attempts:
                # A test is a complete sample by design: its own query count is the
                # minimum, never the passive minimum of the profile.
                values = {**values, "min_samples": min(int(values["min_samples"]), attempts)}
                custom = True
            rating = rate_test(
                values,
                custom_min_samples=custom,
                answers_ms=times,
                failures=failures,
                retries=None,
                eng=engine.settings,
            )
        except Exception:
            _LOGGER.exception("rating the test of %s failed", ieee)
            return None
        if wake:
            # Slow wake-up answers stay in the wake-up result, never "slow".
            for flag in ("slow", "watch"):
                if flag in rating["flags"]:
                    rating["flags"].remove(flag)
                    rating.setdefault("wake_only", []).append(flag)
            rating["passed"] = (
                None
                if rating["attempts"] == 0
                else not ({"failing", "unreliable"} & set(rating["flags"]))
            )
        rating["profile"] = info
        return rating

    # -- wake-up test --------------------------------------------------

    async def start_wake(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id, ieee, mirror, device = self._device(params)
        if not _battery(device):
            raise ApiInputError(
                "mains_device: a mains powered device has the device test (test/device/start)"
            )
        # Same choice as the device test: the collector's read channel (genBasic, which
        # every device has), else a readable property, else the basic read. Many battery
        # sensors (e.g. Aqara) have no readable property at all (user report 2026-12-24).
        probe = self.probe_for(instance_id, mirror, ieee)
        if probe is None:
            raise ApiInputError(
                "needs_collector: nothing readable on this device; "
                "it can only be tested with the collector"
            )
        self._live(instance_id)
        running = self.wake_tests(instance_id).get((instance_id, ieee))
        if running is not None:
            task = self.core.operations.get(running)
            return Refusal("already_running", task.to_dict() if task else None).to_dict()
        limit = self.settings.max_wake_waiting
        if self.wake_slots_used() >= limit:
            return Refusal("wake_limit").to_dict()
        s = self.settings
        bound = s.wake_test_max_s + RADIO_WAIT_S + self.query_timeout_s(probe) + LATE_DRAIN_S + 60
        plan = TaskPlan(
            type=TYPE_WAKE_TEST,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target={"ieee": ieee, **probe.to_dict(), "samples": s.wake_test_samples},
            run=lambda ctx: self._run_wake(ctx, mirror, ieee, probe),
            key=f"{TYPE_WAKE_TEST}:{instance_id}:{ieee}",
            max_duration_s=bound * self.time_scale,
            priority=PRIORITY_URGENT,
        )
        return self._submit(plan)

    async def cancel_wake(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Cancel the wake-up test of a device; ``cancelled: false`` if none runs."""
        instance_id = text_param(params, "instance_id")
        self.core.bridge_mirror(instance_id)
        ieee = ieee_param(params, "ieee")
        task_id = self.wake_tests(instance_id).get((instance_id, ieee))
        cancelled = task_id is not None and self.core.operations.cancel(task_id)
        return {"cancelled": bool(cancelled), "task_id": task_id}

    async def _run_wake(
        self, ctx: TaskContext, mirror: BridgeMirror, ieee: str, probe: Probe
    ) -> None:
        instance_id = ctx.task.instance_id
        s = self.settings
        clock = self.core.services.clock
        deadline = clock.monotonic_ms() + s.wake_test_max_s * 1000 * self.time_scale
        expires_at = ctx.now_ms() + s.wake_test_max_s * 1000
        started = ctx.now_ms()
        answers: list[Answer] = []
        samples: list[dict[str, Any]] = []
        quiet = 0.0
        unanswered = 0

        def publish(phase: str) -> None:
            ctx.task.result = self._wake_result(instance_id, ieee, probe, answers, samples, started)
            ctx.progress(len(samples), s.wake_test_samples, phase=phase, expires_at=expires_at)

        while len(samples) < s.wake_test_samples:
            remaining = deadline - clock.monotonic_ms()
            if remaining <= 0:
                break
            # Waits for the device, not for the radio.
            ctx.waiting(
                "device_asleep",
                expires_at=expires_at,
                sample=len(samples) + 1,
                samples=s.wake_test_samples,
            )
            publish("wake")
            wait_start = clock.monotonic_ms()
            woke_at = await self.prober.wait_wake(
                instance_id, ieee, remaining / 1000, quiet_ms=quiet
            )
            if woke_at is None:
                break
            wake_ms = clock.monotonic_ms() - wait_start
            answer, radio_wait = await self._wake_ask(
                ctx, mirror, ieee, probe, len(samples), expires_at
            )
            if answer is None:
                # The radio was busy too long: wait for the next wake-up, no sample.
                quiet = 0.0
                continue
            answers.append(answer)
            if _channel_silent(answer):
                # The read channel stays silent: the next wake-ups ask without it.
                fallback = self._fallback_probe(instance_id, mirror, ieee)
                if fallback is not None:
                    probe = fallback
            samples.append(
                {
                    **answer.to_dict(),
                    "woke_at": woke_at,
                    "wake_wait_ms": round(wake_ms),
                    "radio_wait_ms": round(radio_wait),
                }
            )
            quiet = WAKE_QUIET_MS * self.time_scale
            # "Went back to sleep" is the device's state, no missing answer.
            if not answer.ok and (answer.error or {}).get("code") != "transaction_expired":
                unanswered += 1
                if unanswered >= s.wake_test_max_no_answer:
                    publish("done")
                    ctx.set_times(
                        **_times([self._row(instance_id, ieee, probe, answers, started, wake=True)])
                    )
                    ctx.finish(
                        TaskState.FAILED,
                        result=ctx.task.result,
                        reason={"code": "no_answer", "status": None},
                    )
                    return
            publish("done" if len(samples) >= s.wake_test_samples else "wake")
        await self.prober.settle(instance_id, self.time_scale)
        for sample, answer in zip(samples, answers, strict=True):
            sample.update(ms=answer.to_dict()["ms"], radio_ms=answer.to_dict()["radio_ms"])
        result = self._wake_result(instance_id, ieee, probe, answers, samples, started)
        if len(samples) < s.wake_test_samples:
            # The time limit ran out: shown as such, with what was measured.
            ctx.finish(
                TaskState.TIMED_OUT, result=result, reason={"code": "timeout", "status": None}
            )
        else:
            ctx.finish(TaskState.SUCCEEDED, result=result)
        ctx.set_times(**_times([result["device"]]))

    async def _wake_ask(
        self,
        ctx: TaskContext,
        mirror: BridgeMirror,
        ieee: str,
        probe: Probe,
        done: int,
        expires_at: int,
    ) -> tuple[Answer | None, float]:
        """Ask a device that just woke up; ``None`` when the radio came too late."""
        clock = self.core.services.clock
        timeout_s = float(self.settings.test_answer_timeout_s)
        start = clock.monotonic_ms()
        async with ctx.radio():
            radio_wait = clock.monotonic_ms() - start
            if radio_wait > WAKE_RADIO_MAX_MS * self.time_scale:
                return None, radio_wait
            ctx.progress(
                done,
                self.settings.wake_test_samples,
                phase="answer",
                since=ctx.now_ms(),
                timeout_ms=int(timeout_s * 1000),
                late_ms=int(LATE_DRAIN_S * 1000),
                expires_at=expires_at,
            )
            answer = await self._ask(mirror, ctx.task.instance_id, ieee, probe)
        return answer, radio_wait

    def _wake_result(
        self,
        instance_id: str,
        ieee: str,
        probe: Probe,
        answers: list[Answer],
        samples: list[dict[str, Any]],
        started: int,
    ) -> dict[str, Any]:
        row = self._row(instance_id, ieee, probe, answers, started, wake=True)
        row["samples"] = samples
        return {
            "kind": "wake",
            "device": row,
            "samples": len(samples),
            "answered": row["answered"],
            "unanswered": row["total"] - row["answered"],
            "failed": 0 if row["answered"] or not samples else 1,
        }

    # -- end-to-end test ------------------------------------------------------

    def e2e_target(self, instance_id: str) -> str | None:
        """The online router next to the coordinator: best LQI in the coordinator's
        neighbour table, else any online router with something readable."""
        mirror = self.core.bridge_mirror(instance_id)
        readable = [
            i
            for i in self.routers(instance_id)
            if not _offline(mirror, i) and probe_attribute(mirror.readable_of(i))
        ]
        if not readable:
            return None
        coordinator = next(
            (i for i, d in mirror.devices.items() if d.get("type") == "Coordinator"), None
        )
        try:
            table = self.core.network_map.tables(instance_id).get(coordinator or "")
        except Exception:
            table = None
        if table is not None:
            ranked = sorted(
                (n for n in table.neighbors if n.get("ieee") in readable),
                key=lambda n: -(n.get("lqi") or 0),
            )
            if ranked:
                return str(ranked[0]["ieee"])
        return readable[0]

    async def start_e2e(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = text_param(params, "instance_id")
        mirror = self.core.bridge_mirror(instance_id)
        ieee = self.e2e_target(instance_id)
        if ieee is None:
            raise ApiInputError("no_routers: no online router with a readable value")
        attribute = probe_attribute(mirror.readable_of(ieee)) or ""
        self._live(instance_id)
        timeout_s = float(self.settings.test_answer_timeout_s)
        plan = TaskPlan(
            type=TYPE_E2E_TEST,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target={"ieee": ieee, "attribute": attribute},
            run=lambda ctx: self._run_e2e(ctx, mirror, ieee, Probe(PROPERTY, attribute)),
            key=f"{TYPE_E2E_TEST}:{instance_id}",
            max_duration_s=(timeout_s + LATE_DRAIN_S + RADIO_WAIT_S + 30) * self.time_scale,
        )
        return self._submit(plan)

    async def _run_e2e(
        self, ctx: TaskContext, mirror: BridgeMirror, ieee: str, probe: Probe
    ) -> None:
        instance_id = ctx.task.instance_id
        timeout_s = float(self.settings.test_answer_timeout_s)
        async with ctx.radio():
            ctx.progress(
                0,
                1,
                ieee=ieee,
                query=1,
                queries=1,
                since=ctx.now_ms(),
                timeout_ms=int(timeout_s * 1000),
                late_ms=int(LATE_DRAIN_S * 1000),
            )
            answer = await self._ask(mirror, instance_id, ieee, probe)
        sections = _sections(answer)
        result = {
            "kind": "e2e",
            "ieee": ieee,
            "ok": answer.ok,
            "answer": answer.to_dict(),
            "sections": sections,
            "failed": 0 if answer.ok else 1,
            "unanswered": 0 if answer.ok else 1,
        }
        self.last_e2e[instance_id] = {
            "at": ctx.now_ms(),
            "ok": answer.ok,
            "code": answer.error["code"] if answer.error else None,
            "task_id": ctx.task.id,
        }
        ctx.set_times(
            response_ms=sections["total_ms"],
            radio_ms=sections["radio_ms"],
            z2m_ms=sections["z2m_mqtt_ms"],
            **({"radio_reason": "no_collector_data"} if sections["radio_ms"] is None else {}),
        )
        if answer.ok:
            ctx.finish(TaskState.SUCCEEDED, result=result)
            return
        reason = answer.error or {"code": "other", "status": None}
        ctx.finish(TaskState.FAILED, result=result, reason=reason)
        await self.core.publish_test_failed(
            instance_id,
            ctx.now_ms(),
            f"The end-to-end test failed ({reason['code']}).",
            {"test": TYPE_E2E_TEST, "reason": reason["code"], "status": reason.get("status")},
            devices=(ieee,),
        )

    # -- queries -----------------------------------------------------------------------

    async def status(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """What the page "Tests" shows: running tests, wake-up queue, last results."""
        instance_id = text_param(params, "instance_id")
        self.core.bridge_mirror(instance_id)
        ops = self.core.operations
        active = [t for t in ops.active(instance_id) if t.type in TEST_TYPES]
        reads = [
            t
            for t in ops.active(instance_id)
            if t.type == "device_read" and (t.wait or {}).get("code") == "device_asleep"
        ]
        last: dict[str, Any] = {}
        recent: list[dict[str, Any]] = []
        for task in ops.history():
            if (
                task.instance_id != instance_id
                or task.type not in TEST_TYPES
                or task.origin is not Origin.AZD
            ):
                continue
            if task.type not in last:
                last[task.type] = task.to_dict()
            if len(recent) < 5:
                recent.append(task.to_dict())
            if len(last) == len(TEST_TYPES) and len(recent) >= 5:
                break
        mirror = self.core.bridge_mirror(instance_id)
        routers = self.routers(instance_id)
        s = self.settings
        return {
            "instance_id": instance_id,
            "tasks": [t.to_dict() for t in active],
            "wake_reads": [t.to_dict() for t in reads],
            "wake_slots": {"used": self.wake_slots_used(), "limit": s.max_wake_waiting},
            "radio": ops.radio.holder(instance_id),
            "last": last,
            "recent": recent,
            "routers": len(routers),
            "routers_offline": sum(1 for i in routers if _offline(mirror, i)),
            "network_test_retry_at": self._locked_until(instance_id),
            "e2e_target": self.e2e_target(instance_id),
            "background": self.background.describe(instance_id),
            "limits": {
                "queries": s.device_test_queries,
                "answer_timeout_s": s.test_answer_timeout_s,
                "wake_max_s": s.wake_test_max_s,
                "wake_samples": s.wake_test_samples,
                "wake_max_no_answer": s.wake_test_max_no_answer,
                "network_lock_s": s.network_test_min_interval_s,
            },
            # Query way of device, network test and background check: the collector's read
            # channel, or the fallback over Zigbee2MQTT.
            "channel": "collector" if self.channel_ready(instance_id) else "z2m_get",
            # Devices without a readable value are tested with the basic read.
            "collector": self.collector_ready(instance_id),
            "replay": self.core.mode.value == "replay",
        }

    async def failures(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Failure codes per device in a period, from the history and the background
        checks."""
        instance_id = text_param(params, "instance_id")
        self.core.bridge_mirror(instance_id)
        since = params.get("since")
        if since is not None and (isinstance(since, bool) or not isinstance(since, int)):
            raise ApiInputError("since must be a time in ms")
        devices: dict[str, dict[str, int]] = {}

        def count(ieee: str, code: str, status: str | None) -> None:
            label = f"{code}|{status}" if status else code
            per = devices.setdefault(ieee, {})
            per[label] = per.get(label, 0) + 1

        tasks = 0
        for task in self.core.operations.history():
            if task.instance_id != instance_id or task.type not in TEST_TYPES:
                continue
            if since is not None and (task.finished_at or task.created_at) < since:
                break
            tasks += 1
            for row in _rows(task.result):
                for answer in row.get("answers") or ():
                    if isinstance(answer, Mapping) and answer.get("code"):
                        count(str(row.get("ieee")), str(answer["code"]), answer.get("status"))
        for ieee, answer in self.background.results(instance_id, since):
            if answer.get("code"):
                count(ieee, str(answer["code"]), answer.get("status"))
        return {
            "instance_id": instance_id,
            "since": since,
            "tasks": tasks,
            "devices": [
                {
                    "ieee": ieee,
                    "codes": [
                        {
                            "code": label.split("|")[0],
                            "status": label.split("|")[1] if "|" in label else None,
                            "count": n,
                        }
                        for label, n in sorted(codes.items(), key=lambda kv: -kv[1])
                    ],
                }
                for ieee, codes in sorted(devices.items())
            ],
        }


# -- helpers ---------------------------------------------------------------------------


def _offline(mirror: BridgeMirror, ieee: str) -> bool:
    availability = mirror.availability(ieee)
    return availability is not None and availability[0] == "offline"


def _channel_silent(answer: Answer) -> bool:
    """The collector's read channel did not answer this query at all."""
    return answer.query == COLLECTOR_READ and (answer.error or {}).get("code") == "channel_timeout"


def _summary(rows: list[dict[str, Any]], queries: int, devices: int) -> dict[str, Any]:
    """Network or device test result: counts, median, slowest single answer."""
    times = [float(a["ms"]) for r in rows for a in r["answers"] if a["ok"] and a["ms"] is not None]
    answered = sum(r["answered"] for r in rows)
    total = sum(r["total"] for r in rows)
    no_answer = [r for r in rows if r["answered"] == 0]
    reasons: dict[str, int] = {}
    for row in no_answer:
        reason = row.get("reason") or {}
        code = str(reason.get("code") or "other")
        label = f"{code}|{reason['status']}" if reason.get("status") else code
        reasons[label] = reasons.get(label, 0) + 1
    return {
        "kind": "devices",
        "queries": queries,
        "devices": devices,
        "tested": len(rows),
        "answered": answered,
        "total": total,
        "unanswered": total - answered,
        "always": sum(1 for r in rows if r["total"] and r["answered"] == r["total"]),
        "median_ms": _median(times),
        "slowest_ms": round(max(times), 1) if times else None,
        # Devices without any answer and why; "failed" marks the history entry.
        "failed": len(no_answer),
        "no_answer_reasons": reasons,
        # The read channel fell silent and the rest of the run used the fallback.
        "channel_lost": any(r.get("channel_lost") for r in rows),
        "rows": rows,
    }


def _rows(result: Mapping[str, Any] | None) -> list[Mapping[str, Any]]:
    if not result:
        return []
    if isinstance(result.get("rows"), list):
        return [r for r in result["rows"] if isinstance(r, Mapping)]
    if isinstance(result.get("device"), Mapping):
        return [result["device"]]
    if result.get("kind") == "e2e" and isinstance(result.get("answer"), Mapping):
        return [{"ieee": result.get("ieee"), "answers": [result["answer"]]}]
    return []


def _times(rows: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Time shares of a test: median device answer and radio time."""
    answers = [a for r in rows for a in r.get("answers") or () if a.get("ok")]
    response = _median([float(a["ms"]) for a in answers if a.get("ms") is not None])
    radio = _median([float(a["radio_ms"]) for a in answers if a.get("radio_ms") is not None])
    times: dict[str, Any] = {"response_ms": response, "radio_ms": radio, "z2m_ms": None}
    if radio is None:
        times["radio_reason"] = "no_collector_data"
        return times
    # The basic read has no answer over MQTT (its time is the radio time) and the
    # channel's answer comes from the collector, not Zigbee2MQTT: the share of Zigbee2MQTT
    # and MQTT comes from the queries with a device message only.
    via_mqtt = [
        a
        for r in rows
        if r.get("query") not in (BASIC_READ, COLLECTOR_READ)
        for a in r.get("answers") or ()
        if a.get("ok")
    ]
    mqtt_response = _median([float(a["ms"]) for a in via_mqtt if a.get("ms") is not None])
    mqtt_radio = _median([float(a["radio_ms"]) for a in via_mqtt if a.get("radio_ms") is not None])
    if mqtt_response is not None and mqtt_radio is not None:
        times["z2m_ms"] = max(0.0, round(mqtt_response - mqtt_radio, 1))
    return times


def _sections(answer: Answer) -> dict[str, Any]:
    """Measurable sections of an end-to-end query."""
    total = round(answer.response_ms, 1) if answer.response_ms is not None else None
    radio = round(answer.radio_ms, 1) if answer.radio_ms is not None else None
    rest = None
    if total is not None and radio is not None:
        rest = max(0.0, round(total - radio, 1))
    return {
        "total_ms": total,
        "radio_ms": radio,
        "radio_reason": None if radio is not None else "no_collector_data",
        # Zigbee2MQTT and MQTT together: AZD cannot tell them apart without the
        # collector's processing time; never shown as a split.
        "z2m_mqtt_ms": rest,
        "mqtt_ms": None,
        "mqtt_reason": "not_separable",
        "azd_ms": round(answer.azd_ms, 1) if answer.azd_ms is not None else None,
    }


def register_active_test_commands(core: Core) -> ActiveTests:
    """Register the test commands on ``core`` and return the service."""
    service = ActiveTests(core)
    ops = core.operations
    for name, desc in (
        (TYPE_DEVICE_TEST, "Gerätetest."),
        (TYPE_NETWORK_TEST, "Netztest (Router)."),
        (TYPE_WAKE_TEST, "Wake-up-Test."),
        (TYPE_E2E_TEST, "Ende-zu-Ende-Test."),
    ):
        ops.register_type(name, Impact.ACTIVE.value, desc)
    act = Impact.ACTIVE
    core.api.register_all(
        command(
            "test/device/start", "write", "Test a mains powered device.", service.start_device, act
        ),
        command(
            "test/network/start",
            "write",
            "Test all routers or a selection.",
            service.start_network,
            act,
        ),
        command(
            "test/wake/start", "write", "Wake-up test of a battery device.", service.start_wake, act
        ),
        command(
            "test/wake/cancel", "write", "Cancel the wake-up test of a device.", service.cancel_wake
        ),
        command(
            "test/e2e/start",
            "write",
            "End-to-end test over the next router.",
            service.start_e2e,
            act,
        ),
        command(
            "test/status", "read", "Running tests, wake-up queue, last results.", service.status
        ),
        command("test/failures", "read", "Failure codes per device and period.", service.failures),
    )
    return service
