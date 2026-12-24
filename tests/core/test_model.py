"""Internal data model v1: identities, observations, events, capabilities."""

from __future__ import annotations

import pytest

from azd_core.model import (
    SCHEMA_VERSION,
    Capability,
    CapabilitySet,
    CapabilityState,
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    IdentityRegistry,
    ModelError,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Unit,
    normalize_ieee,
    validate_nwk,
)

from .conftest import INSTANCE_ID

OTHER_INSTANCE = "00000000-0000-4000-8000-000000000002"
A, B = "0x00124b0000000001", "0x00124b0000000002"


def test_ieee_is_normalized() -> None:
    assert normalize_ieee("0x00124B0000000001") == A
    assert normalize_ieee("00124b0000000001") == A
    for bad in ("0x123", 42, "zz124b0000000001"):
        with pytest.raises(ModelError):
            normalize_ieee(bad)


@pytest.mark.parametrize("bad", [-1, 0x10000, True, "1"])
def test_invalid_network_address(bad: object) -> None:
    with pytest.raises(ModelError):
        validate_nwk(bad)


def test_device_key_separates_instances() -> None:
    assert DeviceKey(INSTANCE_ID, A) != DeviceKey(OTHER_INSTANCE, A)
    with pytest.raises(ModelError):
        DeviceKey("not-a-uuid", A)


def _obs(value: float | None, reason: str | None = None) -> Observation:
    return Observation(
        DeviceKey(INSTANCE_ID, A),
        ObservationKind.LINK_QUALITY,
        1000,
        value,
        Unit.LQI,
        Provenance.COORDINATOR,
        "test",
        Quality.GOOD,
        reason,
    )


def test_missing_value_requires_reason_never_zero() -> None:
    unavailable = _obs(None, "not reported")
    assert not unavailable.available
    with pytest.raises(ModelError):
        _obs(None)
    with pytest.raises(ModelError):
        _obs(0, "contradiction")


def test_observation_roundtrip_and_version_check() -> None:
    original = _obs(120)
    data = original.to_dict()
    assert data["schema_version"] == SCHEMA_VERSION
    assert Observation.from_dict(data) == original
    with pytest.raises(ModelError):
        Observation.from_dict({**data, "schema_version": 99})
    with pytest.raises(ModelError):
        Observation.from_dict({**data, "kind": "nonsense"})


def test_address_timeline_resolves_by_time() -> None:
    reg = IdentityRegistry()
    a, b = DeviceKey(INSTANCE_ID, A), DeviceKey(INSTANCE_ID, B)
    assert reg.observe_address(a, 0x1111, 100) == "new"
    assert reg.observe_address(a, 0x1111, 150) == "unchanged"
    assert reg.observe_address(a, 0x2222, 200) == "changed"
    assert reg.observe_address(a, 0x3333, 120) == "late"
    assert reg.resolve(INSTANCE_ID, 0x1111, 199) == a
    assert reg.resolve(INSTANCE_ID, 0x1111, 200) is None
    assert reg.resolve(INSTANCE_ID, 0x2222, 250) == a
    # Address reuse by another device closes the old holder's assignment.
    assert reg.observe_address(b, 0x2222, 300) == "new"
    assert reg.resolve(INSTANCE_ID, 0x2222, 250) == a
    assert reg.resolve(INSTANCE_ID, 0x2222, 301) == b
    assert reg.address_at(a, 301) is None
    assert reg.resolve(OTHER_INSTANCE, 0x2222, 301) is None
    assert [x.nwk for x in reg.history(a)] == [0x1111, 0x2222]


def test_event_keeps_fact_and_suspicion_apart_and_roundtrips() -> None:
    event = DiagnosticEvent(
        INSTANCE_ID, EventType.DATA_GAP, 5, Certainty.SUSPECTED, "gap", devices=(A.upper(),)
    )
    assert event.devices == (A,)
    assert DiagnosticEvent.from_dict(event.to_dict()) == event
    with pytest.raises(ModelError):
        DiagnosticEvent(INSTANCE_ID, EventType.DATA_GAP, 5, Certainty.OBSERVED, "")


def test_capabilities_default_unknown_and_report_changes() -> None:
    caps = CapabilitySet()
    assert caps.state("hops") is CapabilityState.UNKNOWN
    assert caps.update(Capability("hops", CapabilityState.AVAILABLE, 1))
    assert not caps.update(Capability("hops", CapabilityState.AVAILABLE, 2))
    assert caps.update(Capability("hops", CapabilityState.UNSUPPORTED, 3, "no trailer"))
