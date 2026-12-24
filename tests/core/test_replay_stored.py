"""Replay of an export of stored data: observations and statistics are stored.

A live export (``selection.origin = "live"``) holds no collector batches, only a
snapshot of the bridge mirror. Its raw values and statistics must reach the storage
like live data, so the replay rates devices and finds routes; an export of a full
recording stays as it was (docs/TESTDATENFORMAT.md).
"""

from __future__ import annotations

import asyncio
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

import jsonschema

from azd_core.adapters.memory import MemoryStorage
from azd_core.adapters.replay import REPLAY_BASE_MS, load_replay
from azd_core.adapters.replay_stored import StoredAggregate, stored_sections
from azd_core.api import ApiRequest
from azd_core.model import ObservationKind, StatsQuery, Unit
from azd_core.ports import Permission, Principal
from azd_core.replay_runner import REPLAY_INSTANCE_ID, build_replay
from azd_core.replay_summary import core_caller, replay_summary
from azd_core.storage.aggregate import Aggregate

REPO = Path(__file__).resolve().parents[2]
DATASETS = REPO / "tests" / "testdaten"
SCHEMA = json.loads((REPO / "core/src/azd_core/schemas/export_v1.json").read_text())
ADMIN = Principal("t", "test", frozenset(Permission))
#: Synthetic addresses in label values; renumbered in every export.
_ADDRESS = re.compile(r"0xa2d0[0-9a-f]{12}|nwk:0x[0-9a-f]{4}")


async def _replay_and_export(path: Path, **options: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Summary of a replay and a live export of what it stored (last 24 h)."""
    session = build_replay(path)
    await session.core.start()
    try:
        await session.transport.run()
        summary = await replay_summary(core_caller(session.core))
        params = {"instance_id": REPLAY_INSTANCE_ID, "period": "24h", "format": "json", **options}
        response = await session.core.api.handle(ApiRequest("1", "export/create", params), ADMIN)
        assert response.ok, response.error
        return summary, response.result
    finally:
        await session.core.stop()


async def _summary(path: Path) -> tuple[dict[str, Any], int]:
    session = build_replay(path)
    await session.core.start()
    try:
        await session.transport.run()
        summary = await replay_summary(core_caller(session.core))
        return summary, session.transport.stored_delivered
    finally:
        await session.core.stop()


def _shape(summary: dict[str, Any]) -> dict[str, Any]:
    """What must survive a live export; device IDs are new in every export."""
    diagnosis, routing = summary["diagnosis"], summary["routing"]

    def path(item: dict[str, Any]) -> str:
        parent = item["parent"][1:] if item["parent"] else None
        return json.dumps(
            [len(item["path"]), item["hops"], item["chains"], item["changes"], parent]
        )

    def stats(entry: dict[str, Any]) -> str:
        # Label values name devices: keep their counts, not their addresses.
        return json.dumps(
            {
                kind: sorted((_ADDRESS.sub("X", k), n) for k, n in value.items())
                if isinstance(value, dict)
                else value
                for kind, value in entry["stats"].items()
            },
            sort_keys=True,
        )

    return {
        "counts": diagnosis["counts"],
        "ratings": Counter((v[0], tuple(v[1])) for v in diagnosis["devices"].values()),
        "paths": sorted(path(p) for p in routing["devices"].values()),
        "routers": sorted(
            json.dumps([u, o, sorted([d[1], d[2], d[3]] for d in devs)])
            for u, o, devs in routing["routers"].values()
        ),
        "routing": [
            routing["state"],
            routing["devices_with_path_data"],
            len(routing["without_observed_traffic"]),
            len(routing["bottlenecks"]),
            routing["critical_dependencies"],
        ],
        "stats": sorted(stats(e) for e in summary["devices"]),
    }


def test_live_export_replays_ratings_and_routes(tmp_path: Path) -> None:
    """Replay -> live export -> replay: same ratings, paths, router use and statistics."""
    original, document = asyncio.run(
        _replay_and_export(
            DATASETS / "router_nutzung.json", include_presence=True, include_switching=True
        )
    )
    assert document["selection"]["origin"] == "live"
    assert document["observations"]
    assert document["statistics"]["series"]
    jsonschema.validate(document, SCHEMA)
    # The live export has no collector batches: the messages alone give no series.
    assert not any(i["topic"].endswith("/bridge/azd/events") for i in document["messages"]["items"])
    path = tmp_path / "live.json"
    path.write_text(json.dumps(document))
    replayed, delivered = asyncio.run(_summary(path))
    assert delivered > 0
    assert replayed["routing"]["devices_with_path_data"] > 0
    assert _shape(replayed) == _shape(original)


def test_live_export_with_default_privacy_keeps_ratings(tmp_path: Path) -> None:
    """Default selection (presence removed, switching summarized): no rating is lost."""
    original, document = asyncio.run(_replay_and_export(DATASETS / "stabil_klein.json"))
    assert any(d["switching"] for d in document["devices"])
    path = tmp_path / "live.json"
    path.write_text(json.dumps(document))
    replayed, _ = asyncio.run(_summary(path))
    assert replayed["diagnosis"]["counts"] == original["diagnosis"]["counts"]
    assert replayed["diagnosis"]["counts"]["ok"] > 0


def test_stored_times_move_like_the_messages(tmp_path: Path) -> None:
    _, document = asyncio.run(_replay_and_export(DATASETS / "stabil_klein.json"))
    path = tmp_path / "live.json"
    path.write_text(json.dumps(document))
    first_raw = min(p["at"] for s in document["observations"] for p in s["points"])
    for start, offset in ((None, REPLAY_BASE_MS), (1_800_000_000_000, 1_800_000_000_000)):
        messages, info = load_replay(path, start=start)
        assert info.offset_ms == offset - document["time"]["start"]
        assert info.stored is not None
        assert info.stored.points[0].at == first_raw + info.offset_ms
        first_message = min(i["at"] for i in document["messages"]["items"])
        assert messages[0].received_at == first_message + info.offset_ms


def test_recording_export_keeps_its_replay() -> None:
    """A full recording's observations come from its batches: nothing is stored twice."""
    path = DATASETS / "echt" / "nutzernetz.json"
    document = json.loads(path.read_text())
    assert document["selection"]["origin"] == "recording"
    _, info = load_replay(path)
    assert info.stored is None
    assert stored_sections(document, 0) is None


def _document() -> dict[str, Any]:
    agg = {
        "count": 4,
        "missing": 1,
        "degraded": 0,
        "numeric_count": 3,
        "sum": 30.0,
        "min": 5.0,
        "max": 15.0,
        "mean": 10.0,
        "values": {},
        "histogram": {"3": 2, "4": 1},
    }
    return {
        "selection": {"origin": "live"},
        "devices": [
            {"id": "C-001", "ieee": "0xa2d0000000000001"},
            {"id": "R-001", "ieee": "0xa2d0000000000002"},
            {"id": "E-001", "ieee": "0xa2d0000000000003"},
        ],
        "observations": [
            {
                "device": "E-001",
                "kind": "route_record",
                "unit": "raw",
                "points": [
                    {"at": 600_000, "value": "R-001,nwk:0x0005", "quality": "good"},
                    {"at": 610_000, "value": "R-099", "quality": "good"},
                ],
            },
            {
                "device": "E-001",
                "kind": "round_trip_time",
                "unit": "ms",
                "points": [
                    {"at": 620_000, "value": None, "unavailable_reason": "other"},
                ],
            },
            {"device": "E-002", "kind": "link_quality", "unit": "lqi", "points": []},
        ],
        "statistics": {
            "resolution": "5m",
            "bucket_ms": 300_000,
            "start": 0,
            "end": 900_000,
            "series": [
                {
                    "device": "E-001",
                    "kind": "round_trip_time",
                    "unit": "ms",
                    "summary": agg,
                    # The second bucket holds a raw value: the raw value wins.
                    "buckets": [{"start": 0, **agg}, {"start": 600_000, **agg}],
                },
                {
                    "device": "R-001",
                    "kind": "last_hop",
                    "unit": "raw",
                    "summary": {**agg, "values": {"self": 2, "C-001": 1, "R-077": 1}},
                    "buckets": [],
                },
            ],
        },
    }


def test_stored_sections_map_ids_and_prefer_raw_values() -> None:
    sections = stored_sections(_document(), 1_000)
    assert sections is not None
    points = [(p.ieee, p.kind.value, p.at, p.value) for p in sections.points]
    assert points == [
        ("0xa2d0000000000003", "route_record", 601_000, "0xa2d0000000000002,nwk:0x0005"),
        ("0xa2d0000000000003", "round_trip_time", 621_000, None),
    ]
    assert sections.dropped == Counter(
        {
            "observations.value_dropped": 1,  # R-099 is no device of the file
            "observations.unknown_device": 1,
            "statistics.raw_preferred": 1,
            "statistics.value_dropped": 1,
        }
    )
    bucket, summary = sections.aggregates
    assert (bucket.ieee, bucket.at, bucket.aggregate.count) == ("0xa2d0000000000003", 1_000, 4)
    assert dict(bucket.aggregate.hist) == {3: 2, 4: 1}
    # Summary only (switched device): once, just before the end of the range.
    assert (summary.ieee, summary.at) == ("0xa2d0000000000002", 900_999)
    assert dict(summary.aggregate.values) == {"self": 2, "0xa2d0000000000001": 1}
    assert stored_sections({**_document(), "selection": {"origin": "recording"}}, 0) is None


def test_memory_storage_counts_imported_statistics() -> None:
    """Imported buckets are part of every rolled-up query, like database rollups."""
    storage = MemoryStorage()
    at = REPLAY_BASE_MS + 600_000
    aggregate = Aggregate()
    for value in (10, 20):
        aggregate.add(value, "good", histogram=True)
    instance = REPLAY_INSTANCE_ID
    storage.import_aggregates(
        [
            StoredAggregate(
                "0xa2d0000000000003",
                ObservationKind.ROUND_TRIP_TIME,
                Unit.MILLISECONDS,
                at,
                aggregate,
            )
        ],
        instance,
    )

    async def run() -> tuple[dict[str, Any], dict[str, Any]]:
        summary = await storage.query_stats(
            StatsQuery(instance, REPLAY_BASE_MS, at + 3_600_000, summary_only=True)
        )
        device = await storage.query_stats(
            StatsQuery(instance, REPLAY_BASE_MS, at + 3_600_000, ieee="0xa2d0000000000003")
        )
        return summary, device

    summary, device = asyncio.run(run())
    (series,) = summary["series"]
    assert series["summary"]["count"] == 2
    assert series["summary"]["histogram"]
    assert summary["device_intervals"] == {"0xa2d0000000000003": 1}
    assert summary["recorded_intervals"] == 1
    # No raw values exist for them: the device query is rolled up, not raw.
    assert device["resolution"] == "5m"
    assert device["series"][0]["summary"]["count"] == 2
    assert asyncio.run(storage.count_instance(instance))["observations"] == 1
    asyncio.run(storage.delete_instance(instance))
    assert not storage.aggregates
