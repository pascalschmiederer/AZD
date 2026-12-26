# Changelog

**English** | [Deutsch](CHANGELOG.de.md)

All notable changes to AZD for users. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/). Each GitHub release shows the section of its version.

## [Unreleased]

## [1.0.0-beta.19] - 2026-12-26

### Added

- **Home Assistant:** eight new entities per network, active by default: number of devices in total, online, offline, unknown, missing and excluded, each with the names and IEEE addresses of the devices, plus "Network problem" and "Communication failure". Online and offline come from Zigbee2MQTT or ZHA; AZD sends nothing for this. If Zigbee2MQTT or ZHA itself fails, no device is called offline because of it.
- **Missing devices:** AZD remembers the known devices from this update on and reports one that is gone from Zigbee2MQTT or ZHA without you having removed it. The new action `azd.confirm_missing` takes such devices off the list. With ZHA this needs the extended diagnosis.
- **Excluding devices** works through the diagnosis profile, for example "Light behind a wall switch". See [entities](docs/INSTALLATION_HA.md#entities-actions-and-notifications).

## [1.0.0-beta.18] - 2026-12-26

### Added

- **Diagnosis:** past outages. If Zigbee2MQTT or ZHA reported a device as offline, the diagnosis now says so after the device is back, with start, end, duration and number. Until now such a device could be shown as fine. AZD remembers the changes from this update on, for 14 days; the history of the device shows each one. Times in which AZD or Zigbee2MQTT was not running do not count.

## [1.0.0-beta.17] - 2026-12-26

### Added

- **ZHA (experimental):** AZD can now also diagnose a ZHA network, with or without Zigbee2MQTT beside it. It shows devices, availability and outages, and with the optional extended diagnosis also signal values, network map, parent and history. AZD only reads: it changes nothing in ZHA and sends nothing into the network. Response times, tests and the energy scan are not available there. Not yet tested on a real ZHA network; feedback is welcome. See [AZD with ZHA](docs/ZHA.md).
- **ZHA version:** the overview says when your ZHA version has not been checked with AZD, and names the parts AZD can no longer read.
- **Export and capture** also work for ZHA networks, without replay.

### Changed

- **Setup:** AZD no longer needs the MQTT integration when you only use ZHA. Nothing changes for existing entries.
- **Performance:** the period offers 1 h, 24 h, 7 d and 14 d like the other pages; 48 h is gone.

## [1.0.0-beta.16] - 2026-12-26

### Changed

- **Documentation:** installation, updates and removal are now described for the Marketplace built into Home Assistant since 2026.11 (previously HACS). The Marketplace takes over existing HACS installations.

## [1.0.0-beta.15] - 2026-12-26

### Added

- **Performance:** periods of 7 and 14 days. AZD now stores how fast each device answered over which way back. These values start with this update, so the longer periods fill up over the coming days. Comparisons after a route change still cover the last 48 hours only.
- **Collector:** reports the last hop together with each answer (Z-Stack). Update the collector once; until then AZD assigns the way back by the time of arrival as before.
- **Documentation:** a page on [why AZD was developed](docs/WARUM_AZD.md).

### Changed

- **Documentation:** the known limitations now say that AZD works only with Zigbee2MQTT, not with ZHA.
- **Database:** the update extends the history database. Versions up to 1.0.0-beta.14 cannot open it any more; to go back, restore the backup from before the update.

## [1.0.0-beta.14] - 2026-12-26

### Added

- **"Regularly cut from power":** new option in the diagnosis profile and per device for lamps behind a wall switch. Times without power then no longer count as a fault; in operation the device is rated as usual. After 7 days without a sign of life it is listed under "Worth a look". If other devices use the lamp as a router, AZD says so.
- **Profile "Light behind a wall switch":** ready-made diagnosis profile with this option on. You choose it at the device; AZD never assigns it itself.
- **Performance:** route discoveries show how many of them fell into times without a sign of life; those of devices with the new option stand apart.

### Fixed

- **Performance:** a single slow way no longer squeezes the "Median to p95" bars.

## [1.0.0-beta.13] - 2026-12-26

### Added

- **New page "Performance":** it shows how fast devices answer over which way: per device and way back, by hops, before and after route changes, plus the route discoveries. Period up to 48 hours, purely from existing data. The comparison by way back needs a Z-Stack coordinator.

## [1.0.0-beta.12] - 2026-12-26

### Changed

- **German interface:** Zigbee terms now consistently use the English names, such as hop, last hop, route, frame, join, pairing, ACK, retries, neighbor table, routing table, end device and endpoint. The English texts are unchanged.
- The German name of the Home Assistant entity “Retries per request” is now “Retries je Anfrage”. Existing entity IDs and names you set yourself stay.

## [1.0.0-beta.11] - 2026-12-26

### Changed

- **"Path to the coordinator":** every section now shows both devices and two arrows between them, one per direction, with signal bars, LQI and, where there is one, RSSI. Dashed means: no value known. Source and age appear on hover or tap.
- Metrics only say below each value whether it is measured or derived; the time of the values stands once above them.
- The labels "active", "passive", "disruptive" and "no radio traffic" on buttons and tasks are gone. The energy scan still asks before it starts.
- Buttons below each other have the same width on the device page and on phones.
- Overview, card "Zigbee2MQTT": the line "Pairing" is gone.

### Fixed

- **Network map:** with some filters the map jumped into the corner, and a click on a node reported "Invalid input (x must be a number)".
- "Path to the coordinator": the last section did not show how the device hears the coordinator, although a map scan had told it.

## [1.0.0-beta.10] - 2026-12-25

### Added

- **Hide devices outside Zigbee2MQTT:** a switch under Settings → Instances leaves them out of all lists and counts. Recording goes on, and the device list says how many are hidden.

### Changed

- **Page "Tests":** all three kinds of test use the same device list with search, and "Start test" always stays in the same place. No device is preselected any more; devices without a name come last.
- **"Firmware comparison":** instead of two points in time, "Updated on" is enough. The field is always filled in, and an error only appears after "Compare".
- Help texts are much shorter in 26 places.
- "MQTT connected since" and "offline since" name the time instead of "since 3 hours ago".

### Fixed

- Pages show the current state when opened again, also if something changed while they were closed.
- After confirming a test, AZD reliably changes to the page of that test. Before, the view sometimes jumped straight back.
- **Overview, "Disturbed right now":** the links ("2 devices with warnings") lead to exactly these devices. Before, the list was often empty, because the card counts the running rating over 24 hours while the diagnosis uses the period chosen above.
- The time axis of the response times also names the time for ranges a little over a day, instead of repeating the date.
- "Active routers" are sorted by the number of devices, which the bars show too.

## [1.0.0-beta.9] - 2026-12-25

1.0.0-beta.8 was not published; all its changes are listed here.

### Added

- **Storage profile "Spare the SD card":** under Settings → Storage a "Profile" choice fills retention and write interval at once ("Standard", "Spare the SD card": raw data 24 h and writing every 5 minutes, or "Own values"). On an SD card or uncertain storage the first setup offers it, and the System page points to it. Nothing changes without saving.

### Fixed

- The network map marks a parent as "possibly stale" when a later message came over another router, as the device page already did. Before, the map could still call it measured.
- **"Ask the device" and "Test device" ask at once, battery devices included.** Before, AZD waited up to 10 minutes for a report from them, although many (such as thermostats) answer right away. If the device really is asleep, AZD asks as soon as it reports again; it cannot be woken over the radio.
- **Sensors without a readable value in Zigbee2MQTT:** "Ask the device" reads temperature, humidity, pressure, illuminance, occupancy and battery straight from the device if it allows that. Otherwise the button checks whether the device answers (needs the collector).
- A click on a single device no longer waits for the end of a router test or map scan; it gets its turn between two devices.
- **Network map: routers are grouped by their path.** Each router sits next to the router its messages run over, and each branch stays together; before, all links pulled at once and the map became a tangle. Possible links beside the main paths are fainter. The map arranges itself anew once after the update; devices placed by hand stay where they are.
- "Refresh" on the network map no longer gets stuck on a silent router: it is asked again after the others (with the collector).
- The menu has the same order everywhere: Overview, Devices, Routers, Diagnosis, then the other pages. On phones, "Routers" is now in the bar at the bottom and the network map under "More".
- The card "Stable since" is now called "Stable for" and shows only the duration ("5 hours" instead of "5 hours ago").
- Settings → Storage: input typed while saving is no longer lost.

## [1.0.0-beta.7] - 2026-12-24

### Added

- **Devices outside Zigbee2MQTT:** the device list marks devices that Zigbee2MQTT does not know as "Not in Zigbee2MQTT" instead of showing them as unavailable. It says when the collector last saw a new address of the device and explains above the list what these devices usually are (removed devices that still try to join). A new "origin" filter shows or hides them.

### Fixed

- **Wake-up test of battery sensors without a readable value** (e.g. Aqara door and window contacts): it now asks over the collector's read channel like the device test, instead of refusing with "nothing readable".
- **Phone layout:** the System settings no longer squeeze values into a column one letter wide; labels stand above their values on narrow screens. The collector notice on the overview, the "More checks" on the Tests page, the rating chips beside long names and the device tabs fit the screen too. A browser test now checks every view at 360 px.
- The "Coordinator device" field under Configure → General now says which device fits (a network coordinator with its own integration, e.g. SMLIGHT SLZB) and that it stays empty for a USB stick.

## [1.0.0-beta.6] - 2026-12-24

### Added

- **Update the collector automatically:** a new switch at the top of Settings → Collector. When it is on and Zigbee2MQTT runs another collector version than the one shipped with AZD, AZD installs the matching one by itself after a short wait. It applies to all instances and is off by default. It does nothing if no collector is installed or it was changed by hand.
- The notice on the overview now has an "Update to …" button. A current collector can be installed again from the settings.

### Changed

- The collector counts as not current as soon as its version differs from the one shipped with AZD, even if only the version number changed. Before, the overview hardly ever said that an update was due.
- The coordinator board card explains where to assign the coordinator device and that this is optional.

### Fixed

- The gear ("Configure") of an AZD entry under Devices & services opened the AZD panel instead of the options, so name, coordinator device, entities and notifications could not be changed. It opens the options again. The panel stays in the sidebar; if you hide it there, it is at the address `/azd`.

## [1.0.0-beta.5] - 2026-12-24

### Added

- This changelog, in English and German. Every GitHub release shows the changes of its version.

### Fixed

- After every restart of Home Assistant, and so after every update, AZD offered again to delete the data of an instance removed earlier, even after you had chosen "Keep the data". AZD now remembers that choice. Once you confirm it, the notice stays away.
- An instance added again with the same base topic now carries on with its kept data, as the notice promised. Before, it started with a new ID and the old data stayed unused.

## [1.0.0-beta.4] - 2026-12-24

This release contains every change of 1.0.0-beta.3. That version was tagged but never published as a release, because the automatic checks on GitHub failed.

### Fixed

- The repair notices about leftover data failed Home Assistant's integration check (hassfest). The note "Keeping is the default" now sits in the first step of the dialog.

## [1.0.0-beta.3] - 2026-12-24

Tagged only, not published as a release. All changes are part of 1.0.0-beta.4.

### Added

- **Device history:** A new "History" tab on the device page lists the events of the device in the chosen period: rating changes, route and parent changes, rejoins, finished tests and the last availability message. A status chip in the header jumps to the reason.
- **Firmware comparison:** When the coordinator firmware changes, AZD records one event with the old and the new version and compares equally long periods before and after the update (response time, unanswered requests, retries, rejoins, route changes and more). You find it under "Coordinator to HA", with a marker in the history charts and an optional notification.
- **Removing AZD cleanly:** After you remove the last AZD entry, a repair hint offers to delete the stored data (keep is the default, deletion needs a confirmation). After removing one of several entries, the data of just that installation can be deleted the same way.
- **ZeroStack history:** Telemetry of ZeroStack coordinators (MAC/APS retries, ACK RSSI, missing ACKs, duplicates) is stored for 14 days and shown under Settings → System.
- **Device tests over the collector:** Device and router tests run over a request channel of the collector with a request ID, so that only the real answer of the device counts. Without the collector, or with an older one, AZD uses the previous way and says so.
- **Network map scan per router:** With the collector, the map scan asks each router for its tables and counts "Router x of y". It sends no more radio traffic than the network map of Zigbee2MQTT.
- The "Stable since" card names the open disturbance, for example "2 devices with warning, 1 critical · since 13:52", and links to it.
- Exports of stored data can be replayed with their measurements and statistics.

### Changed

- Clearer wording throughout the panel, the setup dialogs and the notifications. "Full recording" is now called **capture**, "remove protection" is now **release**, "Network stable since" is now **Stable since**. Reasons in the diagnosis carry no numbers any more; the limits are under "Details and limits".
- A restart of only the collector no longer starts a settling period. After a real restart of Zigbee2MQTT or the coordinator, devices without a new reason show their rating from before the restart, marked as such, and send no notifications.
- Reloading an AZD entry keeps routes, network map, firmware history and diagnosis. Only a different base topic discards routes, map and firmware.
- If the ZeroStack topology or duplicate query fails, the collector pauses and retries later instead of switching off until the next restart. The system line shows the reason.
- Without the Home Assistant Supervisor, the energy scan says "not supported" and disk wear "not reported", instead of "not set up" or a missing line.
- The documentation in `docs/` is now available in English and German.
- The README says that `advanced.enable_external_js: true` is needed only for the collector. New installations of Zigbee2MQTT 2.11.0 or later have it off by default.

### Fixed

- Diagnosis states and open infrastructure problems survived no Home Assistant restart. They are kept now, and the downtime of AZD is recorded as a gap.
- The device page showed only the main reason of a rating, for example "Too little data", and hid further hints such as a weak signal. List, side panel and device page now show the same hints.
- Side panels and the "More" sheet now close when you click next to them.
- The export contains the last hop (LQI, RSSI) of route records on every coordinator, not only on EmberZNet.

## [1.0.0-beta.2] - 2026-12-24

### Fixed

- The license file is plain MIT text, so that GitHub and HACS recognise it.

## [1.0.0-beta.1] - 2026-12-24

First public beta.

### Added

- Diagnosis of every Zigbee2MQTT device with a rating (critical, warning, worth a look, fine) and the reason in one sentence, with own profiles for battery devices, sleeping devices and plugs.
- Route of every device to the coordinator with the signal on every hop and the route history.
- Overview, router load and bottlenecks, interactive network map.
- Radio analysis with an energy scan of all 16 Zigbee channels (Home Assistant OS / Supervisor).
- Device, router and wake-up tests at the push of a button.
- Home Assistant entities, actions, events, logbook entries and summarised notifications with quiet times.
- Pseudonymized export and capture for bug reports and replays.
- Optional collector `azd_collector` as an external Zigbee2MQTT extension for coordinator diagnostics (ZeroStack, EmberZNet) and more precise measurements.
- Layout for phones.
