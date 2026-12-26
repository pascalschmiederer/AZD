"""Antworten des Core für ein ZHA-Netz aufzeichnen (Testdaten der Browser-Tests).

Was: Lässt den Core einen Tag lang ein erfundenes ZHA-Netz lesen, einmal mit und einmal ohne
erweiterte Diagnose, und schreibt die Antworten aller lesenden Abfragen der Oberfläche
nach ``frontend/test/browser/zha-antworten.json``.
Warum: Die Oberfläche wird so gegen das geprüft, was der Core wirklich liefert.
Alle Adressen und Namen sind erfunden.

Aufruf (aus tmp/, siehe scripts/im-tmp.sh):
    venv/bin/python -B ../scripts/zha-browserdaten.py
Exitcodes: 0 geschrieben.
"""

from __future__ import annotations

import asyncio
import copy
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "tests") not in sys.path:
    sys.path.insert(0, str(ROOT / "tests"))  # test helpers (azd_testing)

from azd_core.adapters.local import (  # noqa: E402
    AsyncioTaskRunner,
    LocalEventBus,
    PermissionAuthorizer,
)
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage  # noqa: E402
from azd_core.api import ApiRequest  # noqa: E402
from azd_core.config import parse_config  # noqa: E402
from azd_core.ports import Permission, Principal  # noqa: E402
from azd_core.runtime import Core, CoreServices, RuntimeMode  # noqa: E402
from azd_core.zha import ZHA_NETWORK_KEY, ZhaSnapshot  # noqa: E402

from azd_testing import ManualClock  # noqa: E402
from azd_testing.zha_data import NOW_MS, device, neighbor, route  # noqa: E402

TARGET = ROOT / "frontend" / "test" / "browser" / "zha-antworten.json"
#: The id of the first instance of the fake server.
INSTANCE = "11111111-1111-4111-8111-111111111111"
READER = Principal("reader", "Reader", frozenset({Permission.READ}))
MINUTE = 60_000
MINUTES = 24 * 60
#: ZHA reads the tables of all routers about every four hours.
SCAN_EVERY = 240

COORDINATOR = "00:12:4b:00:00:00:00:01"
ROUTERS = ("Steckdose Büro", "Lampe Flur", "Steckdose Küche", "Lampe Garage")
SENSORS = (
    ("Fenster Bad", 1),
    ("Temperatur Schlafzimmer", 2),
    ("Bewegung Flur", 2),
    ("Tür Garage", 4),
    ("Taster Wohnzimmer", 3),
    ("Wasser Keller", 4),
)


def router(index: int) -> tuple[str, int]:
    """Address and network address of router 1 to 4."""
    return f"00:12:4b:00:00:00:01:{index:02x}", 0x1000 + index


def sensor(index: int) -> tuple[str, int]:
    """Address and network address of an end device."""
    return f"00:15:8d:00:00:00:02:{index:02x}", 0x2000 + index


def network(minute: int) -> list[dict[str, Any]]:
    """The network at one minute; one sensor moves to another router after 14 hours."""
    now = NOW_MS + minute * MINUTE
    moved = minute // SCAN_EVERY * SCAN_EVERY >= 14 * 60
    routers = range(1, len(ROUTERS) + 1)

    def parent(index: int) -> int:
        return 3 if moved and index == 2 else SENSORS[index - 1][1]

    out = [
        device(
            COORDINATOR,
            0,
            "Coordinator",
            "Coordinator",
            last_seen_ms=now - 2_000,
            neighbors=[neighbor(*router(i), "Router", "Sibling", 200 - 25 * i) for i in (1, 2, 3)],
            routes=[route(router(i)[1], router(min(i, 3))[1]) for i in routers],
        )
    ]
    for i in routers:
        near = [n for n in (i - 1, i + 1) if n in routers]
        around = [neighbor(*router(n), "Router", "Sibling", 150 - 10 * n) for n in near]
        if i < 4:
            around.append(neighbor(COORDINATOR, 0, "Coordinator", "Parent", 190 - 25 * i))
        children = [n for n in range(1, len(SENSORS) + 1) if parent(n) == i]
        around += [neighbor(*sensor(n), "EndDevice", "Child", 90 + 10 * n) for n in children]
        out.append(
            device(
                *router(i),
                "Router",
                ROUTERS[i - 1],
                manufacturer="IKEA of Sweden" if i % 2 else "Signify Netherlands B.V.",
                lqi=210 - 30 * i + minute % 7,
                rssi=-48 - 6 * i - minute % 3,
                last_seen_ms=now - 9_000 * i,
                neighbors=around,
                routes=[route(0, 0 if i < 4 else router(3)[1])],
            )
        )
    for i, (name, _) in enumerate(SENSORS, 1):
        # The last one fell silent after 18 hours.
        silent = i == len(SENSORS) and minute >= 18 * 60
        out.append(
            device(
                *sensor(i),
                "EndDevice",
                name,
                manufacturer="LUMI",
                lqi=60 + 20 * i - minute % 11,
                rssi=-88 + 4 * i - minute % 5,
                available=not silent,
                last_seen_ms=NOW_MS + 18 * 60 * MINUTE if silent else now - 41_000 * i,
            )
        )
    return out


def basic(devices: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """What the registries of Home Assistant know of the same devices."""
    keys = ("ieee", "name", "user_given_name", "manufacturer", "model", "available")
    return [
        {k: d[k] for k in (*keys, "device_type")}
        if d["device_type"] == "Coordinator"
        else {k: d[k] for k in keys}
        for d in devices
    ]


async def record(extended: bool) -> dict[str, Any]:
    """Answers by command; ``<command> <ieee>`` for those of one device."""
    config = parse_config(
        {
            "schema_version": 1,
            "instances": [
                {
                    "id": INSTANCE,
                    "name": "ZHA",
                    "base_topic": ZHA_NETWORK_KEY,
                    "backend": "zha",
                }
            ],
        }
    )
    clock = ManualClock()
    services = CoreServices(
        clock=clock,
        storage=MemoryStorage(),
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    core = Core(RuntimeMode.TEST, config, services)
    clock.advance(NOW_MS - clock.now_ms())
    await core.start()
    answers: dict[str, Any] = {}

    async def ask(command: str, ieee: str | None = None, **params: Any) -> Any:
        fields = {"instance_id": INSTANCE, **params, **({"ieee": ieee} if ieee else {})}
        if command in GLOBAL:
            fields.pop("instance_id")
        answer = await core.api.handle(ApiRequest("1", command, fields), READER)
        key = command if ieee is None else f"{command} {ieee}"
        if answer.error is not None:
            print(f"{key}: {answer.error}", file=sys.stderr)
        answers[key] = copy.deepcopy(
            answer.result if answer.error is None else {"$error": answer.error.code}
        )
        return answers[key]

    try:
        tables: dict[str, tuple[Any, Any]] = {}
        for minute in range(0, MINUTES, 1 if extended else 10):
            devices = network(minute)
            if minute % SCAN_EVERY == 0:
                tables = {d["ieee"]: (d["neighbors"], d["routes"]) for d in devices}
            for d in devices:  # the same objects until ZHA reads again
                d["neighbors"], d["routes"] = tables[d["ieee"]]
            await core.zha.ingest(
                INSTANCE,
                ZhaSnapshot(
                    online=True,
                    extended=extended,
                    devices=devices if extended else basic(devices),
                    version="2.5.2",
                    version_tested=True,
                    radio="ezsp",
                    coordinator={
                        "ieee": COORDINATOR,
                        "model": "SkyConnect v1.0",
                        "manufacturer": "Nabu Casa",
                        "version": "7.4.4.0",
                    }
                    if extended
                    else {},
                    network={
                        "channel": 15,
                        "pan_id": 0x1A62,
                        "extended_pan_id": "aa:bb:cc:dd:ee:ff:00:11",
                    }
                    if extended
                    else {},
                ),
            )
            clock.advance(MINUTE * (1 if extended else 10))
        for command, params in COMMANDS:
            await ask(command, **params)
        for item in answers["device/list"]:
            for command, params in DEVICE_COMMANDS:
                await ask(command, item["ieee"], **params)
        answers["$now"] = clock.now_ms()
    finally:
        await core.stop()
    return answers


GLOBAL = frozenset(
    {
        "system/status",
        "system/info",
        "instance/list",
        "storage/settings",
        "task/list",
        "task/history",
        "energy_scan/status",
        "operations/settings",
        "infrastructure/settings",
        "diagnostics/engine",
        "recording/status",
    }
)
COMMANDS: tuple[tuple[str, dict[str, Any]], ...] = (
    ("system/status", {}),
    ("system/info", {}),
    ("instance/list", {}),
    ("device/list", {}),
    ("group/list", {}),
    ("binding/list", {}),
    ("event/list", {}),
    ("diagnostics/config", {}),
    ("diagnostics/engine", {}),
    ("diagnostics/evaluate", {"period": "24h"}),
    ("network_map/get", {"neighbors": "all"}),
    ("routing/routers", {"period": "24h"}),
    ("infrastructure/path", {}),
    ("infrastructure/settings", {}),
    ("coordinator/info", {}),
    ("stats/summary", {"period": "24h", "include_devices": False}),
    ("zerostack/devices", {}),
    ("task/list", {}),
    ("task/history", {}),
    ("operations/settings", {}),
    ("recording/status", {}),
)
DEVICE_COMMANDS: tuple[tuple[str, dict[str, Any]], ...] = (
    ("device/get", {}),
    ("device/bindings", {}),
    ("device/history", {}),
    ("diagnostics/evaluate", {"period": "24h"}),
    ("diagnostics/effective", {}),
    ("routing/device", {"period": "24h"}),
    ("stats/summary", {"period": "24h"}),
)


async def main() -> int:
    data = {"extended": await record(True), "basic": await record(False)}
    text = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    TARGET.write_text(text + "\n", encoding="utf-8")
    print(f"{TARGET.relative_to(ROOT)}: {len(text) // 1024} KiB")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
