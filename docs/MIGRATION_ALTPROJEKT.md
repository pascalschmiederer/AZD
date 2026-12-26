# Moving from the former project

**English** | [Deutsch](MIGRATION_ALTPROJEKT.de.md)

**What:** Guide for switching from the previous integration `z2m` (former project, fork of `nphil/z2m_ha`) to Advanced Zigbee Diagnostics (`azd`), including running both side by side and taking over the diagnostic settings.
**Why:** Anyone coming from the former project should not have to enter their thresholds and profiles again, and should be able to compare both integrations for a while. The base topic and the diagnostic configuration are taken over, not the measurement history, because it rests on a different measurement basis.

## What is taken over

| From the former project | In AZD | Taken over |
|---|---|---|
| Base topic (config entry of `z2m`) | Base topic of the instance | as a suggestion during manual setup |
| Global thresholds (`defaults`) | Values of the instance | yes |
| Built-in profiles (routers, plugs, lights, motion, temperature, thermostats) | Standard profiles `router`, `plug`, `light`, `motion`, `climate_sensor`, `thermostat` | own values and a changed name; unchanged profiles leave no entry |
| Own profiles | own profiles with the same ID and the same name | yes; an ID that AZD uses itself (such as `router`) gets the prefix `former_` |
| Device assignment and device values (per IEEE address) | Device entries | yes; "no profile" becomes "automatic", as for all devices without an entry (see below) |
| Warning exclusions | Warning exclusions | yes, the same 19 warnings |
| Background checks per profile or device | Field `background` | yes, unless the global switch of the former project was "off": then no "on" is taken over |
| Global switch of the background checks | – | no; AZD has no such switch, background checks are off there until they are switched on |
| Measurement history (minute, hour, day values), routes, energy scans, log | – | no; different measurement basis, AZD starts with its own history |

Differences after the takeover:

- Devices without a profile in the former project get the automatic assignment in AZD. In the former project only the global values applied to them; AZD assigns them to a standard profile by device type, which may bring its own values (see next point). If you do not want that, set the device's profile in AZD to "no profile".
- A device with one of the built-in profiles also gets the values of its standard profile in AZD, as far as the former project does not set them itself, for example the expected report interval of battery devices or 1500/25000 ms response time for thermostats.
- `min_lqi` defaults to 50 in AZD instead of 55; a value explicitly set in the former project stays.
- `rejoins` counts per sliding hour in AZD instead of per health window of Zigbee2MQTT.
- Fields: [DATENMODELL.md](DATENMODELL.md#diagnostic-profiles).

A value that AZD does not accept is left out and named in the dialog with its path (in English, as in the API). If the renamed ID of an own profile collides with another own profile of the same ID, the second one is not taken over and is named. If the takeover as a whole results in a contradiction (such as `watch_ms` above `response_ms`), nothing is taken over.

## Steps

### 1. Back up

Create a Home Assistant backup (**Settings → System → Backups**). The takeover only reads the files of the former project and does not change them.

### 2. Install and set up AZD

Installation and setup as in [INSTALLATION_HA.md](INSTALLATION_HA.md). Automatic setup finds the Zigbee2MQTT instance by itself; in manual setup the base topic of the former project is pre-filled. Then install the collector `azd_collector` ([SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md)).

### 3. Take over the diagnostic settings

**Settings → Devices & services → Advanced Zigbee Diagnostics → Configure → Take over from the former project.** The menu item only appears if `/config/.storage/z2m.latency` exists.

1. The dialog shows how many values, profiles and device entries would be taken over, the base topic of the former project and what is not taken over. Nothing has changed up to this point.
2. Tick "Take over now" and submit. The values end up in the instance of this entry. Values already set in AZD that the former project does not set stay; if the former project sets the same value, its value applies.
3. Check the result under **Zigbee diagnostics → Settings → Diagnosis profiles**.

If the former project serves a different Zigbee2MQTT instance than this entry, the dialog shows both base topics; then take over in the matching entry. Repeating is possible and only overwrites the values taken over.

It also works without the dialog via the API: command `diagnostics/former/import` ([API.md](API.md)).

### 4. Running side by side

Both integrations can run at the same time: AZD has its own domain `azd`, its own entries, its own panel (`/azd` instead of `/z2m`) and its own files (`/config/azd/`, `/config/.storage/azd.settings`). Neither reads or writes the files of the other; AZD reads `z2m.latency` only during the takeover.

Keep in mind:

- Both hook an extension into Zigbee2MQTT: the former project `z2m_ha_lqi.js` and `z2m_ha_timing.js`, AZD `azd_collector`. Zigbee2MQTT runs all of them; that costs a little more CPU time.
- Background checks and network tests of the former project create radio traffic that AZD measures as normal traffic. For a clean comparison, switch off the background checks in the former project.
- A map scan or energy scan should not run in both at the same time. An energy scan stops Zigbee2MQTT for about 30 s; during that time both are missing data.
- Notifications and repair notices may arrive twice.

### 5. Remove the former project

Once AZD shows everything you need:

1. Delete the entry of the former project under **Devices & services** and uninstall it in the Marketplace or delete `config/custom_components/z2m/`.
2. Remove the extensions `z2m_ha_lqi.js` and `z2m_ha_timing.js` in Zigbee2MQTT (Zigbee2MQTT interface, "Extensions"). The former project does not remove them itself.
3. Restart Home Assistant.
4. Optionally delete the files `/config/.storage/z2m.latency`, `z2m.energy_scans` and `z2m.log_restore`. Without `z2m.latency` the menu item for the takeover disappears.

Back to the former project: delete the AZD entry and set up the former project again. Its files are unchanged unless they were deleted.

## Walk-through on a test instance

Not yet walked through on a Home Assistant test instance. So far the takeover has been checked with an example configuration of the former project (derived from its code, artificial devices; the former project's own validation accepts it unchanged): `tests/ha/daten_migration/altprojekt/z2m.latency`, tests `tests/core/test_former.py` and `tests/ha/test_migration.py`.

Procedure for the walk-through (test instance with the former project set up, not the production system):

| Step | Expected | Result |
|---|---|---|
| In the former project, create an own profile, assign it to a device, override a value of a device, exclude a warning | saved | open |
| Install AZD, open manual setup | base topic of the former project pre-filled | open |
| Configure → Take over from the former project | number of values, profiles, devices matches the former project | open |
| Take over, open diagnosis profiles in AZD | profile, assignment, device value and exclusion present | open |
| Let both run side by side for an hour | both panels reachable, no errors in the log | open |
| Remove the former project, remove the extensions, restart | AZD keeps running unchanged | open |
