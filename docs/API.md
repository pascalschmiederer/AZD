# API model v1

**English** | [Deutsch](API.de.md)

Runtime-independent command model of the core ([`api.py`](../core/src/azd_core/api.py), commands in [`runtime.py`](../core/src/azd_core/runtime.py)). `API_VERSION = 1`.

Transport is not part of this: the Home Assistant integration translates the WebSocket calls `azd/command` and `azd/subscribe_events` into `ApiRequest` and back.

## Messages

### `ApiRequest`

| Field | Type | Default | Meaning |
|---|---|---|---|
| `id` | str | – | chosen by the caller, returned in the response |
| `command` | str | – | command name, e.g. `device/list` |
| `params` | object | `{}` | parameters of the command |
| `api_version` | int | `1` | must be `1` |

`ApiRequest` has no `to_dict`/`from_dict` in the core; the transport defines the JSON form. Following the field names:

```json
{"api_version": 1, "id": "1", "command": "event/recent", "params": {"limit": 10}}
```

### `ApiResponse` (`to_dict`)

Success:

```json
{"api_version": 1, "id": "1", "ok": true, "result": {"id": "…"}}
```

Error (`ApiError` with `code`, `message`):

```json
{"api_version": 1, "id": "1", "ok": false, "error": {"code": "forbidden", "message": "write permission required"}}
```

`result` is missing on errors, `error` is missing on success.

### `ApiEvent` (`to_dict`)

Intended for subscribers (state changes, diagnostic events):

```json
{"api_version": 1, "type": "<type>", "data": {}}
```

Defined types: `diagnostic_event` with `data` = `DiagnosticEvent.to_dict()` (for every diagnostic event from the `EventBus` port) as well as `bridge_changed` and `device_changed` from the bridge mirror ([below](#push-events)). HA (`azd/subscribe_events`) sends all three, plus `device_read_changed` from "Read from device" ([below](#read-from-device-deviceread)).

## Flow of `Api.handle`

`handle` never raises; order of checks:

| Step | Error code on violation | Message |
|---|---|---|
| 1. `api_version == 1` | `unsupported_version` | `API version 1 only` |
| 2. command registered | `unknown_command` | `unknown command '<name>'` |
| 3. `params` is an object (mapping) | `invalid_request` | `params must be an object` |
| 4. permission (server side, every call) | `forbidden` | `<read\|write> permission required` |
| 5. run the handler | see below | |

If the authorizer itself raises (step 4), the same applies as for an exception in the handler: `internal`.

| Exception in the handler | Error code | Message |
|---|---|---|
| `ApiInputError` | `invalid_request` | text of the exception |
| `ApiNotFoundError` | `not_found` | text of the exception |
| `ApiUnavailableError` | `unavailable` | text of the exception |
| `TimeoutError` | `timeout` | `the operation timed out` |
| any other `Exception` | `internal` | `internal error; see the log` (details only in the log) |

## `ErrorCode`

The code is stable; `message` is for humans and may change.

| Code | Meaning |
|---|---|
| `invalid_request` | invalid parameters |
| `unsupported_version` | `api_version` other than `1` |
| `unknown_command` | command not registered |
| `forbidden` | permission missing |
| `not_found` | referenced object does not exist |
| `unavailable` | the runtime cannot run the command, e.g. storage not ready yet or blocked in replay |
| `timeout` | timeout in the handler |
| `internal` | unexpected error |

## Command kinds, impact, permissions

| `CommandKind` | Meaning |
|---|---|
| `query` | reads |
| `action` | changes state |

| `Impact` | Meaning (effect on the Zigbee network; the interface shows no label for it) |
|---|---|
| `none` | none |
| `passive` | passive |
| `active` | active |
| `disruptive` | disruptive |

| `Permission` | Meaning |
|---|---|
| `read` | read diagnostics |
| `write` | change something |

- `Principal(id, name, permissions)` is the authenticated caller (user, API key, automation).
- `PermissionAuthorizer` ([`local.py`](../core/src/azd_core/adapters/local.py)): `write` includes `read`; `write` is only granted with `write`.
- `Api.register` rejects an `action` without `write` with `ValueError`, as well as duplicate names.
- `CommandSpec.describe()` returns `name`, `kind`, `permission`, `impact`, `description`.
- Command tables: each module describes its commands as a table of `command(name, access, description, handler, impact)` and registers them with `Api.register_all(...)`. `access` is `read` (`query`/`read`), `write` (`action`/`write`) or `protected` (`query` that needs write permission because it shows payload data: `log/list`, `bridge/health`, `export/create`); `impact` is `none` if not given. `tests/core/test_api_doc.py` checks that every registered command appears in this file with its kind and permission.
- A command checks its parameters at the outer boundary with the shared helpers in [`params.py`](../core/src/azd_core/params.py) (text, IEEE, numbers, instance, period `period` or `from`/`to`); the layers behind it do not check the same values again. An empty `instance_id` is `invalid_request` (not `not_found`).

## Registered commands

The commands of this table have `impact = none`. The rating of the actions sent to Zigbee2MQTT is [below](#actions-sent-to-zigbee2mqtt); `system/info` returns it for every command.

| Name | Kind | Permission | Parameters | Result | Errors |
|---|---|---|---|---|---|
| `system/info` | `query` | `read` | – | `{version, api_version, schema_version, commands}`; `commands` = `describe()` of all commands, sorted by name | – |
| `system/status` | `query` | `read` | – | self-diagnosis, see below; without secrets | – |
| `instance/list` | `query` | `read` | – | list of the instances from `CoreConfig.to_dict()` (`id`, `name`, `base_topic`) | – |
| `device/list` | `query` | `read` | `instance_id` (str, required) | devices from the Z2M inventory and the collector, fields [below](#entry-of-devicelist); `address_changes` = assignments − 1 | `invalid_request` if `instance_id` is missing or not text; `not_found` if unknown |
| `event/recent` | `query` | `read` | `limit` (int `1..1000`, default `50`), `instance_id` (str, optional) | list of `DiagnosticEvent.to_dict()`, newest first | `invalid_request` for an invalid `limit` or `instance_id`; `not_found` for an unknown `instance_id` |
| `event/list` | `query` | `read` | all optional: `instance_id`, `ieee`, `type` (text or list of `EventType`, at most as many entries as there are types; duplicates are merged), `from`, `to` (UTC ms, `from` inclusive, `to` exclusive), `limit` (`1..1000`, default `100`), `cursor` | `{events, next_cursor}`; `events` = `DiagnosticEvent.to_dict()`, newest first (`at`, then `id` descending); `next_cursor` for the next page or `null` | `invalid_request` for an invalid value, type, cursor or period; `not_found` for an unknown `instance_id`; `unavailable` if the storage is not open (also while it is still being opened at startup: "storage is not ready yet") |
| `stats/query` | `query` | `read` | `instance_id` (required); `period` (`1h`, `24h`, `7d`, `14d`; default `24h`, ends now) **or** `from` and `to` (UTC ms); optional `ieee`, `kind` (`ObservationKind`), `resolution` (`auto` default, `raw`, `5m`, `1h`), `cursor` (`next_cursor` of the previous page; period and resolution then come from the cursor) | see [below](#result-statsquery) | `invalid_request` for an unknown period/kind/resolution, `period` together with `from`/`to`, a period that is too long (`raw` 2, `5m` 35, `1h` 400 days), `raw` without `ieee`, an invalid `cursor` or a `cursor` that does not match `instance_id`, `ieee`, `kind` or an explicitly given `resolution`; `not_found`; `unavailable` |
| `stats/summary` | `query` | `read` | `instance_id` (required); `period` (`1h`, `24h`, `7d`, `14d`; default `24h`, ends now) **or** `from` and `to` (UTC ms, at most 35 days); optional `ieee`, `include_devices` (default `true`; `false` = compact form without `devices`, for views with instance values) | metrics per device and instance, see [below](#result-statssummary) | `invalid_request` for an unknown period, `period` together with `from`/`to`, an invalid or too long period, an invalid `ieee`, `include_devices` not a boolean; `not_found` for an unknown instance or a device that neither the collector nor the Z2M inventory knows and that has no data in the period; `unavailable` while the storage is not ready |
| `stats/series` | `query` | `read` | `instance_id` (required); `period` **or** `from`/`to` as for `stats/summary`; optional `ieee`, `max_points` (1–500, default 150) | median and p95 of the response time per time slice for charts, see [below](#result-statsseries) | as for `stats/summary`, plus `invalid_request` for an invalid `max_points` |
| `storage/settings` | `query` | `read` | – | `{settings, limits, effective_retention, profiles, profile}`; `profiles` = named sets of settings (`standard`: 48 h raw, writing every 120 s; `sd_card`: 24 h raw, writing every 300 s), `profile` = the one the settings match or `custom`; `settings` = all fields of `StorageSettings` ([DATENMODELL.md](DATENMODELL.md#storagesettings)), `limits` = `{min, max}` per field, `effective_retention` = retention actually reached where the size cap has cut below the setting (`raw_hours`, `rollup_5m_days`, `rollup_1h_days`, `event_days`, otherwise `null`; [DATENMODELL.md](DATENMODELL.md#retention-and-size-limit)) | – |
| `storage/settings/update` | `action` | `write` | at least one of the fields of `StorageSettings` (integers); fields not given stay | as `storage/settings` | `invalid_request` for an unknown field, an empty call or a value outside the limits; `unavailable` if the runtime cannot save the setting. Saved (HA: `.storage/azd.settings`) and effective without a restart; a shorter retention deletes older data at the next clean-up |

Instances belong to the Home Assistant config entries (one instance per entry, via the integrations page); the runtime adds them with `Core.add_instance` and removes them with `Core.remove_instance`. The API has no command for this; there are no separate brokers. The broker comes with the HA MQTT integration; the setup dialog finds Zigbee2MQTT instances by itself via `<base>/bridge/info`.

### Result `system/status`

| Field | Content |
|---|---|
| `version` | package version (from `VERSION`) |
| `api_version` | `1` |
| `schema_version` | data model, `1` |
| `config_schema_version` | configuration, `1` |
| `collector_contract_version` | collector contract, `1` |
| `platform` | `{python, sqlite}`: versions underneath the core (Settings → About) |
| `mode` | `production`, `replay` or `test` |
| `started` | whether `start()` has run |
| `generated_at` | time of this snapshot (UTC ms, core clock); the interface shows it as "as of" |
| `tasks` | names of running background tasks |
| `storage` | state of the storage (`Storage.stats()`), see below, plus `ready` (stored devices loaded, queries possible) and `failure` (reason why the database could not be opened, otherwise `null`; the core then runs with `backend: "memory"`) |
| `instances[]` | per instance: `id`, `name`, `base_topic`, `backend` (source of the data, `zigbee2mqtt` or `zha`), `features` (sorted list of the parts of AZD this backend supports: `active_tests`, `backend_log`, `backend_management`, `collector`, `device_read`, `energy_scan`, `export`, `map_scan`, `response_times`, `zerostack`; what the coordinator adapter delivers is in `capabilities`), `transport` (kind or `null`), `connection` (`TransportState.to_dict()` or `null`), `devices` (count without hidden ones), `hidden_devices` (devices left out by `outside_devices: hide`), `ingest` (all `IngestStats`, see [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md#counters-ingeststats)), `capabilities` (list of `Capability.to_dict()`), `collector` (`{state, active_window_s}`: `active` as long as the last accepted collector packet is at most `active_window_s` (300 s) old, otherwise `quiet`, without a packet `none`; rated in the core, not in the interface), `bridge` (summary of the bridge mirror as in [`bridge/summary`](#result-bridgesummary-also-systemstatus-instancesbridge)), `requests` (counters of the request layer, [Actions sent to Zigbee2MQTT](#actions-sent-to-zigbee2mqtt)), `collector_install` ([Collector installation](#collector-installation-from-the-interface)) |
| `instances[].zha` | only for a ZHA instance, otherwise `null`: `online` (`null` while ZHA starts), `extended`, `version` (Python package `zha`), `version_tested` (`null` = version unknown), `radio`, `missing[]` (parts that cannot be read: `gateway`, `devices`, `last_seen`, `neighbors`, `routes`, `network`, `route_records`, `joins`, `last_hop`), `snapshot_at` |
| `instances[].self_diagnosis` | self-diagnosis of the instance: `broker {connected, since, problem, dropped, queued, queue_limit}` (`queued`/`queue_limit`: messages waiting now and limit of the transport queue, `null` without an own queue or without a connection), `z2m {state, since, health_check}`, `coordinator {state, reason, type, firmware_revision}`, `interfaces {diagnostics, management}` (`diagnostics.state`: `receiving`, `quiet`, `unknown`, `setting_up` in the first `collector_setup_s` after a detected installation, `installed_no_data` after that, each with `cause`; `management` = availability of the energy scan), `messages_per_min {mqtt, collector_observations, window_min, covered_min, state}` (until 5 full minutes are counted, `state: "too_little_data"` and the rates `null`), metrics see [DATENMODELL.md](DATENMODELL.md#infrastructure-metrics), `last_telemetry_at`, `processing_ms {n, p50, p95, window_min}`, `gaps {batches_lost, collector_dropped_events, transport_dropped, last_gap_at}`, `incidents`, `flags`, `errors {ingest_internal, infrastructure_failures, diagnosis_failures}`, `warnings` (open problems by `kind`, network flags from `flags`, plus `collector_copy` as long as `collector_install.other_copies` is not empty), `versions {collector, z2m, herdsman, coordinator_firmware, coordinator {type, ieee, firmware_revision, firmware_release, product, transport_rev, ezsp_version, adapter, connection, zerostack}}` (Settings → About; end devices and routers are not included) |
| `self_diagnosis` | self-diagnosis of the core: `medium {medium, certain, disk, reason}` (`sd_card`, `emmc`, `nvme`, `ssd`, `hdd`, `usb` uncertain, `virtual`, `unknown`), `writes {bytes_per_day, reason, scope: "device"}` (write volume of the whole drive), `hint` (`{code: "sd_card_profile", medium, raw_retention_hours, profile, suggested}` for an SD card or uncertain detection, otherwise `null`: `profile` is the storage profile in use, `suggested` the values of `sd_card`; nothing is changed), `disk_life` (HA OS: `{disk_life_time, source: "supervisor"}` with the wear in percent from the Supervisor's `host/info`, otherwise `null`), `evaluations`, `failures`, `active_tasks` |

`storage` with SQLite (`backend: "sqlite"`): `path` (file name only; folders are also removed from `last_error`, `set_aside`, `set_aside_reason` and `failure`, because every account may read `system/status`), `state` (`new`, `open`, `failed`, `closed`), `paused`, `schema_version`, `migrated_to` (migrations applied when opening), `size_bytes` (file + WAL), `used_bytes`, `max_size_bytes`, `rows` (`observations`, `rollups_5m`, `rollups_1h`, `events`, `devices`), `oldest` (`raw`, `events`: time of the oldest stored raw measurement or of the oldest event, or `null`), `purged_before` (`raw`, `5m`, `1h`, `events`), `effective_retention` (as for `storage/settings`), `buffered_observations`, `buffered_events`, `buffered_devices`, `buffer_limit`, `dropped_observations`, `dropped_events`, `not_storable` (discarded because of invalid values), `write_errors`, `maintenance_errors`, `last_error` (kind and text of the last error), `write_backoff_s` (current waiting time after write errors or `null`), `last_flush_at`, `last_rollup_at` (last rollup), `open_rollups` (running 5-minute and hourly intervals in memory: `entries`, `limit`, `next_close_at` = earliest time at which an open interval is written, `spills` = how often the limit forced all open entries to be written early, `recovered` = rollup rows recomputed from raw data at the last start after an unclean shutdown; `null` as long as the file is not open; [DATENMODELL.md](DATENMODELL.md#rollups)), `last_maintenance_at` (last clean-up), `set_aside` and `set_aside_reason` (damaged file set aside), `settings` (retention, write interval). The values come from the last write or clean-up step; `system/status` never accesses the database itself. In memory (`backend: "memory"`): `observations`, `events`, `devices`, `dropped_observations`, `dropped_events`.

### Result `stats/query`

Rules for resolution, interval boundaries, aggregates and gaps: [DATENMODELL.md](DATENMODELL.md#statistics-queries).

| Field | Content |
|---|---|
| `instance_id`, `ieee`, `kind` | filters as requested (`null` = all) |
| `requested_start`, `requested_end` | requested period |
| `start`, `end` | period actually evaluated (for `5m`/`1h` extended to whole intervals) |
| `resolution`, `bucket_ms` | resolution used; `bucket_ms` `null` for `raw` |
| `series[]` | per device and kind: `ieee`, `kind`, `unit`, `summary` (aggregate over the whole period), for `raw` `points[]` (`at`, `value`, `quality`, `unavailable_reason`), otherwise `buckets[]` (`start` + aggregate) |
| Aggregate | `count`, `missing`, `degraded`, `numeric_count`, `sum`, `min`, `max`, `mean`, `values` (text value → count); for durations (unit `ms`) also `histogram` (duration class as text → count, [DATENMODELL.md](DATENMODELL.md#response-time-histograms-and-accuracy)). Percentiles with a minimum sample count come from `stats/summary` |
| Running interval | included for `5m`/`1h`: open intervals are held in memory and added to the written values, as of the last write (at most `flush_interval_s` old; [DATENMODELL.md](DATENMODELL.md#rollups)) |
| `truncated` | `true` if raw points were cut to 10,000 or further pages follow |
| `next_cursor` | cursor of the next page or `null`; a page contains whole series, sorted by `(ieee, kind)`, with at most 20,000 interval values. The cursor is an opaque text; it contains the resolved period (`requested_start`/`requested_end`) and the chosen resolution of the first page. Subsequent pages use these values even if `period` (or `from`/`to`) is sent again; the time window therefore does not move with the clock. `instance_id`, `ieee` and `kind` must be given as for the first page |
| `gaps[]` | `reason` (`retention`, `collector`, `storage_buffer`), `from`, `to`, for events also `at`, `summary`, `event_id` |
| `complete` | `true` only without gaps |

### Result `stats/summary`

Definition of every metric, states, minimum sample counts and accuracy: [DATENMODELL.md](DATENMODELL.md#metrics). The calculation lives entirely in the core ([`metrics/`](../core/src/azd_core/metrics/)); the interface only displays.

| Field | Content |
|---|---|
| `instance_id`, `ieee`, `period` | as requested (`period` `null` for `from`/`to`) |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `bucket_ms` | as for `stats/query`; always reads `5m` (up to 2 days) or `1h`, never `raw` |
| `complete`, `gaps[]` | as for `stats/query` |
| `settings` | minimum sample counts in force (`metrics` of the configuration) |
| `network` | instance values across all queried devices: `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes`, `retries` (each with `devices`), plus `data_gaps`, `not_evaluable_messages`, `stable_since` |
| `devices[]` | per device `ieee` and `metrics` with `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes`, `unconfirmed_requests`, `retries`, `link_quality`, `signal_strength`, `hop_count`, `report_gaps`, `missing_reports`, `availability`. Listed are all devices with data in the period, all seen by the collector and all devices of the Z2M inventory except the coordinator (without data with `no_data`); with `ieee` only this device |
| `network.stable_since` | in addition `since`, `qualifier`, `stable` as well as `open[]` and `disturbed_since` and `rating_period` (period of the running rating behind `open[]`, independent of the queried period): with `stable: false`, `open[]` names the open disturbances, first `{type: "device_rating", since, counts: {warning, critical}, devices: {warning[], critical[]}}` (device IDs sorted), then per infrastructure kind `{type: "infrastructure", kind, since}` (`kind` as for `infrastructure_problem`); `since` is the oldest start in each case, `disturbed_since` the oldest open start overall. Disturbances without a known source count, but are not in `open[]`. Otherwise `open` is empty and `disturbed_since` is `null` |
| Metric (common fields) | `state` (`ok`, `insufficient_data`, `no_data`, `not_supported`, `not_countable`, `unavailable`), `reason` (except for `ok`), `unit`, `provenance` (list), `start`, `end`, `complete`, `incomplete_reason`, plus the fields of the metric according to the catalogue; missing values `null` |

No metric is called "packet loss". The response is not paged. Measured (24 h, 1,500 devices, NVMe): query in the storage thread about 1 s, calculation about 0.05–0.1 s (runs in a helper thread, not in the event loop), JSON about 5.5 MB; small with `ieee`. 7 and 14 days are not measured.

With `include_devices: false`, `devices` is `null` and the response is a few KiB (measured 3 KiB instead of 5.5 MB with 1,500 devices); the instance values under `network` are the same.

### Result `stats/series`

Rules (time slices, states, accuracy): [DATENMODELL.md](DATENMODELL.md#response-time-series). Not paged: the storage sums all devices per slice itself (in SQL); at most 500 slices.

| Field | Content |
|---|---|
| `instance_id`, `ieee`, `period` | as requested (`ieee` `null` = all devices of the instance) |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `bucket_ms`, `complete`, `gaps[]` | as for `stats/query` |
| `point_ms` | length of a slice (multiple of `bucket_ms`) |
| `unit`, `provenance`, `min_samples` | `ms`, `["measured"]`, minimum sample count per slice in force |
| `devices` | number of devices with at least one measured response time (answered request) in the period |
| `state`, `reason` | overall state (`ok`, `insufficient_data`, `no_data`, `not_supported`) |
| `points[]` | per slice `start`, `end`, `state` (`ok`, `insufficient_data`, `outage`, `not_recorded`, `no_data`), `reason`, `n`, `p50`, `p95`, `max` (ms or `null`), `attempts`, `unanswered` |

## Bridge mirror and device management (read-only)

**What:** Per instance, the core mirrors the Zigbee2MQTT data that arrives via MQTT anyway and provides it through read commands and push events ([`bridge.py`](../core/src/azd_core/bridge.py)). **Why:** The device list, device details, groups and bindings should be visible without any request to Z2M. AZD sends nothing for this.

**Source:** one subscription `<base>/#` per instance. Only these are evaluated:

| Topic | Taken over |
|---|---|
| `<base>/bridge/info` | allow list: `version`, coordinator (`type`, `ieee_address`, `meta.revision`), network (`channel`, `pan_id`, `extended_pan_id`), `log_level`, `permit_join`, `permit_join_end`, `restart_required`, from `config` only `availability.enabled` and whether `advanced.last_seen` is active. Configuration, credentials and the network key are never taken over. |
| `<base>/bridge/state` | `online`/`offline`; JSON `{"state": …}` and the old text form |
| `<base>/bridge/devices` | per device the inventory fields (see `device/get`), endpoints with clusters, bindings, reportings and scenes; no exposes, options or definitions except `model`, `vendor`, `description` |
| `<base>/bridge/groups` | `id`, `friendly_name`, members (`ieee_address`, `endpoint`), scenes (`id`, `name`) |
| `<base>/<device>/availability` | `online`/`offline` (JSON or text); an empty payload removes the entry |
| `<base>/<device>` | **only** the diagnostic fields `linkquality`, `battery`, `battery_low` and `last_seen`. `battery` and `battery_low` stay in the core and are only delivered as the flag `battery_low` (see below). Battery voltage and firmware update state (`update`, `update_available`) are not taken over: firmware versions and updates remain Zigbee2MQTT's business. All other values (readings, states, settings) are discarded on receipt and never stored, delivered or logged. |

Everything else under `<base>/` (e.g. `bridge/logging`, `bridge/response/*`, `bridge/azd/*`, `/set`, `/get`) is ignored by the mirror (what the writing management reads of it is described [below](#read-from-device-deviceread)); device messages are only evaluated under the current name of an inventory device. Payloads of other messages over 256 KiB are discarded and counted in `dropped`. Limits per instance: at most 5,000 devices and 2,000 groups, payload of `bridge/devices` at most 32 MiB; larger messages are discarded and counted. The mirror lives only in memory; after a restart the retained messages fill it again. A device removed in Z2M disappears with the next `bridge/devices`, together with its state.

**Identity:** Devices are keyed by (instance, IEEE). The name is only a property; renaming in Z2M or a new `network_address` changes neither IEEE nor history. Availability arrives under the device name; it is mapped to the IEEE via the current name assignment on every query.

**Last communication** (rank of the sources): 1. last observation of the collector for the device (`collector`), 2. `last_seen` from the Z2M device state (`z2m`), 3. otherwise `null` ("unknown"). The other source is delivered as well. The rank applies in `device/get`; `device/list` and `device_changed` only deliver the Z2M `last_seen`, because the collector time lives only in memory and the list must look the same after a restart (test `test_storage_core.py`).

**Origin (`source`):** `inventory` (Z2M `bridge/devices`), `z2m_state` (device message), `z2m_availability`, `collector` (collector), `ha` (HA registry), `azd` (stored in AZD). If a value is missing, `value` is `null` and `source` is `null`; a missing value is never delivered as 0.

### Commands

All with kind `query`, permission `read`, impact `none`. Errors as for the other commands: `invalid_request` for a missing or invalid parameter, `not_found` for an unknown instance or an unknown device.

| Name | Parameters | Result |
|---|---|---|
| `bridge/summary` | `instance_id` (optional) | list of the summaries `{instance_id, …}` (see below), with `instance_id` only that one |
| `device/list` | `instance_id` (required) | list of the devices from the inventory **and** the collector (union by IEEE), see below; with the [engine setting](DATENMODELL.md#engine-settings) `outside_devices: hide` only the inventory. The same setting applies to `diagnostics/evaluate`, `stats/summary` and `routing/routers`; with `ieee` hidden devices still answer |
| `device/get` | `instance_id`, `ieee` | device details, see below |
| `device/state` | `instance_id`, `ieee` | `{ieee, values, at}`; `values` only with `linkquality`, `last_seen` (UTC ms) and the flag `battery_low`, each only if known; `at` = receipt of the last device message or `null` |
| `device/bindings` | `instance_id`, `ieee` | `{endpoints, bound_by}`: `endpoints[]` sorted numerically with `endpoint`, `clusters {input, output}`, `bindings[]` (`cluster`, `target`), `reportings[]` (`cluster`, `attribute`, `min_interval_s`, `max_interval_s`, `reportable_change` as raw value), `scenes[]` (`id`, `name`); `bound_by[]` = bindings of other devices onto this device (`ieee`, `name`, `endpoint`, `cluster`, `target_endpoint`). `target` = `{type: "endpoint", ieee, endpoint, name, is_coordinator}` or `{type: "group", id, name}`; `name` `null` means orphaned (target no longer in the inventory). A binding to the coordinator means "reports to Z2M". |
| `device/history` | `instance_id`, `ieee` (required); `period` (`1h`, `24h`, `7d`, `14d`, default `24h`) **or** `from`/`to` (UTC ms, at most 35 days); `limit` (1–500, default 200) | history of the device, see [below](#result-devicehistory); `unavailable` while the storage is not ready |
| `binding/list` | `instance_id` | network-wide list `{source {ieee, name, endpoint}, cluster, target, orphaned}`, sorted by source name, endpoint, cluster |
| `group/list` | `instance_id` | `[{id, name, members [{ieee, endpoint, name}], scenes [{id, name}]}]`, sorted by `id`; `name` of a member is `null` if it is no longer in the inventory |
| `scene/list` | `instance_id`, optional `ieee` | `{groups [{id, name, scenes}], devices [{ieee, name, endpoints [{endpoint, scenes}]}]}`, only entries with scenes; with `ieee` only this device and no groups |

### Result `bridge/summary` (also `system/status`, `instances[].bridge`)

`received` (whether any bridge data arrived at all), `state` (`online`, `offline` or `null`), `state_at`, `version`, `coordinator {type, ieee, revision}`, `network {channel, pan_id, extended_pan_id}`, `log_level`, `permit_join`, `permit_join_end`, `restart_required`, `availability_enabled`, `last_seen_enabled`, `devices` (without coordinator), `routers`, `end_devices`, `offline` (devices with availability `offline`; `null` without availability data), `groups`, `info_at`, `devices_at`, `groups_at` (time of receipt in the core; numbers `null` as long as the source is missing), `last_device_message {at, ieee, name}` (last unstored device message via Z2M, only time and device, never the content), `dropped` (messages discarded because of limits).

### Entry of `device/list`

`ieee`, `name`, `nwk` (from the inventory, otherwise the open assignment of the collector, otherwise `null`), `address_changes` (address changes according to the collector), `address_since` (UTC ms when the collector last reported a new address of the device, e.g. at a join or rejoin; `null` without one), `in_inventory`, `type` (`Coordinator`, `Router`, `EndDevice` or `null`), `power_source` (Z2M text), `battery_powered` (`true`/`false`/`null`), `manufacturer`, `model`, `model_id`, `vendor`, `description`, `supported`, `disabled`, `interview_state`, `availability` (`online`, `offline` or `null`), `battery_low` (see below), `linkquality` (LQI, raw value 0–255), `last_seen` (UTC ms, Z2M only) with `last_seen_source` (`z2m` or `null`), `area` with `area_source`.

**Battery:** Only the core evaluates the battery level; only `battery_low` is delivered: `true` if Z2M reports `battery_low: true` or `battery` is below 20 %, `false` if a level of at least 20 % or `battery_low: false` is present, otherwise `null` (no battery information). Percentage and voltage appear in no response.

### Result `device/get`

`instance_id`, `ieee`, `in_inventory`, `fields` (each `{value, source}`: `name`, `manufacturer`, `model`, `model_id`, `vendor`, `description`, `nwk`, `type`, `power_source`, `software_build_id` (installed firmware version), `date_code` (build date of the firmware), `interview_state`, `supported`, `disabled`, `area`), `availability {value, at, source}`, `last_seen {at, source, collector_at, z2m_at}`, `battery_low` (as for `device/list`), `diagnostics` (each `{value, unit, at, source}` or `null`: `linkquality` (`lqi`); plus `collector` with the latest collector values `link_quality`, `signal_strength`, `round_trip_time` in their unit from the data model), `addresses[]` (`nwk`, `from`, `to` according to the collector), `groups[]` (`id`, `name`, `endpoint`), `address_changes`, `readable` (names of the properties Zigbee2MQTT can read with `<device>/get`; empty if the device only reports by itself), `direct_readable` (names read straight from the cluster, only when `readable` is empty).

### Result `device/history`

**What:** What happened to a device in the period, for the "History" tab of the device page. **Why:** Events, rating, routing and tests live in separate histories; the device page needs them together and ordered by time. Nothing is newly recorded and nothing is sent; all entries come from data AZD holds anyway ([`device_history.py`](../core/src/azd_core/device_history.py)).

`instance_id`, `ieee`, `name`, `period` (`null` for `from`/`to`), `start`, `end`, `generated_at`, `entries[]` (newest first, at most `limit`), `truncated` (there were more entries), `joins_complete` (joins cover the whole period; they come from the raw values `join_parent`, which go back at most 2 days). Every entry has `at` (UTC ms) and `kind`:

| `kind` | Fields | Source |
|---|---|---|
| `event` | `event` (`DiagnosticEvent.to_dict()`, e.g. `rating_changed`, `address_changed`, `pairing_failed`, `mass_outage`, `test_failed`) | event history, only events with this device (as `event/list` with `ieee`) |
| `availability` | `state` (`online`, `offline`), `exact` | every change according to Zigbee2MQTT or ZHA, at most 14 days back; `exact` `false`: found like this after a time without observation, the change may have been earlier ([Outages](DATENMODELL.md#outages)) |
| `route_changed` | `from[]`, `to[]` (nodes as in `routing/device`), `hops_from`, `hops_to` | route changes from the stored routing state |
| `parent_changed` | `parent` (node), `previous` (node or `null` for the first known parent), `sources` | parent history as `routing/device` `parent.history`, not for routers |
| `tables_changed` | `added[]`, `removed[]` (nodes), `routes[]` (`{destination, from, to}`, nodes; only active entries whose next hop changed) | only with ZHA and only for routers and the coordinator: difference between two tables ZHA read itself; `at` = at the latest. The newest 50 per router, in `azd-networkmap.json` |
| `joined` | `parent` (node) | join or rejoin with the parent reported by the coordinator (`join_parent`) |
| `test` | `task_id`, `test` (`device_test`, `wake_test`, `network_test`, `e2e_test`), `state`, `answered`, `total`, `median_ms`, `passed` (rating by profile, `null` = not rated), `reason` (most frequent error `{code, status}`), `task_reason` | finished tests from the task history; a router test only with a row for this device |

Errors: `invalid_request` without `ieee`, for an invalid period or `limit`; `not_found` for an unknown instance or a device that neither the inventory nor the collector knows; `unavailable` while the storage is not ready.

### Push events

Via the same event channel as `diagnostic_event` (HA `azd/subscribe_events`); one subscription per page, no matter how many views show a device.

| `type` | `data` | when |
|---|---|---|
| `bridge_changed` | `{instance_id, part}` with `part` = `info`, `state`, `devices` or `groups` | one of these bridge messages has changed; a change to `bridge/groups` only reports `groups` |
| `device_changed` | `{instance_id, ieee, device}`; `device` like an entry of `device/list` | availability or diagnostic fields of a device have changed |
| `diagnostics_changed` | `{instance_id}` (`null` for a change of the global values) | diagnosis profiles or thresholds were changed ([Diagnosis profiles](#diagnosis-profiles)); open views reload `diagnostics/effective` |
| `diagnosis_updated` | `{instance_id, at, counts}`; `counts` as for `diagnostics/evaluate` | a background rating has finished ([Diagnosis engine](#diagnosis-engine)); open diagnosis views reload `diagnostics/evaluate` |

## Actions sent to Zigbee2MQTT

**What:** Commands with which AZD, via the Zigbee2MQTT bridge API, queries a device, sets the log level or restarts Zigbee2MQTT ([`management.py`](../core/src/azd_core/management.py), request layer [`bridge_requests.py`](../core/src/azd_core/bridge_requests.py)). **Why:** Diagnosis needs few interventions. AZD does not offer writing device management (rename, remove, reconfigure, re-interview, bindings, reporting, groups) or pairing, because Zigbee2MQTT offers that itself. There is no control, no readings, no settings from exposes and no firmware updates.

**Permissions and protection:**
- Every command in this section is an `action` with permission `write`; only `device/read/result` is a `query` with `read`. In HA only administrators; other users get `forbidden`, nothing is sent (test `tests/ha/test_management.py`).
- In replay mode and on a replay transport, the core refuses every command with `unavailable` ("replay: management actions are blocked") before anything is sent. Also `unavailable` without an MQTT connection, if sending fails, with `bridge/state` = `offline`, after the instance has been removed or while AZD is shutting down; likewise if an earlier request on the same path does not finish within the deadline (at most 30 s) ("busy", nothing is sent).
- The coordinator cannot be read (`invalid_request`).
- Devices are addressed by `instance_id` and `ieee`; what is sent to Z2M is always the IEEE address, never the name.

**Request layer:** Every request goes to `<base>/bridge/request/<path>` with its own `transaction` (`azd-<random>-<counter>`). A response on `<base>/bridge/response/<path>` only counts if path and transaction match an open request; foreign, late or invalid responses are discarded and counted. Writing requests run one after the other per path (or per lock key, such as `collector`); identical reading requests running at the same time are merged into one. Without a response the command reports `timeout` after the deadline: log level and restart 10 s. Counters per instance are in `system/status` under `instances[].requests` (`sent`, `answered`, `coalesced`, `timeouts`, `foreign`, `late`, `invalid`; `null` before the first request).

**Result of an action** (all except `device/read*`): `{status, error, data, elapsed_ms}` plus the fields named below.

| `status` | Meaning |
|---|---|
| `confirmed` | Z2M answered with `ok` |
| `rejected` | Z2M answered with `error`; `error` = text from Z2M (at most 500 characters) |

`data` contains only selected fields of the Z2M response (see table), never device values.

| Name | Impact | Parameters | to Z2M (`bridge/request/…`) | additionally in the result |
|---|---|---|---|---|
| `bridge/log_level` | `none` | `instance_id`, `level` (`error`, `warning`, `info`, `debug`) | `options` `{options: {advanced: {log_level}}}` | `level`; `data.restart_required` |
| `bridge/restart` | `disruptive` | `instance_id` | `restart` `{}` | – |
| `device/read` | `active` | `instance_id`, `ieee`, `wait_s` (optional, 60–900, default 600; battery devices only) | `<base>/<name>/get` per readable attribute, otherwise `<base>/<name>/set` with `{"read": …}` | job, see below |
| `device/read/cancel` | `none` | `instance_id`, `ieee` | – | job or `null` |
| `device/read/result` (`query`, `read`) | `none` | `instance_id`, `ieee` | – | last job or `null` |

What is shown afterwards comes solely from the bridge mirror: a log level only appears once Z2M has published the new `bridge/info`. After `bridge/restart`, `bridge_changed` (`part: "state"`) first reports `offline`, then `online` again.

### Read from device (`device/read`)

On click, asks the device for all attributes that Z2M reports as readable (expose access `get`; only the names). Requests are sent in blocks of 8 `get` requests 2 s apart; afterwards AZD waits up to 10 s for answers. A device message maps the keys it contains to the requested attributes; the values themselves are not read, stored or delivered. A message `Publish 'get' '<attribute>' to '<name>' failed: '…'` on `<base>/bridge/logging` marks the attribute as failed and provides the reason. **Battery devices** are asked at once too: first a ping (like the device test, preferably over the collector's query channel), after its answer all values. Many, such as thermostats, answer within one or two seconds. If the device does not answer, it is asleep: the job then waits without radio (`waiting`) and asks immediately on every unstored message of the device until it answers; `wait_s` after the first try it ends with `expired`. A deeply sleeping device cannot be woken over the radio. **Without a `/get` value** AZD reads temperature, humidity, pressure, illuminance, occupancy and battery straight from the cluster if the device has it and offers the value (`direct_readable` in `device/get`): `<base>/<name>/set` with `{"read": {"cluster", "attributes", "options"}}`, reading only and without repetitions; Zigbee2MQTT publishes the answer like a report. If there is none of that either, the ping is the whole job (`attributes.total` 0; without a collector `not_readable`). At most one job runs per device (a second call returns the running one), at most 10 in total, of which at most 5 are waiting; a further sleeping device is asked once and ends with `expired`/`wake_limit`.

Job (`device/read`, `device/read/result`, push `device_read_changed`): `instance_id`, `ieee`, `state` (`waiting`, `running`, `answered`, `failed`, `no_answer`, `expired`, `cancelled`, `not_readable`), `battery`, `requested_at`, `expires_at`, `started_at`, `finished_at`, `response_ms` (from the first send to the first device message, measured in AZD), `attributes {total, sent, answered, failed, answered_names, failed_names, unanswered_names}`, `ping` (`{ok, ms, code}` or `null`), `direct` (values read straight from the cluster), `reason` (`{code, status}` or `null`). `code`: `no_route`, `mac_no_ack`, `aps_no_ack`, `transaction_expired`, `channel_access_failure`, `unsupported_attribute`, `delivery_failed`, `timeout`, `no_answer` (no answer within the waiting time), `not_readable` (no readable attributes), `not_awake` (battery device did not wake up within `wait_s`), `wake_limit` (asleep, and `max_wake_waiting` devices are already waiting), `not_sent` (sending not possible: replay, connection gone), `not_in_inventory` (device disappeared from Z2M during the read), `internal` (unexpected error, see the log) or `other`; `status` = status code from the Z2M text, e.g. `zstack:0xcd`, otherwise `null`. The interface translates `code` into plain text. Every read is a task ([Tasks and history](#tasks-and-history)): the job carries `task_id`; before sending it waits for the instance's radio to be free. The number of waiting reads (default 5) and a minimum interval per device are set by `operations/settings` (`max_wake_waiting`, `device_read_min_interval_s`).

**Push:** `device_read_changed` `{instance_id, ieee, read}` on every state change of a job, via the same event channel as `bridge_changed`.

**Evaluated messages:** In addition to the bridge mirror, the management reads `<base>/bridge/response/*` (only matching against open transactions) and, while a read is running, `<base>/bridge/logging` (only the `get` error message above) as well as the keys of device messages of the queried device. None of this is stored.

## Z2M log

**What:** the Zigbee2MQTT log per instance ([`z2m_log.py`](../core/src/azd_core/z2m_log.py)). **Why:** During diagnosis the log shows what Z2M is doing. Pairing, pairing sessions, the temporarily raised log level and setting the HA area after pairing are not part of AZD; Zigbee2MQTT offers that itself.

**Permissions and protection:** `log/list` needs `write`, although it is a query: Z2M log lines contain MQTT payloads. Log lines are therefore never pushed (the event channel also reaches readers), but only fetched via `log/list`.

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `log/list` | `query` | `write` | `none` | `instance_id`, `after` (sequence number, default 0), `limit` (1–1000) | `{instance_id, lines: [{seq, at, level, message}], next, first, gap, log_level}`; next call with `after = next`; `gap`: lines were lost (also for an `after` from before an AZD restart; then all held lines are returned) |

**Log buffer:** the last 1,000 lines of `<base>/bridge/logging` per instance, only in memory, message at most 2,000 characters; retained lines are not taken over. None of it is written to disk, exported or logged by AZD. AZD removes device values before buffering: it replaces the payloads of `MQTT publish` to device topics and the parts `data '…'` and `payload '…'` of received Zigbee messages with `<values hidden>`; the interface shows "(device values hidden)" instead. Payloads of `<base>/bridge/…` stay readable, because they contain no device values.

## Tasks and history

**What:** Common framework for everything that takes longer or occupies the radio: tasks with state, progress, time shares and result, one radio coordination per instance, a journal and a history ([`operations/`](../core/src/azd_core/operations/)). **Why:** Reads, network map, energy scan and tests must not interfere with each other, must be traceable after a restart and keep running when the page is closed. Task types that AZD starts itself: "Read from device" (`device/read`, type `device_read`), network map, energy scan and the [active tests](#active-tests) (`device_test`, `network_test`, `wake_test`, `e2e_test`); further kinds register as their own types. A task is always started via the command of its kind, never via `task/*`.

**Task** (`task/get`, list entries, push `task_changed`): `id`, `type`, `instance_id`, `impact` (`none`, `active`, `disruptive`), `origin` (`azd` or `observed`), `target` (for `device_read` `{ieee}`, for observed entries `{}`), `state`, `created_at`, `started_at`, `finished_at`, `wait`, `progress` (`{done, total}` or `null`), `times`, `result`, `reason` (`{code, status}` or `null`); for waiting and running tasks also `queue_position` (place in the radio queue or `null`).

| `state` | Meaning |
|---|---|
| `waiting` | created, waiting; `wait.code`: `starting`, `radio_busy` (with `task_id` and `type` of the task occupying the radio), `device_asleep` (battery device; occupies no radio, with `expires_at`) |
| `running` | working; for radio-intensive kinds holds the instance's radio |
| `succeeded`, `failed`, `cancelled`, `timed_out` | finished; `reason.code` e.g. `user` (cancelled), `restart` (AZD restarted), `instance_stopped` (instance removed or reloaded), `timeout`, `internal` or an error code of the task kind (for `device_read` the codes from [Read from device](#read-from-device-deviceread)) |

**Time shares** (`times`): `total_ms` (creation to end), `queue_ms` (waiting for a free radio), `wake_ms` (waiting for a battery device to wake up), `response_ms` (first send to first answer, measured in AZD), `radio_ms` (adapter and radio according to the collector: `ROUND_TRIP_TIME` = the collector's `rtt_ms`, i.e. call to answer in zigbee-herdsman including its queue, [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md)) and `z2m_ms` = `response_ms` − `radio_ms` (path via MQTT and Zigbee2MQTT, calculated). The split is an approximation: the first collector value of the device from the first send (0.25 s tolerance for clock skew) up to 2 s after the end is assigned. `queue_ms` here is the queue of AZD's radio coordinator, not the adapter value of the same name in the collector contract. For observed entries `total_ms` is `null`. If the collector provides no value, `radio_ms` is `null` and `radio_reason` = `no_collector_data`; a collector value arriving later is filled in. Waiting times never count towards the response time.

**Radio coordination:** Per instance at most one radio-intensive task (`impact` `active` or `disruptive`) holds the radio; others wait in a queue, manually started ones before background tasks, otherwise in start order. A click on a single device (read, device test, wake-up test) goes first: router test and streamed map scan hand over the radio between two devices and continue afterwards. The energy scan and Zigbee2MQTT's own network map cannot be interrupted. Battery devices waiting to wake up occupy no radio. When the radio becomes free, the next task starts without another click. Log level, restart of Zigbee2MQTT and the collector installation do not go through the radio coordinator; they create no radio traffic to devices and are sent one after the other per path ([request layer](#actions-sent-to-zigbee2mqtt)).

**Limits** (`operations/settings`, stored in the configuration section `operations`, in HA in `azd.settings`):

| Field | Default | Range | Effect |
|---|---|---|---|
| `max_active_tasks` | 20 | 1–200 | waiting and running tasks in total; beyond that nothing is created |
| `max_wake_waiting` | 5 | 1–20 | reads and wake-up tests waiting for a wake-up at the same time, together |
| `device_read_min_interval_s` | 0 | 0–3600 | minimum interval between two reads of the same device |
| `history_limit` | 1000 | 100–10000 | entries in the history; older ones drop out |
| `max_active_reads` | 10 | 1–100 | reads (`device/read`) running or waiting at the same time |
| `device_test_queries` | 3 | 1–10 | queries per device in device, router and background tests ([Active tests](#active-tests)) |
| `test_answer_timeout_s` | 10 | 2–60 | waiting time for an answer per query |
| `network_test_min_interval_s` | 300 | 0–86400 | minimum interval between two router tests (across restarts, from the history) |
| `wake_test_max_s` | 600 | 60–1800 | maximum duration of a wake-up test; also the default waiting time of "Read from device" for battery devices |
| `wake_test_samples` | 3 | 1–10 | samples (wake-up with query) per wake-up test |
| `wake_test_max_no_answer` | 3 | 1–10 | samples without answer after which a wake-up test ends with `no_answer` |
| `offline_quiet_s` | 600 | 60–86400 | without answer and not heard passively for this long: "probably offline" |
| `background_checks` | 0 | 0–1 | background checks on (1) or off (0) |
| `background_interval_s` | 3600 | 60–86400 | interval of the background check per device (choice in the interface: 1, 6, 12, 24 hours) |
| `collector_auto_update` | 0 | 0–1 | install the shipped collector by itself when another version is installed (1) or not (0); see "Automatic collector update" |

Every task also has a maximum duration for its kind; after that it ends with `timed_out`. The starting command reports a refused task with `unavailable` (`not started: too_many_tasks`, minimum interval with the remaining time); if one is already running for the same target, it returns that one.

### Commands

All with impact `none` (they themselves send nothing to Zigbee2MQTT).

| Name | Kind | Permission | Parameters | Result |
|---|---|---|---|---|
| `task/list` | `query` | `read` | `instance_id` (optional) | `{tasks, radio, recent, recovered, types, persistent, journal_error}`: `tasks` waiting and running (running first, then by queue place); `radio` per instance `{task_id, type, since, waiting}`; `recent` the last 5 finished by AZD; `recovered` those marked as cancelled at the last start; `types` the registered task kinds as a list `{name, impact, description}` |
| `task/get` | `query` | `read` | `id` | task; `not_found` if unknown or dropped out of the history |
| `task/history` | `query` | `read` | `instance_id`, `types` (list), `only_errors` (`failed`, `cancelled`, `timed_out` or a result with failed or unanswered parts), `include_observed` (default `false`), `since` (UTC ms), `limit` (1–100, default 50), `cursor` (`next_cursor` of the previous page) | `{tasks, next_cursor, total, persistent}`, newest first; a `cursor` that is no longer valid is `invalid_request` |
| `task/cancel` | `action` | `write` | `id` | `{cancelled, task}`; `cancelled` = `false` if the task had already finished (not an error) |
| `operations/settings` | `query` | `read` | – | `{settings, limits}` |
| `operations/settings/update` | `action` | `write` | single fields from the table above | as `operations/settings`; unknown fields or values outside the range are `invalid_request`, nothing is changed then |

HA: reading for all users, `task/cancel` and changes only for administrators. In replay mode no tasks start, because the starting commands are blocked there; history and list stay readable.

**Push:** `task_changed` `{task}` on every change of state, waiting reason or progress; time shares are in the next message or in the final state (a collector value filled in later without its own message, visible via `task/get` and `task/history`).

**Observed network map:** If Zigbee2MQTT answers on `<base>/bridge/response/networkmap` to a request that did not come from AZD (e.g. from the Z2M interface), AZD creates a history entry with `origin: "observed"`, type `network_map` and `result {format, routes, nodes, links}` (only counts, no names or addresses). AZD does not see the start; `times.total_reason` = `observed_end_only`. So that no client at the broker can fill the history, at most one such response per instance and minute counts, and the history keeps at most 100 observed entries.

**Journal and restart:** Active tasks and the history are kept in `azd-operations.json` next to the database (HA `/config/azd/`), written atomically (new file, `fsync`, rename). Changes within one second share one write; on shutdown it is written immediately. On shutdown, running tasks are cancelled first and may clean up (up to 5 s); a read that was waiting for the radio sends nothing afterwards. At start, tasks that were still active at shutdown or crash are taken into the history as `cancelled` with `reason.code` = `restart` and reported in `recovered`; nothing restarts by itself. An unreadable file does not stop the core: it is set aside as `azd-operations.json.broken`, `journal_error` names the reason, and the history starts empty. A runtime without a database path (replay, tests) keeps everything in memory only (`persistent: false`); if only opening the database fails, the journal keeps working. If an HA instance is reloaded or removed, its tasks end with `reason.code` = `instance_stopped`.

## Active tests

**What:** Targeted queries to devices with response time, error code and rating by profile ([`active_tests/`](../core/src/azd_core/active_tests/)): device test (`device_test`), router test across all or selected routers (`network_test`), wake-up test for battery devices (`wake_test`), end-to-end test (`e2e_test`) and background checks. **Why:** Passive data does not show whether a device is reachable right now and how fast it answers. Every test is a task ([Tasks and history](#tasks-and-history)): it holds the instance's radio during the queries, keeps running without an open page, can be cancelled and ends up in the history.

**Query path: query channel** (`query` = `collector_read`): If the running collector reports the capability `read_requests` as `available` (in its last capability report, with a packet in the last 5 min; `channel` = `collector` in `test/status`), the device test, router test and background check ask via its query channel ([collector contract](SAMMLER_VERTRAG.md#request-channel)). Per query AZD publishes `{"id", "action": "read_zcl_version", "ieee", "timeout_ms"}` on `<base>/bridge/azd/request` with a new request ID (`timeout_ms` = `test_answer_timeout_s`); the collector reads `genBasic`/`zclVersion` of the device itself and answers on `<base>/bridge/azd/response` with the same ID. Only this answer for this device counts, not retained: device messages (also with `cache_state`), availability checks of Zigbee2MQTT, other requests of the collector, `bridge/logging` and answers with a foreign or expired ID never count. `ms` is the time from sending to the answer (MQTT and collector), `radio_ms` the run time of the read command measured by the collector (like `request_done.rtt_ms`, herdsman's queue included); `azd_ms` as above, a Zigbee2MQTT share is not shown. Errors of the read command keep their code (`timeout`, `no_route`, `mac_no_ack`, `transaction_expired`, `busy`, `other`). If the device answers with a ZCL status instead of the value (e.g. `UNSUPPORTED_ATTRIBUTE`), the radio path worked: that counts as an answer with a time. Not rated (no failure of the device) are `not_in_inventory` (Zigbee2MQTT does not know the device), `not_readable` (no endpoint), `channel_timeout` (no answer from the collector within `test_answer_timeout_s` + 5 s) and `channel_error` (collector refused, queue full, or the read command did not finish in time in zigbee-herdsman, `no_result`). After the first `channel_timeout` the run asks via the fallback for the rest: the row carries `channel_lost: true`, the result `channel_lost: true`, and every answer its own query kind (`answers[].query`). A late waiting time after the timeout does not apply, because a late answer no longer matches an open ID. The collector's read command also appears, like any other request, as `request_done` in the passive response times of the device.

**Query path: fallback** (without a collector or with a collector without `read_requests`; `channel` = `z2m_get`, `fallback: true` in every result row): A query is `<base>/<name>/get` with a readable value of the device (preferably `state`, `brightness`, `color_temp`, otherwise the first readable value from `exposes`; not readings such as power or voltage, because devices report them on their own); the answer is the next device message with this key. Limit: if the device reports on its own during the query, that counts as an answer (with `cache_state` every message carries all keys); very short times are therefore not certain. An error comes from `bridge/logging` ("Publish 'get' … failed") and is classified as in [Read from device](#read-from-device-deviceread) (`code` and `status`, e.g. `no_route` / `zstack:0xcd`); without an answer within `test_answer_timeout_s` it counts as `timeout`. After that the query stays open for up to 20 s: a late error from Zigbee2MQTT (an unreachable router is only reported after about 25 s) replaces `timeout` with its code, a late answer stays `timeout`; this way nothing lands on the next query, and the radio stays occupied that long. For devices already reported offline when a device or router test starts, this late waiting time does not apply (otherwise a dead router would cost about 90 s): they are asked once and not again without an answer, so that a late error does not hit a follow-up query; if they do answer, the test continues normally. The response time (`ms`) includes MQTT and Zigbee2MQTT; the radio time (`radio_ms`) comes from the collector's `ROUND_TRIP_TIME` and is missing without a collector. An answer from the Zigbee2MQTT cache cannot be ruled out for certain; however, Z2M asks the device on `/get`.

**Basic read for devices without a readable value** (`query` = `basic_read`, e.g. pure repeaters): `<base>/<name>/set` with exactly `{"read":{"cluster":"genBasic","attributes":["zclVersion"]}}`. This is the generic read command that zigbee-herdsman-converters gives every device definition (also generated ones for unknown devices), and the same query with which Zigbee2MQTT itself checks devices for availability; it only reads. Zigbee2MQTT does not publish the result as a device message. The answer is therefore the collector's `request_done` for this device in the query window: on success, `ms` and `radio_ms` are its run time (`azd_ms` is `null`, a Zigbee2MQTT and MQTT share is not shown), a failed `request_done` yields `timeout`, `no_route`, `mac_no_ack`, `transaction_expired` or `other`; `coordinator_timeout` (the coordinator did not accept the data request) and `busy` (coordinator overloaded) keep their code and do not count as a failure of the device. Only a request that began after sending is assigned: end minus run time at least send time − 2 s (clock skew between the Zigbee2MQTT host and AZD, `CLOCK_SKEW_MS`); a failed `request_done` (without run time) only counts if it ended after sending, otherwise the error row or `timeout` stays. An error also comes from `bridge/logging` ("Publish 'set' 'read' … failed", level `error`) with `code` and `status` as above. Because the collector sends at most every 5 s, the timeout here is `test_answer_timeout_s` + 7 s. Limit: any other request to the device that begins in the window (such as Zigbee2MQTT's availability check) counts too. The basic read only runs while the collector is active (run times in the last 15 min or a packet in the last 5 min, without `round_trips` reporting "not supported"; `collector` in `test/status`); without it only `timeout` would come back.

**Who is tested:** Device test all devices. A battery device is asked at once; if it is asleep, the test waits without radio (`wait.code` `device_asleep`, counts towards `max_wake_waiting`) and asks at the next wake-up, for at most `wake_test_max_s` (then `timed_out`, without a verdict); devices without a readable value with the basic read, without an active collector `invalid_request` with `needs_collector: …`. The wake-up test chooses its query the same way (read channel, readable value, basic read), so battery sensors without a readable value (e.g. Aqara) can be tested with the collector; it names `query` and `attribute` in `target` too. Router test: all mains-powered routers or `ieees` (1–500); routers without a readable value are asked by basic read with an active collector, otherwise they appear in the result with `needs_collector` (not rated); routers without a sign of life are asked last. With the query channel, all these devices are asked via it, also without a readable value. Wake-up test and end-to-end test still ask via `/get` (fallback path, `query` = `property`). Wake-up test only battery devices (otherwise `mains_device: …`). End-to-end test: the router with the best LQI in the coordinator's neighbour table (last network map), otherwise the first reachable router with a readable value (`e2e_target` in `test/status`).

**Procedure:** Device test and router test ask each device `device_test_queries` times (0.5 s apart, 1 s between devices). The wake-up test waits without radio (`wait.code` `device_asleep`, `wait.sample`, `wait.samples`) for a message from the device, then takes the radio and asks immediately; it repeats this `wake_test_samples` times. If the radio only becomes free after more than 3 s, the device is usually asleep again: then the test does not ask, but waits for the next wake-up. `transaction_expired` ("asleep again") does not count as a sample without answer. The test ends after `wake_test_max_no_answer` samples without answer with `failed`/`no_answer` and after `wake_test_max_s` with `timed_out`. `progress` contains `{done, total}` and, depending on the phase, `ieee`, `query`, `queries`, `since` (send time of the running query; the interface shows the running waiting time from it), `timeout_ms`, `late_ms` (late waiting time after the timeout, `0` for devices reported offline beforehand and for the query channel), for the wake-up test `phase` (`wake`, `answer`, `done`) and `expires_at`. Intermediate results are in `result` already during the run.

**Result** (`result` of the task):

| `kind` | Fields |
|---|---|
| `devices` (device and router test) | `queries`, `devices`, `tested`, `answered`, `total`, `unanswered`, `always` (devices with all answers), `median_ms`, `slowest_ms`, `failed` (devices without any answer), `no_answer_reasons` (per device without answer its most frequent error, key `code` or `code\|status` → count), `rows` |
| `wake` | `device` (row with `samples`), `samples`, `answered`, `unanswered`, `failed` |
| `e2e` | `ieee`, `ok`, `answer`, `sections` `{total_ms, radio_ms, radio_reason, z2m_mqtt_ms, mqtt_ms (always null), mqtt_reason, azd_ms}` |

In `target`, the task names `query` and `attribute` for the device test, and `basic_read` (number of routers with basic read) and `collector_read` (number of routers via the query channel) for the router test. A row (`rows[]`, `device`) has `ieee`, `attribute` (`zclVersion` for the query channel and the basic read), `query` (`collector_read`, as fallback `property` or `basic_read`; `null` if not asked), `fallback` (`false` for the query channel, `true` for the fallback, `null` without a query; missing in older results), `channel_lost` (the channel failed in this run, fallback from then on), `answers` (per query `{ok, ms, radio_ms, code, status, at, azd_ms, query}`, for the wake-up test also `woke_at`, `wake_wait_ms`, `radio_wait_ms`), `answered`, `total`, `median_ms`, `max_ms`, `reason` (most frequent error `{code, status}`), `reasons`, `offline_suspected` (`true`: without answer and not heard passively since `offline_quiet_s`; `null`: unknown), `hints` (`first_slow`: first answer clearly slower, path probably searched anew; certainty `suspected`) and `verdict` (rating via the diagnosis' `rate_test` by the device's profile; the minimum count is the number of queries of the test, not the profile's passive minimum sample count: `answers`, `failures`, `p50`, `p95`, `flags` from `slow`, `watch`, `failing`, `unreliable`, `excluded`, `passed`, `insufficient`, `limits`, `profile`). For the wake-up test `slow`/`watch` do not count (they are in `wake_only`), and `transaction_expired` is not rated as a failure. A failed end-to-end test creates the event `test_failed` (`details.test` = `e2e_test`, `reason`, `status`).

**Refusals**: start commands answer `{started, reason, task, retry_at}`. `started: false` with `reason`: `already_running` (`task` is the running test of the same target), `too_soon` (router test before `network_test_min_interval_s` has passed, `retry_at` in UTC ms; the lock applies across restarts, because it comes from the history), `wake_limit` (`max_wake_waiting` reached), `too_many_tasks`. Without a connection, with Zigbee2MQTT reported offline or in replay it is `unavailable`.

**Automatic collector update**: Off (`collector_auto_update` = 0) until someone switches it on in the collector settings. When on, AZD installs the shipped collector by itself, 30 s after it learns that another version is installed (older, newer or not comparable; state `update_available`, `newer_installed` or `unknown_version`), exactly like `collector/install` with `allow_downgrade`, including the check afterwards. Never when no collector is installed, never over a changed copy of the same version (`modified`), never while an installation runs or installing is blocked. Each shipped collector is tried at most once per instance and AZD run; a failure stays visible as the outcome of the operation.

**Background checks**: Off (`background_checks` = 0) until someone switches them on. Only mains-powered devices with a completed interview and a readable value (without a readable value only with an active collector, by basic read) whose profile allows `background` are checked. Always the one that has gone longest without a successful check first, per router at most every `background_interval_s`, between two checks at least `background_interval_s / count`, but at least 15 s (at most 4 queries per minute and instance), never in the first 45 s after connecting, never during a test or another task, 15 s pause afterwards, never during a wake-up test; always only one query, with background priority at the radio coordinator (manual tasks go first). Background checks are not tasks; their results (at most 2000 per instance) feed into `test/failures`. Results, last check per router and counters are kept in `azd-background.json` next to the database (HA `/config/azd/`), so that a restart neither forgets them nor asks all routers again right away. It is only written after a change, at the earliest 15 min after it (changes in between share one write) and on shutdown, atomically; an unreadable file is set aside as `.broken`. If an instance stops (also when its HA entry is reloaded), the results are kept; if its HA entry is deleted, they are dropped (also at the next start if it was deleted while AZD was not running). Times after the current time (the clock was ahead before the restart) are cut to now or discarded when loading; `background.load_error` names the reason if the file was set aside. Without a database path (replay, tests) only in memory (`background.persistent: false`).

### Commands

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `test/device/start` | `action` | `write` | `active` | `instance_id`, `ieee` | start response as above |
| `test/network/start` | `action` | `write` | `active` | `instance_id`, `ieees` (optional, 1–500 routers) | start response |
| `test/wake/start` | `action` | `write` | `active` | `instance_id`, `ieee` | start response |
| `test/e2e/start` | `action` | `write` | `active` | `instance_id` | start response; `invalid_request` (`no_routers: …`) if no target is known |
| `test/wake/cancel` | `action` | `write` | `none` | `instance_id`, `ieee` | `{cancelled, task_id}` |
| `test/status` | `query` | `read` | `none` | `instance_id` | `{instance_id, tasks, wake_reads, wake_slots {used, limit}, radio, last (per type), recent (5), routers, routers_offline, network_test_retry_at, e2e_target, background {enabled, interval_s, candidates, paused, checks, last, persistent, load_error}, limits, channel ("collector": query channel of the collector, otherwise "z2m_get"), collector (basic read possible), replay}`; `background.paused`: `off`, `unavailable`, `settling`, `wake_test`, `task_active`, `after_task`, `radio_busy`, `no_candidates` or `null` (checking) |
| `test/failures` | `query` | `read` | `none` | `instance_id`, `since` (UTC ms, optional) | `{instance_id, since, tasks, devices: [{ieee, codes: [{code, status, count}]}]}` from tests in the history and background checks |

All tests can also be cancelled via `task/cancel`. HA: starting and cancelling only for administrators. **Routing tables on demand** run via `network_map/scan` with `routes: true` ([Network map](#network-map)); the "Tests" page offers its own button for this. If the collector reports `table_requests`, the scan fetches the routing tables streamed via the query channel (routers without `Mgmt_Rtg` are remembered); otherwise they run as one network map request to Zigbee2MQTT: routers without `Mgmt_Rtg` are then not remembered, and Zigbee2MQTT determines the order (reachable ones first, 1 s apart).

## Collector installation from the interface

**What:** AZD installs, updates and removes the bundled collector `azd_collector.cjs` using the built-in means of Zigbee2MQTT 2.x ([`collector_install.py`](../core/src/azd_core/collector_install.py)). **Why:** Installing by hand ([SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md)) is a hurdle for many; Z2M loads extensions via MQTT without a restart.

**What is sent:** Only the collector shipped with AZD (`azd_core/bundles/azd_collector.cjs`, in the HA ZIP) under the fixed name `azd_collector.cjs`; no parameter can determine code or name. It is sent via the same request layer as the [actions sent to Zigbee2MQTT](#actions-sent-to-zigbee2mqtt) (own transaction, lock key `collector`, blocked in replay).

| Name | Kind | Permission | Impact | Parameters | to Z2M | Errors |
|---|---|---|---|---|---|---|
| `collector/install` | `action` | `write` | `none` | `instance_id`; `version` (required, must be the bundled version: the version that the confirmation dialog named); `allow_downgrade` (bool, default `false`) | `extension/save` `{name: "azd_collector.cjs", code}` | `invalid_request` for a different `version`, for `allow_downgrade` not a bool or if a newer collector or one with a non-comparable version (`unknown_version`) is installed and `allow_downgrade` is missing; `unavailable` if blocked (`blocked`, see below) or an installation is already running; `not_found` for an unknown instance |
| `collector/remove` | `action` | `write` | `none` | `instance_id` | `extension/remove` `{name: "azd_collector.cjs"}` | `invalid_request` if Z2M does not list the collector; otherwise as above |

HA: administrators only. Readers get `forbidden`, nothing is sent (generic tests in `tests/ha/test_management.py`).

**Behaviour of Zigbee2MQTT** (checked against the sources of Z2M 2.14.4, `lib/extension/externalJS.ts`, `lib/controller.ts`, and on a real Z2M container, `scripts/sammler-installation-pruefen.sh`): `extension/save` writes the file to `external_extensions`, loads it, publishes `bridge/extensions` (retained, name and code of all external extensions) and only then answers with `status: ok`; when loading an extension that is already loaded, Z2M stops the old copy. On an error Z2M answers with `status: error` and a text, e.g. "azd_collector.cjs contains invalid code: …" (the file then stays in place; Z2M renames it to `.invalid` at the next start). With `advanced.enable_external_js: false` (default `true`, only takes effect after a restart), Z2M does not answer the requests at all and publishes no `bridge/extensions`; the value is in `bridge/info` under `config.advanced`.

**Procedure and result:** The command waits until the end and returns the operation (also in `collector_install.operation`). The operation runs as its own task in the core: if the caller aborts (tab closed, WebSocket disconnected), it keeps running until its result and releases the instance afterwards.

| Field | Content |
|---|---|
| `action` | `install`, `update` (a collector was already known) or `remove` |
| `phase` | `sending` → `verifying` → `confirmed`, `failed` or `timeout` |
| `version` | version of the sent collector (`null` for `remove`) |
| `reason` | for `failed`: `z2m_rejected` (text in `error`), `code_mismatch` (the code reported in `bridge/extensions` is not byte-identical), `not_sent` (connection gone, instance removed; reason in `error`), `internal`; for `timeout`: `z2m_no_answer` (no answer within 30 s), `no_extension_list` (no `bridge/extensions`), `not_listed` (`bridge/extensions` without the collector), `still_listed` (for `remove`: still listed), `collector_silent` (no packet of a new run with the expected version and a capability report within 60 s) |
| `error` | text from Z2M (at most 500 characters) or `null` |
| `started_at`, `finished_at` | UTC ms |

`confirmed` means for `install`/`update`: Z2M answered with `ok`, `bridge/extensions` contains code with the same SHA-256 as the bundled one, and the collector has sent from a new run (new `collector.id`) with the expected version and reported its capabilities. For `remove`: `ok` and `bridge/extensions` without the collector (deadline 10 s).

**State** (`system/status`, `instances[].collector_install`):

| Field | Content |
|---|---|
| `bundle` | `{version, sha256, size}` of the bundled collector or `null` |
| `extensions_known` | whether `bridge/extensions` was received |
| `installed` | `{name, version, sha256, matches_bundle, same_code}` according to `bridge/extensions` or `null` (not installed or unknown). `same_code`: same code as the bundled collector, only the version line differs. Since 1.0.0-beta.6 another version number is not current even then: `state` is `update_available` or `newer_installed` (user decision: the panel says when the collector does not match AZD) |
| `running_version` | version from the last accepted collector packet or `null` |
| `other_copies` | names of further extensions that look like a copy of the collector (at most 8; AZD does not change them) |
| `external_js` | `advanced.enable_external_js` from `bridge/info`, `null` if not reported |
| `state` | `current`, `update_available` (installed older), `newer_installed` (installed newer; only replaceable with `allow_downgrade`), `modified` (same version, different code), `not_installed`, `unknown` (no `bridge/extensions` and no packet), `unknown_version` (not comparable; only replaceable with `allow_downgrade`), `bundle_missing`. Without `bridge/extensions` the version from the packets is compared. Versions are compared as `X.Y.Z` or `X.Y.Z-beta.N` (beta before release) |
| `blocked` | why AZD cannot install right now, otherwise `null`: `bundle_missing`, `replay` (replay runtime or replay transport), `no_connection`, `z2m_offline`, `z2m_unknown` (no `bridge/info` yet), `z2m_too_old` (Z2M 1.x), `external_js_disabled` |
| `operation` | last or running operation as above, otherwise `null` |

Code of other extensions from `bridge/extensions` is only hashed or searched for the collector's marker, never stored, logged or delivered. **Push:** `collector_install_changed` `{instance_id, operation}` on every phase change and when the collector changes in `bridge/extensions` outside an operation (installed or removed by hand, another copy).

## Pseudonymized export and capture

**What:** Pseudonymized diagnostic export ([EXPORTFORMAT.md](EXPORTFORMAT.md)) and a capture that protects the raw data of a period from retention and size clean-up ([`export/`](../core/src/azd_core/export/)). **Why:** Diagnostic data should be shareable and usable as test data sets without revealing the network or the people living there; in normal operation raw data is kept only briefly. Pseudonymization does not guarantee complete anonymity. Operated in the interface under Settings → "Export and capture".

### Commands

All with impact `none` (nothing goes to Zigbee2MQTT).

| Name | Kind | Permission | Parameters | Result |
|---|---|---|---|---|
| `export/create` | `query` | `write` | `instance_id` (required); `period` (`1h`, `24h`, `7d`, `14d`, default `24h`) **or** `from`/`to` (UTC ms, at most 35 days); `devices` (list of IEEE, default all; the coordinator is always included); `data` (subset of `network`, `devices`, `groups`, `availability`, `state`, `observations`, `statistics`, `events`, `messages`; default all); `include_presence` (default `false`); `include_switching` (default `false`: lights, plugs, mains-powered switches and blinds only as a summary without timestamps, [EXPORTFORMAT.md](EXPORTFORMAT.md#principles)); `time` (`relative` default, `absolute`); `statistics_resolution` (`auto`, `5m`, `1h`); `format` (`json` default, `gzip_base64`) | `json`: the export document; `gzip_base64`: `{file_name, media_type: "application/gzip", size, sha256, data}` (`data` Base64 of the gzip file) |
| `recording/status` | `query` | `read` | – | see below |
| `recording/start` | `action` | `write` | `duration_h` (`1..168`, default `24`); `devices` (optional, list `{instance_id, ieee}`; default all devices of all instances) | as `recording/status` |
| `recording/stop` | `action` | `write` | – | as `recording/status`; data stays protected |
| `recording/discard` | `action` | `write` | – | as `recording/status`; protection ends |
| `recording/export` | `action` | `write` | `instance_id`; `release` (default `true`); `from`/`to` and `devices` optional as part of the recording (default: the whole recording of this instance); otherwise as `export/create` without `period` | as `export/create`. Only for a stopped recording. A complete export (without `from`, `to`, `devices`, all data kinds) with `release` marks the instance in `exported`; once all instances of the recording are exported, protection ends |

**Origin:** `selection.origin` is `live` for `export/create` and `recording` for `recording/export`. **Replay:** The replay runtime refuses `recording/start`, `recording/stop`, `recording/discard` and `recording/export` on the server side with `unavailable` (like the configuration commands, `REPLAY_BLOCKED_COMMANDS` in [`replay_runner.py`](../core/src/azd_core/replay_runner.py)); a replay has no raw data of a real network to protect. `recording/status` stays readable.

Errors: `invalid_request` for invalid parameters, a selection that is too large (limits in [EXPORTFORMAT.md](EXPORTFORMAT.md#limits)), an unknown device, a running or still protected recording for `recording/start`, no recording for `stop`/`discard`/`export`, for `recording/export` of a recording that is still running, with `from`/`to`/`devices` outside the recording and for an instance without recorded devices; `not_found` for an unknown instance; `unavailable` while the storage is not ready. Exports run one after the other. **Why `write` for `export/create`:** The export changes nothing, but bundles the history of a whole network into a file that leaves the system; preview and download are therefore only available with write permission. `recording/export` also ends the protection.

### Capture

Rules:

| Topic | Rule |
|---|---|
| Scope | all instances, optionally only selected devices |
| Protected | raw observations (`at` from start to stop) of the chosen devices: retention (`raw_retention_hours`) and size clean-up do not delete them. Rollups and events keep following their retention. Raw MQTT messages (inventory, states) are not stored additionally. |
| Maximum duration | default 24 h, at most 7 days (`duration_h`) |
| Size limit | half of `max_size_mb` (500 MiB at 1 GiB), fixed at the start; if `max_size_mb` is lowered later, the smaller limit applies immediately. The space needed is estimated: number of protected raw observations (counted in the database) × average row size of the database. If `max_size_mb` is lowered below the protected amount during the 7-day protection period, the size clean-up cannot hold the limit and deletes unprotected data first (rollups, events) |
| Limit reached | checked every minute: the recording stops (`stop_reason` `duration` or `size`), per instance an event `recording_stopped` with `details.reason` is created; what was recorded stays. If the core was off beyond the planned end, the period ends at the planned end (`stopped_at = ends_at`) |
| Afterwards | protected until a complete `recording/export` of all instances (with `release`) or `recording/discard`, at most 7 days after the stop (`keep_until`); then the normal retention applies again (`last.outcome = "expired"`). Discarding does not delete immediately, but hands the data over to the retention |
| Restart | state in `azd-recording.json` next to the database (HA `/config/azd/`); it is read at start before the first clean-up. An unreadable or incomplete file does not stop the core (`load_error`); it is set aside as `azd-recording.json.broken` (not deleted) and not overwritten. The protection is then lifted, because its period is unknown. The file is written atomically (new file, `fsync`, rename), so this is only to be expected with a disk error. Without a database (fallback storage in memory) only until the restart (`persistent: false`) |
| One at a time | `recording/start` only works when no recording is running or protected |

Result of `recording/status`: `state` (`idle`, `recording`, `stopped`), `started_at`, `ends_at`, `stopped_at`, `stop_reason` (`manual`, `duration`, `size`), `keep_until`, `devices` (`null` = all, otherwise `[instance_id, ieee]` pairs), `exported` (instances with a complete export), `max_bytes`, `used_bytes` and `observations` (estimated space needed and count), `persistent`, `load_error`, `last` (`{outcome: exported|discarded|expired, started_at, stopped_at, stop_reason, released_at}` of the previous recording), `limits {default_duration_h, max_duration_h, keep_days}`.

### Command line

- Export from a recording or a database copy: `python -m azd_core.export` ([EXPORTFORMAT.md](EXPORTFORMAT.md#command-line)).

## Diagnosis profiles

Thresholds, profiles and warning exclusions per instance; structure, fields, inheritance, standard profiles, assignment and the suggestion method are described in [DATENMODELL.md](DATENMODELL.md#diagnostic-profiles). All commands have `impact = none` and send nothing to Zigbee2MQTT. Reading needs `read`, every change `write` (in HA administrator).

| Name | Kind | Permission | Parameters | Result |
|---|---|---|---|---|
| `diagnostics/config` | `query` | `read` | `instance_id` | `{instance_id, fields, warnings, global, instance, profiles, devices}`: `fields` per field `{kind, default, min, max, unit, group, origin, origin_note}`; `global`/`instance` each `{settings, effective}`; `profiles[]` (first standard and fallback profiles, then own ones by ID) each `{id, builtin, kind (standard, fallback, own), name, settings, standard_settings, standard_origins, effective, devices}` (`devices` = IEEE of the devices that effectively use the profile); `devices` = stored device entries `{ieee: {profile, settings}}` |
| `diagnostics/effective` | `query` | `read` | `instance_id`; optional `ieee` (otherwise all devices from the inventory without coordinator, collector and stored entries) | `{instance_id, devices[]}` each `{ieee, name, profile {id, mode, automatic}, settings, effective}`; `mode` = `auto`, `manual` or `none` (`id` then `null`); `automatic` = `{profile, reason, evidence}` of the automatic assignment, even if another one is chosen |
| `diagnostics/suggestions` | `query` | `read` | `instance_id`; optional `ieee` | `{instance_id, start, end, devices[], profiles[]}`; per device `{ieee, profile_id, state, reason, basis, current, suggested, out_of_range}`, `basis` = `{start, end, complete, n, min_samples, min_history_days, p50, p95, p50_class, p95_class, unanswered_share, unanswered_attempts}`; per profile (only without `ieee`) `{profile_id, state, reason, basis {devices, devices_total, n, max_p95, …}, current, suggested, out_of_range}`. Changes nothing |
| `diagnostics/global/update` | `action` | `write` | `settings` (required, replaces the global level) | `{settings, effective}` |
| `diagnostics/instance/update` | `action` | `write` | `instance_id`, `settings` (required, replaces the instance level) | `{settings, effective}` |
| `diagnostics/profile/save` | `action` | `write` | `instance_id`; `profile_id` (missing = new own profile with ID `p-<8 hex>`); `name` (required for a new profile; `""` removes the own name of a standard profile; missing = stays); `settings` (replaces the own values; missing = they stay) | profile as in `diagnostics/config` |
| `diagnostics/profile/reset` | `action` | `write` | `instance_id`, `profile_id` | profile; own values removed (standard profile: also the own name) |
| `diagnostics/profile/delete` | `action` | `write` | `instance_id`, `profile_id` (own profiles only) | `{profile_id, devices}`; the profile's devices are set to `none` afterwards (global and instance values), their own values stay |
| `diagnostics/device/save` | `action` | `write` | `instance_id`, `ieee`; `profile` (`auto`, `none` or profile ID; missing = stays); `settings` (replaces the own values; missing = they stay) | device as in `diagnostics/effective` |
| `diagnostics/device/reset` | `action` | `write` | `instance_id`, `ieee` | device; own values removed, assignment stays |
| `diagnostics/suggestion/apply` | `action` | `write` | `instance_id` and either `ieee` or `profile_id`; optional `fields` (subset of `response_ms`, `response_p95_ms`) | `{applied, device}` or `{applied, profile}`; writes the suggested values into the device or profile level |
| `diagnostics/former/import` | `action` | `write` | `instance_id`; `former` (storage file `z2m.latency` of the former project, its `data` or the object `diagnostics`); `apply` (default `false` = preview only) | `{instance_id, applied, taken: {settings, profiles, devices}, skipped: [text with path], renamed: {old: new}, profiles: [IDs]}`; takes over thresholds, profiles, assignments and exclusions into the instance, mapping see [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.md#what-is-taken-over); the preview also checks the result as a whole |

`settings` is an object with fields from [DATENMODELL.md](DATENMODELL.md#fields); `null` or `""` means "inherits" and is not stored. An effective value is `{value, source}` with `source` = `default`, `global`, `instance`, `standard_profile`, `profile` or `device`, with a coupled watch limit also `coupled_to`; `excluded_warnings` is `{value, source, inherited}`.

Errors: `invalid_request` with all findings including the field path (missing `settings` for `global/update` and `instance/update`, value outside the range, fraction in an integer field, unknown field or warning key, contradictory combination such as `watch_ms` above `response_ms`, deleting a standard profile, no suggestion to apply, `former` without a diagnostic configuration of the former project); `not_found` for an unknown instance or an unknown profile (also an own profile of another instance); `unavailable` if saving fails ("the configuration could not be saved; the previous one stays in force") or `stats/summary` is not ready for suggestions. Every change is checked in full, saved and only then applied; if something fails, the previous state is kept completely. Afterwards the push event `diagnostics_changed` follows.

## Diagnosis engine

Rating of the devices by their effective profile; categories, rules, duration, hysteresis and engine settings are described in [DATENMODELL.md](DATENMODELL.md#diagnosis-engine). Code: [`diagnosis/`](../core/src/azd_core/diagnosis/). All commands have `impact = none` and send nothing to Zigbee2MQTT.

| Name | Kind | Permission | Parameters | Result |
|---|---|---|---|---|
| `diagnostics/evaluate` | `query` | `read` | `instance_id` (required); `period` (`1h`, `24h`, `7d`, `14d`) **or** `from`/`to` (UTC ms, at most 35 days), default = engine setting `period` (24 h, ends now); optional `ieee`, `include_devices` (default `true`) | see below; recomputed on every call |
| `diagnostics/rate_test` | `query` | `read` | `instance_id`, `ieee` (required); `answers_ms` (list, at most 1000 values 0–600000), `failures` (0–100000, default 0), optional `retries` | `{instance_id, ieee, profile, answers, failures, attempts, retries, p50, p95, flags, excluded, failures_rated, passed, insufficient, limits}`; rates a test result with the device's thresholds; `passed` is `null` without any answer and without any failure |
| `diagnostics/engine` | `query` | `read` | – | `{settings, effective, fields}`: `settings` = stored deviations, `effective` per field `{value, source}` (`default` or `configured`), `fields` per field `{kind, choices, default, min, max, unit, origin, origin_note}` |
| `diagnostics/engine/update` | `action` | `write` | `settings` (object with at least one field; `null` resets to the default) | as `diagnostics/engine`; stored with the profiles, followed by `diagnostics_changed` and a new rating at the next evaluation |

Errors: `invalid_request` for an invalid period, an unknown field or a value outside the range (all findings with the field path `diagnostics.engine.<field>`), `ieee` missing for `rate_test`; `not_found` for an unknown instance or an unknown device; `unavailable` while the storage is not ready or if saving fails.

### Result `diagnostics/evaluate`

| Field | Content |
|---|---|
| `instance_id`, `ieee`, `period` | as requested |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `complete`, `gaps[]` | as for `stats/summary` |
| `live` | the period ends now (then availability and missing reports count too) |
| `generated_at` | time of the calculation |
| `counts` | number of devices per category `{critical, warning, watch, insufficient, ok}`; for an instance without the feature `response_times` additionally `limited` |
| `restart` | last restart of Zigbee2MQTT or the coordinator in the period `{at, cause}` (`z2m_online`, `coordinator_reset`) or `null`; a restart of only the collector does not count ([settling time](DATENMODELL.md#duration-hysteresis-settling-time)) |
| `before_restart` | number of devices that show their rating from before the restart during the settling time |
| `findings[]` | failed pairings in the period `{ieee, at, event_id, joined_at, left_after_s, certainty, reference}` |
| `settings` | effective engine settings |
| `devices[]` | per device, worst category first (`null` with `include_devices: false`): `ieee`, `name`, `role`, `category` (`critical`, `warning`, `watch`, `ok`, `insufficient`; `limited` instead of `ok` without the feature `response_times`, then with `answers_measurable: false`), `level` (`critical`, `warning`, `normal`), `profile {id, mode, automatic}`, `flags` (codes of the reasons from `watch` up), `notes` (codes of the hints), `reasons[]`, `excluded[]` (excluded reasons with `excluded_by`), `suppressed` (codes suppressed because of the minimum sample count or the settling time), `unrated[]` (`{aspect, reason}`, e.g. `answers`/`not_measured`), `recommendations[]` (`{code, basis, start, end}`), `evidence {n, min_samples}`, `settling` (`{since, cause, remaining_ms, samples, min_samples}` or `null`), `before_restart` (`{restart_at, cause, start, end}` if category, reasons and metrics are the rating of the period before the restart, otherwise `null`), `certainty {observed, suspected}` (codes split into fact and suspicion), `start`, `end` |
| Reason (`reasons[]`) | `code`, `exclusion`, `severity` (`critical`, `warning`, `watch`, `info`), `certainty` (`observed`, `suspected`), `cause`, `values`, `reference` (thresholds including the minimum sample count), `start`, `end`, `persistent`, `duration_ms` |

Measured (499 devices, storage in memory): 0.2–0.6 s per rating; with SQLite storage 0.11–0.16 s with 10 min of data and 1.4–1.5 s with 24 h of data (5.8 million raw rows). The engine yields the event loop every 20 devices (largest measured delay 5 ms, or 10 ms with 24 h of data).

The background rating runs every `evaluate_every_min` minutes. If the level of a device changes after hysteresis, it stores a `diagnostic_event` of type `rating_changed` (retrievable with `event/list`, push via `diagnostic_event`); after every rating the push event `diagnosis_updated` follows. Failed pairings are stored immediately as `pairing_failed`. For periods that end now, `stats/summary` additionally provides `missing_reports` per device and `network.stable_since` from the ratings.

## Routing analysis

**What:** Hops, last hop, router usage, path to the coordinator and parent per device, calculated from the collector's observations (`last_hop`, `hop_count`, `route_record`, `join_parent`, `no_route_confirm_time`) and the bridge mirror ([`routing/`](../core/src/azd_core/routing/)). Rules, source precedence and metrics are described in [DATENMODELL.md](DATENMODELL.md#routing-analysis). All commands are `query`, `read`, `impact = none`, send nothing and also work in replay. Neighbour and routing tables come from the network map (see below); without a stored table, fields that would need one are shown as `unknown` with the reason `needs_neighbor_or_routing_table`.

| Name | Parameters | Result |
|---|---|---|
| `routing/routers` | `instance_id` (required); `period` (`1h`, `24h`, `7d`, `14d`, default `24h`) **or** `from`/`to` (UTC ms, at most 35 days); no `ieee` | routers with the devices whose frames reached the coordinator via them, see below |
| `routing/device` | `instance_id`, `ieee` (required); `period` (as above, plus `2h` for the short path view) **or** `from`/`to`; without a period 24 h, with very frequent route changes automatically 2 h | path, parent, hops, last hop and history of a device, see below |
| `routing/performance` | `instance_id` (required); `period` (`1h`, `24h`, `48h`, `7d`, `14d`, default `24h`) **or** `from`/`to` (at most 14 days); no `ieee` | response time by way back, hops and route changes, see below |

Errors: `invalid_request` for an invalid period or `ieee` (for `routing/routers` any `ieee`); `not_found` for an unknown instance or a device that neither the inventory nor the routing state knows; `unavailable` while the storage is not ready.

### Result `routing/routers`

| Field | Content |
|---|---|
| `instance_id`, `period`, `requested_start`, `requested_end`, `start`, `end`, `resolution`, `complete`, `gaps[]`, `generated_at` | as for `stats/summary`; `last_used_resolution_ms` = width of the time slices `last_used` comes from (`null` for raw values) |
| `state`, `reason` | `ok`; `not_supported` (the collector's capability `hops` is `unsupported`, e.g. EmberZNet or other adapters); `no_data` (no path data in the period). Except for `ok`, all routers are shown with `null` usage and the lists without traffic, bottlenecks and critical dependencies are empty – "no data" never means "does not route" |
| `capabilities` | `{hops, route_records}` from the collector report |
| `settings` | effective limits `{dependency_min_share_pct, dependency_min_messages, dependency_max_age_h, bottleneck_pct}` |
| `routers[]` | per router with observed traffic, most dependent devices first: `ieee`, `name`, `role`, `uses` (dependent devices), `observed` (devices with at least one frame via it), `occasional`, `messages`, `last_used`, `bottleneck` (boolean), `critical_dependents`, `regularly_unpowered` (the profile says "regularly cut from power"; also for routers without traffic), `link` (mean LQI and level of the router as seen by the coordinator, only if it is heard directly itself), `response_time` (p50/p95 of its own requests), `devices[]` |
| `routers[].devices[]` | `ieee`, `name`, `share` (share of its frames with this last hop, 0–1), `count`, `total`, `last_used`, `dependency` (`dependent` or `occasional`) – a device with 70/30 appears under both routers |
| `routers[].children[]` | only with ZHA, also in `without_observed_traffic[]`: end devices that exactly one current neighbor table names as child of this router (`ieee`, `name`, `at`); a place in the network, no measured traffic |
| `without_observed_traffic[]` | routers that were never the last hop: `ieee`, `name`, `role`, `link`, `response_time`, `note` = `no_forwarded_traffic_observed` (shown as "no forwarded traffic observed", never "does not route") or `seen_only_in_route_records` (only seen as an intermediate relay in route records of the period; route records are not a measure of traffic) |
| `unresolved[]` | last hops whose NWK address could not be mapped to a device: `label` (`nwk:0x….`), `count`, `devices[]` (as `routers[].devices[]`); never attributed to a router |
| `devices_with_path_data`, `frames`, `direct_frames`, `direct_share` | reference values; `direct_share` = share of the frames the device handed over itself |
| `bottlenecks[]` | IEEE of the routers on which more than `bottleneck_pct` % of the devices with path data depend |
| `critical_dependencies[]` | `{ieee, name, role, level, router, router_name}`: the device depends on exactly one router and no alternative was observed (no other last hop, no other last relay in route records). `level` `finding` for routers and devices of unknown role; for end devices (`role` `end_device`) only `hint`, because an end device normally has exactly one parent (decision of 2026-12-23). `routers[].critical_dependents` counts only findings, `critical_hints` the hints |
| `relay_cleaning` | counters of the route record clean-up per instance, stored in `azd-routing.json` (survives restarts): `route_records`, `route_records_cleaned`, `coordinator_removed`, `duplicates_removed`, `devices_not_kept` |
| `provenance` | `["coordinator"]`: all values are the coordinator's view |

### Result `routing/device`

| Field | Content |
|---|---|
| `instance_id`, `ieee`, `name`, `role`, `generated_at`, `live`, `period`, period fields | as above; `auto_period` = `{reason: "frequent_route_changes", changes, window_ms, short_view_changes}` if it was shortened to 2 h automatically, otherwise `null` |
| `capabilities` | `{hops, route_records, join_parent}` |
| `hops` | `state` (`ok`, `no_data`, `not_supported`) with `reason`, `value` (hops of the last frame), `source` (`direct` = heard directly, `route` = estimate confirmed by route records, `estimated` = from an assumed start radius), `estimated`, `provenance` (`derived`/`estimated`), `observed_at`, `distribution[]` (`{hops, count, direct, estimated}`), `mode`, `n`, `basis` (`direct`, `route`, `assumed`), `votes` (`{agree, differ}`), `route_record_hops`, `table_hops` (`not_supported`, `no_coordinator_table_source`; the coordinator table is never mixed in) |
| `last_hop` | `state`, `latest {value, name, observed_at, age_ms}`, `total`, `shares[]` (`{value, kind, name, count, share}`, largest share first; `kind` `self`, `relay`, `unresolved`), `provenance` |
| `route` | last known route record (stays until the next one, also across restarts) or `null`: `relays[]` (nodes, device first), `hops`, `observed_at`, `first_seen`, `age_ms`, `records`, `complete`, `source` `route_record`, `direction` `device_to_coordinator`, `reliability` (`confirmed` or `possibly_stale`), `stale_reason` (`later_last_hop_differs`) |
| `parent` | `applicable` (`false` for routers), `value` (IEEE, `coordinator` or `null`), `node`, `source` (`route_record`, `join`, `last_hop`, `neighbor_table`), `observed_at`, `age_ms`, `reliability` (`confirmed`, `possibly_stale`, `contradictory`, `unknown`, `suspected`), `certainty` (`observed`, `suspected` or `null` without a value), `suspected_reason` (only for `suspected`: `last_hop_estimated_two_hops` – without another source, the last frame came via exactly one relay according to the estimated hop count; this relay is the suspected parent, never a fact, decision of 2026-12-23), `claims[]`, `conflicts[]` (each `{value, source, rank, observed_at, reporter, estimated}`), `child_entries` (`unknown` with `needs_neighbor_or_routing_table` without tables, otherwise `not_reported` or `ok` with `entries[]` of the routers that report the device as a child), `history[]` (`{parent, source, sources, from, last, node}`, newest first), `role_unknown` (role not in the inventory), `hint` `{code: "parent_unknown", last_heard}` if unknown |
| `path` | `kind` (`route_record`, `last_hop`, `unknown`), `route_superseded` (`true` if the clear majority (> 50 %) of later frames had a different last hop than the last route; then the path follows the frames and the route only appears under `route`), `coordinator_ieee`, `direction` `device_to_coordinator`, `reverse` `presumed_reverse` (return path presumed), `nodes[]` (`{id, ieee, name, kind, role}`; `kind` `device`, `router`, `relay`, `coordinator`, `unresolved`), `last_hop_share`, `segments[]` |
| `path.segments[]` | `from`, `to`, `from_node`, `to_node`, `source`, `observed_at`, `age_ms`, `direction`, `reliability` (as for the parent; `suspected` for the segment device → last hop if only the estimated hop count yields it), `claims[]`, `conflicts[]`, `unknown` (segment without data, e.g. "unknown (3 hops)"; `unknown_hops` = hops of this segment, with 4 hops to the coordinator 3 up to the last relay; `null` if the number is unknown or contradicts the hop count, e.g. join parent and a different last hop at 2 hops), `estimated`, `link` (link quality: from the newest neighbour tables `source: "neighbor_table"` with `lqi` = weaker direction, `by` = value per reporting side, `observed_at`, `age_ms`; for the last segment from the coordinator's view `source: "coordinator"` with `n`, only if all frames of the sender came directly – otherwise a known table value stays; without a value `unknown` with a reason, among others `needs_neighbor_or_routing_table`, `not_reported`, `not_measured`; both directions separately in `forward` (the next node hears this one) and `backward` (this node hears the next one), each with `lqi`, `level`, `source`, `provenance` and `n` or `observed_at`/`age_ms`, `null` if unknown; the coordinator's view replaces only `forward`) – never invented intermediate stations |
| `history` | `chains[]` (`{relays, nodes, hops, first, last, duration_ms, records, periods, frames, frames_matching, share, rare, current, spans[], record_times[]}`; `spans` = periods `{start, end}` in which the chain applied, `record_times` = times of its route records, each at most the newest 200; `current` = chain at the end of the period), `rare_count`, `covered_ms`, `unknown_before` (ms from the start of the period to the first known chain; `null` without a chain), `last_hops[]` (`{value, node, count, first, last, minutes[]}` per last hop with the minutes in which frames arrived, at most the newest 200 – the rows of the view without a route record), `stripe[]` (`{state, start, end}` with `match`, `deviates`, `no_route`, `no_data`), `minutes_with_frames`, `minutes_deviating`, `deviating_pct`, `banner` (more than 20 % of the minutes deviate), `changes[]` (`{at, from, to, hops_from, hops_to}`, newest first, at most 50), `complete`, `raw_from` |
| `route_searches` | `{count, provenance, source}`: confirmations with `NWK_NO_ROUTE` for requests to this device |
| `relay_cleaning` | as for `routing/routers` |

### Result `routing/performance`

Rules of the assignment: [DATENMODELL.md](DATENMODELL.md#response-time-by-way-back). All timings have the form `{n, p50, p95}` in ms; `p50` and `p95` are `null` below `settings.min_answers` answers.

| Field | Content |
|---|---|
| `instance_id`, `period`, `start`, `end`, `generated_at`, `complete`, `gaps[]` | as above; gaps of the stored values |
| `basis` | `raw`: from single answers (up to 48 hours); `hourly`: from hourly counts per way, median and p95 at most 5 % off |
| `state`, `reason` | `ok`; `not_supported` (capability `hops` of the collector `unsupported`, e.g. EmberZNet); `no_data` (no answer with a last hop). Response time and route discoveries are given even then |
| `response_time` | all answers in the period |
| `answers` | `{total, with_last_hop, devices}`: answers, those with a known way back, devices with answers |
| `devices[]` | devices with at least two comparable ways back, largest gain first: `ieee`, `name`, `ways[]` (`{last_hop, share, n, p50, p95}`, most used first), `comparison` `{result, last_hop, gain_ms}` with `result` `other_is_faster`, `about_equal` or `usual_is_fastest` |
| `devices_single_way`, `devices_too_few` | devices with exactly one way back; devices with too few answers for a comparison |
| `hops[]` | `{hops, estimated, n, p50, p95}` |
| `last_hops[]` | `{last_hop, devices, n, p50, p95}` over all devices; no comparison of the routers, because different devices use each of them |
| `changes` | `{count, devices, timed_from, timed, items[]}`: all changes, devices concerned, start of the comparisons (at most the last 48 hours), those with a comparison; `items` (`{at, ieee, name, from, to, before_ms, after_ms}`) the newest 20 with a comparison |
| `route_searches` | `{count, unpowered, devices[]}` with `{ieee, name, count, silent, regularly_unpowered, last}`: confirms with `NWK_NO_ROUTE`; `silent` of them in times without a sign of life (15 min or more), `unpowered` their sum for devices with `regularly_unpowered`; searches the firmware does not report are missing |

`last_hop`, `from` and `to` are nodes as in `routing/device`; `kind` `direct` means heard directly.

The diagnosis engine uses the same values: `route_unstable`, `route_flapping`, `path_varies`, `slow_route`, `behind_weak_relay` and `far` only from measured hops ([DATENMODELL.md](DATENMODELL.md#reasons)).

## Network map

**What:** Topology of an instance from neighbour and routing tables, routing paths and the bridge mirror, with a stable layout computed on the server ([`networkmap/`](../core/src/azd_core/networkmap/)). The core decides the link kind, LQI level, "weak" and positions; the interface and the Lovelace card only draw. **Why:** The map should show the whole network understandably and distinguish observed, possible, former and unknown links; devices without a current link entry do not count as failed. Rules, storage and limits in [DATENMODELL.md](DATENMODELL.md#network-map).

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `network_map/get` | `query` | `read` | `none` | `instance_id`; `neighbors` (1–20 or `"all"`, default 3: strongest neighbour links per router) | map, see below; never sends anything, also readable in replay |
| `network_map/scan` | `action` | `write` | `active` | `instance_id`; `routes` (default `false`: also read the routing tables, about 6 instead of 2 min with 50 routers); `skip_offline` (only with the collector channel); `ieee` (single router, only with the collector channel) | `{started: true, task, mode}` or `{started: false, reason: "already_running", task: {id, …}, mode}` (a second tab does not start a second scan; at most one map scan runs per instance, also no single router next to a whole scan) |
| `network_map/layout/move` | `action` | `write` | `none` | `instance_id`, `ieee`, `x`, `y` (±100000), `pinned` (default `true`) | `{ieee, x, y, pinned}` |
| `network_map/layout/settle` | `action` | `write` | `none` | `instance_id`, `positions[]` (each `{ieee, x, y}`, ±100000, at most 5000); `layout_version` (state the rest position belongs to) | `{stored, stale}`: rest position of the map's force model in one call; pinned nodes and devices outside the inventory are skipped, an invalid entry rejects the whole call; a rest position from before the last "Re-arrange" (or the re-arrangement after the first answered table) is discarded (`stale: true`); `layout_version` only increases on a change, followed by a push |
| `network_map/layout/reset` | `action` | `write` | `none` | `instance_id`; `keep_pinned` (default `true`) | "Re-arrange" only on request |
| `network_map/unsupported/reset` | `action` | `write` | `none` | `instance_id` | `{forgotten}`: remembered routers without `Mgmt_Rtg` are asked again |

The scan is a task of type `network_map` (key `network_map:<instance>`, for a single router `network_map:<instance>:<ieee>`; a single-router scan changes neither the scan summary nor the lock time): it appears in "Tasks" and "History", waits for other radio operations, keeps running without an open page and is ended with `task/cancel` (`id`); answers received so far stay. Errors: `forbidden` without `write`; `unavailable` in replay, without an MQTT connection, with Zigbee2MQTT offline, within the lock time (`too_soon: … in N s`, `operations.map_scan_min_interval_s`, default 600 s) for a single router without the collector channel and for the same single router within 30 s after the end of its last single query (`too_soon_router: … in N s`); `invalid_request` for an end device (`end_device: …`, immediately instead of after a timeout); `not_found` for an unknown instance or device.

**Query channel:** If the running collector reports `table_requests` = `available` (same rule as `read_requests`: packet in the last 5 min, report not older than the one for `frames`), AZD asks via its [table requests](SAMMLER_VERTRAG.md#table-queries) streamed router by router (`mode: "streamed"`): progress `done`/`total` increases per router, `current` names the running query, and every table appears immediately. This is checked on every `network_map/get` and scan start; a running scan keeps its path. Without it, AZD uses the Z2M map `bridge/request/networkmap` (`{"type": "raw", "routes": …}`) as a fallback with the same map structure and shows `mode: "not_streamed"`; the response may be up to 16 MiB. A Z2M map requested by others (`bridge/response/networkmap`, not from AZD) is taken over as `z2m_observed`.

### Result `network_map/get`

| Field | Content |
|---|---|
| `instance_id`, `generated_at`, `coordinator`, `layout_version` | header; `layout_version` increases with every layout change (dragging, stored rest position, "Re-arrange") |
| `nodes[]` | `ieee`, `name`, `role` (`coordinator`, `router`, `end_device`, `unknown`), `manufacturer`, `model`, `x`, `y`, `pinned`, `settled` (the position is a stored rest position or set by hand; otherwise a start value from which the map settles), `zone` (`map`; `offline` = offline router without a known position, not stored), `availability`, `last_seen` (ms), `area` (HA registry only), `parent` (`{value, reliability, source, observed_at}` as in `routing/device`, including `possibly_stale` for a route record a later frame contradicts; unlike there an estimated hop count never names the parent, because the map does not read the raw values of the period per device), `unattached` (`no_parent`, `no_connection` or `null`: end device without a parent or without any link – not failed), `path` (`{kind, nodes[], observed_at, gap, estimated, reliability}`; `gap` = `{after, before, hops}` for unknown intermediate stations, with three or more hops without an intermediate line), `neighbor_state` (`reported`, `not_reported`, `no_scan`), `table` (the router's own table: `status`, `reason`, `at`, `age_ms`, `source`, `neighbors`, `routes_status`, `routes_at`, `active_routes`, `last_query` – `{status: failed|offline_skipped, reason}` if the last query failed or was skipped; the table is then the one of the previous scan with its time `at`), `rtg_unsupported`, `faded` (pale during a running scan) |
| `edges[]` | `id` (`a\|b`, sorted), `a`, `b`, `kind` (`observed` route record/last hop, `possible` neighbour table, `historical` former route of the last 24 h, `unknown` path with unknown hops), `sources[]`, `lqi` (smallest measured value, `null` = not measured, never 0), `lqi_by` (per reporting side), `measured`, `level` (`weak` < 50, `medium` < 100, `good` < 150, `strong`), `weak` (LQI below the smaller `min_lqi` of the profiles of both ends), `weak_below`, `lqi_at`, `observed_at`, `age_ms`, `lqi_age_ms`, `relationship`, `reliability`, `estimated`, `rank` (place among the router's neighbours), `faded` |
| `edge_counts` | counters per `kind` of the delivered edges (legend) |
| `top_neighbors` | effective number of neighbours (`null` = all) |
| `scan` | running: `{running: true, task_id, source, mode, routes, started_at, state, done, total, current {ieee, query (lqi, rtg, z2m_networkmap), page, attempt, since, timeout_ms}, last_answer {ieee, at}}`; otherwise the last scan `{running: false, task_id, source, mode, routes, started_at, finished_at, state (succeeded, failed, cancelled, interrupted, timed_out), routers, answered, failed, reason}` or `null` |
| `next_scan_at`, `min_interval_s` | end of the lock time (ms) or `null` |
| `channel` | `{streamed, reason}` (`no_query_channel` without the collector channel) |
| `scan_estimate` | `{routers, max_s, max_routes_s}`: number of devices a scan would ask (routers and coordinator, as `total` in the progress), and the scan's waiting limit in s without or with routes (the same limit as in the scan, without waiting for the radio) |
| `tables` | `{count, newest_at, oldest_at}` |
| `audit` | counters of the last normalization (`links`, `links_used`, `dropped_invalid`, `dropped_unknown_owner`, `dropped_self`, `dropped_relationship`, `dropped_over_limit`, `lqi_missing`, `routes`, `routes_dropped`) |
| `rtg_unsupported` | number of remembered routers without `Mgmt_Rtg` |
| `last_seen_unit` | always `ms` |
| `provenance` | origin of the values |

**Course of the streamed scan:** one router after the other, with a 1 s pause before each. A router that does not answer the first question gets another turn after the other reachable routers (after 5 s at the earliest), so it does not hold up the map; offline routers come last with one try. A single router (`ieee`) goes before a running router test.

**Push:** `network_map_changed` `{instance_id, reason, at}` (`reason`: `scan`, `query`, `table`, `observed`, `layout`, `unsupported`); the interface then rereads `network_map/get` in a bundle (500 ms), likewise after `diagnosis_updated` and `diagnostics_changed` (a profile change recolours lines).

**Lovelace card (HA only):** `custom:azd-network-map-card` with `instance_id` (default the first instance), `neighbors`, `height` (200–1200 px), `title`. It only reads `system/status` (if no instance is given) and `network_map/get`, triggers no scan and ends its subscription when removed.

## Energy scan and channel analysis

**What:** AZD stops Zigbee2MQTT via an explicitly set up management interface, measures the received energy of channels 11–26 with the coordinator, stores the measurement and starts Zigbee2MQTT again ([`energy_scan/`](../core/src/azd_core/energy_scan/)). **Why:** The scan needs exclusive access to the coordinator; without its own, set-up interface AZD must not stop anything. Measuring is only possible with Z-Stack coordinators (MT protocol via TCP or serial). There are no scheduled scans and no HA action; a channel change never happens.

**Availability** (`energy_scan/status`, per instance `state` and `reason`): `available`; `unavailable` with `replay`, `not_set_up` (no interface set up), `way_not_offered` (the set-up way does not exist in this installation, other ways do), `no_bridge_info` (no `bridge/info` yet), `coordinator_address_unknown` (neither in the setup nor in `bridge/info` `config.serial.port`), `coordinator_not_accessible` (device path not readable and writable for AZD), `intervention_open` (Zigbee2MQTT of an earlier scan is not back yet); `unsupported` with `no_way` (the installation offers no way at all, e.g. HA without Supervisor) or `coordinator_not_zstack`. The passive diagnosis keeps running unchanged in any case.

**Ways**: `ha_supervisor` (only HA with Supervisor; add-on by slug, stop/start via the Supervisor). `status.ways` names the ways of the running installation. The way `docker` (container via a Docker socket proxy) went away together with the standalone mode.

### Commands

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `energy_scan/status` | `query` | `read` | `none` | `instance_id` (optional) | `{instances, ways, persistent}`; per instance `instance_id`, `state`, `reason`, `setup` (`{service {kind, target}, coordinator}` or `null`), `coordinator {type, channel, address, address_source}`, `running_task` (ID or `null`), `last_interruption_ms` (last measured duration without Zigbee2MQTT), `attention` (see below), `foreign_operation` (`{operation, expires_at}` of another installation or `null`), `scans` (count) |
| `energy_scan/list` | `query` | `read` | `none` | `instance_id` | `{scans, max_scans, over_limit, recommendation, channels, wifi_overlap, unit}`; `scans` newest first, per scan also `quietest` (up to three channels with the lowest value) |
| `energy_scan/compare` | `query` | `read` | `none` | `a`, `b` (scan IDs of the same instance) | `{a, b, unit: "percentage_points", rows}`; `rows` per channel with a value in both scans `{channel, a, b, diff}` (`diff` = `a` − `b`), largest amount first |
| `energy_scan/settings` | `query` | `read` | `none` | – | `{settings, instances, limits, ways, candidates}`; `candidates.ha_supervisor` = add-ons whose slug or name mentions Zigbee2MQTT (`{target, name, state}`) |
| `energy_scan/start` | `action` | `write` | `disruptive` | `instance_id`, `confirm: true` (required), `name` (optional, up to 80 characters) | `{started, task}`; task of type `energy_scan` |
| `energy_scan/rename` | `action` | `write` | `none` | `id`, `name` (text or `null`) | the scan |
| `energy_scan/delete` | `action` | `write` | `none` | `id` | `{deleted}` |
| `energy_scan/settings/update` | `action` | `write` | `none` | fields from the table below; `instances: {<instance_id>: setup or null}` | as `energy_scan/settings` |

Setup of an instance: `{"service": {"kind": "ha_supervisor", "addon": "<slug>"}, "coordinator": null}`. `coordinator` is `tcp://host:port`, `socket://host:port`, `/dev/...` or `null` (then from `bridge/info`). A serial path only works if AZD may open the device itself (Z2M is stopped during the scan). There are no hard-coded add-on IDs, hosts or addresses.

**Start refused** (nothing is stopped): `invalid_request` without `confirm: true` or with a name that is too long; `unavailable` if the feature is not available, there is no live MQTT connection, another installation has set a valid marker, an intervention is still open or more than `max_scans` scans are stored; `not_found` for an unknown instance. If a scan of the instance is already running, the command refuses with `unavailable` (`not started: already_running`). HA administrators only need `confirm: true`; the interface asks beforehand with its own dialog.

**Procedure** (`progress.stage` of the task): `checking` (read the service state) → write the journal (original state, planned change, `fsync`) and set the marker → `stopping` (stop, wait for `bridge/state` `offline` or a stopped service) → `scanning` (`sweep`, `sweeps`: runs of `ZDO_MGMT_NWK_UPDATE_REQ`, mean per channel) → `saving` → `restarting` (start, wait for `bridge/state` `online`). If Zigbee2MQTT was already stopped, AZD does not start it. If the stop fails, AZD waits up to `stop_timeout_s` in case the service stops after all, and then starts it again; if the state cannot be read, the intervention stays open (`attention`). When AZD shuts down, a start already sent is still awaited for up to 60 s. Zigbee2MQTT is started again after success, error, timeout and cancellation; the scan occupies the instance's radio (`impact` `disruptive`) and has a maximum duration derived from the time limits below.

**Result of the task:** `result {scan_id, stopped_by_azd, z2m_restored, offline_ms}`. `reason.code`: `service_failed` (stop/start failed, `status` = message), `service_state_unknown`, `coordinator_failed` (`status` = `connect_failed`, `connection_lost`, `no_answer`, `start_failed`, `formation_failure`, `start_timeout`, `scan_refused`, `scan_timeout`, `scan_failed`, `bad_answer`), `z2m_not_back` (measurement stored, but Zigbee2MQTT did not come back; `status` = `start_z2m_manually`). If the coordinator reports `NetworkRestored`, that counts as success; a failed or cancelled scan is not stored and only appears in the history.

**Scan** (entry of `energy_scan/list`): `id`, `instance_id`, `name`, `at`, `local_hour` (local time, HA time zone or server), `channel` (operating channel), `coordinator_type`, `values` (`"11"`…`"26"` → relative energy 0–100 % with one decimal; `null` = not measured, never 0), `sweeps`, `duration_exp`, `network`, `task_id`, `offline_ms`, `z2m_restored`.

**Recommendation** (`recommendation`): `state` = `insufficient` as long as there are fewer than `recommend_min_scans` scans or fewer than `recommend_min_windows` time-of-day windows (`day_windows` windows of equal length); otherwise `available` with `channels` (up to three: lowest maximum across all scans, then mean; channels missing in a scan do not count) and `basis {from, to, method}`. Always included: `scans`, `required_scans`, `windows`, `required_windows`, `automatic_change: false`.

**Settings** (section `energy_scan` of the configuration model; HA `azd.settings`):

| Field | Default | Range | Effect |
|---|---|---|---|
| `max_scans` | 50 | 5–500 | stored scans per instance; with the next one the oldest unnamed one drops out; if all older ones are named, the new one stays anyway (N+1, `over_limit`), and no further scan starts until a scan is deleted or its name removed |
| `recommend_min_scans` | 3 | 2–50 | scans for a recommendation |
| `recommend_min_windows` | 2 | 1–24 | different time-of-day windows for a recommendation |
| `day_windows` | 4 | 1–24, divides 24 | windows per day (4 = 6 h each) |
| `stop_timeout_s`, `radio_timeout_s`, `restart_timeout_s` | 30, 120, 120 | 5–300, 10–600, 10–900 | waiting times for stop, coordinator, restart |
| `duration_exp`, `sweeps` | 4, 3 | 0–5, 1–10 | measuring duration per channel (exponent as defined by Zigbee) and runs |
| `instances` | `{}` | – | setup per instance (see above) |

**Notice on problems** (`attention`): `{code, error, manual_steps, service, since}` with `code` = `restart_failed` (Zigbee2MQTT did not come back) or `waiting_for_access` (after a restart the way is missing, e.g. Supervisor not ready yet). If Zigbee2MQTT then reports `online` (also after a start by hand), the notice disappears.

**Journal and recovery**: `azd-energy-scan.json` next to the database (HA `/config/azd/`) holds the installation ID, scans, open interventions and the last interruption duration; written atomically, an unreadable file is set aside as `.broken`. If an intervention is open at start (crash, HA restart, reload of the entry), AZD starts Zigbee2MQTT again as soon as the way is available – unless it was already stopped before. Without a database path (replay, tests) everything stays in memory (`persistent: false`).

**Marker**: During the intervention, the retained `<base_topic>/bridge/azd/operation` `{installation, operation, task_id, since, expires_at}` is on the broker. Another AZD installation does not start a scan on this network meanwhile; an expired marker does not block, and the installation that set it removes it at its next start. Limitation: AZD does not see installations on different brokers or without this marker (e.g. older AZD versions).

**Event:** After the intervention AZD stores a diagnostic event `planned_interruption` (`details {operation, task_id, from, to, duration_ms, restored, recovered}`), not an outage and not a network disturbance; it is not exported.

**Push:** `energy_scan_changed` `{instance_id}` on a new, renamed or deleted scan, start and end, new bridge information and changed setup; plus `task_changed` for the task.

## Infrastructure and coordinator

**What:** Rules for problems of the infrastructure instead of single devices, the self-diagnosis per instance and of the core, the path from radio to Home Assistant and the coordinator details ([`infrastructure/`](../core/src/azd_core/infrastructure/)). **Why:** A hanging coordinator, a mass outage or disturbed data capture must not appear as many device failures. Thresholds, events and rating during a disturbance: [DATENMODELL.md](DATENMODELL.md#infrastructure). AZD sends nothing for this on its own; only the two checks below send a request to Zigbee2MQTT on demand.

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `infrastructure/path` | `query` | `read` | `none` | `instance_id` | `{instance_id, generated_at, window_ms, segments, flags, flag_values, flag_reference, incidents}`, see below |
| `coordinator/info` | `query` | `read` | `none` | `instance_id` | network and coordinator details from `bridge/info`, see below; missing details are `null` (interface: "unknown") |
| `bridge/health` | `query` | `write` | `none` | `instance_id` | `{instance_id, received_at, stale, stale_after_ms, health}`; `health` = allow list of `bridge/health` (`healthy`, `process {uptime_s, memory_percent}`, `os {load_average, memory_percent}`, `mqtt {connected, queued, received, published}`, `devices` per IEEE `{messages, messages_per_sec, leave_count, network_address_changes}`) or `null`. `write`, because the raw counters are tied to IEEE addresses; `stale` if Zigbee2MQTT has not renewed it for longer than `health_stale_min` |
| `coordinator/check/result` | `query` | `read` | `none` | `instance_id` | last result of `coordinator/check` or `null` |
| `infrastructure/settings` | `query` | `read` | `none` | – | `{settings, effective, fields}` as `diagnostics/engine`; `fields` per threshold `{kind, default, min, max, unit, origin, origin_note}` |
| `infrastructure/settings/update` | `action` | `write` | `none` | `settings` (object; `null` = default) | as `infrastructure/settings`; stored under `diagnostics.infrastructure` with the profiles |
| `bridge/health_check` | `action` | `write` | `passive` | `instance_id` | `{reachable, healthy, reason, error, elapsed_ms, timeout_s, checked_at}`. Without an answer within `health_check_timeout_s` the bridge counts as unreachable (`reachable: false`, `reason: "no_answer"`), regardless of `healthy`; then an event `test_failed` follows |
| `coordinator/check` | `action` | `write` | `active` | `instance_id` | starts the task `coordinator_check` (`task/get`); progress in seconds against the measured 43 s (`estimated`), deadline `coordinator_check_timeout_s`. Result: `healthy` (empty list), `missing_routers` (`[{ieee, name}]`), `timeout`, `read_failed` or `unavailable` (Zigbee2MQTT gone during the check; task `failed`, `missing_routers: null`, never an empty success message), on failure event `test_failed` |

Errors: `invalid_request` without a valid `instance_id`, for an unknown or invalid threshold; `not_found` for an unknown instance; `forbidden` without `write`; `unavailable` for the two checks in replay, without a connection or with Zigbee2MQTT offline, for `coordinator/check` also if the task may not start.

**`segments[]`** in path order, each `{segment, state, reason, n, p50, p95, provenance, method, observed_at, oldest_at, window_ms}`: `radio` (measured, timer of the request in the collector), `coordinator_queue` (measured, queue), `z2m` (measured, processing up to publishing), `mqtt` (estimated: receipt minus send time of the packet, less the smallest value of the last hour), `azd` (measured, processing in the core), `ha` (`not_measured`). `state`: `ok`, `no_data`, `not_measured` or `disturbed` with `reason` (`mqtt_disconnected`, `z2m_offline`). Window: `flags_window_min`. At most 60 min are stored, under high load at least 20 min (sample with minimum and maximum per minute); `oldest_at` is the oldest value still present, i.e. the actual start of the coverage if it lies after the start of the window.

**`flags`**: `bridge_late`, `bridge_busy`, `mqtt_slow`; they concern the whole network, never a device. `flag_values` names the compared values; the event loop delay (`loop_lag`) and the MQTT transit time are estimated (`estimated: true`). `flag_reference` = thresholds.

**`incidents[]`**: open infrastructure problems `{kind, type, certainty, since, correlation_id, devices, details}`; `kind` = `capture_disturbed`, `z2m_offline`, `coordinator_unresponsive`, `mass_outage`, `host_transport`.

**`coordinator/info`**: `received_at`, `z2m_version`, `herdsman_version`, `coordinator {type, ieee, firmware_revision, firmware_release, product, transport_rev, ezsp_version}`, `network {channel, pan_id, extended_pan_id}`, `mode {adapter, connection}` (`serial`, `tcp` or `null`), `zerostack` (`confirmed` or `not_zerostack` after the check `zerostack/check`, otherwise only a hint: `suspected` from `majorrel` below 2 (TI's Z-Stack reports 2.6 or 2.7, ZeroStack its own 1.x) or from the type text, otherwise `null`), `zerostack_telemetry` (as `zerostack/status`, see [ZeroStack](#zerostack-coordinator-telemetry)), `bridge_state`, `state {state, reason, type, firmware_revision, last_frame_at}` (`ok` = radio traffic observed, `unresponsive`, `unknown`; `last_frame_at` = time of the last radio frame or `null`), `health {received_at, stale, stale_after_ms}`, `health_check`, `coordinator_check`, `host_card` (see below). Only this allow list is read: the network key (`config.advanced.network_key`) and the port or address of the adapter are never read and appear neither in the API, the log nor the export.

**`host_card`** (HA only): coordinator board from HA entities, `{state, reason, values}`. `state`: `unsupported` (runtime without such entities, e.g. replay; `reason: "platform"`), `not_configured` (no entity assigned), `unavailable` (`reason: "read_failed"`) or `available`. `values[]` in a fixed order, each `{role, name, kind, value, unit, available, provenance: "host_entity", observed_at}`; `role` = `connection_mode`, `uptime` (`kind: "duration"`, seconds), `firmware`, `firmware_update` (`kind: "update"`, `value {available, installed, latest}`), `board_temperature` (`kind: "number"`, unit °C, °F or K); a `binary_sensor` (only `connection_mode`) has `kind: "binary"`, `value` `true`/`false` and also `device_class`; the interface shows it translated (for `connectivity` "connected"/"disconnected"), never `on`/`off`. Without a usable state, `value` is `null` and `available` is `false`, never 0. The assignment is made in the options of the integration entry (choose a device, AZD suggests entities based on their metadata, no fixed entity IDs) and is stored with the ID of the entity registry entry, so that renaming the entity does not break it (entity IDs stored earlier are converted when loading); only `sensor`, `binary_sensor` and `update` can be assigned, never switches. The board temperature is never suggested; it only appears after an explicit choice. Only the state, the entity's display name (`name`), unit, device class and, for `update`, `installed_version`/`latest_version` are read; a change of other attributes does not trigger `infrastructure_updated`. If an assigned entity changes, `infrastructure_updated` follows.

**Push:** `infrastructure_updated {instance_id, at}` after every change of disturbances, hints or check results and on every new `bridge/health`; the events themselves arrive like all others via `diagnostic_event`.

## ZeroStack: coordinator telemetry

**What:** Additional measurements directly from a coordinator with ZeroStack firmware (Z-Stack with extensions, origin see [NOTICE](../NOTICE)): retries and signal at the first radio hop per device (extended `AF_DATA_CONFIRM`), the coordinator's device table and discarded duplicates ([`zerostack/`](../core/src/azd_core/zerostack/)). **Why:** Only the coordinator itself sees these values. **Opt-in:** Without a click AZD sends nothing new to the coordinator. The check is a single `SYS_PING` via the queue of zigbee-herdsman, as at the start of Zigbee2MQTT; the telemetry is off by default. Both are serial, without radio traffic (impact `passive`).

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `zerostack/status` | `query` | `read` | `none` | `instance_id` | `{instance_id, state, reason, detected, checked_at, check_error, wanted, topo_interval, can_check, dup_overflow, period_ms, have, features, nodes, topo_at, topo_n, topo_off, dup_off, topo_error, dup_error, topo_fails, dup_fails, topo_retry_at, dup_retry_at}`, see below |
| `zerostack/check` | `action` | `write` | `passive` | `instance_id` | asks the collector for a check (`SYS_PING`, bit `MT_CAP_ZS`) and waits up to 10 s for the answer; as `zerostack/status` plus `answered` (`false`: no answer, the state follows with the next batch). The core refuses a second check within 10 s with `unavailable` (the collector would skip it as well) |
| `zerostack/settings/update` | `action` | `write` | `passive` | `instance_id`, `telemetry` (bool), optional `topo_interval` (60–3600 s, default 300) | stores the wish and sends it to the collector; waits up to 10 s for a settled state; as `zerostack/check` |
| `zerostack/history` | `query` | `read` | `none` | `instance_id`, `period` (`1h`, `24h` default, `7d`, `14d`), optional `ieee` | stored history of the telemetry, see below |
| `zerostack/devices` | `query` | `read` | `none` | `instance_id`, optional `ieee` | `{instance_id, source: "coordinator_zerostack", state, topo, topo_fresh, devices, period_ms}`; `devices` per IEEE, see below. `topo_fresh` is `true` as long as the telemetry is on, reading the device table is not switched off and the newest table is at most two read intervals plus 1 min old (core clock). Only then does the interface show the RSSI next to the LQI |

Errors: `invalid_request` without a valid `instance_id`, for `telemetry` not a bool or `topo_interval` outside 60–3600; `forbidden` without `write`; `unavailable` in replay, without a connection, with Zigbee2MQTT offline, without a collector that can check (`can_check: false`) and when switching on without confirmed ZeroStack (`detected` ≠ `yes`). On an error the stored wish stays unchanged: the core sends first and stores afterwards.

**`state`**: `unavailable` with `reason` (`no_collector`, `waiting` = collector has not reported yet, `collector_outdated` = collector without ZeroStack reports for 6 min, please update, `not_zstack` = not a Z-Stack adapter, `not_zerostack` = checked, without ZeroStack), `not_checked`, `off`, `starting`, `on`, `unsupported` (the coordinator does not know the query), `refused` (the coordinator granted unexpected bits; AZD resets them, stays off until the collector restarts and switches the stored wish off, so that the emergency does not repeat at every restart) or `error` (no or invalid answer, also with a briefly closed serial connection; the collector retries up to three times 5 min apart). `detected`: `unknown`, `yes`, `no`, `unavailable`; the result of the check is stored. `have` = granted bits (only `0x02`, `0x08`, `0x20`; never mux or `EXT_INCOMING`), `topo_off`/`dup_off` = reading the device table or the duplicate counters paused after three errors in a row; with `topo_retry_at`/`dup_retry_at` (collector with retry) the collector then tries again with a growing interval (twice the read interval, then twice as long, at most 1 h); without them (older collector) the part stays off until Zigbee2MQTT restarts. `topo_error`/`dup_error` = reason of the last failure (`timeout` = no answer within 2 s, `slow_answer` = answer came after the deadline, `status_0xNN` = the coordinator reports a non-zero status, `malformed` = unexpected length or form, `cursor` = the page sequence does not move forward, `pages` = more than 64 pages), missing after a successful read; `topo_fails`/`dup_fails` = failures in a row. `dup_overflow` = overflowed duplicate counters in `period_ms`.

**Recovery:** The wish is kept in `azd-zerostack.json` in the data folder. If a newly started collector reports a different state, the core sends the wish again, at most every 30 s, never in replay. Switching off, stopping and a collector update send `want = 0`.

**`devices[ieee]`**: `{source: "coordinator_zerostack", link, topo, dup, direct, notes, period_ms}`. `link {n, sent, fail, noack, aps, retried, retried_pct, rssi {n, mean, min, last}}` = first radio hop of the transmissions to the device (groups excluded); `topo {last_hop, rssi, lqi, hops, hops_kind, age_s, at}` = the coordinator's view at reading time (`last_hop: "self"` = direct), never mixed with measured hops; `dup {aps, nwk}`. `notes` are hints, not a rating (the diagnosis levels do not change), with the limits of the predecessor project: `link_retries` (direct device, from 10 transmissions ≥ 30 % retried), `weak_signal` (direct device, RSSI of the device table ≤ −85 dBm or LQI < 55). "Direct" means `last_hop: "self"` in the device table; without the table (bit `0x08` not granted or switched off) these two hints do not apply, `dup_repeats` (≥ 30 duplicates). This live view is held in memory, 24 h (`period_ms`); the stored history comes from `zerostack/history`.

**`zerostack/history`**: `{instance_id, period, start, end, resolution_ms, ieee, source: "coordinator_zerostack", complete, purged_before, buckets, summary, instance}`, without `ieee` also `devices` and `device_count`. Resolution: 5 min for `1h` and `24h`, 1 h for `7d` and `14d`; `start` is rounded down to the resolution, `end` is now. `buckets` only with data, each `{t, n, sent, fail, noack, aps, retried, mac [0, 1, 2, ≥3 MAC retries], retried_pct, noack_pct, rssi_mean, rssi_min, dup_aps, dup_nwk, topo_n, topo_rssi_mean, topo_rssi_min, topo_lqi_mean, topo_direct_pct}` (without `ieee` summed over all devices, plus `dup_overflow`; with `ieee` plus `last_hop` of the newest device table in the slice). `rssi_*` = RSSI of the confirmations at the first radio hop, `topo_*` = the coordinator's device table (`topo_n` readings, `topo_direct_pct` share with `last_hop: "self"`); shares and means are `null` if nothing was counted. `summary` = the same values over the whole period. `instance {dup_overflow, topo_reads, topo_entries_max, dropped}`; `dropped` = values in the period that the storage could not keep (buffer full, write error), i.e. a gap. `devices` = at most 10 devices with at least 10 transmissions, descending by `retried_pct`, then `noack_pct`. `complete: false` if data before `start` was purged (`purged_before`, retention or size limit) or `instance.dropped` is greater than 0. `period` must be one of the four texts, otherwise `invalid_request`. Open 5-minute slices that have not been written yet are included. For `7d` and `14d` without `ieee`, completed hours come from the stored hourly sums (same result, about ten times faster). The interface rereads the history after a new rating (`diagnosis_updated`) at most every 5 min. Storage and limits: [DATENMODELL.md](DATENMODELL.md#zerostack-history).

**Collector channel:** `<base>/bridge/azd/config` (not retained), see [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md#zerostack).

## Firmware comparison

**What:** AZD detects a change of the coordinator firmware in the bridge mirror (`bridge/info`: `coordinator.type`, `revision`, `release`) and compares two periods of equal length before and after the change ([`firmware/`](../core/src/azd_core/firmware/)). **Why:** After an update it should be possible to show whether the network runs better or worse. Both commands only read stored data (metrics, events, ZeroStack history); nothing is sent to Zigbee2MQTT or the coordinator, so there is no radio traffic. Vendor-independent: what an adapter does not provide is called `not_available`.

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `firmware/history` | `query` | `read` | `none` | `instance_id` | `{instance_id, current, since, changes}`: `current {type, revision, release}` = last known firmware (`null` as long as no `bridge/info` with revision or release has arrived), `since` = since when it applies, `changes` = detected changes, newest first, at most 50, each `{at, from, to, event_id}` (`from`/`to` as `current`, `event_id` = event `firmware_changed`) |
| `firmware/compare` | `query` | `read` | `none` | `instance_id`, `before_from`, `after_from` (UTC ms), `span_ms` (1 h to 14 days) | comparison of the periods `[before_from, before_from + span_ms)` and `[after_from, after_from + span_ms)`, see below |

Errors: `invalid_request` if the period before does not end before the period after, the period after does not start in the past or `span_ms` is outside the range; `unavailable` while the storage is still opening.

**Detection:** There is a change if a field that is known in both versions changes; a merely missing field (older Zigbee2MQTT without release) is not one. The firmware seen first is only remembered. The last state is kept in `azd-firmware.json` in the data folder; a restart of AZD repeats no event, and an update installed while AZD was stopped is detected at the first `bridge/info` after the start. An event that could no longer be stored before a stop follows at the next start with the same `id`.

**`firmware/compare`**: `{instance_id, span_ms, at, change, before, after, limits, figures, counts}`. `change` = newest detected change between the periods (as in `changes`) or `null`. `before`/`after` = `{from, to, until, coverage_pct, recorded_ms, complete, gaps}`: `until` = end, at most now (a period still running ends now, the rates apply to the recorded time), `coverage_pct` = share of the period with recording (intervals in which AZD has any observation of the instance), `recorded_ms` = recorded time, the reference for the daily rates. `limits {min_coverage_pct, min_requests, min_sent, min_events, threshold_pct}` = the fixed limits below. `figures` = list in a fixed order, each `{key, unit, better: "lower", before, after, diff, diff_pct, verdict}`; `before`/`after` each `{state, reason, value, n, count}` with `state` `ok`, `insufficient_data`, `no_data` or `not_available` (`value` only for `ok`), `diff` = after minus before, `diff_pct` relative to before (`null` for 0), `verdict` `better`, `worse`, `unchanged`, `insufficient_data` or `not_available`. `counts` = number per `verdict`. Metrics and rules: [DATENMODELL.md](DATENMODELL.md#firmware-comparison).

## Home Assistant: entities, actions and events

**What:** Diagnostic values as HA entities, actions for automations, diagnostic events on the HA event bus, filtered and grouped notifications and repair notices. **Why:** Diagnostic results should be usable in automations without hundreds of unnecessary entities. Usage: [INSTALLATION_HA.md](INSTALLATION_HA.md#entities-actions-and-notifications). HA only (platform-specific); the logic lives in the core under [`automation/`](../core/src/azd_core/automation/), the HA adapter only delivers.

- **Values** (`automation/values.py`): `network_values(core, instance_id, keys)` and `device_values(core, instance_id, ieees, keys)` read exclusively via existing read commands (`stats/summary`, `diagnostics/evaluate`, `routing/routers`) with read permission; only what an enabled entity needs is calculated. Every value: `{value, state, reason, unit, period, provenance, start, end, observed_at, attributes}`; if it is missing, `value` is `null` with `state` ≠ `ok` and `reason`. Network values: `network_state`, `coordinator`, `conspicuous_devices`, `response_time`, `unanswered_requests`, `retry_rate`, `bottleneck_routers`, `devices_total`, `devices_online`, `devices_offline`, `devices_unknown`, `devices_missing`, `devices_excluded`, `network_problem`, `communication_failure`; device values: `category`, `response_time`, `unanswered_requests`, `router_uses`. Definitions: [DATENMODELL.md](DATENMODELL.md#entity-values).
- **Actions** `azd.test_device`, `azd.test_network`, `azd.evaluate`, `azd.export` call `test/device/start`, `test/network/start`, `diagnostics/evaluate` or `export/create` (`gzip_base64`) with the caller's permission: users according to their role (administrator = `write`), automations and scripts without a triggering user with `write`. `forbidden` becomes `Unauthorized`, `invalid_request`/`not_found` an input error, everything else an execution error, each with command, code and text. Disruptive commands are not available as actions. `azd.export` creates a new file on every call and deletes no old one: a maximum count with deletion requires a central, tested delete function in the integration, which does not exist yet (`scripts/safe_delete.py` only applies to developer scripts in the repository). The integration reads the first entity values right after setup; if the database is not open yet at that point, it reads them again right after opening (not only after the 5-minute interval).
- **Missing devices:** the action `azd.confirm_missing` calls this command:

| Name | Kind | Permission | Impact | Parameters | Result |
|---|---|---|---|---|---|
| `availability/confirm_missing` | `action` | `write` | `none` | `instance_id` (required), optional `ieee` | `{instance_id, devices: [{ieee, name}]}`: devices gone from the inventory that AZD forgets ([DATENMODELL.md](DATENMODELL.md#outages)); without `ieee` all. `not_found` if the device is not missing |

- **Event bus:** `azd_event` = `DiagnosticEvent.to_dict()` + `config_entry_id`, `instance_name` for every stored event; `azd_notification` = `Notification.to_dict()` (`instance_id`, `type`, `severity`, `key`, `correlation_id`, `first_at`, `last_at`, `sent_at`, `count`, `devices` (at most 50), `summaries` (at most 10), `event_ids` (at most 50), `types`, `correlation_ids`) + `device_names`, `config_entry_id`, `instance_name`. `summaries` are the English texts of the core; the notification in Home Assistant phrases title, header and events from type and details in the language of Home Assistant (German or English, [`notification_texts.py`](../custom_components/azd/notification_texts.py)); unknown types keep the core text.
- **Notifications** (`automation/notifications.py`, `Notifier`): filter by type and minimum category (`event_severity`: `rating_changed` by `to_level`; mass outage, infrastructure problem and coordinator connection `critical`, end of a problem `info`; communication interrupted, coordinator restart, stack status, test failed, pairing failed, host transport `warning`; everything else `info`). Groups: same `correlation_id`, otherwise same type; a group is sent after `window_s`, at most one message per type within `cooldown_min` (15 min), later ones wait, collected. Due groups of the same type are merged into one message (`merged`, all groups in `correlation_ids`). In a correlation group already reported, events of a reported type and problem ends are only counted (`late_correlated`); a new type in the same group results in a follow-up message. At most `MAX_GROUPS` = 200 groups wait; further ones count in `dropped`. Settings `NotificationSettings` (`enabled`, `types`, `min_severity`, `cooldown_min` 0–1440, `window_s` 0–3600), checked with `parse_notification_settings`; in HA in the options of the entry. The quiet time survives restarts: `Notifier.sent_times()` returns the last send per type, `restore_sent_times(data, now)` takes it over again (unknown types, times in the future and those older than the longest quiet time of 1440 min are dropped). The HA adapter keeps the times per entry in `.storage/azd.notifications` (`notification_store.py`), written only after a sent message and delayed by 30 s; a deleted entry loses its times.
