# Exportformat `azd.export` v1

**Was:** Versionierte, pseudonymisierte JSON-Datei (gzip) mit Diagnosedaten einer Zigbee2MQTT-Instanz ([`export/`](../core/src/azd_core/export/), JSON-Schema [`export_v1.json`](../core/src/azd_core/schemas/export_v1.json)). Erzeugt über die Oberfläche (Einstellungen → „Export und Aufzeichnung“, mit Vorschau vor dem Download), die API (`export/create`, `recording/export`, beide mit Schreibrecht, [API.md](API.md#anonymisierter-export-und-vollaufzeichnung)) oder die Kommandozeile (`python -m azd_core.export`).
**Warum:** Diagnosedaten sollen weitergegeben und als Testdatensätze genutzt werden können, ohne Netz oder Bewohner preiszugeben.

> **Hinweis:** Pseudonymisierung garantiert keine vollständige Anonymität. Gerätemodelle, Netzaufbau und zeitliche Muster können Rückschlüsse erlauben. Jede Datei vor der Weitergabe durchsehen. Der Hinweis steht in jeder Datei im Feld `notice`.

## Grundsätze

- **Positivliste:** Jedes Feld wird einzeln aus einer erlaubten Quelle geschrieben; nichts wird als Ganzes kopiert. Das JSON-Schema verbietet unbekannte Felder (`additionalProperties: false`). Was nicht passt oder sich nicht zuordnen lässt, fällt weg und wird unter `omitted` gezählt.
- **Nie enthalten:** Gerätenamen, Gruppen- und Szenennamen, IEEE- und echte Netzwerkadressen, Bereiche (HA-Areas), Hostnamen, Basistopic, `pan_id`, `extended_pan_id`, Netzwerkschlüssel, Zugangsdaten, Tokens, Zigbee2MQTT-Konfiguration, Freitexte (Ereignis-`summary`, Begründungen von Fähigkeiten, Log-Texte), Befehle (`/set`, `/get`, `bridge/request`, `bridge/response`), Sensormesswerte, Batteriestand (nur der Merker `battery_low`, Schwelle 20 %), Spannung, Firmware-Update-Zustände.
- **Erhalten:** Signal (LQI, RSSI), Antwort- und Wartezeiten, Wiederholungen, Ergebnis von Anfragen, Hops, letzter Hop, Routen, Nachrichtenanzahlen, Lücken, Verfügbarkeit, letzte Kommunikation, Bindings, Reportings, Gruppenmitgliedschaft, Gerätetyp, Hersteller, Modell, installierte Firmware-Version (`software_build_id`, `date_code`), Funkkanal.
- **Künstliche IDs je Export:** Geräte `C-001` (Coordinator), `R-001` (Router), `E-001` (Endgerät), `U-001` (Typ unbekannt); Gruppen `G-001`; Ereignisse `EV-001`; Sammler-Läufe `S-001`; Netz `N-001`. Ein Gerät hat in der ganzen Datei dieselbe ID. Die Nummerierung folgt einem Schlüssel-Hash mit zufälligem Schlüssel je Export: Weder Beitrittsreihenfolge noch IEEE-Reihenfolge sind ablesbar, und zwei Exporte desselben Netzes lassen sich über die IDs nicht verknüpfen.
- **Synthetische Adressen** (für Replay): IEEE `0xa2d0` + 12 Hexziffern je Gerät; Netzwerkadressen ab `0x0001` neu nummeriert (`0x0000` Coordinator und Broadcasts ab `0xfff8` bleiben). Dieselbe echte Adresse hat überall dieselbe synthetische, Adresswechsel bleiben Wechsel.
- **Zeit:** UTC-Millisekunden. `time.mode = "relative"` (Standard): alle Zeiten minus Beginn des Zeitraums, Abstände bleiben exakt gleich, ältere Angaben können negativ sein. Statistikintervalle bleiben an UTC-Minuten/-Stunden ausgerichtet; ihr Versatz verrät daher die Minute innerhalb der Stunde, zu der der Zeitraum beginnt. `absolute`: echte Zeiten.
- **Bewegung und Anwesenheit** (Standard: entfernt): Bewegungs-, Präsenz-, Tür-/Fenster- und Vibrationssensoren, Fernbedienungen, Taster und Schlösser verraten über den Zeitpunkt ihrer Nachrichten, dass jemand da war. Erkannt werden sie an der Modellbeschreibung von Zigbee2MQTT (Stichwörter wie „motion“, „presence“, „door“, „contact“, „remote“, „button“, „wireless … switch“, „keypad“, „tilt“, „shake“, „alarm“), an den Eingangsclustern `msOccupancySensing`, `ssIasZone`, `ssIasAce`, `closuresDoorLock` oder bei Endgeräten an den Ausgangsclustern `genOnOff`, `genLevelCtrl`, `genScenes` (Fernbedienungen); Geräte ohne Inventardaten gelten ebenfalls als betroffen. Ihr Inventar, ihre Bindings und Adressen bleiben; Beobachtungen, Statistik, Zustand, Gerätenachrichten und Ereignisse, die nur sie betreffen, entfallen (`time_series: "removed"`); ein Sammler-Batch, dessen Ereignisse alle wegfallen, entfällt ganz (`omitted["messages.collector_batch_hidden"]`), weil schon sein Zeitpunkt Aktivität zeigt. Verfügbarkeit bleibt. Mit `include_presence` bleibt alles erhalten.
- **Schaltzeitpunkte** (Standard: nur Zusammenfassung): Lampen, Steckdosen, netzbetriebene Schalter und Rollläden melden jedes Schalten, und auch AZDs eigene Messung (Frames, Anfragen, Verarbeitungszeit) folgt dem Schalten. Der Zeitpunkt verrät, wann jemand da war. Erkannt werden sie als netzbetriebenes Gerät (Router oder Stromquelle nicht Batterie) mit einem der Eingangscluster `genOnOff`, `genLevelCtrl`, `lightingColorCtrl`, `closuresWindowCovering`; was schon als bewegungs-/anwesenheitsrelevant gilt, bleibt dort. Abgrenzung je Abschnitt (`switching: true`, `time_series: "summary_only"`):

  | Abschnitt | bei Schaltgeräten |
  |---|---|
  | `devices`, `groups`, Bindings, Adressen, Ereignisse | bleiben (Adresswechsel und Datenlücken hängen nicht am Schalten) |
  | `statistics` | nur `summary` über den ganzen Zeitraum (Signal, Antwortzeiten, Anzahlen, Ergebnisse, Wiederholungen, Sendestatus); `buckets` leer, weil schon die Anzahl je 5 Minuten oder Stunde das Schalten zeigt (`omitted["statistics.buckets_summarized"]`) |
  | `observations` | entfallen (jeder Rohwert trägt einen Zeitpunkt) |
  | `state` | nur `linkquality` und `battery_low`; `at` und `last_seen` sind `null`, denn die letzte Nachricht ist meist das letzte Schalten |
  | `availability` | Zustand bleibt, `at` ist `null` (eine Lampe, die an der Wand ausgeschaltet wird, geht offline) |
  | `messages` | Gerätezustand `<ID>` entfällt; `<ID>/availability` nur einmal mit dem ersten Zustand zum Beginn des Zeitraums (`omitted["messages.availability_switching"]`); im Sammler-Batch entfallen `frame_rx`, `request_done`, `route_record`, `state_published` dieser Geräte, Adressen bleiben als `address_seen` bei einem Wechsel |

  Mit `include_switching` (Kommandozeile `--include-switching`) bleibt alles erhalten. Grenze: Frames anderer Geräte, die über eine Lampe als Router laufen (`last_hop`, Routen), bleiben; sie zeigen kein Schalten.

## Aufbau

| Feld | Inhalt |
|---|---|
| `format`, `format_version` | `"azd.export"`, `1`; inkompatible Änderungen erhöhen die Version |
| `model_schema_version` | Version des internen Datenmodells (`SCHEMA_VERSION`) |
| `generator` | `{name: "AZD", version}` |
| `notice` | Hinweis zur Anonymität (Englisch und Deutsch) |
| `time` | `{mode, unit: "ms", start, end}`; relativ: `start` = 0 |
| `selection` | `origin` (`live`, `recording`, `database`), `data` (gewählte Abschnitte), `devices` (`all`/`selected`), `presence_sensitive` (`removed`/`included`), `switching` (`summary_only`/`included`), `statistics_resolution` |
| `network` | `id`, `zigbee2mqtt_version`, `coordinator {device, type, revision}`, `channel`, `log_level`, `permit_join`, `permit_join_end`, `restart_required`, `availability_enabled`, `last_seen_enabled`, `state`, `state_at`, `counts {devices, routers, end_devices, offline, groups}` |
| `devices[]` | `id`, `ieee` (synthetisch), `in_inventory`, `presence_sensitive`, `switching`, `time_series` (`included`, `summary_only`, `removed`), `nwk`, `addresses[] {nwk, from, to}`, `type`, `power_source`, `battery_powered`, `manufacturer`, `model_id`, `model`, `vendor`, `description`, `supported`, `disabled`, `interview_state`, `software_build_id`, `date_code`, `endpoints[] {endpoint, input, output, bindings[] {cluster, target {type: "device", device, endpoint} \| {type: "group", group}}, reportings[], scenes[] {id}}` |
| `groups[]` | `id` (`G-…`), `number`, `members[] {device, endpoint}`, `scenes[] {id}` |
| `availability[]` | `{device, state, at}` (`at` `null` bei Schaltgeräten) |
| `state[]` | `{device, at, linkquality, last_seen, battery_low}` (`at`, `last_seen` `null` bei Schaltgeräten) |
| `observations[]` | je Gerät und Art: `{device, kind, unit, points[] {at, value, quality, unavailable_reason}}`; Arten wie `stats/query`, einschließlich der optionalen Sammler-Felder (`send_status`, `confirm_time`, `no_route_confirm_time`, `join_parent`, `report_sequence`, `reports_missed`, `z2m_processing_time`). Text-Werte nur aus Positivlisten: `last_hop`/`route_record`/`join_parent` als Geräte-IDs oder `nwk:0x…` (synthetisch), `self`, `direct`, `coordinator` (derselbe Parent hat dieselbe ID wie überall); `request_outcome` als Ergebnis einschließlich `coordinator_timeout`; `send_status` als `<bereich>:0x..` (z. B. `zstack:0xcd`); `report_sequence` als `ok`, `repeat`, `gap`, `other`. `unavailable_reason` nur `request ended with <ergebnis>`, `no AF_DATA_CONFIRM (<grund>)` oder `other` |
| `statistics` | `{resolution, bucket_ms, start, end, series[] {device, kind, unit, summary, buckets[] {start, …}}, gaps[] {reason, from, to, event}, complete}`; Aggregat wie bei `stats/query` |
| `events[]` | `{id, type, at, certainty, summary, devices, details, correlation_id}`; `summary` neu aus Typ und Details geschrieben; `details` je Typ: `data_gap` (`missing_batches`, `after_seq`, `dropped_observations`, `dropped_events`, `not_storable`, `from`, `to`, `source`), `collector_restarted` (`previous`, `current` als `S-…`), `address_changed` (`from_nwk`, `to_nwk` synthetisch), `capability_changed` (`capability` nur aus der Namensliste des Sammlervertrags, sonst `null`; `state`), `recording_stopped` (`reason`), `coordinator_reset` (`reason` Grund-Byte, `reason_name` `power_up`/`external`/`watchdog`/`unknown`, `expected`, `transport_rev`, `product_id`, `major_rel`, `minor_rel`, `hw_rev` als Zahlen `0..255` oder `null`; `summary` „The coordinator restarted (reason: …).“); außerdem: `transport_failure` (`source` `ash`/`ezsp`, `status`), `stack_status` (`status`, `status_name`), `rating_changed` (`from_level`, `to_level`, `category`, `flags`/`facts`/`suspicions` als kommagetrennte Codes, `period_start`, `period_end`, `hysteresis_evaluations`), `pairing_failed` (`joined_at`, `left_after_s`, `pairing_leave_min_s`, `pairing_leave_max_s`), `planned_interruption` (`operation`, `from`, `to`, `duration_ms`, `restored`, `recovered`; ohne `task_id`), `recovery_action` (`action`, `operation`, `trigger`, `from`, `to`, `restored`), die Infrastrukturtypen `infrastructure_problem`, `mass_outage`, `capture_disturbed`, `communication_interrupted` (`kind`, `phase`, `cause`, Zeiten `from`/`to`/`last_batch_at`/`first_offline`, Zählwerte, Prozentwerte auf eine Stelle, Signale als Wahrheitswerte), `z2m_restarted` (`cause`), `stabilized` (`disturbed_from`, `last_disturbance_at`, `stabilization_min`), `test_failed` (`test`, `reason` als kurzer Code); `data_gap` mit allen Quellen und `dropped_messages`. Werte außerhalb der Listen werden `null` oder entfallen, Freitext nie. Ein künftig neuer Typ fällt weg (`omitted["events.type_not_exported"]`), bis Details und Schema für ihn festgelegt sind |
| `messages` | `{base_topic: "zigbee2mqtt", items[] {at, topic, retained, payload}}`, siehe unten |
| `dataset` | nur in Testdatensätzen: `testdata_version`, `id`, `title`, `description`, `cases`, `generator {script, seed}`, siehe [TESTDATENFORMAT.md](TESTDATENFORMAT.md) |
| `omitted` | Zähler weggelassener Daten nach Grund (z. B. `messages.other_topic`, `events.detail_fields_dropped`, `devices.time_series_removed`) |
| `truncated` | Abschnitte, deren Daten durch Grenzen gekürzt sind |

Abschnitte, die nicht gewählt wurden, fehlen.

## Abschnitt `messages` (Replay)

Pseudonymisierte Zigbee2MQTT- und Sammler-Nachrichten im Originalformat, damit ein Replay die ganze Oberfläche ohne Broker speisen kann (festgelegt beim Entwurf der Oberfläche). Topics: `zigbee2mqtt/bridge/info`, `…/bridge/state`, `…/bridge/devices`, `…/bridge/groups`, `…/<ID>/availability`, `…/<ID>` (Gerätezustand), `…/bridge/azd/events` (Sammler-Batch, Vertrag v1). `friendly_name` ist die künstliche ID, `ieee_address` und `network_address` sind synthetisch. Inhalte je Topic:

| Topic | Payload (Positivliste) |
|---|---|
| `bridge/info` | `version`, `coordinator {type, ieee_address, meta.revision}`, `network {channel}`, `log_level`, `permit_join`, `permit_join_end`, `restart_required`, `config {availability.enabled, advanced.last_seen}` |
| `bridge/state` | `{state}` |
| `bridge/devices` | Inventarfelder wie im Bridge-Spiegel, Endpunkte mit Clustern, Bindings, `configured_reportings`, Szenen (`name` = `Scene <id>`) |
| `bridge/groups` | `id` (neu nummeriert), `friendly_name` (`G-…`), `members`, Szenen |
| `<ID>/availability` | `{state}` |
| `<ID>` | nur `linkquality`, `last_seen`, `battery_low`; entfällt bei Schaltgeräten |
| `bridge/azd/events` | Batch mit `collector.id` = `S-…` und `collector.version` (nur in der Form `1.2.3` bzw. `1.2.3-rc.1`, sonst `unknown`); Ereignisse `frame_rx` (mit `src_ep`, `zcl_tsn`), `request_done` (mit `confirms[] {ms, status}` bzw. `{ms, failure, srsp_status}`), `route_record`, `address_seen`, `device_join` (`parent` synthetisch), `state_published` (`proc_ms`), `coordinator_reset` (Grund und Versionsbytes), `transport_errors` (`fcs`, `length`), `capabilities` (nur Namen des Sammlervertrags, ohne `reasons`); bei verborgenen Geräten wird `device_join` zu `address_seen`, wenn sich die Adresse ändert; unbekannte Typen fallen weg; Batches, deren Ereignisse alle wegfallen, entfallen (Herzschlag-Batches ohne Ereignisse bleiben). Damit die entfallenen Batches weder als Datenlücke (`data_gap`) erscheinen noch über die Lücke in `seq` Aktivität verraten, werden die `seq` der folgenden Batches desselben Sammler-Laufs um die Zahl der davor entfallenen Batches verringert; echte Lücken der Aufzeichnung bleiben Lücken. Vom Sammler verworfene Ereignisse (`dropped`) eines entfallenen Batches werden dem nächsten exportierten Batch desselben Laufs zugeschlagen, ohne einen solchen unter `omitted["messages.collector_dropped_unplaced"]` gezählt |

Quelle: Im Live-Export (API) ist `messages` eine **Momentaufnahme** des Bridge-Spiegels (je Nachricht der letzte Stand mit seiner Empfangszeit, `retained: true`); Sammler-Batches gibt es dort nicht, weil der Core sie nicht roh aufbewahrt. Aus einer Aufzeichnung (Kommandozeile `--recording`) ist `messages` der **Verlauf** aller erlaubten Nachrichten im Zeitraum, einschließlich der Sammler-Batches. Ein Replay (`python -m azd_core --replay`) addiert bei relativen Zeiten einen festen Basiswert (Standard 2026-01-01 00:00 UTC, wählbar mit `--start`), damit alle Zeiten positiv und Ergebnisse überall gleich sind; die Verschiebung gilt auch für Zeiten in den Payloads (`sent_at` und `t` der Sammler-Batches, `permit_join_end`, `last_seen`). Testdatensätze dürfen in `messages` zusätzlich Payloads der Form `{"base64": …}` (exakte Bytes, unverändert) und `{"json": …}` (beliebiges JSON außerhalb der Positivliste, Zeiten verschoben) enthalten, um fehlerhafte Telemetrie abzubilden; der Export selbst schreibt sie nie. Format, Datensätze und Replay: [TESTDATENFORMAT.md](TESTDATENFORMAT.md).

## Grenzen

Zeitraum höchstens 35 Tage, höchstens 500.000 Rohbeobachtungen, 500.000 Nachrichten, 100.000 Ereignisse und 128 MiB unkomprimiert; darüber lehnt der Export mit `invalid_request` ab („Auswahl verkleinern“). Eine große Vollaufzeichnung wird deshalb in Teilen exportiert (`recording/export` mit `from`/`to` oder `devices`). Rohbeobachtungen gibt es nur, soweit sie noch gespeichert sind (Aufbewahrung `raw_retention_hours`, außer während einer Vollaufzeichnung, [API.md](API.md#vollaufzeichnung)). Rohwerte tragen keine `provenance`/`method` (die Leseschnittstelle `stats/query` liefert sie nicht). Die Datei ist gzip ohne Dateinamen, Kommentar und Zeitstempel im Kopf; vorgeschlagener Name `azd-export.json.gz`.

## Kommandozeile

```bash
# aus einer Aufzeichnung (JSON Lines wie beim Aufzeichnen oder Replay-Format), Ausgabe gzip
bash scripts/im-tmp.sh venv/bin/python -m azd_core.export \
    --recording ../aufzeichnung.jsonl --output export.json.gz
# aus der Datenbank (wird schreibgeschützt in einen Arbeitsordner neben der Zieldatei kopiert,
# der danach entfernt wird; die Kopie enthält echte Adressen)
bash scripts/im-tmp.sh venv/bin/python -m azd_core.export --db /data/azd.db --from 2026-12-22T00:00:00Z --to 2026-12-23T00:00:00Z \
    --output export.json.gz --format json
```

Optionen: `--devices IEEE,…`, `--data network,devices,…`, `--include-presence`, `--include-switching`, `--time absolute`, `--statistics-resolution 5m|1h`, `--instance` (nur `--db`), `--base-topic`. Die Zieldatei wird nie überschrieben. Exitcodes: 0 geschrieben, 2 ungültige Argumente oder Auswahl, 3 Eingabe nicht lesbar. Mit `--db` fehlen Inventar, Gruppen und Zustand, weil der Bridge-Spiegel nur im Arbeitsspeicher liegt; alle Geräte gelten dann als „ohne Inventar“ und damit standardmäßig als anwesenheitsrelevant (`--include-presence` nimmt ihre Reihen auf).
