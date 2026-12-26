# Advanced Zigbee Diagnostics (AZD)

[![Validate](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml) [![Tests](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml) [![Marketplace: custom repository](https://img.shields.io/badge/Marketplace-custom_repository-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/) [![Downloads](https://img.shields.io/github/downloads/pascalschmiederer/AZD/total)](https://github.com/pascalschmiederer/AZD/releases)

**English** | [Deutsch](README.de.md)

**Know what is going on in your Zigbee network.** AZD is an integration for Home Assistant that works with Zigbee2MQTT and, experimentally, with ZHA. It shows which devices really have problems, why, and whether the cause lies with the device, a router or the coordinator. Instead of a flood of warnings you get a clear rating with the reason in one sentence.

Why AZD exists: [the idea behind it](docs/WARUM_AZD.md).

![Overview](docs/bilder/uebersicht-en.png)

## At a glance

- **Route to the coordinator:** For every device the whole route via parent and relays to the coordinator, with the signal strength on every hop (LQI, with ZeroStack also RSSI) and where each value comes from. Plus the history: which routes the device took in the period, how often it switched, how long a route held, and whether the last hop at the coordinator matches the stored route.
- **Overview:** See at a glance whether everything is running, which devices are acting up and how long the network has been calm ("Stable for"). Plus response times, unanswered requests and the state of MQTT, Zigbee2MQTT and the coordinator.
- **Diagnosis per device:** Critical, warning, worth a look or fine, always with a reason, for example "Not answering · 9 of 12 unanswered". The limits behind it are under "Details and limits". Battery devices, sleeping devices and plugs are rated by their own profiles. Give lamps behind a wall switch the profile "Light behind a wall switch", and they don't count as a fault while they have no power.
- **Routers and bottlenecks:** Which routers the devices send through, which routers carry too many devices, and which devices hang on a single router.
- **Performance:** How fast each device answers over which way back, plus response times by hops and before and after route changes. Up to 14 days back, purely from data already recorded; the comparison by way back needs a Z-Stack coordinator.
- **Network map:** A moving map with coordinator, routers and end devices, observed routes, weak links and earlier routes.
- **Radio analysis:** Energy scan of all 16 Zigbee channels with Wi-Fi overlap and stored measurements to compare.
- **Tests at the push of a button:** Query one device, all routers, or a battery device when it wakes up, with response time and error code.
- **Home Assistant:** Diagnostic entities, including which devices are online, offline or missing, actions for automations, events, logbook entries and summarised notifications with quiet times.
- **With ZHA (experimental):** Devices, outages, signal values, network map and history of a ZHA network, read only. [What works and what doesn't](docs/ZHA.md).
- **Export and capture:** A pseudonymized export of the diagnostic data for a bug report or as a test dataset, with a preview before the download. A capture records everything that happens during a period, so a fault can be replayed later exactly as it happened.
- **On phones:** A layout of its own with a bar at the bottom; all other pages sit behind "More".

In normal operation AZD sends nothing into the Zigbee network. Tests and scans only run when you start them. AZD does not store your sensor readings.

## Pictures

### Route to the coordinator

The whole route of a device with the signal per hop, plus the route history with switches and deviations.

![Route to the coordinator](docs/bilder/weg-en.png)

### Diagnosis

All devices sorted by what needs attention, with the reason in one line.

![Diagnosis](docs/bilder/diagnose-en.png)

### Device

Rating, key metrics and response times of one device in the chosen period.

![Device](docs/bilder/geraet-en.png)

### Routers

Usage, bottlenecks and dependencies. With ZeroStack coordinators the RSSI stands next to the LQI.

![Routers](docs/bilder/router-en.png)

### Performance

Which way back answers how fast, per device, by hops and by last hop.

![Performance](docs/bilder/performance-en.png)

### Network map

Coordinator, routers and end devices with their links. Tap a device for details and its route.

![Network map](docs/bilder/karte-en.png)

### Radio analysis

How busy the Zigbee channels are, where Wi-Fi overlaps and which channel is quietest.

![Radio analysis](docs/bilder/funkanalyse-en.png)

### Tests

Targeted queries with the result per device or router.

![Tests](docs/bilder/tests-en.png)

### On phones

<img src="docs/bilder/handy-en.png" alt="Overview on a phone" width="300">

## Getting started

### Before you start

- Home Assistant 2026.11 or newer (tested with 2026.11 and 2026.12); the Marketplace is built in
- One of the two:
  - **Zigbee2MQTT** 2.x, connected to the same MQTT broker as the MQTT integration in Home Assistant
  - **ZHA** (experimental, reduced features, no MQTT needed); see [With ZHA](#with-zha)
- Only for the collector: external extensions allowed in Zigbee2MQTT (`advanced.enable_external_js: true`). New installations of Zigbee2MQTT 2.11.0 or later have this off by default. The basic diagnosis (response times, LQI, availability) works without it.
- A fresh backup of Home Assistant and, if you use it, Zigbee2MQTT. Installing the collector changes a running Zigbee2MQTT.

### 1. Install

[![Open AZD in the Marketplace of your Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=pascalschmiederer&repository=AZD&category=integration)

The button opens AZD in the Marketplace of your own Home Assistant (via my.home-assistant.io). Confirm adding the custom repository, select **Install**, restart Home Assistant and continue with step 2. Or by hand:

1. Open **Settings → Marketplace**, select **Add from link** and enter `https://github.com/pascalschmiederer/AZD`. If you are asked for the type, choose **Integration**.
2. On the page of **Advanced Zigbee Diagnostics** select **Install**.
3. Restart Home Assistant.

The first time, the Marketplace shows a notice about the risks of community content, which you have to accept. For custom repositories it also needs a connection to a GitHub account (**Connect GitHub**); after connecting, use the button above again.

The Marketplace installs the newest release and its `azd.zip`. The repository state itself cannot be installed: if the Marketplace offers a commit (e.g. "Version 8dc7f41") instead of a version number, do not install it; select **⋮ → Include pre-releases** on the page of AZD instead.

Without the Marketplace: unpack `azd.zip` from the [releases](https://github.com/pascalschmiederer/AZD/releases) into `config/custom_components/azd/` and restart.

### 2. Set up

**Settings → Devices & services → Add integration → Advanced Zigbee Diagnostics.** If you use ZHA, choose the network: Zigbee2MQTT or **ZHA (experimental)**. AZD finds your Zigbee2MQTT instances by itself and uses the MQTT connection of Home Assistant, no extra login. If Home Assistant runs from an SD card or USB stick, AZD asks how long to keep raw data; 24 hours is a good choice there.

### 3. Install the collector (Zigbee2MQTT only)

Open **Zigbee Diagnostics** in the sidebar. The overview shows "Collector not installed"; click **Install collector** and confirm. It is done when the card says **Confirmed**. Without the collector you only get response times and LQI, no routes and no last router. If it fails, AZD names the reason; see [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.md).

### 4. Give it a day

Right after the start many devices show **Too little data**. A rating needs at least 5 measurements per device, and battery devices that rarely report take longer. After about a day the picture is reliable. Threshold proposals need 7 days of history.

### 5. First look

- **Settings → About:** which values your coordinator and collector deliver.
- **Overview:** anything critical or offline?
- **Diagnosis:** the devices that need attention, each with a reason.
- **A device → Path to the coordinator:** how it reaches the coordinator and where the signal is weak.

### With ZHA

ZHA offers less diagnostic data than Zigbee2MQTT, and support is new. AZD only reads: it changes nothing in ZHA and sends nothing into the network.

1. While adding the integration choose **ZHA (experimental)**.
2. Turn on the **extended ZHA diagnosis** if you want more than devices and availability. It adds signal values, network map, parent and history, but uses internal functions of ZHA that can change with any Home Assistant version. It is off until you decide.
3. Skip the collector; ZHA has none. Give the network map a few hours: ZHA reads the tables itself, about every four hours.

| | Zigbee2MQTT | ZHA |
| --- | --- | --- |
| Rating, outages, events, entities, notifications | yes | yes, without response times |
| Signal values, network map, parent, history | yes | with the extended diagnosis |
| Routes and routers in use | depends on the coordinator | depends on the coordinator, with the extended diagnosis |
| Response times, retries, Performance page | yes | no |
| Tests, map scan, energy scan | yes | no |
| Export and capture | yes | yes, without replay |

If your ZHA version has not been checked with AZD, or AZD can no longer read a part of it, the overview says so. All details: [AZD with ZHA](docs/ZHA.md).

### Optional: set up the energy scan

The energy scan measures how busy the 16 Zigbee channels are, for example from Wi-Fi. To do that AZD has to stop Zigbee2MQTT for about 30 seconds and start it again. Without the setup the scan is simply off, everything else keeps working. Only works with Zigbee2MQTT and a Z-Stack coordinator.

**Radio analysis → Set up** (admins only):

| Field | What to choose | Why |
| --- | --- | --- |
| Way | **Home Assistant Supervisor (add-on)** | AZD stops and starts Zigbee2MQTT through the Supervisor. Only there with Home Assistant OS or Supervised. |
| Zigbee2MQTT add-on | your Zigbee2MQTT add-on | So AZD stops the right one. With several instances, pick the matching add-on for each. |
| Address of the coordinator | leave empty for a network coordinator (`tcp://…`) | AZD then reads it from Zigbee2MQTT. A USB stick usually cannot be opened by AZD under Home Assistant OS, because it belongs to the add-on. |
| Scans for a recommendation, time windows | keep the defaults (3 scans in 2 of 4 six-hour windows) | Wi-Fi load changes over the day. A channel recommendation from a single scan would be a guess. |
| Saved scans at most | keep the default (50) | Older unnamed scans are removed first, named ones never. |

AZD never changes the channel; it only shows the measurements and, once there are enough, a recommendation.

### Good to know

- Tests send to your network. Background checks are off by default. Run an energy scan when nobody needs the lights.
- Updates come through the Marketplace and appear under **Settings → Updates**. When the collector then differs from the one shipped with AZD, the overview offers the update; if you like, AZD updates it by itself (Settings → Collector).
- Backup, update, removal and all settings: [docs/INSTALLATION_HA.md](docs/INSTALLATION_HA.md).

## Privacy

Everything runs locally in your Home Assistant. AZD has no telemetry, no cloud service and no account, and it does not contact any server on the internet: no usage statistics, no update check, no web fonts or scripts loaded from elsewhere. It only talks to your own MQTT broker and Zigbee2MQTT, reads ZHA inside Home Assistant if you add it, and, for the optional energy scan, to the Home Assistant Supervisor or your coordinator in your own network. All data stays in `/config/azd/` and in Home Assistant's own storage. An export is only created when you ask for one, and you decide whether to share it. When you remove the last AZD entry, the data stays; a hint under **Settings → Repairs** offers to delete it, showing size and content first (keeping is the default). Removing one of several entries works the same way for the data of that instance only. Installing and updating through the Marketplace downloads AZD from GitHub; that is the Marketplace, not AZD.

## Reporting a problem

If AZD rates something wrong or shows a fault, a pseudonymized export helps most. You find both tools under **Settings → Export and capture**.

1. **Start a capture** (1 to 168 hours, default 24) before or right when the problem shows up. AZD then keeps all raw data of that period until you export or release it (7 days at most).
2. **Create the export** with the source **Capture**. Only this export contains the raw messages of Zigbee2MQTT and the collector, so the fault can be replayed step by step. An export of the **stored data** carries measurements and statistics, but a replay of it only rebuilds the devices, not the ratings.
3. **Check the preview** and download exactly that file. Names, IEEE and network addresses, areas, host names and credentials are replaced or left out; motion, presence and switching times are left out by default. The device inventory (models and number), network structure and timing can still allow conclusions, so look through the file before you share it.
4. **Open an issue** at https://github.com/pascalschmiederer/AZD/issues, describe what you expected and what happened, and attach the file.

## Known limitations

AZD is a beta. Some things appear in the interface but depend on the coordinator or could not yet be checked on real hardware. Which values your setup delivers is listed under **Settings → About** as capabilities per instance.

- **ZHA is experimental:** Tested with the real ZHA code on a simulated coordinator, not yet on a real ZHA network. There are no response times, retries, tests or energy scans. The extended diagnosis relies on internal functions of ZHA that can change with any Home Assistant version. See [AZD with ZHA](docs/ZHA.md).
- **Tested hardware:** So far AZD has only run on real hardware with a Z-Stack coordinator with ZeroStack firmware (Home Assistant 2026.12, Zigbee2MQTT 2.14). Everything else is covered by automated tests only. With Z-Stack, the last router and hop count only appear if the firmware sends them.
- **EmberZNet (e.g. Sonoff ZBDongle-E, SkyConnect):** Supported by the collector (RSSI per message, send status, errors of the serial link), but only tested against the Ember code of Zigbee2MQTT (zigbee-herdsman), not with a real Ember coordinator. EmberZNet reports no last hop and no hop count, so "Path to the coordinator" and "Routers" show these parts as "not supported", and the "Performance" page has no comparison by way back. The order of the relays in routes reported by an Ember coordinator is assumed from the Zigbee specification and not confirmed. The diagnostic export does not yet contain the Ember-specific events.
- **Other adapters (deCONZ, ZiGate, ZBOSS, …):** Only response times and LQI. Route, router usage, send status and RSSI are shown as "not supported". Not tested on hardware.
- **Devices without a readable value (e.g. pure repeaters):** Device and router tests reach them with a basic read of the Zigbee version, the same check Zigbee2MQTT uses for availability. The answer is only visible through the collector, so these devices can only be tested with the collector installed. The previous way through Zigbee2MQTT (now the fallback) was confirmed on a real repeater with a Z-Stack coordinator; the collector's new query channel has so far only been tested against a simulated Zigbee2MQTT, not on real hardware.
- **ZeroStack telemetry:** Counters of dropped duplicates need ZeroStack firmware 1.1 or newer.
- **Radio analysis (energy scan):** Only with Z-Stack coordinators and only with the Zigbee2MQTT add-on under the Home Assistant Supervisor (Home Assistant OS or Supervised). Zigbee2MQTT stops for about 30 s during a scan. Tried once on a real installation; with a coordinator attached by USB, AZD usually cannot open the stick under Home Assistant OS, and this case is untested.

What is tested on hardware, only checked against the source code or not supported, per adapter and feature with versions and dates: [compatibility list](docs/KOMPATIBILITAET.md). Details per adapter: [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.md).

## More

- [Why I built AZD](docs/WARUM_AZD.md)
- [All features in detail](docs/FUNKTIONEN.md)
- [Installation and setup](docs/INSTALLATION_HA.md)
- [AZD with ZHA](docs/ZHA.md)
- [Installing the collector by hand](docs/SAMMLER_INSTALLATION.md)
- [Moving from `z2m_ha`](docs/MIGRATION_ALTPROJEKT.md)

## Acknowledgements

- **[z2m_ha](https://github.com/nphil/z2m_ha)** by Nitin Philip (MIT). AZD is a rebuild of this integration. The collector's exchange with ZeroStack coordinators and the thresholds of the ZeroStack hints are derived from it.
- **[ZeroStack](https://github.com/smlight-tech/zerostack)** by SMLIGHT (Apache-2.0). The explanations of coordinator status codes and fault patterns are based on its diagnostic catalog, and the optional coordinator telemetry uses the extensions of the ZeroStack firmware. AZD contains no ZeroStack firmware.

## License

MIT, see [LICENSE](LICENSE). AZD is a rebuild of the integration `z2m_ha` (MIT, © 2026 Nitin Philip). Third-party notices: [NOTICE](NOTICE). For developers: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).
