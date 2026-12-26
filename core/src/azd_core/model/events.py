"""Diagnostic events: persistent, chronological facts and suspicions about a network."""

from __future__ import annotations

import uuid
from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

from .common import (
    SCHEMA_VERSION,
    EpochMs,
    ModelError,
    normalize_ieee,
    validate_epoch_ms,
    validate_instance_id,
)

type DetailValue = str | int | float | bool | None


class EventType(StrEnum):
    """Kinds of diagnostic events."""

    DATA_GAP = "data_gap"
    COLLECTOR_RESTARTED = "collector_restarted"
    ADDRESS_CHANGED = "address_changed"
    CAPABILITY_CHANGED = "capability_changed"
    #: The coordinator reported a restart (Z-Stack SYS_RESET_IND).
    COORDINATOR_RESET = "coordinator_reset"
    #: A full recording stopped at its time or size limit.
    RECORDING_STOPPED = "recording_stopped"
    #: The serial link to the coordinator failed (EmberZNet ASH/EZSP).
    TRANSPORT_FAILURE = "transport_failure"
    #: The coordinator's stack changed its status (EmberZNet, e.g. network down).
    STACK_STATUS = "stack_status"
    #: A device's rating moved to or from "warning" or "critical".
    RATING_CHANGED = "rating_changed"
    #: A device left 12 to 20 s after joining: failed key exchange.
    PAIRING_FAILED = "pairing_failed"
    #: AZD stopped Zigbee2MQTT on purpose (energy scan); not an outage.
    PLANNED_INTERRUPTION = "planned_interruption"
    #: Infrastructure problem with a period: coordinator hangs although
    #: reachable, host or transport problem; ``details.kind`` and ``details.phase``.
    INFRASTRUCTURE_PROBLEM = "infrastructure_problem"
    #: Many devices went offline together: one event, not one per device.
    MASS_OUTAGE = "mass_outage"
    #: AZD's own capture failed (broker, no collector batch); no outage.
    CAPTURE_DISTURBED = "capture_disturbed"
    #: Zigbee2MQTT reported offline; a failed health check is a
    #: ``test_failed`` instead.
    COMMUNICATION_INTERRUPTED = "communication_interrupted"
    #: Zigbee2MQTT came back online after being offline (restart).
    Z2M_RESTARTED = "z2m_restarted"
    #: ZHA runs again after it was stopped or reloaded.
    ZHA_RESTARTED = "zha_restarted"
    #: After a disturbance the normal state held long enough.
    STABILIZED = "stabilized"
    #: A check AZD ran on request failed (health_check, coordinator_check).
    TEST_FAILED = "test_failed"
    #: AZD carried out a recovery action. In version 1 only the start
    #: of a Zigbee2MQTT that AZD itself stopped for an energy scan.
    RECOVERY_ACTION = "recovery_action"
    #: The coordinator firmware (revision, release or type in ``bridge/info``) changed;
    #: ``details.from`` and ``details.to`` name both versions.
    FIRMWARE_CHANGED = "firmware_changed"


class Certainty(StrEnum):
    """Observed facts are kept apart from suspected causes (REQUIREMENTS)."""

    OBSERVED = "observed"
    SUSPECTED = "suspected"


@dataclass(frozen=True, slots=True)
class DiagnosticEvent:
    """One entry of the event history of an instance."""

    instance_id: str
    type: EventType
    at: EpochMs
    certainty: Certainty
    summary: str
    devices: tuple[str, ...] = ()
    details: Mapping[str, DetailValue] = field(default_factory=dict)
    correlation_id: str | None = None
    id: str = field(default_factory=lambda: str(uuid.uuid4()))

    def __post_init__(self) -> None:
        object.__setattr__(self, "instance_id", validate_instance_id(self.instance_id))
        validate_epoch_ms(self.at)
        object.__setattr__(self, "devices", tuple(normalize_ieee(d) for d in self.devices))
        object.__setattr__(self, "details", dict(self.details))
        if not self.summary:
            raise ModelError("event summary must not be empty")

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data including the schema version."""
        return {
            "schema_version": SCHEMA_VERSION,
            "id": self.id,
            "instance_id": self.instance_id,
            "type": self.type.value,
            "at": self.at,
            "certainty": self.certainty.value,
            "summary": self.summary,
            "devices": list(self.devices),
            "details": dict(self.details),
            "correlation_id": self.correlation_id,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DiagnosticEvent:
        """Deserialize from :meth:`to_dict` output; rejects other schema versions."""
        if data.get("schema_version") != SCHEMA_VERSION:
            raise ModelError(f"unsupported schema_version: {data.get('schema_version')!r}")
        try:
            return cls(
                id=data["id"],
                instance_id=data["instance_id"],
                type=EventType(data["type"]),
                at=data["at"],
                certainty=Certainty(data["certainty"]),
                summary=data["summary"],
                devices=tuple(data["devices"]),
                details=data["details"],
                correlation_id=data["correlation_id"],
            )
        except (KeyError, ValueError, TypeError) as err:
            raise ModelError(f"invalid event: {err}") from err
