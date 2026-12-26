# Target architecture

**English** | [Deutsch](ARCHITEKTUR.de.md)

**Status:** for the version see [`VERSION`](../VERSION). **What:** Modules, dependency rules, data flow, delivery and load target of Advanced Zigbee Diagnostics. **Why:** One shared core, independent of Home Assistant and with clear boundaries, prevents duplicated logic and a new monolith.

References: [Data model](DATENMODELL.md), [API](API.md), [Collector contract](SAMMLER_VERTRAG.md).

## Overview

```mermaid
flowchart LR
    radio["Coordinator / Zigbee devices"] <--> z2m["Zigbee2MQTT"]
    z2m --- collector["azd_collector<br/>(Z2M extension, TypeScript)"]
    collector -- "Raw event batches<br/>&lt;base&gt;/bridge/azd/events" --> broker["MQTT broker"]
    z2m <-- "bridge/* (inventory, requests)" --> broker
    broker <--> transport["MQTT transport<br/>(HA MQTT)"]
    transport --> core["azd_core<br/>(Python, platform independent)"]
    core --> ha["HA adapter<br/>custom_components/azd"]
    ha --> fe["Shared frontend<br/>TypeScript/Lit"]
    replay["Replay file"] -. "replay/test only" .-> core
```

## Modules

Available = implemented in this version; otherwise target phase.

| Module | Location | Responsibility | Status |
| --- | --- | --- | --- |
| Data model | [`azd_core/model/`](../core/src/azd_core/model/) | Versioned internal model: identity, address timeline, observations, events, capabilities | available (v1) |
| Configuration | [`azd_core/config.py`](../core/src/azd_core/config.py) | Validated, versioned configuration model; secrets only in the backend | available (v1) |
| Ports | [`azd_core/ports.py`](../core/src/azd_core/ports.py) | Interfaces to time, configuration, storage, MQTT (with connection state), permissions, events, background tasks, and `Connector`, through which the runtime opens and checks connections and detects Z2M instances | available |
| Ingestion | [`azd_core/ingest/`](../core/src/azd_core/ingest/) | Check the collector contract, normalise raw events into the model, count data quality | available (v1) |
| API | [`azd_core/api.py`](../core/src/azd_core/api.py) | Runtime-independent commands, server-side permissions, error codes | available (v1) |
| Runtime | [`azd_core/runtime.py`](../core/src/azd_core/runtime.py) | Wiring, operating mode production/replay/test, status, commands | available |
| Shared building blocks | [`params.py`](../core/src/azd_core/params.py), [`statefile.py`](../core/src/azd_core/statefile.py), [`payload.py`](../core/src/azd_core/payload.py), [`setting_fields.py`](../core/src/azd_core/setting_fields.py) | Checking command parameters; JSON state files next to the database (written atomically, broken ones set aside as `.broken`); decoding MQTT payloads with a size limit; fields of the settings sections `engine` and `infrastructure` | available |
| Local adapters | [`azd_core/adapters/`](../core/src/azd_core/adapters/) | System time, event distribution, permissions, tasks, in-memory storage (tests, replay, command line), replay | available |
| Test helpers | [`tests/azd_testing/`](../tests/azd_testing/) | Manual clock, recording test transport, test connector, simulators for Zigbee2MQTT and Z-Stack, generated test datasets; outside the `azd_core` package | available |
| Persistence | [`azd_core/storage/`](../core/src/azd_core/storage/) | SQLite in its own thread: versioned schema with migrations, integrity check, batched writing, rollups (5 min, 1 h), retention, size limit, event and statistics queries ([details](DATENMODELL.md#persistent-storage-azd_corestorage)) | core and HA (`/config/azd/azd.db`, backup platform, repairs) available; load test see [Load target](#load-target) |
| Statistics | [`azd_core/metrics/`](../core/src/azd_core/metrics/) | Time windows, percentiles, reference quantities, minimum counts | time windows, choice of resolution and aggregates in [`storage/aggregate.py`](../core/src/azd_core/storage/aggregate.py); duration classes, percentiles, metric catalog and `stats/summary` in `metrics/` ([Metrics](DATENMODELL.md#metrics)); response time series for charts `stats/series` in `metrics/series.py` ([Response time series](DATENMODELL.md#response-time-series)); the storage builds the sums per time slice over all devices (SQLite in SQL, `max_slices`) |
| Diagnostic profiles | [`azd_core/profiles/`](../core/src/azd_core/profiles/) | Fields with origin, default and fallback profiles, assignment from inventory traits, inheritance, exclusions, suggestions; section `diagnostics` of the configuration | core and API available ([Diagnostic profiles](DATENMODELL.md#diagnostic-profiles)); editor: `frontend/src/views/profile-editor.ts` |
| Diagnosis engine | [`azd_core/diagnosis/`](../core/src/azd_core/diagnosis/) | Rating by effective profile: category, reasons with measured value, limit, period and fact/suspicion, transient/persistent, settling time, hysteresis, route discovery, pairing, network state from `bridge/health` | core and API available ([Diagnosis engine](DATENMODELL.md#diagnosis-engine)): pure rules in `rules.py`, data retrieval, background rating and event `rating_changed` in `engine.py`; ratings are not stored but computed per query from the metrics; view: `frontend/src/views/diagnosis.ts` (diagnosis page, device diagnosis, summary card) and `profile-editor.ts`, which only show what the core delivers; the overall verdict only summarises the counts of the core ("Action needed" with at least one critical device or a warning, otherwise "Worth a look" or "Fine", without a rating "No values yet") |
| Routing | [`azd_core/routing/`](../core/src/azd_core/routing/) | Hops, last hop, router usage, dependencies, bottlenecks, path and parent per device with source precedence (`precedence.py`), route history, response time by way back (`performance.py`); last known route and parent history in `azd-routing.json` next to the database ([Routing analysis](DATENMODELL.md#routing-analysis)) | core, API (`routing/routers`, `routing/device`, `routing/performance`) and view available; child entries and link LQI from the neighbour tables of the network map |
| Network map | [`azd_core/networkmap/`](../core/src/azd_core/networkmap/) | Table normalisation with audit (`tables.py`), deterministic layout (`layout.py`), building the map from tables, routing paths and history (`view.py`), streamed scan against the port `TableChannel` (`scan.py`), table requests over the request channel of the collector (`collector.py`), service with commands, task `network_map` and storage `azd-networkmap.json` (`service.py`); fallback via `bridge/request/networkmap` ([Network map](DATENMODELL.md#network-map), [API](API.md#network-map)) | available; view `frontend/src/views/network-map.ts` with `components/map-canvas.ts` (SVG, zoom, pan, pinch, drag) and `views/map-model.ts` (pure display rules); Lovelace card `frontend/src/entry-card.ts` → `custom_components/azd/frontend/azd-card.js` (HA only) |
| Operations | [`azd_core/operations/`](../core/src/azd_core/operations/) | Tasks with state, progress, time shares and result; radio coordination per instance (one radio-intensive task at a time, queue by priority); journal `azd-operations.json` next to the database; after a restart open tasks are marked as aborted, nothing starts by itself; history with observed network maps of the Z2M frontend ([API](API.md#tasks-and-history)) | basic framework available (task types "Read from device", energy scan, network map scan `network_map`, active tests) |
| Active tests | [`azd_core/active_tests/`](../core/src/azd_core/active_tests/) | Device, router, wake-up and end-to-end tests as tasks via the radio coordinator; device test, router test and background check query over the request channel of the collector (`bridge/azd/request` → `bridge/azd/response`, capability `read_requests`): one request ID per query, the collector reads `genBasic`/`zclVersion` and answers with the same ID, nothing else counts (`probe.py`). Fallback without this channel (query type in the result, `fallback: true`) as well as wake-up and end-to-end test: query via Z2M `<name>/get` with a readable value: answer = next device message with the key, errors from `bridge/logging`, radio time from `ROUND_TRIP_TIME` of the collector; devices without a readable value via basic query `<name>/set` `{"read":{"cluster":"genBasic","attributes":["zclVersion"]}}` only with an active collector: answer = `request_done` of the collector for the device within the window, errors from `bridge/logging` or `request_done`; rating via `rate_test` of the diagnosis (`service.py`); background checks of single routers with background priority, off by default, results in `azd-background.json` (`background.py`) ([API](API.md#active-tests)) | available; view `frontend/src/views/tests.ts` (page "Tests", "Start test" in device management); limits of the fallback: MQTT cannot be separated from Zigbee2MQTT, an answer from the Z2M cache (`cache_state`) or a report of the device cannot be ruled out with certainty, no radio time without the collector; with the basic query every other request to the device that starts within the window (±2 s clock skew) counts too (e.g. the availability check of Z2M), and the answer only arrives with the next collector batch (timeout + 7 s) |
| Inventory | [`azd_core/inventory.py`](../core/src/azd_core/inventory.py) | Devices, groups, network data, availability and diagnostic fields of one instance with all queries, independent of the backend; filled through `set_*` methods, knows no message format. `Core.inventory()` returns it, `Core.bridge_mirror()` its Zigbee2MQTT form | present |
| Backend | [`azd_core/backend.py`](../core/src/azd_core/backend.py) | Source of an instance (`backend`, `zigbee2mqtt` or `zha`) and the list of features per backend; code asks for a feature, not for the name | present |
| ZHA | [`azd_core/zha/`](../core/src/azd_core/zha/), [`custom_components/azd/zha.py`](../custom_components/azd/zha.py) | The host adapter reads ZHA (basic level: registries of Home Assistant; extended diagnosis: objects of ZHA in memory) and hands plain data to the core as `ZhaSnapshot`; only this one module knows ZHA. The core turns them into inventory, observations, events and tables. Passive only; keys and backups are never read | present (experimental) |
| Bridge mirror | [`azd_core/bridge.py`](../core/src/azd_core/bridge.py) | Read-only mirror per instance of `bridge/info`, `devices`, `groups`, `state`, availability and diagnostic fields of the device states (allow list, limited, memory only); read commands and push events ([API](API.md#bridge-mirror-and-device-management-read-only)) | available (read-only); actions on Zigbee2MQTT (read from device, log level, restart) in `management.py`; Zigbee2MQTT itself offers write access to device management |
| Z2M log | [`azd_core/z2m_log.py`](../core/src/azd_core/z2m_log.py) | Log buffer per instance (memory only, `write` only, never pushed) ([API](API.md#z2m-log)); Zigbee2MQTT itself offers pairing | available |
| Infrastructure and self-diagnosis | [`azd_core/infrastructure/`](../core/src/azd_core/infrastructure/) | Rules for coordinator hangs, mass outage, host/transport, network-wide hints (pure functions in `rules.py`); `monitor.py` counts per minute in the ingest path, evaluates every 10 s (in replay at the pace of playback), tracks open problems with `correlation_id`, writes `data_gap` for MQTT disconnects, dropped messages and AZD downtime, and keeps signs of life and open problems in `azd-infrastructure.json`; `override.py` sets devices to "not enough data to rate" during a problem; `coordinator.py` reads `bridge/info` and `bridge/health` via an allow list (never the network key); `medium.py` detects the storage medium via `/sys`; `host_card.py` suggests entities of the coordinator board and normalises their values, which HA delivers via `custom_components/azd/coordinator_entities.py` (HA only) ([Infrastructure](DATENMODELL.md#infrastructure), [API](API.md#infrastructure-and-coordinator)) | available; view `frontend/src/views/coordinator.ts` (diagnostic stops "Coordinator to HA"), `system.ts` (Settings → System), `events.ts` (event history) |
| Coordinator adapters | [`azd_core/ingest/`](../core/src/azd_core/ingest/) (Z-Stack, EmberZNet in the collector), [`azd_core/zerostack/`](../core/src/azd_core/zerostack/) | Firmware-specific telemetry (ZeroStack, Z-Stack, others) | Z-Stack and Ember via the collector; ZeroStack telemetry opt-in via the collector channel `bridge/azd/config` |
| Energy scan and management | [`azd_core/energy_scan/`](../core/src/azd_core/energy_scan/), [`custom_components/azd/supervisor.py`](../custom_components/azd/supervisor.py) | Port `ServiceControl` (stop and start Zigbee2MQTT, state) with the HA Supervisor adapter (add-on); Z-Stack MT client (`znp.py`, TCP or serial, standard library only); scan as task `energy_scan` via the radio coordinator; journal and scans in `azd-energy-scan.json`; recovery after a crash; marker `bridge/azd/operation` against parallel installations; analysis (recommendation, comparison) in `analysis.py` ([API](API.md#energy-scan-and-channel-analysis)) | available; channel change postponed; further ways (systemd or similar) as needed |
| Export/replay | [`azd_core/export/`](../core/src/azd_core/export/), [`replay_runner.py`](../core/src/azd_core/replay_runner.py), [`replay_summary.py`](../core/src/azd_core/replay_summary.py), generator [`tests/azd_testing/datasets.py`](../tests/azd_testing/datasets.py) | Pseudonymised export with allow list ([format](EXPORTFORMAT.md)); test datasets, replay immediate/real time/factor/step by step with replay clock, comparable summary ([test data format](TESTDATENFORMAT.md)); `replay_runner.py` and `replay_summary.py` do not belong in the HA package | available |
| Values and notifications | [`azd_core/automation/`](../core/src/azd_core/automation/) | Entity values from existing read commands (`values.py`), filter, grouping and quiet time for notifications (`notifications.py`, `Notifier` without a timer of its own) | available (used by HA) |
| HA adapter | `custom_components/azd/` | Config flow, HA MQTT transport, WebSocket bridge, entities (`sensor.py`, `binary_sensor.py`), actions (`services.py`), event bus, notifications and repairs (`notifications.py`) | available |
| Frontend | `frontend/` | Views in TypeScript/Lit, HA built-in elements where available | available |
| Collector | `z2m_extension/` | Lean Z2M extension `azd_collector`: passively tap and batch raw events; on request of the core exactly one read `genBasic`/`zclVersion` per request ID (`src/reads.ts`, [request channel](SAMMLER_VERTRAG.md#request-channel)) ([behaviour](SAMMLER_VERTRAG.md#behaviour-of-the-collector-azd_collector), [installation](SAMMLER_INSTALLATION.md)) | available |

## Dependency rules

1. `azd_core` imports no platform library: neither `homeassistant` nor `aiohttp` nor `aiomqtt`. The test [`test_independence.py`](../tests/core/test_independence.py) enforces this. The core has no runtime dependencies besides the standard library.
2. Inside the core, dependencies only point inwards: `model` depends on nothing; `config`, `ports` and `ingest` use `model`; `storage` uses `model`, `config` and `ports` (never the other way round); `runtime` connects everything. Domain modules (statistics, diagnosis, routing) only work on the internal model, never on raw formats.
3. Adapters (HA, replay, test) implement ports and translate transports into `ApiRequest`/`ApiResponse`. They contain no diagnostic logic.
4. The frontend accesses API v1 through one uniform access layer; calculations stay in the core.
5. Firmware-specific code lives in coordinator adapters or in the collector and is reported through capabilities (`Capability`).

## Data flow

1. `azd_collector` observes frames received in Zigbee2MQTT, sent and answered requests, route records and coordinator telemetry. It batches them within limits and publishes a batch every few seconds, never as a retained message.
2. The MQTT transport of the instance delivers the batches to the core. In HA this is the existing HA MQTT connection.
3. The normaliser checks the contract and detects duplicates, gaps, retained messages and implausible times. It assigns network addresses to devices at the right point in time and creates observations and events with provenance and quality.
4. Storage and event forwarding take over the results. The SQLite storage buffers them and writes them in batches every minute in its own thread (earlier as soon as 5,000 observations are buffered, and always on shutdown); device identities including the address timeline are written along and loaded at startup. Statistics and diagnosis work exclusively on this.
5. The API provides queries, actions and events; the HA adapter translates them to the WebSocket API of HA.

The bridge mirror reads inventory and device states via a subscription `<base>/#` per instance: from `bridge/info`, `devices`, `groups`, `state`, `<device>/availability` and `<device>` it takes only fields from an allow list (for device messages only signal, battery and `last_seen`; the battery leaves the core only as the flag `battery_low`) and drops everything else immediately. It sends nothing. Only the actions on Zigbee2MQTT send requests to `bridge/request/*` ([API](API.md#actions-sent-to-zigbee2mqtt)).

The energy scan is the only way in which AZD stops Zigbee2MQTT itself: only after confirmation, only via the management interface set up per instance. Before stopping it writes journal and marker, then measures directly at the coordinator (Z2M does not hold the port during this time) and starts Zigbee2MQTT again afterwards in every case; an open intervention is completed at the next start of AZD. The interruption appears as `planned_interruption`; the restart of Zigbee2MQTT triggers the settling time in the diagnosis.

The diagnosis engine reads the metrics from the storage (like `stats/summary`), plus availability and role from the bridge mirror, past outages from `outages.py`, the last sign of life per device from the ingest path, and network state, pairings and restarts from `bridge/health`, `bridge/event` and `bridge/state` (memory only). Live, a background task checks every 30 s whether a rating is due (default every 5 min); in replay the ingest path calls it on the replay clock. Level changes after the hysteresis go as `rating_changed` into the event store and via `diagnostic_event` to the interface, followed by `diagnosis_updated`. The hysteresis state (reported and pending level per device) is kept in `azd-diagnosis.json` next to the database, written at the earliest 15 min after a change and on shutdown ([Diagnosis engine](DATENMODELL.md#duration-hysteresis-settling-time)).

In the ingest path the infrastructure monitor receives every message with its processing time, counts frames, sends, failures and Z-Stack rejections per minute and collects the times of the path segments; from the bridge mirror it reads `bridge/state`, availability changes, `bridge/info` and `bridge/health`, from the transport the connection and dropped messages. A background task evaluates every 10 s; before every rating of the diagnosis engine the open problems apply to the affected devices, and their hysteresis rests. AZD sends nothing in the process; only `bridge/health_check` and `coordinator/check` query Zigbee2MQTT on request.

In the ingest path, after the diagnosis, the routing analysis receives the observations of every batch (`route_record`, `join_parent`, `last_hop`, `hop_count`) and keeps from them per device the last known route, join, last hop, parent history and route changes; saved on shutdown and, after a route or parent change, at most once per minute, otherwise at most every 15 min, without `fsync` ([DATENMODELL.md](DATENMODELL.md#last-known-route-azd-routingjson)). It computes router usage, hops and history per query from the metrics and raw values of the storage. The diagnosis engine asks it for route changes per sliding hour, flapping, last hops and hop basis and also rates the relays of a device (`slow_route`, `behind_weak_relay`), even when only this device is queried.

## Frontend

`frontend/` contains a Lit application in TypeScript for the HA panel and the Lovelace card. A platform layer (`src/platform/`) encapsulates access to HA: connection, language, permissions and theme come from the `hass` object; the views themselves do not touch HA objects and so also run in the browser test harness with a mocked `hass`. The client offers `call` and `subscribe` on API v1; per page there is exactly one event subscription, no matter how many views listen.

- **Data:** A store holds status, instances and storage settings, each as its own source with error and loading state. Further read commands (`device/list`, `device/get`, `group/list`, `event/list` …) are fetched by `Store.query(command, parameters)` as a shared source with a limited cache; views subscribe and unsubscribe through it. Push events (`bridge_changed`, `device_changed`, `diagnostic_event`, `energy_scan_changed`) reload affected sources in a bundle (500 ms) or change a list entry directly. Simultaneous fetches are merged; if a push event arrives while a fetch of the same source is in flight, exactly one more fetch follows, because the answer of the running one may show the state before the change (otherwise, for example, a map scan that finished long ago would stay "running"). As a fallback for a lost event, the map reloads during a scan after 10 seconds without an answer, and the task list is reloaded together with the status every 15 seconds while tasks are running. The store keeps the last fresh state, within limits, in `localStorage` and shows it as "outdated" after a restart or a lost connection. While the page is visible the status is queried again every 15 seconds and after events.
- **Rendering:** In HA, existing HA elements (`ha-card`, `ha-svg-icon`) are used as soon as they are registered; otherwise lean components of our own draw with the same HA CSS variables. Errors of one component stay confined to it.
- **Views:** Overview, devices (tabs list, groups, bindings), device detail (tabs "Diagnosis" `/devices/<instance>/<ieee>` and "Management" `/devices/<instance>/<ieee>/manage`), performance (`/performance`: response time by way back, hops and route changes, its own period), radio analysis (`/radio`: energy scan, channel occupancy as its own SVG component `energy-chart.ts` (16 fixed bars with value labels, a frame for the operating channel, a hatched Wi-Fi row and a table as alternative need no library), comparison, recommendation; card "Radio channels" in the overview only with a stored scan), tasks (tabs "Running and waiting" and history, `/tasks`, `/tasks/history`; header chip and counter in the navigation show running tasks), events and settings.
- **Texts:** All texts are in `src/locales/de.json` and `en.json`; a test checks equal keys, placeholders and that no fixed texts are in templates.
- **Build:** esbuild builds two bundles, `custom_components/azd/frontend/azd-panel.js` (panel) and `custom_components/azd/frontend/azd-card.js` (Lovelace card). Both are in the repository so that the Marketplace package needs no Node. Node only runs in a container (`scripts/frontend-pruefen.sh`, `--build` rebuilds); the check compares the checked-in bundles with a fresh build and runs browser tests in Chromium, Firefox and WebKit (Playwright container).

## Safety of test and replay

Every transport has a kind (`production`, `replay`, `test`). A runtime in replay or test mode technically rejects production transports (`SafetyError`); the replay transport refuses any sending. In replay the clock of the core follows the time of the played messages (`ReplayClock`), so that results do not depend on the computer's time. Tests run exclusively with test or replay transports and without network access. The kind is self-declared by the transport: the separation protects against operating mistakes and programming errors, not against transports declared wrongly on purpose. That is why only the HA runtime adapter creates the production transport.

## Delivery

| Target | Content | Not included |
| --- | --- | --- |
| Marketplace (ZIP release, `zip_release: true`) | `custom_components/azd/` with HA adapter, the runtime part of `azd_core` (including the built collector `bundles/azd_collector.cjs` for installation from the interface), built frontend bundle and the built `azd_collector.cjs` for manual installation | Sources of frontend and collector, replay command line, examples, tests (including `tests/azd_testing`), documentation |
| Development | whole repository; environment under `tmp/venv` | – |

`scripts/release-bauen.py` builds the Marketplace content without examples, command line, replay starter and replay summary (the test helpers live under `tests/azd_testing/` anyway); `LICENSE`, `NOTICE` and `LICENSE-APACHE-2.0` are added. `tests/core/test_release.py` lists the content and loads the bundled core without replay tools. The version always comes from `VERSION`; `scripts/version.py` carries it into all targets.

## Load target

| Quantity | Value |
| --- | --- |
| Devices per instance | up to 500 |
| Instances per AZD | up to 3 |
| Sustained load in total | 50 Zigbee messages per second |
| Reference network of the user | 88 devices, ZeroStack coordinator |

Limits: bounded queues and buffers; under overload, dropped data is counted and reported as a gap. Blocking work (database, statistics) runs outside the HA event loop. Before version 1 the load test is accepted again.

### Load test

[`scripts/lasttest.py`](../scripts/lasttest.py) feeds deterministically generated collector batches (contract v1, fixed seed) through the real ingest path into a core with SQLite storage under `tmp/`; no broker, no network. The traffic mix (share of requests, routers, hops, retries, error types, activity distribution, address changes) is derived from summarised metrics of the reference network without taking over any content; the share of route records (10 %) is an assumption.

- Short run (about 30 s): part of `scripts/pruefen.sh` via [`tests/core/test_lasttest.py`](../tests/core/test_lasttest.py), 20 s real time and 1 simulated day (small network, 16 MiB limit). Hard limits: nothing dropped, accepted values equal written values, loop delay p99 below 250 ms, buffer never full, shutdown with a full buffer below 5 s without loss, size limit kept.
- Full run (about 80 min, manual only): `bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lasttest.py` (options `--short`, `--mode realtime|timelapse`, `--seconds`, `--days`, `--seed`, `--folder`, `--instances`, `--devices`, `--rate`). Result as `ergebnis.json` and `zusammenfassung.md` under `tmp/lasttest/`.
- Measured: real time 10 min at 50 messages/s (CPU, RSS, loop delay, buffer, `/proc/self/io`), time lapse 3 simulated days with a simulated clock (size per day by raw, 5 min, 1 h, events via `dbstat`; duration of writing, rollup, retention), startup (`quick_check`, counting) and shutdown with a full buffer on the 1 GiB file, `stats/query` over a whole instance (all pages).

Measurement environment: AMD Ryzen 7 5800X3D (8 cores), 31 GB RAM, NVMe SSD (WD_BLACK SN850X, btrfs), Linux, Python 3.14.4, SQLite 3.46.1. **Raspberry Pi and SD card are not measured**; there, CPU times and above all write times are expected to be considerably higher.

Results from 2026-12-23, before open rollup intervals stayed in memory (values after that: [Open rollup intervals](#open-rollup-intervals-in-memory)) (run `voll-3` with the state built in at the time: writing every 60 s, checkpoint every 10,000 pages, cleanup 20,000 rows per step, trimming by `SHRINK_ORDER`; raw values 48 h, limit 1 GiB). Units: MiB = 1,048,576 bytes, GiB = 1024 MiB; the setting "1 GB" (`max_size_mb = 1024`) is 1 GiB.

| Measurement | Value |
| --- | --- |
| Real time 600 s, 3 x 500 devices | 29,916 messages (50.0/s), 119,703 values, nothing dropped |
| CPU core and storage | 3.7 s in 600 s (0.6 % of one core) |
| Memory (RSS) | 30 MiB before, peak 44 MiB |
| Loop delay | p50 0.09 ms, p99 0.5 ms, max 130 ms |
| Buffer | at most 5,012 of 50,000; early write at 5,000 about every 25 s |
| Write transaction (small file) | p50 52 ms, p99 85 ms |
| Write load real time | 464 MiB/h `write_bytes` (database 9.5 MiB at the end, 72 bytes per raw value) |
| Write transaction at the limit (time lapse 3 days) | p50 186 ms, p99 822 ms, max 1.27 s |
| Cleanup run per minute at the limit | p50 16 ms, p99 834 ms, max 1.07 s (whole run, not one step) |
| Limit 1 GiB | reached after 18.7 h, never exceeded; raw values at the end of day 1/2/3: 17.9/15.5/13.5 h |
| Size after day 1/2/3 | raw 928/835/741 MiB, 5 min 84/168/251 MiB, 1 h 9.8/19.5/29.1 MiB, events below 1 MiB |
| WAL | 63 MiB (66 MB) at the limit; does not count towards the limit |
| Write load time lapse per day | 118/168/177 GiB `write_bytes` (day 1 up to 18.7 h below the limit) |
| Startup on 1 GiB | `quick_check` warm 2.9 s, cold 5.4 to 12.9 s (two runs); counting 0.3 s; opening in total warm 3.2 s, cold 13.4 s |
| Shutdown | 0.06 s with 1,664 values; 1.4 s with a full buffer (48,078) on 1 GiB |
| `stats/query` one instance, all pages | 24 h 2.1 s (5 min, 32 pages); 7 d 1.6 s (1 h, 24 pages); 14 d 3.4 s (1 h, 48 pages) |

Comparison with the previous run `voll-2` (same state, but cleanup 5,000 rows per step, trimming by age only): write load at the limit 124/196/205 GiB per day, trimming 946 s in total instead of 727 s; the other values were within the measurement noise (real-time write load 408 MiB/h, `quick_check` cold 5.4 s). Within 3 days raw values do not yet reach the protected 6 h, so in the time lapse the new trimming only takes effect in the projection.

Write load by setting (short experiments with 0.1 simulated day at the load target, `write_bytes` per simulated hour): writing every 5 s with checkpoint every 1,000 pages 7.0 GB; checkpoint every 10,000 pages 4.3 GB; every 30 s 2.0 GB. Cleanup at a 128 MiB limit (0.25 simulated days): 5,000 rows per step 4.0 GB, 20,000 rows 3.34 GB (16 % less), cleanup time 77.5 s instead of 34.8 s, longest cleanup run 1.16 s instead of 0.47 s. Small network (90 devices, 3 messages/s, one day): 5 s 415 MB/h, 60 s with long checkpoint 125 MB/h; raw values 70 MiB per day, the 1 GiB limit is more than enough there.

Projection at the load target with default retention: per day raw 1.3 GiB, 5 min 84 MiB, 1 h 9.7 MiB. Without a limit, raw values (48 h) would need 2.6 GiB, 5-minute values (14 d) 1.1 GiB, hourly values (90 d) 0.9 GiB, about 4.6 GiB together. **1 GiB does not hold 48 h of raw values at the load target.** With the trimming order (see [DATENMODELL.md](DATENMODELL.md#retention-and-size-limit)) the steady state keeps 6 h of raw values, 1 day of 5-minute values, about 62 days of hourly values and 90 days of events; `effective_retention` reports this. Without the 6 h protection the raw values would have been pushed out completely after about 11 days.

Taken over from the load test: writing every 60 s by default instead of 5 s (a stored 5 s is switched over on loading), WAL checkpoint every 10,000 instead of 1,000 pages (38 % less write load), cleanup in steps of 20,000 instead of 5,000 rows, the size limit protects 6 h of raw values, the buffer is always written completely on shutdown.

Limits of the measurement: fast hardware only. On SD cards, write and cleanup times and closing with a checkpoint (up to 66 MB WAL) take considerably longer; the data stays safe in the WAL meanwhile.

### Open rollup intervals in memory

Open 5-minute and hourly intervals stay in memory and are written once after they end; after a crash they are recomputed from the raw data (rules: [DATENMODELL.md](DATENMODELL.md#rollups)). Measured on 2026-12-23 with the same load test as above, old state (copy via `git archive` under `tmp/t005d/vorher`) and new state at the same time on the same computer, same seed. Both runs shared CPU and disk; bytes are counted per process (`/proc/self/io`), times may have influenced each other.

| Measurement | before | after |
| --- | --- | --- |
| **Load target** (3 × 500 devices, 50 messages/s) | | |
| Write load real time (small file) | 465 MiB/h | 356 MiB/h (−23 %) |
| Write load time lapse per day 1/2/3 (at the 1 GiB limit from 18.7 h) | 117.5/171.3/181.9 GiB | 82.6/117.4/122.2 GiB (−30 to −33 %) |
| Writes to rollup rows (3 days) | 47.7 million | 6.2 million (−87 %) |
| Write transaction time lapse p50/p99 | 193/993 ms | 112/840 ms |
| Loop delay real time p50/p99/max | 0.09/0.4/116 ms | 0.09/0.4/132 ms (unchanged within the noise) |
| CPU core and storage (600 s) | 3.9 s | 3.8 s |
| RSS peak | 44 MiB | 54 MiB |
| Open intervals at most | – | 15,938 (real time) or 22,190 entries (time lapse), estimated 4.9 or 7.0 MiB (`sys.getsizeof`), limit 100,000 (about 40 MB), never overflowed |
| Shutdown with a full buffer on 1 GiB | 1.4 s | 1.8 s (additionally writes all open intervals) |
| Opening warm; `stats/query` 24 h/7 d/14 d | 3.2 s; 2.1/1.7/3.4 s | 3.4 s; 2.2/1.7/3.6 s |
| **Network with 90 devices** (1 instance, 3 messages/s) | | |
| Write load real time | 22.0 MiB/h | 19.7 MiB/h |
| Write load time lapse, 1 day | 2.93 GiB | 2.26 GiB (−23 %) |
| Writes to rollup rows per day | 638,804 | 124,164 (−81 %) |
| Open intervals at most | – | 915 entries, about 0.3 MiB |

Assessment: the rollup rows are now written five to twelve times less often. The total write load only drops by a quarter to a third, though, because the rest comes from inserting the raw values (table and two indexes, spread over all devices) and, at the load target, from trimming at the size limit. Recomputing after a crash took about 1.4 s extra on opening with 720,000 raw rows (1 h at the load target) (independent check). Results: `tmp/t005d/{vorher,nachher}-{lastziel,netz90}/` (local); repeatable with `scripts/lasttest.py`, for the small network with `--instances 1 --devices 90 --rate 3 --days 1`.

Suggestions, not implemented:

- Remove the index `observations(at)`: see the suggestions in the section "Write load per value".
- Suggest the size limit based on network size (open).
- Measure again on a Raspberry Pi with SD card.

### Write load per value

**What:** The causes of the high write load measured one by one and the largest one removed: since schema version 5 the raw value index is ordered by a 2-minute time slice (`(at / 120000, device_id, kind_id)` instead of `(device_id, kind_id, at)`, [DATENMODELL.md](DATENMODELL.md#schema-and-migrations)). **Why:** In the first measurement in Home Assistant, AZD wrote about 1.5 KB per stored value of about 72 bytes at the load target, rising with the file size.

Method: time lapse of `scripts/lasttest.py` (generator, write pace and cleanup as there; 3 × 500 devices, 50 messages/s, about 200 values/s; raw values 48 h, limit 1 GiB, reached after about 19 simulated hours), evaluated per simulated hour: `wchar` (handed to the file system) and `write_bytes` (queued by the file system for writing) from `/proc/self/io`, divided by the values written. Each variant changes exactly one thing compared with the state before the index change (a development state before the first public version), same seed. Tool: `tmp/t032/tl.py` (local, not versioned: a subclass of the time lapse from `scripts/lasttest.py` that evaluates per hour and swaps one constant or index per variant; `scripts/lasttest.py --mode timelapse` measures the implemented state per simulated day). Runs partly simultaneous on the measurement computer below. Figures in bytes per value, `wchar` / `write_bytes`:

| Variant | Hour 1–6 | Hour 7–18 | Hour 25–30 (at the limit) |
| --- | --- | --- | --- |
| State before the index change | 4,758 / 3,398 | 6,561 / 5,312 | 9,857 / 7,769 |
| write less often (up to 25,000 instead of 5,000 values per write) | 4,509 / 2,460 | 6,272 / 4,288 | 9,388 / 6,093 |
| cleanup in steps of 100,000 instead of 20,000 rows (up to hour 10) | 4,758 / 3,407 | 6,248 / 5,043 | – |
| WAL checkpoint every 1,000 instead of 10,000 pages (up to hour 8) | 5,816 / 4,709 | 7,220 / 6,202 | – |
| page size 1,024 instead of 4,096 bytes (up to hour 7) | 2,568 / 3,920 | 2,988 / 5,175 | – |
| without `incremental_vacuum` | 4,758 / 3,509 | 6,564 / 5,349 | 9,726 / 6,280 |
| index `(device_id, at)` instead of `(device_id, kind_id, at)` | 1,668 / 1,487 | 2,353 / 2,077 | 2,991 / 2,890 |
| index by 10-minute slice `(at / 600000, device_id, kind_id, at)` | 946 / 808 | 1,321 / 1,170 | 2,174 / 1,833 |
| plus without `incremental_vacuum` | 946 / 784 | 1,316 / 1,162 | 2,036 / 1,573 |
| index by 2-minute slice with `at` | 553 / 482 | 843 / 771 | 1,303 / 1,287 |
| **implemented:** index by 2-minute slice without `at` | **515 / 444** | **787 / 713** | **1,224 / 1,219** |
| for breakdown only: 10-minute slice without rollups (up to hour 8) | 578 / 486 | 582 / 491 | – |
| for breakdown only: 10-minute slice without index on `at` (up to hour 8) | 892 / 743 | 1,139 / 1,009 | – |

Causes, result:

1. **Raw value index `(device_id, kind_id, at)`** (main cause): each write (about 5,000 values) appends to every series active in it (device × kind; in the time lapse about 2,300 of 8,700) an entry at that series' own place in the index; almost every one of them lands on a different 4 KiB page, which is written completely into the WAL and once more into the file at the checkpoint. Deleting the oldest raw values (retention, size limit) hits the same series at their start once more. That is why the write load grew with the file and doubled at the limit. With the time slice first, all new entries land in the few pages of the current slice, and deletion happens contiguously at the start of the index: **at the limit −88 % (`wchar`) or −84 % (`write_bytes`), before that −88 to −89 % or −87 %.** The 2-minute slice writes about 40 % less than the 10-minute slice, because the latter's current slice has more pages. Without `at` in the index an entry is 21 instead of 29 bytes (old index 25 bytes); at the 1 GiB limit this kept 17.7 instead of 16.8 hours of raw values after 30 hours (with `at` only 16.0). Queries of one device (1,441 slices for 2 days) were equally fast or faster (2 h one kind about 10 ms, 48 h all kinds 0.3–0.5 s instead of 0.4–0.7 s).
2. **Write batches and queries:** five times larger batches save only 4–5 % `wchar` (19–28 % `write_bytes`), because a large batch hits almost as many different series; on a hard abort, though, they would cost up to 25,000 instead of 5,000 values. With the new index the benefit is smaller (not measured). The buffer is written before every query; in the real-time measurement that accounted for only about 2–3 % of the bytes. Both stay unchanged.
3. **WAL checkpoint, page size, cleanup steps, `synchronous`:** a checkpoint every 1,000 pages writes more (confirms the existing setting). Smaller pages halve `wchar`, but not `write_bytes`, because the file system writes in 4 KiB blocks; not taken over (and only changeable via `VACUUM`). Larger cleanup steps bring nothing. `synchronous=NORMAL` stays; it changes the number of `fsync` calls, not the amount written.
4. **`incremental_vacuum` at the limit:** returns free pages to the file system every minute and moves pages to do so; at the limit this costs 14–19 % of `write_bytes`. Not changed (see suggestions).
5. **Rollups** (now the largest remainder; breakdown on the 10-minute variant): when a 5-minute interval closes, about 6,300 rows are written to `rollups`, 1,800 to `rollup_values` and 1,700 to `rollup_hist` in the time lapse, for about 1,200 devices; the keys are ordered by device, which again hits one page per device and table. That is 370–740 bytes per value, rising with run time (comparison with the variant without rollups, hours 1–8). Not changed (see suggestions).
6. **Index on `at`:** 55–180 bytes per value (10-minute variant, hours 1–8); stays because cleanup and trimming run over it.

Total in the time lapse: write load at the limit from 9.9 to 1.2 KB (`wchar`) or 7.8 to 1.2 KB (`write_bytes`) per value, i.e. to about a sixth to an eighth. Write transaction p50 158 → 36 ms, p99 981 → 273 ms; cleanup run per minute on average 206 → 46 ms, longest 2.7 → 0.6 s. Nothing dropped, same number of values and rollups.

In Home Assistant at the load target, `write_bytes` per value dropped from 1.36 to 0.27 KB (−80 %, about 5.4 instead of 27 GB/day with a new file). The event loop had outliers up to 69 or 81 ms before and after (first measurement: 202 ms); every outlier above 30 ms fell into a window with a run of Python's garbage collection of about 50 ms, none was tied to a write.

Suggestions, not implemented (what was implemented later is in the next section):

- Key rollups by time instead of by device when closing, or write several closings together: would lower the largest remainder (370–740 bytes per value) considerably, but costs query time per device or memory.
- Remove the index on `at` and delete raw values slice by slice via the new index: about 18 bytes less space per raw value (23 % of the raw value space before the index change) and less write load (see item 6); needs new deletion logic including the protected ranges of a capture.
- Create fewer Python objects per value (which objects dominate has not been investigated): with AZD the garbage collection ran about 138 times per minute instead of almost never, the longest runs took about 50 ms and are the remaining outliers of the event loop.
- Run `incremental_vacuum` only when many pages are free (e.g. after lowering the limit): 14–19 % less `write_bytes` at the limit, but the file can then exceed the limit by these free pages.

### Garbage collection and remaining write load

**What:** Measured which Python objects arise per value and how they trigger Python's garbage collection; the largest sources reduced. The remainders of the write load after the index change measured one by one; rollups are written in batches, `incremental_vacuum` leaves a reserve of free pages. **Why:** After the index change, the outliers of the event loop in Home Assistant (up to 81 ms) were garbage collection runs, and at the size limit the write load rose to three times that of the first hours.

**How the garbage collection pauses** (Python 3.14.4, measured): it runs as soon as about 2,000 more tracked objects (containers, instances of own classes) were created than freed. Almost all runs take less than 1 ms. At regular intervals, however, a new pass begins that marks all reachable objects of the process; this one run takes as long as the heap is large, and it comes the more often the more often the garbage collection runs overall. Reproduced with a synthetic heap (`tmp/t036/gcexp2.py`, local): 200,000 entries of ballast, 4 min, 1,000 / 4,000 / 8,000 longer-lived objects per second gave 1 / 3 / 4 long runs of 17–27 ms; five times as much ballast 89–130 ms. In Home Assistant the heap has about 560,000–600,000 objects without and about 650,000–670,000 with AZD at the load target (counted 150 s after startup); the long run takes 50–60 ms there. Fewer objects from AZD therefore mainly lower **how often** the pause comes, hardly **how long** it is.

**Object sources per value:** tools `tmp/t036/objekte.py` and `tmp/t036/stufen.py` (local): core with SQLite, test dataset `gross` under 3 base topics in real time, about 220 values/s. `stufen.py` switches the garbage collection off, runs the storage thread in the same thread and measures the increase of tracked objects (created minus freed) per stage.

| Stage (objects per value, about) | before | after |
| --- | --- | --- |
| Writing: raw rows and contributions to the rollups | 8.3 | 3.1 |
| Writing: plan of the rollups including copies on closing | 4.9 | 0 |
| Normalising (one `Observation` per value, events, result lists) | 1.6 | 1.5 |
| Bridge mirror (device messages from Zigbee2MQTT) | 1.1 | 1.1 |
| Parsing the batches (lives only until the end of the batch) | 0.4–0.7 | 0.4–0.7 |
| Routing, collector values per device | 0.3 | 0.3–0.5 |

The main source was writing: per value one row tuple that lived until `executemany`, and per series and interval a key, a tuple, an `Aggregate` with two empty dicts; when an interval closed, all open entries (about 20,000 at the load target) were copied. Implemented:

1. `Aggregate` creates its dicts for text values and duration classes only at the first value; until then all share one empty, read-only mapping (`NO_COUNTS`).
2. The raw rows go to `executemany` one by one as a generator instead of as a list.
3. One object per rollup entry (`_Entry`: `Aggregate` with unit) instead of tuple, `Aggregate` and `_OpenEntry`; a contribution itself becomes the open entry.
4. On closing, the open entries are lent instead of copied. A lent entry is never changed; if a late value hits it, the fresh contribution takes up the sum. A failed write therefore leaves the open intervals unchanged (test `test_failed_closing_write_leaves_the_open_intervals_unchanged`).
5. The normaliser keeps one device key per IEEE address per instance instead of creating a new one per event (also saves the UUID check per event).

Result in the core alone (240 s): garbage collection runs 111 → 56 per minute (8.4 → 4.3 per 1,000 values), tracked objects in the process about 178,000 → 110,000. In Home Assistant at the load target (simultaneous runs `t036-vorher` and `t036-gc`, 30 min each): 137 → 79 runs per minute, 16 → 10 ten-second windows with a run above 30 ms, event loop outliers at most 63 → 45 ms, windows above 30 ms 7 → 2; the long run itself stayed at 50–60 ms. [INSTALLATION_HA.md](INSTALLATION_HA.md#resource-requirements) gives the resource requirements after all changes.

Measured and rejected: `gc.freeze()` shortly after startup. It takes all objects existing at that point out of the garbage collection; the long run afterwards only marks what was created later. As a measurement variant (`lastmessung.py --gc-freeze`, 120 s after startup) at the load target: longest run 5.7 ms, event loop at most 19 ms, no window above 30 ms. But it affects the whole Home Assistant process: cyclically linked objects from startup that become free later (for example after reloading an integration or the automations) are then never freed by Python; tools like the profiler integration do not see the frozen objects. A remedy would be to renew the freeze regularly (`gc.unfreeze()`, a full run, `gc.freeze()`), with a longer pause per renewal. Changed thresholds (`gc.set_threshold`) also act process-wide and do not change the length of the long run. **Decision:** not implemented. An integration should not change the garbage collection behaviour of the Home Assistant process; it would affect other integrations and reloading (risk of memory leaks). The goal of below 50 ms is already reached with the savings above (event loop at most 45–47 ms).

**Remaining write load** (time lapse as in the previous section, tool `tmp/t036/tl.py`, local; bytes per value `wchar` / `write_bytes`, state after the index change and the changes above):

| Variant | Hour 1–6 | Hour 7–18 | Hour 25–30 (at the limit) |
| --- | --- | --- | --- |
| State after the index change | 515 / 444 | 787 / 713 | 1,224 / 1,221 |
| for breakdown only: without rollups | 198 / 199 | 204 / 206 | 390 / 400 |
| for breakdown only: without index on `at` (up to hour 8) | 473 / 391 | – | – |
| without `incremental_vacuum` | 515 / 444 | 787 / 713 | 1,074 / 1,019 |
| reserve of 16 MiB free pages | 515 / 445 | 787 / 713 | 1,074 / 1,022 |
| rollups batched for 15 min | 451 / 293 | 682 / 434 | 987 / 770 |
| rollups batched for 30 min | 445 / 263 | 626 / 360 | 918 / 667 |
| rollups batched for 55 min | 386 / 233 | 604 / 311 | 893 / 590 |
| 15 min batched and reserve | 451 / 294 | 682 / 436 | 892 / 652 |
| 30 min batched and reserve | 445 / 263 | 626 / 360 | 823 / 538 |
| **implemented** (15 min, reserve 1/64 of the limit; run without interventions) | **451 / 290** | **682 / 435** | **892 / 636** |

1. **Rollups** are the largest remainder: at the limit about 820 of 1,220 bytes per value. When a 5-minute interval closes, every write changes one page per device in `rollups`, `rollup_values` and `rollup_hist`, no matter how many intervals it carries. Implemented: due intervals wait 15 min for the following ones and are then written together (`ROLLUP_CLOSE_BATCH_MS`, [DATENMODELL.md](DATENMODELL.md#rollups)). Queries see the waiting intervals from memory as before; after a crash they are recomputed from the raw data. Price: at most 41,610 instead of 22,190 open entries in the time lapse at the load target (about 11.5 instead of 6.2 MB by `sys.getsizeof`, both with the smaller entries after the switch to `_Entry`; the 7.0 MiB in the section "Open rollup intervals in memory" applied to the old entries; limit 100,000, so still about 2.4 times headroom) and a longer write every 20 min (write transaction p99 291 → 569 ms, longest 563 → 749 ms at the limit; in the storage thread, the event loop does not wait). 30 min save another about 18 %, but cost 65,723 open entries and writes up to 1 s; each open entry is also one more object for the long garbage collection run. Rollups keyed by time were not pursued further: queries of one device would then need a second index by device, which again hits one page per device on writing; batching achieves the same without query costs.
2. **`incremental_vacuum`** at the limit: 12–17 %. Implemented: free pages up to 1/64 of the limit stay in the file (16 MiB at 1 GiB, `VACUUM_RESERVE_DIVISOR`); the file can exceed the limit by this reserve. If the limit is lowered, cleanup still returns everything above it.
3. **Index on `at`:** in the first hours about 42 / 53 bytes per value (about 10 %). Not implemented: without the index, deletion by age, trimming at the limit, recomputing after a crash and the status (`oldest.raw` after every write) need new logic over the time slices, including the protected ranges of a capture; the test run without the index became so slow from hour 9 (scanning the whole table) that it was aborted. The benefit does not currently justify the risk.

Nothing dropped, the same number of values; the queries were checked with and without batching against computing from the raw data (`test_queries_match_the_raw_data_at_every_step`, `test_due_intervals_wait_and_are_written_together`). Total in the time lapse at the limit: `write_bytes` per value 1,221 → 636 (−48 %), in the first 18 hours −35 to −39 %; compared with the state before the index change (7,769) about a twelfth.

### Write load of the ZeroStack history

**What:** Measured the WAL bytes written by the ZeroStack history and put the history into the same transaction as the observations; completed hours are additionally stored as an hourly sum. **Why:** The earlier figure (about 4.4 KB of payload per 5 min) underestimated the write load several times over, because every commit writes whole pages; the 14-day view of all devices needed about 0.7 s in the storage worker.

Measurement (desktop, NVMe, 100 devices, file with 14 days of history, automatic checkpoint switched off, WAL growth in frames; time lapse over 6 h with writing every 120 s and 200 observations per write, 73 completed slots):

| Quantity | own transaction | same transaction, with hourly sums |
| --- | --- | --- |
| WAL per completed slot (100 devices) | about 36 KB (8–9 pages, measured) | about 30.5 KB (derived from the difference per hour) |
| WAL per day for the ZeroStack history only | about 10 MB | about 8.8 MB |
| WAL per hour in total (with the observations) | 2.84 MB | 2.77 MB (−2.3 %) |
| 14 days all devices (`zerostack/history`, median of 5) | 705 ms | 66 ms |
| 7 days all devices | 350 ms | 32 ms |
| File size 14 days | 21.2 MB | 23.1 MB |

The pages per slot are the leaf pages at the end of `zs_buckets` and `zs_instance`, their parent pages, the pointer map (incremental vacuum) and the header page when the file grows; they occur per commit, not per row. That is why only a write interval above 5 min (several slots per commit, write profile for SD cards) lowers this share further. Rejected: a cache per instance, period and hour in memory; with 100 devices and 14 days these would be tens of thousands of Python objects, and late windows, retention and size limit would each have to invalidate it. The hourly sum, on the other hand, is one row per device and hour, written once per hour in the same transaction as the slots.
