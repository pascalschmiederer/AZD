"""Observations: single values about a device with provenance, method and quality."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Any

from .common import (
    SCHEMA_VERSION,
    EpochMs,
    ModelError,
    Provenance,
    Quality,
    Unit,
    validate_epoch_ms,
)
from .identity import DeviceKey

type ObservationValue = int | float | str | None


class ObservationKind(StrEnum):
    """What an observation describes."""

    LINK_QUALITY = "link_quality"
    SIGNAL_STRENGTH = "signal_strength"
    ROUND_TRIP_TIME = "round_trip_time"
    QUEUE_TIME = "queue_time"
    RETRIES = "retries"
    REQUEST_OUTCOME = "request_outcome"
    HOP_COUNT = "hop_count"
    LAST_HOP = "last_hop"
    ROUTE_RECORD = "route_record"
    #: Status of one AF_DATA_CONFIRM, labelled with its value range ("zstack:0xcd").
    SEND_STATUS = "send_status"
    #: Time from the data request to its AF_DATA_CONFIRM.
    CONFIRM_TIME = "confirm_time"
    #: Confirm time of a confirm reporting NWK_NO_ROUTE (0xCD): the coordinator's route search.
    NO_ROUTE_CONFIRM_TIME = "no_route_confirm_time"
    #: Parent the coordinator reported when the device joined (Z-Stack ZDO_TC_DEV_IND).
    JOIN_PARENT = "join_parent"
    #: Report numbering per received frame: ok, repeat, gap or other (ZCL TSN per endpoint).
    REPORT_SEQUENCE = "report_sequence"
    #: Reports missing in one numbering gap.
    REPORTS_MISSED = "reports_missed"
    #: Time from receiving a report frame to Zigbee2MQTT publishing the device state.
    Z2M_PROCESSING_TIME = "z2m_processing_time"


@dataclass(frozen=True, slots=True)
class Observation:
    """One value about one device at one point in time.

    A missing value is never stored as 0: ``value`` is ``None`` and
    ``unavailable_reason`` says why. Exactly one of the two is set.
    """

    device: DeviceKey
    kind: ObservationKind
    at: EpochMs
    value: ObservationValue
    unit: Unit
    provenance: Provenance
    method: str
    quality: Quality = Quality.GOOD
    unavailable_reason: str | None = None
    #: Only at the response time of an answer: last hop (label as in ``last_hop``) and hop
    #: count of the frame that carried it. Stored summed per hour, not with the raw value.
    way: tuple[str, int | None] | None = None

    def __post_init__(self) -> None:
        validate_epoch_ms(self.at)
        if isinstance(self.value, bool):
            raise ModelError("observation value must not be a bool")
        if (self.value is None) == (self.unavailable_reason is None):
            raise ModelError("set either a value or an unavailable_reason, not both or neither")
        if not self.method:
            raise ModelError("observation method must not be empty")

    @property
    def available(self) -> bool:
        """Whether the observation carries a value."""
        return self.value is not None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data including the schema version."""
        return {
            "schema_version": SCHEMA_VERSION,
            "device": self.device.to_dict(),
            "kind": self.kind.value,
            "at": self.at,
            "value": self.value,
            "unit": self.unit.value,
            "provenance": self.provenance.value,
            "method": self.method,
            "quality": self.quality.value,
            "unavailable_reason": self.unavailable_reason,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Observation:
        """Deserialize from :meth:`to_dict` output; rejects other schema versions."""
        if data.get("schema_version") != SCHEMA_VERSION:
            raise ModelError(f"unsupported schema_version: {data.get('schema_version')!r}")
        try:
            return cls(
                device=DeviceKey.from_dict(data["device"]),
                kind=ObservationKind(data["kind"]),
                at=data["at"],
                value=data["value"],
                unit=Unit(data["unit"]),
                provenance=Provenance(data["provenance"]),
                method=data["method"],
                quality=Quality(data["quality"]),
                unavailable_reason=data["unavailable_reason"],
            )
        except (KeyError, ValueError, TypeError) as err:
            raise ModelError(f"invalid observation: {err}") from err
