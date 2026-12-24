"""Coordinator and bridge facts for the coordinator view.

Read only from ``bridge/info`` and ``bridge/health`` with a positive list: nothing else
of these messages is kept. In particular the network key (``config.advanced.network_key``)
and the serial port or host address are never read, so they cannot reach the API, a log
or an export (Z. 425). The two checks send a request to
Zigbee2MQTT and therefore need ``write``.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..payload import parse_json

#: Largest payload read from ``bridge/info`` and ``bridge/health``.
MAX_PAYLOAD = 4 * 1024 * 1024
#: Devices kept from one ``bridge/health`` (counters per IEEE, write only).
MAX_HEALTH_DEVICES = 5_000
#: Adapter names of ``config.serial.adapter`` shown as they are.
KNOWN_ADAPTERS = ("zstack", "ember", "ezsp", "deconz", "zigate", "zboss", "zoh", "auto")
#: Devices with ``debounce`` kept from ``config.devices`` of ``bridge/info``.
MAX_DEBOUNCE_DEVICES = 20_000
#: Defaults of the active availability of Zigbee2MQTT (timeout in min, jitter in ms).
ACTIVE_TIMEOUT_MIN = 10
ACTIVE_MAX_JITTER_MS = 30_000


def _text(value: object, limit: int = 64) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()[:limit]
    if isinstance(value, int | float) and not isinstance(value, bool):
        return str(value)[:limit]
    return None


def _int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def _num(value: object) -> float | int | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return value


def _map(value: object) -> Mapping[str, Any]:
    return value if isinstance(value, Mapping) else {}


def parse_info(raw: bytes) -> dict[str, Any] | None:
    """Coordinator and network facts of ``bridge/info`` (positive list)."""
    data = parse_json(raw, MAX_PAYLOAD)
    if not isinstance(data, Mapping):
        return None
    coordinator = _map(data.get("coordinator"))
    meta = _map(coordinator.get("meta"))
    network = _map(data.get("network"))
    serial = _map(_map(data.get("config")).get("serial"))
    ctype = _text(coordinator.get("type"))
    major, minor, maint = (_int(meta.get(k)) for k in ("majorrel", "minorrel", "maintrel"))
    release = None
    if major is not None and minor is not None:
        release = f"{major}.{minor}" + (f".{maint}" if maint is not None else "")
    port = serial.get("port")
    if isinstance(port, str) and port.strip():
        lowered = port.strip().lower()
        mode = "tcp" if lowered.startswith(("tcp://", "socket://", "mdns://")) else "serial"
    else:
        mode = None
    adapter = serial.get("adapter")
    adapter = adapter if isinstance(adapter, str) and adapter in KNOWN_ADAPTERS else None
    # ZeroStack: suspected from the type text or a release below 2 (TI's Z-Stack
    # firmware reports 2.6 or 2.7, ZeroStack its own 1.x), never from a date;
    # "confirmed" needs the optional ZeroStack check.
    zerostack = None
    if (ctype and "zerostack" in ctype.lower()) or (major is not None and major < 2):
        zerostack = "suspected"
    herdsman = _map(data.get("zigbee_herdsman")).get("version")
    return {
        "z2m_version": _text(data.get("version")),
        "herdsman_version": _text(herdsman),
        "coordinator": {
            "type": ctype,
            "ieee": _text(coordinator.get("ieee_address"), 18),
            "firmware_revision": _text(meta.get("revision")),
            "firmware_release": release,
            "product": _int(meta.get("product")),
            "transport_rev": _int(meta.get("transportrev")),
            "ezsp_version": _int(meta.get("ezsp")),
        },
        "network": {
            "channel": _int(network.get("channel")),
            "pan_id": _int(network.get("pan_id")),
            "extended_pan_id": _text(network.get("extended_pan_id")),
        },
        "mode": {"adapter": adapter, "connection": mode},
        "zerostack": zerostack,
        # For the rules only (not shown): active availability and debounced devices.
        "active_timeout_s": _active_timeout_s(_map(data.get("config")).get("availability")),
        "debounce": _debounce(_map(data.get("config"))),
    }


def _active_timeout_s(availability: object) -> int | None:
    """Active availability timeout plus its maximum jitter (s); ``None`` when off/unknown.

    ``config.availability`` of Zigbee2MQTT 2.x: ``true``/``false`` or an object with
    ``enabled`` and ``active {timeout (min), max_jitter (ms)}``; missing values take
    the defaults of Zigbee2MQTT.
    """
    if availability is True:
        return ACTIVE_TIMEOUT_MIN * 60 + ACTIVE_MAX_JITTER_MS // 1000
    if not isinstance(availability, Mapping):
        return None
    # Zigbee2MQTT 1.x wrote an object with "active" but without "enabled".
    enabled = availability.get("enabled", "active" in availability)
    if enabled is not True:
        return None
    active = _map(availability.get("active"))
    timeout = _num(active.get("timeout"))
    jitter = _num(active.get("max_jitter"))
    timeout = ACTIVE_TIMEOUT_MIN if timeout is None or timeout <= 0 else timeout
    jitter = ACTIVE_MAX_JITTER_MS if jitter is None or jitter < 0 else jitter
    return round(timeout * 60 + jitter / 1000)


def _debounce(config: Mapping[str, Any]) -> dict[str, Any]:
    """Devices whose state Zigbee2MQTT publishes debounced (``debounce`` > 0).

    Their processing time contains the debounce time (typically 0.5-1 s) and is no
    delay of Zigbee2MQTT. ``all``: set for every device in ``device_options``;
    ``except``: devices that switch it off again with ``debounce: 0``.
    """

    def on(options: object) -> bool:
        value = _num(_map(options).get("debounce"))
        return value is not None and value > 0

    devices, off = [], []
    for ieee, options in list(_map(config.get("devices")).items())[:MAX_DEBOUNCE_DEVICES]:
        if not (isinstance(ieee, str) and ieee.startswith("0x") and len(ieee) == 18):
            continue
        if on(options):
            devices.append(ieee.lower())
        elif _num(_map(options).get("debounce")) is not None:
            off.append(ieee.lower())
    return {
        "all": on(config.get("device_options")),
        "devices": sorted(devices),
        "except": sorted(off),
    }


def parse_health(raw: bytes) -> dict[str, Any] | None:
    """Positive list of ``bridge/health``; device counters are kept apart."""
    data = parse_json(raw, MAX_PAYLOAD)
    if not isinstance(data, Mapping):
        return None
    process = _map(data.get("process"))
    host = _map(data.get("os"))
    mqtt = _map(data.get("mqtt"))
    load = host.get("load_average")
    loads = [v for v in load if _num(v) is not None][:3] if isinstance(load, list) else None
    devices: dict[str, dict[str, Any]] = {}
    raw_devices = _map(data.get("devices"))
    for ieee, counters in list(raw_devices.items())[:MAX_HEALTH_DEVICES]:
        if not isinstance(ieee, str) or not ieee.startswith("0x") or len(ieee) != 18:
            continue
        item = _map(counters)
        devices[ieee.lower()] = {
            key: _num(item.get(key))
            for key in ("messages", "messages_per_sec", "leave_count", "network_address_changes")
        }
    healthy = data.get("healthy")
    return {
        "healthy": healthy if isinstance(healthy, bool) else None,
        "process": {
            "uptime_s": _num(process.get("uptime_sec")),
            "memory_percent": _num(process.get("memory_percent")),
        },
        "os": {"load_average": loads, "memory_percent": _num(host.get("memory_percent"))},
        "mqtt": {
            "connected": mqtt.get("connected") if isinstance(mqtt.get("connected"), bool) else None,
            "queued": _num(mqtt.get("queued")),
            "received": _num(mqtt.get("received")),
            "published": _num(mqtt.get("published")),
        },
        "devices": devices,
    }


def missing_routers(data: Mapping[str, Any]) -> list[dict[str, Any]] | None:
    """``missing_routers`` of a ``coordinator_check`` answer; ``None`` if not readable."""
    items = data.get("missing_routers")
    if not isinstance(items, list):
        return None
    out = []
    for item in items[:5_000]:
        entry = _map(item)
        ieee = entry.get("ieee_address")
        if isinstance(ieee, str) and ieee.startswith("0x"):
            out.append({"ieee": ieee.lower(), "name": _text(entry.get("friendly_name"), 128)})
    return out
