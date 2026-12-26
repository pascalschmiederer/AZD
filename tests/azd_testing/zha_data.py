"""Made-up ZHA networks in the format of ``zha/devices`` (``zha_device_info``).

Field names, value types and spellings follow Home Assistant 2026.11/2026.12: numbers in
neighbour and routing tables are texts, addresses there are hex texts. All addresses and
names are invented.
"""

from __future__ import annotations

from typing import Any

COORDINATOR = "00:12:4b:00:00:00:00:01"
ROUTER = "00:12:4b:00:00:00:00:02"
SENSOR = "00:12:4b:00:00:00:00:03"
REMOTE = "00:12:4b:00:00:00:00:04"
NOW_MS = 1_800_000_000_000


def azd_ieee(ieee: str) -> str:
    """The address as AZD writes it."""
    return "0x" + ieee.replace(":", "")


def neighbor(ieee: str, nwk: int, kind: str, relationship: str, lqi: int) -> dict[str, Any]:
    """One entry of ``neighbors``."""
    return {
        "device_type": kind,
        "rx_on_when_idle": "On",
        "relationship": relationship,
        "extended_pan_id": "aa:bb:cc:dd:ee:ff:00:11",
        "ieee": ieee,
        "nwk": f"0x{nwk:04X}",
        "permit_joining": "Unknown",
        "depth": "1",
        "lqi": str(lqi),
    }


def route(destination: int, next_hop: int, status: str = "Active") -> dict[str, Any]:
    """One entry of ``routes``."""
    return {
        "dest_nwk": f"0x{destination:04X}",
        "route_status": status,
        "memory_constrained": False,
        "many_to_one": False,
        "route_record_required": False,
        "next_hop": f"0x{next_hop:04X}",
    }


def device(ieee: str, nwk: int, kind: str, name: str, **extra: Any) -> dict[str, Any]:
    """One device; ``extra`` replaces or adds fields."""
    return {
        "ieee": ieee,
        "nwk": nwk,
        "manufacturer": "Example",
        "model": f"Model {kind}",
        "name": f"Example Model {kind}",
        "user_given_name": name,
        "quirk_applied": False,
        "quirk_class": "zigpy.device.Device",
        "manufacturer_code": 4476,
        "power_source": "Battery or Unknown" if kind == "EndDevice" else "Mains",
        "lqi": 120,
        "rssi": None,
        # Local time without zone, as ZHA writes it; AZD must not use it.
        "last_seen": "2027-01-15T08:59:59",
        "last_seen_ms": NOW_MS - 5_000,
        "available": True,
        "device_type": kind,
        "active_coordinator": kind == "Coordinator",
        "signature": {
            "endpoints": {
                1: {
                    "profile_id": "0x0104",
                    "device_type": "0x0100",
                    "input_clusters": ["0x0000", "0x0006"],
                    "output_clusters": ["0x0019"],
                }
            }
        },
        "neighbors": [],
        "routes": [],
        "entities": [],
        "endpoint_names": [],
        **extra,
    }


def small_network() -> list[dict[str, Any]]:
    """Coordinator, one router, a sensor behind it and a remote without any table entry."""
    return [
        device(
            COORDINATOR,
            0x0000,
            "Coordinator",
            "Coordinator",
            neighbors=[neighbor(ROUTER, 0x1111, "Router", "Sibling", 180)],
            routes=[route(0x2222, 0x1111), route(0x3333, 0x1111, "Discovery_Failed")],
        ),
        device(
            ROUTER,
            0x1111,
            "Router",
            "Plug",
            neighbors=[
                neighbor(COORDINATOR, 0x0000, "Coordinator", "Parent", 170),
                neighbor(SENSOR, 0x2222, "EndDevice", "Child", 0),
            ],
            routes=[route(0x0000, 0x0000)],
        ),
        device(SENSOR, 0x2222, "EndDevice", "Sensor"),
        device(REMOTE, 0x3333, "EndDevice", "Remote", lqi=0),
    ]


def large_network(routers: int = 80, end_devices: int = 220) -> list[dict[str, Any]]:
    """A network of 300 devices; every router hears its neighbours in a ring."""

    def ieee(index: int) -> str:
        return f"00:12:4b:00:00:00:{index >> 8:02x}:{index & 0xFF:02x}"

    out = [device(ieee(1), 0, "Coordinator", "Coordinator")]
    for i in range(routers):
        around = [(i + step) % routers for step in (1, 2, 3, routers - 1)]
        out.append(
            device(
                ieee(100 + i),
                0x1000 + i,
                "Router",
                f"Router {i}",
                neighbors=[
                    neighbor(ieee(100 + n), 0x1000 + n, "Router", "Sibling", 60 + n) for n in around
                ],
                routes=[route(0, 0x1000 + (i + 1) % routers)],
            )
        )
    for i in range(end_devices):
        out.append(device(ieee(1000 + i), 0x4000 + i, "EndDevice", f"Sensor {i}"))
    return out
