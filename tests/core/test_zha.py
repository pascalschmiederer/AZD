"""ZHA as data source, from plain data in the format of ``zha/devices``."""

from __future__ import annotations

import asyncio
import copy
import json
from collections.abc import Awaitable, Callable
from typing import Any

import jsonschema
import pytest

from azd_core.api import ApiEvent, ApiRequest, ApiUnavailableError
from azd_core.config import parse_config
from azd_core.export.builder import DATA_KINDS
from azd_core.model import EventQuery, EventType, ObservationKind, Resolution, StatsQuery
from azd_core.networkmap.state import InstanceMap
from azd_core.ports import Principal
from azd_core.runtime import Core
from azd_core.zha import ZHA_NETWORK_KEY, ZhaInventory, ZhaSnapshot
from azd_core.zha.inventory import lqi_of, parse_device, parse_devices
from azd_core.zha.service import ZhaFrame
from azd_testing import ManualClock
from azd_testing.zha_data import (
    COORDINATOR,
    NOW_MS,
    REMOTE,
    ROUTER,
    SENSOR,
    azd_ieee,
    device,
    large_network,
    neighbor,
    route,
    small_network,
)

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory
from .test_export import SCHEMA as EXPORT_SCHEMA

COORD, PLUG, TEMP, KEY = (azd_ieee(i) for i in (COORDINATOR, ROUTER, SENSOR, REMOTE))
NETWORK = {"channel": 15, "pan_id": 0x1A62, "extended_pan_id": "aa:bb:cc:dd:ee:ff:00:11"}


def snapshot(devices: list[dict[str, Any]] | None = None, **extra: Any) -> ZhaSnapshot:
    fields: dict[str, Any] = {
        "online": True,
        "extended": True,
        "devices": small_network() if devices is None else devices,
        "version": "2.5.2",
        "radio": "znp",
        "coordinator": {"ieee": COORDINATOR, "model": "CC2652", "version": "20240710"},
        "network": NETWORK,
        **extra,
    }
    return ZhaSnapshot(**fields)


def zha_config() -> Any:
    return parse_config(
        {
            "schema_version": 1,
            "instances": [
                {
                    "id": INSTANCE_ID,
                    "name": "ZHA",
                    "base_topic": ZHA_NETWORK_KEY,
                    "backend": "zha",
                }
            ],
        }
    )


def run(make_core: CoreFactory, scenario: Callable[[Core, ManualClock], Awaitable[None]]) -> None:
    async def main() -> None:
        core = make_core(config=zha_config())
        clock = core.services.clock
        assert isinstance(clock, ManualClock)
        clock.advance(NOW_MS - clock.now_ms())
        await core.start()
        try:
            await scenario(core, clock)
        finally:
            await core.stop()

    asyncio.run(main())


async def query(
    core: Core,
    command: str,
    *,
    principal: Principal = READER,
    instance: bool = True,
    **params: Any,
) -> Any:
    fields = {"instance_id": INSTANCE_ID, **params} if instance else params
    answer = await core.api.handle(ApiRequest("1", command, fields), principal)
    assert answer.error is None, answer.error
    return answer.result


async def stored(core: Core, kind: ObservationKind, ieee: str) -> list[dict[str, Any]]:
    result = await core.services.storage.query_stats(
        StatsQuery(
            INSTANCE_ID,
            NOW_MS - 86_400_000,
            NOW_MS + 3_600_000,
            ieee=ieee,
            kind=kind,
            resolution=Resolution.RAW,
        )
    )
    return [p for series in result["series"] for p in series.get("points") or ()]


# -- parser ---------------------------------------------------------------------------


def test_parser_takes_the_fields_and_invents_none() -> None:
    parsed, dropped = parse_devices(small_network())
    assert dropped == 0
    assert list(parsed) == [COORD, PLUG, TEMP, KEY]
    plug = parsed[PLUG]
    assert plug.record["name"] == "Plug"
    assert plug.record["power_source"] == "Mains (single phase)"
    assert plug.record["endpoints"][0]["input"] == ["genBasic", "genOnOff"]
    assert plug.last_seen == NOW_MS - 5_000
    assert parsed[TEMP].record["power_source"] == "Battery"
    # LQI 0 is "unknown" in ZHA, also in a table entry.
    assert parsed[KEY].lqi is None
    assert plug.neighbors is not None
    assert [n["lqi"] for n in plug.neighbors] == [170, None]
    assert lqi_of("0") is None
    assert lqi_of(256) is None


def test_a_device_never_heard_has_no_time() -> None:
    """ZHA writes the current time into ``last_seen`` then."""
    item = device(SENSOR, 0x2222, "EndDevice", "Sensor", last_seen_ms=None)
    parsed = parse_device(item)
    assert parsed is not None
    assert parsed.last_seen is None


@pytest.mark.parametrize("field", sorted(device(SENSOR, 1, "Router", "x")))
def test_every_field_may_be_missing_or_broken(field: str) -> None:
    item = device(SENSOR, 1, "Router", "x")
    for broken in ("drop", None, "", [], {}, object(), -1, "0x", True):
        changed = copy.copy(item)
        if broken == "drop":
            del changed[field]
        else:
            changed[field] = broken
        parsed = parse_device(changed)
        if field == "ieee":
            assert parsed is None
            continue
        assert parsed is not None
        assert parsed.record["ieee"] == TEMP


def test_unknown_type_keeps_the_power_source_open() -> None:
    parsed = parse_device(device(SENSOR, 1, "Unknown", "x", power_source="Battery or Unknown"))
    assert parsed is not None
    assert parsed.record["type"] is None
    assert parsed.record["power_source"] is None


def test_former_coordinator_is_left_out() -> None:
    old = device(REMOTE, 0x3333, "Coordinator", "Old stick", active_coordinator=False)
    parsed, dropped = parse_devices([*small_network()[:3], old])
    assert KEY not in parsed
    assert dropped == 0


# -- inventory and values ---------------------------------------------------------------


def test_devices_coordinator_and_status(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        seen: list[ApiEvent] = []
        core.subscribe_updates(seen.append)
        await core.zha.ingest(INSTANCE_ID, snapshot())
        assert isinstance(core.inventory(INSTANCE_ID), ZhaInventory)
        status = core.status()["instances"][0]
        assert status["backend"] == "zha"
        assert status["features"] == ["export"]
        assert status["connection"] is None
        assert status["zha"]["version"] == "2.5.2"
        assert status["bridge"]["coordinator"]["type"] == "CC2652"
        assert status["bridge"]["network"]["channel"] == 15
        assert (status["bridge"]["routers"], status["bridge"]["end_devices"]) == (1, 2)
        devices = {d["ieee"]: d for d in await query(core, "device/list")}
        assert devices[TEMP]["linkquality"] == 120
        assert devices[TEMP]["last_seen_source"] == "zha"
        assert devices[KEY]["linkquality"] is None
        assert "bridge_changed" in {e.type for e in seen}
        with pytest.raises(ApiUnavailableError):
            core.bridge_mirror(INSTANCE_ID)

    run(make_core, scenario)


def test_reading_the_same_value_again_is_no_received_frame(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        for _ in range(3):
            await core.zha.ingest(INSTANCE_ID, snapshot())
            clock.advance(60_000)
        points = await stored(core, ObservationKind.LINK_QUALITY, TEMP)
        assert [(p["at"], p["value"]) for p in points] == [(NOW_MS - 5_000, 120)]
        devices = small_network()
        devices[2].update(lqi=80, last_seen_ms=clock.now_ms() - 1_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        points = await stored(core, ObservationKind.LINK_QUALITY, TEMP)
        assert [p["value"] for p in points] == [120, 80]
        # Without a new sign of life the last one stays what it was.
        assert core.diagnosis._last_seen(INSTANCE_ID, PLUG) == NOW_MS - 5_000

    run(make_core, scenario)


def test_an_old_value_found_at_the_start_is_not_stored(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        devices = small_network()
        devices[2]["last_seen_ms"] = NOW_MS - 7 * 3_600_000
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        assert await stored(core, ObservationKind.LINK_QUALITY, TEMP) == []
        assert core.inventory(INSTANCE_ID).state_of(TEMP)["values"]["linkquality"] == 120

    run(make_core, scenario)


def test_rating_without_answers_is_limited_at_best(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        for step in range(12):
            devices = small_network()
            for item in devices:
                item["last_seen_ms"] = clock.now_ms() - 1_000
            if step == 11:
                devices[3]["available"] = False
            await core.zha.ingest(INSTANCE_ID, snapshot(devices))
            clock.advance(60_000)
        result = await core.diagnosis.evaluate(INSTANCE_ID, NOW_MS, clock.now_ms())
        ratings = {r["ieee"]: r for r in result["devices"]}
        assert ratings[PLUG]["category"] == "limited"
        assert "ok" not in {r["category"] for r in ratings.values()}
        offline = [r for r in ratings[KEY]["reasons"] if r["code"] == "offline"]
        assert offline[0]["reference"] == {"source": "zha_availability"}

    run(make_core, scenario)


def test_a_past_outage_is_rated_a_stop_of_zha_is_not(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        async def minutes(count: int, *, available: bool = True, online: bool = True) -> None:
            for _ in range(count):
                devices = small_network()
                for item in devices:
                    item["last_seen_ms"] = clock.now_ms() - 1_000
                devices[3]["available"] = available
                await core.zha.ingest(INSTANCE_ID, snapshot(devices, online=online))
                clock.advance(60_000)

        async def reasons() -> dict[str, Any]:
            result = await core.diagnosis.evaluate(INSTANCE_ID, NOW_MS, clock.now_ms())
            rating = next(r for r in result["devices"] if r["ieee"] == KEY)
            return {r["code"]: r for r in rating["reasons"]}

        await minutes(5)
        await minutes(10, online=False)
        await minutes(1, available=False)
        await minutes(5)
        assert "was_offline" not in await reasons()
        await minutes(7, available=False)
        await minutes(5)
        found = (await reasons())["was_offline"]
        assert (found["values"]["count"], found["values"]["total_ms"]) == (1, 7 * 60_000)
        assert found["reference"] == {"source": "zha_availability"}

    run(make_core, scenario)


# -- tables -------------------------------------------------------------------------------


def test_map_from_the_tables_of_zha(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        found = await query(core, "network_map/get")
        nodes = {n["ieee"]: n for n in found["nodes"]}
        assert found["coordinator"] == COORD
        assert nodes[TEMP]["parent"]["value"] == PLUG
        assert nodes[TEMP]["parent"]["source"] == "neighbor_table"
        # No table names a parent: unknown, not "the coordinator".
        assert nodes[KEY]["parent"] is None
        assert nodes[KEY]["unattached"] == "no_connection"
        # ZHA does not say when it read the tables: "at the latest".
        assert nodes[PLUG]["table"]["exact"] is False
        assert nodes[PLUG]["table"]["source"] == "zha_topology"

    run(make_core, scenario)


def test_a_routing_entry_is_never_an_observed_way(make_core: CoreFactory) -> None:
    """The coordinator would send to the sensor over the plug: no packet was seen."""

    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        found = await query(core, "network_map/get")
        assert {e["kind"] for e in found["edges"]} == {"possible"}
        assert all(e["observed_at"] is None for e in found["edges"])
        assert all(n["path"] is None for n in found["nodes"])
        for kind in (ObservationKind.ROUTE_RECORD, ObservationKind.LAST_HOP):
            assert await stored(core, kind, TEMP) == []
        # A table without a reading time decides nothing.
        assert core.network_map.route_claims(INSTANCE_ID, TEMP) == []

    run(make_core, scenario)


def test_table_time_follows_the_scan_of_zha(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(60_000)
        # A failed scan reports the old table again: its time stays.
        await core.zha.ingest(INSTANCE_ID, snapshot())
        table = core.network_map.tables(INSTANCE_ID)[PLUG]
        assert (table.at, table.exact) == (NOW_MS, False)
        # A successful scan replaces the table, even with the same content.
        devices = small_network()
        devices[1].update(neighbors_fresh=True, routes_fresh=True)
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        table = core.network_map.tables(INSTANCE_ID)[PLUG]
        assert (table.at, table.exact) == (NOW_MS + 60_000, True)
        clock.advance(60_000)
        await core.zha.ingest(INSTANCE_ID, snapshot())
        table = core.network_map.tables(INSTANCE_ID)[PLUG]
        assert (table.at, table.exact) == (NOW_MS + 60_000, True)
        # A removed router takes its table along.
        await core.zha.ingest(INSTANCE_ID, snapshot([small_network()[0]]))
        assert set(core.network_map.tables(INSTANCE_ID)) == {COORD}

    run(make_core, scenario)


def test_zha_network_is_never_scanned(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        with pytest.raises(ApiUnavailableError, match="does not scan"):
            await core.network_map.scan({"instance_id": INSTANCE_ID})

    run(make_core, scenario)


# -- ways ---------------------------------------------------------------------------------


def test_route_record_after_the_start_is_an_observed_way(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        def devices(relays: list[int] | None, fresh: bool | None = None) -> list[dict[str, Any]]:
            out = small_network()
            out[2].update(relays=relays, relays_fresh=fresh)
            return out

        # ZHA restores it from its database: nobody knows how old it is.
        await core.zha.ingest(INSTANCE_ID, snapshot(devices([0x1111])))
        assert await stored(core, ObservationKind.ROUTE_RECORD, TEMP) == []
        clock.advance(60_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(devices([0x1111])))
        assert await stored(core, ObservationKind.ROUTE_RECORD, TEMP) == []
        await core.zha.ingest(INSTANCE_ID, snapshot(devices([0x1111], fresh=True)))
        clock.advance(60_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(devices([])))
        points = await stored(core, ObservationKind.ROUTE_RECORD, TEMP)
        assert [p["value"] for p in points] == [PLUG, "direct"]

    run(make_core, scenario)


def test_last_hop_of_received_frames(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(1_000)
        at = clock.now_ms()
        await core.zha.ingest_frames(
            INSTANCE_ID,
            [
                ZhaFrame(at, 0x2222, 0x1111, 29),
                ZhaFrame(at, 0x1111, 0x1111, 30),
                ZhaFrame(at, 0x7777, 0x1111, 29),
            ],
        )
        assert [p["value"] for p in await stored(core, ObservationKind.LAST_HOP, TEMP)] == [PLUG]
        assert [p["value"] for p in await stored(core, ObservationKind.LAST_HOP, PLUG)] == ["self"]
        assert [p["value"] for p in await stored(core, ObservationKind.HOP_COUNT, TEMP)] == [2]

    run(make_core, scenario)


# -- changes, failures and sizes ------------------------------------------------------------


def test_changes_of_the_network_become_events(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(60_000)
        devices = small_network()
        devices[2]["nwk"] = 0x4444
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.ADDRESS_CHANGED,))
        )
        assert [e.details for e in page.events] == [{"from_nwk": 0x2222, "to_nwk": 0x4444}]

    run(make_core, scenario)


def test_join_and_leave_in_a_row_is_a_failed_pairing(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.on_membership(INSTANCE_ID, TEMP, joined=True)
        clock.advance(15_000)
        await core.zha.on_membership(INSTANCE_ID, TEMP, joined=False)
        await asyncio.gather(*core.diagnosis._tasks)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.PAIRING_FAILED,))
        )
        assert [e.devices for e in page.events] == [(TEMP,)]

    run(make_core, scenario)


def test_zha_stopped_is_an_incident_and_no_device_outage(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        monitor = core.infrastructure.monitor
        await core.zha.ingest(INSTANCE_ID, snapshot())
        await monitor.evaluate(INSTANCE_ID)
        clock.advance(60_000)
        await core.zha.ingest(
            INSTANCE_ID, ZhaSnapshot(online=False, extended=True, version="2.5.2")
        )
        await monitor.evaluate(INSTANCE_ID)
        # Inventory and coordinator stay known; the devices are not rated as failed.
        assert len(core.inventory(INSTANCE_ID).devices) == 4
        assert core.status()["instances"][0]["bridge"]["coordinator"]["type"] == "CC2652"
        assert [o["kind"] for o in monitor.overrides(INSTANCE_ID)] == ["zha_offline"]
        assert core.inventory(INSTANCE_ID).availability(TEMP) == ("online", NOW_MS)
        clock.advance(60_000)
        await core.zha.ingest(INSTANCE_ID, snapshot())
        await monitor.evaluate(INSTANCE_ID)
        assert monitor.overrides(INSTANCE_ID) == []
        page = await core.services.storage.list_events(EventQuery(instance_id=INSTANCE_ID))
        kinds = [e.type for e in page.events]
        assert kinds.count(EventType.COMMUNICATION_INTERRUPTED) == 2
        assert kinds.count(EventType.ZHA_RESTARTED) == 1
        assert EventType.Z2M_RESTARTED not in kinds
        assert not [e for e in page.events if "Zigbee2MQTT" in e.summary]

    run(make_core, scenario)


def test_capabilities_name_the_reason_and_make_no_events(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot(extended=False))
        states = {c["name"]: c for c in core.status()["instances"][0]["capabilities"]}
        assert states["round_trips"]["state"] == "unsupported"
        assert "extended" in states["rssi"]["reason"]
        await core.zha.ingest(INSTANCE_ID, snapshot(radio="ezsp", missing=("route_records",)))
        states = {c["name"]: c for c in core.status()["instances"][0]["capabilities"]}
        assert states["rssi"]["state"] == "available"
        assert states["hops"]["state"] == "unsupported"
        assert states["route_records"]["state"] == "unsupported"
        page = await core.services.storage.list_events(EventQuery(instance_id=INSTANCE_ID))
        assert page.events == []
        summary = await query(core, "stats/summary", ieee=TEMP)
        assert "not_supported" in str(summary)

    run(make_core, scenario)


def test_broken_data_never_raises(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        broken: list[Any] = [None, 5, {}, {"ieee": "x"}, small_network()[1]]
        await core.zha.ingest(INSTANCE_ID, snapshot(broken, network={"channel": "?"}))
        assert list(core.inventory(INSTANCE_ID).devices) == [PLUG]
        await core.zha.ingest(INSTANCE_ID, snapshot(devices=None, coordinator={}, network={}))
        await core.zha.ingest("00000000-0000-4000-8000-0000000000ff", snapshot())
        await core.zha.ingest_frames(INSTANCE_ID, [ZhaFrame(-1, 0x1111, -5)])

    run(make_core, scenario)


def test_unread_device_list_keeps_the_inventory(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        await core.zha.ingest(
            INSTANCE_ID, ZhaSnapshot(online=True, extended=True, missing=("devices",))
        )
        assert len(core.inventory(INSTANCE_ID).devices) == 4
        assert len(core.network_map.tables(INSTANCE_ID)) == 2

    run(make_core, scenario)


def test_large_network(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot(large_network()))
        assert core.status()["instances"][0]["bridge"]["devices"] == 300
        assert len(core.network_map.tables(INSTANCE_ID)) == 80
        found = await query(core, "network_map/get")
        assert len(found["nodes"]) == 301
        assert found["edges"]

    run(make_core, scenario)


def test_unknown_relationship_is_dropped() -> None:
    entry = neighbor(SENSOR, 0x2222, "EndDevice", "PreviousChild", 90)
    parsed = parse_device(device(ROUTER, 0x1111, "Router", "Plug", neighbors=[entry]))
    assert parsed is not None
    assert parsed.neighbors == []


def test_coordinator_is_no_rated_device_and_the_last_message_is_known(
    make_core: CoreFactory,
) -> None:
    async def scenario(core: Core, _clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        rated = {d["ieee"] for d in (await query(core, "diagnostics/evaluate"))["devices"]}
        assert COORD not in rated
        assert PLUG in rated
        [bridge] = await query(core, "bridge/summary")
        assert bridge["routers"] == 1
        assert bridge["last_device_message"]["at"] == NOW_MS - 5_000
        assert bridge["last_device_message"]["ieee"] != COORD

    run(make_core, scenario)


def test_counts_by_type_are_unknown_without_types(make_core: CoreFactory) -> None:
    async def scenario(core: Core, _clock: ManualClock) -> None:
        plain = [{"ieee": d["ieee"], "name": d["name"]} for d in small_network()]
        await core.zha.ingest(INSTANCE_ID, snapshot(plain, extended=False))
        [bridge] = await query(core, "bridge/summary")
        assert bridge["devices"] == 4
        assert bridge["routers"] is None
        assert bridge["end_devices"] is None
        assert bridge["last_device_message"] is None

    run(make_core, scenario)


def moved_network(*, old_entry: bool) -> list[dict[str, Any]]:
    """The sensor moved to a second router; the first may still list it."""
    second = "00:12:4b:00:00:00:00:77"
    devices = small_network()
    plug = devices[1]
    if not old_entry:
        plug["neighbors"] = plug["neighbors"][:1]
    plug["neighbors"] = [*plug["neighbors"], neighbor(second, 0x7777, "Router", "Sibling", 120)]
    plug["routes"] = [route(0x0000, 0x7777)]
    plug.update(neighbors_fresh=True, routes_fresh=True)
    devices.append(
        device(
            second,
            0x7777,
            "Router",
            "Lamp",
            neighbors=[neighbor(SENSOR, 0x2222, "EndDevice", "Child", 90)],
        )
    )
    return devices


LAMP = "0x00124b0000000077"


def test_history_from_the_tables_of_zha(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(4 * 3_600_000)
        # Both routers list the sensor: the tables do not say where it is.
        await core.zha.ingest(INSTANCE_ID, snapshot(moved_network(old_entry=True)))
        history = await query(core, "device/history", ieee=TEMP)
        assert [e["parent"]["id"] for e in history["entries"] if e["kind"] == "parent_changed"] == [
            PLUG
        ]
        clock.advance(4 * 3_600_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(moved_network(old_entry=False)))
        clock.advance(60_000)
        history = await query(core, "device/history", ieee=TEMP)
        moves = [e for e in history["entries"] if e["kind"] == "parent_changed"]
        assert [(e["at"], e["parent"]["id"]) for e in moves] == [
            # Since the table that first named the new router, not since the confirmation.
            (NOW_MS + 4 * 3_600_000, LAMP),
            (NOW_MS, PLUG),
        ]
        assert moves[0]["sources"] == ["neighbor_table"]
        assert not [e for e in history["entries"] if e["kind"] == "tables_changed"]

        history = await query(core, "device/history", ieee=PLUG)
        changes = [e for e in history["entries"] if e["kind"] == "tables_changed"]
        assert [
            ([n["id"] for n in c["added"]], [n["id"] for n in c["removed"]]) for c in changes
        ] == [([], [TEMP]), ([LAMP], [])]
        [way] = changes[1]["routes"]
        assert [way[k]["id"] for k in ("destination", "from", "to")] == [
            "coordinator",
            "coordinator",
            LAMP,
        ]
        assert changes[0]["routes"] == []

    run(make_core, scenario)


def test_routers_name_their_end_devices(make_core: CoreFactory) -> None:
    async def scenario(core: Core, _clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        found = await query(core, "routing/routers", period="24h")
        [router] = found["routers"]
        assert router["observed"] is None  # no last hop: no usage is claimed
        assert [c["ieee"] for c in router["children"]] == [TEMP]

    run(make_core, scenario)


def test_table_changes_survive_a_restart(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        assert "changes" not in core.network_map.state.of(INSTANCE_ID).to_dict()
        clock.advance(1_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(moved_network(old_entry=False)))
        kept = core.network_map.state.of(INSTANCE_ID).to_dict()
        assert InstanceMap.from_dict(kept).changes == kept["changes"]
        kept["changes"][PLUG].append({"at": "x"})
        kept["changes"]["0x0000000000000009"] = [{"at": 1, "added": [PLUG]}]
        assert len(InstanceMap.from_dict(kept).changes[PLUG]) == 1
        assert set(InstanceMap.from_dict(kept).changes) == {PLUG}

    run(make_core, scenario)


def test_export_of_a_zha_network(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        devices = small_network()
        devices[2].update(model="WSDCGQ11LM", lqi=130, signature=clusters(0x0000, 0x0402, 0x0405))
        devices[3].update(signature=clusters(0x0000, 0xFC7E))  # a maker's cluster: unknown
        devices.append(device("00:12:4b:00:00:00:00:55", 0x5555, "Router", "Radar"))
        devices[4].update(signature=clusters(0x0000, 0xEF00))
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        for d in devices:
            d["last_seen_ms"] += 60_000
        clock.advance(60_000)
        await core.zha.ingest(INSTANCE_ID, snapshot(devices))
        document = await query(core, "export/create", principal=WRITER, period="24h")
        jsonschema.validate(document, EXPORT_SCHEMA)
        text = json.dumps(document)
        names = {d["user_given_name"] for d in devices} - {"Coordinator"}
        assert not [secret for secret in (*names, "aa:bb:cc", "pan_id") if secret in text]
        assert "00124b" not in text
        assert document["selection"]["data"] == [
            k for k in DATA_KINDS if k not in ("groups", "messages")
        ]
        assert document["network"]["backend"] == "zha"
        assert document["network"]["backend_version"] == "2.5.2"
        assert "zigbee2mqtt_version" not in document["network"]
        series = [d["time_series"] for d in document["devices"] if d["type"] != "Coordinator"]
        # Plug: switching times; sensor: a measured value; remote and radar: could tell
        # that someone was there.
        assert sorted(series) == ["included", "removed", "removed", "summary_only"]
        assert {o["kind"] for o in document["observations"]} >= {"link_quality"}

    run(make_core, scenario)


def test_export_without_clusters_keeps_no_times(make_core: CoreFactory) -> None:
    """At the basic level nobody knows which device is a motion sensor."""

    async def scenario(core: Core, _clock: ManualClock) -> None:
        plain = [
            {"ieee": d["ieee"], "name": d["name"], "model": d["model"], "available": True}
            for d in small_network()[1:]
        ]
        await core.zha.ingest(INSTANCE_ID, snapshot(plain, extended=False))
        document = await query(core, "export/create", principal=WRITER, period="24h")
        jsonschema.validate(document, EXPORT_SCHEMA)
        devices = [d for d in document["devices"] if not d["id"].startswith("C-")]
        assert [d["time_series"] for d in devices] == ["removed"] * 3
        assert document["observations"] == []

    run(make_core, scenario)


def test_full_recording_of_zha_is_released_after_its_export(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await query(core, "recording/start", principal=WRITER, instance=False)
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(60_000)
        await query(core, "recording/stop", principal=WRITER, instance=False)
        kinds = [k for k in DATA_KINDS if k not in ("groups", "messages")]
        await query(core, "recording/export", principal=WRITER, data=kinds)
        assert (await query(core, "recording/status", instance=False))["state"] == "idle"

    run(make_core, scenario)


def clusters(*ids: int) -> dict[str, Any]:
    return {"endpoints": {1: {"input_clusters": [f"0x{i:04x}" for i in ids]}}}
