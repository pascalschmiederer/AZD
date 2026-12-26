# Compatibility with coordinator adapters

**English** | [Deutsch](KOMPATIBILITAET.de.md)

**What:** Which AZD feature works with which Zigbee2MQTT coordinator adapter and which installation type of Zigbee2MQTT and MQTT, and how well that is backed up.
**Why:** What AZD can measure depends on the adapter. So far only a Z-Stack coordinator with ZeroStack firmware has been tested on real hardware; everything else has been checked against the source code of Zigbee2MQTT and zigbee-herdsman or is not supported at all.

The tables on this page apply to Zigbee2MQTT. ZHA is supported experimentally, with fewer features: [ZHA.md](ZHA.md).

## Status per entry

- **tested on hardware:** tried on a real coordinator in a real installation (version and date in the table).
- **only checked against the source code:** automated tests against the code of Zigbee2MQTT or zigbee-herdsman (partly against its real adapter classes without radio), not on a real coordinator of this type.
- **not supported:** the adapter does not provide the value. AZD shows "not supported".

Which values an installation actually provides is reported by the collector as capabilities; AZD shows them per instance under **Settings → About**. Details on the capabilities: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md).

## Tested versions

| Adapter | Status | Firmware | Zigbee2MQTT / zigbee-herdsman | Home Assistant | Date |
| --- | --- | --- | --- | --- | --- |
| Z-Stack with ZeroStack | tested on hardware | ZeroStack, release 1.0.4 | Zigbee2MQTT 2.14.4 | 2026.12.3 | 2026-12-22 to 2026-12-24 |
| Z-Stack (TI firmware without ZeroStack) | only checked against the source code | – | `ZStackAdapter` from zigbee-herdsman 11.4.2 | – | – |
| EmberZNet | only checked against the source code | – | `EmberAdapter` from zigbee-herdsman 11.3.0 and 11.4.2 | – | – |
| deCONZ, ZiGate, ZBOSS, others | only checked against the source code | – | interfaces of Zigbee2MQTT 2.14 | – | – |

## Features per adapter

Abbreviations: **HW** = tested on hardware, **QC** = only checked against the source code, **–** = not supported. The numbers refer to the notes below.

| Feature | Z-Stack with ZeroStack | Z-Stack | EmberZNet | deCONZ | ZiGate | ZBOSS | others |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Response time | HW | QC | QC | QC | QC | QC | QC |
| LQI | HW | QC | QC | QC (1) | QC (1) | QC (1) | QC (1) |
| RSSI | HW (2) | – | QC | – | – | – | – |
| Route records | HW (3) | QC | QC (4) | – | – | – | – |
| Last hop and hops | QC (5) | – (5) | – | – | – | – | – |
| Performance: comparison by way back | QC (14) | QC (14) | – | – | – | – | – |
| Send status | QC | QC | QC (6) | – | – | – | – |
| Retries | HW (7) | QC (7) | – | – | – | – | – |
| Device test and router test | HW (8) | QC | QC | QC | QC | QC | QC |
| Network map | HW (9) | QC | QC | QC | QC | QC | QC |
| Energy scan | HW (10) | QC (10) | – | – | – | – | – |
| Restart and fault detection | QC (11) | QC (11) | QC (12) | QC (13) | QC (13) | QC (13) | QC (13) |

Notes:

1. Only from the device messages of Zigbee2MQTT. Without numbered reports there is no gap counting (`sequence` not supported) and no processing time in Zigbee2MQTT.
2. Only "limited": the RSSI of the last radio frame per device from the coordinator's device table, as long as ZeroStack telemetry is switched on (Settings → System). Read along at the broker on 2026-12-24. Without telemetry: not supported.
3. The order of the relays is confirmed on the real firmware (recording of 2026-12-22: relay 0 was the parent in all cases).
4. With LQI and RSSI of the last hop. The order of the relays is assumed from the Zigbee specification, not confirmed on hardware.
5. From received frames only if the firmware appends the last hop and radius; without that, "Path to coordinator" and "Routers" show these parts as "not supported", and router usage stays unknown. Independently of this, the ZeroStack device table names the last router per device (seen on hardware on 2026-12-24).
6. EmberZNet status (`messageSent`, value range `SLStatus`), never mixed with Z-Stack codes.
7. Z-Stack: send attempts per request from zigbee-herdsman (QC). ZeroStack in addition: MAC and APS retries on the first radio hop from the telemetry (HW, 2026-12-24). EmberZNet retries inside the coordinator and reports no retries per request.
8. Device test on a repeater without a readable value via the basic read (`zclVersion`) confirmed on 2026-12-24; the router test ran in the first real-world test on 2026-12-23. The queries go through Zigbee2MQTT and do not depend on the adapter; the basic read needs the collector.
9. Map scan via Zigbee2MQTT used in the real-world test on 2026-12-23, including cancelling. The scan goes through Zigbee2MQTT and does not depend on the adapter.
10. Only Z-Stack, only with the Zigbee2MQTT add-on under the Home Assistant Supervisor. Tried once on a real installation (date not recorded). Untested with a coordinator connected via USB.
11. Coordinator restart with reason (`SYS_RESET_IND`), dropped frames in the data stream and coordinator hangs; only checked against examples built from the MT specification.
12. No restart reason (`coordinator_reset` not supported); instead failure of the serial connection (`ncp_errors`), ASH error counters and stack status.
13. Only restarts of Zigbee2MQTT (`bridge/state`, new collector run) and hangs from answers and frame rate; no restart reason of the coordinator.
14. Only if the firmware appends the last hop (see 5). Recalculated with a recording of a real installation with Z-Stack and ZeroStack (2026-12-24, 652 of 653 answers matched); the page itself has not been checked in live operation yet.

## Installation types

AZD talks to Zigbee2MQTT only through Home Assistant's MQTT integration. How Zigbee2MQTT runs (add-on, Docker, another machine) does not change that; only the features in the second table depend on the Supervisor.

**CT** = checked in containers on 2026-12-24: real Zigbee2MQTT 2.14.4 and mosquitto 2 in their own Docker networks, only the radio adapter replaced (no devices), Home Assistant 2026.11 in the test harness with the real MQTT integration (`scripts/extern-mqtt-pruefen.sh`, `scripts/sammler-installation-pruefen.sh`).

| Feature | Zigbee2MQTT in Docker or on another machine, Home Assistant's broker | Zigbee2MQTT on a second broker |
| --- | --- | --- |
| Discovery via `bridge/info` (suggestion under "Discovered" and step "Automatic") | CT | CT (1) |
| Manual setup with an own base topic, also with several levels (e.g. `haus/zigbee`); a base topic without an answer is questioned | CT | CT (1) |
| Several instances side by side, each with its own state | CT (2) | CT (1) |
| Installing and removing the collector from the interface | CT | CT (1) |
| Collector by hand in `external_extensions`, Zigbee2MQTT as user 1000:1000 with a mounted data folder | CT (3) | – |
| Missing write permission in `external_extensions`: AZD shows "Failed" with Zigbee2MQTT's text (`EACCES`) | CT (3) | – |

Without Supervisor (Home Assistant Container or Core) AZD shows every feature that needs it as not supported; everything else keeps running (test `tests/ha/test_energy_scan.py`, without `hassio`):

| Feature with Supervisor | Without Supervisor |
| --- | --- |
| Detection of the Zigbee2MQTT add-on (capability "Management of Zigbee2MQTT") | "not supported: no Home Assistant Supervisor" |
| Energy scan (only method: stop and start the add-on through the Supervisor) | "Energy scan not supported" with reason; system status "Management interface: not supported"; starting is refused |
| Disk wear (Home Assistant OS only) | "not reported (only Home Assistant OS with the Supervisor reports it)" |

Notes:

1. Home Assistant has exactly one broker: the MQTT integration allows only one entry, and AZD uses its connection without credentials of its own. AZD therefore reaches Zigbee2MQTT on a second broker only if that broker passes the instance's topics in both directions to Home Assistant's broker, with mosquitto e.g. `connection …`, `address …`, `topic <base_topic>/# both 0`. Checked through such a bridge; without a bridge AZD does not see the instance. Base topics must be unique across all connected brokers.
2. Checked with two Zigbee2MQTT on one broker (`zigbee2mqtt`, `haus/zigbee`) and a third through the bridge; installing the collector on one instance leaves the other untouched.
3. Checked once by hand (Zigbee2MQTT 2.14.4 in a container as user 1000:1000, data folder mounted from the host): the copied file loads at start, the installation from AZD writes there; with a read-only `external_extensions` Zigbee2MQTT refuses with `EACCES`. Not part of the repeatable scripts.

## What "not supported" means

A value the adapter does not provide is never 0, never "fine" and never an error:

- Metrics (retries, RSSI, hops, report gaps) show "not supported" without a number; entities in Home Assistant are "unknown" with a reason.
- The rating leaves out the affected aspect ("not rateable"). If the hop data is missing, a weak signal may be that of a relay: it only appears as a suspected hint and does not make the device conspicuous.
- Without the last hop, router usage is "not supported"; no router is shown as "without traffic" or "0 uses".
- None of this creates infrastructure events or notifications.

This is backed by a replay per adapter profile (Z-Stack with and without ZeroStack, EmberZNet, others) in `tests/core/test_adapter_capabilities.py`: with less data, no device is rated worse than with all data.

## Help wanted

If you run AZD with a different coordinator, you can help fill the list: capabilities under Settings → About, firmware and Zigbee2MQTT version and anything that stands out, ideally with a diagnostic export (see [README, "Reporting a problem"](../README.md#reporting-a-problem)).
