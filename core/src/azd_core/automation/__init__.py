"""Values and notifications for other systems (phase 11).

* :mod:`.values`: diagnostic values per instance and per chosen device, prepared for
  entities of a home automation system (Home Assistant sensors). Only diagnostic
  values, never measurements of the devices.
* :mod:`.notifications`: which diagnostic events become a notification, grouped and
  rate-limited. Runtime independent; the adapters deliver them.
"""

from __future__ import annotations

from .notifications import (
    DEFAULT_TYPES,
    Notification,
    NotificationSettings,
    Notifier,
    event_severity,
    parse_notification_settings,
)
from .values import (
    DEVICE_KEYS,
    ENTITY_PERIOD,
    NETWORK_KEYS,
    device_values,
    network_values,
)

__all__ = [
    "DEFAULT_TYPES",
    "DEVICE_KEYS",
    "ENTITY_PERIOD",
    "NETWORK_KEYS",
    "Notification",
    "NotificationSettings",
    "Notifier",
    "device_values",
    "event_severity",
    "network_values",
    "parse_notification_settings",
]
