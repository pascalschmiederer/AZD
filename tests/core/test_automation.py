"""Values for entities and notifications (``azd_core.automation``).

* network values without data are missing with a reason, never 0 or "ok".
* the values carry no device measurements.
* filter, summary window, correlation groups and the cool-down per
  event type, with tests just below and above the thresholds and a replay.
"""

from __future__ import annotations

import asyncio
import json
from itertools import pairwise
from pathlib import Path
from typing import Any

import pytest

from azd_core.automation import (
    DEFAULT_TYPES,
    NETWORK_KEYS,
    Notifier,
    device_values,
    event_severity,
    network_values,
    parse_notification_settings,
)
from azd_core.automation.notifications import MAX_DEVICES, MAX_GROUPS, NotificationSettings
from azd_core.automation.values import network_state_of
from azd_core.model import Certainty, DiagnosticEvent, EventType
from azd_core.replay_runner import build_replay, default_config

from .conftest import INSTANCE_ID, CoreFactory
from .test_no_sensor_data import IEEE, SENSOR_NAMES, SENSOR_VALUES, _feed

DATASETS = Path(__file__).resolve().parents[1] / "testdaten"
T0 = 1_767_225_600_000
MIN = 60_000


def _event(
    etype: EventType = EventType.RATING_CHANGED,
    *,
    at: int = T0,
    to_level: str = "critical",
    device: str = "0x00124b0000000001",
    correlation_id: str | None = None,
    **details: Any,
) -> DiagnosticEvent:
    if etype is EventType.RATING_CHANGED:
        details = {"to_level": to_level, **details}
    return DiagnosticEvent(
        instance_id=INSTANCE_ID,
        type=etype,
        at=at,
        certainty=Certainty.OBSERVED,
        summary=f"{etype.value} {device}",
        devices=(device,),
        details=details,
        correlation_id=correlation_id,
    )


# -- values ---------------------------------------------------------------------------------


def test_network_values_without_data_are_missing_not_zero(make_core: CoreFactory) -> None:
    core = make_core()

    async def run() -> dict[str, dict[str, Any]]:
        await core.start()
        values = await network_values(core, INSTANCE_ID)
        await core.stop()
        return values

    values = asyncio.run(run())
    assert set(values) == set(NETWORK_KEYS)
    for key, value in values.items():
        assert value["value"] is None, key
        assert value["state"] != "ok", key
        assert value["reason"], key
    assert values["response_time"]["period"] == "1h"
    assert values["network_state"]["reason"] == "no evaluation yet"


def test_only_requested_values_are_computed(make_core: CoreFactory) -> None:
    core = make_core()

    async def run() -> dict[str, dict[str, Any]]:
        await core.start()
        values = await network_values(core, INSTANCE_ID, {"coordinator", "unknown_key"})
        await core.stop()
        return values

    assert set(asyncio.run(run())) == {"coordinator"}


def test_conspicuous_devices_missing_without_a_rated_device(make_core: CoreFactory) -> None:
    """An evaluation without a rated device gives no "0 conspicuous devices"."""
    core = make_core()

    async def run(counts: dict[str, int]) -> dict[str, Any]:
        await core.start()
        core.diagnosis.last[INSTANCE_ID] = {"at": T0, "counts": counts, "events": []}
        values = await network_values(core, INSTANCE_ID, {"conspicuous_devices"})
        await core.stop()
        return values["conspicuous_devices"]

    missing = asyncio.run(run({"insufficient": 3}))
    assert missing["value"] is None
    assert missing["state"] == "insufficient_data"
    rated = asyncio.run(run({"insufficient": 3, "ok": 1}))
    assert rated["value"] == 0
    assert rated["state"] == "ok"


@pytest.mark.parametrize(
    ("counts", "incidents", "expected"),
    [
        (None, [], None),
        ({"ok": 0, "watch": 0, "warning": 0, "critical": 0, "insufficient": 3}, [], None),
        ({"ok": 4, "watch": 0, "warning": 0, "critical": 0, "insufficient": 1}, [], "ok"),
        ({"ok": 4, "watch": 1, "warning": 0, "critical": 0, "insufficient": 0}, [], "watch"),
        ({"ok": 4, "watch": 1, "warning": 1, "critical": 0, "insufficient": 0}, [], "warning"),
        ({"ok": 4, "watch": 0, "warning": 1, "critical": 1, "insufficient": 0}, [], "critical"),
        ({"ok": 4, "watch": 0, "warning": 0, "critical": 0, "insufficient": 0}, ["x"], "critical"),
        (None, ["mass_outage"], "critical"),
        ({"ok": 0, "limited": 4, "insufficient": 1}, [], "limited"),
        ({"ok": 0, "limited": 4, "watch": 1}, [], "watch"),
    ],
)
def test_network_state(
    counts: dict[str, int] | None, incidents: list[str], expected: str | None
) -> None:
    assert network_state_of(counts, incidents) == expected


def test_values_carry_no_sensor_data(make_core: CoreFactory) -> None:
    """The entity values of a device with sensor readings hold none of them."""
    core = make_core()

    async def run() -> str:
        await core.start()
        await _feed(core)
        network = await network_values(core, INSTANCE_ID)
        devices = await device_values(core, INSTANCE_ID, [IEEE])
        await core.stop()
        return json.dumps({"network": network, "devices": devices})

    text = asyncio.run(run())
    for name in SENSOR_NAMES:
        assert f'"{name}"' not in text, name
    for value in SENSOR_VALUES.values():
        assert str(value) not in text, value
    # The diagnostic value of the device is there: one answered request of 47.25 ms.
    parsed = json.loads(text)
    assert parsed["devices"][IEEE]["response_time"]["attributes"]["n"] == 1


def test_values_after_a_replay_match_the_diagnosis() -> None:
    """The network state equals the counts of the background evaluation."""

    async def run() -> tuple[dict[str, Any], dict[str, Any]]:
        session = build_replay(DATASETS / "coordinator_ausfall.json")
        await session.core.start()
        await session.transport.run()
        iid = session.core.config.instances[0].id
        values = await network_values(session.core, iid)
        last = session.core.diagnosis.last[iid]
        last_frame = session.core.infrastructure.monitor.state(iid).last_frame_at
        await session.core.stop()
        return values, {**last, "last_frame_at": last_frame}

    values, last = asyncio.run(run())
    # The coordinator value is as old as the last radio frame, not the query.
    assert isinstance(last["last_frame_at"], int)
    assert values["coordinator"]["observed_at"] == last["last_frame_at"]
    state = values["network_state"]
    assert state["attributes"]["counts"] == last["counts"]
    assert state["value"] == network_state_of(last["counts"], state["attributes"]["incidents"])
    assert state["observed_at"] == last["at"]
    counts = last["counts"]
    rated = any(counts.get(k, 0) for k in ("critical", "warning", "watch", "ok"))
    expected = counts.get("critical", 0) + counts.get("warning", 0) if rated else None
    assert values["conspicuous_devices"]["value"] == expected


# -- notification settings ----------------------------------------------------------------


def test_default_settings() -> None:
    settings = parse_notification_settings(None)
    assert settings == NotificationSettings()
    assert settings.cooldown_min == 15  # user decision: 15 min
    assert settings.min_severity == "warning"
    assert "capture_disturbed" not in settings.types
    assert settings.types == DEFAULT_TYPES


@pytest.mark.parametrize(
    ("field", "value", "ok"),
    [
        ("cooldown_min", 0, True),
        ("cooldown_min", 1440, True),
        ("cooldown_min", 1441, False),
        ("cooldown_min", -1, False),
        ("window_s", 3600, True),
        ("window_s", 3601, False),
        ("window_s", True, False),
        ("min_severity", "info", True),
        ("min_severity", "fatal", False),
        ("types", ["rating_changed"], True),
        ("types", ["no_such_type"], False),
        ("types", "rating_changed", False),
        ("enabled", "yes", False),
        ("other", 1, False),
    ],
)
def test_settings_are_validated(field: str, value: Any, ok: bool) -> None:
    if ok:
        assert parse_notification_settings({field: value}).to_dict()[field] == value
    else:
        with pytest.raises(ValueError, match=f"notifications.{field}"):
            parse_notification_settings({field: value})


def test_severity_of_events() -> None:
    assert event_severity(_event(to_level="critical")) == "critical"
    assert event_severity(_event(to_level="warning")) == "warning"
    assert event_severity(_event(to_level="normal")) == "info"
    mass = _event(EventType.MASS_OUTAGE, phase="start")
    assert event_severity(mass) == "critical"
    assert event_severity(_event(EventType.MASS_OUTAGE, phase="end")) == "info"
    host = _event(EventType.INFRASTRUCTURE_PROBLEM, kind="host_transport", phase="start")
    assert event_severity(host) == "warning"
    assert event_severity(_event(EventType.CAPTURE_DISTURBED)) == "info"
    assert event_severity(_event(EventType.STABILIZED)) == "info"


# -- notifier -----------------------------------------------------------------------------------


def test_filter_by_type_and_severity() -> None:
    notifier = Notifier(parse_notification_settings({"window_s": 0}))
    notifier.add(_event(to_level="normal"), T0)  # info, below warning
    notifier.add(_event(EventType.CAPTURE_DISTURBED), T0)  # not enabled
    assert notifier.flush(T0) == []
    assert notifier.stats.filtered == 2
    notifier.update(parse_notification_settings({"window_s": 0, "enabled": False}))
    notifier.add(_event(), T0)
    assert notifier.flush(T0) == []


def test_window_groups_events_of_one_type() -> None:
    """Window 60 s: events at +0 s and +59 s form one notification, +61 s a later one."""
    notifier = Notifier(parse_notification_settings({"cooldown_min": 0}))
    assert notifier.add(_event(device="0x0000000000000001"), T0) == T0 + MIN
    notifier.add(_event(device="0x0000000000000002", to_level="warning"), T0 + 59_000)
    assert notifier.flush(T0 + MIN - 1) == []
    [sent] = notifier.flush(T0 + MIN)
    assert sent.count == 2
    assert sent.severity == "critical"
    assert sent.devices == ["0x0000000000000001", "0x0000000000000002"]
    assert sent.key == f"{INSTANCE_ID}:rating_changed"
    notifier.add(_event(), T0 + 61_000)
    assert notifier.flush(T0 + 61_000 + MIN - 1) == []
    assert len(notifier.flush(T0 + 61_000 + MIN)) == 1


def test_related_errors_give_exactly_one_notification() -> None:
    """One correlation group (mass outage with its device events) -> one message."""
    notifier = Notifier(parse_notification_settings({"cooldown_min": 0}))
    notifier.add(_event(EventType.MASS_OUTAGE, correlation_id="g1", phase="start"), T0)
    for i in range(30):
        device = f"0x{i:016x}"
        notifier.add(_event(device=device, correlation_id="g1"), T0 + i * 1000)
    notifier.add(_event(EventType.COMMUNICATION_INTERRUPTED, correlation_id="g1"), T0 + 2000)
    [sent] = notifier.flush(T0 + 10 * MIN)
    assert sent.count == 32
    assert sent.type == "mass_outage"
    assert sent.correlation_id == "g1"
    assert set(sent.types) == {"mass_outage", "rating_changed", "communication_interrupted"}
    # The end of the group comes later: no second message for the same group.
    notifier.add(_event(EventType.MASS_OUTAGE, correlation_id="g1", phase="start"), T0 + 20 * MIN)
    assert notifier.flush(T0 + 30 * MIN) == []
    assert notifier.stats.late_correlated == 1


def test_new_problem_in_a_notified_group_gives_a_follow_up() -> None:
    """A new problem type in an already notified group is not swallowed; the
    end of a problem and repeats of a notified type are."""
    notifier = Notifier(parse_notification_settings({"window_s": 0}))
    notifier.add(_event(EventType.COMMUNICATION_INTERRUPTED, correlation_id="g1"), T0)
    [first] = notifier.flush(T0)
    assert first.type == "communication_interrupted"
    notifier.add(
        _event(EventType.INFRASTRUCTURE_PROBLEM, correlation_id="g1", kind="x", phase="start"),
        T0 + 60 * MIN,
    )
    [follow_up] = notifier.flush(T0 + 60 * MIN)
    assert follow_up.type == "infrastructure_problem"
    assert follow_up.correlation_id == "g1"
    notifier.add(_event(EventType.COMMUNICATION_INTERRUPTED, correlation_id="g1"), T0 + 61 * MIN)
    notifier.add(_event(EventType.MASS_OUTAGE, correlation_id="g1", phase="end"), T0 + 62 * MIN)
    assert notifier.flush(T0 + 90 * MIN) == []
    assert notifier.stats.late_correlated == 1  # the repeated type
    assert notifier.stats.filtered == 1  # the end is informational


def test_groups_in_the_cooldown_are_merged() -> None:
    """Five separate mass outages within the cool-down give two messages (the
    first one and one merged follow-up), not one every 15 minutes."""
    notifier = Notifier(parse_notification_settings({"window_s": 0}))
    sent = []
    for i in range(5):
        now = T0 + i * MIN
        notifier.add(_event(EventType.MASS_OUTAGE, correlation_id=f"g{i}", phase="start"), now)
        sent.extend(notifier.flush(now))
    sent.extend(notifier.flush(T0 + 15 * MIN))
    assert [n.sent_at for n in sent] == [T0, T0 + 15 * MIN]
    assert sent[1].count == 4
    assert sent[1].correlation_ids == ["g1", "g2", "g3", "g4"]
    assert notifier.stats.merged == 3
    assert notifier.pending() == 0


def test_waiting_groups_are_bounded() -> None:
    """The number of waiting groups is bounded; the rest is counted."""
    notifier = Notifier()
    for i in range(MAX_GROUPS + 5):
        notifier.add(_event(EventType.MASS_OUTAGE, correlation_id=f"g{i}"), T0)
    assert notifier.pending() == MAX_GROUPS
    assert notifier.stats.dropped == 5


def test_bounded_lists_keep_exact_count() -> None:
    notifier = Notifier(parse_notification_settings({"window_s": 0}))
    for i in range(MAX_DEVICES + 10):
        notifier.add(_event(device=f"0x{i:016x}"), T0)
    [sent] = notifier.flush(T0)
    assert sent.count == MAX_DEVICES + 10
    assert len(sent.devices) == MAX_DEVICES
    assert len(sent.summaries) == 10


def test_cooldown_per_type_just_below_and_above() -> None:
    """One notification per type in 15 min; at 14:59 deferred, at 15:00 sent."""
    notifier = Notifier(parse_notification_settings({"window_s": 0}))
    notifier.add(_event(), T0)
    assert len(notifier.flush(T0)) == 1
    notifier.add(_event(device="0x0000000000000002"), T0 + 15 * MIN - 1000)
    assert notifier.flush(T0 + 15 * MIN - 1000) == []
    assert notifier.next_due() == T0 + 15 * MIN
    assert notifier.flush(T0 + 15 * MIN - 1) == []
    [late] = notifier.flush(T0 + 15 * MIN)
    assert late.devices == ["0x0000000000000002"]
    # Another type is not held back by this cool-down.
    notifier.add(_event(EventType.TEST_FAILED), T0 + 15 * MIN + 1)
    assert len(notifier.flush(T0 + 15 * MIN + 1)) == 1


def test_cooldown_survives_a_restart() -> None:
    """The kept send times hold the cool-down in a new notifier; invalid,
    future and too old times are dropped."""
    first = Notifier(parse_notification_settings({"window_s": 0}))
    first.add(_event(), T0)
    assert len(first.flush(T0)) == 1
    kept = first.sent_times()
    assert kept == {"rating_changed": T0}
    again = Notifier(parse_notification_settings({"window_s": 0}))
    again.restore_sent_times(
        {
            **kept,
            "no_such_type": T0,
            "mass_outage": T0 + 60 * MIN,  # in the future
            "test_failed": T0 - 25 * 60 * MIN,  # older than the longest cool-down
            "stabilized": True,
        },
        T0 + MIN,
    )
    assert again.sent_times() == {"rating_changed": T0}
    again.add(_event(device="0x0000000000000002"), T0 + MIN)
    assert again.flush(T0 + MIN) == []
    assert len(again.flush(T0 + 15 * MIN)) == 1
    again.restore_sent_times(None, T0)  # nothing kept: nothing changes
    assert again.sent_times() == {"rating_changed": T0 + 15 * MIN}


def test_short_disturbances_stay_within_the_limit() -> None:
    """40 short disturbances in 2 h give at most one message per 15 min."""
    notifier = Notifier()
    sent = []
    events = 0
    for i in range(40):
        now = T0 + i * 3 * MIN
        level = "warning" if i % 2 == 0 else "normal"  # flapping: warning, back, warning
        notifier.add(_event(to_level=level, device=f"0x{i % 4:016x}"), now)
        events += level == "warning"
        sent.extend(notifier.flush(now))
    sent.extend(notifier.flush(T0 + 10 * 60 * MIN))
    assert len(sent) <= 120 // 15 + 1
    assert sum(n.count for n in sent) == events  # nothing lost, only grouped
    times = [n.sent_at for n in sent]
    assert all(b - a >= 15 * MIN for a, b in pairwise(times))


def test_replay_of_a_coordinator_failure_gives_one_notification() -> None:
    """With a replay: the coordinator failure of the data set (watchdog reset,
    collector restart, power-up reset, one correlation group) gives exactly one message;
    informational events (capabilities, data gap, stabilized) give none."""

    async def run() -> tuple[list[Any], int, Notifier]:
        session = build_replay(DATASETS / "coordinator_ausfall.json")
        notifier = Notifier()
        sent: list[Any] = []
        stored: list[DiagnosticEvent] = []

        def on_event(event: DiagnosticEvent) -> None:
            stored.append(event)
            now = session.clock.now_ms()
            notifier.add(event, now)
            sent.extend(notifier.flush(now))

        session.core.services.events.subscribe(on_event)
        await session.core.start()
        await session.transport.run()
        sent.extend(notifier.flush(session.clock.now_ms() + 60 * MIN))
        await session.core.stop()
        relevant = sum(
            1
            for e in stored
            if e.type.value in DEFAULT_TYPES and event_severity(e) in ("warning", "critical")
        )
        return sent, relevant, notifier

    sent, relevant, notifier = asyncio.run(run())
    assert relevant == 2  # two coordinator restarts in the data set
    [message] = sent
    assert message.type == "coordinator_reset"
    assert message.correlation_id is not None
    # The second restart belongs to the group already reported: counted, not sent again.
    assert message.count + notifier.stats.late_correlated == relevant


def test_replay_of_uncorrelated_short_disturbances_stays_within_the_limit(
    tmp_path: Path,
) -> None:
    """Without correlation: 40 short disturbances of the serial link and the
    stack within 2 h, one every 3 min, each its own disturbance group (stabilization
    after 2 min, so no two share a ``correlation_id``), give at most one message per
    type and 15 min; nothing is lost, every event is counted in a message."""
    data = json.loads((DATASETS / "stabil_klein.json").read_text())
    items = data["messages"]["items"]
    batches = [i for i in items if i["topic"].endswith("bridge/azd/events")]
    last = batches[-1]["payload"]
    start = items[-1]["at"] + MIN
    for i in range(40):
        at = start + i * 3 * MIN
        event = (
            {"type": "ncp_error", "t": at, "source": "ash", "status": 0x52}
            if i % 2 == 0
            else {"type": "stack_status", "t": at, "status": 0x0016}  # network down
        )
        items.append(
            {
                "at": at + 20,
                "topic": batches[-1]["topic"],
                "retained": False,
                "payload": {
                    **last,
                    "seq": last["seq"] + 1 + i,
                    "sent_at": at,
                    "events": [event],
                },
            }
        )
    path = tmp_path / "kurze_stoerungen.json"
    path.write_text(json.dumps(data))

    async def run() -> tuple[list[Any], list[DiagnosticEvent], Notifier]:
        config = default_config("zigbee2mqtt")
        config["diagnostics"] = {"infrastructure": {"stabilization_min": 2}}
        session = build_replay(path, config_data=config)
        notifier = Notifier()
        sent: list[Any] = []
        relevant: list[DiagnosticEvent] = []

        def on_event(event: DiagnosticEvent) -> None:
            now = session.clock.now_ms()
            if event.type.value in DEFAULT_TYPES and event_severity(event) != "info":
                relevant.append(event)
            notifier.add(event, now)
            sent.extend(notifier.flush(now))

        session.core.services.events.subscribe(on_event)
        await session.core.start()
        await session.transport.run()
        sent.extend(notifier.flush(session.clock.now_ms() + 60 * MIN))
        await session.core.stop()
        return sent, relevant, notifier

    sent, relevant, notifier = asyncio.run(run())
    assert len(relevant) == 40
    # The uncorrelated case: no two disturbances share a group.
    groups = [e.correlation_id for e in relevant]
    assert None not in groups
    assert len(set(groups)) == len(relevant)
    assert {e.type.value for e in relevant} == {"transport_failure", "stack_status"}
    for etype in ("transport_failure", "stack_status"):
        mine = [n for n in sent if n.type == etype]
        # 2 h of disturbances plus the end: at most one message per 15 min and type.
        assert 1 <= len(mine) <= 120 // 15 + 1, etype
        times = [n.sent_at for n in mine]
        assert all(b - a >= 15 * MIN for a, b in pairwise(times)), etype
    assert sum(n.count for n in sent) + notifier.stats.late_correlated == len(relevant)
    assert len(sent) < len(relevant) // 2
