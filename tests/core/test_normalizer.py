"""Normalization of the collector stream into the internal model."""

from __future__ import annotations

import asyncio
import json
from importlib import resources
from pathlib import Path

from azd_core.adapters.memory import MemoryStorage
from azd_core.adapters.replay import ReplayTransport, load_jsonl
from azd_core.model import DeviceKey, EventType, Observation, ObservationKind, Provenance, Quality
from azd_core.ports import InboundMessage
from azd_core.runtime import Core

from .conftest import INSTANCE_ID, CoreFactory, make_config

ROUTER = DeviceKey(INSTANCE_ID, "0x00124b0000000001")
SENSOR = DeviceKey(INSTANCE_ID, "0x00124b0000000002")


def _replay_example(core: Core) -> MemoryStorage:
    path = Path(str(resources.files("azd_core") / "examples" / "sample_batches.jsonl"))
    transport = ReplayTransport(load_jsonl(path))
    core.attach_transport(INSTANCE_ID, transport)

    async def run() -> None:
        await core.start()
        await transport.run()
        await core.stop()

    asyncio.run(run())
    storage = core.services.storage
    assert isinstance(storage, MemoryStorage)
    return storage


def _of(storage: MemoryStorage, key: DeviceKey, kind: ObservationKind) -> list[Observation]:
    return [o for o in storage.observations if o.device == key and o.kind is kind]


def test_counters_make_every_anomaly_visible(make_core: CoreFactory) -> None:
    core = make_core()
    _replay_example(core)
    stats = core.status()["instances"][0]["ingest"]
    assert stats["batches_accepted"] == 4
    assert stats["batches_duplicate"] == 1
    assert stats["batches_retained_ignored"] == 1
    assert stats["batches_lost"] == 1
    assert stats["collector_dropped_events"] == 4
    assert stats["events_unknown_type"] == 1
    assert stats["events_bad_time"] == 1


def test_events_for_gap_address_change_restart_capabilities(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core())
    types = [e.type for e in storage.events]
    # Missing batches, events the collector dropped and the restart are gaps.
    gaps = [e.details for e in storage.events if e.type is EventType.DATA_GAP]
    assert sorted(str(g.get("source", "batches")) for g in gaps) == [
        "batches",
        "collector_dropped",
        "collector_restart",
    ]
    assert types.count(EventType.ADDRESS_CHANGED) == 1
    assert types.count(EventType.COLLECTOR_RESTARTED) == 1
    assert types.count(EventType.CAPABILITY_CHANGED) == 2
    change = next(e for e in storage.events if e.type is EventType.ADDRESS_CHANGED)
    assert change.devices == (SENSOR.ieee,)
    assert change.details == {"from_nwk": 0x3C4D, "to_nwk": 0x5E6F}


def test_frames_resolve_devices_by_address_at_that_time(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core())
    lqi = _of(storage, SENSOR, ObservationKind.LINK_QUALITY)
    # Frame at T0+2000 via old address and at T0+59000 via the new address.
    assert [o.value for o in lqi] == [120, 110]


def test_missing_values_create_no_zero_observation(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core())
    assert all(o.value != 0 for o in _of(storage, SENSOR, ObservationKind.LINK_QUALITY))
    rtt = _of(storage, SENSOR, ObservationKind.ROUND_TRIP_TIME)
    assert len(rtt) == 1
    assert rtt[0].value is None
    assert rtt[0].unavailable_reason == "request ended with timeout"


def test_hops_direct_is_derived_relayed_is_estimated(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core())
    direct = _of(storage, ROUTER, ObservationKind.HOP_COUNT)[0]
    assert (direct.value, direct.provenance) == (1, Provenance.DERIVED)
    relayed = _of(storage, SENSOR, ObservationKind.HOP_COUNT)[0]
    assert (relayed.value, relayed.provenance, relayed.quality) == (
        2,
        Provenance.ESTIMATED,
        Quality.LIMITED,
    )
    last_hop = _of(storage, SENSOR, ObservationKind.LAST_HOP)[0]
    assert last_hop.value == ROUTER.ieee


def test_assumed_radius_is_configurable(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core(config=make_config(assumed_initial_radius=31)))
    assert _of(storage, SENSOR, ObservationKind.HOP_COUNT)[0].value == 3


def test_route_record_names_relays(make_core: CoreFactory) -> None:
    storage = _replay_example(make_core())
    route = _of(storage, SENSOR, ObservationKind.ROUTE_RECORD)[0]
    assert (route.value, route.quality) == (ROUTER.ieee, Quality.GOOD)


def test_rejected_batch_is_counted_with_reason(make_core: CoreFactory) -> None:
    core = make_core()
    asyncio.run(core.ingest(INSTANCE_ID, InboundMessage("t", b"{}", False, 1)))
    stats = core.status()["instances"][0]["ingest"]
    assert stats["batches_rejected"] == 1
    assert "schema" in stats["last_rejection"]


def _batch(collector: str, seq: int, t: int = 1_797_926_400_000) -> InboundMessage:
    payload = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": collector, "version": "0.0.0"},
        "seq": seq,
        "sent_at": t,
        "dropped": 0,
        "events": [],
    }
    return InboundMessage("t", json.dumps(payload).encode(), False, t)


def test_late_batch_reduces_lost_and_old_run_is_no_restart(make_core: CoreFactory) -> None:
    core = make_core()
    for message in (_batch("a", 0), _batch("a", 3), _batch("b", 0), _batch("a", 1)):
        asyncio.run(core.ingest(INSTANCE_ID, message))
    stats = core.status()["instances"][0]["ingest"]
    assert (stats["batches_lost"], stats["batches_late"]) == (1, 1)
    storage = core.services.storage
    assert isinstance(storage, MemoryStorage)
    types = [e.type for e in storage.events]
    assert types.count(EventType.COLLECTOR_RESTARTED) == 1
    assert types.count(EventType.DATA_GAP) == 1
