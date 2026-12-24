"""Coordinator card from HA entities.

The user picks the HA device of the coordinator board in the options of an entry; the
core proposes an entity per role from the entity registry (``suggest_roles``) and the
user may change each one. Only sensors, binary sensors and update entities can be
assigned, never switches or other controls. The assignment is stored in the entry
options by entity registry id (not entity id), so renaming an entity keeps it;
assignments stored by entity id are migrated at setup. The core reads it through
:func:`host_card_provider`, and a change of an assigned entity refreshes the
coordinator view.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, State, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import (
    async_track_entity_registry_updated_event,
    async_track_state_change_event,
)

from .azd_core.infrastructure.host_card import (
    ALLOWED_DOMAINS,
    ROLES,
    EntityInfo,
    EntityReading,
    valid_assignment,
)
from .const import CONF_COORDINATOR_DEVICE, CONF_COORDINATOR_ENTITIES, CONF_INSTANCE_ID, DOMAIN

#: Attributes read from an ``update`` entity (positive list).
_UPDATE_ATTRIBUTES = ("installed_version", "latest_version")


def device_entities(hass: HomeAssistant, device_id: str) -> list[EntityInfo]:
    """Assignable entities of an HA device (read-only domains only)."""
    registry = er.async_get(hass)
    out = []
    for entry in er.async_entries_for_device(registry, device_id):
        if entry.domain not in ALLOWED_DOMAINS or entry.disabled_by is not None:
            continue
        out.append(
            EntityInfo(
                entity_id=entry.entity_id,
                domain=entry.domain,
                device_class=entry.device_class or entry.original_device_class,
                unit=entry.unit_of_measurement,
                key=" ".join(
                    p for p in (entry.translation_key, entry.original_name, entry.entity_id) if p
                ),
                diagnostic=entry.entity_category is EntityCategory.DIAGNOSTIC,
            )
        )
    return out


def _stored(entry: ConfigEntry) -> dict[str, str]:
    """Stored role -> registry id (or, before the migration, entity id)."""
    raw = entry.options.get(CONF_COORDINATOR_ENTITIES)
    if not isinstance(raw, Mapping):
        return {}
    return {role: ref for role, ref in raw.items() if isinstance(ref, str)}


def assignment(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, str]:
    """Valid role -> current entity id of an entry (unknown roles are ignored).

    Registry ids resolve to the entity id of today, so a renamed entity stays assigned;
    a removed entity drops out.
    """
    registry = er.async_get(hass)
    out = {}
    for role, ref in _stored(entry).items():
        entity_id = er.async_resolve_entity_id(registry, ref)
        if entity_id is not None and valid_assignment(role, entity_id):
            out[role] = entity_id
    return out


def to_registry_ids(hass: HomeAssistant, chosen: Mapping[str, str]) -> dict[str, str]:
    """Role -> registry id for storing; entities not in the registry keep their id."""
    registry = er.async_get(hass)
    out = {}
    for role, entity_id in chosen.items():
        found = registry.async_get(entity_id)
        out[role] = found.id if found is not None else entity_id
    return out


def migrate(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Store an assignment kept by entity id by registry id (renaming then keeps it)."""
    stored = _stored(entry)
    migrated = to_registry_ids(
        hass, {role: ref for role, ref in stored.items() if valid_assignment(role, ref)}
    )
    if migrated and {**stored, **migrated} != stored:
        hass.config_entries.async_update_entry(
            entry,
            options={**entry.options, CONF_COORDINATOR_ENTITIES: {**stored, **migrated}},
        )


def _entry_of(hass: HomeAssistant, instance_id: str) -> ConfigEntry | None:
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.data.get(CONF_INSTANCE_ID) == instance_id:
            return entry
    return None


def host_card_provider(hass: HomeAssistant) -> Callable[[str], list[EntityReading] | None]:
    """Readings of the assigned entities of an instance; ``None`` = nothing assigned."""

    def read(instance_id: str) -> list[EntityReading] | None:
        entry = _entry_of(hass, instance_id)
        if entry is None or not entry.options.get(CONF_COORDINATOR_DEVICE):
            return None
        chosen = assignment(hass, entry)
        if not chosen:
            return None
        readings = []
        for role in ROLES:
            entity_id = chosen.get(role)
            if entity_id is None:
                continue
            state = hass.states.get(entity_id)
            attributes: Mapping[str, Any] = state.attributes if state is not None else {}
            readings.append(
                EntityReading(
                    role=role,
                    entity_id=entity_id,
                    domain=entity_id.split(".", 1)[0],
                    name=state.name if state is not None else None,
                    state=state.state if state is not None else None,
                    unit=attributes.get("unit_of_measurement"),
                    device_class=attributes.get("device_class"),
                    attributes={k: attributes.get(k) for k in _UPDATE_ATTRIBUTES}
                    if entity_id.startswith("update.")
                    else {},
                    changed_at=int(state.last_changed.timestamp() * 1000)
                    if state is not None
                    else None,
                )
            )
        return readings

    return read


def track(
    hass: HomeAssistant, entry: ConfigEntry, changed: Callable[[str], None]
) -> Callable[[], None]:
    """Call ``changed(instance_id)`` when an assigned entity changes; returns the unsubscribe.

    A renamed or removed entity (entity registry) subscribes again under its new id.
    """
    instance_id = entry.data[CONF_INSTANCE_ID]
    unsubscribe: list[Callable[[], None]] = []

    @callback
    def _changed(event: Event[EventStateChangedData]) -> None:
        # Only what the card shows: attribute-only updates do not reload the views.
        if _shown(event.data["old_state"]) != _shown(event.data["new_state"]):
            changed(instance_id)

    @callback
    def _registry_changed(_event: Event[er.EventEntityRegistryUpdatedData]) -> None:
        _subscribe()
        changed(instance_id)

    @callback
    def _stop() -> None:
        while unsubscribe:
            unsubscribe.pop()()

    @callback
    def _subscribe() -> None:
        _stop()
        entity_ids = sorted(set(assignment(hass, entry).values()))
        if entity_ids:
            unsubscribe.append(async_track_state_change_event(hass, entity_ids, _changed))
            unsubscribe.append(
                async_track_entity_registry_updated_event(hass, entity_ids, _registry_changed)
            )

    _subscribe()
    return _stop


def _shown(state: State | None) -> tuple[Any, ...] | None:
    """The parts of a state the card reads (same allow list as the provider)."""
    if state is None:
        return None
    attributes = state.attributes
    keys = ("unit_of_measurement", "device_class", *_UPDATE_ATTRIBUTES)
    return (state.state, state.name, *(attributes.get(k) for k in keys))
