"""Stable device identity and time-correct network address assignment.

A device is identified by ``(instance_id, ieee)``. Its name, area and 16-bit network
address are mutable attributes; address changes are kept as a timeline so that a
network address seen at time *t* resolves to the device that held it at *t*.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .common import (
    EpochMs,
    ModelError,
    normalize_ieee,
    validate_epoch_ms,
    validate_instance_id,
    validate_nwk,
)


@dataclass(frozen=True, slots=True)
class DeviceKey:
    """Network-specific, stable identity of a device."""

    instance_id: str
    ieee: str

    def __post_init__(self) -> None:
        object.__setattr__(self, "instance_id", validate_instance_id(self.instance_id))
        object.__setattr__(self, "ieee", normalize_ieee(self.ieee))

    def to_dict(self) -> dict[str, str]:
        """Serialize to plain data."""
        return {"instance_id": self.instance_id, "ieee": self.ieee}

    @classmethod
    def from_dict(cls, data: dict[str, object]) -> DeviceKey:
        """Deserialize from :meth:`to_dict` output."""
        return cls(str(data.get("instance_id")), str(data.get("ieee")))


@dataclass(frozen=True, slots=True)
class AddressAssignment:
    """A network address held by a device from ``valid_from`` until ``valid_to``."""

    nwk: int
    valid_from: EpochMs
    valid_to: EpochMs | None = None

    def covers(self, at: EpochMs) -> bool:
        """Whether the assignment was valid at ``at`` (end exclusive)."""
        return self.valid_from <= at and (self.valid_to is None or at < self.valid_to)


@dataclass(frozen=True, slots=True)
class DeviceSnapshot:
    """Persistable state of one device: identity, name and address timeline."""

    key: DeviceKey
    name: str | None = None
    addresses: tuple[AddressAssignment, ...] = ()


@dataclass(slots=True)
class _DeviceRecord:
    addresses: list[AddressAssignment] = field(default_factory=list)
    name: str | None = None


class IdentityRegistry:
    """Devices of all instances with their address timelines.

    Observations that arrive older than a device's current assignment cannot be
    placed reliably and are reported as ``late`` instead of rewriting history.
    """

    def __init__(self) -> None:
        self._devices: dict[DeviceKey, _DeviceRecord] = {}
        self._changed: dict[DeviceKey, None] = {}

    def ensure(self, key: DeviceKey) -> None:
        """Register a device without address information."""
        if key not in self._devices:
            self._devices[key] = _DeviceRecord()
            self._changed[key] = None

    def set_name(self, key: DeviceKey, name: str | None) -> None:
        """Set the current display name; history and identity are unaffected."""
        record = self._devices.get(key)
        if record is None:
            record = self._devices[key] = _DeviceRecord()
        elif record.name == name:
            return
        self._changed[key] = None
        record.name = name

    def take_changed(self) -> list[DeviceKey]:
        """Return and forget the devices changed since the last call (for persistence)."""
        changed = list(self._changed)
        self._changed.clear()
        return changed

    def snapshot(self, key: DeviceKey) -> DeviceSnapshot:
        """Return the persistable state of a known device."""
        record = self._devices.get(key)
        if record is None:
            raise ModelError(f"unknown device {key}")
        return DeviceSnapshot(key, record.name, tuple(record.addresses))

    def restore(self, snapshot: DeviceSnapshot) -> None:
        """Load a stored device (after a restart); not reported by :meth:`take_changed`."""
        self._devices[snapshot.key] = _DeviceRecord(list(snapshot.addresses), snapshot.name)

    def remove_instance(self, instance_id: str) -> int:
        """Forget every device of a deleted instance; returns how many there were."""
        keys = [k for k in self._devices if k.instance_id == instance_id]
        for key in keys:
            del self._devices[key]
            self._changed.pop(key, None)
        return len(keys)

    def name(self, key: DeviceKey) -> str | None:
        """Return the current display name, if known."""
        record = self._devices.get(key)
        return record.name if record else None

    def observe_address(self, key: DeviceKey, nwk: int, at: EpochMs) -> str:
        """Record that ``key`` used ``nwk`` at ``at``.

        Returns ``"new"`` for the first address, ``"unchanged"``, ``"changed"`` or
        ``"late"`` (older than the current assignment; ignored).
        """
        nwk = validate_nwk(nwk)
        at = validate_epoch_ms(at)
        record = self._devices.setdefault(key, _DeviceRecord())
        current = record.addresses[-1] if record.addresses else None
        if current is not None and at < current.valid_from:
            return "late"
        if current is not None and current.nwk == nwk:
            return "unchanged"
        self._release_address(key.instance_id, nwk, at, except_key=key)
        self._changed[key] = None
        if current is not None:
            record.addresses[-1] = AddressAssignment(current.nwk, current.valid_from, at)
        record.addresses.append(AddressAssignment(nwk, at))
        return "new" if current is None else "changed"

    def _release_address(
        self, instance_id: str, nwk: int, at: EpochMs, except_key: DeviceKey
    ) -> None:
        """Close an open assignment of ``nwk`` held by another device of the instance."""
        for key, record in self._devices.items():
            if key == except_key or key.instance_id != instance_id or not record.addresses:
                continue
            last = record.addresses[-1]
            if last.valid_to is None and last.nwk == nwk and last.valid_from <= at:
                record.addresses[-1] = AddressAssignment(last.nwk, last.valid_from, at)
                self._changed[key] = None

    def resolve(self, instance_id: str, nwk: int, at: EpochMs) -> DeviceKey | None:
        """Return the device that held ``nwk`` in ``instance_id`` at ``at``."""
        for key, record in self._devices.items():
            if key.instance_id != instance_id:
                continue
            if any(a.nwk == nwk and a.covers(at) for a in record.addresses):
                return key
        return None

    def address_at(self, key: DeviceKey, at: EpochMs) -> int | None:
        """Return the address ``key`` held at ``at``."""
        record = self._devices.get(key)
        if record is None:
            return None
        return next((a.nwk for a in record.addresses if a.covers(at)), None)

    def history(self, key: DeviceKey) -> tuple[AddressAssignment, ...]:
        """Return the address timeline of a device, oldest first."""
        record = self._devices.get(key)
        if record is None:
            raise ModelError(f"unknown device {key}")
        return tuple(record.addresses)

    def devices(self, instance_id: str | None = None) -> list[DeviceKey]:
        """Return known devices, optionally of one instance, sorted by IEEE."""
        keys = [k for k in self._devices if instance_id is None or k.instance_id == instance_id]
        return sorted(keys, key=lambda k: (k.instance_id, k.ieee))
