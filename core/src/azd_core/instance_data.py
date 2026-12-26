"""Data a removed instance left behind: what there is, and deleting it on request.

Removing an instance (in Home Assistant also every reload of its entry) only detaches
it: its history in the database and its entries in the ``azd-*.json`` state files stay,
so a reload or a mistaken removal loses nothing. Deleting them is a separate step,
started by the user for an instance that is no longer configured: the database rows in
one transaction (``Storage.delete_instance``), then the entries of every service with a
state file (``remove_instance`` of each, which writes its file).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from .runtime import Core

_LOGGER = logging.getLogger(__name__)


class InstanceInUseError(RuntimeError):
    """The instance is configured (again): its data is in use and is not deleted."""


class InstanceDataOwner(Protocol):
    """A service that keeps entries of an instance in a state file."""

    def count_instance(self, instance_id: str) -> int:
        """Entries of the instance (roughly; for the confirmation)."""
        ...

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the entries of the instance, write the file; returns how many."""
        ...

    def instance_ids(self) -> set[str]:
        """Instances with entries."""
        ...


@dataclass
class InstanceData:
    """Rows per table (database) and entries per service (state files)."""

    rows: dict[str, int] = field(default_factory=dict)
    entries: dict[str, int] = field(default_factory=dict)
    #: Services whose entries could not be deleted (their file stays as it was).
    failed: list[str] = field(default_factory=list)

    @property
    def empty(self) -> bool:
        return not any(self.rows.values()) and not any(self.entries.values())

    def to_dict(self) -> dict[str, Any]:
        return {"rows": dict(self.rows), "entries": dict(self.entries), "failed": self.failed}


def owners(core: Core) -> dict[str, InstanceDataOwner]:
    """Every service with entries per instance in a state file, by name."""
    return {
        "routing": core.routing,
        "network_map": core.network_map,
        "diagnosis": core.diagnosis,
        "infrastructure": core.infrastructure.monitor,
        "zerostack": core.zerostack,
        "operations": core.operations,
        "energy_scan": core.energy_scan,
        "recording": core.recording,
        "background_checks": core.active_tests.background,
        "firmware": core.firmware,
        "availability": core.outages,
    }


async def instance_ids(core: Core) -> set[str]:
    """Every instance with rows in the database or entries in a state file."""
    await core.storage_ready()
    found = set(await core.services.storage.instance_ids())
    for owner in owners(core).values():
        found |= owner.instance_ids()
    return found


async def inventory(core: Core, instance_id: str) -> InstanceData:
    """What :func:`delete` would delete (the raw values estimated)."""
    await core.storage_ready()
    rows = await core.services.storage.count_instance(instance_id)
    entries = {name: owner.count_instance(instance_id) for name, owner in owners(core).items()}
    return InstanceData(rows, entries)


async def delete(core: Core, instance_id: str) -> InstanceData:
    """Delete the rows and entries of an instance that is no longer configured.

    The caller holds the core's configuration lock, so the instance cannot be added
    meanwhile. Refused (``InstanceInUseError``) for a configured instance and
    (``StorageError``) while the storage is paused for a backup; the database goes
    first, in one transaction, so a refusal there changes nothing. A service whose file
    cannot be written is named in ``failed``; the others are deleted all the same.
    """
    if core.config.instance(instance_id) is not None:
        raise InstanceInUseError(f"instance {instance_id} is configured")
    storage = core.services.storage
    rows = await storage.delete_instance(instance_id)
    result = InstanceData(rows)
    for name, owner in owners(core).items():
        try:
            result.entries[name] = await owner.remove_instance(instance_id)
        except Exception:
            _LOGGER.exception("deleting the %s entries of instance %s failed", name, instance_id)
            result.failed.append(name)
    core.identities.remove_instance(instance_id)
    _LOGGER.info(
        "deleted the data of instance %s on request: rows %s, entries %s",
        instance_id,
        rows,
        result.entries,
    )
    return result


__all__ = [
    "InstanceData",
    "InstanceDataOwner",
    "InstanceInUseError",
    "delete",
    "instance_ids",
    "inventory",
]
