"""ZeroStack check and opt-in coordinator telemetry in the core.

What is sent, and when (``REQUIREMENTS.md``, "Sicherheit und Schutz des Produktivnetzes"):

- Nothing without a click. ``zerostack/check`` asks the collector for ONE ``SYS_PING``
  (the request Zigbee2MQTT itself sends at every start; no radio traffic) and
  ``zerostack/settings/update`` switches the telemetry. Both need ``write``, both are
  ``passive`` (only the serial link to the coordinator, never the radio) and both are
  blocked in replay and without a live MQTT connection.
- The stored wish is restored after a restart of Zigbee2MQTT: the collector
  reports its setting in every ``zerostack`` event; when it differs from the stored
  one, the core sends the setting again, at most every ``RESEND_S`` seconds. Only a
  wish the user switched on is ever restored; a fresh install sends nothing.

Two views of the telemetry:

- Live (``zerostack/devices``): the windows of the last ``PERIOD_MS`` in memory and the
  newest device table, for the device views and their ratings. Ratings follow the
  former project's thresholds (``LATENCY_ZS_*``, ``LATENCY_DUP_MIN``) and are hints
  only, never a device failure; the link values describe the link to the LAST hop, so
  ``link_retries`` and ``weak_signal`` are only given to devices the coordinator hears
  directly (topology ``last_hop`` "self").
- History (``zerostack/history``): the same windows summed into 5-minute buckets in the
  database (``history.py``), kept as long as the 5-minute values (default 14 days),
  for 1 h, 24 h, 7 d and 14 d. Formerly the telemetry was only kept in memory; a
  restart then lost it, and nothing could be compared over days (firmware updates).
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from collections import deque
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError, ApiUnavailableError, Impact, command
from ..params import instance_param, int_param, optional_ieee
from ..ports import TransportKind
from ..statefile import load_json, state_path, write_atomic
from ..storage import StorageError
from .history import PERIODS, ZsHistory, ZsQuery, combine, history_view
from .wire import ZeroStackEvent

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: MQTT topic of the collector's settings, relative to the base topic (collector contract).
CONFIG_TOPIC = "bridge/azd/config"
STATE_FILE = "azd-zerostack.json"
MAX_STATE_BYTES = 64 * 1024
#: Least time between two repetitions of the same setting.
RESEND_S = 30.0
#: How long a check or a switch waits for the collector's answer.
ANSWER_TIMEOUT_S = 10.0
#: Least time between two checks; the collector ignores a check within 10 s as well.
CHECK_GAP_S = 10.0
#: The collector repeats its state every 5 min; without one for this long after a run
#: started, it is too old to know ZeroStack.
OUTDATED_AFTER_MS = 6 * 60_000
#: Telemetry kept per device (and shown) for this period.
PERIOD_MS = 24 * 3_600_000
#: Upper bounds of what is kept in memory.
MAX_DEVICES = 1024
MAX_WINDOWS = 24 * 60
TOPO_INTERVAL_DEFAULT_S = 300

# Thresholds of the former project (const.py: LATENCY_ZS_MIN_SENT, LATENCY_ZS_RETRY_RATIO,
# LATENCY_ZS_RSSI_MIN_SAMPLES, LATENCY_ZS_WEAK_RSSI, LATENCY_LINK_WEAK_LQI, LATENCY_DUP_MIN).
MIN_SENT = 10
RETRY_RATIO = 0.30
RSSI_MIN_SAMPLES = 5
WEAK_RSSI = -85
WEAK_LQI = 55
DUP_MIN = 30

#: Fields of the collector status passed on by ``zerostack/status``. ``topo_off`` with
#: ``topo_retry_at``: reading paused, tried again then; without (older collector):
#: off until Zigbee2MQTT restarts. Same for ``dup_*``.
_STATUS_KEYS = (
    "have",
    "features",
    "nodes",
    "topo_at",
    "topo_n",
    "topo_off",
    "dup_off",
    "topo_error",
    "dup_error",
    "topo_fails",
    "dup_fails",
    "topo_retry_at",
    "dup_retry_at",
)

#: The ZeroStack states of the telemetry that end a switch (anything but "starting").
_SETTLED = frozenset({"off", "on", "unsupported", "refused", "error"})


@dataclass
class _Instance:
    """What the core knows about the ZeroStack of one instance."""

    #: Collector status (last ``zerostack`` event) and the run it came from.
    status: dict[str, Any] | None = None
    status_run: str | None = None
    status_at: int | None = None
    #: First batch time of the current collector run (to tell an outdated collector).
    run: str | None = None
    run_since: int | None = None
    last_sent_at: int | None = None
    last_check_at: int | None = None
    links: dict[str, deque[tuple[int, dict[str, Any]]]] = field(default_factory=dict)
    topo: dict[str, dict[str, Any]] = field(default_factory=dict)
    topo_meta: dict[str, Any] | None = None
    dups: dict[str, deque[tuple[int, int, int]]] = field(default_factory=dict)
    overflow: deque[tuple[int, int]] = field(default_factory=deque)
    waiters: list[tuple[asyncio.Future[None], Any]] = field(default_factory=list)


class ZeroStackService:
    """Commands, stored wish and in-memory telemetry of every instance."""

    def __init__(self, core: Core) -> None:
        self.core = core
        #: Scale of the waiting times (tests make them short).
        self.time_scale = 1.0
        #: Stored per instance: ``telemetry``, ``topo_interval``, ``detected``, ``checked_at``.
        self.stored: dict[str, dict[str, Any]] = {}
        self._path: Path | None = None
        self._loaded = False
        self._instances: dict[str, _Instance] = {}
        self._tasks: set[asyncio.Task[None]] = set()
        #: Open 5-minute buckets of the history; closed ones go to the storage.
        self.history = ZsHistory()

    # -- state file -----------------------------------------------------------------

    async def load(self) -> None:
        """Read ``azd-zerostack.json`` next to the database (memory only without one)."""
        if self._loaded:
            return
        self._loaded = True
        self._path = state_path(self.core.services.storage, STATE_FILE)
        await load_json(self._path, MAX_STATE_BYTES, self._apply, "zerostack state")

    def _apply(self, data: Any) -> None:
        instances = data.get("instances") if isinstance(data, dict) else None
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        for instance_id, entry in instances.items():
            if not isinstance(entry, dict):
                continue
            detected = entry.get("detected")
            interval = entry.get("topo_interval")
            checked_at = entry.get("checked_at")
            self.stored[str(instance_id)] = {
                "telemetry": entry.get("telemetry") is True,
                "topo_interval": interval
                if isinstance(interval, int) and 60 <= interval <= 3600
                else TOPO_INTERVAL_DEFAULT_S,
                "detected": detected if detected in ("yes", "no") else None,
                "checked_at": checked_at if isinstance(checked_at, int) else None,
            }

    async def _save(self) -> None:
        if self._path is None:
            return
        text = json.dumps({"instances": self.stored}, sort_keys=True)
        try:
            await asyncio.to_thread(write_atomic, self._path, text)
        except OSError:
            _LOGGER.exception("writing %s failed", self._path)

    async def close(self) -> None:
        # The storage closes after this service and writes what it was given.
        self._store(self.history.take_all())
        for task in list(self._tasks):
            task.cancel()
        for task in list(self._tasks):
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task

    def forget(self, instance_id: str) -> None:
        """Instance stopped (also on every reload of its HA entry): its open buckets go to
        the storage, the stored wish and check result stay."""
        self._store(self.history.take_all(instance_id))
        self._instances.pop(instance_id, None)

    def count_instance(self, instance_id: str) -> int:
        return int(instance_id in self.stored)

    def instance_ids(self) -> set[str]:
        return set(self.stored)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the stored wish and check result of a deleted instance (its history
        rows go with the database rows of the instance)."""
        self.history.take_all(instance_id)
        self._instances.pop(instance_id, None)
        if self.stored.pop(instance_id, None) is None:
            return 0
        await self._save()
        return 1

    def _store(self, rows: list[Any]) -> None:
        if rows:
            self.core.services.storage.append_zerostack(rows)

    def _inst(self, instance_id: str) -> _Instance:
        return self._instances.setdefault(instance_id, _Instance())

    def _stored(self, instance_id: str) -> dict[str, Any]:
        return self.stored.setdefault(
            instance_id,
            {
                "telemetry": False,
                "topo_interval": TOPO_INTERVAL_DEFAULT_S,
                "detected": None,
                "checked_at": None,
            },
        )

    # -- input from the collector ---------------------------------------------------

    def on_batch(
        self, instance_id: str, run: str | None, events: list[ZeroStackEvent], received_at: int
    ) -> None:
        """One accepted collector batch: take its ZeroStack events, then sync the setting."""
        inst = self._inst(instance_id)
        if run is not None and run != inst.run:
            inst.run, inst.run_since = run, received_at
        changed = False
        for event in events:
            if event.kind == "zerostack":
                changed |= self._status(instance_id, inst, run, event, received_at)
            elif event.kind == "zs_link":
                self._link(inst, event)
                self.history.add_link(instance_id, event.t, event.data)
            elif event.kind == "zs_topology":
                self._topology(inst, event)
                self.history.add_topology(instance_id, event.t, event.data)
            elif event.kind == "zs_duplicates":
                self._duplicates(inst, event)
                self.history.add_duplicates(instance_id, event.t, event.data)
        if changed:
            self.core.push_update_infra(instance_id)
        self._store(self.history.take_closed(received_at))
        self._sync(instance_id, inst, received_at)

    def _status(
        self, instance_id: str, inst: _Instance, run: str | None, event: ZeroStackEvent, at: int
    ) -> bool:
        data = dict(event.data)
        before = inst.status
        inst.status, inst.status_run, inst.status_at = data, run, at
        stored = self._stored(instance_id)
        result = (data["detected"], data["checked_at"])
        if (
            result[0] in ("yes", "no")
            and result[1] is not None
            and (stored["detected"], stored["checked_at"]) != result
        ):
            stored["detected"], stored["checked_at"] = result
            self._spawn(self._save())
        if data["state"] == "refused" and stored["telemetry"]:
            # The coordinator granted bits never asked for. Restoring the wish after every
            # restart of Zigbee2MQTT would repeat the emergency reset each time.
            _LOGGER.warning(
                "instance %s: the coordinator refused the ZeroStack request as expected; "
                "telemetry is switched off and stays off until switched on again",
                instance_id,
            )
            stored["telemetry"] = False
            self._spawn(self._save())
        for future, done in list(inst.waiters):
            if not future.done() and done(data):
                future.set_result(None)
        if before is None:
            return True
        keys = (
            "detected",
            "checked_at",
            "check_error",
            "telemetry",
            "state",
            "have",
            "nodes",
            "topo_at",
            "topo_n",
            "topo_off",
            "dup_off",
            "topo_error",
            "dup_error",
            "topo_retry_at",
            "dup_retry_at",
        )
        return any(before.get(k) != data.get(k) for k in keys)

    def _link(self, inst: _Instance, event: ZeroStackEvent) -> None:
        ieee = event.data["ieee"]
        windows = inst.links.get(ieee)
        if windows is None:
            if len(inst.links) >= MAX_DEVICES:
                return
            windows = inst.links[ieee] = deque(maxlen=MAX_WINDOWS)
        windows.append((event.t, dict(event.data)))

    def _topology(self, inst: _Instance, event: ZeroStackEvent) -> None:
        # The newest snapshot replaces the old one: it is the coordinator's view at that time.
        inst.topo = {row["ieee"]: {**row, "at": event.t} for row in event.data["entries"]}
        inst.topo_meta = {
            "at": event.t,
            "n": len(event.data["entries"]),
            "pages": event.data["pages"],
            "generation": event.data["generation"],
        }

    def _duplicates(self, inst: _Instance, event: ZeroStackEvent) -> None:
        if event.data["overflow"]:
            inst.overflow.append((event.t, event.data["overflow"]))
            while len(inst.overflow) > MAX_WINDOWS:
                inst.overflow.popleft()
        for row in event.data["entries"]:
            windows = inst.dups.get(row["ieee"])
            if windows is None:
                if len(inst.dups) >= MAX_DEVICES:
                    continue
                windows = inst.dups[row["ieee"]] = deque(maxlen=MAX_WINDOWS)
            windows.append((event.t, row["aps"], row["nwk"]))

    # -- the stored setting ---------------------------------------------------------

    def _sync(self, instance_id: str, inst: _Instance, now: int) -> None:
        """Send the stored setting again when the collector of this run reports another one."""
        stored = self.stored.get(instance_id)
        status = inst.status
        if stored is None or status is None or inst.status_run != inst.run:
            return
        wanted = stored["telemetry"]
        differs = status["telemetry"] != wanted or (
            wanted and status["topo_interval"] != stored["topo_interval"]
        )
        if not differs or status["detected"] == "unavailable":
            return
        if inst.last_sent_at is not None and now - inst.last_sent_at < RESEND_S * 1000:
            return
        if not self._can_send(instance_id):
            return
        inst.last_sent_at = now
        _LOGGER.info("instance %s: restoring the ZeroStack telemetry setting", instance_id)
        self._spawn(self._publish(instance_id, self._config_message(stored), quiet=True))

    @staticmethod
    def _config_message(stored: Mapping[str, Any]) -> dict[str, Any]:
        return {
            "action": "zerostack_config",
            "telemetry": bool(stored["telemetry"]),
            "topo_interval": stored["topo_interval"],
        }

    def _spawn(self, coro: Any) -> None:
        task = asyncio.get_running_loop().create_task(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def _live(self, instance_id: str) -> Any:
        """The transport that may send, or ``unavailable`` (replay, no connection, Z2M offline)."""
        if self.core.mode.value == "replay":
            raise ApiUnavailableError("replay: nothing is sent to the coordinator")
        transport = self.core.transport_for(instance_id)
        if transport is None or transport.kind is TransportKind.REPLAY:
            raise ApiUnavailableError("the instance has no live MQTT connection")
        if not transport.state().connected:
            raise ApiUnavailableError("the MQTT connection is down")
        if self.core.bridge_mirror(instance_id).state == "offline":
            raise ApiUnavailableError("Zigbee2MQTT is offline")
        return transport

    def _can_send(self, instance_id: str) -> bool:
        try:
            self._live(instance_id)
        except ApiUnavailableError:
            return False
        return True

    async def _publish(
        self, instance_id: str, message: Mapping[str, Any], *, quiet: bool = False
    ) -> None:
        try:
            transport = self._live(instance_id)
            topic = f"{self.core.bridge_mirror(instance_id).base_topic}/{CONFIG_TOPIC}"
            await transport.publish(topic, json.dumps(message).encode(), retain=False)
        except Exception:
            if not quiet:
                raise
            _LOGGER.warning("instance %s: sending the ZeroStack setting failed", instance_id)

    async def _wait(self, inst: _Instance, done: Any) -> bool:
        future: asyncio.Future[None] = asyncio.get_running_loop().create_future()
        entry = (future, done)
        inst.waiters.append(entry)
        try:
            await asyncio.wait_for(future, ANSWER_TIMEOUT_S * self.time_scale)
            return True
        except TimeoutError:
            return False
        finally:
            inst.waiters.remove(entry)

    # -- views ----------------------------------------------------------------------

    def telemetry_view(self, instance_id: str) -> dict[str, Any]:
        """State for ``coordinator/info`` and ``zerostack/status``."""
        inst = self._inst(instance_id)
        stored = self._stored(instance_id)
        status = inst.status if inst.status_run == inst.run else None
        now = self.core.services.clock.now_ms()
        normalizer = self.core.normalizer(instance_id)
        detected = stored["detected"]
        if status is not None and status["detected"] in ("yes", "no", "unavailable"):
            detected = status["detected"]
        state: str
        reason: str | None = None
        if status is None:
            batches = normalizer is not None and normalizer.stats.last_batch_at is not None
            if not batches:
                state, reason = "unavailable", "no_collector"
            elif inst.run_since is not None and now - inst.run_since > OUTDATED_AFTER_MS:
                state, reason = "unavailable", "collector_outdated"
            else:
                state, reason = "unavailable", "waiting"
        elif status["detected"] == "unavailable":
            state, reason = "unavailable", "not_zstack"
        elif status["state"] != "off" or status["telemetry"]:
            state = status["state"]
        elif detected == "yes":
            state = "off"
        elif detected == "no":
            state, reason = "unavailable", "not_zerostack"
        else:
            state = "not_checked"
        overflow = sum(n for t, n in inst.overflow if t >= now - PERIOD_MS)
        out: dict[str, Any] = {
            "state": state,
            "reason": reason,
            "detected": detected,
            "checked_at": (status or {}).get("checked_at") or stored["checked_at"],
            "check_error": (status or {}).get("check_error"),
            "wanted": stored["telemetry"],
            "topo_interval": stored["topo_interval"],
            "can_check": status is not None and status["detected"] != "unavailable",
            "dup_overflow": overflow,
            "period_ms": PERIOD_MS,
        }
        for key in _STATUS_KEYS:
            out[key] = (status or {}).get(key)
        return out

    def _topo_fresh(self, inst: _Instance, view: Mapping[str, Any]) -> bool:
        """The device table is read on schedule: telemetry on, reading not switched off and
        the newest snapshot at most two read intervals old (plus a minute of clock skew)."""
        meta = inst.topo_meta
        if view["state"] != "on" or view.get("topo_off") or meta is None:
            return False
        limit = 2 * int(view["topo_interval"]) * 1000 + 60_000
        return self.core.services.clock.now_ms() - int(meta["at"]) <= limit

    def device_view(self, instance_id: str, ieee: str) -> dict[str, Any] | None:
        """Telemetry of one device over ``PERIOD_MS``; ``None`` without any."""
        inst = self._inst(instance_id)
        since = self.core.services.clock.now_ms() - PERIOD_MS
        link = _sum_links(inst.links.get(ieee), since)
        topo = inst.topo.get(ieee)
        dup = None
        windows = inst.dups.get(ieee)
        if windows:
            aps = sum(a for t, a, _ in windows if t >= since)
            nwk = sum(n for t, _, n in windows if t >= since)
            if aps or nwk:
                dup = {"aps": aps, "nwk": nwk}
        if link is None and topo is None and dup is None:
            return None
        return {
            "source": "coordinator_zerostack",
            "link": link,
            "topo": None if topo is None else {k: v for k, v in topo.items() if k != "ieee"},
            "dup": dup,
            "direct": None if topo is None else topo.get("last_hop") == "self",
            "notes": rate(link, topo, dup),
            "period_ms": PERIOD_MS,
        }

    # -- commands -------------------------------------------------------------------

    async def cmd_status(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        return {"instance_id": instance_id, **self.telemetry_view(instance_id)}

    async def cmd_check(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Ask the collector for one SYS_PING (MT_CAP_ZS) and wait for the answer."""
        instance_id = instance_param(self.core.config, params)
        view = self.telemetry_view(instance_id)
        if not view["can_check"]:
            raise ApiUnavailableError(f"no check possible: {view['reason'] or view['state']}")
        inst = self._inst(instance_id)
        now = self.core.services.clock.now_ms()
        if inst.last_check_at is not None and now - inst.last_check_at < CHECK_GAP_S * 1000:
            raise ApiUnavailableError("a check ran a moment ago; try again in a few seconds")
        self._live(instance_id)
        inst.last_check_at = now
        before = (inst.status or {}).get("checked_at")
        _LOGGER.info("instance %s: ZeroStack check requested", instance_id)
        await self._publish(instance_id, {"action": "zerostack_check"})
        answered = await self._wait(
            inst, lambda data: data["checked_at"] is not None and data["checked_at"] != before
        )
        return {
            "instance_id": instance_id,
            **self.telemetry_view(instance_id),
            "answered": answered,
        }

    async def cmd_update(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Switch the telemetry; switching on needs a confirmed ZeroStack."""
        instance_id = instance_param(self.core.config, params)
        telemetry = params.get("telemetry")
        if not isinstance(telemetry, bool):
            raise ApiInputError("telemetry must be true or false")
        stored = self._stored(instance_id)
        interval = (
            int_param(params, "topo_interval", 60, 3600)
            if params.get("topo_interval") is not None
            else stored["topo_interval"]
        )
        view = self.telemetry_view(instance_id)
        if telemetry and view["detected"] != "yes":
            raise ApiUnavailableError("ZeroStack is not confirmed; run the check first")
        if telemetry and view["reason"] in ("no_collector", "collector_outdated", "not_zstack"):
            raise ApiUnavailableError(f"telemetry not possible: {view['reason']}")
        self._live(instance_id)
        wish = {**stored, "telemetry": telemetry, "topo_interval": interval}
        inst = self._inst(instance_id)
        # Sent first: a failed publish leaves the stored wish as it was.
        await self._publish(instance_id, self._config_message(wish))
        inst.last_sent_at = self.core.services.clock.now_ms()
        stored["telemetry"], stored["topo_interval"] = telemetry, interval
        await self._save()
        _LOGGER.info(
            "instance %s: ZeroStack telemetry switched %s",
            instance_id,
            "on" if telemetry else "off",
        )
        answered = await self._wait(
            inst,
            lambda data: data["telemetry"] == telemetry and data["state"] in _SETTLED,
        )
        self.core.push_update_infra(instance_id)
        return {
            "instance_id": instance_id,
            **self.telemetry_view(instance_id),
            "answered": answered,
        }

    async def cmd_devices(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ieee = optional_ieee(params)
        inst = self._inst(instance_id)
        if ieee is not None:
            devices = {ieee: self.device_view(instance_id, ieee)}
        else:
            keys = set(inst.links) | set(inst.topo) | set(inst.dups)
            devices = {k: self.device_view(instance_id, k) for k in sorted(keys)}
        view = self.telemetry_view(instance_id)
        return {
            "instance_id": instance_id,
            "source": "coordinator_zerostack",
            "state": view["state"],
            "topo": inst.topo_meta,
            "topo_fresh": self._topo_fresh(inst, view),
            "devices": {k: v for k, v in devices.items() if v is not None},
            "period_ms": PERIOD_MS,
        }

    async def cmd_history(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Stored telemetry over 1 h, 24 h, 7 d or 14 d, of all devices or of one."""
        instance_id = instance_param(self.core.config, params)
        ieee = optional_ieee(params)
        period = params.get("period", "24h")
        if not isinstance(period, str) or period not in PERIODS:
            raise ApiInputError(f"period must be one of {', '.join(PERIODS)}")
        span, size = PERIODS[period]
        now = self.core.services.clock.now_ms()
        start = now - span
        start -= start % size
        query = ZsQuery(instance_id, start, now, ieee, size)
        try:
            stored = await self.core.services.storage.query_zerostack(query)
        except (StorageError, RuntimeError) as err:
            raise ApiUnavailableError(str(err)) from err
        rows = combine(stored, self.history.open_rows(query), ieee)
        return {
            "instance_id": instance_id,
            **history_view(
                rows, period=period, start=start, end=now, size=size, ieee=ieee, min_sent=MIN_SENT
            ),
        }


def _sum_links(
    windows: deque[tuple[int, dict[str, Any]]] | None, since: int
) -> dict[str, Any] | None:
    if not windows:
        return None
    total = {"n": 0, "sent": 0, "fail": 0, "noack": 0, "aps": 0, "rssi_n": 0, "rssi_sum": 0}
    mac = [0, 0, 0, 0]
    rssi_min: int | None = None
    rssi_last: int | None = None
    for t, w in windows:
        if t < since:
            continue
        for key in total:
            total[key] += w[key]
        for i in range(4):
            mac[i] += w["mac"][i]
        if w["rssi_min"] is not None and (rssi_min is None or w["rssi_min"] < rssi_min):
            rssi_min = w["rssi_min"]
        if w["rssi_last"] is not None:
            rssi_last = w["rssi_last"]
    if total["n"] == 0:
        return None
    retried = mac[1] + mac[2] + mac[3]
    rssi_n = total["rssi_n"]
    return {
        "n": total["n"],
        "sent": total["sent"],
        "fail": total["fail"],
        "noack": total["noack"],
        "aps": total["aps"],
        "mac": {str(i): mac[i] for i in range(4)},
        "retried": retried,
        "retried_pct": round(100 * retried / total["sent"], 1) if total["sent"] else None,
        "rssi": {
            "n": rssi_n,
            "mean": round(total["rssi_sum"] / rssi_n, 1),
            "min": rssi_min,
            "last": rssi_last,
        }
        if rssi_n
        else None,
    }


def rate(
    link: Mapping[str, Any] | None, topo: Mapping[str, Any] | None, dup: Mapping[str, Any] | None
) -> list[str]:
    """Hints of the former project: ``link_retries``, ``weak_signal``, ``dup_repeats``.

    The coordinator's readings describe the link to the LAST hop, so the two link hints
    are only given to a device it hears directly (topology ``last_hop`` "self").
    """
    notes: list[str] = []
    if topo is not None and topo.get("last_hop") == "self":
        sent = link["sent"] if link is not None else 0
        if link is not None and sent >= MIN_SENT and link["retried"] / sent >= RETRY_RATIO:
            notes.append("link_retries")
        rssi, lqi = topo.get("rssi"), topo.get("lqi")
        signal = link["rssi"] if link is not None else None
        if rssi is None and signal and signal["n"] >= RSSI_MIN_SAMPLES:
            rssi = signal["mean"]
        if (rssi is not None and rssi <= WEAK_RSSI) or (lqi is not None and lqi < WEAK_LQI):
            notes.append("weak_signal")
    if dup is not None and dup["aps"] + dup["nwk"] >= DUP_MIN:
        notes.append("dup_repeats")
    return notes


def register_zerostack_commands(core: Core) -> ZeroStackService:
    """Register the commands; returns the service (``core.zerostack``)."""
    service = ZeroStackService(core)
    core.api.register_all(
        command(
            "zerostack/status",
            "read",
            "ZeroStack detection and telemetry state of an instance.",
            service.cmd_status,
        ),
        command(
            "zerostack/check",
            "write",
            "Ask the coordinator once whether it runs ZeroStack (SYS_PING, MT_CAP_ZS).",
            service.cmd_check,
            Impact.PASSIVE,
        ),
        command(
            "zerostack/settings/update",
            "write",
            "Switch the ZeroStack coordinator telemetry on or off (opt-in).",
            service.cmd_update,
            Impact.PASSIVE,
        ),
        command(
            "zerostack/devices",
            "read",
            "Coordinator telemetry per device: first hop, coordinator view, repeats.",
            service.cmd_devices,
        ),
        command(
            "zerostack/history",
            "read",
            "Stored coordinator telemetry over 1 h, 24 h, 7 d or 14 d, per instance or device.",
            service.cmd_history,
        ),
    )
    return service


__all__ = ["ZeroStackService", "rate", "register_zerostack_commands"]
