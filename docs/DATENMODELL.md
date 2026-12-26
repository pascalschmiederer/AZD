# Internal data model v1

**English** | [Deutsch](DATENMODELL.de.md)

Describes the implemented state of [`azd_core.model`](../core/src/azd_core/model/__init__.py) and [`azd_core.config`](../core/src/azd_core/config.py). Identifiers are English, as in the code.

## Basics

| Topic | Definition | Source |
|---|---|---|
| Schema version data model | `SCHEMA_VERSION = 1`; increase on an incompatible change and add a migration | [`common.py`](../core/src/azd_core/model/common.py) |
| Schema version configuration | `CONFIG_SCHEMA_VERSION = 1`; same rule | [`config.py`](../core/src/azd_core/config.py) |
| Timestamps | `EpochMs`: integer, UTC milliseconds since the Unix epoch, `>= 0`; `bool` and floating point numbers are rejected (`validate_epoch_ms`) | [`common.py`](../core/src/azd_core/model/common.py) |
| Monotonic time | Only via the port `Clock.monotonic_ms()` (floating point ms) for measuring durations; not stored in the data model | [`ports.py`](../core/src/azd_core/ports.py) |
| Instance ID | UUID text; newly created as UUID4 (`new_instance_id`). `validate_instance_id` accepts any form readable by `uuid.UUID` and stores the canonical spelling (lower case, with hyphens) | [`common.py`](../core/src/azd_core/model/common.py) |
| IEEE address | `normalize_ieee`: 16 hex digits, optionally with `0x`/`0X`, surrounding whitespace is removed; the result is always `0x` + 16 lower-case hex digits | [`common.py`](../core/src/azd_core/model/common.py) |
| Network address (NWK) | `validate_nwk`: integer `0..0xFFFF`, no `bool` | [`common.py`](../core/src/azd_core/model/common.py) |
| Errors | Violations raise `ModelError` (subclass of `ValueError`) | [`common.py`](../core/src/azd_core/model/common.py) |

## Device identity

### `DeviceKey`

| Field | Type | Rule |
|---|---|---|
| `instance_id` | `str` | checked and canonicalised with `validate_instance_id` |
| `ieee` | `str` | normalised with `normalize_ieee` |

- The stable identity is `(instance_id, ieee)`; the same IEEE in two instances gives two devices.
- Name and NWK address are changeable attributes, not part of the identity.
- `to_dict()` → `{"instance_id": …, "ieee": …}`; `from_dict()` builds a `DeviceKey` from it again.

### Address timeline (`IdentityRegistry`)

Every device has a list of `AddressAssignment(nwk, valid_from, valid_to)`. `valid_to = None` means "still valid". Validity: `valid_from <= t < valid_to` (end exclusive, `covers`).

`observe_address(key, nwk, at)` returns:

| Result | Condition | Effect |
|---|---|---|
| `new` | device has no address yet | new open assignment from `at` |
| `unchanged` | same `nwk` as the current assignment, `at` not older | none |
| `changed` | different `nwk`, `at` not older | current assignment is closed at `at`, new one open from `at` |
| `late` | `at` lies before `valid_from` of the current assignment | ignored; history is not rewritten |

Further rules:

| Function | Behaviour |
|---|---|
| Reuse of an address | On `new`/`changed`, an open assignment of the same `nwk` held by **another** device of the same instance is closed at `at` (only if its `valid_from <= at`). |
| `resolve(instance_id, nwk, at)` | Device that held `nwk` in this instance at time `at`, otherwise `None`. Other instances are never found. |
| `address_at(key, at)` | Address of the device at time `at` or `None`. |
| `history(key)` | Timeline, oldest first; unknown device → `ModelError`. |
| `ensure(key)` | Register a device without an address. |
| `set_name` / `name` | current display name; identity and history stay untouched. |
| `devices(instance_id=None)` | known devices, sorted by `(instance_id, ieee)`. |

The registry works in memory and remembers changed devices (`take_changed`). The runtime hands their state (`snapshot` → `DeviceSnapshot(key, name, addresses)`) to the storage after every message and loads all stored devices back at startup (`restore`, without reporting a change again). Name and address timeline thus survive restarts (see [Persistent storage](#persistent-storage-azd_corestorage)).

## `Observation`

A value for a device at a point in time ([`observation.py`](../core/src/azd_core/model/observation.py)).

| Field | Type | Required | Meaning |
|---|---|---|---|
| `device` | `DeviceKey` | yes | affected device |
| `kind` | `ObservationKind` | yes | what is described |
| `at` | `EpochMs` | yes | point in time |
| `value` | `int \| float \| str \| None` | – | value; `bool` forbidden |
| `unit` | `Unit` | yes | unit |
| `provenance` | `Provenance` | yes | provenance |
| `method` | `str` | yes, not empty | collection method (e.g. `coordinator_frame_lqi`) |
| `quality` | `Quality` | no, default `good` | trustworthiness |
| `unavailable_reason` | `str \| None` | – | reason for a missing value |

**Invariant:** Exactly one of `value` and `unavailable_reason` is set. A missing value is never stored as `0`. `available` is `True` if `value` is set.

### Value lists

| Enumeration | Values |
|---|---|
| `ObservationKind` | `link_quality`, `signal_strength`, `round_trip_time`, `queue_time`, `retries`, `request_outcome`, `hop_count`, `last_hop`, `route_record`, `send_status`, `confirm_time`, `no_route_confirm_time`, `join_parent`, `report_sequence`, `reports_missed`, `z2m_processing_time` |
| `Provenance` | `measured`, `coordinator`, `derived`, `estimated` |
| `Quality` | `good`, `limited`, `unreliable` |
| `Unit` | `dBm`, `lqi`, `ms`, `s`, `count`, `%`, `hops`, `raw` (Zigbee raw value or label) |

Which combinations the normaliser creates is described in [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md#mapping-event--observations). Besides the values of the collector contract, `request_outcome` can carry `coordinator_timeout` (the coordinator did not acknowledge the data request; not a device error). `send_status` carries the value range as a prefix (`zstack:0xcd`, EmberZNet `slstatus:0x0c02`), so that codes of different ranges are never mixed; cause groups in [`send_status.py`](../core/src/azd_core/model/send_status.py).

## `DiagnosticEvent`

Entry of the event history of an instance ([`events.py`](../core/src/azd_core/model/events.py)).

| Field | Type | Default | Rule |
|---|---|---|---|
| `instance_id` | `str` | – | `validate_instance_id` |
| `type` | `EventType` | – | |
| `at` | `EpochMs` | – | `validate_epoch_ms` |
| `certainty` | `Certainty` | – | |
| `summary` | `str` | – | not empty |
| `devices` | `tuple[str, ...]` | `()` | every IEEE is normalised |
| `details` | `Mapping[str, str \| int \| float \| bool \| None]` | `{}` | copied as a `dict`; value types only by type annotation, not checked at runtime |
| `correlation_id` | `str \| None` | `None` | |
| `id` | `str` | new UUID4 | |

| `Certainty` | Meaning |
|---|---|
| `observed` | observed fact |
| `suspected` | suspected cause; kept apart from facts |

| `EventType` | Trigger (normaliser) |
|---|---|
| `data_gap` | missing collector batches |
| `collector_restarted` | new collector run ID |
| `address_changed` | device changes its NWK address |
| `capability_changed` | capability new or state changed |
| `coordinator_reset` | coordinator reports a restart (`SYS_RESET_IND`, `details.reason`/`reason_name`) |
| `recording_stopped` | capture stopped at its duration or size limit (`details.reason` `duration`/`size`; [API.md](API.md#capture)) |
| `transport_failure` | EmberZNet: serial connection to the coordinator failed (ASH `fatalError` or EZSP reset request, `details.source`/`status`); never attributed to a device |
| `stack_status` | EmberZNet: stack status of the coordinator (`details.status` as `SLStatus`, `status_name` e.g. `network_down`) |

| `EventType` | Trigger (diagnosis engine) |
|---|---|
| `rating_changed` | rating level of a device has changed after the hysteresis: `details` `from_level`, `to_level` (`normal`, `warning`, `critical`), `category`, `flags`, `facts`, `suspicions` (comma-separated reason codes each), `period_start`, `period_end`, `hysteresis_evaluations`; `certainty` `observed` if all level-determining reasons are observed, otherwise `suspected` |
| `pairing_failed` | `device_leave` 12–20 s after `device_joined`: `details` `joined_at`, `left_after_s`, `pairing_leave_min_s`, `pairing_leave_max_s`; always `suspected` |

| `EventType` | Trigger (energy scan) |
|---|---|
| `planned_interruption` | AZD stopped Zigbee2MQTT for an energy scan and the intervention has ended: `details` `operation` (`energy_scan`), `task_id`, `from`, `to`, `duration_ms`, `restored` (Zigbee2MQTT `online` again), `recovered` (only restored at the next start of AZD); `certainty` `observed`, `correlation_id` shared with `recovery_action`. Planned, not an outage and not a network disturbance |
| `recovery_action` | Recovery action: AZD started a Zigbee2MQTT it had stopped itself again, after the scan (`trigger` `after_scan`) or at the next start after an interrupted scan (`after_interrupted_scan`); `details` `action` (`z2m_start`), `operation`, `trigger`, `from` (start initiated), `to`, `restored`; `observed`. There are no other recoveries in version 1 |

| `EventType` | Trigger (bridge mirror, [Firmware comparison](#firmware-comparison)) |
|---|---|
| `firmware_changed` | The coordinator firmware in `bridge/info` has changed (revision, release or type): `details` `from_type`, `from_revision`, `from_release`, `to_type`, `to_revision`, `to_release` (texts or `null`); `observed`, exactly one event per change, also across restarts of AZD |

| `EventType` | Trigger (infrastructure, [Infrastructure](#infrastructure)) |
|---|---|
| `infrastructure_problem` | coordinator hangs (`details.kind` `coordinator_unresponsive`) or host/transport problem (`host_transport`); `details` `kind`, `phase` (`start`/`end`), `from`, at the end `to`, `duration_ms`, plus the compared values; always `suspected` |
| `mass_outage` | many devices offline together (`kind` `mass_outage`, `offline_together`, `share_pct`, `needed`), `devices` = affected devices; `observed` |
| `capture_disturbed` | AZD's capture disturbed (`cause` `broker_disconnected` or `no_collector_batch`); not a device outage; `observed` |
| `communication_interrupted` | Zigbee2MQTT reports offline (`kind` `z2m_offline`); `observed` |
| `z2m_restarted` | Zigbee2MQTT online again after offline (not for a planned intervention); `observed` |
| `stabilized` | after a disturbance `stabilization_min` without a new event (`disturbed_from`, `last_disturbance_at`, `stabilization_min`); `observed` |
| `test_failed` | a requested check failed (`test` `health_check`/`coordinator_check`/`e2e_test`, `reason` `no_answer`/`timeout`/`read_failed` or the error code of the test); `observed`. A failed end-to-end test also feeds into the rule `coordinator_unresponsive` |

Related events of one disturbance carry the same `correlation_id`. `data_gap` additionally has the sources `mqtt_disconnected`, `transport_queue`, `azd_stopped`, `collector_restart` and `collector_dropped` ([Self-diagnosis](#self-diagnosis)). All event types are in the export with their own allow list of details ([EXPORTFORMAT.md](EXPORTFORMAT.md)).

All events created by the normaliser have `certainty = observed`.

## `Capability` / `CapabilitySet`

[`capabilities.py`](../core/src/azd_core/model/capabilities.py)

| Field | Type | Rule |
|---|---|---|
| `name` | `str` | not empty |
| `state` | `CapabilityState` | |
| `detected_at` | `EpochMs` | `validate_epoch_ms` |
| `reason` | `str \| None` | optional |

`CapabilityState`: `available`, `limited`, `unsupported`, `unknown`.

| `CapabilitySet` | Behaviour |
|---|---|
| `state(name)` | unknown name → `unknown` |
| `update(cap)` | stores; `True` if the name is new or the state differs (the reason alone does not count) |
| `all()` | all entries, sorted by name |

`Capability.to_dict()` → `{"name", "state", "detected_at", "reason"}`; there is no `from_dict` and no `schema_version` field.

**Event `capability_changed`** ([`capability_gate.py`](../core/src/azd_core/ingest/capability_gate.py)): the current state is in the `CapabilitySet` immediately (interface); an event only arises according to these rules. **Why:** Otherwise every start of the core reported all capabilities anew, and every start of Zigbee2MQTT reported short intermediate states (RSSI "not supported" until the ZeroStack telemetry is negotiated again after a few seconds; last hop "unknown" until the first radio frame) that sounded final.

| Rule | Behaviour |
|---|---|
| Reference | the state last published as an event per capability; after a start of the core from the stored events (newest 500 `capability_changed` of the instance, once before the first batch) |
| Equal to the reference | no event |
| First 120 s of a collector run (`START_GRACE_MS`; also the first batch after a start of the core) | deviating states are only held; afterwards the last reported one is published (with the time since which it applies), unless it is the reference again |
| Without a reference (capability never seen) | first known state immediately; `unknown` alone says nothing and is not published |
| After that | every change immediately |

In event texts `unknown` is called "currently not available" (the source exists, it just cannot be read right now, for example the device table of a ZeroStack coordinator), as opposed to `unsupported` "not supported".

## Serialization

| Class | `to_dict` | `from_dict` |
|---|---|---|
| `Observation` | contains `schema_version`, `device` as an object, enums as text values | checks `schema_version == 1`, otherwise `ModelError`; invalid fields/enum values → `ModelError("invalid observation: …")` |
| `DiagnosticEvent` | contains `schema_version`, `devices` as a list | checks `schema_version == 1`; errors → `ModelError("invalid event: …")` |
| `DeviceKey` | `instance_id`, `ieee` | without version check |
| `Capability` | without `schema_version` | not available |

Example `Observation.to_dict()`:

```json
{
  "schema_version": 1,
  "device": {"instance_id": "00000000-0000-4000-8000-000000000001", "ieee": "0x00124b0000000001"},
  "kind": "link_quality",
  "at": 1797926401000,
  "value": 200,
  "unit": "lqi",
  "provenance": "coordinator",
  "method": "coordinator_frame_lqi",
  "quality": "good",
  "unavailable_reason": null
}
```

## History queries

[`history.py`](../core/src/azd_core/model/history.py); shared by the SQLite and the in-memory storage.

| Type | Content |
|---|---|
| `EventQuery` | filters `instance_id`, `ieee` (affected device), `types`, `start` (inclusive), `end` (exclusive), `limit`, `cursor`; all conditions apply together |
| `EventPage` | `events` (newest first) and `next_cursor` (`None` on the last page) |
| Cursor | text `<at>:<id>` of the last event of a page. Sort order `(at, id)` descending; the next page starts strictly after it. Newly arriving events therefore do not shift following pages (stable). |
| `StatsQuery` | `instance_id`, `start` (inclusive), `end` (exclusive, must lie after `start`), optional `ieee`, `kind`, `resolution` (`None` = automatic), `cursor`, `summary_only` (only summaries per series, never `raw`, without pages; plus `device_intervals` = intervals with a sign of life per device (see `availability`) and `recorded_intervals` = intervals with any observation of any device of the instance, independent of `ieee`/`kind`; the database aggregates via SQL over the same primary key ranges instead of building interval objects), `max_slices` (intervals of all queried devices summed per time slice, see [Statistics queries](#statistics-queries)) |
| `Resolution` | `raw` (single values), `5m` (300,000 ms), `1h` (3,600,000 ms) |

## Persistent storage (`azd_core/storage/`)

**What:** SQLite file with observations, rollups, events and device identities ([`storage/`](../core/src/azd_core/storage/)). **Why:** History and event history must survive restarts, must not grow without limit and must not block the event loop.

### Operation

| Topic | Definition |
|---|---|
| Library | `sqlite3` from the standard library; no runtime dependency |
| Thread model | A dedicated worker thread (`ThreadPoolExecutor(max_workers=1)`, name `azd-storage`) owns the connection and runs **every** database access. The event loop only fills buffers and waits asynchronously. Running writes are not aborted when the caller is cancelled; the cancelled caller waits until the job in the thread is done. Write and cleanup steps run under one shared lock. Measured (test, writing and deleting 200,000 rows, about 4 s of work): event loop delay at most about 12 ms. |
| Life cycle | `configure` → `open` (checks, sets aside, migrates, returns devices) → `run` as background task `storage` → `close` (writes the buffer, checkpoint, closes). `Core.start` and `Core.stop` control this. |
| Opening in the background | `Core.start(wait_for_storage=False)` (HA) opens the file in the background task `storage`, because `quick_check` can take a while on slow media. Instances connect immediately; `Core.ingest`, however, waits until the stored devices have been loaded back. Messages thus pile up in the queue of the transport (10,000 per instance, overflow counted as `mqtt_queue_dropped` of the diagnosis). What is dropped there is only counted by the transport; it does **not** appear as `data_gap` in the history (there is no gap report for it yet). **Why** wait instead of processing at once: otherwise address timelines would arise twice (live and stored) and address changes would be reported wrongly. Until then queries return `unavailable` ("storage is not ready yet"); `system/status` shows `storage.ready`. `system/status` only names file names, no folders (`path`, `set_aside`, error texts); full paths are in the log and in the HA repairs (the interface only shows file names). If opening fails (`StorageError`, also a newer database), the core switches to `MemoryStorage` (live data, history in memory only), takes over the existing buffer and reports the reason in `Core.storage_failure` or `storage.failure` (`storage_too_new` for a newer file). Without `wait_for_storage=False` (tests, command line), `start` opens the file beforehand and passes on a `StorageError`. |
| File | The directory is created (`0700`), the file with permissions `0600`; `-wal`/`-shm` get the same permissions. The runtime sets the path, in HA `/config/azd/azd.db`. Operation, backup and restore: [INSTALLATION_HA.md](INSTALLATION_HA.md#history-database). |
| Journal | WAL, `synchronous=NORMAL`, `wal_autocheckpoint=10000` (checkpoint only after about 40 MB instead of 4 MB; frequently changed pages are thus copied into the main file less often, according to the load test 38 % fewer bytes written, see [ARCHITEKTUR.md](ARCHITEKTUR.md#load-target)). In return the `-wal` file usually takes about 40 MB, more after large transactions (66 MB = 63 MiB at the size limit in the load test), and keeps this size until the next close or backup. It does not count towards the size limit; on disk up to the limit + about 66 MB are therefore needed, plus the reserve of free pages (1/64 of the limit, see row "Limit"). `journal_size_limit` is deliberately not set: truncating after every checkpoint would make the file be created again and again without lowering the peak need, `foreign_keys=ON`, `auto_vacuum=INCREMENTAL` (new files). Every write is one transaction (`BEGIN IMMEDIATE` … `COMMIT`). A process abort only loses the buffer not yet written, i.e. up to `flush_interval_s` of data (default 60 s; after write errors also the waiting time of the backoff), tested with `SIGKILL`. On a power failure, with `synchronous=NORMAL` all transactions that have not yet been synchronised to the medium since the last checkpoint can be missing as well; because of the long checkpoint this window is larger than with the SQLite default. In practice the write-back of the operating system usually limits this to about 30 s, but that is not guaranteed. The file stays consistent in every case. |
| Integrity on opening | Version check and `PRAGMA quick_check` over a **read-only** connection (a writing connection would delete a `-wal` file next to an unreadable file on closing). If SQLite reports corruption (`SQLITE_CORRUPT`, `SQLITE_NOTADB`) or the check returns findings, the file including `-wal`/`-shm` is renamed to `<name>.corrupt-<UTC time>` (never deleted; first the main file, then `-wal`/`-shm`; if a step fails, everything is renamed back and reported with `StorageError`), reported as an error in the log and in `system/status` (`storage.set_aside`, `set_aside_reason`); then a new empty database is created. Locked or unreadable files do not count as corrupt but abort with `StorageError` after at most 5 s of waiting. Startup duration measured (1 GB, 14 million raw rows, NVMe, file in the page cache): `quick_check` 2.3 s, row count 0.07 s; the count therefore stays in the startup path. On SD cards and without cache a multiple is to be expected (not measured). |
| Backup (HA) | `pause()` first sets the pause, then waits for a running write or cleanup step, writes the buffer one last time and runs a WAL checkpoint. After it returns nothing changes the file any more (test with checksum): writing and cleanup check the pause under the lock, a running cleanup aborts. Reading queries stay possible and do not write during the pause. Further data is collected up to the buffer limit. `resume()` continues. The pause also stays set if `pause()` fails or is cancelled (the data then stays in the buffer); callers therefore call `resume()` in a `finally`. HA: the backup platform [`backup.py`](../custom_components/azd/backup.py) calls `pause()` in `async_pre_backup` and `resume()` in `async_post_backup`; HA also calls `async_post_backup` after errors (checked in HA 2026.11: `finally` in the backup flow). A Supervisor backup reports start and end as separate calls, so the pause ends by itself after 30 minutes at the latest. If `async_pre_backup` is cancelled, it resumes at once. Not in the backup are the open ZeroStack slots (up to about 6 min, in the memory of the ZeroStack service, not in the write buffer): they are not lost during operation but written after the pause as always; only the copy ends earlier. **Why** not write them beforehand: the pause belongs to the storage layer, which does not know the ZeroStack service; for values that are only hints the extra coupling is not worth it. |

### Schema and migrations

Version in `PRAGMA user_version`, currently `DB_SCHEMA_VERSION = 8` ([`schema.py`](../core/src/azd_core/storage/schema.py)). `MIGRATIONS[i]` lifts version `i` to `i + 1`, each in its own transaction; an error rolls the step back completely. Released migrations are never changed; changes are added as a new migration.

| Version | Content |
|---|---|
| 1 | Base schema: `meta`, `labels`, `devices`, `addresses`, `observations`, `rollups`, `rollup_values`, `events` |
| 2 | `event_devices` (devices per event) for the device filter, filled from the JSON column `events.devices`. At the same time the first real migration step. |
| 3 | Key order of the rollups `(resolution, device_id, bucket, kind_id[, value_id])` instead of `kind_id` before `bucket`: a period of one device is thus a single range access on the primary key, for queries as well as for cleanup (test with `EXPLAIN QUERY PLAN`). The migration test lifts a version 1 file with an event and rollups to version 3. |
| 4 | `rollup_hist`: count per duration class for percentiles, same key order. Existing rollups from `purged_raw` on (raw values completely present, default 48 h) get their classes from the raw values; older ones get none, percentiles over such intervals are marked as incomplete ([Metrics](#response-time-histograms-and-accuracy)). Tests: version 3 file with raw values (backfill) and without (incomplete). |
| 5 | Raw value index by time slice: `observations_slice` on `(at / 120000, device_id, kind_id)` replaces `observations_series` on `(device_id, kind_id, at)`. **Why:** With the series first, every write landed on an index page of its own per active series, spread over the whole index, and deleting the oldest rows did the same at the other end; at the load target this was the largest part of the bytes written (measurement: [ARCHITEKTUR.md](ARCHITEKTUR.md#write-load-per-value)). Now a write only touches the pages of the current 2-minute slice, and deletion works contiguously at the start of the index. Queries of one device look up every slice of their period one by one (at most 1,441 for 2 days, `RAW_SQL` with `INDEXED BY`); `at` is not in the index, the exact period is checked on the rows the query reads anyway. An index entry is thus smaller, about 21 instead of 25 bytes. The migration builds the new index over all existing raw values (measured: 1 GiB with 12 million raw rows 19.8 s including `quick_check` on NVMe; longer on SD cards; in HA opening runs in the background) and then transfers the WAL into the main file (`wal_checkpoint(TRUNCATE)`), so that no index-sized WAL is left lying around. During the rebuild SQLite temporarily needs free space of about the size of the index (about 250 MB at 1 GiB). A version 5 file can no longer be opened by an AZD state with schema 4 (only development states before the first public version) (the older version rejects a newer schema version); the only way back is a backup. The width of the slice is part of the schema (`RAW_SLICE_MS`). Tests: version 4 file with raw values, query plan (`EXPLAIN QUERY PLAN`), values at slice boundaries against `MemoryStorage`. |
| 6 | ZeroStack history: `zs_buckets` and `zs_instance` ([ZeroStack history](#zerostack-history)). Only new, empty tables; existing data stays untouched. Test: a version 5 file with an event is lifted, the event stays readable, slots written afterwards can be queried. |
| 7 | ZeroStack hourly sums `zs_hours` (per `(hour, device_id)` the same sums and minima as `zs_buckets`, without last hop) and column `zs_instance.dropped` (default 0). Existing complete hours up to the hour of the newest slot are summed, `meta.zs_hours_until` shows up to where; the first write afterwards continues from there. **Why** a new version instead of changing version 6: version 6 already ran in development states before a release; a changed migration 6 would never reach these files (they are already at 6). Test: a version 6 file with history is lifted, the hourly sums match the calculation from the 5-minute slots. |
| 8 | Response times per way back: `way_times` and `way_changes` ([Response time by way back](#response-time-by-way-back)). Only new, empty tables; `meta.purged_ways` = time after the newest raw value, from then on the ways are stored. Test: a version 7 file with an answer is lifted, the limit lies right after it. |

A file with a higher version than known is rejected with `StorageTooNewError` (a `StorageError`) ("newer than this AZD supports") and not changed. In HA (`Core.start(wait_for_storage=False)`) the core then continues with live data and history in memory only (`storage.failure`, `storage_too_new`, see "Opening in the background"); only when starting without opening in the background (tests, command line) does `Core.start` abort without connecting instances. **Back to an older AZD version:** a version before the ZeroStack history (schema 5, including 1.0.0-beta.1 and 1.0.0-beta.2) before the hourly sums (schema 6, development states only) or before the response times per way back (schema 7, up to and including 1.0.0-beta.14) rejects a file of a higher version in this way; the history stays unchanged until a matching AZD runs again. Anyone who wants to go back permanently restores the backup from before the update ([INSTALLATION_HA.md](INSTALLATION_HA.md#history-database)); there is no downgrade migration step.

| Table | Content |
|---|---|
| `meta` | key/value, e.g. `purged_raw`, `purged_5m`, `purged_1h`, `purged_events` (point in time before which data was deleted) |
| `labels` | dictionary of all texts (kinds, units, provenance, method, quality, text values, reasons) → small integer; saves space per row |
| `devices` | `id`, `instance_id`, `ieee`, `name`; unique per `(instance_id, ieee)` |
| `addresses` | address timeline: `device_id`, `valid_from`, `nwk`, `valid_to` |
| `observations` | raw measurements: `device_id`, `kind_id`, `at`, `num` (number, type is kept) **or** `text_id`, `unit_id`, `provenance_id`, `method_id`, `quality_id`, `reason_id` (`unavailable_reason`). Indexes `(at / 120000, device_id, kind_id)` (2-minute time slice first, from version 5) and `(at)` |
| `rollups` | rollup per `(resolution, device_id, bucket, kind_id)`: `unit_id`, `count`, `missing`, `degraded`, `numeric`, `total`, `low`, `high` |
| `rollup_values` | count per text value: `(resolution, device_id, bucket, kind_id, value_id)` → `count` |
| `rollup_hist` | count per duration class (unit `ms` only): `(resolution, device_id, bucket, kind_id, class)` → `count`; deleted together with the rollup |
| `events` | all fields of `DiagnosticEvent`; `devices` and `details` as JSON; indexes `(at, id)` and `(instance_id, at, id)` |
| `event_devices` | `(ieee, event_id)`, deleted together with the event |
| `zs_buckets` | ZeroStack history per `(bucket, device_id)` (5 min), columns see [ZeroStack history](#zerostack-history) |
| `zs_instance` | ZeroStack values of the instance per `(bucket, instance_id)`: `dup_overflow`, `topo_reads`, `topo_entries`, `dropped` (lost values, gap) |
| `zs_hours` | ZeroStack hourly sums per `(hour, device_id)` for completed hours ([ZeroStack history](#zerostack-history)) |
| `way_times` | answers per `(hour, device_id, hop_id, hops, class)`: `count`; `hop_id` = last hop (dictionary `labels`), `hop_id` and `hops` 0 = unknown, `class` = fine duration class ([Response time by way back](#response-time-by-way-back)) |
| `way_changes` | changes of the last hop per `(hour, device_id)`: `count` |

### Batched writing

| Rule | Value |
|---|---|
| Observation buffer | at most `storage.buffer_limit` (default 50,000) |
| Event buffer | at most 10,000 |
| Devices | only the newest state per device; never dropped |
| Writing | every `flush_interval_s` seconds (default 120, formerly 60: spares SD cards) or immediately as soon as the buffer holds `min(5000, buffer_limit / 2)` observations; also before every query, before `pause`, after `resume` and in `close`. At the load target (about 200 observations/s) the size threshold of 5,000 thus takes effect about every 25 s, in the user's network (about 10/s) the interval. The buffer (50,000) lasts a good 4 minutes at the load target before anything would be dropped, for example if writing fails or a backup pause lasts that long. |
| On shutdown | Every orderly shutdown writes the buffer completely before the file is closed: `Core.stop` (HA stop and restart), unloading or reloading an HA entry (`write_open_intervals`: buffer and open intervals, the shared file stays open), the end of an HA backup pause (`resume` wakes up writing) and a stop during a backup pause (`close` lifts the pause). Measured (load test): a full buffer of about 48,000 observations is written in 1.4 s on a 1 GiB file (NVMe, see [Load target](ARCHITEKTUR.md#load-target)). On slow media (SD card) closing with the final checkpoint of the WAL (up to about 66 MB) can take longer; the data is then already safe in the WAL, though (not measured, see [Load target](ARCHITEKTUR.md#load-target)). **Consequence of the interval:** on a hard abort (SIGKILL, OOM, expiry of the stop deadline) up to `flush_interval_s` of data is missing (at the load target up to about 25 s, then the size threshold takes effect); for a power failure see row "Journal". Open 5-minute and hourly intervals are recomputed from the raw data at the next start (see [Rollups](#rollups)). |
| Overflow | New entries beyond the limit are dropped and counted (`dropped_observations`, `dropped_events`). At the next write, one event `data_gap` per instance arises with `details.source = "storage_buffer"`, count and period (`from`, `to`) of the dropped data; it is stored and distributed via the `EventBus`. Statistics queries list it under `gaps`. |
| Values that cannot be stored | Checked before buffering: numbers finite and within the 64-bit range, `at` between 0 and the end of 9999, `details` as pure JSON (without `NaN`). Invalid data is dropped, counted as `not_storable` and dropped, and reported in the gap event (`details.not_storable`). |
| Errors caused by single entries | If a batch fails because of its data (`IntegrityError`, `DataError`, `InterfaceError`, `OverflowError`, `ValueError`, `TypeError`), it is halved until the entry is found; only this one is dropped and counted, the rest is written. |
| Other write errors (disk, I/O) | The part not yet written goes back into the buffer ahead of newer data (within the limits). Retry with exponential waiting time 1, 2, 4 … 60 s (`write_backoff_s`), then back to 0. Every error type is logged once with traceback, repetitions are only counted (`write_errors`, `maintenance_errors`, `last_error`). After a successful write or cleanup run this is released again (message "working again"), so a later new failure appears completely in the log again. `close` and `pause` try to write one last time despite the waiting time; what cannot be written then is counted as dropped. |
| Cancellation during writing | A cancelled caller (e.g. `pause()` or the background task) waits until the running database step is done. What is still not written afterwards – including the remaining parts of an error bisection – goes back into the buffer; parts already written are not repeated. The cancellation does not count as a write error and is passed on afterwards; `close` writes the rest. |
| Errors after the `COMMIT` | Status figures after a successful write are read separately; an error there does not count as a write error, nothing is written twice. |

### Rollups

Rollups are built while writing: every batch is summarised per `(device, kind, interval)`. **Running intervals stay in memory**: the summaries of open 5-minute and hourly intervals live in the storage thread and are only written when the interval has completed, and then once, at the first write at least `ROLLUP_CLOSE_DELAY_MS` (60 s) after the end of the interval. **Why:** Before, every rollup row was rewritten at every write (every 60 s); at the load target this was the largest part of the write load (see [Load target](ARCHITEKTUR.md#load-target)), which strains SD cards and eMMC.

| Rule | Behaviour |
|---|---|
| Raw data | unchanged at every write (every `flush_interval_s`) in one transaction |
| Closing | An interval `[b, b + length)` is due from `b + length + 60 s`. The waiting time covers the delay of the collector (batches every 5 s). Due intervals are batched: they are written in the first write from `ROLLUP_CLOSE_BATCH_MS` (15 min) after the oldest open interval became due, and then all intervals due by then together (with ongoing traffic therefore four 5-minute values together, every 20 min; an hourly value 16 min after the full hour). **Why:** A write changes one page per device and table, whether it carries one or four intervals; in the time lapse at the load target this lowers the write load at the size limit by a good third ([ARCHITEKTUR.md](ARCHITEKTUR.md#garbage-collection-and-remaining-write-load)). In return up to three more 5-minute intervals lie in memory, and every 20 min a write takes longer. If no new data arrives, the background loop still writes due intervals (at the latest after `flush_interval_s`); due intervals are written before every cleanup step so that retention does not run ahead of them (exception: during the waiting time after write errors; an interval written after that and already trimmed can then reappear). |
| Late values | Values for an interval already written (late observations up to 24 h, see normaliser) are added to the existing row in the same transaction as their raw data. Values with a timestamp in a future interval (source clock running ahead) are likewise added immediately and not held in memory. |
| Queries | `stats/query` reads the written rows and adds the open intervals from memory (in the same thread, without writing them); the running interval is thus as current as the last write. The result is identical to computing from the raw data (test against `MemoryStorage`). |
| Shutdown and backup | `close` (`Core.stop`: HA stop), `write_open_intervals` (unloading an HA entry; the shared storage keeps running) and `pause` (before the HA backup, before the checkpoint) write all open intervals. Later values of the same interval are added afterwards. |
| Hard abort | As long as open intervals only lie in memory, `meta` holds per resolution the start of the oldest open interval (`open_5m`, `open_1h`; only written on change). If startup finds this marker, the last run did not end in an orderly way: the rollups from the marker on are deleted and recomputed from the raw data in one transaction (raw data is saved at every write, after all). This way nothing extra is lost on a crash, `SIGKILL` or power failure, only the unwritten buffer as before. Exception: if the raw data of an open interval has already been deleted (raw data retention of 1 h, or trimming at the size limit to below 6 h), this interval stays as written; then the part of this interval held in memory is missing (with 1 h raw data retention in the worst case the unwritten part of the previous hour, which stays open up to 16 min after its end). `system/status` reports the number of recomputed rows (`open_rollups.recovered`), the log a warning. If recomputing fails (for example a full disk), AZD opens the file anyway, keeps the markers and tries again at the next start. Tests: process abort with `SIGKILL`, simulated crash with comparison against the raw data, deleted raw data, failed recomputation. |
| Memory limit | At most `OPEN_ROLLUP_LIMIT` = 100,000 entries (series × interval, about 280 bytes each with numeric values including overhead, more with text values; 100,000 entries about 30 MB; in the time lapse at the load target at most 41,610 entries, about 11.5 MB). If it is exceeded, all open entries are written immediately (`open_rollups.spills`, once as a warning in the log); later values are added. Measured need see [Load target](ARCHITEKTUR.md#load-target). |
| Counters | `rows.rollups_5m`/`rollups_1h` count written rows; open intervals are in `open_rollups.entries`. |

Intervals are aligned to UTC: `bucket = at - at mod length`, start inclusive, end exclusive. An observation exactly on the boundary belongs to the new interval.

| Aggregate | Meaning |
|---|---|
| `count` | all observations, also those without a value |
| `missing` | observations without a value (`unavailable_reason`); never go into sum, minimum or mean as `0` |
| `degraded` | observations with quality `limited` or `unreliable` |
| `numeric_count`, `sum`, `min`, `max`, `mean` | numeric values only; `mean = sum / numeric_count`, `null` without numeric values |
| `values` | text values with count, e.g. `last_hop` (`self` or IEEE or `nwk:0x…`), `route_record` (relay list or `direct`), `request_outcome` (`ok`, `timeout`, …) |
| `histogram` | only for durations (unit `ms`) with at least one value: class number (as text) → count; missing otherwise, so that other aggregates stay unchanged |

**Categorical kinds:** there are no means for text values; every value is counted per interval. Shares follow from this (e.g. share of `timeout` in all requests, router usage via `last_hop`) with a traceable reference quantity `count`. The assignment follows the value type, not a fixed list of kinds. Changes between consecutive values (routing changes) cannot be derived from counts; the raw data and later the routing module remain responsible for that. **Durations:** numeric values with unit `ms` are additionally counted per duration class (`histogram`); median and p95 over any period are derived from this ([Metrics](#response-time-histograms-and-accuracy)).

### Retention and size limit

Runs every 60 seconds in `run` (also with a longer write interval), in small transactions (at most 20,000 rows or 50 devices per step; in the load test at the size limit 16 % less write load and half the cleanup time compared with 5,000 rows). Before every step a due write is carried out (interval or buffer size reached), so that cleanup does not hold up writing. A pass ends after 10 s; the time is checked before every step, so a run can exceed it by one step (measured up to about 0.5 s on NVMe). An aborted run continues after 1 s instead of only after a minute. Pause and close end a pass at the next step. The time source is the port `Clock` (tests with simulated time).

| Data | Default | Deletion rule |
|---|---|---|
| Raw measurements | 48 h | `at` older than the limit |
| 5-minute values | 14 days | interval start before the limit rounded down to 5 min, one range access on the primary key per device; only if the limit has moved since the last complete pass |
| Hourly values | 90 days | as above, by the hour |
| Events | 90 days | `at` older than the limit |
| ZeroStack history | like 5-minute values (14 days) | slot start older than the limit, per step at most one hour from the oldest slot (`purged_zs`); an hourly sum goes along as soon as its whole hour lies before the deleted range |
| Response times per way back | like 5-minute values (14 days) | hour older than the limit, per step at most one day from the oldest hour (`purged_ways`) |
| Limit | 1 GB (1 GiB) | Used pages of the main file (`(page_count - freelist_count) × page_size`, without WAL) above the limit: trimming happens in this order, oldest first in each case (`SHRINK_ORDER` in [`database.py`](../core/src/azd_core/storage/database.py)): 1. raw measurements older than 6 h, 2. 5-minute values older than 24 h, 3. hourly values older than 7 days, 4. ZeroStack history older than 24 h, 5. response times per way back older than 48 h, 6. remaining 5-minute values, 7. remaining hourly values, 8. remaining ZeroStack history, 9. remaining response times per way back, 10. events, 11. only last the newest 6 h of raw measurements, so that the limit always holds. **Why:** without protection the raw measurements would be pushed out completely at the load target (rollups alone need more than 1 GB there); 24 h of 5-minute values and 7 days of hourly values cover the 24 h and 7 day views in their resolution. Per step: 20,000 raw measurements (index on `at`; rows with the same timestamp as the last one go along, so up to about 1.4 MB go per step; at the smallest limit of 16 MB up to about 9 % more is trimmed than necessary), 1 h of 5-minute values, 1 day of hourly values, 1 h of events. The oldest interval is looked up per device via the primary key and deleted per device, without scanning the table. Afterwards `incremental_vacuum` returns free pages to the file system, but only what lies above a reserve of 1/64 of the limit (16 MiB at 1 GiB, `VACUUM_RESERVE_DIVISOR`). **Why:** the free pages of every minute take up the next writes again; returning them every minute moved pages and cost 16 % of the bytes written at the limit. The file can therefore be larger than the limit by up to this reserve. |

Every deletion sets `purged_*` to the point in time up to which data may be missing. `system/status` shows this as `storage.purged_before`. If this point in time is closer than the configured retention, the limit has trimmed: `storage.effective_retention` (also in `storage/settings`) then names the retention actually reached (`raw_hours`, `rollup_5m_days`, `rollup_1h_days`, `event_days`, otherwise `null`), so that the interface can show it next to the setting.

### Deleting the data of a removed instance

**What:** Removing an instance (in HA also every reload of its entry) only disconnects it; its rows and its entries in the `azd-*.json` files remain. Only on explicit request for an instance that is no longer set up does `Core.delete_instance_data` delete them (`azd_core/instance_data.py`). **Why:** A reload or an accidental removal should cost nothing; conversely, the database and state files should not carry data of an instance that no longer exists forever.

- **Database:** `Storage.delete_instance` deletes in one transaction all rows of the instance from the tables in `INSTANCE_DELETES` ([`instance_db.py`](../core/src/azd_core/storage/instance_db.py)): `observations`, `rollups`, `rollup_values`, `rollup_hist`, `zs_buckets`, `zs_hours`, `way_times`, `way_changes`, `addresses` (via the devices of the instance), `event_devices` (via its events), `events`, `zs_instance`, `devices`. A test compares the list with all tables that have a column `instance_id`, `device_id` or `event_id`; a new table is noticed this way. Buffered data of the instance and its open intervals in memory are dropped. During a backup pause the request is rejected (`StorageError`). Raw measurements are found via the devices, i.e. without a matching index through the whole table; for large files this is a one-off longer write (in the worker, writing waits in the buffer meanwhile), the WAL grows by the deleted pages. Retention returns free pages step by step.
- **State files:** per service `remove_instance` (routing, network map, diagnosis rating, infrastructure, ZeroStack setting, task journal, energy scans without an open intervention, recording, background checks, firmware, online/offline changes), after which the file is written. `forget` on disconnecting keeps this data.
- **Buffer and WAL:** The buffer of the instance is only dropped after the `COMMIT`; if deleting fails, everything stays as before (rollback). Afterwards a `wal_checkpoint(TRUNCATE)` transfers the WAL into the main file (not during a backup pause, which rejects the deletion anyway), so that the large WAL of the deletion does not stay until closing.
- **Reload, restart, different base topic:** Diagnosis traces and open infrastructure problems of an instance that is not yet configured at startup stay in their files and are taken over as soon as the instance is connected (in HA the instances only arrive after the core start); the gap `azd_stopped` after AZD downtime then reaches every previously known instance once. They are only dropped via `remove_instance`. If the same instance ID gets a different base topic (HA: entry reconfigured, i.e. a different network), routing state, network map and firmware state start empty; for this the last used base topic is kept in `azd-routing.json` (`base_topic` per instance).
- **Scope in advance:** `Core.instance_data` names devices and events exactly, raw measurements estimated from the 5-minute values since `purged_raw` (without a table scan), and the entries per service.
- **Late events:** Running processes of the deleted instance (recovery after an energy scan, whose intervention deliberately stays, tasks running out, firmware reports) can still write single events with its ID afterwards; they are harmless and are offered for deletion again at the next start.
- **Backup during deletion:** The database is locked against a backup during deletion; the state files are written afterwards. If a backup starts exactly in between, it can contain a database without the instance and state files that still name it; after a restore it is offered for deletion again.

### Statistics queries

Shared code in [`aggregate.py`](../core/src/azd_core/storage/aggregate.py); SQLite and in-memory storage return identical results for the same data (test).

| Rule | Definition |
|---|---|
| Automatic resolution | `raw` up to a span of 2 h and only with `ieee`; `5m` up to 2 days; otherwise `1h`. If the chosen resolution does not reach back to `start` because of deletion (`purged_*`), the next coarser one that covers the period is taken; if none covers it, the one with the largest coverage. This gives 1 h → `raw` (with device) or `5m`, 24 h → `5m`, 7 and 14 days → `1h`. |
| Limits | `raw` at most 2 days and only with `ieee`, `5m` at most 35 days, `1h` at most 400 days. This way every single series fits on one page. |
| Pages | Series are sorted by `(ieee, kind)`. A page contains only whole series and at most 20,000 5-minute or hourly values. If further series follow, `truncated: true` and `next_cursor` (`<ieee>/<kind>` of the first series of the next page) are in the result; reading continues with `cursor`. The API (`stats/query`) wraps this position together with the resolved period, the resolution and `instance_id`/`ieee`/`kind` into a cursor of its own, so that all pages show the same time window; a cursor for different parameters is rejected. The database reads device by device via the primary key and stops as soon as the page is full. Measured: 300 devices × 3 kinds, 24 h: 0.06 s and 2.9 MB per page (previously undivided 38 MB). Raw values (one device only) are not split but cut to 10,000 points (`truncated: true`, summary complete). |
| Consistency | With `5m`/`1h` the period is extended to whole intervals (`start` rounded down, `end` rounded up) and reported as such in the result. Summary and intervals come from exactly this data. |
| Time slices (`max_slices`) | Internal only (`stats/series`), not via `stats/query`. The period is divided into at most `max_slices` (1–1000) slices of equal length made of whole intervals (`slice_ms` in the result); per kind there is one series with `ieee` `null`, whose `buckets` are the sums of all devices and intervals of a slice (counts, values, duration classes, minimum, maximum), plus `devices` = devices with at least one numeric value. Never `raw`, without pages, not with `summary_only`. The database sums in SQL (`GROUP BY` over the primary key ranges of all devices, plus open intervals in memory); `MemoryStorage` groups the same intervals in Python (`group_slices`), a test compares both. |
| Gaps | `gaps` lists (a) the deleted start (`reason: "retention"`, `from`, `to`) and (b) all `data_gap` events of the instance that lie in the period or start before it and reach into it with `details.to` (`reason`: `collector` or `storage_buffer`). `complete` is only `true` without gaps. |

### ZeroStack history

**What:** The telemetry of a ZeroStack coordinator ([API](API.md#zerostack-coordinator-telemetry)) in 5-minute slots in the database, queryable over 1 h, 24 h, 7 and 14 days (`zerostack/history`). **Why:** Until then it was only kept in memory (24 h); a restart lost it, and nothing could be compared over days, for example before and after a firmware update.

| Topic | Definition |
|---|---|
| Values per device and slot (`zs_buckets`) | Sums: `n`, `sent`, `fail`, `noack` (missing acknowledgement), `aps` (APS retries), `mac1`/`mac2`/`mac3` (sends with 1, 2, ≥ 3 MAC retries; without retry = `sent` minus these), `rssi_n`/`rssi_sum` (RSSI of the acknowledgements), `dup_aps`/`dup_nwk` (dropped duplicates), `topo_n` (reads of the device table containing this device), `topo_rssi_sum`, `topo_lqi_sum`, `topo_direct` (reads with `last_hop: "self"`); minima: `rssi_min`, `topo_rssi_min`, `topo_lqi_min`; `topo_hop_id` = last hop of the newest read (dictionary `labels`) |
| Values of the instance (`zs_instance`) | `dup_overflow` (sum), `topo_reads` (reads), `topo_entries` (largest table) |
| Source | The windows of the collector (`zs_link` per 60 s, `zs_duplicates` per read, `zs_topology` per read). **Counter overflow and coordinator restart:** only sums of these window values are stored; nothing is derived from running counters of the coordinator by taking differences. A restart of the coordinator only makes one window smaller, an overflow of a counter cannot create a jump (test with limit values and a restart in the middle of a slot). Assumption from the predecessor project: `SYS_ZS_DUP_STATS` reads and clears the duplicate counters; the 8-bit values per device and read (at most 255) are added up. |
| Open slots | Like the rollups: a slot stays in the memory of the core (`ZsHistory`) until it is closed 60 s after its end, and then goes into the write buffer once (at most 20,000 slots); it is written with the normal write interval **in the same transaction as observations and events** (one commit instead of two, see write load). Later windows are added to the stored row. `Core.stop` and removing an instance hand over all open slots. On a hard abort the open slots (up to about 6 min) and the unwritten buffer are missing. Queries add the open slots. If opening the database fails, the in-memory fallback also takes over the buffered slots. Before a backup pause the open slots are not written (see "Backup (HA)"). |
| Lost values (gap) | What cannot be stored (buffer full, a row the database rejects, unwritten buffer on closing) is counted by `dropped_zerostack` in the storage status and, except on closing, per instance and slot in `zs_instance.dropped`. `zerostack/history` then reports `instance.dropped` and `complete: false`, the interface shows the gap. No `data_gap` event: the ZeroStack values are hints, not measurement series of the rating, and should not change "stable since" and the gap statistics. The list of gaps is limited to 10,000 slots; beyond that only `dropped_zerostack` counts. |
| Key and query | Primary key `(bucket, device_id)`, slot first as with the raw value index (version 5): a write only touches the newest pages, deletion works at the start. One device is read slot by slot via the primary key (`ZS_DEVICE_SQL`, test with `EXPLAIN QUERY PLAN`), all devices of an instance via `GROUP BY` over the period. **Hourly sums** (`zs_hours`, version 7): completed hours (60 s after the end of the hour) are summed once from `zs_buckets` at the next write with ZeroStack slots; a late slot of an hour already summed goes into both tables in the same transaction. The 7 and 14 day view of all devices reads the summed hours from `zs_hours` (one row per device and hour instead of twelve) and only the rest from `zs_buckets`. Measured (desktop, 100 devices × 14 days, median of 5): 14 days all devices 705 → 66 ms, 7 days 350 → 32 ms; 24 h and a single device unchanged (47 or 41 ms). `MemoryStorage` returns the same from the 5-minute slots (test). |
| Storage need (measured 2026-12-24, NVMe, without WAL) | about 50 bytes per device and slot (48.7 bytes at 88 devices × 14 days = 354,816 rows, 17.3 MB; 52.3 bytes at 1,024 devices × 1 day). At most one row per device and 5 min, even with a shorter read interval of the device table. With 14 days of retention therefore about 17 MB for a network like the user's (88 devices, all in every slot), about 210 MB at 1,024 devices. The hourly sums add about 9 % (100 devices × 14 days: 21.2 → 23.1 MB). |
| Write load (measured 2026-12-24, WAL bytes actually written) | A completed slot of 100 devices in its own transaction wrote about 36 KB of WAL on average (8–9 pages of 4 KB: leaf pages of `zs_buckets` and `zs_instance`, parent pages, pointer map and header page when the file grows), i.e. about 10 MB per day. In the same transaction as the observations it is about 5.5 KB less per slot, the hourly sums included (simulation 6 h, writing every 120 s with 200 observations, 73 slots: 2.84 → 2.77 MB WAL per hour in total), i.e. about 8.8 MB per day. The ZeroStack write load depends on the number of writes with new slots: up to a 5 min write interval each such write carries one slot; only a longer interval (write profile for SD cards) combines several slots in one write and lowers it. Measurement tool: time lapse with `Database` and automatic checkpoint switched off, WAL growth in frames of page size + 24 bytes. |

### `MemoryStorage` (scope)

[`memory.py`](../core/src/azd_core/adapters/memory.py) fulfils the same port for tests, replay and the command line: ring buffer (100,000 observations, 10,000 events) without rollups and without time-based retention; statistics are computed from the raw values in the buffer; what falls out of the ring buffer sets `purged_before`. Devices only persist within the same object (restart of the core in the same process), not across processes.

## Metrics

**What:** Definition of every metric that `stats/summary` returns ([`metrics/`](../core/src/azd_core/metrics/)). **Why:** Displayed numbers must be traceable (source, method, reference quantity, period, unit, minimum count, meaning), and different kinds of loss must not collapse into one "packet loss". A test compares this catalog with [`catalog.py`](../core/src/azd_core/metrics/catalog.py) and with the output of the API (`tests/core/test_metrics.py`).

### Common rules

| Rule | Definition |
|---|---|
| Device and instance | Per device under `devices[].metrics`; for the instance under `network`. `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes` and `retries` exist on both levels: the instance values combine the aggregates of all queried devices (counts and duration classes added, percentiles by the same method, `devices` = number of devices). |
| Period | `period` `1h`, `24h` (default), `7d`, `14d` (ends now) or `from`/`to` (at most 35 days). Rollups are always read: up to 2 days `5m`, above that `1h`; if the finer resolution has been deleted, the coarser one ([Statistics queries](#statistics-queries)). That is why median and p95 also exist for 7 and 14 days when the raw values (only 6 h at the load target) have long been deleted. Every metric names `start` and `end` (extended to whole intervals); all metrics of one answer have the same period. Only exception: `not_evaluable_messages` (`scope: since_core_start`, `start`/`end` `null`), because these counters are not stored per interval. |
| State | `state`: `ok` (value present), `insufficient_data` (below the minimum count, text "n of m", fields `n`/`attempts`/`counted` and `min_samples` or `min_counted`), `no_data` (nothing observed), `not_supported` (collector or adapter does not deliver the input data, from the capability `capabilities`), `not_countable` (report counting irregular), `unavailable` (input data fundamentally still missing, e.g. profile). Except for `ok`, the reason is in `reason`. Missing values are `null`, never `0`, never healthy, never success. Counts (`count`, `attempts`) are shown below the minimum count too; rates, means and percentiles are not. |
| Completeness | `complete` is `false` as soon as a gap lies in the period (`gaps` from `stats/query`: `retention`, `collector`, `storage_buffer`); `incomplete_reason` names the reasons. Gaps count neither as loss nor as outage: observations are simply missing in them, no metric counts them as failures. |
| Provenance | `provenance` per metric: provenance of its input values (`measured`, `coordinator`, `derived`, `estimated`). The observation time is the period (`start`, `end`). |
| Minimum counts | Configurable in `metrics` ([`MetricsSettings`](#metricssettings)): `min_samples` (default 5, as in the former project), `reports_min_counted` (50) and `reports_min_ok_pct` (90), `stable_min_history_min` (60). The answer names the applicable values under `settings`. |

### Response time histograms and accuracy

Durations (unit `ms`: `round_trip_time`, `queue_time`, `confirm_time`, `no_route_confirm_time`, `z2m_processing_time`) are additionally counted per class in every rollup (table `rollup_hist`). The 18 class boundaries are those of the former project: 5, 10, 20, 35, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10,000 ms, roughly logarithmic (ratio of neighbouring boundaries 1.33 to 2). Class `i` contains `(boundary[i-1], boundary[i]]`, class 0 everything up to 5 ms, class 18 everything above 10 s.

Percentiles are computed as in the former project: rank `q × n`, linear interpolation within the class the rank falls into; the highest occupied class only reaches up to the exact maximum. **Accuracy:** at most one class width (e.g. 35–50 ms, 200–300 ms, 1–1.5 s); `p50_class` and `p95_class` name the boundaries. p100 and a single value are exact. A test with known distributions proves the bound. Rollups from the time before schema 4 whose raw values had already been deleted at the update have no classes: the percentiles then come only from the values with classes (`histogram_count` smaller than `n`, `complete: false`, reason in `incomplete_reason`).

### Catalog

| Metric | Source | Method | Reference | Period | Unit | Minimum | Meaning |
|---|---|---|---|---|---|---|---|
| `response_time` | `round_trip_time` (measured in the Z2M process, call until answer including queue and adapter retries) | `p50`, `p95` from classes (see above), `max` exact; `n` = answered requests | answered requests | chosen period | ms | `min_samples` values | Time until a device answers. Failed requests have no response time and do not count as 0 ms. Battery devices that are not queried have no values (`no_data`). |
| `requests` | `request_outcome` | `attempts` = all observed requests with a result, `ok`, `success_rate` = `ok / attempts` in % | observed requests | chosen period | % | `min_samples` requests for the rate | Success rate of the requests from Z2M to the device. No rate without requests. |
| `unanswered_requests` | `request_outcome` | `count` = requests with result ≠ `ok` (including `coordinator_timeout`), `share` = `count / attempts` in % | observed requests | chosen period | % | `min_samples` requests for the share | "Unanswered requests", not packet loss. Split into `timeouts` and `error_classes`. |
| `timeouts` | `request_outcome` = `timeout` | `count`, `share` = `count / attempts` in % | observed requests | chosen period | % | `min_samples` requests for the share | Timeouts of the request in the adapter; kept apart from the other error classes. |
| `error_classes` | `request_outcome` | `counts` per class `no_route`, `no_ack`, `expired`, `busy`, `other`, `coordinator_timeout` (always named, also 0) and every further value | observed requests (`attempts`) | chosen period | count | none (count) | Error classes from the herdsman error texts. `coordinator_timeout`: the coordinator did not acknowledge the data request, not a device error. |
| `unconfirmed_requests` | – | – | – | chosen period | count | – | Always `not_supported`: collector contract v1 does not report requests without an expected answer. They therefore do not feed into any rate either. |
| `retries` | `retries` (Z-Stack only, capability `retries`) | `total` = sum of adapter retries, `requests` = requests with a value, `rate` = `total / requests`, `max` | requests with a retry counter | chosen period | count per request | `min_samples` requests | How often the adapter had to send again. `not_supported` on other adapters, not 0. Unit in the catalog `count`. |
| `link_quality` | `link_quality` (LQI reported by the coordinator per received frame) | `mean`, `min`, `max`, `n` | received frames | chosen period | LQI | `min_samples` frames | Reception quality of the last hop at the coordinator, not of the whole route. The scale depends on the adapter. |
| `signal_strength` | `signal_strength` (RSSI, capability `rssi`) | `mean`, `min`, `max`, `n` | received frames | chosen period | dBm | `min_samples` frames | Like `link_quality`; `not_supported` without RSSI data from the adapter. |
| `hop_count` | `hop_count` | `n`, `direct` (frames directly from the device, provenance `derived`, value 1), `estimated` (estimated from the remaining radius, quality `limited`), `mean`, `max` over both | frames with a hop value | chosen period | hops | `min_samples` frames | Estimated values never count as measured: as soon as one is included, `provenance` is `["derived", "estimated"]`. The estimate assumes a starting radius (`assumed_initial_radius`). |
| `report_gaps` | `report_sequence`, `reports_missed` (ZCL transaction numbers, capability `sequence`) | `counted` = `ok + repeat + gap + other`, `missed` = sum of `reports_missed`, `missed_pct` = `missed / (counted + missed)` in % | counted report frames | chosen period | % | `reports_min_counted` counted frames, of which at least `reports_min_ok_pct` % `ok`; otherwise `not_countable` without a number | Lost reports. Not the same as general packet loss: some devices share the counter across endpoints or use up numbers for messages to bound devices. |
| `missing_reports` | last sign of life of the device (diagnosis engine, in memory), `report_interval_min` of the effective profile | `count` = whole report intervals since the last sign of life (0 while one is running), `overdue_ms` = time beyond the first interval, plus `interval_min`, `last_seen` | device | only periods that end now | count | – | Missing expected reports. `unavailable` for periods that do not end now and without an expected report interval in the profile; `no_data` without a known sign of life since startup. Signs of life as for `availability`. |
| `availability` | Signs of life of the device: received frames and what follows from them (`link_quality`, `signal_strength`, `last_hop`, `hop_count`, `route_record`, `report_sequence`, `reports_missed`), `join_parent`, `z2m_processing_time` and answered requests (`round_trip_time` with a value). Failed requests, send status and confirmation times do not count | `intervals_with_data` = intervals (length `bucket_ms`) with at least one sign of life, `intervals_recorded` = intervals in which any device of the instance has any observation (AZD was capturing; independent of the device filter); `share` = ratio in % | recorded intervals | chosen period | % | 1 recorded interval and at least 1 sign of life | Share of signs of life. A device that reports rarely (battery, window contact) inevitably has a small share; this is only rated together with the report interval of its profile. Depends on the interval length of the resolution. |
| `data_gaps` | Events `data_gap` (collector batches missing, storage buffer overflowed); counters `batches_lost`, `collector_dropped_events` | `count`, `reasons` per cause, `unrecorded_ms` = duration of the gaps with a known period; `since_core_start` = the two counters since the start of the core | instance | chosen period (`since_core_start`: since start) | count | at least 1 recorded interval, otherwise `no_data` | MQTT and storage gaps. Not a loss and not an outage of devices. Deleted data (retention) does not count here but makes the period incomplete. AZD downtime, MQTT disconnects, messages dropped by the transport, collector restarts and events dropped by the collector are also a `data_gap` ([Self-diagnosis](#self-diagnosis)). `availability` nevertheless does not count such times against devices, because only intervals with data of the instance count as recorded. |
| `not_evaluable_messages` | counters `IngestStats` | `counts` of `batches_rejected`, `batches_bad_time`, `events_invalid`, `events_unknown_type`, `events_bad_time`, `events_unresolved_device`, `internal_errors`, `total` | instance | since start of the core | count | none | Messages AZD could not evaluate. Own period (see Common rules). |
| `stable_since` | ratings of the devices, infrastructure events, `data_gap` | Point in time since which no device network-wide was in "warning" or "critical" and no infrastructure event is open. `qualifier` `exact` (end of the last disturbance) or `at_least` (start of recording or end of a later capture gap); gap without an end: `no_data` "unknown"; ongoing disturbance: `stable: false` with `open[]` (open devices per level with IDs, open infrastructure kinds, each with the oldest start) and `disturbed_since` | instance | from the start of recording | point in time (UTC ms) | `stable_min_history_min` minutes of history | Never shows more stability than proven. Based on the stored `rating_changed` events of the diagnosis engine (at most 14 days back) and the capture gaps; a disturbance starts with `to_level` `warning`/`critical` and ends with `normal`. Without any rating: `insufficient_data`. If AZD did not run continuously, at most "since this start" applies (`at_least`). Open and ended infrastructure problems count as disturbances. Only without `ieee` and for periods that end now; otherwise `unavailable`. Computed by `stable_since()` in [`compute.py`](../core/src/azd_core/metrics/compute.py). |

### Response time series

**What:** `stats/series` delivers median and p95 of the response time per time slice for charts, for one device (`ieee`) or the whole instance ([`series.py`](../core/src/azd_core/metrics/series.py)). **Why:** The interface computes no statistics; it only draws what the core delivers.

| Rule | Definition |
|---|---|
| Period and resolution | as `stats/summary`: `period` or `from`/`to`; 5-minute values are read up to 2 days, hourly values above that. If the 5-minute values do not reach back to the start because of deletion, the same [automatic resolution](#statistics-queries) applies as for `stats/summary`: hourly values if they cover the period, otherwise the resolution that reaches further back (test: `tests/core/test_metrics_series.py`) |
| Time slices | The period is divided into slices of equal length made of whole intervals, at most `max_points` (default 150, at most 500). Examples with the default: 1 h → 5 min, 24 h → 10 min, 7 d → 2 h, 14 d → 3 h per slice (about 12, 144, 84, 112 slices). Because the period is extended to whole intervals as with `stats/query`, usually one slice is added; the last one can be shorter and contains the running interval. Every slice is in `points[]`, also without data |
| Values per slice | Duration classes of all intervals and (without `ieee`) all devices are added; `p50`, `p95` by the same method as [`response_time`](#response-time-histograms-and-accuracy), `max` exact, `n` answered requests, `attempts` and `unanswered` from `request_outcome`. If percentiles come only from a part of the values (intervals before schema 4), `reason` says so and `complete` of the series is `false` |
| State per slice | `ok`; `insufficient_data` (fewer than `min_samples` answered requests, no value, `n` stays); `outage` (at least `min_samples` requests, none answered; with fewer unanswered requests `insufficient_data`); `not_recorded` (no data and overlap with a capture gap from `gaps`; a gap without an end reaches to the end of the period); `no_data` (otherwise). Missing values are `null`, never 0. Gaps are neither loss nor outage |
| Overall state | `state` `ok` as soon as one slice has a value; otherwise `insufficient_data`, `not_supported` (capability `round_trips` not supported) or `no_data`, each with `reason` |
| Provenance | `provenance` `["measured"]`, unit `ms`; observation time `start`/`end` per slice |
| Load | Depending on the period the interface reloads the series every 1 min (1 h), 5 min (24 h) or 15 min (7 d, 14 d), plus after reconnecting and returning to the page. The storage sums all devices per slice in SQL (`max_slices`, [Statistics queries](#statistics-queries)): per kind only one row per slice arrives in Python instead of one per device and interval. The answer is about 25 KiB. Measured (development computer, SQLite with 499 devices, response times, request results and LQI in every interval; best of three queries each): 24 h 2.08 → 0.69 s, 7 d 2.00 → 0.70 s, 1 h 0.11 → 0.03 s, one device unchanged at about 5 ms; the answers were the same before and after. The work runs in the storage thread, not in the event loop |

### Task time shares

**What:** Durations that tasks and history show per task (`times`, [API](API.md#tasks-and-history)). **Why:** Waiting times must not appear as the device's response time, and displayed numbers need source and method. These are single values of a task, not statistics; they do not go into `stats/summary`.

| Value | Source | Method | Unit | missing if |
|---|---|---|---|---|
| `total_ms` | AZD | end − creation of the task | ms | task active or only observed (`total_reason` `observed_end_only`) |
| `queue_ms` | AZD | waiting for free radio of the instance (radio coordinator), monotonic clock | ms | never waited: `0` |
| `wake_ms` | AZD | waiting for a battery device to wake up | ms | not a battery device |
| `response_ms` | AZD, measured | first send until the first device message | ms | no answer |
| `radio_ms` | collector | `ROUND_TRIP_TIME` (`rtt_ms`, adapter including the zigbee-herdsman queue) of the device from the first send; approximation | ms | no collector value (`radio_reason` `no_collector_data`) |
| `z2m_ms` | computed | `response_ms` − `radio_ms` (MQTT and Zigbee2MQTT), not less than 0 | ms | one of the two values is missing |

### Test results (active tests)

**What:** Response times and error codes of the active tests ([API](API.md#active-tests)). **Why:** Displayed numbers need source, method and period. These are values of one test in the result of the task (history, `azd-operations.json`), not statistics; they do not go into `stats/summary`. Results of the background checks are kept in `azd-background.json` next to the database (at most 2000 per instance, written at the earliest 15 min after a change and on shutdown, [API](API.md#active-tests)).

| Value | Source | Method | Unit | Period | missing if |
|---|---|---|---|---|---|
| `answers[].ms` | AZD, measured | sending `<name>/get` until the device message with the queried key (includes MQTT and Zigbee2MQTT), monotonic clock | ms | one query | no answer (`code`) |
| `answers[].radio_ms` | collector | `ROUND_TRIP_TIME` of the device from sending (0.25 s tolerance) | ms | one query | no collector value |
| `answers[].code`, `status` | Zigbee2MQTT (`bridge/logging`), AZD | classification of the error text (`no_route`, `mac_no_ack`, …; coordinator status such as `zstack:0xcd`); `timeout` after `test_answer_timeout_s` | – | one query | answer received |
| `median_ms`, `max_ms` | computed | median or maximum of the answered queries of one device | ms | one test | no answer |
| `slowest_ms` (router test) | computed | largest `max_ms` of all devices | ms | one test | no answer |
| `offline_suspected` | computed | no answer and no passive message for `offline_quiet_s` | – | test | answer received (`null`) |
| `wake_wait_ms`, `radio_wait_ms` (wake-up test) | AZD | waiting for wake-up or for free radio; never count towards the response time | ms | one probe | – |
| `sections.z2m_mqtt_ms` (end-to-end) | computed | `ms` − `radio_ms` | ms | one query | no collector value |

### Relative channel energy (Energy Scan)

**What:** Received energy per Zigbee channel 11–26, measured by the coordinator during an energy scan ([API](API.md#energy-scan-and-channel-analysis)). **Why:** Hint at interference from Wi-Fi, Bluetooth or microwaves before a channel change.

| Value | Source | Method | Unit | Period | missing if |
|---|---|---|---|---|---|
| `values["<channel>"]` | coordinator (Z-Stack, `ZDO_MGMT_NWK_UPDATE_NOTIFY`) | mean of the raw values 0–255 over `sweeps` passes, × 100 / 255, one decimal place | % (relative, not dBm) | measuring time per channel by `duration_exp` (about 0.25 s at 4), point in time `at` | channel not reported: `null`, never 0 |

The operating channel contains the network's own Zigbee traffic and is therefore higher. A measurement is a snapshot; the recommendation needs several measurements at different times of day (`recommendation`) and does not rate a single measurement as red/yellow. Wi-Fi channels 1, 6 and 11 are only shown as frequency position (`wifi_overlap`: 1 → 11–14, 6 → 16–19, 11 → 21–24), not measured.

**Storage location:** `azd-energy-scan.json` next to the database (`version` 1, `installation_id`, `scans` oldest first, `interventions` per instance, `last_interruption`), written atomically. It is part of the HA backup of the folder `/config/azd/`.

### Entity values

**What:** Values of the HA entities ([`automation/values.py`](../core/src/azd_core/automation/values.py)). **Why:** Automations need few, clearly defined diagnostic values; each one is a view on a metric above or on the diagnosis engine, not a new statistic. Common: if a value is missing, it is `null` with `state` and `reason`; `provenance` and `observed_at` are included. No sensor readings of the devices (test `test_values_carry_no_sensor_data`).

| Value | Source | Method | Period | Unit | missing if |
|---|---|---|---|---|---|
| `network_state` | last background rating (`counts`), open infrastructure problems (`coordinator_unresponsive`, `mass_outage`, `host_transport`, `z2m_offline`) | `critical` with an open problem, otherwise the worst category among `critical`, `warning`, `watch`; `ok` only if at least one device is `ok` | `period` of the engine (default 24 h) | – | no rating yet (`unavailable`) or no device ratable (`insufficient_data`) |
| `conspicuous_devices` | as above | number of `critical` + `warning` | as above | devices | no rating yet or no device rated (then `insufficient_data`, not 0) |
| `coordinator` | `coordinator_state` of the self-diagnosis | `true` for `ok`, `false` for `unresponsive`; `observed_at` = time of the last radio frame (`last_frame_at`), not of the query | current | – | Zigbee2MQTT offline, capture disturbed, no frame yet (`reason` from there) |
| `response_time` | [`response_time`](#catalog) | `p50` (attributes `p95`, `max`, `n`) | 1 h (`ENTITY_PERIOD`) | ms | as the metric |
| `unanswered_requests` | [`unanswered_requests`](#catalog) | `share` (attributes `count`, `attempts`) | 1 h | % | as the metric |
| `retry_rate` | [`retries`](#catalog) | `rate` (attributes `total`, `requests`, `max`) | 1 h | retries per request | as the metric; Z-Stack only |
| `bottleneck_routers` | `routing/routers` | number of `bottlenecks` (attribute `critical_dependencies`) | 1 h | routers | routing state not `ok` |
| `devices_total`, `devices_online`, `devices_offline`, `devices_unknown`, `devices_missing`, `devices_excluded` | availability of the inventory, known devices ([Outages](#outages)), effective profile ([`device_status.py`](../core/src/azd_core/device_status.py)) | number of devices per state, without the coordinator (attribute `devices`, for `devices_total` `counts`); `availability_check` off, `regularly_unpowered` or `disabled` means excluded | current | devices | Zigbee2MQTT or ZHA not reachable, or no device list yet (`unavailable`); online and offline also if no availability is reported for any device (`insufficient_data`) |
| `network_problem`, `communication_failure` | open infrastructure problems as for `network_state`; availability | `network_problem`: any of them; `communication_failure`: `coordinator_unresponsive`, `z2m_offline`, `zha_offline` or all actively checked devices offline (at least 3) (attribute `causes`) | current | – | no problem open and Zigbee2MQTT or ZHA not reachable |
| `category` (device) | `diagnostics/evaluate` with `ieee` | category (attributes `level`, `flags`, `profile`) | `period` of the engine | – | device not rated |
| `router_uses` (router) | `routing/routers` | `uses` (dependent devices); `0` if the router was never the last hop in the period (`note`) | 1 h | devices | routing state not `ok` or device unknown there |

## Diagnostic profiles

Limits and monitoring functions per device type and device. Code: [`azd_core/profiles/`](../core/src/azd_core/profiles/). The profiles are part of the versioned configuration model (section `diagnostics` in `CoreConfig`) and are stored in Home Assistant in `.storage/azd.settings` (together with `storage`, `metrics` and `operations`). If a section there is invalid on loading, the default applies to that section only; its stored content is kept unchanged under `rejected` and is not overwritten by the next save. The rating itself (flags, categories) is described in the section [Diagnosis engine](#diagnosis-engine); this section covers fields, inheritance, assignment and suggestions.

### Structure

```json
{
  "version": 1,
  "global": {"<field>": "<value>"},
  "instances": {
    "<instance_id>": {
      "settings": {},
      "profiles": {"<profile_id>": {"name": "…", "settings": {}}},
      "devices": {"0x…": {"profile": "auto", "settings": {}}}
    }
  }
}
```

- Every level stores only what is set on it. An empty value (`null`, `""`) inherits and is not stored; inherited values are never frozen, so later changes of the parents keep taking effect.
- Profiles, device settings and assignments apply per instance. Devices are addressed by IEEE; renaming in Z2M changes nothing. Entries of instances that are not (or no longer) configured are kept, like the history; in HA the instances are only added after the settings have been loaded.
- `profile` of a device: `auto` (default, automatic assignment), `none` (no profile, only global and instance values) or a profile ID. `auto` and `none` are blocked as profile IDs.
- Limits: at most 100 own profiles and 2000 device entries per instance; profile ID `[a-zA-Z0-9_-]{1,64}`; name at most 100 characters, required for own profiles, optional for default profiles (otherwise a translated name in the interface).

### Inheritance

Order from general to specific: built-in default (`default`) → `global` → `instance` → built-in values of the default profile (`standard_profile`) → own values of the profile (`profile`) → `device`. Every effective value carries its source (`{"value", "source"}`).

**Coupling:** If `watch_ms` or `watch_p95_ms` is set on no level, but `response_ms` or `response_p95_ms` is, the watch limit follows the response limit and carries `coupled_to`. Example: a thermostat with 1500/25000 ms has watch 1500/25000 ms, so 600 ms is not `watch`. An explicitly set watch value inherits independently.

**Consistency:** In every effective combination `watch_ms ≤ response_ms`, `watch_p95_ms ≤ response_p95_ms` and `failed_pct ≤ failing_pct` hold. Checked are the global values (alone and with every default profile, for instances without their own level), every instance, every profile (built-in and own) and every stored device; a device on `auto` against every default and fallback profile. A contradictory change is rejected completely, the old state stays.

### Fields

Ranges inclusive; integer fields reject fractional numbers with the field name (integral floating point numbers such as `10.0` are stored as `10`); `bool` does not count as a number. Origin: former project = `diagnostic_policy.py` of the former project, decision = deliberate choice of the project, new = with a reason. `null` as the default means "not set, not rated" (no invented limits).

| Field | Group | Type | Default | Range | Unit | Origin |
|---|---|---|---|---|---|---|
| `response_ms` | response time | number | 400 | 0–60000 | ms | former project (`LATENCY_SLOW_P50_MS`), limit for the typical response time (median) |
| `response_p95_ms` | response time | number | 1000 | 0–60000 | ms | former project (`LATENCY_SLOW_P95_MS`) |
| `watch_ms` | response time | number | 200 | 0–60000 | ms | former project (`LATENCY_WATCH_P50_MS`), occasional delay |
| `watch_p95_ms` | response time | number | 500 | 0–60000 | ms | former project (`LATENCY_WATCH_P95_MS`) |
| `failed_pct` | loss | number | 10 | 0–100 | % | former project (`LATENCY_UNRELIABLE_FAIL_RATIO`) |
| `failing_pct` | loss | number | 50 | 0–100 | % | former project (`LATENCY_FAILING_RATIO`) |
| `lost_pct` | loss | number | 2 | 0–100 | % | former project (`LATENCY_LOSING_MIN_PCT`), lost reports |
| `retry_pct` | retries | number | 20 | 0–100 | % | former project (`LATENCY_UNRELIABLE_RETRY_RATIO`) |
| `link_retry_pct` | retries | number | 30 | 0–100 | % | former project (`LATENCY_ZS_RETRY_RATIO`), retries of the coordinator |
| `min_rssi` | signal | number | −85 | −130–0 | dBm | former project (`LATENCY_ZS_WEAK_RSSI`) |
| `min_lqi` | signal | integer | 50 | 0–255 | lqi | field of the former project with the default of the fixed LQI levels (below 50 "weak"); the former project had 55. Warning threshold for `weak_signal`; the display levels stay fixed. Open: whether the field should stay configurable |
| `max_hops` | hops | integer | 4 | 1–32 | hops | former project (`LATENCY_FAR_HOPS`) |
| `report_interval_min` | report interval | integer | `null` | 1–43200 | min | new: depends on the device type, therefore not set globally; battery default profiles see below |
| `rejoins` | network joins | integer | 1 | 1–1000000 | count per sliding hour | former project (there per health window); time reference a sliding hour within the period as for `route_changes`, resolution the health interval of Z2M (default 10 min) |
| `route_changes` | routing | integer | 20 | 0–1000000 | count/h | former project (`LATENCY_ROUTE_EVENTS_PER_HOUR`) |
| `availability_check` | availability | bool | `true` | – | – | new: the Z2M availability state is evaluated, can be switched off |
| `min_availability_pct` | availability | number | `null` | 0–100 | % | new: minimum share of intervals with a sign of life (metric `availability`); depends on the device type, therefore not set |
| `regularly_unpowered` | availability | bool | `false` | – | – | decision: device is cut from power regularly (wall switch), set by hand only; effect under [Regularly unpowered devices](#regularly-unpowered-devices) |
| `min_samples` | minimum count | integer | 5 | 1–1000000 | count | former project (`LATENCY_MIN_SAMPLES`); a set value replaces rule-specific minimum counts |
| `background` | checks | bool | `false` | – | – | decision: background checks off by default |
| `excluded_warnings` | exclusions | list | `[]` | warning keys below | – | former project |
| `excluded_warnings_inherit` | exclusions | bool | – | – | – | new: `true` next to an own list means "use the parent's list, suspend the own selection" |

`route_changes` (former project 20/h) applies per sliding hour to the device rating (`route_unstable`); flapping (12 changes in 10 min) is a separate hint `route_flapping` with the engine settings `flapping_changes` and `flapping_window_min`.

### Warning exclusions

Keys (former project, 19): `slow`, `watch`, `failing`, `unreliable`, `losing_reports`, `held_back`, `slow_route`, `route_unstable`, `path_varies`, `far`, `behind_weak_relay`, `link_retries`, `weak_signal`, `dup_repeats`, `rejoins`, `address_changes`, `silent`, `offline`, `not_answering`. `offline` (availability warning) and `not_answering` (missing answers) are separate. An exclusion only removes the flag, never the measured value.

The list of the most specific level that carries `excluded_warnings` without `excluded_warnings_inherit: true` applies (device → profile → instance → global → none). An empty list is an own selection "exclude nothing" and not inheritance. `excluded_warnings_inherit: true` keeps the own list for switching inheritance off again. Switching off inheritance automatically when the selection changes is the job of the editor; the core stores what the editor sends. `diagnostics/effective` returns the effective list including its source (`source`) and whether the own level inherits (`inherited`) immediately after every change.

### Default and fallback profiles

Built in and not stored (no freezing). Own values override them; "reset" removes the own values, they cannot be deleted. The profile IDs avoid sensor names, so that no API answer contains one.

| ID | Kind | Device type | built-in values | Origin |
|---|---|---|---|---|
| `router` | default | pure router (repeater) | none | former project (`routers`, without own values) |
| `light` | default | lamp | none | former project (`lights`) |
| `switched_light` | default, by hand only | light behind a wall switch | `regularly_unpowered` `true` | new: user decision of 2026-12-26; never assigned automatically |
| `plug` | default | plug | none | former project (`plugs`) |
| `motion` | default | motion sensor | `report_interval_min` 1500 | Z2M default `availability.passive.timeout` (1500 min) for battery devices |
| `climate_sensor` | default | temperature sensor | `report_interval_min` 1500 | like `motion` |
| `door_window` | default | window contact | `report_interval_min` 1500 | like `motion` |
| `remote` | default | remote control | none | new: remote controls only send on a button press, a report interval would be invented |
| `thermostat` | default | radiator thermostat | `response_ms` 1500, `response_p95_ms` 25000, `report_interval_min` 1500 | response limits: new; example values of the former project for thermostats (DIAGNOSTIC_PROFILES.md, check 9). The default profile of the former project was empty; taking it over as a built-in default is still to be confirmed by the user. Report interval like `motion` |
| `fallback_router` | fallback | router without a clear category | none | choice of the project |
| `fallback_mains` | fallback | mains-powered end device | none | choice of the project |
| `fallback_battery` | fallback | end device with battery or unknown power source | `report_interval_min` 1500 | value like `motion` |

### Automatic assignment

From inventory traits of `bridge/devices`: device type, power source, input and output clusters of the endpoints and the kind of exposes, reduced to categories (`BridgeMirror.profile_tokens_of`, names only, never measured values). Order of the rules, the first match applies:

| Rule | Profile | Reason (`reason`) |
|---|---|---|
| type `Coordinator` | `fallback_router` | `coordinator` |
| expose `climate` or cluster `hvacThermostat` | `thermostat` | `category_heating` |
| expose `light`, cluster `lightingColorCtrl` or `lightingBallastCfg` | `light` | `category_lighting` |
| switch (expose `switch` or cluster `genOnOff`) **and** metering (`power`/`energy`/`current` or `seMetering`/`haElectricalMeasurement`), not battery | `plug` | `category_switched_metering` |
| only without actuator and without other sensors (water, smoke, gas, vibration, CO): motion (`occupancy`/`presence`, `msOccupancySensing`) | `motion` | `category_motion` |
| likewise: open/close contact | `door_window` | `category_open_close` |
| likewise: expose `action` or a battery device that only sends `genOnOff`/`genLevelCtrl`/`genScenes`/`lightingColorCtrl` | `remote` | `category_buttons` |
| likewise: temperature/humidity (`msTemperatureMeasurement`, `msRelativeHumidity`) | `climate_sensor` | `category_climate` |
| type `Router` with a definition but without functional exposes (sub-features of neutral exposes such as `update` do not count) | `router` | `dedicated_router` |
| other `Router`, also without a definition (unsupported device) | `fallback_router` | `router_unclassified` |
| `EndDevice` with mains power | `fallback_mains` | `end_device_mains` |
| mains power, type unknown | `fallback_mains` | `mains_type_unknown` |
| battery | `fallback_battery` | `end_device_battery` |
| power source unknown | `fallback_battery` | `power_source_unknown` |
| device not in the inventory (only seen by the collector) | `fallback_battery` | `no_inventory` |

`evidence` names the deciding traits (`cluster:<name>`, `expose:<category>`, `output:<cluster>`). Assumption: with an unknown power source the more lenient battery fallback profile is chosen, so that no device is wrongly rated by mains device standards. A switching actuator without metering (relay, in-wall switch) deliberately gets no plug profile but `fallback_router`. Mains-powered presence sensors and climate devices get `motion` or `thermostat` and thus the battery report interval of 1500 min; this is lenient for them but creates no false warning (own profile if needed).

### Profile suggestions

Read-only, nothing changes before `diagnostics/suggestion/apply`. Data basis: metrics from `stats/summary` over the last 14 days. Minimum history 7 days (there is data in the range 14 to 7 days before now) and at least 100 answered requests: fixed. The window of 14 days is new (longest period of `stats/summary` with fixed periods) and also fixed. Method (new): the suggested values are the upper boundaries of the histogram classes in which the observed median or p95 lies, i.e. no extra margin; only for limits the device exceeds today, and only if the share of unanswered requests is at most the effective `failed_pct` ("reliable"). If an observed value lies above the largest class (10 s), the upper boundary for this field is missing: it is listed in `out_of_range` and not suggested, while the other field still is (so a thermostat with p95 above 10 s still gets a median suggestion). A profile suggestion takes the largest class upper boundary of the devices of the profile that have enough reliable data themselves; if one of them lies outside, the field is dropped. States: `suggested`, `within_limits`, `out_of_range`, `insufficient_history`, `insufficient_data`, `unreliable`; all except `suggested` without values.

## Diagnosis engine

Rating of every device according to its effective diagnostic profile. Code: [`azd_core/diagnosis/`](../core/src/azd_core/diagnosis/) (`rules.py` pure rules without input and output, `engine.py` data retrieval, hysteresis and events, `health.py` network state from `bridge/health` and `bridge/event`, `settings.py` engine settings). It is based on the same metrics as `stats/summary` ([Metrics](#metrics)); the engine measures nothing itself and sends nothing to Zigbee2MQTT. Ratings are not stored but recomputed from the stored data at every query; changed limits therefore take effect immediately, also retroactively. Only the events `rating_changed` and `pairing_failed` are stored.

### Categories

Every device has exactly one category: `critical`, `warning`, `watch`, `ok` or `insufficient`. The category follows from the most severe reason (`severity` `critical` > `warning` > `watch`); reasons with `info` are hints and do not change the category. Without a reason a device is `insufficient` as long as it is in the settling time or has fewer measured values than `min_samples` (reason `settling` or `insufficient_data` with `n of min_samples`), otherwise `ok`. "No data" is never "healthy": missing requests are listed under `unrated` as `answers: not_measured` or `not_supported`, missing signal values as `signal: signal_unrated`.

**Backend without response times:** If the backend of an instance cannot measure answers at all (feature `response_times` missing), a device is never `ok`. Without a reason it is `limited` as soon as it has enough measured values or is known to be online, otherwise `insufficient`. After a restart the settling time then ends by time alone. With Zigbee2MQTT nothing changes; there `limited` never occurs.

For events and the status band the level `level` applies: `critical` → `critical`, `warning` → `warning`, everything else → `normal`.

### Reasons

Every reason carries `code`, `exclusion` (warning key that excludes it), `severity`, `certainty` (`observed` fact, `suspected` suspicion, reported separately), `cause`, `values` (measured values), `reference` (limits including the minimum count), `start`, `end` and, for duration-dependent reasons, `persistent` and `duration_ms`.

| Code | Condition (limits from the profile, otherwise engine setting) | Level | Exclusion |
|---|---|---|---|
| `slow` | p50 ≥ `response_ms` or p95 ≥ `response_p95_ms` of the response time, route discoveries taken out | `warning` if persisting ≥ `persist_min`, otherwise `watch` | `slow` |
| `watch` | p50 ≥ `watch_ms` or p95 ≥ `watch_p95_ms`, but not `slow` | `watch` | `watch` |
| `failing` | ≥ `failing_min_attempts` requests, unanswered ≥ `failing_pct` %. Not counted (neither attempt nor failure, reported under `values.not_counted`): `coordinator_timeout` (not a device error) and, for end devices, `expired` (sleeping device did not ask its parent in time); if nothing is left: `unrated` `answers`/`only_not_device_failures` | `critical` if persisting, otherwise `watch` | `failing`; `not_answering` takes failed attempts out of the rating completely |
| `unreliable` | ≥ `unreliable_min_attempts` requests (counted as for `failing`), unanswered ≥ `failed_pct` % or retries ≥ `retry_pct` per 100 requests; `values.by` names the trigger, `values.error_classes` the most frequent error class | `warning` if persisting, otherwise `watch` | `unreliable` |
| `losing_reports` | ≥ `losing_min_missed` lost reports and share ≥ `lost_pct` %, only with reliable counting | `warning` if persisting, otherwise `watch` | `losing_reports` |
| `held_back` | p50 of the Z2M processing time ≥ `held_back_ms` with ≥ `held_back_min_reports` values; not for devices with `debounce` in `bridge/info` (their time includes the debounce): then `unrated` `held_back`/`debounced` | `watch` | `held_back` |
| `weak_signal` | LQI mean < `min_lqi` or RSSI mean ≤ `min_rssi`, only if the device is heard directly: with last hops only if all frames in the period had `self`, otherwise mean hops < 1.5 (fixed); never from the coordinator's view of a relay. Without hop values and last hops only `suspected`, because the link of a relay may be meant then | `info` if all requests (≥ `min_samples`) were answered and retries are below `retry_pct`/2, or if only `suspected` (missing hop data, for example with adapters without a last hop, does not make a device conspicuous), otherwise `watch` | `weak_signal` |
| `far` | typical hop count (most frequent, otherwise mean) ≥ `max_hops` with ≥ `far_min_samples` values, only from measured hops: heard directly or estimate confirmed by route records (`values.basis` `direct`/`route`, [Hops](#hops)); unconfirmed estimates give no reason but `unrated` `far`/`hops_estimated` | `watch` | `far` |
| `route_unstable` | route changes (consecutive differing cleaned route records, raw values at most 2 days) ≥ `route_events_min` and within one sliding hour of the period ≥ `route_changes` (peaks count, no average over the period); `values` `max_per_hour`, `hour_start`, `hour_end`, `reference.window` `sliding_hour`; `route_changes` 0 switches the check off | `watch` | `route_unstable` |
| `route_flapping` | ≥ `flapping_changes` (12) route changes within a sliding window of `flapping_window_min` (10) min (11 do not yet give a hint) | `info` | `route_unstable` |
| `path_varies` | ≥ `path_varies_min_frames` (20) frames with a last hop and no last hop with a share ≥ `path_varies_share_pct` (70) % | `info` | `path_varies` |
| `slow_route` | device behind a relay with `slow`, `failing` or `unreliable` (relay from the last route, otherwise last hop with a share ≥ 50 %); `values` `relay`, `relay_name`, `relay_category`, `relay_flags`, `via` (`route_record`/`last_hop`). Also computed when only the device is queried | `watch`, `suspected` | `slow_route` |
| `behind_weak_relay` | relay as for `slow_route` with an observed `weak_signal` | `info` | `behind_weak_relay` |
| `route_search` | confirmations with `NWK_NO_ROUTE` ≥ `route_search_ms`; these values are missing in p50/p95 | `info`, `suspected` | – |
| `dup_repeats` | ≥ `dup_min` repeated report numbers | `watch` | `dup_repeats` |
| `offline` | Z2M availability `offline` (only with `availability_check` and periods that end now); duration = now − the later of "reported offline" and the last sign of life; without both unknown and thus not persistent | `critical` if ≥ `persist_min`, otherwise `watch` | `offline` |
| `was_offline` | outages according to the backend that lie in or reach into the period and are over (only with `availability_check`; for older periods also one that still lasts at the end). No minimum duration of its own: the timeouts of Zigbee2MQTT or ZHA decide what is offline. `values` `count`, `total_ms`, `longest_ms`, `last_start`, `last_end`, `last_ms`, see [Outages](#outages) | `watch` | `offline` |
| `missing_reports` | the profile expects `report_interval_min` and at least one interval has passed since the last sign of life (like metric `missing_reports` `count` ≥ 1); without a known sign of life `unrated` `missing_reports`/`no_sign_of_life` | `warning` | `silent` |
| `low_availability` | share of signs of life < `min_availability_pct` | `watch` | `offline` |
| `unpowered` | only with `regularly_unpowered`: out of reach right now, or failed requests in times without a sign of life; `values` `now`, `last_seen`, `failed`, `no_route` | `info`, `suspected` | – |
| `long_silent` | only with `regularly_unpowered`: no sign of life for at least 7 days | `watch` | `silent` |
| `unpowered_router` | only with `regularly_unpowered`: other devices depend on this router (limits as for router usage); `values.devices` | `info` | – |
| `rejoins` | largest increase of `leave_count` (leaves followed by a rejoin) according to `bridge/health` within one sliding hour in the period ≥ `rejoins` and > 0 (`values` `count` = maximum per hour, `total` = increase in the period, `hour_start`; `reference.window` `sliding_hour`). The time of an increase is the receipt of the `bridge/health` that shows it; the same evaluation in the core applies to all views | `watch` | `rejoins` |
| `address_changes` | increase of `network_address_changes` according to `bridge/health` in the period > 0 | `watch` | `address_changes` |
| `silent_router` | router with `messages` = 0 in `bridge/health` | `watch` | `silent`, `not_answering` |
| `pairing_failed` | failed pairing | `watch`, `suspected` | – |

Recommendations (`recommendations`) are not reasons: `interference_or_distance` if the signal is good (LQI ≥ `min_lqi`, RSSI above `min_rssi`, ≥ `min_samples` values) and the retries are still ≥ `retry_pct`.

Differences from the former project: hops and signal are rated as a mean instead of a typical value (metrics); the retry rate refers to requests instead of frames; `weak_signal` only applies to directly heard devices, because otherwise the coordinator measures the link of the last router.

### Outages

**What:** AZD keeps every change between `online` and `offline` that Zigbee2MQTT or ZHA reports for a device ([`outages.py`](../core/src/azd_core/outages.py)). **Why:** The latest state alone hides an outage as soon as the device is back.

- **Storage `azd-availability.json`** next to the database: per instance `changes` (`{ieee: [[at, state], …]}`, at most 500 per device), `blind` (times without observation) and `blind_since`. Kept as long as the 5-minute values (14 days); the last state of a device stays.
- **Known devices** are in the same file as `known` (`{ieee: [name, missing_since]}`). A device enters with a finished interview. If it is gone from the inventory, `missing_since` is set, unless Zigbee2MQTT confirmed the removal (`bridge/response/device/remove`) or ZHA reported it within 10 minutes; then the entry is dropped. An incomplete ZHA reading is not compared. The entry stays without a time limit until the device is back or `availability/confirm_missing` drops it.
- **Without observation** is the time in which AZD, Zigbee2MQTT or ZHA was not running or the connection to the broker was down. It never counts as an outage.
- **State found:** Afterwards the backend reports every device again. A state from this time and the 60 s after it is `exact: false` in the history, because the change may have been earlier. An outage that begins like this is not named by `was_offline`; a device that is offline right now still gets `offline`.
- If an outage ends without observation, it is only known until that time began.

### Regularly unpowered devices

**What:** With `regularly_unpowered` the engine rates a device only for the time in which it was heard ([`power.py`](../core/src/azd_core/diagnosis/power.py)). **Why:** A lamp behind a wall switch is often rightly out of reach; requests in that time say nothing about the network. In a real recording (2026-12-24, 31.6 min) all 25 confirms with `NWK_NO_ROUTE` came from four such lamps that sent no frame in the whole time.

- **Without a sign of life** means: no storage interval with a sign of life for at least 15 min (kinds as for the metric `availability`), in `5m` resolution, from 2 days on in `1h`. The intervals right before and after belong to it, because the power went off or on somewhere inside them. The availability of Zigbee2MQTT is not needed.
- **Not counted** in that time are unanswered requests, their retries and long confirms, nor do they count for the duration of a disturbance. Answers, signal and failures in operation count as usual.
- **Dropped:** `offline`, `was_offline`, `missing_reports`, `low_availability` and `silent_router`. The hints `unpowered` and `unpowered_router` take their place.
- **`long_silent`:** "without power" and "broken" look alike, hence `watch` after 7 days without a sign of life. After a restart the time comes from the hourly values of the last 14 days; without a sign of life in them the oldest value of the device counts.
- The device doesn't count for `mass_outage`, neither as an outage nor as reference.
- Stored values and the metrics (`stats/summary`) stay unchanged, and so do the conditions of the profile suggestions. An outage below 15 min and an outage in operation above 15 min can't be told apart from switching off.

### Exclusions and minimum counts

An excluded warning key (`excluded_warnings`) only removes the reason; it is listed with `excluded_by` under `excluded`, the measured value stays in the metrics. The rule minimum counts (`failing_min_attempts`, `unreliable_min_attempts`, `route_events_min`, `far_min_samples`) apply as long as the device has no own `min_samples`; an own one (device or profile level) replaces them. If the total number of measured values is below an own `min_samples`, or the device is in the settling time, all reasons based on measured values (`slow`, `watch`, `failing`, `unreliable`, `losing_reports`, `held_back`, `route_unstable`, `far`, `weak_signal`, `dup_repeats`, `route_search`) are dropped and listed under `suppressed`; facts from Zigbee2MQTT (`offline`, health, pairing) remain.

Fixed values (new, not configurable): a device counts as "heard via routers" from a mean of 1.5 hops, provided there are no last hops (otherwise as soon as one frame did not have `self`); "transmits reliably despite a weak signal" means all requests answered and retries below half of `retry_pct`; a second error class is named if it makes up at least a third of the failures; raw values (route discovery, route changes) are read at most 2 days back.

Precedence of the rule minimum counts: with the default `min_samples` 5, a device with 4 requests, 2 of them unanswered, is `failing` and not `insufficient`.

### Duration, hysteresis, settling time

- **Duration:** For `failing`, `unreliable`, `slow` and `losing_reports` the engine measures the longest uninterrupted run of disturbed storage intervals (`5m`, from 2 days `1h`) in the period; gaps in between do not count. An interval is disturbed if it reaches the profile limit on its own: share of unanswered requests (without `coordinator_timeout`, for end devices without `expired`) ≥ `failed_pct`, retries per request ≥ `retry_pct`, at least one lost report, or mean ≥ `response_ms` or maximum ≥ `response_p95_ms`. From `persist_min` on the disturbance is `persistent`; a short disturbance stays `watch`. Without a measurable duration it counts as short. The rate itself applies over the whole period; a short total outage in 24 h can stay below it.
- **Hysteresis:** A new level is only reported once it has applied for `hysteresis_evaluations` evaluations in a row; then an event `rating_changed` arises. The hysteresis state survives restarts (see below, `azd-diagnosis.json`). If a disturbed device disappears (removed), a `rating_changed` with `category` `removed` closes the disturbance. The evaluation runs every `evaluate_every_min` minutes over the period `period` (the background loop checks every 30 s; in replay on the replay clock in the ingest path, deterministically).
- **Settling time:** After a restart of Zigbee2MQTT (`bridge/state` offline → online, in memory and as event `z2m_restarted`) or of the coordinator (`coordinator_reset`), a device is `settling` until `settle_min` has passed and `min_samples` measured values exist since the restart. A new run of only the collector (`collector_restarted`, for example after a reinstallation or update while Zigbee2MQTT stays online) does not trigger a settling time: it changes nothing in the radio network, the rating continues with the existing data; its recording gap stays recorded as `data_gap` (`source` `collector_restart`). **Why:** After a reinstallation of the collector all devices otherwise stood at "Not enough data", although hours of history were stored. Limit: if Zigbee2MQTT restarts while AZD is not running, AZD sees neither `bridge/state` offline nor `z2m_restarted`; then there is no settling time.
- **Rating before the restart:** If a device in the settling time would have no reason of its own (category `insufficient` only because of `settling`), the engine shows its rating over a period of the same length that ends immediately before the restart. It is computed from the stored values like every rating (nothing stored in addition) and carries `before_restart` `{restart_at, cause, start, end}`; `start`/`end` of the device are then those of the earlier period, the reason `settling` comes last in `reasons`. If the device could not be rated before either (too few values, or still in the settling time of an earlier restart), it stays `insufficient`. Facts after the restart (e.g. `offline`) take precedence: then the current rating applies. As soon as enough measured values exist since the restart, the engine rates anew. The background rating leaves devices with `before_restart` out of the hysteresis: the old rating shown creates no `rating_changed` and thus no notification, neither a new disturbance nor an all-clear. **Why:** Rarely sending devices stood as "Not enough data" for a long time after every real restart, and a reported disturbance could be reported as fixed during the settling time and reported again afterwards.
- **Hysteresis across restarts (`azd-diagnosis.json`):** Per device the engine remembers the last reported level and a still pending level with its number of evaluations ([`state.py`](../core/src/azd_core/diagnosis/state.py)). Stored per instance are `saved_at` and only devices that are not "normal without a pending level" (`{ieee: [reported, pending, count]}`), in `azd-diagnosis.json` next to the database (HA `/config/azd/`). **Why:** From the `rating_changed` events alone only the reported level could be restored; a pending level started from scratch after every restart, and an open disturbance got lost if size limit or retention had deleted its event. **Write load:** written only after a change of the rating states or the instances, at the earliest 15 min after it (changes in between share one write) and on shutdown, atomically; without a disturbed device and without a removed instance no file is created. An instance only goes into the file after complete restoration; until then its old entry stays unchanged. At startup the file applies; `rating_changed` events after its `saved_at` (crash after a change) set the reported level and drop the pending one. Without an entry of the instance in the file (first start after the update), restoration from the events happens as before. Entries of deleted instances are dropped at startup; unreadable files are set aside as `.broken`, invalid entries skipped (at most 20,000 devices). Without a database path (replay, tests) in memory only. Test: `tests/core/test_diagnosis_state.py`.

### Route discovery

Confirmations with `NWK_NO_ROUTE` and a confirmation time ≥ `route_search_ms` count as route discovery. Their number k is counted from the raw values; if these do not cover the whole period (raw values at most 2 days), it is estimated from the duration classes (`values.estimated`). Before p50/p95 of the response time the k largest values of the histogram are removed; this is an approximation, because response time and confirmation time are different observations.

### Network state and pairing

From `bridge/health` the engine reads only `leave_count`, `network_address_changes` and `messages` per device, from `bridge/event` only `device_joined` and `device_leave` with IEEE. The health counters run in Zigbee2MQTT since start or last reset; the engine remembers when a counter changed and counts the increases in the period (`reference` `period`). The first value ever seen has no known beginning (start of Zigbee2MQTT or last reset, perhaps days ago) and is only the baseline: counting starts from this point (`reference` `since_first_seen`, `since` = first value). A smaller value than before counts as a reset and counts from 0. A `device_leave` `pairing_leave_min_s` to `pairing_leave_max_s` seconds after `device_joined` gives the event `pairing_failed`. Health values and signs of life are kept in memory only; after a restart they are missing until the next report.

### Engine settings

Stored as `engine` in the section `diagnostics` of the configuration (HA `.storage/azd.settings`), only values that differ from the default; checked like the profiles. Changed via `diagnostics/engine/update` ([API.md](API.md#diagnosis-engine)). Origin: `former` = former project `const.py`, `decision` = deliberate choice of the project, `new` = newly defined.

| Field | Default | Range | Unit | Origin | Meaning |
|---|---|---|---|---|---|
| `period` | `24h` | `1h`, `24h`, `7d`, `14d` | – | new | rating period, equal to the default of `stats/summary` |
| `evaluate_every_min` | 5 | 1–60 | min | new | interval of the background rating (one storage interval) |
| `hysteresis_evaluations` | 2 | 1–10 | count | decision | evaluations a new level must hold |
| `persist_min` | 30 | 5–1440 | min | decision | from this duration a disturbance is persistent |
| `settle_min` | 15 | 0–240 | min | decision | settling time after a restart |
| `route_search_ms` | 6000 | 1000–60000 | ms | decision | confirmation time from which `NWK_NO_ROUTE` is a route discovery |
| `pairing_leave_min_s`, `pairing_leave_max_s` | 12, 20 | 1–600 | s | decision | window for a failed pairing; min ≤ max |
| `held_back_ms` | 100 | 1–60000 | ms | former | p50 of the Z2M processing time for `held_back` |
| `held_back_min_reports` | 5 | 1–100000 | count | former | minimum count for `held_back` |
| `failing_min_attempts` | 4 | 1–100000 | count | former | minimum requests for `failing` |
| `unreliable_min_attempts` | 5 | 1–100000 | count | former | minimum requests for `unreliable` |
| `losing_min_missed` | 3 | 1–100000 | count | former | minimum number of lost reports |
| `route_events_min` | 12 | 1–100000 | count | former | minimum number of route changes |
| `far_min_samples` | 10 | 1–100000 | count | former | minimum number of hop values for `far` |
| `dup_min` | 30 | 1–100000 | count | former | minimum number of repeated reports |
| `dependency_min_share_pct` | 50 | 1–100 | % | decision | minimum share of a router in the frames of a device for "dependent" |
| `dependency_min_messages` | 10 | 1–100000 | count | decision | minimum number of frames via the router for "dependent" |
| `dependency_max_age_h` | 24 | 1–336 | h | decision | last use at most this long ago for "dependent" |
| `bottleneck_pct` | 60 | 1–100 | % | former | bottleneck: more than this share of the devices with path data depends on the router |
| `flapping_changes` | 12 | 2–1000 | count | decision | route changes in the window for `route_flapping` |
| `flapping_window_min` | 10 | 1–1440 | min | decision | sliding window for `route_flapping` |
| `path_varies_min_frames` | 20 | 1–100000 | count | former | minimum number of frames with a last hop for `path_varies` |
| `path_varies_share_pct` | 70 | 1–100 | % | former | `path_varies` if no last hop reaches this share |
| `short_view_changes` | 20 | 1–10000 | count | decision | route changes in 2 h from which the path view automatically shows 2 h |
| `outside_devices` | `show` | `show`, `hide` | – | decision | devices only the collector knows: show them, or leave them out of lists, ratings and counts; recording goes on. Applies only once the Zigbee2MQTT inventory has arrived |

### Test rating

`rate_test` rates a manual test result (response times, failed attempts, retries) with the same limits of the effective profile (`slow`/`watch`, `failing`, `unreliable`). The counts stay unchanged; with `not_answering` excluded, failed attempts are shown but do not make the test fail.

## Routing analysis

Hops, last hop, router usage, path and parent per device. Code: [`azd_core/routing/`](../core/src/azd_core/routing/) (`chains.py` cleaning, windows and fixed levels, `precedence.py` source precedence, `usage.py` router usage, `history.py` route history, `state.py` last known route and parent history, `service.py` queries). Queries: `routing/routers` and `routing/device` ([API.md](API.md#routing-analysis)). Everything is passive: AZD only reads what the collector captures at the coordinator, and sends nothing. All values are the coordinator's view (`provenance` `coordinator`).

### Sources and direction

| Source | Observation | What it shows | Limits |
|---|---|---|---|
| Route record (`ZDO_SRC_RTG_IND`) | `route_record` | complete chain device → coordinator; relay closest to the device first | from ZeroStack 1.0.1 only arrives on a change of route or parent (deduplicated) and is therefore **not a traffic measure**; never counts as use of a router. "No new route record" usually means "route unchanged", not "unknown" |
| Last hop (`AF_INCOMING_MSG` `srcaddr`) | `last_hop`, `hop_count` | which node handed the frame to the coordinator; `self` = device directly | only names the last relay, never the intermediate stations. Hops = assumed starting radius − remaining radius + 1 (`assumed_initial_radius`, default 30): `derived` and exact for directly heard frames, otherwise `estimated` |
| Join (`ZDO_TC_DEV_IND`) | `join_parent` | parent at join | only at join or rejoin |
| Neighbour table (`Mgmt_Lqi`) | – | child entries, link quality per segment | not yet queried; the related fields are `unknown` with `needs_neighbor_or_routing_table` |
| Routing table (`Mgmt_Rtg`) | – | next hop per router destination, only entries `ACTIVE` | snapshot at query time, not for end devices; not "systematically too low" and not a measure of traffic |

**Direction:** Route record and last hop only describe the path **device → coordinator** (`direction` `device_to_coordinator`). For the way out coordinator → device there is no passive source; the display may show it at most as "presumably the reverse" (`reverse` `presumed_reverse`). Neighbour tables apply in the direction of their owner: a child entry in the table of router R means "R is the parent"; end devices are never parents.

**Cleaning:** From every relay list AZD removes the coordinator (`0x0000` or its IEEE) and duplicate relays (the first occurrence stays). Counted per instance, stored in `azd-routing.json` (`relay_cleaning`: `route_records`, `route_records_cleaned`, `coordinator_removed`, `duplicates_removed`, `devices_not_kept`). A relay without a known IEEE stays `nwk:0x….` and appears as unknown, never as a device that gets the address later.

### Source precedence

For every statement (parent, segment of a path) AZD collects claims `{value, source, rank, observed_at, reporter, estimated}` and decides:

| Rank | Source (`source`) |
|---|---|
| 1 | `route_record` |
| 2 | `join` |
| 3 | `last_hop` |
| 4 | `neighbor_table` (child entry) |
| 5 | `routing_table` (only `ACTIVE`) |

1. Per source the newest claim counts; with equal rank the newer one wins.
2. A higher-ranked source wins if it is not older than any differing lower-ranked one.
3. If a differing lower-ranked claim is newer, the result is `contradictory`: `value` is `null`, both are listed under `claims`, the differing ones under `conflicts`. AZD never guesses.
4. Matching sources confirm each other (`confirmed`). Without a claim: `unknown`.

`reliability` knows `confirmed`, `possibly_stale` (the last route if a later last hop does not match its last relay, `stale_reason` `later_last_hop_differs`), `contradictory`, `unknown` and `suspected` (only an estimate, see Parent; shown as "suspected", never as a fact).

### Parent

Only end devices have a parent in the sense of the display; for routers `parent.applicable` is `false`. Sources: first relay of the route record (without relays: coordinator), join, last hop `self` (→ coordinator) or a last hop at exactly 2 hops (→ this router; only measured hops, i.e. not estimated from the assumed starting radius unless route records have confirmed it), child entries. If several routers report the same child, the parent is `contradictory`, unless a route record or join is newer than all child entries. **Suspected parent** (decision of 2026-12-23): if no source names the parent, but the last frame came via exactly one relay according to the estimated hop count (assumed starting radius, not confirmed by route records), this relay is the suspected parent: `reliability` `suspected`, `certainty` `suspected`, `estimated` `true`, `suspected_reason` `last_hop_estimated_two_hops`. It does not go into the parent history and never counts as a fact. Without any information the parent is `unknown` with the hint `parent_unknown` and the time at which the device was last heard; this is not an error (in the real network for 7 of 59 devices). The parent history (`history`) keeps the last 20 changes with sources and period.

**Child aging:** routers with the Koenkk Z-Stack firmware switch child aging off (`zgChildAgingEnable = FALSE`) and keep child entries even if the child has long since moved; the coordinator does the same for Xiaomi/Aqara. A child entry therefore always carries the query time and the reporting router (`reporter`) and never beats a younger route record.

With ZHA, the parent history also takes the parent from the neighbor tables ZHA read (source `neighbor_table`), but only while exactly one current table names the device as child. Tables more than 9 hours older than the newest claim do not count. While two routers claim the same device, the last known parent stays.

### Hops

`hops.value` is the hop count of the last frame, `hops.distribution` the distribution in the period (`{hops, count, direct, estimated}`). Estimated hops count as measured (`basis` `route`) if route records confirm the assumed starting radius: a witness is a route record followed within 2 s by a frame with its last relay as the last hop; it matches if the estimated hops equal relays + 1. Confirmed with at least 3 matching witnesses and at least three times as many matching as differing ones. If all frames came directly, `basis` is `direct`; otherwise `assumed`. The hop table of the coordinator (`table_hops`) is never mixed in. Without the capability `hops` of the collector (EmberZNet, other adapters), hops, last hop and router usage are `not_supported`; the rest of the diagnosis keeps running.

### Router usage and dependency

Per router AZD counts the devices whose frames had it as the last hop: share, count, total and last use per device. A device is **dependent** (`dependent`) if the share is ≥ `dependency_min_share_pct` (50 %) with ≥ `dependency_min_messages` (10) messages and the last use is at most `dependency_max_age_h` (24 h) ago, otherwise **occasional** (`occasional`). `uses` = dependent devices. **Bottleneck:** more than `bottleneck_pct` (60 %) of the devices with path data depend on the router. **Critical dependency:** a device depends on exactly one router and no alternative was observed (no other last hop, no other last relay in the route record). This is a finding (`level` `finding`) only for routers and devices of unknown role; an end device normally has exactly one parent, for it it is only a hint (`hint`, decision of 2026-12-23). The reference quantity of the bottleneck is the "devices with path data" (`devices_with_path_data`); the interface names this number. Routers without observed traffic are listed separately with "no forwarded traffic observed" (`no_forwarded_traffic_observed`), never "does not route". With 99 % direct frames the path shows no relay: what counts is the last hop with the largest share, not the most recent one.

### Path and history

The path (`path`) comes from the last route record (`kind` `route_record`), otherwise from the most frequent last hop (`last_hop`) and otherwise `unknown`. Without a route record AZD invents no intermediate stations: between device and last relay there is a segment "unknown (n hops)" (`unknown`, `unknown_hops`). Every segment names source, point in time, age, direction, reliability and link quality; the latter is only known for the last segment if all frames of the sender came directly, otherwise `unknown`.

The history (`history`) shows per chain the time share, number of route records, periods and matching frames. Rare means a time share below 2 %. The stripe (`stripe`) compares per minute the last hop of the frames with the last relay of the applicable route (`match`, `deviates`, `no_route`, `no_data`); if more than 20 % of the minutes with frames deviate, AZD sets `banner`. Without a chosen period `routing/device` shows 24 h, with at least `short_view_changes` (20) changes in the last 2 h automatically 2 h with a reason. A route change is a route record with a different cleaned chain than the previous one; the first route record of a period is compared with the route known before it, because ZeroStack from 1.0.1 only reports on change. If the clear majority (> 50 %) of later frames deviates from the last relay of the route, the path follows the frames (`route_superseded`). Routers that only appeared as intermediate relays in route records carry `seen_only_in_route_records` instead of "no forwarded traffic observed".

### Last known route (`azd-routing.json`)

Per instance and device AZD keeps the last route (`relays`, `at`, `first_seen`, `records`), the last join, the last hop, the parent history (at most 20) and the last 50 route changes. The file lies next to the database, is written atomically on shutdown and during operation and survives restarts: after a new route, a new join parent, parent entry or a new source for it, the first last hop of a device and a new last hop of an end device at most once per minute, otherwise at most every 15 min (`SAVE_PROGRESS_EVERY_MS`: newer points in time, counters and the last hop of routers, which changes constantly in busy networks and comes back with the next frame). It is only written when a batch arrives. The file is replaced without `fsync`: in a busy home network a route changes almost every minute, and synchronising cost more write load than the database. After a crash the file lags behind by up to 1 min for significant changes and up to 15 min for points in time (`at`, `last`), counters (`records`, `relay_cleaning`) and last hops of routers; this is not backfilled from the database. After a power failure, on ext4 (default) and btrfs the previous or the new file survives; on other file systems it can be empty, is then set aside as `.broken`, and the routing state starts anew; limits: 20,000 devices per file, 32 relays per chain, 32 MiB. A broken or too large file is set aside as `.broken`, not deleted; incomplete entries of single devices are dropped. Startup continues in any case, and an error of the routing analysis never costs a batch its storage. Removed instances are forgotten. AZD reads raw values for history and changes at most 2 days back (`complete` shows whether that is enough).

### Fixed values

| Value | Definition | Origin |
|---|---|---|
| LQI levels | below 50 `weak`, 50–99 `medium`, 100–149 `good`, from 150 `strong`; one function for all views | choice of the project |
| rare chain | time share below 2 % | new |
| deviation banner | more than 20 % of the minutes with frames | new |
| radius witness window | 2 s, at least 3 witnesses, 3:1 | new |
| short path view | 2 h | choice of the project |

### Response time by way back

[`routing/performance.py`](../core/src/azd_core/routing/performance.py) joins two stored raw values of a device: the answer to a request (`round_trip_time`) and the frame that carried it (`last_hop`). The collector stamps the answer 1 to 2 ms after its frame. Rules:

- A frame belongs to an answer if it arrived at most 20 ms before or 5 ms after it. If there is none, or several frames name different last hops, the way back of that answer stays unknown; it is never estimated.
- Only the last hop of the way back is known. The way there is unknown, and the time covers the way there, the device and the way back.
- Up to 48 hours, median and p95 are computed from the single values. They appear from 10 answers on; below that they are `null`.
- Ways are compared within one device only: the fastest way back against the most used one, both with at least 10 answers. Below a 10 % difference of the median they count as equally fast.
- A change is a last hop other than that of the previous answer with a known way back. The up to 10 answers right before and after are compared, as long as the way back stayed the same; if one side has fewer than 10, the change is only counted.
- More than one hop is estimated from the radius (`estimated`).
- **More than 48 hours, up to 14 days:** Raw values reach back 2 days at most, and the 5-minute and hourly values lose the pairing of answer and last hop. The way is therefore attached to the answer when it comes in and counted in `way_times` ([`ways_db.py`](../core/src/azd_core/storage/ways_db.py)) in the same transaction as the observations. The last hop comes from `request_done` itself; for an older collector that does not send it, from the last frame at most 20 ms before the answer. If two last hops arrive within 20 ms, the way stays unknown.
  - Stored per hour, device, last hop and hop count is the number of answers per fine duration class (each upper bound 5 % above the one before). Median and p95 from them are at most 5 % off the exact ones. Checked with a recording of 653 answers: same number per way, same number of changes, median at most 1.4 % and p95 at most 2.7 % off.
  - Changes are counted for the whole period (`way_changes`; a change across a restart of Home Assistant is missing). The comparison before and after a change needs single answers and covers the last 48 hours only (`changes.timed_from`).
  - Route discoveries come from the 5-minute values; "without a sign of life" is then judged per 5-minute interval.
  - Answers from before the update to schema version 8 are not filled in; `gaps` names the time from which on ways are stored.
  - Measured (desktop, 100 devices with 350 answers each per day): 14 days take about 10 MB and are read in 0.4 s; writing costs about 20 MB more WAL per day.

### Routing metrics

Every metric of the routing analysis; a test keeps the table equal to the catalog in [`routing/catalog.py`](../core/src/azd_core/routing/catalog.py).

| Metric | Meaning | Source | Place in the result |
|---|---|---|---|
| `router_share` | share of the frames of a device with this router as the last hop | last hop | `routing/routers` `routers[].devices[].share` |
| `router_messages` | number of these frames, total of the device, sum per router | last hop | `count`, `total`, `routers[].messages` |
| `router_last_used` | last use per device and router | last hop | `last_used` |
| `router_uses` | dependent and occasional devices per router | last hop | `uses`, `occasional`, `critical_dependents` |
| `bottleneck` | router with more than `bottleneck_pct` % dependent devices | last hop | `routers[].bottleneck`, `bottlenecks` |
| `critical_dependency` | device with exactly one router and no observed alternative | last hop, route record | `critical_dependencies` |
| `direct_share` | share of directly heard frames in the network | last hop | `direct_share` |
| `router_link` | LQI and response time of the router itself | coordinator | `routers[].link`, `routers[].response_time` |
| `last_hop_share` | distribution of the last hops of a device | last hop | `routing/device` `last_hop.shares[]` |
| `hop_count` | hops, distribution and basis | radius, route record | `hops` |
| `segment_link` | link quality per path segment | coordinator (last segment) | `path.segments[].link` |
| `chain_share` | time share, duration and route records per chain | route record | `history.chains[]` |
| `last_hop_agreement` | agreement of last hop and route per minute | last hop, route record | `history.stripe`, `deviating_pct`, `banner` |
| `route_changes` | route changes, maximum per sliding hour, flapping | route record | `history.changes`; reasons `route_unstable`, `route_flapping` |
| `route_searches` | confirmations with `NWK_NO_ROUTE` for requests to the device | send confirmation | `route_searches.count` |
| `way_response_time` | response time per way back (last hop of the answer), per hop count and per last hop over all devices | request and its frame | `routing/performance` `devices[].ways[]`, `hops[]`, `last_hops[]` |
| `way_comparison` | fastest way back of a device against the most used one | request and its frame | `routing/performance` `devices[].comparison` |
| `way_changes` | changes of the last hop between answers, response time before and after | request and its frame | `routing/performance` `changes` |
| `relay_cleaning` | cleaning counters of the relay lists | route record | `relay_cleaning` |

## Network map

**What:** Neighbour and routing tables per router, map layout and scan summary per instance ([`networkmap/`](../core/src/azd_core/networkmap/)). **Why:** see [API.md](API.md#network-map). Commands: [API.md](API.md#network-map).

**Tables (`tables.py`):** one table per router with `owner`, `at`, `source` (`azd_scan` own scan, `z2m_request` fallback via `bridge/request/networkmap`, `z2m_observed` Z2M map requested by someone else, `zha_topology` read by ZHA itself; there `exact: false` marks a time that is only "at the latest"), `status` (`ok`, `failed`, `not_supported`, `offline_skipped`, `not_asked`), `reason`, `neighbors[]` (`{ieee, nwk, type, relationship, lqi, depth}`; `lqi` `null` = not measured, never 0) and – only with "Also read routes" – `routes_status`, `routes_at`, `routes[]` (`{destination, destination_ieee, status, next_hop, next_hop_ieee}`). Only entries with status `ACTIVE` of the coordinator's routing table go into the routing analysis: as source `routing_table` (lowest rank) with the query time of the table for the last segment to the coordinator (presumed way back); if every other path source is missing, it is the only known segment, the rest stays "unknown". A router that does not answer in a new scan or is skipped keeps its last successful table with its age; `reason` names the failure and the API shows it as `last_query`. Old routes stay if only the routing table failed.

**Z2M raw map:** `links[]` with `target` = queried router, `source` = neighbour, `linkquality`, `relationship` (0–3), `depth`, `routes[]`; `nodes[]` with `failed` (`lqi`, `routingTable`) and `lastSeen`. `lastSeen` is in milliseconds since 1970 (ISO text is read as well and converted to ms); the API delivers every time in ms (`last_seen_unit: "ms"`). The normalisation counts every dropped row (`audit`): `links`, `links_used`, `dropped_invalid`, `dropped_unknown_owner`, `dropped_self`, `dropped_relationship` (> 3), `dropped_over_limit`, `lqi_missing`, `routes`, `routes_dropped`. Upper limits: 512 entries per table, 2000 tables per map; answers to `bridge/request/networkmap` up to 16 MiB (a map with 89 devices is about 280 KB). An answer on `bridge/response/…` is decoded exactly once and then shared (request layer, reading along the map, counts of the observed task); before, up to three times. Decoding stays on the event loop: Python's JSON decoder holds the GIL, a worker thread would stall the loop just as long (measured). A worker thread builds the tables. Measurement with a map of 600 devices (2 MB) on a quiet computer: longest gap of the event loop before about 25 ms, after about 14 ms (with decoding in the thread about 12 ms).

**Links (`view.py`):** `observed` from route record or last hop, `possible` from neighbour tables, `historical` for route changes of the last 24 h (at most 3 per device), `unknown` for a path with an unknown hop count. With three or more hops without known intermediate stations there is no intermediate line. The LQI of an edge is the smallest measured value of both sides; "weak" means LQI below the smaller `min_lqi` of the effective profiles of both ends (default 50); the levels are fixed (< 50 weak, < 100 medium, < 150 good, otherwise strong). By default the map shows the 3 strongest neighbour links per router; parent/child relationships always stay visible.

**Layout (`layout.py`):** deterministic and on the server: coordinator at (0, 0), routers on rings by depth (radius 180 + 140 per level, angle from a SHA-256 of the IEEE or next to the anchor), end devices at a distance of 58 around their parent, without a parent on a ring of their own; minimum distance 30 via a spiral search in a grid. New nodes do not move known ones; offline routers without a position are placed in the zone `offline`, which is not stored. Dragged nodes are pinned; "Rearrange" keeps pinned ones (`keep_pinned`). As long as an instance has no answered neighbour table yet (failed or skipped ones do not count), the layout is provisional (only from paths): it is not stored (not even nodes dragged without pinning), and with the first answered table all unpinned nodes are placed anew (`layout_version` increases). In the streamed scan this is the first table of the scan, usually the coordinator's; router tables arriving later no longer move nodes already placed.

**Force model (`frontend/src/views/map-force.ts`):** The positions of the core are starting values. In the browser a deterministic force model computes (no randomness, same input, same resting state): springs per link (observed route stronger than possible ones, weak and unmeasured ones weaker, earlier and unknown ones barely; end device–parent short and stiff), repulsion between routers via a Barnes–Hut tree, weak short-range repulsion of all nodes via a grid, minimum distance between routers (room for group and label), gentle pull towards the centre, stronger for nodes without links. The simulation cools down and stops at rest (no computing load at rest). The browser with write permission reports the resting state in one call `network_map/layout/settle`; the core remembers it as `settled` (set `settled` in `azd-networkmap.json`, stored like the other positions only after the first answered table). On opening, `settled`, pinned and offline zone nodes stay fixed; only new or newly computed nodes swing in, so a new device does not move the others. Dragging loosens the neighbours up to two links away; after releasing, the node is pinned and the new resting state of the neighbours is stored. "Rearrange" discards `settled` together with the unpinned positions, the map settles freely anew. A filter computes only the visible nodes in a layout of its own that is not stored; without a filter the stored positions apply again (only a node dragged and dropped under a filter is pinned and stored as usual). The core discards a resting state that belongs to a state before the last "Rearrange" (`layout_version`). Without write permission (e.g. Lovelace card) the browser computes the same resting state but does not store it.

**Scan (`scan.py`):** streamed via the table requests of the collector (`collector.py`, capability `table_requests`, [contract](SAMMLER_VERTRAG.md#table-queries)), otherwise fallback to Zigbee2MQTT's map. Routers strictly one after the other, coordinator first, offline routers last with one attempt (or skipped with `skip_offline`, status `offline_skipped`). A pause of 1 s before every router; every page separately (the next starts behind all entries sent in the previous one, including dropped ones), on timeout one retry after 5 s. Timeout per answer by adapter: Z-Stack 10 s, Ember 15 s, otherwise 15 s. End devices are rejected immediately with `end_device`. A channel call that exceeds its timeout by more than 10 s counts as a timeout. `not_supported`, `end_device`, `rejected`, `unknown_device` and `unavailable` stay without retry; a page with a different start index than requested is retried. Routers without `Mgmt_Rtg` (`not_supported`) are remembered (`rtg_unsupported`) and not asked again until `network_map/unsupported/reset`. Upper limit: a channel call takes at most timeout + 10 s; a router that does not answer thus costs up to 1 s pause + 2 × (timeout + 10) + 5 s (Z-Stack 46 s, Ember 56 s). The routing table is only requested if the neighbour table arrived; if only it does not answer, another 2 × (timeout + 10) + 6 s are added. This is more than the formula of the former project (destinations/2 × 45 s). The whole task has a fixed limit: streamed after `max(120, ⌈n/2⌉ × 45)` s (doubled with routes), in the fallback following the pattern of Zigbee2MQTT (`(n + 1) × (1 + 2 × timeout + 5)` s, doubled with routes, at least 120 s) plus 60 s; in each case 30 min are added for waiting for the radio behind other tasks. The task limit is the sum; if the radio is free at once, this time is available to the scan itself. This is the worst case. `network_map/get` delivers the waiting limit without radio waiting (streamed the task limit, in the fallback the pattern of Zigbee2MQTT without the 60 s, like "waiting x of y s" in the running scan) in advance as `scan_estimate`; the interface names it in the hint before the scan. In the fallback Zigbee2MQTT reports no intermediate state; the progress stays at 0 until the end and carries `mode` `not_streamed`, the interface then shows a hint instead of "0 of n". If a streamed scan with many dead routers reaches the task limit, the task ends with a timeout; tables read until then stay, the remaining routers keep their previous state. Lock time between manual scans `operations.map_scan_min_interval_s` (default 600 s, 0–86400).

**Storage `azd-networkmap.json`** next to the database (like `azd-routing.json`, written atomically, an unreadable file is set aside): per instance `tables`, `positions` (`{ieee: [x, y, pinned]}`, at most 20000; without tables only pinned ones), `rtg_unsupported` (`{ieee: at}`), `scan` (last summary), `audit`, `layout_version`. Written 5 s after a change and on shutdown; a removed instance is forgotten. On loading every table entry is checked (IEEE, relationship, LQI 0–255, network addresses, route status); damaged entries are dropped, the rest of the table stays.

## Infrastructure

**What:** Rules that separate a problem of the infrastructure from problems of single devices, and what happens to the ratings during such a problem ([`infrastructure/`](../core/src/azd_core/infrastructure/)). **Why:** A hanging coordinator, a mass outage, a Zigbee2MQTT reported offline or a disturbed capture are not device outages. Commands: [API.md](API.md#infrastructure-and-coordinator).

### Rules

Evaluated every 10 s per instance (in replay at the pace of playback), from counts per minute in memory; none of this sends anything. The rules are pure functions in [`rules.py`](../core/src/azd_core/infrastructure/rules.py), each also returns the compared values and thresholds.

| Kind (`kind`) | Event | `certainty` | Condition | Effect on devices |
|---|---|---|---|---|
| `capture_disturbed` | `capture_disturbed` | `observed` | broker disconnected, or no collector batch for `capture_silence_s` although Zigbee2MQTT is not offline and no planned intervention is running (silence only counts from the return of Zigbee2MQTT or broker) | all "not enough data to rate" |
| `z2m_offline` | `communication_interrupted` | `observed` | `bridge/state` offline, except during a planned intervention (energy scan) | all "not enough data to rate" |
| `coordinator_unresponsive` | `infrastructure_problem` | `suspected` | within the window `hang_window_min` at least `hang_failed_pct` % of at least `hang_min_sends` sends failed **or** at least `hang_srsp_timeouts` SRSP timeouts **or** an end-to-end test failed within the window (independent quantity; signal `e2e_failed`; only with error code `timeout`, `not_sent` or `channel_access_failure`, not for errors of the device or its route such as `no_route` or `mac_no_ack`), **and** frame rate below `hang_frame_rate_pct` % of the mean of the `hang_baseline_min` minutes before (only with at least `hang_baseline_min_frames` frames there; never without a known earlier rate). If an end-to-end test answered within the window (`e2e_answered`), the rule does not apply, because the path demonstrably answers; it then detects a hang that starts later at most one window later. Failed = result other than `ok` and `expired` | all "not enough data to rate" |
| `mass_outage` | `mass_outage` | `observed` | at least `mass_outage_min_devices` and at least `mass_outage_pct` % of the devices with an active availability check by Zigbee2MQTT (routers that are not battery powered, and mains-powered devices; without the coordinator) went offline within the window; the densest group counts. Window: `mass_outage_window_s`, at least the active timeout plus `max_jitter` from `bridge/info` (`config.availability.active`) plus 60 s (`details.window_s`). Only a change from online to offline seen live counts: no stored states at startup, no unchanged state and nothing in the 60 s after `bridge/state` "online", in which Zigbee2MQTT reports all states again (measurement 1) | the affected devices "not enough data to rate"; one event instead of many |
| `host_transport` | `infrastructure_problem` | `suspected` | within the window `host_window_min` at least `host_rejections_min` Z-Stack rejections `INVALIDPARAMETER` (0x02) or at least `host_duplicates_min` `APS_DUPLICATE_ENTRY` (0xB8) | `failing` and `unreliable` are suppressed |
| Hint `bridge_late` | – | – | p95 of the processing time in Zigbee2MQTT ≥ `bridge_late_p95_ms` with at least `bridge_late_min_samples` values in the window `flags_window_min`; devices with `debounce` (from `bridge/info`, `config.devices` or `config.device_options`) do not count, because their time includes the debounce | none (network-wide hint) |
| Hint `bridge_busy` | – | – | p99 of the estimated delay of the event loop ≥ `bridge_busy_p99_ms`; estimated per minute as the largest minus the smallest processing time (a constant `debounce` drops out, a load peak only raises its minute window and thus the maximum) | `held_back` is suppressed |
| Hint `mqtt_slow` | – | – | p95 of the estimated MQTT transit time ≥ `mqtt_slow_p95_ms` with at least `mqtt_slow_min_samples` batches; transit time = receipt minus send time of the batch, minus the smallest value of the last hour (clock skew drops out) | none |

**Start and end:** A problem starts as soon as the condition is met; for window rules the start event carries the detection time and `details.from` the start of the window; for facts such as `z2m_offline` start event and `details.from` carry the reported point in time. Facts end immediately, window rules only once the condition has no longer applied for 60 s (fixed value, no setting). The end event has `details.phase = "end"`, `to` and `duration_ms`. Open problems are kept in `azd-infrastructure.json` next to the database and survive a restart.

**Rating during a problem:** Instead of "failing" or "offline", a device becomes `insufficient`, the first reason is the kind of problem (`severity: info`, `infrastructure: true`, `reference.correlation_id`); removed reasons are listed in `suppressed`, the device names the problem under `infrastructure {kind, since, correlation_id}` ([`override.py`](../core/src/azd_core/infrastructure/override.py)). The hysteresis of the affected devices rests: no `rating_changed` events arise. For "stable since" the periods of the problems count as disturbances.

**Correlation:** Events of one disturbance (start events, `z2m_restarted`, `collector_restarted`, `coordinator_reset`, `transport_failure`, `stack_status`, `data_gap`) share a `correlation_id`. The group stays open as long as a problem is open or another event follows within `stabilization_min`; afterwards `stabilized` arises.

### Self-diagnosis

| Value | Origin |
|---|---|
| Storage medium | `/sys/dev/block/MAJ:MIN` of the database file; if `/sys` does not know the device number (btrfs assigns anonymous numbers), the source of the mount point from `/proc/self/mountinfo` via `/sys/class/block/<name>`; for partitions the drive: `mmcblk*` with `device/type` `SD` → SD card, `MMC` → eMMC; `nvme*` → NVMe; path via USB → USB (uncertain); `sd*`/`hd*` with `queue/rotational` 1 → hard disk, 0 → SSD; `vd*`/`xvd*`/virtio → virtual (uncertain); otherwise or without a block device (container, network drive) unknown. Hint "keep raw data for a shorter time" for SD card, USB, unknown or uncertain (not for virtual); nothing is changed. Only in Home Assistant, for the same media, the very first setup asks for `raw_retention_hours` (choice of 6, 12, 24, 48 h, preselected 24; `SETUP_RETENTION_*` in `infrastructure/medium.py`), as long as no entry and no stored section `storage` exist yet |
| Write volume | Field 7 of `stat` of the drive (sectors of 512 bytes written) at startup and every 10 min, projected to one day, at the earliest after 10 min; applies to the whole drive, not just AZD |
| Collector data | `receiving` (batch younger than `capture_silence_s`), `quiet`, `unknown`; after a detected installation `setting_up` for `collector_setup_s`, afterwards `installed_no_data` |
| Gaps | `data_gap` with `details.source`: `mqtt_disconnected` (broker disconnected, `from`/`to`), `transport_queue` (messages dropped by the transport, `dropped_messages`; the HA queue reports them in `TransportState.dropped`), `azd_stopped` (AZD did not run for longer than `azd_gap_min_s`, from the sign of life in `azd-infrastructure.json`, `from`/`to`), `collector_restart` (between the last batch of the old and the first of the new collector run, `from`/`to`), `collector_dropped` (events dropped by the collector, `dropped_events`); plus, as before, missing batches (`missing_batches`) and `storage_buffer` |


### Infrastructure metrics

Every displayed number of the infrastructure and self-diagnosis; a test keeps the table equal to the catalog in [`infrastructure/catalog.py`](../core/src/azd_core/infrastructure/catalog.py) and checks that every number of these answers belongs to a row. Missing values are `null` ("not available" or "not enough data"), never 0.

| Metric | Source | Method | Reference | Period | Unit | Minimum | Meaning |
|---|---|---|---|---|---|---|---|
| `segment_duration` | per segment: radio and queue from the collector (`round_trip_time`, `queue_time`), Z2M from `z2m_processing_time`, MQTT estimated (receipt minus send time of the batch, minus the minimum of the last hour), AZD measured in the core | `p50`, `p95` (rank percentile), `n` | measured values of the segment; under load at most 250 per minute by reservoir sampling (equal chance for every value, fixed seed), at most 5,000 in total, so that at least 20 min are covered; the smallest and largest value of every minute are always kept, so a load peak always reaches `max` (`infrastructure/samples.py`); `n` counts the values kept, `oldest_at` names the oldest (if `flags_window_min` is longer than the coverage, it starts there) | `flags_window_min` (`window_ms`) | ms | 1 value, otherwise `no_data` | typical and worst duration per segment; `ha` is not measured |
| `z2m_processing` | `z2m_processing_time` (collector), without devices with `debounce` (also applies to the Z2M segment of `segment_duration` and to `loop_lag`) | `n`, `p50`, `p95`, `max` | publications | `flags_window_min` | ms | `bridge_late_min_samples` for the flag | basis of `bridge_late` |
| `loop_lag` | windows of the processing time as an approximation of the Z2M event loop | `windows`, `p50`, `p99`, `max`; `estimated: true` | windows | `flags_window_min` | ms | 1 window | approximation, not a measurement of the loop; a load peak only raises `max` |
| `mqtt_transit` | send time of the collector batch and receipt time in AZD | `n`, `p50`, `p95`, `max`; `estimated: true` | batches | `flags_window_min` | ms | `mqtt_slow_min_samples` for the flag | estimated, because the clocks may differ |
| `messages_per_min` | received MQTT messages and collector observations per minute | sum of the last 5 full minutes / 5; `covered_min` = full minutes already recorded | instance | 5 full minutes | messages/min | 5 full minutes since counting began, otherwise `null` with `state: "too_little_data"` | load of the instance; "not enough data" right after startup instead of a value that is too small |
| `processing_ms` | processing time of a collector batch in the core | `n`, `p50`, `p95` | batches | 15 min | ms | 1 batch, otherwise `null` | delay caused by AZD itself |
| `transport_queue` | queue of the transport: own queue per instance | `queued` = messages waiting now, `queue_limit` = limit | instance | time of the query | messages | none; `null` without an own queue or without a connection | if it rises towards the limit, AZD cannot keep up; overflow see `transport_dropped` |
| `transport_dropped` | `TransportState.dropped` | messages dropped since the transport started | instance | since the transport started | count | none | additionally reported as `data_gap` `transport_queue` |
| `data_gaps` | normaliser: `batches_lost`, `collector_dropped_events` | counter | instance | since start of the core | count | none | missing collector batches and events dropped by the collector |
| `internal_errors` | counters of capture, rules and diagnosis engine; `evaluations` = evaluations of the rules | counter | core or instance | since start of the core | count | none | errors in AZD itself, never in the network |
| `active_tasks` | task management | running and waiting tasks of all instances | core | time of the query | count | none | occupied task slots; limit `max_active_tasks` |
| `write_rate` | field 7 of `/sys/block/<drive>/stat` | sectors written × 512 between the first and last sample, projected to one day | drive of the database (not just AZD) | since startup, samples every 10 min | bytes/day | 10 min between two samples, otherwise `null` | estimate wear on SD card and eMMC |
| `disk_life` | Supervisor (`disk_life_time`, HA OS only) | value of the Supervisor | medium of the host | time of the query | % | none; `null` without Supervisor | used lifetime of the eMMC |
| `host_uptime` | assigned HA entity (HA only): timestamp of the start or duration with unit | seconds since the start or converted duration | coordinator board | time of the query; `observed_at` = last change of the entity | s | none; `null` without a value | uptime according to the board integration, provenance `host_entity` |
| `host_board_temperature` | assigned HA entity (HA only, only after explicit selection) | value of the entity, rounded to 0.1 | coordinator board | time of the query; `observed_at` | °C, °F or K as in HA | none; `null` without a number or with an unknown unit | explains overheating of the coordinator; not a measured value of a Zigbee device |

### Settings

Stored as `infrastructure` in the section `diagnostics` (next to `engine` and the profiles), only deviations from the default; checked like the profiles; changed via `infrastructure/settings/update`. Origin: `decision` = deliberate choice of the project, `former` = former project `const.py`, `new` = assumption of this phase (open for confirmation).

| Field | Default | Range | Unit | Origin | Meaning |
|---|---|---|---|---|---|
| `hang_window_min` | 5 | 1–60 | min | decision | window for failed sends and frame rate |
| `hang_min_sends` | 20 | 1–100000 | count | decision | minimum number of sends from which the share counts |
| `hang_failed_pct` | 90 | 1–100 | % | decision | share of failed sends |
| `hang_srsp_timeouts` | 5 | 1–100000 | count | new | SRSP timeouts that count as "frequent" |
| `hang_frame_rate_pct` | 10 | 1–100 | % | decision | frame rate below this share of the comparison period |
| `hang_baseline_min` | 60 | 10–240 | min | decision | length of the comparison period before the window |
| `hang_baseline_min_frames` | 30 | 1–100000 | count | new | frames in the comparison period from which a rate is known |
| `mass_outage_pct` | 30 | 1–100 | % | decision | share of the devices that go offline together |
| `mass_outage_min_devices` | 5 | 2–100000 | count | decision | minimum number of devices |
| `mass_outage_window_s` | 720 | 10–3600 | s | decision | time window for "together"; effectively at least the active timeout of Zigbee2MQTT plus jitter plus 60 s (measurement 1) |
| `host_window_min` | 5 | 1–60 | min | new | window for rejections and duplicates |
| `host_rejections_min` | 10 | 1–100000 | count | new | `INVALIDPARAMETER` within the window |
| `host_duplicates_min` | 10 | 1–100000 | count | new | `APS_DUPLICATE_ENTRY` within the window |
| `flags_window_min` | 15 | 1–60 | min | new | window of the hints and the path segments; at most as long as the samples are kept (60 min); earlier stored values up to 240 count as 60 |
| `bridge_late_p95_ms` | 50 | 1–60000 | ms | former | p95 of the processing in Zigbee2MQTT |
| `bridge_late_min_samples` | 20 | 1–100000 | count | former | minimum number of values for `bridge_late` |
| `bridge_busy_p99_ms` | 100 | 1–60000 | ms | former | p99 of the estimated delay of the event loop |
| `mqtt_slow_p95_ms` | 100 | 1–60000 | ms | former | p95 of the estimated MQTT transit time |
| `mqtt_slow_min_samples` | 5 | 1–100000 | count | former | minimum number of batches for `mqtt_slow` |
| `capture_silence_s` | 180 | 30–3600 | s | new | silence from which the capture counts as disturbed (three signs of life of the collector) |
| `collector_setup_s` | 180 | 30–3600 | s | former | setup time after installation |
| `stabilization_min` | 15 | 1–1440 | min | decision | quiet time until `stabilized` |
| `azd_gap_min_s` | 120 | 10–86400 | s | new | AZD downtime from which a gap arises |
| `health_stale_min` | 25 | 1–1440 | min | new | `bridge/health` counts as outdated after this |
| `health_check_timeout_s` | 10 | 1–120 | s | new | deadline of `bridge/health_check` |
| `coordinator_check_timeout_s` | 120 | 10–600 | s | former | deadline of `coordinator/check` (measured 43 s) |

## Firmware comparison

**What:** Detection of a firmware change of the coordinator and comparison of two periods of equal length before and after ([`firmware/`](../core/src/azd_core/firmware/), commands in [API.md](API.md#firmware-comparison)). **Why:** Whether an update improves or worsens the network should be readable from numbers, not from gut feeling.

**State:** `azd-firmware.json` next to `azd.db` (replaced atomically, a broken file is set aside as `.broken` as with the other state files): per instance `current {type, revision, release}`, `since` and at most 50 changes `{at, from, to, event_id, published}`. `published: false` means the event was no longer stored before a stop; it is caught up at the next start with the same `id` (the storage skips an `id` that already exists). Without a database path (replay, tests) in memory only.

**Principle:** Every metric is a rate or a location value, never a sum; more or less traffic after the update therefore does not distort the comparison. Daily rates refer to the recorded time (`recorded_ms`), not to the length of the period. The only source is stored data; no radio traffic arises.

| Metric (`key`) | Unit | Source | Calculation | Not available if |
|---|---|---|---|---|
| `response_median`, `response_p95` | ms | `round_trip_time` of all devices | median and p95 as in `stats/summary` (instance value `response_time`) | capability `round_trips` not supported |
| `unanswered_share` | % | `request_outcome` | unanswered requests per request | as above |
| `retries_per_request` | per request | `retries` | adapter retries per request (instance value `retries.rate`) | capability `retries` not supported (EmberZNet) |
| `mac_retry_share` | % | ZeroStack history | sends with a MAC retry per send at the first radio hop | without ZeroStack telemetry |
| `report_loss_share` | % | `report_sequence`, `reports_missed` of all devices | missing reports per expected report, trusted like `report_gaps` (at least `reports_min_counted` counted frames, of which `reports_min_ok_pct` consecutive) | capability `sequence` not supported or the numbering does not behave like a counter |
| `noack_share` | % | ZeroStack history | sends without MAC acknowledgement per send | without ZeroStack telemetry |
| `rejoins_per_day` | per day | `join_parent` | (re)joins per recorded day | capability `join_parent` not supported and nothing counted |
| `route_changes_per_day` | per day | `route_record` (5-minute values up to a length of 2 days, hourly values above) | path changes of all devices per recorded day: several paths in one interval count as one change each, an interval without any of the paths before it as one more (lower bound, counted the same way in both periods) | capability `route_records` not supported and nothing counted |
| `disturbances_per_day` | per day | events | start of a disturbance per recorded day: `infrastructure_problem`, `mass_outage`, `communication_interrupted` (without `phase: end`), `coordinator_reset` (without `expected`), `transport_failure`, `stack_status` with `network_down`. Planned interventions and disturbances of the capture do not count | – |

**Not enough data** (`insufficient_data`, no rating): a period recorded to less than 50 % (`min_coverage_pct`); fewer than 30 requests or answers (`min_requests`) for response time, unanswered requests and retries; fewer than 100 sends (`min_sent`) for the ZeroStack shares; values of the period deleted by retention. For count values fewer than 5 events together (`min_events`), unless both sides have none (then `unchanged`). A period without any value is `no_data` and is not rated either.

**Rating:** For all metrics less is better. `unchanged` if the difference at most reaches the noise limit of the metric (5 ms median, 10 ms p95, 0.5 percentage points for requests, reports and missing acknowledgements, 1 percentage point for MAC retries, 0.02 retries per request, 0.5 events per day for rejoins and disturbances, 1 per day for path changes) or stays below 10 % of the value before (`threshold_pct`); otherwise `better` or `worse`. If one side is `not_available`, the metric is too.

## Configuration model v1

[`config.py`](../core/src/azd_core/config.py). `parse_config(data)` checks everything and reports **all** findings together in `ConfigError.problems` (path notation such as `instances[0].id`). Unknown keys are ignored.

### `CoreConfig`

| Key | Type | Default | Rule |
|---|---|---|---|
| `schema_version` | int | – | must be `1` |
| `instances` | list of `InstanceConfig` | `[]` | must be a list |
| `normalizer` | `NormalizerSettings` | default values | must be an object |
| `storage` | `StorageSettings` | default values | must be an object |
| `metrics` | `MetricsSettings` | default values | must be an object |
| `diagnostics` | diagnostic profiles, see [Diagnostic profiles](#diagnostic-profiles), and engine settings under `engine` ([Diagnosis engine](#engine-settings)) | no own values | checked completely, findings with path (`diagnostics.instances.<id>.devices.<ieee>.settings.max_hops: …`) |
| `operations` | `OperationsSettings`: `max_active_tasks`, `max_wake_waiting`, `device_read_min_interval_s`, `history_limit`, ranges in [API.md](API.md#tasks-and-history) | default values | must be an object, unknown keys and values out of range are rejected |
| `energy_scan` | settings and setup of the management interface per instance ([API.md](API.md#energy-scan-and-channel-analysis)) | no setup | checked completely (findings with path `energy_scan.instances.<id>.service…`); no credentials |

### `InstanceConfig`

| Key | Type | Rule |
|---|---|---|
| `id` | str | valid UUID (canonicalised) |
| `name` | str | not empty, max. 100 characters; stored trimmed |
| `base_topic` | str | not empty, no `/` at the start or end, no `+` or `#` |
| `backend` | str | optional, `zigbee2mqtt` (default) or `zha`; written only if it differs from the default |

Uniqueness: `id` and `base_topic` only once. The broker comes with the HA MQTT integration; own brokers (`BrokerConfig`) no longer exist. A field `broker` stored in older data is skipped on reading.

### `NormalizerSettings`

| Key | Default | Allowed | Effect |
|---|---|---|---|
| `max_future_skew_ms` | `300000` (5 min) | `0..3600000` | max. deviation of an event into the future compared with `sent_at` |
| `max_event_age_ms` | `86400000` (24 h) | `60000..2592000000` (30 d) | max. age of an event compared with `sent_at` |
| `assumed_initial_radius` | `30` | `1..255` | assumed starting radius for the hop estimate |
| `dedup_window` | `4096` | `16..1000000` | number of remembered `(collector.id, seq)` for duplicate detection |

All values integers, no `bool`. If a value is invalid, a finding is reported.

### `StorageSettings`

| Key | Default | Allowed | Effect |
|---|---|---|---|
| `raw_retention_hours` | `48` | `1..720` | retention of raw measurements |
| `rollup_5m_retention_days` | `14` | `1..365` | retention of 5-minute values |
| `rollup_1h_retention_days` | `90` | `1..3650` | retention of hourly values |
| `event_retention_days` | `90` | `1..3650` | retention of the event history |
| `max_size_mb` | `1024` | `16..1048576` | size limit of the database |
| `flush_interval_s` | `120` | `1..300` | interval of batched writing; a stored value `5` or `60` (old defaults) is switched to `120` on loading, other values stay (`upgrade_stored_config`) |
| `buffer_limit` | `50000` | `1000..1000000` | maximum of buffered observations |

All values integers, no `bool`. Changes take effect at the next write or cleanup step (`Storage.configure`).

### `MetricsSettings`

Minimum counts of the [metrics](#metrics). Integers, no `bool`; take effect at the next query. No interface of their own yet. In HA they are stored with `.storage/azd.settings`.

| Key | Default | Allowed | Effect |
|---|---|---|---|
| `min_samples` | `5` | `1..1000` | values or requests from which percentiles, rates and means appear (former project `LATENCY_MIN_SAMPLES`) |
| `reports_min_counted` | `50` | `1..100000` | counted report frames from which `report_gaps` applies |
| `reports_min_ok_pct` | `90` | `1..100` | minimum share of `ok` in % for `report_gaps` |
| `stable_min_history_min` | `60` | `1..10080` | minimum history in minutes for `stable_since` |

### Secret handling

The core configuration contains no credentials (not even broker passwords); `CoreConfig.to_dict()` can therefore go over the API unfiltered.
