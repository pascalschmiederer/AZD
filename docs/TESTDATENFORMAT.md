# Test data format and replay

**English** | [Deutsch](TESTDATENFORMAT.de.md)

**What:** Versioned test data sets with which AZD runs without a Zigbee network, broker and coordinator: in the core tests and on the command line. **Why:** Analyses and the interface should be testable in a reproducible way; the same data set yields the same values in every run.

## Format

A test data set **is** an export in the format `azd.export` v1 ([EXPORTFORMAT.md](EXPORTFORMAT.md), schema [`export_v1.json`](../core/src/azd_core/schemas/export_v1.json)) with the section `messages`, as a JSON file (`.json`) or gzip (`.json.gz`). Every anonymized export with `messages` can therefore be played back directly; an export of the stored data adds raw values and statistics (section "Export of the stored data"). Versioning follows `format_version` of the export; on top of that comes the optional block `dataset`:

| Field | Content |
|---|---|
| `testdata_version` | `1`; incompatible changes to these rules increase the version |
| `id` | identifier, also the file name (`stabil_klein`) |
| `title`, `description` | short English description of the network |
| `cases` | covered cases, see the table below |
| `generator` | `{script, seed}`: generator script and seed of the simulation |

The topics `…/bridge/info`, `…/bridge/state`, `…/bridge/devices`, `…/bridge/groups`, `…/<ID>`, `…/<ID>/availability` and `…/bridge/azd/events` (collector batches, [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md)) can be played back. This gives all views inventory, state, availability, groups, bindings and collector data.

### Export of the stored data

An export from the interface or the API (`selection.origin = "live"`, likewise `database`) contains only a snapshot of the bridge mirror in `messages`, no collector batches. So that ratings and paths do not stay empty, the replay additionally loads the sections `observations` and `statistics` of these exports into storage ([`replay_stored.py`](../core/src/azd_core/adapters/replay_stored.py)):

- **Raw values** (`observations`) take the same path as normalized collector data (storage, diagnosis, routing state, collector values in the device detail), slotted in between the messages by time; the replay clock follows them. Artificial IDs in values (`last_hop`, `route_record`, `join_parent`) are turned back into the synthetic IEEE addresses from `devices[]` (otherwise `bridge/devices`); a value with an unknown ID is dropped. Provenance and method are not in the export: hop counts of limited quality count as estimated, as with the collector, and all loaded values carry the method `export_import`.
- **Statistics** (`statistics`) are stored per interval and counted by every query in 5-minute or hourly resolution like a rollup of the database. Raw values take precedence: an interval that contains a raw value of the same series is dropped. Series without intervals (switching devices, summary only) count once shortly before the end of the period, because the export deliberately gives them no timestamp. Raw values count as purged up to the last loaded interval, so the automatic resolution picks the rollup there, as after the raw data retention has expired.
- **Times** are shifted like those of the messages (same base value or `--start`).
- **Not loaded:** events (`events`; rating changes arise anew in the replay), gaps of the statistics and data left out by the export (motion/presence, raw values of switching devices). Exports of a capture (`origin = "recording"`) stay unchanged: their raw values come from the included collector batches.

Checked in [`test_replay_stored.py`](../tests/core/test_replay_stored.py): a played-back data set is written out as a live export and played back again; ratings, paths, router usage and statistics per device match (apart from the IDs, which are new for every export).

**Raw payloads** (only in test data sets, never written by the export): `{"base64": "…"}` delivers exactly these bytes and is not changed (invalid JSON, broken encoding); `{"json": …}` delivers any JSON value outside the allow list (wrong schema, wrong version, unknown events), whose times are shifted as usual.

**Time:** Data sets are relative (`time.mode = "relative"`, start `0`). When loading, the replay adds a base value, by default **2026-01-01 00:00 UTC** (`1767225600000`), optionally the current time (`now`) or a fixed time; this also applies to times in the payloads (`sent_at` and `t` of the collector batches, `permit_join_end`, `last_seen`). Absolute exports and JSON Lines recordings stay unchanged. During the replay the core clock follows the time of the messages and never runs backwards; age limits, availability and statistics thus do not depend on the computer's time.

**Limits:** at most 128 MiB, also after unpacking; times after shifting between 1970 and 2200; files without messages, with data after the end of the gzip stream, larger or unreadable files lead to `ReplayFileError` (command line exit code 3).

## Data sets

All data sets in [`tests/testdaten/`](../tests/testdaten/) are **generated**, not recorded: [`scripts/testdaten-erzeugen.py`](../scripts/testdaten-erzeugen.py) simulates a network ([`tests/azd_testing/datasets.py`](../tests/azd_testing/datasets.py)), plays it through the export as a recording (default selection: without motion/presence data, switching times only summarized) and adds the block `dataset`. The collector batches use the first extension of the collector format v1 (send status, confirm times, report numbers, processing time, coordinator reset, transport errors).

| File | Cases | Content |
|---|---|---|
| `stabil_klein.json` | stable, small | 21 devices and coordinator, all reachable, clean collector stream, 30 min |
| `instabil_klein.json` | unstable, small | flapping router, timeouts, rejoin with a new address, lost batches, events discarded by the collector, gaps in report numbers, 30 min |
| `gross.json.gz` | large, stable | 500 devices in one instance (load target), about 17 frames/s over 10 min |
| `schwache_router.json` | weak routers | router with a poor link to the coordinator, behind it six end devices and a router; medium and strong router for comparison |
| `wiederholungen.json` | frequent retries | requests with up to three retries (MAC no ack, no route), repeated and skipped report numbers |
| `schlafende_geraete.json` | sleeping battery devices | 14 battery devices reporting every 20–55 min, expired requests, two with `battery_low`, one offline, 60 min |
| `routing_wechsel.json` | routing changes | router fails, children rejoin via another router and partly return; routes and last hops change |
| `router_nutzung.json` | router usage, paths | split paths (70/30, 60/40), five end devices behind one router, a router without forwarded traffic, a device four hops away, routes that change 12 and 11 times in 10 min, a route record with `0x0000` and a duplicated relay, an unresolvable relay, 60 min |
| `coordinator_ausfall.json` | coordinator failure | unconfirmed data requests, transport errors, unexpected `coordinator_reset` (watchdog), Zigbee2MQTT offline for two minutes, new collector run |
| `fehlerhafte_telemetrie.json` | faulty telemetry | invalid JSON, wrong schema and wrong version, NaN, retained, duplicated and late batches, wrong collector clock, invalid, unknown, too old and unassignable events, discarded events, 20 min |

**Deterministic:** simulation and pseudonymization have fixed seeds (`generator.seed`, export key `azd-testdaten-<id>`), gzip writes no timestamp. Generating twice with the same AZD version yields byte-identical files; `--pruefen` compares without `generator.version`, so that a version bump alone is no difference.

**Expected values:** [`tests/testdaten/erwartet/<id>.json`](../tests/testdaten/erwartet/) is the comparable summary ([`replay_summary.py`](../core/src/azd_core/replay_summary.py)) after a complete replay from the base value: ingest and collector counters, capabilities, bridge, per device inventory, availability, state, addresses, last communication, collector values and the statistics of the device page (`stats/query`, last 24 h: per kind count, missing, minimum, mean, maximum or counted values such as outcome, send status, last hop), groups, bindings, events (sorted by time, type and devices, because event IDs are random), the ratings of the diagnosis engine and, in compact form, router usage and path per device (`routing/routers`, `routing/device`). It is read via the API commands and is therefore the same in every run through the core (`tests/core/test_testdaten.py`).

**Privacy:** no real names, IEEE addresses or network data; the simulation uses invented manufacturers and models (`AZD-Sim`, `SIM-…`), and the export additionally replaces names and addresses with artificial IDs and synthetic addresses. No sensor readings: device states contain only `linkquality`, `last_seen` and `battery_low`. The rules for motion/presence and switching times from [EXPORTFORMAT.md](EXPORTFORMAT.md) apply. The tests check this in every run.

```bash
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py            # rewrite all
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --nur gross # single ones
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --pruefen   # compare only, exit 1 on differences
```

After an intended change to simulation, export or analysis, the data sets and expected values are regenerated and the differences are reviewed in the diff.

**Your own data:** an export of your own instance with `messages` is a test data set as well: from a recording (`python -m azd_core.export --recording …`) with all collector batches, from the interface with a snapshot, raw values and statistics. Review it before passing it on or checking it in (note in the field `notice`).

## Replay

A replay never sends: the replay transport refuses every `publish` with `SafetyError`, and there is no connection to a broker. Actions on devices and the bridge answer with `unavailable`, as do changes to the storage settings (`storage/settings/update`) and the capture (`recording/*` except `recording/status`).

**Command line** ([`__main__.py`](../core/src/azd_core/__main__.py)):

```bash
bash scripts/core-starten.sh --replay "$PWD/tests/testdaten/instabil_klein.json" --summary
```

| Option | Meaning |
|---|---|
| `--replay FILE` | test data set (`.json`, `.json.gz`) or JSON Lines recording; without it the example `sample_batches.jsonl` |
| `--speed` | `max` (default, as fast as possible), `realtime` (recorded intervals) or a factor (`10` = ten times as fast) |
| `--start` | start of relative data: `base` (default, 2026-01-01 00:00 UTC), `now`, ISO 8601 with time zone or UTC ms |
| `--step` | step by step: Enter = next message, `c` = to the end, `s` = intermediate state, `q` = quit |
| `--summary` | print the comparable summary instead of the status |
| `--config FILE` | configuration (JSON); without it the base topic is taken from the file |

Exit codes: `0` success, `2` arguments or configuration, `3` file unreadable.

Home Assistant has no replay mode. A browser test of the interface with a played-back data set ran via the standalone image and goes away with it.
