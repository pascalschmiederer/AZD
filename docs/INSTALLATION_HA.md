# Installation in Home Assistant

**English** | [Deutsch](INSTALLATION_HA.de.md)

**What:** Guide to installing and setting up the Home Assistant integration `azd`.
**Why:** The integration should be installable without knowing the source code.

**Status:** in development before version 1. The integration sets up instances, connects them to the core and provides the WebSocket API, the diagnostics, the history database and the interface in the sidebar. What the interface does in detail: [FUNKTIONEN.md](FUNKTIONEN.md). Diagnostic data only arrives once the collector `azd_collector` is installed in Zigbee2MQTT ([SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md)).

## Requirements

- Home Assistant 2026.11 or newer; the Marketplace is built in
- for Zigbee2MQTT: the MQTT integration of Home Assistant set up and connected to the broker Zigbee2MQTT uses. Zigbee2MQTT itself may run as an add-on, in Docker or on another machine. Home Assistant has exactly one broker; AZD reaches Zigbee2MQTT on another broker only through a broker bridge (see [KOMPATIBILITAET.md](KOMPATIBILITAET.md#installation-types)).
- or ZHA (experimental): the "Zigbee Home Automation" integration, no MQTT; see [ZHA.md](ZHA.md)
- for the Marketplace: a GitHub account, because AZD is added as a custom repository

## Installation

### Via the Marketplace

The Marketplace installs the release ZIP `azd.zip` (`zip_release` in `hacs.json`). It contains the integration, the runtime part of the core and the built collector `azd_collector.cjs` for Zigbee2MQTT. An administrator installs the collector with a click from the AZD interface (**Settings → Collector**, with a confirmation dialog; if it is missing, a notice in the overview links there) or by hand; see [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md).

1. Under **Settings → Marketplace** select **Add from link** and enter `https://github.com/pascalschmiederer/AZD`. If you are asked for the type, choose **Integration**. The first time, the Marketplace shows a notice about the risks of community content and asks you to connect GitHub.
2. On the page of **Advanced Zigbee Diagnostics** select **Install**.
3. Restart Home Assistant.

Updates then also come through the Marketplace and appear under **Settings → Updates**. Do not edit files in `config/custom_components/azd/` by hand: the Marketplace overwrites them with the next update.

### Without the Marketplace

1. Download the release ZIP `azd.zip` from the [releases on GitHub](https://github.com/pascalschmiederer/AZD/releases) (with `SHA256SUMS` for checking) or build it yourself (the built collector is versioned under `core/src/azd_core/bundles/`; `bash scripts/sammler-pruefen.sh` checks it against the source with Docker):

   ```bash
   python3 scripts/release-bauen.py
   ```

   The result is in `tmp/release/azd.zip`.
2. Unpack the content of the ZIP into `config/custom_components/azd/` in Home Assistant. The file `manifest.json` must then sit directly in this folder.
3. Restart Home Assistant.

Anyone switching to the Marketplace later installs AZD there as described above; it then takes over the folder.

## Setup

Under **Settings → Devices & services → Add integration → Advanced Zigbee Diagnostics**. Each Zigbee2MQTT instance and the ZHA network gets its own entry. All entries share one core.

- **Automatic:** AZD uses the existing MQTT connection of Home Assistant, without credentials of its own. It reads the retained message `<base_topic>/bridge/info` of each instance and suggests all instances found that are not set up yet. Multi-level base topics such as `home/zigbee2mqtt` are recognised. If no instance answers, the manual input opens.
- **Manual:** enter the base topic yourself (default: `zigbee2mqtt`, or the base topic of the former project if it is set up). If no instance answers on this topic, the dialog says so. Submitting again sets it up anyway, for example when Zigbee2MQTT is not running at the moment.
- **Discovered:** When a new Zigbee2MQTT instance appears on the broker, Home Assistant suggests it under "Discovered" (base topics with up to three levels).
- **ZHA (experimental):** Only offered when ZHA is set up in Home Assistant. AZD asks whether to use the extended ZHA diagnosis and says what it adds and what ZHA cannot deliver. If ZHA is not running or cannot be read, the dialog says so and the extended diagnosis stays off. Details and later changes: [ZHA.md](ZHA.md#setting-it-up).

If both the MQTT integration and ZHA are missing, setup stops with a notice. An instance that is already set up is not created twice.

**Retention at first setup:** If the configuration directory of Home Assistant is on an SD card, on a USB drive or on storage that was not recognised reliably, the very first setup also offers the profile "Spare the SD card": how long raw data is kept (6, 12, 24 or 48 hours, 24 preselected instead of the default 48) and "Write only every few minutes" (ticked: AZD writes every 5 minutes instead of every 2; after a hard crash up to 5 minutes of data are missing). The write interval is what spares the card; the retention mostly limits the file size. It only asks as long as no AZD entry exists and no storage settings are saved; on a reliably recognised SSD, NVMe, eMMC or hard disk and for further instances the dialog asks nothing. The value goes into the storage settings and can be changed at any time under Settings → "Storage", where "Profile" switches between "Standard", "Spare the SD card" and "Own values".

After setup:

- **Configure:** a menu with three parts, a fourth with settings of the former project: **Take over from the former project** ([MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.md)). **Entities** and **Notifications** are described [below](#entities-actions-and-notifications). **General:** change the display name, show or hide the sidebar entry, optionally choose the **coordinator device**: the HA device of the coordinator board. This only exists for a network coordinator with its own HA integration, for example an SMLIGHT SLZB via the SMLIGHT integration; a USB stick usually has no such device, then leave the field empty. In the second step AZD suggests one entity per role (connection mode, uptime, firmware, firmware update), recognised by domain, device class and key, not by fixed entity IDs. Every assignment can be changed or cleared; only sensors, binary sensors and update entities can be chosen, never switches. The board temperature is never suggested and only appears when it is selected. Renaming the assigned entity in Home Assistant does not remove the assignment. A binary sensor for the connection mode appears translated (for example "connected"), not as "on"/"off". The values are shown by the diagnosis stop "Coordinator to HA" as the card "Coordinator board"; an empty device field removes the card.
- **Reconfigure:** change the base topic. The instance keeps its ID and its settings.
- **Reload, disable, delete:** without restarting Home Assistant.

The core runs as long as Home Assistant runs. Reloading or removing an entry only detaches its instance and writes the buffer to the database.

## Interface

After setup, **Zigbee Diagnostics** appears in the sidebar (icon `mdi:graph-outline`, address `/azd`). The title follows the system language of Home Assistant (**Settings → System → General**) and is set when the integration loads: German gives "Zigbee-Diagnose", any other language "Zigbee Diagnostics". The texts within the page follow the profile language of the user. There is one panel for all instances.

- **Overview:** status band, metric cards with response time chart and the state of MQTT, Zigbee2MQTT, data collection (collector) and database per instance. The period (1 h, 24 h, 7 or 14 days) is chosen in the header and also applies to diagnosis and device detail. The overview triggers nothing; if the collector is missing or an update is available, a notice links to **Settings → Collector**.
- **Settings → Info:** all versions that can be determined (AZD, Home Assistant, Python, SQLite, Zigbee2MQTT, zigbee-herdsman, coordinator, collector) and the capabilities per instance.
- **Devices:** list with search, filters (availability, type, area from the HA device registry) and sorting (default: by diagnosis; "Signal (LQI)" and "Last seen" are optional columns, hidden by default); tabs for groups and bindings. The device detail has two tabs: "Diagnosis" with verdict, metrics and response time chart, with a warning on low battery; "Management" with bindings and reporting, the inventory fields including the installed firmware version, addresses and groups. Firmware versions and updates stay in Zigbee2MQTT.
- **Actions (write permission only):** in the device detail, tab "Management": "Read from device" (asks the device only on click; battery devices at once and, if asleep, at their next wake-up within 10 minutes) and "Start test" (see [FUNKTIONEN.md](FUNKTIONEN.md#tests)); in the settings tab "Zigbee2MQTT" log level and restart of Zigbee2MQTT. Every action shows its impact ("no radio traffic", "active", "disruptive"); consequential actions ask first in a dedicated dialog, Cancel or Esc sends nothing. AZD then shows "running", then "confirmed" or "rejected" with the text of Zigbee2MQTT. Changes only appear once Zigbee2MQTT has confirmed them. AZD only displays bindings, reporting and groups. Renaming, removing, reconfiguring, re-interviewing, bindings, reporting, groups and pairing new devices are done in the Zigbee2MQTT interface; likewise control, sensor values, device settings and firmware updates. AZD sends via the MQTT integration of Home Assistant to `<base_topic>/bridge/request/…` and `<base_topic>/<device>/get`; the MQTT user of Home Assistant needs write permission there if the broker uses an ACL.
- **Z2M log (write permission only):** separate navigation item with the last 1,000 lines of the Zigbee2MQTT log per instance (in memory only, still there after reloading the page). Minimum level and text filter only affect the display; scrolling up pauses following, "Jump to latest" resumes it. Readers do not see the log because it contains MQTT payloads.
- **Radio analysis (energy scan):** measures the occupancy of Zigbee channels 11–26 (relative 0–100 %), highlights the operating channel, shows the position of Wi-Fi channels 1, 6 and 11 (not measured), saved measurements for comparing, renaming and deleting, and a channel recommendation only once there are several measurements at different times of day. AZD never changes the channel. For the scan AZD stops Zigbee2MQTT (about 30 s without Zigbee control) and starts it again afterwards, also on error or cancellation; a dialog with the last measured duration asks first. Requirements: Zigbee2MQTT as an add-on, Z-Stack coordinator, management interface set up (see [Setting up the energy scan](#setting-up-the-energy-scan)). The overview shows the card "Radio channels" once a measurement is saved.
- **Performance:** response time by way back, hops, last hop and route changes, plus route discoveries; its own period of 1 h, 24 h, 7 d or 14 d. Only evaluates existing data and sends nothing. Only Z-Stack coordinators with the collector installed report the way back (see [FUNKTIONEN.md](FUNKTIONEN.md#performance)).
- **Network map:** coordinator (square), routers (circle) and end devices (diamond) with links from neighbour tables, observed paths and earlier routes; legend only with the visible kinds and counts, "weak" dashed, "not measured" dotted. Search (name, manufacturer, model, with "1/N"), filters by role, diagnosis, router, signal and HA area, number of neighbours per router (default 3). A selected device shows its path to the coordinator, diagnosis, device page and "Open in Home Assistant"; Esc clears the selection. Opening never sends anything. Administrators only: drag nodes (stays pinned), "Rearrange" and "Refresh" (queries the neighbour tables of all routers one after another, about 2 min for 50 routers, with "Read routes as well" about 6 min; at the earliest 10 min after the last scan; runs as a task and can be cancelled). Without the streamed request channel of the collector, Zigbee2MQTT queries itself ("not streamed", the map only appears at the end).
- **Events:** event history, filterable by period, kind, instance and device; related events of one incident are shown as a group, "observed" and "suspected" are marked separately.
- **Diagnosis → Coordinator to HA:** path radio → coordinator → Zigbee2MQTT → MQTT → AZD → Home Assistant with typical and worst duration per section, network-wide hints, open infrastructure problems, channel, PAN ID, coordinator type, firmware and operating mode (never the network key). Write permission only: state of Zigbee2MQTT (`bridge/health`), "Check now" (asks Zigbee2MQTT whether it answers) and "Routers missing at the coordinator" (about 45 s, occupies the radio, asks first).
- **Settings → System:** self-diagnosis per instance and of AZD (storage medium of the database with write volume per day, for an SD card or uncertain detection a hint on the profile "Spare the SD card"; nothing is changed automatically) and the thresholds of the infrastructure rules. Row **ZeroStack telemetry** (operable with write permission only): "Check for ZeroStack" asks a Z-Stack coordinator once whether its firmware supports ZeroStack (serial, no radio traffic; needs a current collector). Only on "confirmed" does the switch "Telemetry" appear, off by default. When switched on, retries and signal at the first radio hop, the view of the coordinator's device table and discarded duplicates appear with the source "Coordinator (ZeroStack)" in the device diagnosis, at the routers and under "Path to the coordinator". The choice applies again after a restart of Zigbee2MQTT. For this the collector listens on `<base_topic>/bridge/azd/config`; AZD writes there via the MQTT integration.
- **Settings → Diagnosis profiles, Zigbee2MQTT, Collector:** profiles and limits; log level and restart of Zigbee2MQTT; installation of the collector (see above and [FUNKTIONEN.md](FUNKTIONEN.md#settings)).
- **Settings → Instances, Storage, Export and Capture:** instances (view; adding and changing still via **Devices & services**), storage (retention, size limit; only administrators change it), pseudonymised export and capture.
- **Show in sidebar:** can be switched off under **Configure** of any AZD entry; the setting applies to all entries, without a restart. The panel stays reachable under `/azd`.

All logged-in users see the panel; users without administrator rights see no buttons for changes, and the server refuses changing commands for them.

## History database

- **Location:** `/config/azd/azd.db` (SQLite with WAL, independent of the Home Assistant recorder). Structure, rollup and cleanup: [DATENMODELL.md](DATENMODELL.md#persistent-storage-azd_corestorage).
- **Start:** The file is opened and checked in the background so that the integrity check on an SD card does not delay setup. Until then incoming collector messages wait in the queue (at most 10,000 per instance), history queries report `unavailable`. Whatever arrives beyond that is discarded and counted by the queue (`mqtt_queue_dropped` in the diagnostics); it does not appear as a data gap in the history.
- **Writing and shutdown:** AZD collects the measurements and writes them to the file once per minute (earlier in very large networks, as soon as 5,000 measurements are buffered). When Home Assistant stops or restarts, when an entry is reloaded or removed and at the end of a backup pause, AZD writes the buffer immediately; on stop the file is closed afterwards. After a hard abort (the process is killed without Home Assistant shutting down) the measurements of the last minute may be missing, after a power failure a little more (data not yet written to disk by the operating system, usually about 30 s); the file stays consistent. AZD keeps the 5-minute and hourly values of the current interval in memory and only writes them after the interval ends (spares the storage medium); after a hard abort AZD recalculates them at the next start from the stored measurements (warning in the log "history was not closed properly"). Older installations with the earlier default of 5 s are switched to one minute at start.
- **Retention:** default 48 hours of raw measurements, 14 days of 5-minute values, 90 days of hourly values, 90 days of events, at most 1 GB. Next to the file is the WAL (`azd.db-wal`, usually about 40 MB, up to about 66 MB), which does not count towards the limit. When the limit is reached, AZD first shortens raw measurements, but keeps at least 6 hours of them and shortens the oldest rolled-up values before that; the retention actually reached is reported by `storage/settings` as `effective_retention`. In large networks 1 GB is not enough for 48 hours of raw measurements (see [load target](ARCHITEKTUR.md#load-target)). It can be changed in the interface under **Zigbee Diagnostics → Settings → Storage** or with the WebSocket command `azd/command` with `storage/settings/update` (administrators, [API.md](API.md)). The settings are stored in `/config/.storage/azd.settings`.
- **Backup:** AZD registers with the backup function of Home Assistant. Before the backup AZD writes the buffer, transfers the WAL into the main file and pauses writing; afterwards it continues. Home Assistant also reports the end after a failed backup. Because a Supervisor backup reports start and end separately, the pause ends by itself after 30 minutes at the latest (`BACKUP_PAUSE_LIMIT_S`, with a warning in the log). Pausing longer does not help, because the buffer (default 50,000 observations) would discard data anyway. Data arriving during the pause is collected and written afterwards.
- **Limit of the backup pause:** If a backup takes longer than 30 minutes, or if the database is still not open 5 minutes after the start (then there is no pause at all), the copy of `azd.db` can be inconsistent. More precisely: new data first lands only in the WAL (`azd.db-wal`); SQLite discards an incompletely copied WAL on opening back to the last complete transaction, which is harmless. The copy only becomes inconsistent when a checkpoint (automatic from about 10,000 pages, i.e. about 40 MB in the WAL) changes the main file while the backup reads it. After a restore AZD checks the file at start (`quick_check`); if the check detects the damage, the file is set aside and reported as a repairs notice, and AZD starts with an empty database. In a trial with 40 files artificially assembled from two states, the check detected all of them. This is not guaranteed: if the difference only affects data pages without a structural change, such a copy can pass the check and mix values from two points in time. AZD reports both cases with a warning in the log when they occur.
- **Restoring, updating, rolling back:** see [Backup and restore](#backup-and-restore) and [Updating and rolling back](#updating-and-rolling-back).

## What AZD stores where

| Location under `/config` | Content |
|---|---|
| `.storage/core.config_entries` | instances (base topic, ID) and their options (name, sidebar, coordinator device, entities, notifications); managed by Home Assistant |
| `.storage/azd.settings` | settings: storage, metrics, tasks, diagnosis profiles with limits, assignments and exclusions, energy scan setup |
| `.storage/azd.notifications` | last notification per event type and instance, so that the quiet time of notifications survives a restart |
| `azd/azd.db` (with `azd.db-wal`, `azd.db-shm`) | history: measurements, rolled-up values, events, devices and addresses |
| `azd/azd-*.json` | saved energy scans, network map with layout and neighbour tables, routing history, open infrastructure problems, task journal, results of the background checks, state of the diagnosis rating (reported and pending levels), online/offline changes of the devices, marker file of the recording |
| `azd/exports/` | exports of the action `azd.export` |

Removing an AZD entry leaves all of this in place; see [Removal](#removal) for deleting the data of one instance or all data.

With an update the Marketplace only replaces `custom_components/azd/`; everything above stays.

## Backup and restore

- **With the Home Assistant backup (recommended):** **Settings → System → Backups**. The backup contains the whole configuration folder, so all locations above. The option "Include database" only concerns the database of the Home Assistant recorder, not `azd/azd.db`; the AZD database is always included. The Home Assistant backup without Supervisor only leaves out `*.db-shm` directly in the configuration folder; `azd/azd.db-shm` ends up in the backup, but is harmless because SQLite rebuilds this helper file on opening (not checked for Supervisor backups).
- **Consistent during operation:** Before the backup AZD writes the buffer, transfers the WAL into `azd.db` and pauses writing until the end (see "Backup" and "Limit of the backup pause" above). The file `azd.db` in the backup is thus complete on its own. A test creates a real backup with the backup module of Home Assistant while unwritten data is only in the WAL, and restores it (`tests/ha/test_backup.py`).
- **Restoring:** Restore the backup in Home Assistant. At start AZD checks the file (`quick_check`) and upgrades an older state automatically (see below). Data after the time of the backup is missing.
- **Own copy without the Home Assistant backup:** never copy `azd.db` with `cp` while Home Assistant is running: the newest data is then only in the WAL, and a copy during a checkpoint is inconsistent. Either stop Home Assistant first and copy the folder `azd/`, or during operation use the backup function of SQLite, which also takes the WAL into account. With the program `sqlite3` (not available in every environment):

  ```bash
  sqlite3 /config/azd/azd.db ".backup '/backup/azd-copy.db'"
  ```

  Without `sqlite3`, with Python:

  ```bash
  python3 -c "import sqlite3; s=sqlite3.connect('/config/azd/azd.db'); d=sqlite3.connect('/backup/azd-copy.db'); s.backup(d); d.close(); s.close()"
  ```

  To restore, stop Home Assistant, put the copy in place as `azd/azd.db` and remove the old files `azd/azd.db-wal` and `azd/azd.db-shm` (they belong to the old file), then start. For the settings, also back up `.storage/azd.settings`.

## Updating and rolling back

- **Before an update** create a Home Assistant backup. It is the way back.
- **At the first start after the update** AZD upgrades the database step by step to the current schema (`PRAGMA user_version`, each step in its own transaction; if a step fails, the previous state stays fully intact). Outdated values in the settings are adjusted on loading; an invalid section falls back to the default and is kept unchanged under `rejected` in `.storage/azd.settings`. Profiles, settings, history, saved scans and events are kept. This is tested with the stored data of older versions (development versions 0.0.50 with schema 3 and 0.0.60 with schema 4, from before the first public release), produced by their own code (`tests/ha/test_migration.py`, data in `tests/ha/daten_migration/`). The step to schema 5 rebuilds the index of the raw measurements: about 20 s for a 1 GB file on an NVMe SSD, longer on an SD card, and temporarily about 250 MB of free space. Home Assistant starts normally meanwhile; the history is only available afterwards.
- **Rolling back:** Restore the backup created before the update; it also contains `custom_components/azd/` in the old version. This is the only complete way back. Without this backup, choose **⋮ → Install another version** on the page of AZD in the Marketplace, select the older version and restart Home Assistant. Then: if the update raised the database schema, the older version rejects `azd/azd.db`, does not change the file and reports this under **Repairs** ("History database is from a newer version"); live data keeps working, only without stored history. After updating to the newer version again, the history is back. A settings section the older version does not accept is put under `rejected` instead of being deleted (every published version does this; internally since development version 0.0.60), and the older version works with default values for it; it stays there even after updating again and has to be restored by hand. There is no downgrade of the database itself.
- **From the former project (`z2m`):** [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.md).

## Resource requirements

Measured as additional load compared with the same Home Assistant instance without AZD (30 minutes each without and with AZD, measurement script `scripts/lastmessung.py`): in the developer's network (live, mirrored read-only) and at the load target with a generated test data set in real time. Measured on a desktop processor; the values for Pi and mini PC are extrapolated from it via single-core performance (assumption, rough factors: Raspberry Pi 4 ≈ 8, Raspberry Pi 5 ≈ 3, mini PC with Intel N100 ≈ 1.8).

| Network | CPU (mean, share of one core) | Memory | Write load of the history database |
|---|---|---|---|
| about 70–90 devices with collector (measured on the developer's network) | Pi 4 below 1 %, Pi 5 and mini PC below 0.5 % | +25–50 MiB | about 0.3 GB/day |
| about 500 devices | Pi 4 about 5 %, Pi 5 about 2 %, mini PC about 1 % | +50 MiB | about 1.2 GB/day |
| load target 3 × 500 devices | Pi 4 about 15 % (peaks around 30 %), Pi 5 about 5–6 %, mini PC about 3 % | +70–85 MiB | about 4.6 GB/day |

- In normal operation AZD sends no MQTT messages. The collector costs Zigbee2MQTT less than 0.1 % of one core and at most about 10 MiB; it sends 12 packets per minute.
- The write load applies to a new file in the first 30 minutes, measured on btrfs. AZD writes every 120 s instead of every 60 s by default (since internal version 0.1.0, before the first public release); in the home network this saves about a third of the database write load, the table above was still measured with 60 s. After a hard crash up to 2 minutes of data are missing; the display stays current because queries write the buffer first. Higher values (up to 300 s) reduce the write load further. It rises with a growing file and at the size limit (in fast-forward at the load target at the limit a good twice as much per measurement as in the first hours).
- Home Assistant stalls briefly when Python's garbage collection runs; with AZD this happens more often. At the load target the delays stayed below 50 ms (extrapolated to a Pi 4 up to about 0.4 s), well below that up to 500 devices.
- The retention limits the size of the file (at most 1 GB), hardly the write volume per hour. On an SD card with large networks better use an SSD; for the load target a Raspberry Pi 4 with an SD card is not recommended.

## What AZD checks in Home Assistant

- **Zigbee2MQTT add-on:** If Home Assistant runs with Supervisor, AZD recognises an installed Zigbee2MQTT add-on and reports the capability "management available". The detection is repeated every five minutes. The add-on is only controlled for the energy scan and only after it has been selected under **Radio analysis → Set up**. Without Supervisor or without the add-on the capability is "not supported"; everything else keeps running.
- **Collector data:** If no new data arrives on `<base_topic>/bridge/azd/events` for 15 minutes, after setup or later in operation, the notice "No collector data" appears under **Settings → Repairs**. It disappears as soon as data arrives.
- **History database cannot be used** (locked, folder not writable): repairs notice "History database cannot be used" with path and reason. The integration keeps running with live data; until the restart the history is only kept in memory. The notice disappears at the next start at which the file is usable again.
- **History database from a newer version:** a notice of its own; the file stays unchanged, AZD keeps running without stored history. Remedy: update the integration again or restore a backup from this version.
- **Damaged history database:** It is set aside as `azd.db.corrupt-<time>` (never deleted) and replaced with an empty one. The notice names the file name and stays until it is ignored.

## Setting up the energy scan

The energy scan needs an explicitly chosen management interface; without it, it is "not available" and everything else keeps running. Without Supervisor (Home Assistant Container or Core, Zigbee2MQTT in Docker or on another machine) there is no method; the energy scan is then "not supported".

1. **Zigbee Diagnostics → Radio analysis → Set up** (administrators only).
2. **Method:** "Home Assistant Supervisor (add-on)". The method only appears with Supervisor (Home Assistant OS or Supervised).
3. **Zigbee2MQTT add-on:** choose from the list (AZD offers the installed add-ons whose name or ID contains Zigbee2MQTT). With several instances, the matching add-on per instance.
4. **Address of the coordinator** (optional): leave empty if Zigbee2MQTT uses a network coordinator (`tcp://…` in `serial.port`); AZD then reads it from `bridge/info`. With a USB coordinator AZD must be able to open the device itself; in Home Assistant OS this usually does not work because the stick is assigned to the add-on ([HW] check pending).
5. Save. The button **Start energy scan** becomes active as soon as Zigbee2MQTT reports a Z-Stack coordinator.

Procedure and safety: Before stopping, AZD records the state of the add-on in `/config/azd/azd-energy-scan.json`. If Home Assistant or the entry is restarted during the scan, AZD starts the add-on again at the next start (if it was stopped before, it stays stopped). If Zigbee2MQTT does not come back, the radio analysis shows a notice with the manual steps (start the add-on under **Settings → Add-ons**). At most 50 measurements are kept (adjustable); named ones are never removed automatically. There is no HA action and no schedule that starts a scan.

## Lovelace card "Zigbee network map"

AZD ships a dashboard card; no resource needs to be added. As long as at least one AZD entry is loaded, Home Assistant loads the module `/azd_frontend/azd-card.js` automatically; with the last entry it disappears again. In the dashboard editor the card appears under **Add card** as "AZD Netzwerkkarte / network map" (reload the page once after the integration has loaded for the first time).

```yaml
type: custom:azd-network-map-card
instance_id: 0b6f…   # optional, otherwise the first instance
neighbors: 3          # optional, 1–20 or all
height: 420           # optional, 200–1200 px
title: Zigbee network # optional
```

The card shows the last stored topology, never triggers a scan and is readable for all users. Changes (new scan, diagnosis profiles) appear without reloading; a tapped device links into the AZD map and to the HA device page.

## Entities, actions and notifications

Other systems reach the same values via the WebSocket API ([API.md](API.md)). All values are diagnostic values, never sensor readings of the devices.

**Network-wide entities** per entry, on the service device "AZD <name>":

| Entity | Default | Value | Period |
|---|---|---|---|
| Network state | on | `ok`, `watch`, `warning`, `critical`: worst category of the last rating, `critical` with an open infrastructure problem | rating period of the diagnosis (default 24 h) |
| Coordinator reachable (binary sensor) | on | on: coordinator passes frames on; off: hangs although reachable; unknown: Zigbee2MQTT offline, data collection disturbed or no frame yet | current |
| Conspicuous devices | on | number of devices in "warning" or "critical" | like network state |
| Response time (median) | on | `response_time.p50` in ms | 1 h |
| Unanswered requests | on | `unanswered_requests.share` in % (not packet loss) | 1 h |
| Retries per request | off | `retries.rate`, Z-Stack only | 1 h |
| Bottleneck routers | off | number of routers on which more devices depend than the bottleneck limit | 1 h |
| Devices (`sensor.azd_devices_total`) | on | number of all known devices, without the coordinator; the number per state as attribute | current |
| Devices online, offline, with unknown status, missing, excluded (`sensor.azd_devices_online`, `_offline`, `_unknown`, `_missing`, `_excluded`) | on | number of devices in this state, see below; attribute `devices` with `name`, `ieee` and `since` | current |
| Network problem (`binary_sensor.azd_network_problem`) | on | on: a problem of the whole network is open, such as Zigbee2MQTT or ZHA offline, coordinator not responding or many devices offline at once. A single device does not count. Attribute `causes` | current |
| Communication failure (`binary_sensor.azd_communication_failure`) | on | on: nothing gets through at all: Zigbee2MQTT or ZHA offline, coordinator not responding, or all mains powered devices offline (at least 3). Attribute `causes` | current |

**Availability of the devices:** every known device is in exactly one state.

| State | Meaning |
|---|---|
| Online, offline | as Zigbee2MQTT or ZHA reports it. Their timeouts decide; AZD sends no queries for this |
| Unknown | nothing is reported (for example because availability is switched off in Zigbee2MQTT). Also for one minute after a restart if a device was not offline before, and for one minute after a device disappeared; the entities follow at the next reading, at most 5 minutes later |
| Missing | AZD knew the device, but Zigbee2MQTT or ZHA no longer lists it, for example after a lost database. Devices you remove there while AZD is running do not count; with a removal while AZD is stopped it cannot tell the difference |
| Excluded | in the diagnosis profile of the device "Use the Zigbee2MQTT availability" is off or "Regularly cut from power" is on (as in the profile "Light behind a wall switch"), or the device is disabled in Zigbee2MQTT |

A missing device stays listed until it is back or you confirm it with the action `azd.confirm_missing`. With ZHA, missing devices are only found with the extended diagnosis. If Zigbee2MQTT, ZHA or the connection to them fails, the six device sensors are `unavailable` and no device is called offline because of it. AZD updates these entities within seconds when a device goes offline or comes back. The entity IDs are the same in every language; those of a second network get the suffix `_2`. The recorder does not store the device lists, only the numbers.

**Why this selection:** The active entities answer the questions an automation reacts to (network disturbed? coordinator gone? which devices are offline or missing? network slow or unreliable?). "Retries" only exists with Z-Stack and is more of a detail figure; "Bottleneck routers" needs the routing analysis on every update. Both can be enabled in the entity list.

**Device entities:** Under **Configure → Entities** choose at most 20 devices. Each gets AZD category (`ok`, `watch`, `warning`, `critical`, `insufficient`), AZD response time (median, 1 h) and AZD unanswered requests (1 h), routers additionally "AZD dependent devices" (router usage, 1 h). The entities are attached to the device Zigbee2MQTT created in Home Assistant (category "Diagnostic"), otherwise to a device of their own under the service device. Such an own device takes over a rename in Zigbee2MQTT; if Zigbee2MQTT later creates the device in Home Assistant, the entities move there without reloading and the own device is dropped. Devices not chosen get no entity, not even a disabled one, so that large networks do not fill the entity table. Deselecting removes the entities of the device and any own AZD device; the core is not reloaded for this. An own device of a device that is no longer chosen can also be deleted in the device view.

**Missing values** are `unknown` (for the device sensors without Zigbee2MQTT or ZHA `unavailable`), never 0. Every entity names as attributes `period`, `provenance`, `observed_at`, `period_start`, `period_end` and, without a value, `data_state` and `reason` (e.g. "too few values (3 of 5)"). The values are read again every 5 minutes and shortly after every diagnosis rating; disabled entities cost no computing time. After the start, network state and coordinator are there immediately; values from the history (such as response time) show `unknown` with the reason "storage is not ready yet" until the AZD database is open, and follow right after. Unique IDs consist of instance ID and IEEE address: renaming and address changes do not change them, two instances with the same device names get separate entities.

**Actions** (for automations and scripts, response data via `response_variable`):

| Action | Impact | Permission | Fields | Response |
|---|---|---|---|---|
| `azd.test_device` | active (sends queries) | administrator or automation | `device_id` (Zigbee2MQTT device) or `ieee`; `config_entry_id` only needed with several instances; `wait` (default on), `timeout` (5–900 s, default 120) | `started`, `reason`, `retry_at`, `task_id`, `task` (with `wait` the finished task including `result`, see [active tests in API.md](API.md#active-tests); after `timeout` has passed, the intermediate state with `wait_timed_out`). A sleeping battery device is asked as soon as it reports; that often takes longer than `timeout` |
| `azd.test_network` | active | administrator or automation | `config_entry_id`, `wait`, `timeout` | as above |
| `azd.evaluate` | none | every logged-in user | `config_entry_id`; optional `device_id` or `ieee`, `period` (`1h`, `24h`, `7d`, `14d`) | `network_state`, `counts`, `incidents`, `devices` (without a device: all in `critical`, `warning`, `watch`, at most 100), period |
| `azd.export` | none | administrator or automation | `config_entry_id`, `period` (default 24 h) | `path` of the file under `/config/azd/exports/` (pseudonymised export as `.json.gz`), `size`, `sha256` |
| `azd.confirm_missing` | none | administrator or automation | `config_entry_id`; optional `ieee` (otherwise all missing devices) | `devices`: the devices AZD no longer expects |

An automation without a triggering user counts as authorised, because an administrator created it. If a user without administrator rights starts a script with a test or export, Home Assistant refuses. If, however, they trigger an automation manually (for example "Run" or `automation.trigger`), it runs without a triggering user and thus also with a test or export; this matches the admin actions of Home Assistant. Anyone who does not want this gives users without administrator rights no access to such automations. `azd.export` creates a new file on every call and deletes no old ones; with regular exports remove old files yourself (they also end up in backups). Energy scan and restarting Zigbee2MQTT are not available as actions because they interrupt Zigbee2MQTT. Example:

```yaml
triggers:
  - trigger: time
    at: "03:00:00"
actions:
  - action: azd.test_network
    data:
      config_entry_id: 0123456789abcdef   # AZD entry
      timeout: 600
    response_variable: test
  - if: "{{ (test.task.result.failed | default(0)) > 0 }}"   # no result (wait_timed_out) means no false alarm
    then:
      - action: notify.mobile_app_phone
        data:
          message: "Router test: {{ test.task.result.failed }} routers without answer"
```

**Events and notifications:**

- Every diagnosis event appears on the event bus as `azd_event` (fields as in the [event history](API.md#registered-commands), plus `config_entry_id` and `instance_name`), unfiltered.
- Important events are also in the HA logbook under "AZD <instance>", in the language of Home Assistant: infrastructure problem, mass outage, communication interrupted, Zigbee2MQTT restarted, stabilised, data gap, collector restarted, coordinator restart, recording stopped, transport error, planned interruption, data collection disturbed and recovery action. Frequent events of single devices (rating, test, capability) are only in the AZD event history.
- Notifications combine events: events with the same correlation (one incident) result in one message, others are collected per type in the **summary window** (default 60 s). Per event type at most one message comes per **quiet time** (default 15 min); whatever falls into the quiet time is collected and delivered afterwards in one message, even if it is several separate incidents. Within an incident already reported, repetitions of a reported type and the end of the problem do not count again; a new problem in the same incident (for example the coordinator hangs during a host disturbance) results in a follow-up message. The quiet time also applies across a restart of Home Assistant or a reload of the entry (stored in `.storage/azd.notifications`). At most 200 groups wait at the same time; whatever is waiting expires when the entry is unloaded or reloaded (entry in the log). Every message appears as `azd_notification` (`type`, `severity`, `count`, `devices`, `device_names`, `summaries`, `event_ids`, `first_at`, `last_at`) and, if switched on, as a notification in Home Assistant (one per instance and type, a newer one replaces the older). Its text is in the language of Home Assistant (German or English); `summaries` in the event stay English.
- **Configure → Notifications:** on/off, notification in Home Assistant on/off, event types, minimum category (`info`, `warning`, `critical`; default `warning`), quiet time (0–1440 min), summary window (0–3600 s). Only network problems are on by default: rating changed, mass outage, infrastructure problem, communication interrupted, coordinator restarted, coordinator connection, stack status, test failed, pairing failed. Quiet times apply until Home Assistant restarts.
- **Repairs:** As long as an infrastructure problem is open (coordinator hangs, mass outage, connection to the coordinator disturbed, Zigbee2MQTT offline), a notice is shown under **Settings → Repairs**; it disappears by itself when the problem ends.

## Permissions

- Reading WebSocket commands may be run by all logged-in users.
- Changing commands may only be run by administrators. Home Assistant checks this on the server side. This also applies to "Read from device", log level and restart of Zigbee2MQTT and to the energy scan and its setup.
- Actions: `azd.evaluate` may be used by every logged-in user; tests and export only by administrators and automations without a triggering user (see above).

## Diagnostics

**Settings → Devices & services → Advanced Zigbee Diagnostics → ⋮ → Download diagnostics** provides version, instance configuration, connection and data collection status, the capabilities and the state of the history database (path under `/config`, size, entries, errors). Passwords and other secrets are redacted.

## Removal

Delete the entry under **Devices & services**. The data under `/config/azd/` as well as `.storage/azd.settings` and `.storage/azd.notifications` is always kept (see [What AZD stores where](#what-azd-stores-where)).

- **Deleting the data as well:** After removing the **last** entry, the notice "Advanced Zigbee Diagnostics data left after removal" appears under **Settings → Repairs** with folder, size and file list. It offers **Keep the data** or **Delete the data…**; deleting needs a second step that shows size and content once more. The default is keeping: anyone who ignores the notice or restarts Home Assistant first (the notice does not survive a restart) keeps everything. If AZD is set up again afterwards with the same base topic, the instance carries on with the kept data (AZD remembers the base topic of every removed instance in `.storage/azd.instances_left`; deleting all data removes this note as well).
- **What is deleted:** only files AZD creates itself, according to a fixed list of names: `azd.db` with `-wal`/`-shm`, set-aside `azd.db.corrupt-…`, the `azd-*.json` of AZD including `.tmp`/`.broken`, in `exports/` the files `azd-export-<random>.json.gz`, plus `.storage/azd.settings` and `.storage/azd.notifications` (via the storage interface of Home Assistant). Other files stay, as does their folder; `exports/` and `azd/` only disappear if they are empty afterwards. Symbolic links are not followed; if `azd/` itself is a link, AZD deletes nothing.
- **When nothing is deleted:** while a backup is running (notice "A backup is running", try again later) and as soon as an AZD entry exists again. Before deleting, AZD writes the buffer and closes the history database; meanwhile no instance can start. If a file cannot be deleted, AZD still tries the others, removes the settings and names the remaining files.
- **Removing a single instance** (others stay): quiet times of the notifications and results of the background checks of this instance go immediately. Its history in the database and its entries in the `azd-*.json` (routing history, network map, diagnosis rating, firmware state, ZeroStack wish, task journal, energy scans, recording) stay; reloading an entry keeps them as well. If the instance has left data behind, the notice "Data of the removed Zigbee2MQTT instance … left" appears under **Settings → Repairs** with name, ID and extent (devices, events, about this many measurements, entries in the state files). It offers **Keep the data** (default) or **Delete the data of this instance…** with a confirmation step. Only the rows of this instance in `azd.db` (in one transaction) and its entries in the `azd-*.json` are deleted; no files are deleted, other instances stay unchanged. An open energy scan intervention stays so that AZD can start Zigbee2MQTT again if the instance comes back. Nothing is deleted during a backup or as soon as an entry with the same instance ID is set up again; the notice then disappears. The notice is not persistent: after every restart of Home Assistant AZD offers the data of every removed instance without an entry again (then with the instance ID instead of the name); "Keep the data" is remembered: after that the notice does not come back, not even after a restart or an update. Adding an instance with the same base topic again carries on under its old instance ID with the kept data; a later removal asks anew. If the database is not yet open at removal, the notice only appears after the next restart; removal never waits for it. The space of the deleted rows is freed gradually (see [History database](#history-database)). If an entry is reconfigured to a different base topic (a different network), routing history, network map and firmware state of this instance start anew.

Then choose **⋮ → Uninstall** on the page of AZD in the Marketplace or delete the folder `config/custom_components/azd/` and restart Home Assistant. Anyone who only wants to get rid of the data after a restart deletes the files named above by hand while Home Assistant is stopped.
