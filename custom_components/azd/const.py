"""Constants of the Advanced Zigbee Diagnostics integration."""

from __future__ import annotations

DOMAIN = "azd"
CONF_BASE_TOPIC = "base_topic"
CONF_INSTANCE_ID = "instance_id"
#: Where the data of an entry comes from; entries without it are Zigbee2MQTT.
CONF_BACKEND = "backend"
#: Entry option: read ZHA's internal objects (``zha.py``); off unless chosen.
CONF_ZHA_EXTENDED = "zha_extended"
#: Integration option: show the AZD panel in the HA sidebar (applies to all entries).
CONF_SHOW_IN_SIDEBAR = "show_in_sidebar"
#: Entry options: HA device of the coordinator board and role -> entity id.
CONF_COORDINATOR_DEVICE = "coordinator_device"
CONF_COORDINATOR_ENTITIES = "coordinator_entities"
#: Capability reported for management access to Zigbee2MQTT (stop/start, phase 10).
CAPABILITY_MANAGEMENT = "management"
#: Repairs hint when no collector data arrived this long after setup.
COLLECTOR_GRACE_S = 15 * 60
COLLECTOR_CHECK_INTERVAL_S = 5 * 60
#: History database below the HA configuration directory (not the recorder's).
DATABASE_PATH = ("azd", "azd.db")
#: Storage settings (retention, size) in ``.storage/``.
SETTINGS_STORE_KEY = "azd.settings"
#: Removed instances whose data stays: base topic and the "keep" choice, in ``.storage/``.
INSTANCES_LEFT_STORE_KEY = "azd.instances_left"
ISSUE_STORAGE_UNAVAILABLE = "storage_unavailable"
ISSUE_STORAGE_SET_ASIDE = "storage_set_aside"
#: A backup pause ends by itself after this time (end of backup never reported).
BACKUP_PAUSE_LIMIT_S = 30 * 60
#: How long a backup waits for a database that is still opening.
BACKUP_STORAGE_WAIT_S = 5 * 60
#: Entry options: devices with own diagnostic entities and notification settings.
CONF_ENTITY_DEVICES = "entity_devices"
CONF_NOTIFICATIONS = "notifications"
#: At most this many devices with own entities per entry (no flood of entities).
MAX_ENTITY_DEVICES = 20
#: Values of the entities are refreshed this often, and after each diagnosis run.
ENTITY_UPDATE_INTERVAL_S = 5 * 60
#: HA bus events for automations: every diagnostic event and every notification.
EVENT_DIAGNOSTIC = "azd_event"
EVENT_NOTIFICATION = "azd_notification"
#: Repairs hint per open infrastructure problem of an entry.
ISSUE_INCIDENT = "incident"
#: Folder of exports written by the action ``azd.export`` (below the HA config folder).
EXPORT_FOLDER = ("azd", "exports")
