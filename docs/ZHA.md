# AZD with ZHA

**English** | [Deutsch](ZHA.de.md)

**What:** How AZD diagnoses a network of the "Zigbee Home Automation" integration (ZHA), what it shows there and what it doesn't.
**Why:** ZHA offers less diagnostic data than Zigbee2MQTT. This page says what to expect.

**Status: experimental.** The ZHA part is tested with the real ZHA code on a simulated coordinator and with made-up networks, not yet on a real ZHA network. Feedback helps: [Reporting a problem](../README.md#reporting-a-problem).

## Principle: read only

AZD changes nothing in ZHA, sends nothing into the Zigbee network and starts no scans. It does not read the network key, link keys or backups of ZHA.

## Setting it up

1. [Install](INSTALLATION_HA.md#installation) AZD. ZHA does not need MQTT.
2. **Settings → Devices & services → Add integration → Advanced Zigbee Diagnostics** and choose **ZHA (experimental)**. You can add Zigbee2MQTT networks as well; each network gets its own entry.
3. Decide whether AZD should use the **extended ZHA diagnosis**. It is off until you turn it on.

You can change this later: **Settings → Devices & services → Advanced Zigbee Diagnostics → gear (Configure) → ZHA diagnosis**.

### With or without the extended diagnosis

| | Without | With |
| --- | --- | --- |
| Source | device and entity registry of Home Assistant | plus internal functions of ZHA |
| Devices, availability, outages | yes | yes |
| Device type, LQI, RSSI, last heard | no | yes, as far as ZHA knows them |
| Network map, parent, end devices per router | no | yes |
| History of parent, neighbor and routing tables | no | yes |
| Observed routes (route records) | no | yes, if the coordinator reports them |
| Last hop, hops and router usage | no | only with a Z-Stack coordinator |
| Maintenance risk | low | ZHA can change these functions with any Home Assistant version |

## The first hours

- **Right away:** devices, availability and whether ZHA is running.
- **After a few hours:** the network map becomes complete. ZHA queries the neighbor and routing tables by itself, about every four hours; AZD reads the result.
- **After about a day:** signal values and history give a reliable picture.

ZHA does not say when it read a table. If AZD does not know the exact time, it says "or earlier". In the history of a device it then says "at this time at the latest".

## What is not available with ZHA

- **Response times, unanswered requests and retries**, and with them the "Performance" page. AZD would have to step into how ZHA sends.
- **Tests at the push of a button, map scan and energy scan.** AZD sends nothing through ZHA.
- **Collector, ZeroStack telemetry and Z2M log.** They belong to Zigbee2MQTT.
- **Groups and bindings.**

AZD hides these pages and buttons for ZHA. If you run both, they stay for your Zigbee2MQTT networks.

## Rating

The diagnosis uses the same rules and profiles as with Zigbee2MQTT. Because response times are missing, a device gets "Nothing conspicuous (without response times)" at best instead of "Fine". An entry in a routing table never counts as an observed route: it only says where the router would send.

## Messages about the ZHA version

- **"AZD hasn't been checked with ZHA … yet":** Your ZHA version is not on the list of checked versions. Usually everything works anyway. You can put the note away; it only comes back with the next version.
- **"AZD can't read all of ZHA …":** ZHA changed something. The message names the affected parts. Look for an update of AZD.

Checked versions: ZHA 2.4.2 (Home Assistant 2026.11.0) and 2.5.2 (Home Assistant 2026.12.3), both with a simulated coordinator.

An error while reading ZHA leaves ZHA itself and your Zigbee2MQTT networks alone.

## Export

[Export and capture](FUNKTIONEN.md#data-and-export) also work for ZHA, pseudonymized as with Zigbee2MQTT. Groups and replay are missing. ZHA has no device description by which AZD could recognise motion sensors. So the time series stay in only for devices whose clusters are all harmless; without the extended diagnosis for none. If you need the times, tick "Include motion and presence".
