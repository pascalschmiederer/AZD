# Installing and removing the collector `azd_collector`

**English** | [Deutsch](SAMMLER_INSTALLATION.de.md)

**What:** This guide describes how the Zigbee2MQTT extension `azd_collector` is built, installed, checked and removed again: from the AZD interface or by hand.
**Why:** Hops, last router, response times and route records only exist inside Zigbee2MQTT. Without the collector AZD gets no diagnostic data.

## What the collector does

- It listens and sends nothing to devices or the coordinator on its own. Only on request from AZD does it read `genBasic`/`zclVersion` of a device for device and router tests, the same small read query Zigbee2MQTT uses to check availability ([request channel](SAMMLER_VERTRAG.md#request-channel)); the ZeroStack telemetry only addresses the coordinator after a click.
- It publishes only on `<base_topic>/bridge/azd/events` and, as the answer to a read query, on `<base_topic>/bridge/azd/response`, never as a retained message. The batches are marked so that Zigbee2MQTT does not pass them on to open browser windows of its interface. The marker only has an effect there; on MQTT it changes nothing.
- Best-effort delivery: if the broker is disconnected, the batch waits in the buffer. If a publication only fails in the MQTT client, Zigbee2MQTT swallows the error; the batch is then missing. That is enough for diagnostics, because a single missing batch does not distort any values, it only reduces the sample.
- It sends a batch about every 5 seconds according to the [collector contract](SAMMLER_VERTRAG.md). If there is nothing to report, an empty batch goes out every minute. This is how AZD recognises that the collector is running.
- It catches errors in the collector itself and logs the first three as warnings. Zigbee2MQTT keeps running unchanged.
- What it can deliver depends on the coordinator:

| Data | Capability | Z-Stack (e.g. SMLIGHT, Sonoff ZBDongle-P) | EmberZNet (e.g. Sonoff ZBDongle-E, SkyConnect) | other adapters (deCONZ, ZiGate, ZBOSS, …) |
| --- | --- | --- | --- | --- |
| received frames with LQI | `frames` | yes, from the coordinator's data stream | yes, from the EZSP callback for incoming messages | yes, from the device messages of Zigbee2MQTT |
| RSSI per frame | `rssi` | no; signal values per device are provided by the optional coordinator telemetry with ZeroStack firmware (Settings → System) | yes (`lastHopRssi`) | no |
| last router and radius (hops) | `hops` | yes, if the firmware appends both | no (EmberZNet reports neither) | no |
| route records | `route_records` | yes | yes, with LQI and RSSI of the last hop | no |
| response times and result of requests | `round_trips`, `retries` | yes, with queue time and retry count | yes, without queue time and retry count (EmberZNet retries in the coordinator) | yes, without queue time and retry count |
| send status and confirmation time | `send_status`, `confirm_time` | yes (`AF_DATA_CONFIRM`, Z-Stack codes) | yes (`messageSent`, own value range `SLStatus`) | no |
| coordinator restart with reason (`SYS_RESET_IND`) | `coordinator_reset` | yes | no; for failures of the serial connection see `ncp_errors` | no |
| parent at join | `join_parent` | yes (`ZDO_TC_DEV_IND`) | yes (trust center join) | no |
| numbering of reports (gaps) | `sequence` | yes | yes | no |
| processing time in Zigbee2MQTT | `z2m_processing` | yes | yes | no |
| discarded frames in the data stream | `transport_errors` | yes (UNPI) | no; see `ash_errors` | no |
| error counters of the serial connection (ASH) | `ash_errors` | no | yes, read only; herdsman's hourly reset is detected | no |
| failure of the serial connection (ASH `fatalError`, EZSP reset request) | `ncp_errors` | no | yes | no |
| stack status (network up/down, join open/closed, channel change) | `stack_status` | no | yes | no |
| network and route errors (network status commands) | `network_status` | no | yes | no |

The collector reads the coordinator's data stream via the public interface `adapter.transport` of zigbee-herdsman (from 11.0.0). If it is missing (older Zigbee2MQTT versions), only the capabilities that need the data stream report "not supported"; response times, send status and frames from the device messages keep running.

With EmberZNet the collector reads no data stream, but attaches observing wrappers to the callbacks of zigbee-herdsman's EZSP layer (`adapter.ezsp`) and reads the counters of the ASH layer. These parts are internal to zigbee-herdsman (checked with 11.3.0 and 11.4.2). If one of them is missing, only the capability that needs it reports "not supported" with a reason; all others keep running. Without a recognisable EZSP layer the collector works as with other adapters. A failure of the serial connection and a stack status go out immediately, not only at the next tick, because Zigbee2MQTT often stops afterwards. An EZSP version conflict already prevents Zigbee2MQTT from starting; the collector then does not run, and AZD only sees `bridge/state` and no batches. The collector reports what is actually available as capabilities with a reason. AZD shows them in the system status of the instance.

## Requirements

- Zigbee2MQTT 2.x with Node 22.2 or newer (checked against the interfaces of 2.14 and zigbee-herdsman 11.3.0 and 11.4.2)
- AZD is set up and listens on the same base topic. In Home Assistant: [INSTALLATION_HA.md](INSTALLATION_HA.md).
- Zigbee2MQTT uses the broker of Home Assistant's MQTT integration or is connected to it through a broker bridge (both directions). Whether Zigbee2MQTT runs as an add-on, in Docker or on another machine does not matter: installing and removing go over MQTT only ([checked installation types](KOMPATIBILITAET.md#installation-types)).

## Building

The build runs in the Node container (Docker required). The result is a single CommonJS file with the extension `.cjs`. That way Node loads it regardless of whether there is a `package.json` with or without `"type"` above the Zigbee2MQTT data directory:

```bash
bash scripts/sammler-pruefen.sh
```

Result: `tmp/z2m/azd_collector.cjs`. The script first checks formatting, types and tests and then loads the build the way Zigbee2MQTT does, with Node 22.2, the current Node 22 and Node 24. Finally it compares the build with the shipped collector `core/src/azd_core/bundles/azd_collector.cjs`; if they differ, `bash scripts/sammler-pruefen.sh --build` takes over the build. AZD ships this versioned file in the release ZIP so that the installation from the interface sends the same bytes everywhere; `scripts/version.py` keeps its version line in step. With the installation through the Marketplace the collector is also available for installation by hand in `config/custom_components/azd/azd_collector.cjs`.

## Installing

> **Note:** The installation changes a running Zigbee2MQTT. AZD only installs the collector on an administrator's click and after a confirmation dialog. On a production system only install once the operator has agreed.

### From the AZD interface

Requirements: Zigbee2MQTT 2.x with external extensions allowed (`advanced.enable_external_js: true`; off by default in new installations since Zigbee2MQTT 2.11.0), AZD connected, HA administrator (write permission).

1. In the overview click "Install collector" in the notice band "Collector not installed", or in the card "Data collection" under "Collector in Zigbee2MQTT".
2. The dialog names instance, version, impact (only changes Zigbee2MQTT, sends nothing to devices) and the checksum of the code. Confirm with "Install collector".
3. AZD sends `bridge/request/extension/save` with the bundled code under the name `azd_collector.cjs` and shows "Running". "Confirmed" only appears once Zigbee2MQTT has agreed, the code stored there is byte-identical to the bundled one (SHA-256) and the collector has reported with the expected version and its capabilities. Otherwise AZD shows "Failed" with the text of Zigbee2MQTT or "Timed out" with the reason.

The card shows the shipped, installed and reported version, the checksum comparison and the state. If another version than the shipped one is installed, even if only the version number differs, it says "Update available" (or "Newer version installed") with the button "Update to …"; the same button sits in the notice band of the overview ("New collector available" or "Collector does not match AZD"). A current collector or a differing copy of the same version can be reinstalled. With **"Update the collector automatically"** at the top of the collector settings (applies to all instances, off by default) AZD installs the shipped collector by itself after a short wait when another version runs, at most once per AZD version; never if no collector is installed or it was changed by hand. AZD only replaces a newer installed version, or one whose order AZD cannot determine (e.g. `0.2.0-dev`), if this is explicitly confirmed in the dialog. If the installed collector was changed by hand, the dialog says that these changes will be lost. "Remove collector" sends `bridge/request/extension/remove`.

If it does not work, AZD names the reason and links to this guide:

| Display | Cause | Remedy |
| --- | --- | --- |
| "doesn't allow external extensions (advanced.enable_external_js: false)" | Zigbee2MQTT has switched off external extensions; it then does not answer the request at all | set the option in Zigbee2MQTT to `true` and restart, or install by hand (way 2 below) |
| "Zigbee2MQTT … is too old" | Zigbee2MQTT 1.x | update Zigbee2MQTT |
| "Timed out: Zigbee2MQTT didn't answer" | usually external extensions switched off in older Zigbee2MQTT versions that do not report this in `bridge/info` | as above |
| "Failed: Zigbee2MQTT reports …" | Zigbee2MQTT could not write or load the file; the text comes from Zigbee2MQTT | check the Zigbee2MQTT log; Zigbee2MQTT renames a faulty file to `.invalid` at the next start |
| "Failed: Zigbee2MQTT reports: azd_collector.cjs contains invalid code: EACCES: permission denied …" | Zigbee2MQTT may not write to the folder `external_extensions`, typically with Docker using `user:` and a data folder owned by another user. Zigbee2MQTT calls this "invalid code"; the permissions are meant | give the data folder including `external_extensions` to the user Zigbee2MQTT runs as, or install by hand (way 2 below) |
| "didn't check in as version …" | Zigbee2MQTT has saved, but the collector does not send | check the Zigbee2MQTT log (line `azd_collector … started`) |
| "doesn't list the collector" / "still lists the collector" | Zigbee2MQTT agreed, but the list of extensions does not match | check the Zigbee2MQTT log, restart Zigbee2MQTT |

AZD never installs other code and never under another name. If there is a copy under another name in Zigbee2MQTT (e.g. `azd_collector.js` by hand), AZD names it in the card and in the dialog and leaves it unchanged. Zigbee2MQTT only runs one of the two, after a restart possibly the copy instead of the AZD collector; "Remove collector" can then also stop the copy that is currently running. So remove the copy in Zigbee2MQTT under "Extensions".

### By hand

One way is enough:

After the installation through the Marketplace the file `azd_collector.cjs` is in `config/custom_components/azd/`, likewise at the top level of the release ZIP; built yourself in `tmp/z2m/`.

1. **Via the Zigbee2MQTT interface:** Under "Extensions" create a new extension named `azd_collector.cjs`, paste the content of `azd_collector.cjs` and save. Zigbee2MQTT loads it immediately.
2. **As a file:** copy `azd_collector.cjs` into the folder `external_extensions` in the Zigbee2MQTT data directory and restart Zigbee2MQTT. Create the folder if it is missing. Where the data directory is:
   - Add-on: `/config/zigbee2mqtt/external_extensions/`.
   - Docker (image `koenkk/zigbee2mqtt`): `/app/data/external_extensions/` in the container, so on the host in the folder mounted as `/app/data` (e.g. `./zigbee2mqtt-data/external_extensions/`).
   - Other installation (e.g. systemd): `data/external_extensions/` in the Zigbee2MQTT installation folder or under `ZIGBEE2MQTT_DATA`.

   The file must be readable for the user Zigbee2MQTT runs as (with Docker and `user: 1000:1000`, that user). For the installation from the AZD interface Zigbee2MQTT must also be allowed to write to `external_extensions`.

To update, save the extension again under the same name. Zigbee2MQTT stops the old copy. If an older copy is still running anyway, the new one shuts it down (hooks, listening, batches) before setting its own hooks. So nothing is reported twice.

## Checking

- After loading, the Zigbee2MQTT log contains a line like `azd_collector 0.0.7 started: adapter ZStackAdapter, raw stream true, EZSP callbacks false, round trips true; publishing on bridge/azd/events`. With EmberZNet it says `adapter EmberAdapter, raw stream false, EZSP callbacks true`.
- In AZD `ingest.batches_accepted` of the instance rises under `system/status`. The repairs notice "No collector data" disappears.
- Read-only from outside: `scripts/rauchtest.py` (see below) counts the incoming batches.

## Removing

1. In AZD choose "Remove collector" in the card "Data collection", or delete `azd_collector.cjs` under "Extensions" in the Zigbee2MQTT interface, or remove the file from `external_extensions` and restart Zigbee2MQTT.
2. On removal the collector withdraws all hooks and sends the rest of its buffer. It leaves nothing behind in Zigbee2MQTT: no settings, no retained messages.

After about 15 minutes without data AZD reports the notice "No collector data" in Home Assistant. It disappears when the instance is removed in AZD or when the collector sends again.

## Read-only smoke test

`scripts/rauchtest.py` connects to the broker and only subscribes to `+/bridge/info` (up to three levels) and `<base_topic>/bridge/azd/events`. It sends nothing. It prints the instances found (base topic, version, coordinator type) and the batches received, no credentials and no other content of `bridge/info`.

```bash
# enter the credentials in tmp/rauchtest.env (never versioned), then:
tmp/venv/bin/python -B scripts/rauchtest.py --seconds 60
```

## Development and tests

| Command | Content |
| --- | --- |
| `bash scripts/sammler-pruefen.sh` | Biome (format, lint), TypeScript type check, Node tests, build, loading like Zigbee2MQTT with Node 22.2, 22 and 24 (without warning) |
| `bash scripts/sammler-e2e.sh` | end to end: built collector in the Node test harness → throwaway broker (mosquitto) → AZD core in production mode |
| `bash scripts/sammler-installation-pruefen.sh` | installation from the interface against a real, fresh Zigbee2MQTT 2.14.4 in a container (own Docker network, throwaway broker, data in anonymous volumes, removed afterwards). Only the radio adapter is replaced (`tests/e2e/z2m_fake_adapter.cjs`, without hardware). Checked: install, byte-identical code, report of the collector from within Zigbee2MQTT, reinstall, rejection text, remove; with `advanced.enable_external_js: false` nothing is sent |
| `bash scripts/extern-mqtt-pruefen.sh` | AZD in Home Assistant (test harness with the real MQTT integration, `tests/ha/test_external_mqtt.py`) against three Zigbee2MQTT 2.14.4 in containers without radio: two on broker A with the base topics `zigbee2mqtt` and `haus/zigbee`, one on broker B in another Docker network, mirrored to broker A by a mosquitto bridge. Checked: discovery via `bridge/info` (MQTT discovery and "Automatic"), manual setup with another base topic, two separate instances, collector installation and removal across the bridge, a second broker in Home Assistant is refused |
| `bash scripts/pruefen.sh` | all checks including the ones above; without Docker the collector steps are skipped with a notice, with `AZD_SAMMLER_PFLICHT=1` that is an error |

- The Node dependencies are in `tmp/z2m/node_modules`. `z2m_extension/node_modules` is only a link to it.
What the tests cover and what they do not:

- **Real zigbee-herdsman adapter:** `test/herdsman.test.ts` puts the collector on a real `ZStackAdapter` from zigbee-herdsman 11.4.2. Only the serial port (bytes are pushed into the transport) and the radio request `dataRequest` (returns a given status) are replaced. herdsman's send path, retries, response matching and byte parser thus run for real.
- **Real Ember adapter:** `test/herdsman-ember.test.ts` puts the collector on a real `EmberAdapter` from zigbee-herdsman 11.4.2 and 11.3.0. The callbacks are written byte for byte the way the coordinator sends them and read by herdsman's own `callbackDispatch`; only `ezspSendUnicast` is replaced (answers with OK). `test/ember.test.ts` checks every stage separately on a mock adapter, and that the absence of each single internal part only switches off the corresponding capability. Nothing has been checked with real Ember hardware. The order of the relays in Ember route records is not confirmed on hardware; the same direction as in the Zigbee specification is assumed (index 0 closest to the source).
- **Loading:** The built collector is loaded the same way as in Zigbee2MQTT and runs in `scripts/sammler-installation-pruefen.sh` in a real Zigbee2MQTT 2.14.4 (without radio: the adapter only reports itself, no devices). In use, the collector has been tried with Zigbee2MQTT 2.14.4 and Home Assistant 2026.12.3 on a real Z-Stack coordinator with ZeroStack firmware. EmberZNet has only been checked against the real `EmberAdapter` of zigbee-herdsman without hardware (see above), not on a real Ember coordinator.
- **Data stream:** The examples in `z2m_extension/test/fixtures/znp_stream.txt` are built according to the MT specification. A test also reads them with the parser of zigbee-herdsman and compares the fields. The order of the relays in route records (`ZDO_SRC_RTG_IND`) is confirmed on a real Z-Stack firmware: in a recording from 2026-12-22, relay 0 was the parent in 31 of 31 cases. Raw data stream recordings from real hardware as test fixtures are still missing.
