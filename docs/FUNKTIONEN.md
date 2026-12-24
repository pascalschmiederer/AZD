# AZD features

**English** | [Deutsch](FUNKTIONEN.de.md)

**What:** Description of all features of Advanced Zigbee Diagnostics (AZD) from the user's point of view, organised by the pages of the interface.
**Why:** The README stays short; anyone who wants to know what AZD does in detail and where to find it reads on here. Installation and setup: [INSTALLATION_HA.md](INSTALLATION_HA.md) (German).

## Principles

- **Causes, not a flood of warnings:** AZD aims to detect real network problems reliably and narrow down their cause, not to produce as many warnings as possible.
- **Missing values stay missing:** Without data AZD shows "no data" with a reason, never 0 or "healthy". Facts and assumptions are marked separately.
- **Diagnostic data only:** AZD stores no sensor readings and no device settings.
- **Sending only on click:** In normal operation AZD sends nothing to Zigbee2MQTT or the devices. Anything that uses the radio or interrupts Zigbee2MQTT is started by an administrator only; consequential actions ask first in a dedicated dialog. AZD shows a change only once Zigbee2MQTT has confirmed it.
- **What Zigbee2MQTT already does stays there:** Renaming, removing, reconfiguring, re-interviewing, changing bindings, reporting and groups, pairing devices, control, sensor values, device settings and firmware updates are done in the Zigbee2MQTT interface. AZD only displays bindings, reporting and groups.
- **Permissions:** All logged-in Home Assistant users see the interface. Changes, tests, queries of devices, export and the Zigbee2MQTT log are for administrators only; the server refuses such commands for everyone else.

## Layout of the interface

In Home Assistant AZD appears as the sidebar entry **Zigbee Diagnostics** (`/azd`), one panel for all Zigbee2MQTT instances. The navigation:

| Page | Content |
|---|---|
| Overview | State of the network at a glance |
| Devices | Device list, groups, bindings, device page |
| Diagnosis | Overall verdict and devices by rating; stops "Devices", "Relays/routers" and "Coordinator to HA" |
| Routers | Direct entry to the stop "Relays/routers" |
| Network map | Coordinator, routers and end devices with their links |
| Radio analysis | Energy scan and channel recommendation |
| Tests | Active tests of devices and routers |
| Tasks | Running, waiting and finished tasks |
| Events | Event history |
| Z2M log | Zigbee2MQTT log (administrators only) |
| Settings | Instances, storage, export and recording, system, diagnosis profiles, Zigbee2MQTT, collector, about |

**On phones** (up to 870 px wide) the navigation is a bar at the bottom: Overview, Devices, Diagnosis, Map and **More**. "More" opens the other pages from the bottom; Esc, the back gesture or a tap beside it close it. Header: Home Assistant menu, title, period as a select ("24 h ▾") and refresh; below it the instance, if there are several.

**Period:** Overview, diagnosis and device page show their values for 1 h, 24 h, 7 days or 14 days. The period is chosen in the header and applies to all three pages; the browser remembers it.

## Overview

- **Status band** with facts: "Critical" and "Worth a look" lead straight to the filtered device list of the diagnosis. If the collector is missing, a notice links to **Settings → Collector**.
- **Key metric cards:** response time (median and p95), unanswered requests, retries per request and "network stable since", next to the response time chart. Missing values are shown with a reason.
- **Infrastructure per instance:** state of MQTT, Zigbee2MQTT, data capture (collector) and database.
- **Further cards** once there is data for them: "Active routers" and "Radio channels" (after the first energy scan).

The overview triggers nothing.

## Devices

- **Device list** with search, filters (availability, type, Home Assistant area, diagnosis) and sorting, by diagnosis by default. "Signal (LQI)" and "Last seen" are optional columns, hidden by default; the browser remembers the choice. Further tabs: groups and bindings.
- **Device page**, with availability, type, power source and "battery low" in the header:
  - Tab **Diagnosis:** verdict, key metrics (including availability), response time chart and the section **Route** (see [Routing](#routing)).
  - Tab **Management:** "Ask the device" (asks the device only on click; battery devices at their next wake-up) and "Start test" (the test that fits the device), plus bindings, reporting, inventory fields with their origin including the installed firmware version, addresses and groups, all for display only.
- "Show on map" opens the network map with this device.

## Diagnosis

The diagnosis engine in the core rates every device as **Critical**, **Warning**, **Worth a look**, **Fine** or **Too little data**, each with reasons including the measured value, the limit and the period. The interface rates nothing itself.

- **Stop "Devices":** overall verdict for the chosen period, below it the devices by rating: those needing action on top, inconspicuous devices collapsed; the search finds them too. A click opens the diagnosis of the device as a side panel, on mobile as a bottom sheet, with verdict and cause in one sentence. A filtered list stays filtered behind it, also via a direct link.
- **Route searches** are taken out of the response time. After a restart a settling time applies. From `bridge/health` and `bridge/event` AZD only reads rejoins, address changes, silent routers and failed pairings.
- **Background rating** every 5 minutes. A change of level is reported as an event only after two equal evaluations; "stable since" follows from that.

### Diagnosis profiles

Under **Settings → Diagnosis profiles** (only administrators can change them):

- edit global values, values per instance and diagnosis profiles;
- create, assign and delete own profiles; standard and fallback profiles are assigned automatically from inventory traits;
- set the profile, own limits and excluded warnings per device;
- apply suggestions from the device's own history.

An empty field shows which value it inherits from where (default → global → instance → profile → device). Settings of the former project can be taken over: [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.md) (German).

### Routing

- **Stop "Relays/routers"** (own navigation entry "Routers"): per router the devices that send through it, with share, dependency, bottleneck and critical dependency. The reference is the set of devices with path data. Routers without observed traffic are listed separately and never as "does not route". An end device with only one parent is a hint, not a finding.
- **Section "Route" on the device page:** the whole route device → parent → relay → coordinator with source, age and reliability per segment. Without a route record unknown hops are shown instead of invented relays; a parent that is only estimated appears as "suspected". Below: the history of relay chains as a timeline, the last hop at the coordinator per minute, tiles for chains, changes, hops and longest phase, and the latest changes. With frequent changes the view switches to 2 h and says why.

### Coordinator to HA

AZD detects when a problem is not caused by single devices but by the coordinator (hangs although connected), by many devices failing at once, by the host or the integration, or by its own data capture (broker disconnected, no collector data, Zigbee2MQTT offline). Then it creates a single event with a time range, the affected devices are "not sufficiently ratable" instead of "failing" during that time, and after 15 quiet minutes "stabilised" follows.

The stop **"Coordinator to HA"** shows:

- the path radio → coordinator → Zigbee2MQTT → MQTT → AZD → Home Assistant with typical and worst duration per segment (measured, estimated or not measured);
- network-wide hints and open infrastructure problems;
- channel, PAN ID, coordinator type, firmware and operating mode, never the network key;
- for administrators only: the state of Zigbee2MQTT (`bridge/health`), "Check now" (does Zigbee2MQTT answer?) and the check for routers missing from the coordinator's table (about 45 s, uses the radio, asks first);
- the card **"Coordinator board"** with diagnostic entities of the board from Home Assistant (connection mode, uptime, firmware, firmware update; the board temperature only when explicitly selected). Every assignment can be changed; switches are never offered. The board device is chosen under **Configure** of the integration entry ([INSTALLATION_HA.md](INSTALLATION_HA.md#einrichtung)).

## Network map

- Coordinator, routers and end devices with links from neighbour tables, observed paths and former routes; legend, search, filters (hide devices together with their links; the search only highlights) and the path of a selected device to the coordinator; a selected device leads to its diagnosis, its device page and "Open in Home Assistant".
- The map is a moving force model: links pull like springs, end devices gather around their router. After the first opening it settles briefly and keeps this resting layout; while dragging, the neighbours swing along, and the dropped node stays pinned. On touch screens: a tap selects, one finger pans, two fingers zoom; a second finger during a drag puts the node back in its place. With reduced motion (system setting) the resting layout appears without animation. The core stores the layout per instance.
- Opening never sends anything. **"Refresh"** (administrators only, at most every 10 minutes) asks the routers one after another as a task; until the collector has its own query channel, via the network map of Zigbee2MQTT.
- For dashboards there is the Lovelace card `custom:azd-network-map-card`, without a manually added resource ([INSTALLATION_HA.md](INSTALLATION_HA.md#lovelace-karte-zigbee-netzwerkkarte)).

## Radio analysis (energy scan)

After a one-time setup of a management interface (Zigbee2MQTT add-on via the Home Assistant Supervisor, [setup](INSTALLATION_HA.md#energy-scan-einrichten)) AZD measures the use of channels 11–26 on Z-Stack coordinators, on click and after confirmation. For this it stops Zigbee2MQTT briefly (about 30 s) and always starts it again afterwards, even after a crash of AZD; the interruption counts as planned. The page shows the operating channel, the position of the Wi-Fi channels, stored scans with comparison and, only after several scans at different times of day, a channel recommendation. AZD never changes the channel.

## Tests

- The page **"Tests"** asks a mains-powered device, all routers or selected routers several times, on click. It shows how long a query has been waiting and, per query, the response time or error code (e.g. `NWK_NO_ROUTE (0xcd)` with an explanation and "probably offline"), median, slowest and the rating according to the device's profile.
- **Battery devices** get a wake-up test: it waits for the wake-up without using the radio and then asks at once, with a queue and cancel.
- In addition: an **end-to-end test** via the router closest to the coordinator, **"Query routing tables"** on demand, **error codes per device** for the last 7 days and **background checks** of single routers at long intervals (off by default, never during other tasks).
- Queries use `<device>/get` of Zigbee2MQTT; the pure radio time is only available with the collector.
- **Devices without a readable value** (e.g. plain repeaters) get a basic read instead: the same small read of `genBasic`/`zclVersion` that Zigbee2MQTT uses to check availability. Zigbee2MQTT sends no answer message for it, so AZD takes the answer time from the collector. Without the collector these devices can't be tested; the page says so.

## Tasks

Reads, tests, map scans and energy scans run as background tasks and keep running when the page is closed.

- Tab **"Running and waiting":** progress, reason for waiting and cancel. Per instance at most one radio-intensive task uses the radio; others wait in a queue.
- Tab **"History":** finished tasks with result and time shares (waiting, radio, Zigbee2MQTT), optionally also network maps created in the Zigbee2MQTT interface.
- After a restart of AZD, interrupted tasks are marked as cancelled; nothing restarts by itself.

## Events

The event history can be filtered by period, kind, instance and device. Related events of one disturbance are grouped; "observed" and "suspected" are marked separately.

## Z2M log

For administrators only, because the log contains MQTT payloads: the last 1,000 lines of the Zigbee2MQTT log per instance, kept in memory only. Minimum level and text filter only affect the display; scrolling up pauses following, "Jump to latest" resumes it.

## Settings

| Tab | Content |
|---|---|
| Instances | Set-up Zigbee2MQTT instances (added and changed under **Devices & services** in Home Assistant) |
| Storage | Retention and size limit of the history database |
| Export and recording | Pseudonymised diagnostic export and full recording (see [Data and export](#data-and-export)) |
| System | Self-diagnosis per instance and of AZD (connections, interfaces, messages per minute, gaps, errors, warnings such as another copy of the collector under a different name), storage medium with write volume and, on an SD card, a hint on retention, thresholds of the infrastructure rules, ZeroStack telemetry |
| Diagnosis profiles | see [Diagnosis profiles](#diagnosis-profiles) |
| Zigbee2MQTT | Log level and restart of Zigbee2MQTT (administrators only, asks first) |
| Collector | Install, update and remove the collector (see [Collector](#collector)) |
| About | All versions that can be determined (AZD, Home Assistant, Python, SQLite, Zigbee2MQTT, zigbee-herdsman, coordinator, collector) and the capabilities per instance |

### ZeroStack telemetry

With a Z-Stack coordinator, **"Check for ZeroStack"** under Settings → System checks on click whether the firmware supports ZeroStack (a single `SYS_PING` as at the start of Zigbee2MQTT, no radio traffic). Only then does the switch **"Telemetry"** appear, off by default. When switched on, the coordinator reports retries and signal at the first radio hop, its device table and discarded duplicates. The values appear with the source "Coordinator (ZeroStack)" in the device diagnosis, with the routers and under "Path to the coordinator". The choice is restored after a restart of Zigbee2MQTT; without a click AZD sends nothing new to the coordinator.

## Collector

The collector `azd_collector` is a small extension for Zigbee2MQTT. It reads along passively and provides what is only visible inside Zigbee2MQTT:

| Adapter | Data |
|---|---|
| Z-Stack | from the coordinator's data stream: radio times, last router, hops, send status |
| EmberZNet | from the EZSP callbacks of zigbee-herdsman: RSSI, send status, serial link errors |
| others | response times and LQI only |

Administrators install, update and remove it under **Settings → Collector** with a confirmation dialog (via the extension management of Zigbee2MQTT 2.x; AZD shows only what Zigbee2MQTT and the running collector have confirmed) or by hand: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md) (German). Without the collector most diagnostic data is missing.

## Home Assistant

- **Entities:** a few diagnostic entities per instance (network state, coordinator reachable, conspicuous devices, response time, unanswered requests; retries and bottleneck routers disabled), device entities only for up to 20 explicitly chosen devices.
- **Actions** for automations: `azd.test_device`, `azd.test_network`, `azd.evaluate` and `azd.export`.
- **Events:** every diagnostic event as `azd_event`; important events (disturbances, restarts, data gaps, planned interruptions) also in the logbook.
- **Notifications:** summarised with a cool-down per event type (kept across restarts) as `azd_notification` and as a Home Assistant notification; repair issues for open infrastructure problems.

Details: [INSTALLATION_HA.md](INSTALLATION_HA.md#entitäten-aktionen-und-benachrichtigungen) (German).

## Data and export

- **History database:** observations and events are kept in an own SQLite database (`/config/azd/azd.db`, independent of the recorder) with configurable retention and downsampling. Backup, update and rollback: [INSTALLATION_HA.md](INSTALLATION_HA.md#sichern-und-wiederherstellen) (German).
- **Pseudonymised diagnostic export** under **Settings → Export and recording** (administrators only): artificial IDs such as `R-003`, synthetic addresses, no names, areas, host names or credentials; selectable by devices, period and data kinds. Motion and presence devices as well as switching times of lights, plugs and switches are hidden by default. Before the download a preview shows the generated file. Pseudonymisation does not guarantee complete anonymity; review exports before passing them on. Format: [EXPORTFORMAT.md](EXPORTFORMAT.md) (German).
- **Full recording:** protects the raw data of a period from clean-up for up to 7 days; it keeps running on the server when the page is closed.
- **Replay:** exports and generated test data sets can be played back without a broker; a replay never sends, actions are locked there, and the infrastructure card shows “Replay, no MQTT” instead of an MQTT connection ([TESTDATENFORMAT.md](TESTDATENFORMAT.md), German).

## Resource usage

In a home network with about 90 devices AZD needs about 50 MiB of memory in Home Assistant and about 1–2 % of one core on a Raspberry Pi 4. The collector costs Zigbee2MQTT less than 0.1 % of one core. The main cost is the write load of the history database; for large networks an SSD is recommended instead of an SD card. Figures for larger networks: [INSTALLATION_HA.md](INSTALLATION_HA.md#ressourcenbedarf) (German).
