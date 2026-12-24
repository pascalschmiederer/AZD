"""Last known coordinator firmware per instance and the changes seen so far.

The firmware comes from ``bridge/info`` of the bridge mirror (``coordinator`` with
``type``, ``revision`` and ``release``); nothing is asked from the coordinator. The last
known version is kept in ``azd-firmware.json`` next to the database, so that a restart
of AZD neither misses a change made while it was stopped nor reports the same change
twice. The very first version seen is only remembered, it is no change.

A field missing in one of the two versions (an older Zigbee2MQTT without the release
parts, for example) is no change; only a field known on both sides and different is.
"""

from __future__ import annotations

import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

#: State file next to the database (statefile.py).
STATE_FILE = "azd-firmware.json"
#: Largest accepted state file.
MAX_STATE_BYTES = 512 * 1024
#: Changes kept per instance (newest kept); the events stay in the history anyway.
MAX_CHANGES = 50
#: Fields that identify a firmware version.
FIELDS = ("type", "revision", "release")
_MAX_TEXT = 64


@dataclass(frozen=True, slots=True)
class FirmwareChange:
    """One change: when it was seen, both versions, the id of its event."""

    instance_id: str
    at: int
    before: dict[str, str | None]
    after: dict[str, str | None]
    event_id: str

    def to_dict(self) -> dict[str, Any]:
        return {"at": self.at, "from": self.before, "to": self.after, "event_id": self.event_id}


def version_of(coordinator: object) -> dict[str, str | None] | None:
    """``{type, revision, release}`` of the mirror's ``coordinator``; ``None`` when neither
    revision nor release is known (e.g. an incomplete ``bridge/info`` during a start)."""
    if not isinstance(coordinator, Mapping):
        return None
    version = {key: _text(coordinator.get(key)) for key in FIELDS}
    if version["revision"] is None and version["release"] is None:
        return None
    return version


def _text(value: object) -> str | None:
    return value[:_MAX_TEXT] if isinstance(value, str) and value else None


def differs(old: Mapping[str, str | None], new: Mapping[str, str | None]) -> bool:
    """Whether a field known in both versions changed."""
    return any(
        old.get(key) is not None and new.get(key) is not None and old.get(key) != new.get(key)
        for key in FIELDS
    )


def _merged(old: Mapping[str, str | None], new: Mapping[str, str | None]) -> dict[str, str | None]:
    """``new`` with fields it lacks taken from ``old`` (same version, more known)."""
    return {key: new.get(key) if new.get(key) is not None else old.get(key) for key in FIELDS}


class FirmwareTracker:
    """Current version and changes per instance; plain data for the state file."""

    def __init__(self) -> None:
        #: Instance -> ``{"current": {...}, "since": ms, "changes": [...]}``.
        self.instances: dict[str, dict[str, Any]] = {}

    def observe(
        self, instance_id: str, coordinator: object, now: int
    ) -> tuple[bool, FirmwareChange | None]:
        """Take the coordinator part of a new ``bridge/info``.

        Returns whether the stored state changed (to be written) and the change, if the
        firmware is another than the last known one.
        """
        version = version_of(coordinator)
        if version is None:
            return False, None
        entry = self.instances.get(instance_id)
        if entry is None:
            self.instances[instance_id] = {"current": version, "since": now, "changes": []}
            return True, None
        current = entry["current"]
        if not differs(current, version):
            merged = _merged(current, version)
            if merged == current:
                return False, None
            entry["current"] = merged
            return True, None
        change = FirmwareChange(instance_id, now, dict(current), version, str(uuid.uuid4()))
        entry["current"] = version
        entry["since"] = now
        entry["changes"] = [
            *entry["changes"],
            {**change.to_dict(), "published": False},
        ][-MAX_CHANGES:]
        return True, change

    def mark_published(self, instance_id: str, event_id: str) -> bool:
        """Note that the event of a change is stored; ``False`` if it is not known."""
        for item in (self.instances.get(instance_id) or {}).get("changes") or []:
            if item["event_id"] == event_id:
                item["published"] = True
                return True
        return False

    def unpublished(self) -> list[FirmwareChange]:
        """Changes whose event was not stored yet (AZD stopped right after the change)."""
        out = []
        for instance_id, entry in self.instances.items():
            for item in entry["changes"]:
                if not item.get("published"):
                    out.append(
                        FirmwareChange(
                            instance_id, item["at"], item["from"], item["to"], item["event_id"]
                        )
                    )
        return out

    def view(self, instance_id: str) -> dict[str, Any]:
        """``firmware/history``: current version, since when, changes newest first."""
        entry = self.instances.get(instance_id)
        if entry is None:
            return {"current": None, "since": None, "changes": []}
        changes = [
            {key: item[key] for key in ("at", "from", "to", "event_id")}
            for item in reversed(entry["changes"])
        ]
        return {"current": dict(entry["current"]), "since": entry["since"], "changes": changes}

    def change_between(self, instance_id: str, start: int, end: int) -> dict[str, Any] | None:
        """Newest change in ``[start, end]`` (the one a comparison is about)."""
        for item in reversed((self.instances.get(instance_id) or {}).get("changes") or []):
            if start <= item["at"] <= end:
                return {key: item[key] for key in ("at", "from", "to", "event_id")}
        return None

    def remove_instance(self, instance_id: str) -> int:
        """Drop a deleted instance (on request); returns its entries (version and changes)."""
        entry = self.instances.pop(instance_id, None)
        return 0 if entry is None else 1 + len(entry.get("changes") or [])

    # -- state file -------------------------------------------------------------------

    def to_dict(self) -> dict[str, Any]:
        return {"version": 1, "instances": self.instances}

    def apply(self, data: Any) -> None:
        """Content of the state file; raises for anything not written by :meth:`to_dict`."""
        instances = data.get("instances") if isinstance(data, Mapping) else None
        if not isinstance(instances, Mapping):
            raise ValueError("instances must be an object")
        loaded: dict[str, dict[str, Any]] = {}
        for instance_id, entry in instances.items():
            if not isinstance(entry, Mapping):
                raise ValueError("instance entry must be an object")
            current = _version(entry.get("current"))
            since = entry.get("since")
            if current is None or not _ms(since):
                raise ValueError("current version is invalid")
            changes = []
            for item in entry.get("changes") or []:
                if not isinstance(item, Mapping):
                    raise ValueError("change must be an object")
                before, after = _version(item.get("from")), _version(item.get("to"))
                event_id = item.get("event_id")
                if before is None or after is None or not _ms(item.get("at")):
                    raise ValueError("change is invalid")
                if not isinstance(event_id, str) or not 0 < len(event_id) <= 64:
                    raise ValueError("change without event id")
                changes.append(
                    {
                        "at": item["at"],
                        "from": before,
                        "to": after,
                        "event_id": event_id,
                        "published": item.get("published") is True,
                    }
                )
            loaded[str(instance_id)] = {
                "current": current,
                "since": since,
                "changes": changes[-MAX_CHANGES:],
            }
        self.instances = loaded


def _ms(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _version(value: object) -> dict[str, str | None] | None:
    if not isinstance(value, Mapping):
        return None
    if any(value.get(k) is not None and not isinstance(value.get(k), str) for k in FIELDS):
        return None
    return {key: _text(value.get(key)) for key in FIELDS}


__all__ = [
    "FIELDS",
    "MAX_CHANGES",
    "MAX_STATE_BYTES",
    "STATE_FILE",
    "FirmwareChange",
    "FirmwareTracker",
    "differs",
    "version_of",
]
