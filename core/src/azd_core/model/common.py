"""Shared primitive types and validators of the internal data model (schema v1)."""

from __future__ import annotations

import re
import uuid
from enum import StrEnum

#: Version of the internal data model. Bump on incompatible changes and add a migration.
SCHEMA_VERSION = 1

#: Timestamps are UTC milliseconds since the Unix epoch, as plain integers.
type EpochMs = int

_IEEE_HEX = re.compile(r"^(?:0[xX])?([0-9a-fA-F]{16})$")
_NWK_MAX = 0xFFFF


class ModelError(ValueError):
    """Raised when data does not satisfy the internal data model."""


class Provenance(StrEnum):
    """Where a value comes from (REQUIREMENTS: measured, coordinator, derived, estimated)."""

    MEASURED = "measured"
    COORDINATOR = "coordinator"
    DERIVED = "derived"
    ESTIMATED = "estimated"


class Quality(StrEnum):
    """How far a value can be trusted."""

    GOOD = "good"
    LIMITED = "limited"
    UNRELIABLE = "unreliable"


class Unit(StrEnum):
    """Units shown with every value; ``RAW`` marks Zigbee raw values or labels."""

    DBM = "dBm"
    LQI = "lqi"
    MILLISECONDS = "ms"
    SECONDS = "s"
    COUNT = "count"
    PERCENT = "%"
    HOPS = "hops"
    RAW = "raw"


def normalize_ieee(value: object) -> str:
    """Return an IEEE address as ``0x`` plus 16 lowercase hex digits."""
    if not isinstance(value, str):
        raise ModelError(f"IEEE address must be a string, got {type(value).__name__}")
    match = _IEEE_HEX.match(value.strip())
    if not match:
        raise ModelError(f"invalid IEEE address: {value!r}")
    return "0x" + match.group(1).lower()


def validate_nwk(value: object) -> int:
    """Return a 16-bit Zigbee network address."""
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= _NWK_MAX:
        raise ModelError(f"invalid network address: {value!r}")
    return value


def validate_epoch_ms(value: object) -> EpochMs:
    """Return a non-negative integer timestamp in UTC milliseconds."""
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ModelError(f"invalid timestamp (UTC ms expected): {value!r}")
    return value


def new_instance_id() -> str:
    """Create the stable identifier of a Zigbee2MQTT instance (one Zigbee network)."""
    return str(uuid.uuid4())


def validate_instance_id(value: object) -> str:
    """Return a canonical instance UUID string."""
    if not isinstance(value, str):
        raise ModelError(f"instance id must be a string, got {type(value).__name__}")
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise ModelError(f"invalid instance id: {value!r}") from None
