# API-Modell v1

[English](API.md) | **Deutsch**

Laufzeitunabhängiges Befehlsmodell des Cores ([`api.py`](../core/src/azd_core/api.py), Befehle in [`runtime.py`](../core/src/azd_core/runtime.py)). `API_VERSION = 1`.

Transport ist hier nicht enthalten: Die Home-Assistant-Integration übersetzt die WebSocket-Aufrufe `azd/command` und `azd/subscribe_events` in `ApiRequest` und zurück.

## Nachrichten

### `ApiRequest`

| Feld | Typ | Standard | Bedeutung |
|---|---|---|---|
| `id` | str | – | vom Aufrufer gewählt, in der Antwort zurückgegeben |
| `command` | str | – | Befehlsname, z. B. `device/list` |
| `params` | Objekt | `{}` | Parameter des Befehls |
| `api_version` | int | `1` | muss `1` sein |

`ApiRequest` hat im Core kein `to_dict`/`from_dict`; die JSON-Form legt der Transport fest. Entsprechend den Feldnamen:

```json
{"api_version": 1, "id": "1", "command": "event/recent", "params": {"limit": 10}}
```

### `ApiResponse` (`to_dict`)

Erfolg:

```json
{"api_version": 1, "id": "1", "ok": true, "result": {"id": "…"}}
```

Fehler (`ApiError` mit `code`, `message`):

```json
{"api_version": 1, "id": "1", "ok": false, "error": {"code": "forbidden", "message": "write permission required"}}
```

`result` fehlt bei Fehlern, `error` fehlt bei Erfolg.

### `ApiEvent` (`to_dict`)

Für Abonnenten (Statusänderungen, Diagnoseereignisse) vorgesehen:

```json
{"api_version": 1, "type": "<typ>", "data": {}}
```

Festgelegte Typen: `diagnostic_event` mit `data` = `DiagnosticEvent.to_dict()` (für jedes Diagnoseereignis vom Port `EventBus`) sowie `bridge_changed` und `device_changed` aus dem Bridge-Spiegel ([unten](#push-ereignisse)). HA (`azd/subscribe_events`) sendet alle drei, dazu `device_read_changed` aus „Vom Gerät abrufen“ ([unten](#vom-gerät-abrufen-deviceread)).

## Ablauf von `Api.handle`

`handle` wirft nie; Prüfreihenfolge:

| Schritt | Fehlercode bei Verstoß | Meldung |
|---|---|---|
| 1. `api_version == 1` | `unsupported_version` | `API version 1 only` |
| 2. Befehl registriert | `unknown_command` | `unknown command '<name>'` |
| 3. `params` ist ein Objekt (Mapping) | `invalid_request` | `params must be an object` |
| 4. Berechtigung (serverseitig, jeder Aufruf) | `forbidden` | `<read\|write> permission required` |
| 5. Handler ausführen | siehe unten | |

Wirft der Authorizer selbst (Schritt 4), gilt dasselbe wie für eine Ausnahme im Handler: `internal`.

| Ausnahme im Handler | Fehlercode | Meldung |
|---|---|---|
| `ApiInputError` | `invalid_request` | Text der Ausnahme |
| `ApiNotFoundError` | `not_found` | Text der Ausnahme |
| `ApiUnavailableError` | `unavailable` | Text der Ausnahme |
| `TimeoutError` | `timeout` | `the operation timed out` |
| jede andere `Exception` | `internal` | `internal error; see the log` (Details nur im Log) |

## `ErrorCode`

Code ist stabil, `message` ist für Menschen und kann sich ändern.

| Code | Bedeutung |
|---|---|
| `invalid_request` | ungültige Parameter |
| `unsupported_version` | andere `api_version` als `1` |
| `unknown_command` | Befehl nicht registriert |
| `forbidden` | Berechtigung fehlt |
| `not_found` | referenziertes Objekt existiert nicht |
| `unavailable` | die Laufzeit kann den Befehl nicht ausführen, z. B. Speicher noch nicht bereit oder im Replay gesperrt |
| `timeout` | Zeitüberschreitung im Handler |
| `internal` | unerwarteter Fehler |

## Befehlsarten, Wirkung, Berechtigungen

| `CommandKind` | Bedeutung |
|---|---|
| `query` | liest |
| `action` | ändert Zustand |

| `Impact` | Bedeutung (Wirkung auf das Zigbee-Netz; die Oberfläche zeigt sie nicht als Kennzeichen) |
|---|---|
| `none` | keine |
| `passive` | passiv |
| `active` | aktiv |
| `disruptive` | störend |

| `Permission` | Bedeutung |
|---|---|
| `read` | Diagnosen lesen |
| `write` | etwas ändern |

- `Principal(id, name, permissions)` ist der authentifizierte Aufrufer (Nutzer, API-Schlüssel, Automation).
- `PermissionAuthorizer` ([`local.py`](../core/src/azd_core/adapters/local.py)): `write` schließt `read` ein; `write` wird nur mit `write` gewährt.
- `Api.register` lehnt eine `action` ohne `write` mit `ValueError` ab, ebenso doppelte Namen.
- `CommandSpec.describe()` liefert `name`, `kind`, `permission`, `impact`, `description`.
- Befehlstabellen: Jedes Modul beschreibt seine Befehle als Tabelle aus `command(name, access, description, handler, impact)` und meldet sie mit `Api.register_all(...)` an. `access` ist `read` (`query`/`read`), `write` (`action`/`write`) oder `protected` (`query`, die Schreibrecht braucht, weil sie Nutzdaten zeigt: `log/list`, `bridge/health`, `export/create`); `impact` ist ohne Angabe `none`. `tests/core/test_api_doc.py` prüft, dass jeder registrierte Befehl in dieser Datei mit Art und Berechtigung steht.
- Parameter prüft der Befehl an der Grenze nach außen mit den gemeinsamen Helfern in [`params.py`](../core/src/azd_core/params.py) (Text, IEEE, Zahlen, Instanz, Zeitraum `period` oder `from`/`to`); dahinterliegende Schichten prüfen dieselben Werte nicht erneut. Ein leeres `instance_id` ist `invalid_request` (nicht `not_found`).

## Registrierte Befehle

Die Befehle dieser Tabelle haben `impact = none`. Die Einstufung der Aktionen an Zigbee2MQTT steht [unten](#aktionen-an-zigbee2mqtt); `system/info` liefert sie für jeden Befehl.

| Name | Art | Berechtigung | Parameter | Ergebnis | Fehler |
|---|---|---|---|---|---|
| `system/info` | `query` | `read` | – | `{version, api_version, schema_version, commands}`; `commands` = `describe()` aller Befehle, nach Name sortiert | – |
| `system/status` | `query` | `read` | – | Selbstdiagnose, siehe unten; ohne Geheimnisse | – |
| `instance/list` | `query` | `read` | – | Liste der Instanzen aus `CoreConfig.to_dict()` (`id`, `name`, `base_topic`) | – |
| `device/list` | `query` | `read` | `instance_id` (str, Pflicht) | Geräte aus Z2M-Inventar und Sammler, Felder [unten](#eintrag-von-devicelist); `address_changes` = Zuordnungen − 1 | `invalid_request`, wenn `instance_id` fehlt oder kein Text ist; `not_found`, wenn unbekannt |
| `event/recent` | `query` | `read` | `limit` (int `1..1000`, Standard `50`), `instance_id` (str, optional) | Liste `DiagnosticEvent.to_dict()`, neueste zuerst | `invalid_request` bei ungültigem `limit` oder `instance_id`; `not_found` bei unbekannter `instance_id` |
| `event/list` | `query` | `read` | alle optional: `instance_id`, `ieee`, `type` (Text oder Liste aus `EventType`, höchstens so viele Einträge wie es Typen gibt; doppelte werden zusammengefasst), `from`, `to` (UTC-ms, `from` inklusive, `to` exklusiv), `limit` (`1..1000`, Standard `100`), `cursor` | `{events, next_cursor}`; `events` = `DiagnosticEvent.to_dict()`, neueste zuerst (`at`, dann `id` absteigend); `next_cursor` für die nächste Seite oder `null` | `invalid_request` bei ungültigem Wert, Typ, Cursor oder Zeitraum; `not_found` bei unbekannter `instance_id`; `unavailable`, wenn der Speicher nicht geöffnet ist (auch solange er beim Start noch geöffnet wird: „storage is not ready yet“) |
| `stats/query` | `query` | `read` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`; Standard `24h`, endet jetzt) **oder** `from` und `to` (UTC-ms); optional `ieee`, `kind` (`ObservationKind`), `resolution` (`auto` Standard, `raw`, `5m`, `1h`), `cursor` (`next_cursor` der vorigen Seite; Zeitraum und Auflösung kommen dann aus dem Cursor) | siehe [unten](#ergebnis-statsquery) | `invalid_request` bei unbekannter Periode/Art/Auflösung, `period` zusammen mit `from`/`to`, zu langem Zeitraum (`raw` 2, `5m` 35, `1h` 400 Tage), `raw` ohne `ieee`, ungültigem `cursor` oder einem `cursor`, der nicht zu `instance_id`, `ieee`, `kind` oder einer ausdrücklich angegebenen `resolution` passt; `not_found`; `unavailable` |
| `stats/summary` | `query` | `read` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`; Standard `24h`, endet jetzt) **oder** `from` und `to` (UTC-ms, höchstens 35 Tage); optional `ieee`, `include_devices` (Standard `true`; `false` = kompakte Form ohne `devices`, für Ansichten mit Instanzwerten) | Kennzahlen je Gerät und Instanz, siehe [unten](#ergebnis-statssummary) | `invalid_request` bei unbekannter Periode, `period` zusammen mit `from`/`to`, ungültigem oder zu langem Zeitraum, ungültiger `ieee`, `include_devices` kein Wahrheitswert; `not_found` bei unbekannter Instanz oder einem Gerät, das weder Sammler noch Z2M-Inventar kennen und das im Zeitraum keine Daten hat; `unavailable`, solange der Speicher nicht bereit ist |
| `stats/series` | `query` | `read` | `instance_id` (Pflicht); `period` **oder** `from`/`to` wie `stats/summary`; optional `ieee`, `max_points` (1–500, Standard 150) | Median und p95 der Antwortzeit je Zeitabschnitt für Diagramme, siehe [unten](#ergebnis-statsseries) | wie `stats/summary`, dazu `invalid_request` bei ungültigem `max_points` |
| `storage/settings` | `query` | `read` | – | `{settings, limits, effective_retention, profiles, profile}`; `profiles` = benannte Wertesätze (`standard`: 48 h Rohdaten, Schreiben alle 120 s; `sd_card`: 24 h Rohdaten, Schreiben alle 300 s), `profile` = der Satz, dem die Einstellungen entsprechen, sonst `custom`; `settings` = alle Felder von `StorageSettings` ([DATENMODELL.md](DATENMODELL.de.md#storagesettings)), `limits` = je Feld `{min, max}`, `effective_retention` = tatsächlich erreichte Aufbewahrung, wo die Obergrenze unter die Einstellung gekürzt hat (`raw_hours`, `rollup_5m_days`, `rollup_1h_days`, `event_days`, sonst `null`; [DATENMODELL.md](DATENMODELL.de.md#aufbewahrung-und-größenobergrenze)) | – |
| `storage/settings/update` | `action` | `write` | mindestens eines der Felder von `StorageSettings` (ganze Zahlen); nicht genannte bleiben | wie `storage/settings` | `invalid_request` bei unbekanntem Feld, leerem Aufruf oder Wert außerhalb der Grenzen; `unavailable`, wenn die Laufzeit die Einstellung nicht speichern kann. Wird gespeichert (HA: `.storage/azd.settings`) und wirkt ohne Neustart; eine kürzere Aufbewahrung löscht ältere Daten beim nächsten Aufräumen |

Instanzen gehören zu den Konfigurationseinträgen von Home Assistant (eine Instanz je Eintrag, über die Integrationsseite); die Laufzeit fügt sie mit `Core.add_instance` hinzu und entfernt sie mit `Core.remove_instance`. Die API hat dafür keinen Befehl; eigene Broker gibt es nicht. Den Broker bringt die HA-MQTT-Integration mit; Zigbee2MQTT-Instanzen findet der Einrichtungsdialog selbst über `<base>/bridge/info`.

### Ergebnis `system/status`

| Feld | Inhalt |
|---|---|
| `version` | Paketversion (aus `VERSION`) |
| `api_version` | `1` |
| `schema_version` | Datenmodell, `1` |
| `config_schema_version` | Konfiguration, `1` |
| `collector_contract_version` | Sammler-Vertrag, `1` |
| `platform` | `{python, sqlite}`: Versionen unter dem Core (Einstellungen → Info) |
| `mode` | `production`, `replay` oder `test` |
| `started` | ob `start()` gelaufen ist |
| `generated_at` | Zeitpunkt dieser Momentaufnahme (UTC-ms, Uhr des Cores); die Oberfläche zeigt ihn als „Stand“ |
| `tasks` | Namen laufender Hintergrundaufgaben |
| `storage` | Zustand des Speichers (`Storage.stats()`), siehe unten, ergänzt um `ready` (gespeicherte Geräte geladen, Abfragen möglich) und `failure` (Grund, warum die Datenbank nicht geöffnet werden konnte, sonst `null`; dann läuft der Core mit `backend: "memory"`) |
| `instances[]` | je Instanz: `id`, `name`, `base_topic`, `backend` (Quelle der Daten, `zigbee2mqtt` oder `zha`), `features` (sortierte Liste der Teile von AZD, die dieses Backend unterstützt: `active_tests`, `backend_log`, `backend_management`, `collector`, `device_read`, `energy_scan`, `export`, `map_scan`, `response_times`, `zerostack`; was der Coordinator-Adapter liefert, steht in `capabilities`), `transport` (Art oder `null`), `connection` (`TransportState.to_dict()` oder `null`), `devices` (Anzahl ohne ausgeblendete), `hidden_devices` (mit `outside_devices: hide` weggelassene Geräte), `ingest` (alle `IngestStats`, siehe [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.de.md#zähler-ingeststats)), `capabilities` (`Capability.to_dict()`-Liste), `collector` (`{state, active_window_s}`: `active`, solange das letzte angenommene Sammler-Paket höchstens `active_window_s` (300 s) alt ist, sonst `quiet`, ohne Paket `none`; Bewertung im Core, nicht in der Oberfläche), `bridge` (Zusammenfassung des Bridge-Spiegels wie [`bridge/summary`](#ergebnis-bridgesummary-auch-systemstatus-instancesbridge)), `requests` (Zähler der Anfrageschicht, [Aktionen an Zigbee2MQTT](#aktionen-an-zigbee2mqtt)), `collector_install` ([Sammler-Installation](#sammler-installation-aus-der-oberfläche)) |
| `instances[].zha` | nur bei einer ZHA-Instanz, sonst `null`: `online` (`null`, solange ZHA startet), `extended`, `version` (Python-Paket `zha`), `version_tested` (`null` = Version unbekannt), `radio`, `missing[]` (nicht lesbare Teile: `gateway`, `devices`, `last_seen`, `neighbors`, `routes`, `network`, `route_records`, `joins`, `last_hop`), `snapshot_at` |
| `instances[].self_diagnosis` | Eigendiagnose der Instanz: `broker {connected, since, problem, dropped, queued, queue_limit}` (`queued`/`queue_limit`: jetzt wartende Nachrichten und Grenze der Transport-Warteschlange, `null` ohne eigene Warteschlange oder ohne Verbindung), `z2m {state, since, health_check}`, `coordinator {state, reason, type, firmware_revision}`, `interfaces {diagnostics, management}` (`diagnostics.state`: `receiving`, `quiet`, `unknown`, `setting_up` in den ersten `collector_setup_s` nach erkannter Installation, `installed_no_data` danach, jeweils mit `cause`; `management` = Verfügbarkeit des Energy Scans), `messages_per_min {mqtt, collector_observations, window_min, covered_min, state}` (bis 5 volle Minuten gezählt sind, `state: "too_little_data"` und die Raten `null`), Kennzahlen siehe [DATENMODELL.md](DATENMODELL.de.md#infrastruktur-kennzahlen), `last_telemetry_at`, `processing_ms {n, p50, p95, window_min}`, `gaps {batches_lost, collector_dropped_events, transport_dropped, last_gap_at}`, `incidents`, `flags`, `errors {ingest_internal, infrastructure_failures, diagnosis_failures}`, `warnings` (offene Probleme nach `kind`, Netzmerker aus `flags`, dazu `collector_copy`, solange `collector_install.other_copies` nicht leer ist), `versions {collector, z2m, herdsman, coordinator_firmware, coordinator {type, ieee, firmware_revision, firmware_release, product, transport_rev, ezsp_version, adapter, connection, zerostack}}` (Einstellungen → Info; End- und Routergeräte sind nicht enthalten) |
| `self_diagnosis` | Eigendiagnose des Cores: `medium {medium, certain, disk, reason}` (`sd_card`, `emmc`, `nvme`, `ssd`, `hdd`, `usb` unsicher, `virtual`, `unknown`), `writes {bytes_per_day, reason, scope: "device"}` (Schreibmenge des ganzen Laufwerks), `hint` (`{code: "sd_card_profile", medium, raw_retention_hours, profile, suggested}` bei SD-Karte oder unsicherer Erkennung, sonst `null`: `profile` ist das verwendete Speicherprofil, `suggested` die Werte von `sd_card`; geändert wird nichts), `disk_life` (HA OS: `{disk_life_time, source: "supervisor"}` mit dem Verschleiß in Prozent aus `host/info` des Supervisors, sonst `null`), `evaluations`, `failures`, `active_tasks` |

`storage` mit SQLite (`backend: "sqlite"`): `path` (nur Dateiname; Ordner werden auch aus `last_error`, `set_aside`, `set_aside_reason` und `failure` entfernt, weil jedes Konto `system/status` lesen darf), `state` (`new`, `open`, `failed`, `closed`), `paused`, `schema_version`, `migrated_to` (beim Öffnen angewandte Migrationen), `size_bytes` (Datei + WAL), `used_bytes`, `max_size_bytes`, `rows` (`observations`, `rollups_5m`, `rollups_1h`, `events`, `devices`), `oldest` (`raw`, `events`: Zeitpunkt der ältesten gespeicherten Rohmessung bzw. des ältesten Ereignisses oder `null`), `purged_before` (`raw`, `5m`, `1h`, `events`), `effective_retention` (wie bei `storage/settings`), `buffered_observations`, `buffered_events`, `buffered_devices`, `buffer_limit`, `dropped_observations`, `dropped_events`, `not_storable` (wegen ungültiger Werte verworfen), `write_errors`, `maintenance_errors`, `last_error` (Art und Text des letzten Fehlers), `write_backoff_s` (aktuelle Wartezeit nach Schreibfehlern oder `null`), `last_flush_at`, `last_rollup_at` (letzte Verdichtung), `open_rollups` (laufende 5-Minuten- und Stundenintervalle im Arbeitsspeicher: `entries`, `limit`, `next_close_at` = frühester Zeitpunkt, zu dem ein offenes Intervall geschrieben wird, `spills` = wie oft die Grenze alle offenen Einträge vorzeitig schreiben ließ, `recovered` = beim letzten Start aus Rohdaten neu berechnete Verdichtungszeilen nach einem nicht geordneten Ende; `null`, solange die Datei nicht geöffnet ist; [DATENMODELL.md](DATENMODELL.de.md#verdichtung)), `last_maintenance_at` (letztes Aufräumen), `set_aside` und `set_aside_reason` (beiseitegelegte beschädigte Datei), `settings` (Aufbewahrung, Schreibintervall). Die Werte stammen aus dem letzten Schreib- bzw. Aufräumschritt; `system/status` greift nie selbst auf die Datenbank zu. Im Arbeitsspeicher (`backend: "memory"`): `observations`, `events`, `devices`, `dropped_observations`, `dropped_events`.

### Ergebnis `stats/query`

Regeln für Auflösung, Intervallgrenzen, Aggregate und Lücken: [DATENMODELL.md](DATENMODELL.de.md#statistik-abfragen).

| Feld | Inhalt |
|---|---|
| `instance_id`, `ieee`, `kind` | Filter wie angefragt (`null` = alle) |
| `requested_start`, `requested_end` | angefragter Zeitraum |
| `start`, `end` | tatsächlich ausgewerteter Zeitraum (bei `5m`/`1h` auf ganze Intervalle erweitert) |
| `resolution`, `bucket_ms` | verwendete Auflösung; `bucket_ms` `null` bei `raw` |
| `series[]` | je Gerät und Art: `ieee`, `kind`, `unit`, `summary` (Aggregat über den ganzen Zeitraum), bei `raw` `points[]` (`at`, `value`, `quality`, `unavailable_reason`), sonst `buckets[]` (`start` + Aggregat) |
| Aggregat | `count`, `missing`, `degraded`, `numeric_count`, `sum`, `min`, `max`, `mean`, `values` (Textwert → Anzahl); bei Dauern (Einheit `ms`) zusätzlich `histogram` (Dauerklasse als Text → Anzahl, [DATENMODELL.md](DATENMODELL.de.md#antwortzeit-histogramme-und-genauigkeit)). Perzentile mit Mindestmenge liefert `stats/summary` |
| Laufendes Intervall | bei `5m`/`1h` enthalten: offene Intervalle liegen im Arbeitsspeicher und werden zu den geschriebenen Werten addiert, Stand des letzten Schreibvorgangs (höchstens `flush_interval_s` alt; [DATENMODELL.md](DATENMODELL.de.md#verdichtung)) |
| `truncated` | `true`, wenn Rohpunkte auf 10 000 gekürzt wurden oder weitere Seiten folgen |
| `next_cursor` | Cursor der nächsten Seite oder `null`; eine Seite enthält ganze Reihen, sortiert nach `(ieee, kind)`, mit höchstens 20 000 Intervallwerten. Der Cursor ist ein undurchsichtiger Text; er enthält den aufgelösten Zeitraum (`requested_start`/`requested_end`) und die gewählte Auflösung der ersten Seite. Folgeseiten verwenden diese Werte, auch wenn `period` (oder `from`/`to`) erneut mitgeschickt wird; das Zeitfenster wandert also nicht mit der Uhr. `instance_id`, `ieee` und `kind` müssen wie bei der ersten Seite angegeben werden |
| `gaps[]` | `reason` (`retention`, `collector`, `storage_buffer`), `from`, `to`, bei Ereignissen zusätzlich `at`, `summary`, `event_id` |
| `complete` | `true` nur ohne Lücken |

### Ergebnis `stats/summary`

Definition jeder Kennzahl, Zustände, Mindestmengen und Genauigkeit: [DATENMODELL.md](DATENMODELL.de.md#kennzahlen). Die Berechnung liegt vollständig im Core ([`metrics/`](../core/src/azd_core/metrics/)); die Oberfläche zeigt nur an.

| Feld | Inhalt |
|---|---|
| `instance_id`, `ieee`, `period` | wie angefragt (`period` `null` bei `from`/`to`) |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `bucket_ms` | wie bei `stats/query`; gelesen wird immer `5m` (bis 2 Tage) oder `1h`, nie `raw` |
| `complete`, `gaps[]` | wie bei `stats/query` |
| `settings` | geltende Mindestmengen (`metrics` der Konfiguration) |
| `network` | Instanzwerte über alle abgefragten Geräte: `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes`, `retries` (je mit `devices`), dazu `data_gaps`, `not_evaluable_messages`, `stable_since` |
| `devices[]` | je Gerät `ieee` und `metrics` mit `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes`, `unconfirmed_requests`, `retries`, `link_quality`, `signal_strength`, `hop_count`, `report_gaps`, `missing_reports`, `availability`. Aufgeführt sind alle Geräte mit Daten im Zeitraum, alle vom Sammler gesehenen und alle Geräte des Z2M-Inventars außer dem Coordinator (ohne Daten mit `no_data`); mit `ieee` nur dieses Gerät |
| `network.stable_since` | zusätzlich `since`, `qualifier`, `stable` sowie `open[]` und `disturbed_since` und `rating_period` (Zeitraum der laufenden Bewertung hinter `open[]`, unabhängig vom abgefragten Zeitraum): Bei `stable: false` nennt `open[]` die offenen Störungen, zuerst `{type: "device_rating", since, counts: {warning, critical}, devices: {warning[], critical[]}}` (Gerätekennungen sortiert), dann je Infrastrukturart `{type: "infrastructure", kind, since}` (`kind` wie bei `infrastructure_problem`); `since` ist jeweils der älteste Beginn, `disturbed_since` der älteste offene Beginn insgesamt. Störungen ohne bekannte Quelle zählen, stehen aber nicht in `open[]`. Sonst `open` leer und `disturbed_since` `null` |
| Kennzahl (gemeinsame Felder) | `state` (`ok`, `insufficient_data`, `no_data`, `not_supported`, `not_countable`, `unavailable`), `reason` (außer bei `ok`), `unit`, `provenance` (Liste), `start`, `end`, `complete`, `incomplete_reason`, dazu die Felder der Kennzahl laut Katalog; fehlende Werte `null` |

Keine Kennzahl heißt „Paketverlust“. Die Antwort ist nicht seitenweise. Gemessen (24 h, 1 500 Geräte, NVMe): Abfrage im Speicher-Thread rund 1 s, Berechnung rund 0,05–0,1 s (läuft in einem Hilfsthread, nicht in der Event-Loop), JSON rund 5,5 MB; mit `ieee` klein. 7 und 14 Tage sind nicht gemessen.

Mit `include_devices: false` ist `devices` `null` und die Antwort wenige KiB groß (gemessen 3 KiB statt 5,5 MB bei 1 500 Geräten); die Instanzwerte unter `network` sind dieselben.

### Ergebnis `stats/series`

Regeln (Zeitabschnitte, Zustände, Genauigkeit): [DATENMODELL.md](DATENMODELL.de.md#antwortzeitverlauf). Nicht seitenweise: Der Speicher summiert alle Geräte je Abschnitt selbst (in SQL); höchstens 500 Abschnitte.

| Feld | Inhalt |
|---|---|
| `instance_id`, `ieee`, `period` | wie angefragt (`ieee` `null` = alle Geräte der Instanz) |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `bucket_ms`, `complete`, `gaps[]` | wie bei `stats/query` |
| `point_ms` | Länge eines Abschnitts (Vielfaches von `bucket_ms`) |
| `unit`, `provenance`, `min_samples` | `ms`, `["measured"]`, geltende Mindestmenge je Abschnitt |
| `devices` | Anzahl Geräte mit mindestens einer gemessenen Antwortzeit (beantworteten Anfrage) im Zeitraum |
| `state`, `reason` | Gesamtzustand (`ok`, `insufficient_data`, `no_data`, `not_supported`) |
| `points[]` | je Abschnitt `start`, `end`, `state` (`ok`, `insufficient_data`, `outage`, `not_recorded`, `no_data`), `reason`, `n`, `p50`, `p95`, `max` (ms oder `null`), `attempts`, `unanswered` |

## Bridge-Spiegel und Geräteverwaltung (lesend)

**Was:** Der Core spiegelt je Instanz die Zigbee2MQTT-Daten, die ohnehin über MQTT kommen, und stellt sie über Lesebefehle und Push-Ereignisse bereit ([`bridge.py`](../core/src/azd_core/bridge.py)). **Warum:** Geräteliste, Gerätedetails, Gruppen und Bindings sollen ohne jede Anfrage an Z2M sichtbar sein. AZD sendet dafür nichts.

**Quelle:** ein Abonnement `<base>/#` je Instanz. Ausgewertet werden nur:

| Topic | Übernommen |
|---|---|
| `<base>/bridge/info` | Positivliste: `version`, Coordinator (`type`, `ieee_address`, `meta.revision`), Netz (`channel`, `pan_id`, `extended_pan_id`), `log_level`, `permit_join`, `permit_join_end`, `restart_required`, aus `config` nur `availability.enabled` und ob `advanced.last_seen` aktiv ist. Konfiguration, Zugangsdaten und Netzwerkschlüssel werden nie übernommen. |
| `<base>/bridge/state` | `online`/`offline`; JSON `{"state": …}` und alte Textform |
| `<base>/bridge/devices` | je Gerät Inventarfelder (siehe `device/get`), Endpunkte mit Clustern, Bindings, Reportings und Szenen; keine Exposes, Optionen oder Definitionen außer `model`, `vendor`, `description` |
| `<base>/bridge/groups` | `id`, `friendly_name`, Mitglieder (`ieee_address`, `endpoint`), Szenen (`id`, `name`) |
| `<base>/<gerät>/availability` | `online`/`offline` (JSON oder Text); leerer Payload entfernt den Eintrag |
| `<base>/<gerät>` | **nur** die Diagnosefelder `linkquality`, `battery`, `battery_low` und `last_seen`. `battery` und `battery_low` bleiben im Core und werden nur als Merker `battery_low` ausgeliefert (siehe unten). Batteriespannung und Firmware-Update-Zustand (`update`, `update_available`) werden nicht übernommen: Firmware-Stände und -Updates bleiben Sache von Zigbee2MQTT. Alle anderen Werte (Messwerte, Zustände, Einstellungen) werden beim Empfang verworfen und nie gespeichert, ausgeliefert oder protokolliert. |

Alles andere unter `<base>/` (z. B. `bridge/logging`, `bridge/response/*`, `bridge/azd/*`, `/set`, `/get`) ignoriert der Spiegel (was die schreibende Verwaltung davon liest, steht [unten](#vom-gerät-abrufen-deviceread)); Gerätenachrichten werden nur unter dem aktuellen Namen eines Inventargeräts ausgewertet. Payloads anderer Nachrichten über 256 KiB werden verworfen und in `dropped` gezählt. Grenzen je Instanz: höchstens 5 000 Geräte und 2 000 Gruppen, Payload von `bridge/devices` höchstens 32 MiB; größere Nachrichten werden verworfen und gezählt. Der Spiegel liegt nur im Arbeitsspeicher; nach einem Neustart füllen ihn die Retained-Nachrichten wieder. Ein in Z2M entferntes Gerät verschwindet mit dem nächsten `bridge/devices` samt Zustand.

**Identität:** Geräte werden über (Instanz, IEEE) geführt. Der Name ist nur eine Eigenschaft; Umbenennen in Z2M oder ein neuer `network_address` ändert weder IEEE noch Historie. Verfügbarkeit kommt unter dem Gerätenamen; sie wird bei jeder Abfrage über die aktuelle Namenszuordnung dem IEEE zugeordnet.

**Letzte Kommunikation** (Rang der Quellen): 1. letzte Beobachtung des Sammlers für das Gerät (`collector`), 2. `last_seen` aus dem Z2M-Gerätezustand (`z2m`), 3. sonst `null` („unbekannt“). Die jeweils andere Quelle wird mitgeliefert. Der Rang gilt in `device/get`; `device/list` und `device_changed` liefern nur Z2M-`last_seen`, weil die Sammler-Zeit nur im Arbeitsspeicher liegt und die Liste nach einem Neustart gleich aussehen muss (Test `test_storage_core.py`).

**Herkunft (`source`):** `inventory` (Z2M `bridge/devices`), `z2m_state` (Gerätenachricht), `z2m_availability`, `collector` (Sammler), `ha` (HA-Registry), `azd` (in AZD gespeichert). Fehlt ein Wert, ist `value` `null` und `source` `null`; ein fehlender Wert wird nie als 0 geliefert.

### Befehle

Alle mit Art `query`, Berechtigung `read`, Wirkung `none`. Fehler wie bei den übrigen Befehlen: `invalid_request` bei fehlendem oder ungültigem Parameter, `not_found` bei unbekannter Instanz oder unbekanntem Gerät.

| Name | Parameter | Ergebnis |
|---|---|---|
| `bridge/summary` | `instance_id` (optional) | Liste der Zusammenfassungen `{instance_id, …}` (siehe unten), mit `instance_id` nur diese eine |
| `device/list` | `instance_id` (Pflicht) | Liste der Geräte aus Inventar **und** Sammler (Vereinigung über IEEE), siehe unten; mit der [Engine-Einstellung](DATENMODELL.de.md#engine-einstellungen) `outside_devices: hide` nur das Inventar. Dieselbe Einstellung gilt für `diagnostics/evaluate`, `stats/summary` und `routing/routers`; mit `ieee` antworten ausgeblendete Geräte weiter |
| `device/get` | `instance_id`, `ieee` | Gerätedetails, siehe unten |
| `device/state` | `instance_id`, `ieee` | `{ieee, values, at}`; `values` nur mit `linkquality`, `last_seen` (UTC-ms) und dem Merker `battery_low`, jeweils nur wenn bekannt; `at` = Empfang der letzten Gerätenachricht oder `null` |
| `device/bindings` | `instance_id`, `ieee` | `{endpoints, bound_by}`: `endpoints[]` numerisch sortiert mit `endpoint`, `clusters {input, output}`, `bindings[]` (`cluster`, `target`), `reportings[]` (`cluster`, `attribute`, `min_interval_s`, `max_interval_s`, `reportable_change` als Rohwert), `scenes[]` (`id`, `name`); `bound_by[]` = Bindings anderer Geräte auf dieses Gerät (`ieee`, `name`, `endpoint`, `cluster`, `target_endpoint`). `target` = `{type: "endpoint", ieee, endpoint, name, is_coordinator}` oder `{type: "group", id, name}`; `name` `null` heißt verwaist (Ziel nicht mehr im Inventar). Ein Binding auf den Coordinator bedeutet „meldet an Z2M“. |
| `device/history` | `instance_id`, `ieee` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`, Standard `24h`) **oder** `from`/`to` (UTC-ms, höchstens 35 Tage); `limit` (1–500, Standard 200) | Verlauf des Geräts, siehe [unten](#ergebnis-devicehistory); `unavailable`, solange der Speicher nicht bereit ist |
| `binding/list` | `instance_id` | netzweite Liste `{source {ieee, name, endpoint}, cluster, target, orphaned}`, sortiert nach Quellname, Endpunkt, Cluster |
| `group/list` | `instance_id` | `[{id, name, members [{ieee, endpoint, name}], scenes [{id, name}]}]`, nach `id` sortiert; `name` eines Mitglieds `null`, wenn es nicht mehr im Inventar ist |
| `scene/list` | `instance_id`, optional `ieee` | `{groups [{id, name, scenes}], devices [{ieee, name, endpoints [{endpoint, scenes}]}]}`, nur Einträge mit Szenen; mit `ieee` nur dieses Gerät und keine Gruppen |

### Ergebnis `bridge/summary` (auch `system/status`, `instances[].bridge`)

`received` (ob überhaupt Bridge-Daten kamen), `state` (`online`, `offline` oder `null`), `state_at`, `version`, `coordinator {type, ieee, revision}`, `network {channel, pan_id, extended_pan_id}`, `log_level`, `permit_join`, `permit_join_end`, `restart_required`, `availability_enabled`, `last_seen_enabled`, `devices` (ohne Coordinator), `routers`, `end_devices`, `offline` (Geräte mit Verfügbarkeit `offline`; `null` ohne Verfügbarkeitsdaten), `groups`, `info_at`, `devices_at`, `groups_at` (Empfangszeit im Core; Zahlen `null`, solange die Quelle fehlt), `last_device_message {at, ieee, name}` (letzte nicht gespeicherte Gerätenachricht über Z2M, nur Zeit und Gerät, nie der Inhalt), `dropped` (wegen Grenzen verworfene Nachrichten).

### Eintrag von `device/list`

`ieee`, `name`, `nwk` (aus dem Inventar, sonst offene Zuordnung des Sammlers, sonst `null`), `address_changes` (Adresswechsel laut Sammler), `address_since` (UTC-ms, wann der Sammler zuletzt eine neue Adresse des Geräts gemeldet hat, etwa beim An- oder Neuanmelden; ohne solche Meldung `null`), `in_inventory`, `type` (`Coordinator`, `Router`, `EndDevice` oder `null`), `power_source` (Z2M-Text), `battery_powered` (`true`/`false`/`null`), `manufacturer`, `model`, `model_id`, `vendor`, `description`, `supported`, `disabled`, `interview_state`, `availability` (`online`, `offline` oder `null`), `battery_low` (siehe unten), `linkquality` (LQI, Rohwert 0–255), `last_seen` (UTC-ms, nur Z2M) mit `last_seen_source` (`z2m` oder `null`), `area` mit `area_source`.

**Batterie:** Den Batteriestand wertet nur der Core aus; ausgeliefert wird allein `battery_low`: `true`, wenn Z2M `battery_low: true` meldet oder `battery` unter 20 % liegt, `false`, wenn ein Stand von mindestens 20 % oder `battery_low: false` vorliegt, sonst `null` (keine Batterieangabe). Prozentwert und Spannung erscheinen in keiner Antwort.

### Ergebnis `device/get`

`instance_id`, `ieee`, `in_inventory`, `fields` (je `{value, source}`: `name`, `manufacturer`, `model`, `model_id`, `vendor`, `description`, `nwk`, `type`, `power_source`, `software_build_id` (installierte Firmware-Version), `date_code` (Build-Datum der Firmware), `interview_state`, `supported`, `disabled`, `area`), `availability {value, at, source}`, `last_seen {at, source, collector_at, z2m_at}`, `battery_low` (wie bei `device/list`), `diagnostics` (je `{value, unit, at, source}` oder `null`: `linkquality` (`lqi`); dazu `collector` mit den letzten Sammler-Werten `link_quality`, `signal_strength`, `round_trip_time` in ihrer Einheit aus dem Datenmodell), `addresses[]` (`nwk`, `from`, `to` laut Sammler), `groups[]` (`id`, `name`, `endpoint`), `address_changes`, `readable` (Namen der Eigenschaften, die Zigbee2MQTT mit `<device>/get` lesen kann; leer, wenn das Gerät nur von selbst meldet), `direct_readable` (Namen, die direkt aus dem Cluster gelesen werden, nur bei leerem `readable`).

### Ergebnis `device/history`

**Was:** Was mit einem Gerät im Zeitraum passiert ist, für den Reiter „Verlauf“ der Geräteseite. **Warum:** Ereignisse, Bewertung, Routing und Tests liegen in getrennten Verläufen; die Geräteseite braucht sie zusammen und nach Zeit geordnet. Es wird nichts neu aufgezeichnet und nichts gesendet; alle Einträge stammen aus Daten, die AZD ohnehin hält ([`device_history.py`](../core/src/azd_core/device_history.py)).

`instance_id`, `ieee`, `name`, `period` (`null` bei `from`/`to`), `start`, `end`, `generated_at`, `entries[]` (neueste zuerst, höchstens `limit`), `truncated` (es gab mehr Einträge), `joins_complete` (Beitritte decken den ganzen Zeitraum ab; sie stammen aus den Rohwerten `join_parent`, die höchstens 2 Tage zurückreichen). Jeder Eintrag hat `at` (UTC-ms) und `kind`:

| `kind` | Felder | Quelle |
|---|---|---|
| `event` | `event` (`DiagnosticEvent.to_dict()`, z. B. `rating_changed`, `address_changed`, `pairing_failed`, `mass_outage`, `test_failed`) | Ereignisverlauf, nur Ereignisse mit diesem Gerät (wie `event/list` mit `ieee`) |
| `availability` | `state` (`online`, `offline`), `exact` | jeder Wechsel laut Zigbee2MQTT oder ZHA, höchstens 14 Tage zurück; `exact` `false`: nach einer Zeit ohne Beobachtung so vorgefunden, der Wechsel kann früher gewesen sein ([Ausfälle](DATENMODELL.de.md#ausfälle)) |
| `route_changed` | `from[]`, `to[]` (Knoten wie bei `routing/device`), `hops_from`, `hops_to` | Routenwechsel aus dem gespeicherten Routing-Zustand |
| `parent_changed` | `parent` (Knoten), `previous` (Knoten oder `null` beim ersten bekannten Parent), `sources` | Parent-Verlauf wie `routing/device` `parent.history`, nicht für Router |
| `tables_changed` | `added[]`, `removed[]` (Knoten), `routes[]` (`{destination, from, to}`, Knoten; nur aktive Einträge mit anderem Next Hop) | nur bei ZHA und nur für Router und Coordinator: Unterschied zweier Tabellen, die ZHA selbst gelesen hat; `at` = spätestens. Die neuesten 50 je Router, in `azd-networkmap.json` |
| `joined` | `parent` (Knoten) | Beitritt oder Neuanmeldung mit dem Parent, den der Coordinator meldete (`join_parent`) |
| `test` | `task_id`, `test` (`device_test`, `wake_test`, `network_test`, `e2e_test`), `state`, `answered`, `total`, `median_ms`, `passed` (Bewertung nach dem Profil, `null` = nicht bewertet), `reason` (häufigster Fehler `{code, status}`), `task_reason` | beendete Tests aus dem Aufgabenverlauf; ein Routertest nur mit einer Zeile dieses Geräts |

Fehler: `invalid_request` ohne `ieee`, bei ungültigem Zeitraum oder `limit`; `not_found` bei unbekannter Instanz oder einem Gerät, das weder Inventar noch Sammler kennen; `unavailable`, solange der Speicher nicht bereit ist.

### Push-Ereignisse

Über denselben Ereigniskanal wie `diagnostic_event` (HA `azd/subscribe_events`); je Seite ein Abonnement, egal wie viele Ansichten ein Gerät zeigen.

| `type` | `data` | wann |
|---|---|---|
| `bridge_changed` | `{instance_id, part}` mit `part` = `info`, `state`, `devices` oder `groups` | eine dieser Bridge-Nachrichten hat sich geändert; eine Änderung an `bridge/groups` meldet nur `groups` |
| `device_changed` | `{instance_id, ieee, device}`; `device` wie ein Eintrag von `device/list` | Verfügbarkeit oder Diagnosefelder eines Geräts haben sich geändert |
| `diagnostics_changed` | `{instance_id}` (`null` bei einer Änderung der globalen Werte) | Diagnoseprofile oder Grenzwerte wurden geändert ([Diagnoseprofile](#diagnoseprofile)); offene Ansichten laden `diagnostics/effective` neu |
| `diagnosis_updated` | `{instance_id, at, counts}`; `counts` wie bei `diagnostics/evaluate` | eine Hintergrundbewertung ist fertig ([Diagnose-Engine](#diagnose-engine)); offene Diagnoseansichten laden `diagnostics/evaluate` neu |

## Aktionen an Zigbee2MQTT

**Was:** Befehle, mit denen AZD über die Bridge-API von Zigbee2MQTT ein Gerät fragt, das Log-Level setzt oder Zigbee2MQTT neu startet ([`management.py`](../core/src/azd_core/management.py), Anfrageschicht [`bridge_requests.py`](../core/src/azd_core/bridge_requests.py)). **Warum:** Diagnose braucht wenige Eingriffe. Schreibende Geräteverwaltung (umbenennen, entfernen, neu konfigurieren, neu interviewen, Bindings, Reporting, Gruppen) und Anlernen bietet AZD nicht, weil Zigbee2MQTT das selbst bietet. Steuerung, Messwerte, Einstellungen aus Exposes und Firmware-Updates gibt es nicht.

**Rechte und Schutz:**
- Jeder Befehl dieses Abschnitts ist eine `action` mit Recht `write`; nur `device/read/result` ist eine `query` mit `read`. In HA nur Administratoren; andere Benutzer erhalten `forbidden`, gesendet wird nichts (Test `tests/ha/test_management.py`).
- Im Replay-Modus und auf einem Replay-Transport lehnt der Core jeden Befehl mit `unavailable` („replay: management actions are blocked“) ab, bevor etwas gesendet wird. Ohne MQTT-Verbindung, wenn das Senden scheitert, bei `bridge/state` = `offline`, nach dem Entfernen der Instanz oder beim Beenden von AZD ebenfalls `unavailable`; ebenso, wenn eine frühere Anfrage auf demselben Pfad innerhalb der Frist (höchstens 30 s) nicht fertig wird („beschäftigt“, es wird nichts gesendet).
- Den Coordinator kann man nicht abrufen (`invalid_request`).
- Geräte werden über `instance_id` und `ieee` angesprochen; gesendet wird an Z2M immer die IEEE-Adresse, nie der Name.

**Anfrageschicht:** Jede Anfrage geht an `<base>/bridge/request/<pfad>` mit eigener `transaction` (`azd-<zufall>-<zähler>`). Eine Antwort auf `<base>/bridge/response/<pfad>` zählt nur, wenn Pfad und Transaktion zu einer offenen Anfrage passen; fremde, verspätete oder ungültige Antworten werden verworfen und gezählt. Schreibende Anfragen laufen je Pfad (bzw. je Sperrschlüssel, etwa `collector`) nacheinander; gleiche lesende Anfragen, die gleichzeitig laufen, werden zu einer zusammengefasst. Ohne Antwort meldet der Befehl nach der Frist `timeout`: Log-Level und Neustart 10 s. Zähler je Instanz stehen in `system/status` unter `instances[].requests` (`sent`, `answered`, `coalesced`, `timeouts`, `foreign`, `late`, `invalid`; `null` vor der ersten Anfrage).

**Ergebnis einer Aktion** (alle außer `device/read*`): `{status, error, data, elapsed_ms}` plus die unten genannten Felder.

| `status` | Bedeutung |
|---|---|
| `confirmed` | Z2M hat mit `ok` geantwortet |
| `rejected` | Z2M hat mit `error` geantwortet; `error` = Text von Z2M (höchstens 500 Zeichen) |

`data` enthält nur ausgewählte Felder der Z2M-Antwort (siehe Tabelle), nie Gerätewerte.

| Name | Wirkung | Parameter | an Z2M (`bridge/request/…`) | zusätzlich im Ergebnis |
|---|---|---|---|---|
| `bridge/log_level` | `none` | `instance_id`, `level` (`error`, `warning`, `info`, `debug`) | `options` `{options: {advanced: {log_level}}}` | `level`; `data.restart_required` |
| `bridge/restart` | `disruptive` | `instance_id` | `restart` `{}` | – |
| `device/read` | `active` | `instance_id`, `ieee`, `wait_s` (optional, 60–900, Standard 600; nur Batteriegeräte) | `<base>/<name>/get` je lesbarem Attribut, sonst `<base>/<name>/set` mit `{"read": …}` | Auftrag, siehe unten |
| `device/read/cancel` | `none` | `instance_id`, `ieee` | – | Auftrag oder `null` |
| `device/read/result` (`query`, `read`) | `none` | `instance_id`, `ieee` | – | letzter Auftrag oder `null` |

Was danach angezeigt wird, kommt allein aus dem Bridge-Spiegel: Ein Log-Level erscheint erst, wenn Z2M die neue `bridge/info` veröffentlicht hat. Nach `bridge/restart` meldet `bridge_changed` (`part: "state"`) erst `offline`, dann wieder `online`.

### Vom Gerät abrufen (`device/read`)

Fragt das Gerät auf Klick nach allen Attributen, die Z2M als lesbar meldet (Expose-Zugriff `get`; nur die Namen). Gesendet wird in Blöcken zu 8 `get`-Anfragen mit 2 s Abstand; danach wartet AZD bis zu 10 s auf Antworten. Eine Gerätenachricht ordnet die enthaltenen Schlüssel den gefragten Attributen zu; die Werte selbst werden nicht gelesen, gespeichert oder ausgeliefert. Eine Meldung `Publish 'get' '<attribut>' to '<name>' failed: '…'` auf `<base>/bridge/logging` markiert das Attribut als fehlgeschlagen und liefert den Grund. **Batteriegeräte** werden ebenfalls sofort gefragt: erst ein Ping (wie der Gerätetest, bevorzugt über den Abfragekanal des Sammlers), nach dessen Antwort alle Werte. Viele, etwa Thermostate, antworten in ein bis zwei Sekunden. Antwortet das Gerät nicht, schläft es: Der Auftrag wartet dann ohne Funk (`waiting`) und fragt bei jeder nicht gespeicherten Nachricht des Geräts sofort, bis es antwortet; `wait_s` nach dem ersten Versuch endet er mit `expired`. Wecken lässt sich ein tief schlafendes Gerät per Funk nicht. **Ohne `/get`-Wert** liest AZD Temperatur, Feuchte, Luftdruck, Helligkeit, Anwesenheit und Batterie direkt aus dem Cluster, sofern das Gerät ihn hat und den Wert anbietet (`direct_readable` in `device/get`): `<base>/<name>/set` mit `{"read": {"cluster", "attributes", "options"}}`, nur lesend und ohne Wiederholungen; Zigbee2MQTT veröffentlicht die Antwort wie eine Meldung. Gibt es auch das nicht, ist der Ping der ganze Auftrag (`attributes.total` 0; ohne Sammler `not_readable`). Je Gerät läuft höchstens ein Auftrag (ein zweiter Aufruf liefert den laufenden), insgesamt höchstens 10, davon höchstens 5 wartende; ein weiteres schlafendes Gerät wird einmal gefragt und endet mit `expired`/`wake_limit`.

Auftrag (`device/read`, `device/read/result`, Push `device_read_changed`): `instance_id`, `ieee`, `state` (`waiting`, `running`, `answered`, `failed`, `no_answer`, `expired`, `cancelled`, `not_readable`), `battery`, `requested_at`, `expires_at`, `started_at`, `finished_at`, `response_ms` (vom ersten Senden bis zur ersten Gerätenachricht, in AZD gemessen), `attributes {total, sent, answered, failed, answered_names, failed_names, unanswered_names}`, `ping` (`{ok, ms, code}` oder `null`), `direct` (Werte direkt aus dem Cluster gelesen), `reason` (`{code, status}` oder `null`). `code`: `no_route`, `mac_no_ack`, `aps_no_ack`, `transaction_expired`, `channel_access_failure`, `unsupported_attribute`, `delivery_failed`, `timeout`, `no_answer` (keine Antwort in der Wartezeit), `not_readable` (keine lesbaren Attribute), `not_awake` (Batteriegerät in `wait_s` nicht aufgewacht), `wake_limit` (schläft, und es warten schon `max_wake_waiting` Geräte), `not_sent` (Senden nicht möglich: Replay, Verbindung weg), `not_in_inventory` (Gerät während des Abrufs aus Z2M verschwunden), `internal` (unerwarteter Fehler, siehe Log) oder `other`; `status` = Statuscode aus dem Z2M-Text, z. B. `zstack:0xcd`, sonst `null`. Die Oberfläche übersetzt `code` in Klartext. Jeder Abruf ist eine Aufgabe ([Aufgaben und Verlauf](#aufgaben-und-verlauf)): Der Auftrag trägt `task_id`; vor dem Senden wartet er auf freien Funk der Instanz. Die Zahl der wartenden Abrufe (Standard 5) und ein Mindestabstand je Gerät stellt `operations/settings` ein (`max_wake_waiting`, `device_read_min_interval_s`).

**Push:** `device_read_changed` `{instance_id, ieee, read}` bei jeder Zustandsänderung eines Auftrags, über denselben Ereigniskanal wie `bridge_changed`.

**Ausgewertete Nachrichten:** Zusätzlich zum Bridge-Spiegel liest die Verwaltung `<base>/bridge/response/*` (nur Zuordnung zu offenen Transaktionen) und, solange ein Abruf läuft, `<base>/bridge/logging` (nur die `get`-Fehlermeldung oben) sowie die Schlüssel von Gerätenachrichten des abgefragten Geräts. Nichts davon wird gespeichert.

## Z2M-Log

**Was:** das Zigbee2MQTT-Log je Instanz ([`z2m_log.py`](../core/src/azd_core/z2m_log.py)). **Warum:** Das Log zeigt bei der Diagnose, was Z2M tut. Anlernen, Anlernsitzungen, das vorübergehend erhöhte Log-Level und das Setzen des HA-Bereichs nach dem Anlernen gehören nicht zu AZD; das bietet Zigbee2MQTT selbst.

**Rechte und Schutz:** `log/list` braucht `write`, obwohl es eine Abfrage ist: Z2M-Logzeilen enthalten MQTT-Nutzdaten. Logzeilen werden deshalb nie gepusht (der Ereigniskanal erreicht auch Leser), sondern nur über `log/list` abgefragt.

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `log/list` | `query` | `write` | `none` | `instance_id`, `after` (Folgenummer, Standard 0), `limit` (1–1000) | `{instance_id, lines: [{seq, at, level, message}], next, first, gap, log_level}`; nächster Aufruf mit `after = next`; `gap`: Zeilen gingen verloren (auch bei einem `after` aus der Zeit vor einem AZD-Neustart, dann kommen alle gehaltenen Zeilen) |

**Log-Puffer:** die letzten 1.000 Zeilen von `<base>/bridge/logging` je Instanz, nur im Speicher, Nachricht höchstens 2.000 Zeichen; gespeicherte (retained) Zeilen werden nicht übernommen. Nichts davon wird auf Platte geschrieben, exportiert oder von AZD protokolliert. Gerätewerte nimmt AZD vor dem Puffern heraus: Die Nutzdaten von `MQTT publish` an Gerätethemen und die Teile `data '…'` und `payload '…'` empfangener Zigbee-Nachrichten ersetzt es durch `<values hidden>`, die Oberfläche zeigt dafür „(Gerätewerte ausgeblendet)“. Nutzdaten von `<base>/bridge/…` bleiben lesbar, denn sie enthalten keine Gerätewerte.

## Aufgaben und Verlauf

**Was:** Gemeinsames Gerüst für alles, was länger dauert oder Funk belegt: Aufgaben mit Zustand, Fortschritt, Zeitanteilen und Ergebnis, eine Funkkoordination je Instanz, ein Journal und ein Verlauf ([`operations/`](../core/src/azd_core/operations/)). **Warum:** Abrufe, Netzwerkkarte, Energy Scan und Tests dürfen sich nicht gegenseitig stören, müssen nach einem Neustart nachvollziehbar sein und laufen weiter, wenn die Seite geschlossen wird. Aufgabenarten, die AZD selbst startet: „Vom Gerät abrufen“ (`device/read`, Typ `device_read`), Netzwerkkarte, Energy Scan und die [aktiven Tests](#aktive-tests) (`device_test`, `network_test`, `wake_test`, `e2e_test`); weitere Arten melden sich als eigene Typen an. Gestartet wird eine Aufgabe immer über den Befehl ihrer Art, nie über `task/*`.

**Aufgabe** (`task/get`, Einträge der Listen, Push `task_changed`): `id`, `type`, `instance_id`, `impact` (`none`, `active`, `disruptive`), `origin` (`azd` oder `observed`), `target` (bei `device_read` `{ieee}`, bei beobachteten Einträgen `{}`), `state`, `created_at`, `started_at`, `finished_at`, `wait`, `progress` (`{done, total}` oder `null`), `times`, `result`, `reason` (`{code, status}` oder `null`); bei wartenden und laufenden Aufgaben zusätzlich `queue_position` (Platz in der Funk-Warteschlange oder `null`).

| `state` | Bedeutung |
|---|---|
| `waiting` | angelegt, wartet; `wait.code`: `starting`, `radio_busy` (mit `task_id` und `type` der Aufgabe, die den Funk belegt), `device_asleep` (Batteriegerät; belegt keinen Funk, mit `expires_at`) |
| `running` | arbeitet; hält bei funkintensiven Arten den Funk der Instanz |
| `succeeded`, `failed`, `cancelled`, `timed_out` | beendet; `reason.code` z. B. `user` (abgebrochen), `restart` (AZD neu gestartet), `instance_stopped` (Instanz entfernt oder neu geladen), `timeout`, `internal` oder ein Fehlercode der Aufgabenart (bei `device_read` die Codes aus [Vom Gerät abrufen](#vom-gerät-abrufen-deviceread)) |

**Zeitanteile** (`times`): `total_ms` (Anlegen bis Ende), `queue_ms` (Warten auf freien Funk), `wake_ms` (Warten auf das Aufwachen eines Batteriegeräts), `response_ms` (erstes Senden bis erste Antwort, in AZD gemessen), `radio_ms` (Adapter und Funk laut Sammler: `ROUND_TRIP_TIME` = `rtt_ms` des Sammlers, also Aufruf bis Antwort in zigbee-herdsman einschließlich dessen Warteschlange, [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.de.md)) und `z2m_ms` = `response_ms` − `radio_ms` (Weg über MQTT und Zigbee2MQTT, berechnet). Die Aufteilung ist eine Näherung: Zugeordnet wird der erste Sammlerwert des Geräts ab dem ersten Senden (0,25 s Toleranz für Uhrabweichung) bis 2 s nach dem Ende. `queue_ms` hier ist die Warteschlange des Funkkoordinators von AZD, nicht der gleichnamige Adapterwert im Sammler-Vertrag. Bei beobachteten Einträgen ist `total_ms` `null`. Liefert der Sammler keinen Wert, ist `radio_ms` `null` und `radio_reason` = `no_collector_data`; ein später eintreffender Sammlerwert wird nachgetragen. Wartezeiten zählen nie zur Antwortzeit.

**Funkkoordination:** Je Instanz hält höchstens eine funkintensive Aufgabe (`impact` `active` oder `disruptive`) den Funk; weitere warten in einer Warteschlange, manuell gestartete vor Hintergrundaufgaben, sonst in Startreihenfolge. Ein Klick auf ein einzelnes Gerät (Abruf, Gerätetest, Wake-up-Test) hat Vorrang: Routertest und gestreamter Kartenscan geben den Funk zwischen zwei Geräten dafür ab und machen danach weiter. Energy Scan und die eigene Netzwerkkarte von Zigbee2MQTT lassen sich nicht unterbrechen. Batteriegeräte, die auf das Aufwachen warten, belegen keinen Funk. Wird der Funk frei, startet die nächste Aufgabe ohne weiteren Klick. Log-Level, Neustart von Zigbee2MQTT und die Sammler-Installation laufen nicht über den Funkkoordinator; sie erzeugen keinen Funkverkehr zu Geräten und werden je Pfad nacheinander gesendet ([Anfrageschicht](#aktionen-an-zigbee2mqtt)).

**Grenzen** (`operations/settings`, gespeichert im Konfigurationsabschnitt `operations`, in HA in `azd.settings`):

| Feld | Standard | Bereich | Wirkung |
|---|---|---|---|
| `max_active_tasks` | 20 | 1–200 | wartende und laufende Aufgaben insgesamt; darüber wird nichts angelegt |
| `max_wake_waiting` | 5 | 1–20 | gleichzeitig auf das Aufwachen wartende Abrufe und Wake-up-Tests zusammen |
| `device_read_min_interval_s` | 0 | 0–3600 | Mindestabstand zwischen zwei Abrufen desselben Geräts |
| `history_limit` | 1000 | 100–10000 | Einträge im Verlauf; ältere fallen heraus |
| `max_active_reads` | 10 | 1–100 | gleichzeitig laufende oder wartende Abrufe (`device/read`) |
| `device_test_queries` | 3 | 1–10 | Abfragen je Gerät in Geräte-, Router- und Hintergrundtests ([Aktive Tests](#aktive-tests)) |
| `test_answer_timeout_s` | 10 | 2–60 | Wartezeit auf eine Antwort je Abfrage |
| `network_test_min_interval_s` | 300 | 0–86400 | Mindestabstand zwischen zwei Routertests (über Neustarts, aus dem Verlauf) |
| `wake_test_max_s` | 600 | 60–1800 | Höchstdauer eines Wake-up-Tests; zugleich Standard-Wartezeit von „Vom Gerät abrufen“ bei Batteriegeräten |
| `wake_test_samples` | 3 | 1–10 | Proben (Aufwachen mit Abfrage) je Wake-up-Test |
| `wake_test_max_no_answer` | 3 | 1–10 | Proben ohne Antwort, nach denen ein Wake-up-Test mit `no_answer` endet |
| `offline_quiet_s` | 600 | 60–86400 | ohne Antwort und so lange passiv nicht gehört: „vermutlich offline“ |
| `background_checks` | 0 | 0–1 | Hintergrundprüfungen ein (1) oder aus (0) |
| `background_interval_s` | 3600 | 60–86400 | Abstand der Hintergrundprüfung je Gerät (Auswahl in der Oberfläche: 1, 6, 12, 24 Stunden) |
| `collector_auto_update` | 0 | 0–1 | mitgelieferten Sammler selbst installieren, wenn eine andere Version installiert ist (1), oder nicht (0); siehe „Sammler automatisch aktualisieren“ |

Jede Aufgabe hat außerdem eine Höchstdauer ihrer Art; danach endet sie mit `timed_out`. Eine abgelehnte Aufgabe meldet der startende Befehl mit `unavailable` (`not started: too_many_tasks`, Mindestabstand mit verbleibender Zeit); läuft für dasselbe Ziel schon eine, liefert er diese.

### Befehle

Alle mit Wirkung `none` (sie selbst senden nichts an Zigbee2MQTT).

| Name | Art | Recht | Parameter | Ergebnis |
|---|---|---|---|---|
| `task/list` | `query` | `read` | `instance_id` (optional) | `{tasks, radio, recent, recovered, types, persistent, journal_error}`: `tasks` wartende und laufende (laufende zuerst, dann nach Warteplatz); `radio` je Instanz `{task_id, type, since, waiting}`; `recent` die letzten 5 beendeten von AZD; `recovered` beim letzten Start als abgebrochen vermerkte; `types` die angemeldeten Aufgabenarten als Liste `{name, impact, description}` |
| `task/get` | `query` | `read` | `id` | Aufgabe; `not_found`, wenn unbekannt oder aus dem Verlauf gefallen |
| `task/history` | `query` | `read` | `instance_id`, `types` (Liste), `only_errors` (`failed`, `cancelled`, `timed_out` oder Ergebnis mit fehlgeschlagenen bzw. unbeantworteten Teilen), `include_observed` (Standard `false`), `since` (UTC-ms), `limit` (1–100, Standard 50), `cursor` (`next_cursor` der vorigen Seite) | `{tasks, next_cursor, total, persistent}`, neueste zuerst; ein nicht mehr gültiger `cursor` ist `invalid_request` |
| `task/cancel` | `action` | `write` | `id` | `{cancelled, task}`; `cancelled` = `false`, wenn die Aufgabe schon beendet war (kein Fehler) |
| `operations/settings` | `query` | `read` | – | `{settings, limits}` |
| `operations/settings/update` | `action` | `write` | einzelne Felder aus der Tabelle oben | wie `operations/settings`; unbekannte Felder oder Werte außerhalb des Bereichs sind `invalid_request`, es wird dann nichts geändert |

HA: Lesen für alle Nutzer, `task/cancel` und Änderungen nur für Administratoren. Im Replay-Modus starten keine Aufgaben, weil die startenden Befehle dort gesperrt sind; Verlauf und Liste bleiben lesbar.

**Push:** `task_changed` `{task}` bei jeder Änderung von Zustand, Wartegrund oder Fortschritt; Zeitanteile stehen in der nächsten Meldung bzw. im Endzustand (ein später nachgetragener Sammlerwert ohne eigene Meldung, sichtbar über `task/get` und `task/history`).

**Beobachtete Netzwerkkarte:** Antwortet Zigbee2MQTT auf `<base>/bridge/response/networkmap` einer Anfrage, die nicht von AZD kam (z. B. aus der Z2M-Oberfläche), legt AZD einen Verlaufseintrag mit `origin: "observed"`, Typ `network_map` und `result {format, routes, nodes, links}` an (nur Anzahlen, keine Namen oder Adressen). Den Start sieht AZD nicht; `times.total_reason` = `observed_end_only`. Damit kein Client am Broker den Verlauf füllen kann, zählt höchstens eine solche Antwort je Instanz und Minute, und der Verlauf behält höchstens 100 beobachtete Einträge.

**Journal und Neustart:** Aktive Aufgaben und Verlauf stehen in `azd-operations.json` neben der Datenbank (HA `/config/azd/`), atomar geschrieben (neue Datei, `fsync`, Umbenennen). Änderungen innerhalb einer Sekunde teilen sich einen Schreibvorgang; beim Beenden wird sofort geschrieben. Beim Beenden werden laufende Aufgaben zuerst abgebrochen und dürfen aufräumen (bis 5 s); ein Abruf, der auf Funk wartete, sendet danach nichts mehr. Beim Start werden Aufgaben, die beim Beenden oder Absturz noch aktiv waren, als `cancelled` mit `reason.code` = `restart` in den Verlauf übernommen und in `recovered` gemeldet; nichts startet von selbst neu. Eine unlesbare Datei hält den Core nicht an: Sie wird als `azd-operations.json.broken` beiseitegelegt, `journal_error` nennt den Grund, der Verlauf beginnt leer. Eine Laufzeit ohne Datenbankpfad (Replay, Tests) hält alles nur im Arbeitsspeicher (`persistent: false`); scheitert nur das Öffnen der Datenbank, arbeitet das Journal weiter. Wird eine HA-Instanz neu geladen oder entfernt, enden ihre Aufgaben mit `reason.code` = `instance_stopped`.

## Aktive Tests

**Was:** Gezielte Abfragen an Geräte mit Antwortzeit, Fehlercode und Bewertung nach dem Profil ([`active_tests/`](../core/src/azd_core/active_tests/)): Gerätetest (`device_test`), Routertest über alle oder ausgewählte Router (`network_test`), Wake-up-Test für Batteriegeräte (`wake_test`), Ende-zu-Ende-Test (`e2e_test`) und Hintergrundprüfungen. **Warum:** Passive Daten zeigen nicht, ob ein Gerät jetzt erreichbar ist und wie schnell es antwortet. Jeder Test ist eine Aufgabe ([Aufgaben und Verlauf](#aufgaben-und-verlauf)): Er hält während der Abfragen den Funk der Instanz, läuft ohne geöffnete Seite weiter, lässt sich abbrechen und landet im Verlauf.

**Abfrageweg Abfragekanal** (`query` = `collector_read`): Meldet der laufende Sammler die Fähigkeit `read_requests` als `available` (in seinem letzten Fähigkeitsbericht, mit einem Paket in den letzten 5 min; `channel` = `collector` in `test/status`), fragen Gerätetest, Routertest und Hintergrundprüfung über seinen Abfragekanal ([Sammler-Vertrag](SAMMLER_VERTRAG.de.md#abfragekanal)). Je Abfrage veröffentlicht AZD auf `<base>/bridge/azd/request` `{"id", "action": "read_zcl_version", "ieee", "timeout_ms"}` mit einer neuen Anfrage-ID (`timeout_ms` = `test_answer_timeout_s`); der Sammler liest `genBasic`/`zclVersion` des Geräts selbst und antwortet auf `<base>/bridge/azd/response` mit derselben ID. Es zählt nur diese Antwort für dieses Gerät, nicht gehalten: Gerätenachrichten (auch mit `cache_state`), Verfügbarkeitsprüfungen von Zigbee2MQTT, andere Anfragen des Sammlers, `bridge/logging` und Antworten mit fremder oder abgelaufener ID zählen nie. `ms` ist die Zeit vom Senden bis zur Antwort (MQTT und Sammler), `radio_ms` die vom Sammler gemessene Laufzeit des Lesebefehls (wie `request_done.rtt_ms`, herdsmans Warteschlange eingeschlossen); `azd_ms` wie oben, ein Anteil von Zigbee2MQTT wird nicht ausgewiesen. Fehler des Lesebefehls behalten ihren Code (`timeout`, `no_route`, `mac_no_ack`, `transaction_expired`, `busy`, `other`). Antwortet das Gerät mit einem ZCL-Status statt des Werts (z. B. `UNSUPPORTED_ATTRIBUTE`), hat der Funkweg funktioniert: Das zählt als Antwort mit Zeit. Nicht bewertet (kein Ausfall des Geräts) werden `not_in_inventory` (Zigbee2MQTT kennt das Gerät nicht), `not_readable` (kein Endpunkt), `channel_timeout` (keine Antwort des Sammlers innerhalb von `test_answer_timeout_s` + 5 s) und `channel_error` (Sammler hat abgelehnt, Warteschlange voll, oder der Lesebefehl endete in zigbee-herdsman nicht rechtzeitig, `no_result`). Nach dem ersten `channel_timeout` fragt der Lauf für den Rest über den Rückfall: Die Zeile trägt `channel_lost: true`, das Ergebnis `channel_lost: true`, jede Antwort ihre eigene Abfrageart (`answers[].query`). Eine späte Wartezeit nach dem Zeitlimit entfällt, weil eine späte Antwort keine offene ID mehr trifft. Der Lesebefehl des Sammlers erscheint wie jede andere Anfrage auch als `request_done` in den passiven Antwortzeiten des Geräts.

**Abfrageweg Rückfall** (ohne Sammler oder mit einem Sammler ohne `read_requests`; `channel` = `z2m_get`, in jeder Ergebniszeile `fallback: true`): Eine Abfrage ist `<base>/<name>/get` mit einem lesbaren Wert des Geräts (bevorzugt `state`, `brightness`, `color_temp`, sonst der erste lesbare Wert aus `exposes`; Messwerte wie Leistung oder Spannung nicht, weil Geräte sie von sich aus melden); Antwort ist die nächste Gerätenachricht mit diesem Schlüssel. Grenze: Meldet das Gerät während der Abfrage von sich aus, zählt das als Antwort (mit `cache_state` trägt jede Nachricht alle Schlüssel); sehr kurze Zeiten sind deshalb nicht sicher. Ein Fehler kommt aus `bridge/logging` („Publish 'get' … failed“) und wird wie bei [Vom Gerät abrufen](#vom-gerät-abrufen-deviceread) eingeordnet (`code` und `status`, z. B. `no_route` / `zstack:0xcd`); ohne Antwort in `test_answer_timeout_s` gilt `timeout`. Danach bleibt die Abfrage noch bis zu 20 s offen: Ein später Fehler von Zigbee2MQTT (ein unerreichbarer Router wird erst nach rund 25 s gemeldet) ersetzt `timeout` durch seinen Code, eine späte Antwort bleibt `timeout`; so landet nichts bei der nächsten Abfrage, und der Funk bleibt so lange belegt. Für Geräte, die beim Start eines Geräte- oder Routertests schon offline gemeldet sind, entfällt diese späte Wartezeit (sonst kostete ein toter Router rund 90 s): Sie werden einmal gefragt und ohne Antwort nicht erneut, damit ein später Fehler keine Folgeabfrage trifft; antworten sie doch, geht der Test normal weiter. Die Antwortzeit (`ms`) enthält MQTT und Zigbee2MQTT; die Funkzeit (`radio_ms`) kommt aus `ROUND_TRIP_TIME` des Sammlers und fehlt ohne Sammler. Eine Antwort aus dem Zwischenspeicher von Zigbee2MQTT ist nicht sicher auszuschließen; Z2M fragt bei `/get` jedoch das Gerät.

**Grundabfrage für Geräte ohne lesbaren Wert** (`query` = `basic_read`, z. B. reine Repeater): `<base>/<name>/set` mit genau `{"read":{"cluster":"genBasic","attributes":["zclVersion"]}}`. Das ist der allgemeine Lesebefehl, den zigbee-herdsman-converters jeder Gerätedefinition mitgibt (auch erzeugten für unbekannte Geräte), und dieselbe Abfrage, mit der Zigbee2MQTT selbst Geräte auf Verfügbarkeit prüft; sie liest nur. Zigbee2MQTT veröffentlicht das Ergebnis nicht als Gerätenachricht. Antwort ist deshalb das `request_done` des Sammlers für dieses Gerät im Abfragefenster: Bei Erfolg sind `ms` und `radio_ms` dessen Laufzeit (`azd_ms` ist `null`, ein Anteil von Zigbee2MQTT und MQTT wird nicht ausgewiesen), ein gescheitertes `request_done` liefert `timeout`, `no_route`, `mac_no_ack`, `transaction_expired` oder `other`; `coordinator_timeout` (der Coordinator hat die Datenanfrage nicht angenommen) und `busy` (Coordinator ausgelastet) behalten ihren Code und zählen nicht als Ausfall des Geräts. Zugeordnet wird nur eine Anfrage, die nach dem Senden begann: Ende minus Laufzeit mindestens Sendezeit − 2 s (Uhrenabweichung zwischen Zigbee2MQTT-Host und AZD, `CLOCK_SKEW_MS`); ein gescheitertes `request_done` (ohne Laufzeit) zählt nur, wenn es nach dem Senden endete, sonst bleibt die Fehlerzeile oder `timeout`. Ein Fehler kommt außerdem aus `bridge/logging` („Publish 'set' 'read' … failed“, Stufe `error`) mit `code` und `status` wie oben. Weil der Sammler höchstens alle 5 s sendet, ist das Zeitlimit hier `test_answer_timeout_s` + 7 s. Grenze: Jede andere Anfrage an das Gerät, die im Fenster beginnt (etwa die Verfügbarkeitsprüfung von Zigbee2MQTT), zählt mit. Die Grundabfrage läuft nur, solange der Sammler aktiv ist (Laufzeiten in den letzten 15 min oder ein Paket in den letzten 5 min, ohne dass `round_trips` „nicht unterstützt“ meldet; `collector` in `test/status`); ohne ihn käme nur `timeout` zurück.

**Wer getestet wird:** Gerätetest alle Geräte. Ein Batteriegerät wird sofort gefragt; schläft es, wartet der Test ohne Funk (`wait.code` `device_asleep`, zählt zu `max_wake_waiting`) und fragt beim nächsten Aufwachen, höchstens `wake_test_max_s` lang (dann `timed_out`, ohne Urteil); Geräte ohne lesbaren Wert mit der Grundabfrage, ohne aktiven Sammler `invalid_request` mit `needs_collector: …`. Der Wake-up-Test wählt seine Abfrage genauso (Abfragekanal, lesbarer Wert, Grundabfrage), sodass Batteriesensoren ohne lesbaren Wert (etwa von Aqara) mit Sammler testbar sind; auch er nennt `query` und `attribute` in `target`. Routertest: alle Router mit Netzstrom oder `ieees` (1–500); Router ohne lesbaren Wert werden mit aktivem Sammler per Grundabfrage gefragt, sonst stehen sie mit `needs_collector` im Ergebnis (nicht bewertet); Router ohne Lebenszeichen werden zuletzt gefragt. Mit dem Abfragekanal werden alle diese Geräte über ihn gefragt, auch ohne lesbaren Wert. Wake-up-Test und Ende-zu-Ende-Test fragen weiterhin über `/get` (Rückfallweg, `query` = `property`). Wake-up-Test nur Batteriegeräte (sonst `mains_device: …`). Ende-zu-Ende-Test: der Router mit der besten LQI in der Nachbartabelle des Coordinators (letzte Netzwerkkarte), sonst der erste erreichbare Router mit lesbarem Wert (`e2e_target` in `test/status`).

**Ablauf:** Gerätetest und Routertest fragen je Gerät `device_test_queries`-mal (0,5 s Abstand, 1 s zwischen Geräten). Der Wake-up-Test wartet ohne Funk (`wait.code` `device_asleep`, `wait.sample`, `wait.samples`) auf eine Nachricht des Geräts, holt dann den Funk und fragt sofort; das wiederholt er `wake_test_samples`-mal. Ist der Funk erst nach mehr als 3 s frei, schläft das Gerät meist schon wieder: Dann fragt der Test nicht, sondern wartet auf das nächste Aufwachen. `transaction_expired` („wieder eingeschlafen“) zählt nicht als Probe ohne Antwort. Der Test endet nach `wake_test_max_no_answer` Proben ohne Antwort mit `failed`/`no_answer` und nach `wake_test_max_s` mit `timed_out`. `progress` enthält `{done, total}` und je nach Phase `ieee`, `query`, `queries`, `since` (Sendezeit der laufenden Abfrage; die Oberfläche zeigt daraus die laufende Wartezeit), `timeout_ms`, `late_ms` (späte Wartezeit nach dem Zeitlimit, `0` für vorab offline gemeldete Geräte und beim Abfragekanal), beim Wake-up-Test `phase` (`wake`, `answer`, `done`) und `expires_at`. Zwischenstände stehen schon während des Laufs in `result`.

**Ergebnis** (`result` der Aufgabe):

| `kind` | Felder |
|---|---|
| `devices` (Geräte- und Routertest) | `queries`, `devices`, `tested`, `answered`, `total`, `unanswered`, `always` (Geräte mit allen Antworten), `median_ms`, `slowest_ms`, `failed` (Geräte ganz ohne Antwort), `no_answer_reasons` (je Gerät ohne Antwort dessen häufigster Fehler, Schlüssel `code` oder `code\|status` → Anzahl), `rows` |
| `wake` | `device` (Zeile mit `samples`), `samples`, `answered`, `unanswered`, `failed` |
| `e2e` | `ieee`, `ok`, `answer`, `sections` `{total_ms, radio_ms, radio_reason, z2m_mqtt_ms, mqtt_ms (immer null), mqtt_reason, azd_ms}` |

Die Aufgabe nennt in `target` beim Gerätetest `query` und `attribute`, beim Routertest `basic_read` (Zahl der Router mit Grundabfrage) und `collector_read` (Zahl der Router über den Abfragekanal). Eine Zeile (`rows[]`, `device`) hat `ieee`, `attribute` (`zclVersion` beim Abfragekanal und bei der Grundabfrage), `query` (`collector_read`, als Rückfall `property` oder `basic_read`; `null`, wenn nicht gefragt wurde), `fallback` (`false` beim Abfragekanal, `true` beim Rückfall, `null` ohne Abfrage; fehlt in älteren Ergebnissen), `channel_lost` (der Kanal fiel in diesem Lauf aus, ab da Rückfall), `answers` (je Abfrage `{ok, ms, radio_ms, code, status, at, azd_ms, query}`, beim Wake-up-Test zusätzlich `woke_at`, `wake_wait_ms`, `radio_wait_ms`), `answered`, `total`, `median_ms`, `max_ms`, `reason` (häufigster Fehler `{code, status}`), `reasons`, `offline_suspected` (`true`: ohne Antwort und seit `offline_quiet_s` auch passiv nicht gehört; `null`: unbekannt), `hints` (`first_slow`: erste Antwort deutlich langsamer, Weg vermutlich neu gesucht; Sicherheit `suspected`) und `verdict` (Bewertung über `rate_test` der Diagnose nach dem Profil des Geräts; als Mindestzahl gilt die Zahl der Abfragen des Tests, nicht die passive Mindestmenge des Profils: `answers`, `failures`, `p50`, `p95`, `flags` aus `slow`, `watch`, `failing`, `unreliable`, `excluded`, `passed`, `insufficient`, `limits`, `profile`). Beim Wake-up-Test zählen `slow`/`watch` nicht (sie stehen in `wake_only`), und `transaction_expired` wird nicht als Ausfall bewertet. Ein gescheiterter Ende-zu-Ende-Test erzeugt das Ereignis `test_failed` (`details.test` = `e2e_test`, `reason`, `status`).

**Ablehnungen**: Startbefehle antworten `{started, reason, task, retry_at}`. `started: false` mit `reason`: `already_running` (`task` ist der laufende Test desselben Ziels), `too_soon` (Routertest vor Ablauf von `network_test_min_interval_s`, `retry_at` in UTC-ms; die Sperre gilt über Neustarts, weil sie aus dem Verlauf kommt), `wake_limit` (`max_wake_waiting` erreicht), `too_many_tasks`. Ohne Verbindung, bei offline gemeldetem Zigbee2MQTT oder im Replay ist es `unavailable`.

**Sammler automatisch aktualisieren**: Aus (`collector_auto_update` = 0), bis jemand es in den Sammler-Einstellungen einschaltet. Eingeschaltet installiert AZD den mitgelieferten Sammler selbst, 30 s nachdem es erfährt, dass eine andere Version installiert ist (älter, neuer oder nicht vergleichbar; Zustand `update_available`, `newer_installed` oder `unknown_version`), genau wie `collector/install` mit `allow_downgrade`, samt Prüfung danach. Nie, wenn kein Sammler installiert ist, nie über eine geänderte Kopie derselben Version (`modified`), nie während einer laufenden Installation oder wenn Installieren gesperrt ist. Jeder mitgelieferte Sammler wird je Instanz und AZD-Lauf höchstens einmal versucht; ein Fehlschlag bleibt als Ergebnis des Vorgangs sichtbar.

**Hintergrundprüfungen**: Aus (`background_checks` = 0), bis jemand sie einschaltet. Geprüft werden nur Geräte mit Netzstrom, abgeschlossenem Interview und lesbarem Wert (ohne lesbaren Wert nur mit aktivem Sammler, per Grundabfrage), deren Profil `background` erlaubt. Immer der am längsten nicht erfolgreich geprüfte zuerst, je Router höchstens alle `background_interval_s`, zwischen zwei Prüfungen mindestens `background_interval_s / Anzahl`, mindestens aber 15 s (höchstens 4 Abfragen je Minute und Instanz), nie in den ersten 45 s nach dem Verbinden, nie während eines Tests oder einer anderen Aufgabe, 15 s Pause danach, nie während eines Wake-up-Tests; immer nur eine Abfrage, mit Hintergrund-Vorrang am Funkkoordinator (manuelle Aufgaben gehen vor). Hintergrundprüfungen sind keine Aufgaben; ihre Ergebnisse (höchstens 2000 je Instanz) fließen in `test/failures` ein. Ergebnisse, letzte Prüfung je Router und Zähler stehen in `azd-background.json` neben der Datenbank (HA `/config/azd/`), damit ein Neustart sie nicht vergisst und nicht alle Router sofort erneut fragt. Geschrieben wird nur nach einer Änderung, frühestens 15 min nach ihr (Änderungen dazwischen teilen sich einen Schreibvorgang) und beim Beenden, atomar; eine unlesbare Datei wird als `.broken` beiseitegelegt. Stoppt eine Instanz (auch beim Neuladen ihres HA-Eintrags), bleiben die Ergebnisse erhalten; wird ihr HA-Eintrag gelöscht, fallen sie weg (auch beim nächsten Start, falls er gelöscht wurde, während AZD nicht lief). Zeiten nach der aktuellen Uhrzeit (Uhr lief vor dem Neustart vor) werden beim Laden auf jetzt gekürzt bzw. verworfen; `background.load_error` nennt den Grund, wenn die Datei beiseitegelegt wurde. Ohne Datenbankpfad (Replay, Tests) nur im Arbeitsspeicher (`background.persistent: false`).

### Befehle

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `test/device/start` | `action` | `write` | `active` | `instance_id`, `ieee` | Start-Antwort wie oben |
| `test/network/start` | `action` | `write` | `active` | `instance_id`, `ieees` (optional, 1–500 Router) | Start-Antwort |
| `test/wake/start` | `action` | `write` | `active` | `instance_id`, `ieee` | Start-Antwort |
| `test/e2e/start` | `action` | `write` | `active` | `instance_id` | Start-Antwort; `invalid_request` (`no_routers: …`), wenn kein Ziel bekannt ist |
| `test/wake/cancel` | `action` | `write` | `none` | `instance_id`, `ieee` | `{cancelled, task_id}` |
| `test/status` | `query` | `read` | `none` | `instance_id` | `{instance_id, tasks, wake_reads, wake_slots {used, limit}, radio, last (je Typ), recent (5), routers, routers_offline, network_test_retry_at, e2e_target, background {enabled, interval_s, candidates, paused, checks, last, persistent, load_error}, limits, channel ("collector": Abfragekanal des Sammlers, sonst "z2m_get"), collector (Grundabfrage möglich), replay}`; `background.paused`: `off`, `unavailable`, `settling`, `wake_test`, `task_active`, `after_task`, `radio_busy`, `no_candidates` oder `null` (prüft) |
| `test/failures` | `query` | `read` | `none` | `instance_id`, `since` (UTC-ms, optional) | `{instance_id, since, tasks, devices: [{ieee, codes: [{code, status, count}]}]}` aus Tests im Verlauf und Hintergrundprüfungen |

Abbrechen geht für alle Tests auch über `task/cancel`. HA: Starten und Abbrechen nur Administratoren. **Routing-Tabellen auf Knopfdruck** laufen über `network_map/scan` mit `routes: true` ([Netzwerkkarte](#netzwerkkarte)); die Seite „Tests“ bietet dafür einen eigenen Knopf. Meldet der Sammler `table_requests`, fragt der Scan die Routing-Tabellen gestreamt über den Abfragekanal (Router ohne `Mgmt_Rtg` werden gemerkt); sonst laufen sie als eine Netzwerkkarten-Anfrage an Zigbee2MQTT: Router ohne `Mgmt_Rtg` werden dann nicht gemerkt, und die Reihenfolge (erreichbare zuerst, 1 s Abstand) bestimmt Zigbee2MQTT.

## Sammler-Installation aus der Oberfläche

**Was:** AZD installiert, aktualisiert und entfernt den mitgelieferten Sammler `azd_collector.cjs` über die Bordmittel von Zigbee2MQTT 2.x ([`collector_install.py`](../core/src/azd_core/collector_install.py)). **Warum:** Die Installation von Hand ([SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.de.md)) ist für viele eine Hürde; Z2M lädt Erweiterungen über MQTT ohne Neustart.

**Was gesendet wird:** Nur der mit AZD ausgelieferte Sammler (`azd_core/bundles/azd_collector.cjs`, im HA-ZIP) unter dem festen Namen `azd_collector.cjs`; kein Parameter kann Code oder Namen bestimmen. Gesendet wird über dieselbe Anfrageschicht wie die [Aktionen an Zigbee2MQTT](#aktionen-an-zigbee2mqtt) (eigene Transaktion, Sperrschlüssel `collector`, Replay gesperrt).

| Name | Art | Recht | Wirkung | Parameter | an Z2M | Fehler |
|---|---|---|---|---|---|---|
| `collector/install` | `action` | `write` | `none` | `instance_id`; `version` (Pflicht, muss die mitgelieferte Version sein: die Version, die der Bestätigungsdialog genannt hat); `allow_downgrade` (bool, Standard `false`) | `extension/save` `{name: "azd_collector.cjs", code}` | `invalid_request` bei anderer `version`, bei `allow_downgrade` kein bool oder wenn ein neuerer Sammler oder einer mit nicht vergleichbarer Version (`unknown_version`) installiert ist und `allow_downgrade` fehlt; `unavailable`, wenn gesperrt (`blocked`, siehe unten) oder schon eine Installation läuft; `not_found` bei unbekannter Instanz |
| `collector/remove` | `action` | `write` | `none` | `instance_id` | `extension/remove` `{name: "azd_collector.cjs"}` | `invalid_request`, wenn Z2M den Sammler nicht auflistet; sonst wie oben |

HA: nur Administratoren. Leser erhalten `forbidden`, gesendet wird nichts (generische Tests in `tests/ha/test_management.py`).

**Verhalten von Zigbee2MQTT** (geprüft an den Quellen von Z2M 2.14.4, `lib/extension/externalJS.ts`, `lib/controller.ts`, und an einem echten Z2M-Container, `scripts/sammler-installation-pruefen.sh`): `extension/save` schreibt die Datei nach `external_extensions`, lädt sie, veröffentlicht `bridge/extensions` (retained, Name und Code aller externen Erweiterungen) und antwortet erst dann mit `status: ok`; beim Laden einer bereits geladenen Erweiterung stoppt Z2M die alte Kopie. Bei einem Fehler antwortet Z2M mit `status: error` und Text, z. B. „azd_collector.cjs contains invalid code: …“ (die Datei bleibt dann liegen; Z2M benennt sie beim nächsten Start in `.invalid` um). Mit `advanced.enable_external_js: false` (Standard `true`, wirkt erst nach Neustart) beantwortet Z2M die Anfragen gar nicht und veröffentlicht kein `bridge/extensions`; der Wert steht in `bridge/info` unter `config.advanced`.

**Ablauf und Ergebnis:** Der Befehl wartet bis zum Ende und liefert den Vorgang (auch in `collector_install.operation`). Der Vorgang läuft als eigene Aufgabe im Core: Bricht der Aufrufer ab (Tab geschlossen, WebSocket getrennt), läuft er bis zu seinem Ergebnis weiter und gibt die Instanz danach wieder frei.

| Feld | Inhalt |
|---|---|
| `action` | `install`, `update` (ein Sammler war schon bekannt) oder `remove` |
| `phase` | `sending` → `verifying` → `confirmed`, `failed` oder `timeout` |
| `version` | Version des gesendeten Sammlers (`null` bei `remove`) |
| `reason` | bei `failed`: `z2m_rejected` (Text in `error`), `code_mismatch` (der in `bridge/extensions` gemeldete Code ist nicht bytegleich), `not_sent` (Verbindung weg, Instanz entfernt; Grund in `error`), `internal`; bei `timeout`: `z2m_no_answer` (keine Antwort in 30 s), `no_extension_list` (kein `bridge/extensions`), `not_listed` (`bridge/extensions` ohne den Sammler), `still_listed` (bei `remove`: weiter aufgelistet), `collector_silent` (kein Paket eines neuen Laufs mit der erwarteten Version und einer Fähigkeitenmeldung in 60 s) |
| `error` | Text von Z2M (höchstens 500 Zeichen) oder `null` |
| `started_at`, `finished_at` | UTC-ms |

`confirmed` heißt bei `install`/`update`: Z2M hat mit `ok` geantwortet, `bridge/extensions` enthält Code mit derselben SHA-256 wie der mitgelieferte, und der Sammler hat aus einem neuen Lauf (neue `collector.id`) mit der erwarteten Version gesendet und dabei seine Fähigkeiten gemeldet. Bei `remove`: `ok` und `bridge/extensions` ohne den Sammler (Frist 10 s).

**Zustand** (`system/status`, `instances[].collector_install`):

| Feld | Inhalt |
|---|---|
| `bundle` | `{version, sha256, size}` des mitgelieferten Sammlers oder `null` |
| `extensions_known` | ob `bridge/extensions` empfangen wurde |
| `installed` | `{name, version, sha256, matches_bundle, same_code}` laut `bridge/extensions` oder `null` (nicht installiert bzw. unbekannt). `same_code`: gleicher Code wie der mitgelieferte Sammler, nur die Versionszeile weicht ab. Seit 1.0.0-beta.6 ist eine andere Versionsnummer auch dann nicht aktuell: `state` ist `update_available` bzw. `newer_installed` (Nutzerentscheidung: die Oberfläche sagt, wenn der Sammler nicht zu AZD passt) |
| `running_version` | Version aus dem letzten angenommenen Sammler-Paket oder `null` |
| `other_copies` | Namen weiterer Erweiterungen, die wie eine Kopie des Sammlers aussehen (höchstens 8; AZD ändert sie nicht) |
| `external_js` | `advanced.enable_external_js` aus `bridge/info`, `null` wenn nicht gemeldet |
| `state` | `current`, `update_available` (installiert älter), `newer_installed` (installiert neuer; nur mit `allow_downgrade` ersetzbar), `modified` (gleiche Version, anderer Code), `not_installed`, `unknown` (kein `bridge/extensions` und kein Paket), `unknown_version` (nicht vergleichbar; nur mit `allow_downgrade` ersetzbar), `bundle_missing`. Ohne `bridge/extensions` wird die Version aus den Paketen verglichen. Versionen werden als `X.Y.Z` bzw. `X.Y.Z-beta.N` verglichen (Beta vor Release) |
| `blocked` | warum AZD gerade nicht installieren kann, sonst `null`: `bundle_missing`, `replay` (Replay-Laufzeit oder Replay-Transport), `no_connection`, `z2m_offline`, `z2m_unknown` (noch kein `bridge/info`), `z2m_too_old` (Z2M 1.x), `external_js_disabled` |
| `operation` | letzter oder laufender Vorgang wie oben, sonst `null` |

Code anderer Erweiterungen aus `bridge/extensions` wird nur gehasht bzw. nach dem Merkmal des Sammlers durchsucht, nie gespeichert, protokolliert oder ausgeliefert. **Push:** `collector_install_changed` `{instance_id, operation}` bei jedem Phasenwechsel und wenn sich der Sammler in `bridge/extensions` außerhalb eines Vorgangs ändert (von Hand installiert oder entfernt, weitere Kopie).

## Pseudonymisierter Export und Mitschnitt

**Was:** Pseudonymisierter Diagnoseexport ([EXPORTFORMAT.md](EXPORTFORMAT.de.md)) und ein Mitschnitt, der die Rohdaten eines Zeitraums vor Aufbewahrung und Größenbereinigung schützt ([`export/`](../core/src/azd_core/export/)). **Warum:** Diagnosedaten sollen weitergegeben und als Testdatensätze genutzt werden können, ohne Netz oder Bewohner preiszugeben; im Normalbetrieb werden Rohdaten nur kurz aufbewahrt. Pseudonymisierung garantiert keine vollständige Anonymität. Bedienung in der Oberfläche unter Einstellungen → „Export und Mitschnitt“.

### Befehle

Alle mit Wirkung `none` (nichts geht an Zigbee2MQTT).

| Name | Art | Berechtigung | Parameter | Ergebnis |
|---|---|---|---|---|
| `export/create` | `query` | `write` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`, Standard `24h`) **oder** `from`/`to` (UTC-ms, höchstens 35 Tage); `devices` (Liste von IEEE, Standard alle; der Coordinator ist immer dabei); `data` (Teilmenge von `network`, `devices`, `groups`, `availability`, `state`, `observations`, `statistics`, `events`, `messages`; Standard alle); `include_presence` (Standard `false`); `include_switching` (Standard `false`: Lampen, Steckdosen, netzbetriebene Schalter und Rollläden nur als Zusammenfassung ohne Zeitpunkte, [EXPORTFORMAT.md](EXPORTFORMAT.de.md#grundsätze)); `time` (`relative` Standard, `absolute`); `statistics_resolution` (`auto`, `5m`, `1h`); `format` (`json` Standard, `gzip_base64`) | `json`: das Exportdokument; `gzip_base64`: `{file_name, media_type: "application/gzip", size, sha256, data}` (`data` Base64 der gzip-Datei) |
| `recording/status` | `query` | `read` | – | siehe unten |
| `recording/start` | `action` | `write` | `duration_h` (`1..168`, Standard `24`); `devices` (optional, Liste `{instance_id, ieee}`; Standard alle Geräte aller Instanzen) | wie `recording/status` |
| `recording/stop` | `action` | `write` | – | wie `recording/status`; Daten bleiben geschützt |
| `recording/discard` | `action` | `write` | – | wie `recording/status`; Schutz endet |
| `recording/export` | `action` | `write` | `instance_id`; `release` (Standard `true`); `from`/`to` und `devices` optional als Teil der Aufzeichnung (Standard: die ganze Aufzeichnung dieser Instanz); sonst wie `export/create` ohne `period` | wie `export/create`. Nur für eine gestoppte Aufzeichnung. Ein vollständiger Export (ohne `from`, `to`, `devices`, alle Datenarten) mit `release` vermerkt die Instanz in `exported`; sind alle Instanzen der Aufzeichnung exportiert, endet der Schutz |

**Herkunft:** `selection.origin` ist bei `export/create` `live`, bei `recording/export` `recording`. **Replay:** Die Replay-Laufzeit lehnt `recording/start`, `recording/stop`, `recording/discard` und `recording/export` serverseitig mit `unavailable` ab (wie die Konfigurationsbefehle, `REPLAY_BLOCKED_COMMANDS` in [`replay_runner.py`](../core/src/azd_core/replay_runner.py)); ein Replay hat keine Rohdaten eines echten Netzes zu schützen. `recording/status` bleibt lesbar.

Fehler: `invalid_request` bei ungültigen Parametern, zu großer Auswahl (Grenzen in [EXPORTFORMAT.md](EXPORTFORMAT.de.md#grenzen)), unbekanntem Gerät, laufender oder noch geschützter Aufzeichnung bei `recording/start`, ohne Aufzeichnung bei `stop`/`discard`/`export`, bei `recording/export` einer noch laufenden Aufzeichnung, mit `from`/`to`/`devices` außerhalb der Aufzeichnung und bei einer Instanz ohne aufgezeichnete Geräte; `not_found` bei unbekannter Instanz; `unavailable`, solange der Speicher nicht bereit ist. Exporte laufen nacheinander. **Warum `write` für `export/create`:** Der Export ändert nichts, bündelt aber die Historie eines ganzen Netzes in einer Datei, die das System verlässt; Vorschau und Download gibt es deshalb nur mit Schreibrecht. `recording/export` beendet zusätzlich den Schutz.

### Mitschnitt

Festlegungen:

| Thema | Regel |
|---|---|
| Umfang | alle Instanzen, wahlweise nur ausgewählte Geräte |
| Geschützt | Rohbeobachtungen (`at` ab Start bis Stopp) der gewählten Geräte: Aufbewahrung (`raw_retention_hours`) und Größenbereinigung löschen sie nicht. Verdichtungen und Ereignisse folgen weiter ihrer Aufbewahrung. Rohe MQTT-Nachrichten (Inventar, Zustände) werden nicht zusätzlich gespeichert. |
| Höchstdauer | Standard 24 h, höchstens 7 Tage (`duration_h`) |
| Größengrenze | die Hälfte von `max_size_mb` (500 MiB bei 1 GiB), beim Start festgehalten; wird `max_size_mb` später gesenkt, gilt sofort die kleinere Grenze. Der Platzbedarf wird geschätzt: Anzahl der geschützten Rohbeobachtungen (in der Datenbank gezählt) × mittlere Zeilengröße der Datenbank. Wird `max_size_mb` während der 7-tägigen Schutzzeit unter den geschützten Bestand gesenkt, kann die Größenbereinigung die Grenze nicht halten und löscht zuerst ungeschützte Daten (Verdichtungen, Ereignisse) |
| Grenze erreicht | Prüfung jede Minute: Die Aufzeichnung stoppt (`stop_reason` `duration` oder `size`), je Instanz entsteht ein Ereignis `recording_stopped` mit `details.reason`; Aufgezeichnetes bleibt. War der Core über das geplante Ende hinaus aus, endet der Zeitraum beim geplanten Ende (`stopped_at = ends_at`) |
| Danach | geschützt bis zum vollständigen `recording/export` aller Instanzen (mit `release`) oder `recording/discard`, höchstens 7 Tage nach dem Stopp (`keep_until`); dann gilt wieder die normale Aufbewahrung (`last.outcome = "expired"`). Verwerfen löscht nicht sofort, sondern übergibt die Daten der Aufbewahrung |
| Neustart | Zustand in `azd-recording.json` neben der Datenbank (HA `/config/azd/`); er wird beim Start vor der ersten Bereinigung gelesen. Eine unlesbare oder unvollständige Datei hält den Core nicht an (`load_error`); sie wird als `azd-recording.json.broken` beiseitegelegt (nicht gelöscht) und nicht überschrieben. Der Schutz ist dann aufgehoben, weil sein Zeitraum unbekannt ist. Die Datei wird atomar geschrieben (neue Datei, `fsync`, Umbenennen), daher ist das nur bei einem Datenträgerfehler zu erwarten. Ohne Datenbank (Ersatzspeicher im Arbeitsspeicher) nur bis zum Neustart (`persistent: false`) |
| Eine zur Zeit | `recording/start` geht erst, wenn keine Aufzeichnung läuft oder geschützt ist |

Ergebnis `recording/status`: `state` (`idle`, `recording`, `stopped`), `started_at`, `ends_at`, `stopped_at`, `stop_reason` (`manual`, `duration`, `size`), `keep_until`, `devices` (`null` = alle, sonst `[instance_id, ieee]`-Paare), `exported` (Instanzen mit vollständigem Export), `max_bytes`, `used_bytes` und `observations` (geschätzter Platzbedarf und Anzahl), `persistent`, `load_error`, `last` (`{outcome: exported|discarded|expired, started_at, stopped_at, stop_reason, released_at}` der vorigen Aufzeichnung), `limits {default_duration_h, max_duration_h, keep_days}`.

### Kommandozeile

- Export aus einer Aufzeichnung oder Datenbankkopie: `python -m azd_core.export` ([EXPORTFORMAT.md](EXPORTFORMAT.de.md#kommandozeile)).

## Diagnoseprofile

Grenzwerte, Profile und Warnungsausschlüsse je Instanz; Aufbau, Felder, Vererbung, Standardprofile, Zuordnung und Vorschlagsmethode stehen in [DATENMODELL.md](DATENMODELL.de.md#diagnoseprofile). Alle Befehle haben `impact = none` und senden nichts an Zigbee2MQTT. Lesen braucht `read`, jede Änderung `write` (in HA Administrator).

| Name | Art | Berechtigung | Parameter | Ergebnis |
|---|---|---|---|---|
| `diagnostics/config` | `query` | `read` | `instance_id` | `{instance_id, fields, warnings, global, instance, profiles, devices}`: `fields` je Feld `{kind, default, min, max, unit, group, origin, origin_note}`; `global`/`instance` je `{settings, effective}`; `profiles[]` (erst Standard- und Rückfallprofile, dann eigene nach ID) je `{id, builtin, kind (standard, fallback, own), name, settings, standard_settings, standard_origins, effective, devices}` (`devices` = IEEE der Geräte, die das Profil wirksam nutzen); `devices` = gespeicherte Geräteeinträge `{ieee: {profile, settings}}` |
| `diagnostics/effective` | `query` | `read` | `instance_id`; optional `ieee` (sonst alle Geräte aus Inventar ohne Coordinator, Sammler und gespeicherten Einträgen) | `{instance_id, devices[]}` je `{ieee, name, profile {id, mode, automatic}, settings, effective}`; `mode` = `auto`, `manual` oder `none` (`id` dann `null`); `automatic` = `{profile, reason, evidence}` der automatischen Zuordnung, auch wenn eine andere gewählt ist |
| `diagnostics/suggestions` | `query` | `read` | `instance_id`; optional `ieee` | `{instance_id, start, end, devices[], profiles[]}`; je Gerät `{ieee, profile_id, state, reason, basis, current, suggested, out_of_range}`, `basis` = `{start, end, complete, n, min_samples, min_history_days, p50, p95, p50_class, p95_class, unanswered_share, unanswered_attempts}`; je Profil (nur ohne `ieee`) `{profile_id, state, reason, basis {devices, devices_total, n, max_p95, …}, current, suggested, out_of_range}`. Ändert nichts |
| `diagnostics/global/update` | `action` | `write` | `settings` (Pflicht, ersetzt die globale Ebene) | `{settings, effective}` |
| `diagnostics/instance/update` | `action` | `write` | `instance_id`, `settings` (Pflicht, ersetzt die Instanzebene) | `{settings, effective}` |
| `diagnostics/profile/save` | `action` | `write` | `instance_id`; `profile_id` (fehlt = neues eigenes Profil mit ID `p-<8 hex>`); `name` (Pflicht bei neuem Profil; `""` entfernt den eigenen Namen eines Standardprofils; fehlt = bleibt); `settings` (ersetzt die eigenen Werte; fehlt = bleiben) | Profil wie in `diagnostics/config` |
| `diagnostics/profile/reset` | `action` | `write` | `instance_id`, `profile_id` | Profil; eigene Werte entfernt (Standardprofil: auch der eigene Name) |
| `diagnostics/profile/delete` | `action` | `write` | `instance_id`, `profile_id` (nur eigene Profile) | `{profile_id, devices}`; die Geräte des Profils stehen danach auf `none` (globale und Instanzwerte), ihre eigenen Werte bleiben |
| `diagnostics/device/save` | `action` | `write` | `instance_id`, `ieee`; `profile` (`auto`, `none` oder Profil-ID; fehlt = bleibt); `settings` (ersetzt die eigenen Werte; fehlt = bleiben) | Gerät wie in `diagnostics/effective` |
| `diagnostics/device/reset` | `action` | `write` | `instance_id`, `ieee` | Gerät; eigene Werte entfernt, Zuordnung bleibt |
| `diagnostics/suggestion/apply` | `action` | `write` | `instance_id` und entweder `ieee` oder `profile_id`; optional `fields` (Teilmenge von `response_ms`, `response_p95_ms`) | `{applied, device}` bzw. `{applied, profile}`; schreibt die vorgeschlagenen Werte in die Geräte- bzw. Profilebene |
| `diagnostics/former/import` | `action` | `write` | `instance_id`; `former` (Speicherdatei `z2m.latency` des Altprojekts, deren `data` oder das Objekt `diagnostics`); `apply` (Standard `false` = nur Vorschau) | `{instance_id, applied, taken: {settings, profiles, devices}, skipped: [Text mit Pfad], renamed: {alt: neu}, profiles: [IDs]}`; übernimmt Grenzwerte, Profile, Zuordnungen und Ausschlüsse in die Instanz, Zuordnung siehe [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.de.md#was-übernommen-wird); auch die Vorschau prüft das Ergebnis als Ganzes |

`settings` ist ein Objekt mit Feldern aus [DATENMODELL.md](DATENMODELL.de.md#felder); `null` oder `""` heißt „erbt“ und wird nicht gespeichert. Ein effektiver Wert ist `{value, source}` mit `source` = `default`, `global`, `instance`, `standard_profile`, `profile` oder `device`, bei gekoppelter Watch-Grenze zusätzlich `coupled_to`; `excluded_warnings` ist `{value, source, inherited}`.

Fehler: `invalid_request` mit allen Befunden samt Feldpfad (fehlendes `settings` bei `global/update` und `instance/update`, Wert außerhalb des Bereichs, Bruchzahl in einem Ganzzahlfeld, unbekanntes Feld oder Warnschlüssel, widersprüchliche Kombination wie `watch_ms` über `response_ms`, Standardprofil löschen, kein Vorschlag zum Übernehmen, `former` ohne Diagnosekonfiguration des Altprojekts); `not_found` bei unbekannter Instanz oder unbekanntem Profil (auch ein eigenes Profil einer anderen Instanz); `unavailable`, wenn das Speichern scheitert („the configuration could not be saved; the previous one stays in force“) oder `stats/summary` für Vorschläge nicht bereit ist. Jede Änderung wird ganz geprüft, gespeichert und erst dann übernommen; scheitert etwas, bleibt der vorige Stand vollständig erhalten. Danach folgt das Push-Ereignis `diagnostics_changed`.

## Diagnose-Engine

Bewertung der Geräte nach ihrem wirksamen Profil; Kategorien, Regeln, Dauer, Hysterese und Engine-Einstellungen stehen in [DATENMODELL.md](DATENMODELL.de.md#diagnose-engine). Code: [`diagnosis/`](../core/src/azd_core/diagnosis/). Alle Befehle haben `impact = none` und senden nichts an Zigbee2MQTT.

| Name | Art | Berechtigung | Parameter | Ergebnis |
|---|---|---|---|---|
| `diagnostics/evaluate` | `query` | `read` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`) **oder** `from`/`to` (UTC-ms, höchstens 35 Tage), Standard = Engine-Einstellung `period` (24 h, endet jetzt); optional `ieee`, `include_devices` (Standard `true`) | siehe unten; wird bei jedem Aufruf neu berechnet |
| `diagnostics/rate_test` | `query` | `read` | `instance_id`, `ieee` (Pflicht); `answers_ms` (Liste, höchstens 1000 Werte 0–600000), `failures` (0–100000, Standard 0), optional `retries` | `{instance_id, ieee, profile, answers, failures, attempts, retries, p50, p95, flags, excluded, failures_rated, passed, insufficient, limits}`; bewertet ein Testergebnis mit den Grenzwerten des Geräts; `passed` ist `null` ohne jede Antwort und ohne Fehlschlag |
| `diagnostics/engine` | `query` | `read` | – | `{settings, effective, fields}`: `settings` = gespeicherte Abweichungen, `effective` je Feld `{value, source}` (`default` oder `configured`), `fields` je Feld `{kind, choices, default, min, max, unit, origin, origin_note}` |
| `diagnostics/engine/update` | `action` | `write` | `settings` (Objekt mit mindestens einem Feld; `null` setzt auf den Standard) | wie `diagnostics/engine`; gespeichert mit den Profilen, danach `diagnostics_changed` und neue Bewertung bei der nächsten Auswertung |

Fehler: `invalid_request` bei ungültigem Zeitraum, unbekanntem Feld oder Wert außerhalb des Bereichs (alle Befunde mit Feldpfad `diagnostics.engine.<feld>`), `ieee` fehlt bei `rate_test`; `not_found` bei unbekannter Instanz oder unbekanntem Gerät; `unavailable`, solange der Speicher nicht bereit ist oder das Speichern scheitert.

### Ergebnis `diagnostics/evaluate`

| Feld | Inhalt |
|---|---|
| `instance_id`, `ieee`, `period` | wie angefragt |
| `requested_start`, `requested_end`, `start`, `end`, `resolution`, `complete`, `gaps[]` | wie bei `stats/summary` |
| `live` | Zeitraum endet jetzt (dann zählen Verfügbarkeit und fehlende Meldungen mit) |
| `generated_at` | Zeitpunkt der Berechnung |
| `counts` | Anzahl Geräte je Kategorie `{critical, warning, watch, insufficient, ok}`; bei einer Instanz ohne die Funktion `response_times` zusätzlich `limited` |
| `restart` | letzter Neustart von Zigbee2MQTT oder Coordinator im Zeitraum `{at, cause}` (`z2m_online`, `coordinator_reset`) oder `null`; ein Neustart nur des Sammlers zählt nicht ([Einschwingzeit](DATENMODELL.de.md#dauer-hysterese-einschwingzeit)) |
| `before_restart` | Anzahl Geräte, die während der Einschwingzeit ihre Bewertung von vor dem Neustart zeigen |
| `findings[]` | gescheiterte Kopplungen im Zeitraum `{ieee, at, event_id, joined_at, left_after_s, certainty, reference}` |
| `settings` | wirksame Engine-Einstellungen |
| `devices[]` | je Gerät, schlechteste Kategorie zuerst (`null` bei `include_devices: false`): `ieee`, `name`, `role`, `category` (`critical`, `warning`, `watch`, `ok`, `insufficient`; ohne die Funktion `response_times` `limited` statt `ok`, dann mit `answers_measurable: false`), `level` (`critical`, `warning`, `normal`), `profile {id, mode, automatic}`, `flags` (Codes der Gründe ab `watch`), `notes` (Codes der Hinweise), `reasons[]`, `excluded[]` (ausgeschlossene Gründe mit `excluded_by`), `suppressed` (wegen Mindestmenge oder Einschwingzeit unterdrückte Codes), `unrated[]` (`{aspect, reason}`, z. B. `answers`/`not_measured`), `recommendations[]` (`{code, basis, start, end}`), `evidence {n, min_samples}`, `settling` (`{since, cause, remaining_ms, samples, min_samples}` oder `null`), `before_restart` (`{restart_at, cause, start, end}`, wenn Kategorie, Gründe und Kennzahlen die Bewertung des Zeitraums vor dem Neustart sind, sonst `null`), `certainty {observed, suspected}` (Codes getrennt nach Tatsache und Vermutung), `start`, `end` |
| Grund (`reasons[]`) | `code`, `exclusion`, `severity` (`critical`, `warning`, `watch`, `info`), `certainty` (`observed`, `suspected`), `cause`, `values`, `reference` (Grenzwerte samt Mindestmenge), `start`, `end`, `persistent`, `duration_ms` |

Gemessen (499 Geräte, Speicher im Arbeitsspeicher): 0,2–0,6 s je Bewertung; mit SQLite-Speicher 0,11–0,16 s bei 10 min Daten und 1,4–1,5 s bei 24 h Daten (5,8 Mio. Rohzeilen). Die Engine gibt alle 20 Geräte die Event-Loop frei (größte gemessene Verzögerung 5 ms bzw. 10 ms mit 24 h Daten).

Die Hintergrundbewertung läuft alle `evaluate_every_min` Minuten. Ändert sich die Stufe eines Geräts nach der Hysterese, speichert sie ein `diagnostic_event` vom Typ `rating_changed` (abrufbar mit `event/list`, Push über `diagnostic_event`); nach jeder Bewertung folgt das Push-Ereignis `diagnosis_updated`. Gescheiterte Kopplungen werden sofort als `pairing_failed` gespeichert. `stats/summary` liefert für Zeiträume, die jetzt enden, zusätzlich `missing_reports` je Gerät und `network.stable_since` aus den Bewertungen.

## Routing-Analyse

**Was:** Hops, letzter Hop, Router-Nutzung, Pfad zum Coordinator und Parent je Gerät, berechnet aus den Beobachtungen des Sammlers (`last_hop`, `hop_count`, `route_record`, `join_parent`, `no_route_confirm_time`) und dem Bridge-Spiegel ([`routing/`](../core/src/azd_core/routing/)). Regeln, Quellenvorrang und Kennzahlen stehen in [DATENMODELL.md](DATENMODELL.de.md#routing-analyse). Alle Befehle sind `query`, `read`, `impact = none`, senden nichts und funktionieren auch im Replay. Nachbar- und Routingtabellen kommen aus der Netzwerkkarte (siehe unten); ohne gespeicherte Tabelle stehen Felder, die sie bräuchten, als `unknown` mit Grund `needs_neighbor_or_routing_table` da.

| Name | Parameter | Ergebnis |
|---|---|---|
| `routing/routers` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `7d`, `14d`, Standard `24h`) **oder** `from`/`to` (UTC-ms, höchstens 35 Tage); kein `ieee` | Router mit den Geräten, deren Frames über sie beim Coordinator ankamen, siehe unten |
| `routing/device` | `instance_id`, `ieee` (Pflicht); `period` (wie oben, zusätzlich `2h` für die kurze Pfadansicht) **oder** `from`/`to`; ohne Zeitraum 24 h, bei sehr häufigen Routenwechseln automatisch 2 h | Pfad, Parent, Hops, letzter Hop und Verlauf eines Geräts, siehe unten |
| `routing/performance` | `instance_id` (Pflicht); `period` (`1h`, `24h`, `48h`, `7d`, `14d`, Standard `24h`) **oder** `from`/`to` (höchstens 14 Tage); kein `ieee` | Antwortzeit nach Rückweg, Hops und Routenwechsel, siehe unten |

Fehler: `invalid_request` bei ungültigem Zeitraum oder `ieee` (bei `routing/routers` jede `ieee`); `not_found` bei unbekannter Instanz oder einem Gerät, das weder Inventar noch Routing-Zustand kennen; `unavailable`, solange der Speicher nicht bereit ist.

### Ergebnis `routing/routers`

| Feld | Inhalt |
|---|---|
| `instance_id`, `period`, `requested_start`, `requested_end`, `start`, `end`, `resolution`, `complete`, `gaps[]`, `generated_at` | wie bei `stats/summary`; `last_used_resolution_ms` = Breite der Zeitabschnitte, aus denen `last_used` stammt (`null` bei Rohwerten) |
| `state`, `reason` | `ok`; `not_supported` (Fähigkeit `hops` des Sammlers `unsupported`, z. B. EmberZNet oder andere Adapter); `no_data` (keine Pfaddaten im Zeitraum). Außer bei `ok` stehen alle Router mit `null`-Nutzung da und die Listen ohne Verkehr, Engpässe und kritische Abhängigkeiten sind leer – „keine Daten“ heißt nie „routet nicht“ |
| `capabilities` | `{hops, route_records}` aus der Sammler-Meldung |
| `settings` | wirksame Grenzen `{dependency_min_share_pct, dependency_min_messages, dependency_max_age_h, bottleneck_pct}` |
| `routers[]` | je Router mit beobachtetem Verkehr, meiste abhängige Geräte zuerst: `ieee`, `name`, `role`, `uses` (abhängige Geräte), `observed` (Geräte mit mindestens einem Frame über ihn), `occasional`, `messages`, `last_used`, `bottleneck` (Wahrheitswert), `critical_dependents`, `regularly_unpowered` (Profil sagt „wird regelmäßig vom Strom getrennt“; auch bei Routern ohne Verkehr), `link` (LQI-Mittel und Stufe des Routers aus Sicht des Coordinators, nur wenn er selbst direkt gehört wird), `response_time` (p50/p95 seiner eigenen Anfragen), `devices[]` |
| `routers[].devices[]` | `ieee`, `name`, `share` (Anteil seiner Frames mit diesem letzten Hop, 0–1), `count`, `total`, `last_used`, `dependency` (`dependent` oder `occasional`) – ein Gerät mit 70/30 steht unter beiden Routern |
| `routers[].children[]` | nur bei ZHA, auch in `without_observed_traffic[]`: End Devices, die genau eine aktuelle Neighbor Table als Child dieses Routers nennt (`ieee`, `name`, `at`); ein Platz im Netz, kein gemessener Verkehr |
| `without_observed_traffic[]` | Router, die nie letzter Hop waren: `ieee`, `name`, `role`, `link`, `response_time`, `note` = `no_forwarded_traffic_observed` (Anzeige „kein weitergeleiteter Verkehr beobachtet“, nie „routet nicht“) oder `seen_only_in_route_records` (nur als Zwischenrelais in Route Records des Zeitraums gesehen; Route Records sind kein Verkehrsmaß) |
| `unresolved[]` | letzte Hops, deren NWK-Adresse keinem Gerät zugeordnet war: `label` (`nwk:0x….`), `count`, `devices[]` (wie `routers[].devices[]`); nie einem Router zugerechnet |
| `devices_with_path_data`, `frames`, `direct_frames`, `direct_share` | Bezugsgrößen; `direct_share` = Anteil der Frames, die das Gerät selbst übergab |
| `bottlenecks[]` | IEEE der Router, von denen mehr als `bottleneck_pct` % der Geräte mit Pfaddaten abhängen |
| `critical_dependencies[]` | `{ieee, name, role, level, router, router_name}`: Gerät hängt von genau einem Router ab und keine Alternative wurde beobachtet (kein anderer letzter Hop, kein anderer letzter Relais in Route Records). `level` `finding` (Befund) für Router und Geräte unbekannter Rolle; für Endgeräte (`role` `end_device`) nur `hint` (Hinweis), weil ein Endgerät normalerweise genau einen Parent hat (Entscheidung vom 2026-12-23). `routers[].critical_dependents` zählt nur Befunde, `critical_hints` die Hinweise |
| `relay_cleaning` | Zähler der Bereinigung von Route Records je Instanz, in `azd-routing.json` gespeichert (übersteht Neustarts): `route_records`, `route_records_cleaned`, `coordinator_removed`, `duplicates_removed`, `devices_not_kept` |
| `provenance` | `["coordinator"]`: alle Werte sind Sicht des Coordinators |

### Ergebnis `routing/device`

| Feld | Inhalt |
|---|---|
| `instance_id`, `ieee`, `name`, `role`, `generated_at`, `live`, `period`, Zeitraumfelder | wie oben; `auto_period` = `{reason: "frequent_route_changes", changes, window_ms, short_view_changes}`, wenn automatisch auf 2 h verkürzt wurde, sonst `null` |
| `capabilities` | `{hops, route_records, join_parent}` |
| `hops` | `state` (`ok`, `no_data`, `not_supported`) mit `reason`, `value` (Hops des letzten Frames), `source` (`direct` = direkt gehört, `route` = Schätzung durch Route Records bestätigt, `estimated` = aus angenommenem Startradius), `estimated`, `provenance` (`derived`/`estimated`), `observed_at`, `distribution[]` (`{hops, count, direct, estimated}`), `mode`, `n`, `basis` (`direct`, `route`, `assumed`), `votes` (`{agree, differ}`), `route_record_hops`, `table_hops` (`not_supported`, `no_coordinator_table_source`; Coordinator-Tabelle wird nie gemischt) |
| `last_hop` | `state`, `latest {value, name, observed_at, age_ms}`, `total`, `shares[]` (`{value, kind, name, count, share}`, größter Anteil zuerst; `kind` `self`, `relay`, `unresolved`), `provenance` |
| `route` | letzter bekannter Route Record (bleibt bis zum nächsten erhalten, auch über Neustarts) oder `null`: `relays[]` (Knoten, Gerät zuerst), `hops`, `observed_at`, `first_seen`, `age_ms`, `records`, `complete`, `source` `route_record`, `direction` `device_to_coordinator`, `reliability` (`confirmed` oder `possibly_stale`), `stale_reason` (`later_last_hop_differs`) |
| `parent` | `applicable` (`false` bei Routern), `value` (IEEE, `coordinator` oder `null`), `node`, `source` (`route_record`, `join`, `last_hop`, `neighbor_table`), `observed_at`, `age_ms`, `reliability` (`confirmed`, `possibly_stale`, `contradictory`, `unknown`, `suspected`), `certainty` (`observed`, `suspected` oder `null` ohne Wert), `suspected_reason` (nur bei `suspected`: `last_hop_estimated_two_hops` – ohne andere Quelle kam der letzte Frame nach geschätzter Hop-Zahl über genau ein Relais; dieses ist der vermutete Parent, nie eine Tatsache, Entscheidung vom 2026-12-23), `claims[]`, `conflicts[]` (je `{value, source, rank, observed_at, reporter, estimated}`), `child_entries` (`unknown` mit `needs_neighbor_or_routing_table` ohne Tabellen, sonst `not_reported` oder `ok` mit `entries[]` der Router, die das Gerät als Kind melden), `history[]` (`{parent, source, sources, from, last, node}`, neueste zuerst), `role_unknown` (Rolle nicht im Inventar), `hint` `{code: "parent_unknown", last_heard}` wenn unbekannt |
| `path` | `kind` (`route_record`, `last_hop`, `unknown`), `route_superseded` (`true`, wenn die klare Mehrheit (> 50 %) späterer Frames einen anderen letzten Hop als die letzte Route hatte; dann folgt der Pfad den Frames und die Route steht nur unter `route`), `coordinator_ieee`, `direction` `device_to_coordinator`, `reverse` `presumed_reverse` (Rückweg vermutet), `nodes[]` (`{id, ieee, name, kind, role}`; `kind` `device`, `router`, `relay`, `coordinator`, `unresolved`), `last_hop_share`, `segments[]` |
| `path.segments[]` | `from`, `to`, `from_node`, `to_node`, `source`, `observed_at`, `age_ms`, `direction`, `reliability` (wie beim Parent; `suspected` für den Abschnitt Gerät → letzter Hop, wenn nur die geschätzte Hop-Zahl ihn ergibt), `claims[]`, `conflicts[]`, `unknown` (Abschnitt ohne Daten, z. B. „unbekannt (3 Hops)“; `unknown_hops` = Hops dieses Abschnitts, bei 4 Hops zum Coordinator 3 bis zum letzten Relais; `null`, wenn die Zahl unbekannt ist oder der Hop-Zahl widerspricht, z. B. Beitritts-Parent und davon verschiedener letzter Hop bei 2 Hops), `estimated`, `link` (Verbindungsqualität: aus den neuesten Nachbartabellen `source: "neighbor_table"` mit `lqi` = schwächere Richtung, `by` = Wert je meldender Seite, `observed_at`, `age_ms`; für den letzten Abschnitt aus Sicht des Coordinators `source: "coordinator"` mit `n`, nur wenn alle Frames des Senders direkt kamen – sonst bleibt ein bekannter Tabellenwert stehen; ohne Wert `unknown` mit Grund, u. a. `needs_neighbor_or_routing_table`, `not_reported`, `not_measured`; beide Richtungen getrennt in `forward` (der nächste Knoten hört diesen) und `backward` (dieser Knoten hört den nächsten), je mit `lqi`, `level`, `source`, `provenance` und `n` bzw. `observed_at`/`age_ms`, `null`, wenn unbekannt; die Sicht des Coordinators ersetzt nur `forward`) – nie erfundene Zwischenstationen |
| `history` | `chains[]` (`{relays, nodes, hops, first, last, duration_ms, records, periods, frames, frames_matching, share, rare, current, spans[], record_times[]}`; `spans` = Zeiträume `{start, end}`, in denen die Kette galt, `record_times` = Zeitpunkte ihrer Route Records, je höchstens die neuesten 200; `current` = Kette am Ende des Zeitraums), `rare_count`, `covered_ms`, `unknown_before` (ms vom Beginn des Zeitraums bis zur ersten bekannten Kette; `null` ohne Kette), `last_hops[]` (`{value, node, count, first, last, minutes[]}` je letztem Hop mit den Minuten, in denen Frames kamen, höchstens die neuesten 200 – die Zeilen der Ansicht ohne Route Record), `stripe[]` (`{state, start, end}` mit `match`, `deviates`, `no_route`, `no_data`), `minutes_with_frames`, `minutes_deviating`, `deviating_pct`, `banner` (mehr als 20 % der Minuten weichen ab), `changes[]` (`{at, from, to, hops_from, hops_to}`, neueste zuerst, höchstens 50), `complete`, `raw_from` |
| `route_searches` | `{count, provenance, source}`: Bestätigungen mit `NWK_NO_ROUTE` für Anfragen an dieses Gerät |
| `relay_cleaning` | wie bei `routing/routers` |

### Ergebnis `routing/performance`

Regeln der Zuordnung: [DATENMODELL.md](DATENMODELL.de.md#antwortzeit-nach-rückweg). Alle Zeitangaben haben die Form `{n, p50, p95}` in ms; `p50` und `p95` sind `null` unter `settings.min_answers` Antworten.

| Feld | Inhalt |
|---|---|
| `instance_id`, `period`, `start`, `end`, `generated_at`, `complete`, `gaps[]` | wie oben; Lücken der gespeicherten Werte |
| `basis` | `raw`: aus Einzelantworten (bis 48 Stunden); `hourly`: aus Stundenwerten je Weg, Median und p95 höchstens 5 % daneben |
| `state`, `reason` | `ok`; `not_supported` (Fähigkeit `hops` des Sammlers `unsupported`, z. B. EmberZNet); `no_data` (keine Antwort mit Last Hop). Antwortzeit und Route Discoveries stehen auch dann da |
| `response_time` | alle Antworten im Zeitraum |
| `answers` | `{total, with_last_hop, devices}`: Antworten, davon mit bekanntem Rückweg, Geräte mit Antworten |
| `devices[]` | Geräte mit mindestens zwei vergleichbaren Rückwegen, größter Gewinn zuerst: `ieee`, `name`, `ways[]` (`{last_hop, share, n, p50, p95}`, meistgenutzter zuerst), `comparison` `{result, last_hop, gain_ms}` mit `result` `other_is_faster`, `about_equal` oder `usual_is_fastest` |
| `devices_single_way`, `devices_too_few` | Geräte mit genau einem Rückweg; Geräte mit zu wenigen Antworten für einen Vergleich |
| `hops[]` | `{hops, estimated, n, p50, p95}` |
| `last_hops[]` | `{last_hop, devices, n, p50, p95}` über alle Geräte; kein Vergleich der Router, weil an jedem andere Geräte hängen |
| `changes` | `{count, devices, timed_from, timed, items[]}`: alle Wechsel, betroffene Geräte, Beginn der Vergleiche (höchstens die letzten 48 Stunden), davon mit Vergleich; `items` (`{at, ieee, name, from, to, before_ms, after_ms}`) die neuesten 20 mit Vergleich |
| `route_searches` | `{count, unpowered, devices[]}` mit `{ieee, name, count, silent, regularly_unpowered, last}`: Bestätigungen mit `NWK_NO_ROUTE`; `silent` davon in Zeiten ohne Lebenszeichen (ab 15 min), `unpowered` die Summe davon bei Geräten mit `regularly_unpowered`; Suchen, die die Firmware nicht meldet, fehlen |

`last_hop`, `from` und `to` sind Knoten wie bei `routing/device`; `kind` `direct` heißt direkt gehört.

Die Diagnose-Engine nutzt dieselben Werte: `route_unstable`, `route_flapping`, `path_varies`, `slow_route`, `behind_weak_relay` und `far` nur aus gemessenen Hops ([DATENMODELL.md](DATENMODELL.de.md#gründe)).

## Netzwerkkarte

**Was:** Topologie einer Instanz aus Nachbar- und Routingtabellen, Routing-Pfaden und dem Bridge-Spiegel, mit serverseitigem, stabilem Layout ([`networkmap/`](../core/src/azd_core/networkmap/)). Der Kern entscheidet Verbindungsart, LQI-Stufe, „schwach“ und Positionen; Oberfläche und Lovelace-Karte zeichnen nur. **Warum:** Die Karte soll das ganze Netz verständlich zeigen und beobachtete, mögliche, frühere und unbekannte Verbindungen unterscheiden; Geräte ohne aktuelle Verbindungsangabe gelten nicht als ausgefallen. Regeln, Speicher und Grenzen in [DATENMODELL.md](DATENMODELL.de.md#netzwerkkarte).

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `network_map/get` | `query` | `read` | `none` | `instance_id`; `neighbors` (1–20 oder `"all"`, Standard 3: stärkste Nachbarverbindungen je Router) | Karte, siehe unten; sendet nie etwas, auch im Replay lesbar |
| `network_map/scan` | `action` | `write` | `active` | `instance_id`; `routes` (Standard `false`: Routing-Tabellen mit auslesen, etwa 6 statt 2 min bei 50 Routern); `skip_offline` (nur mit Sammler-Kanal); `ieee` (einzelner Router, nur mit Sammler-Kanal) | `{started: true, task, mode}` oder `{started: false, reason: "already_running", task: {id, …}, mode}` (zweiter Tab startet keinen zweiten Scan; je Instanz läuft höchstens ein Kartenscan, auch kein Einzel-Router neben einem ganzen Scan) |
| `network_map/layout/move` | `action` | `write` | `none` | `instance_id`, `ieee`, `x`, `y` (±100000), `pinned` (Standard `true`) | `{ieee, x, y, pinned}` |
| `network_map/layout/settle` | `action` | `write` | `none` | `instance_id`, `positions[]` (je `{ieee, x, y}`, ±100000, höchstens 5000); `layout_version` (Stand, zu dem die Ruhelage gehört) | `{stored, stale}`: Ruhelage des Kräftemodells der Karte in einem Aufruf; gepinnte Knoten und Geräte außerhalb des Inventars werden übergangen, ein ungültiger Eintrag weist den ganzen Aufruf ab; eine Ruhelage von vor dem letzten „Neu anordnen“ (bzw. der Neuordnung nach der ersten beantworteten Tabelle) wird verworfen (`stale: true`); nur bei Änderung steigt `layout_version` und es folgt ein Push |
| `network_map/layout/reset` | `action` | `write` | `none` | `instance_id`; `keep_pinned` (Standard `true`) | „Neu anordnen“ nur auf Wunsch |
| `network_map/unsupported/reset` | `action` | `write` | `none` | `instance_id` | `{forgotten}`: gemerkte Router ohne `Mgmt_Rtg` werden wieder gefragt |

Der Scan ist eine Aufgabe vom Typ `network_map` (Schlüssel `network_map:<instance>`, für einen einzelnen Router `network_map:<instance>:<ieee>`; ein Einzel-Router-Scan ändert weder die Scan-Zusammenfassung noch die Sperrzeit): er erscheint in „Aufgaben“ und „Verlauf“, wartet auf andere Funkoperationen, läuft ohne offene Seite weiter und wird mit `task/cancel` (`id`) beendet; bisherige Antworten bleiben. Fehler: `forbidden` ohne `write`; `unavailable` im Replay, ohne MQTT-Verbindung, bei Zigbee2MQTT offline, innerhalb der Sperrzeit (`too_soon: … in N s`, `operations.map_scan_min_interval_s`, Standard 600 s) für einen Einzel-Router ohne Sammler-Kanal und für denselben Einzel-Router innerhalb von 30 s nach dem Ende seiner letzten Einzelabfrage (`too_soon_router: … in N s`); `invalid_request` für ein Endgerät (`end_device: …`, sofort statt nach Zeitlimit); `not_found` für unbekannte Instanz oder Gerät.

**Abfragekanal:** Meldet der laufende Sammler `table_requests` = `available` (gleiche Regel wie `read_requests`: Paket der letzten 5 min, Bericht nicht älter als der zu `frames`), fragt AZD über dessen [Tabellenabfragen](SAMMLER_VERTRAG.de.md#tabellenabfragen) gestreamt Router für Router (`mode: "streamed"`): Fortschritt `done`/`total` steigt je Router, `current` nennt die laufende Abfrage, jede Tabelle erscheint sofort. Geprüft wird bei jedem `network_map/get` und Scanstart; ein laufender Scan behält seinen Weg. Ohne ihn nutzt AZD die Z2M-Karte `bridge/request/networkmap` (`{"type": "raw", "routes": …}`) als Rückfall mit derselben Kartenstruktur und zeigt `mode: "not_streamed"`; die Antwort darf bis 16 MiB groß sein. Eine von anderen angeforderte Z2M-Karte (`bridge/response/networkmap`, nicht von AZD) wird als `z2m_observed` übernommen.

### Ergebnis `network_map/get`

| Feld | Inhalt |
|---|---|
| `instance_id`, `generated_at`, `coordinator`, `layout_version` | Kopf; `layout_version` steigt bei jeder Layoutänderung (Ziehen, gespeicherte Ruhelage, „Neu anordnen“) |
| `nodes[]` | `ieee`, `name`, `role` (`coordinator`, `router`, `end_device`, `unknown`), `manufacturer`, `model`, `x`, `y`, `pinned`, `settled` (Position ist eine gespeicherte Ruhelage oder von Hand gesetzt; sonst ein Startwert, von dem die Karte einschwingt), `zone` (`map`; `offline` = Offline-Router ohne bekannte Position, nicht gespeichert), `availability`, `last_seen` (ms), `area` (nur HA-Registry), `parent` (`{value, reliability, source, observed_at}` wie bei `routing/device`, auch `possibly_stale` für einen Route Record, dem ein späterer Frame widerspricht; anders als dort benennt eine geschätzte Hop-Zahl nie den Parent, weil die Karte die Rohwerte des Zeitraums nicht je Gerät liest), `unattached` (`no_parent`, `no_connection` oder `null`: Endgerät ohne Parent bzw. ohne jede Verbindung – nicht ausgefallen), `path` (`{kind, nodes[], observed_at, gap, estimated, reliability}`; `gap` = `{after, before, hops}` für unbekannte Zwischenstationen, bei drei und mehr Hops ohne Zwischenlinie), `neighbor_state` (`reported`, `not_reported`, `no_scan`), `table` (eigene Tabelle des Routers: `status`, `reason`, `at`, `age_ms`, `source`, `neighbors`, `routes_status`, `routes_at`, `active_routes`, `last_query` – `{status: failed|offline_skipped, reason}`, wenn die letzte Abfrage scheiterte oder übersprungen wurde; die Tabelle ist dann die des vorigen Scans mit ihrer Zeit `at`), `rtg_unsupported`, `faded` (blass während eines laufenden Scans) |
| `edges[]` | `id` (`a\|b`, sortiert), `a`, `b`, `kind` (`observed` Route Record/Last Hop, `possible` Nachbartabelle, `historical` frühere Route der letzten 24 h, `unknown` Pfad mit unbekannten Hops), `sources[]`, `lqi` (kleinster gemessener Wert, `null` = nicht gemessen, nie 0), `lqi_by` (je meldender Seite), `measured`, `level` (`weak` < 50, `medium` < 100, `good` < 150, `strong`), `weak` (LQI unter dem kleineren `min_lqi` der Profile beider Enden), `weak_below`, `lqi_at`, `observed_at`, `age_ms`, `lqi_age_ms`, `relationship`, `reliability`, `estimated`, `rank` (Platz unter den Nachbarn des Routers), `faded` |
| `edge_counts` | Zähler je `kind` der gelieferten Kanten (Legende) |
| `top_neighbors` | wirksame Nachbarzahl (`null` = alle) |
| `scan` | laufend: `{running: true, task_id, source, mode, routes, started_at, state, done, total, current {ieee, query (lqi, rtg, z2m_networkmap), page, attempt, since, timeout_ms}, last_answer {ieee, at}}`; sonst der letzte Scan `{running: false, task_id, source, mode, routes, started_at, finished_at, state (succeeded, failed, cancelled, interrupted, timed_out), routers, answered, failed, reason}` oder `null` |
| `next_scan_at`, `min_interval_s` | Ende der Sperrzeit (ms) bzw. `null` |
| `channel` | `{streamed, reason}` (`no_query_channel` ohne Sammler-Kanal) |
| `scan_estimate` | `{routers, max_s, max_routes_s}`: Zahl der Geräte, die ein Scan fragen würde (Router und Coordinator, wie `total` im Fortschritt), und die Wartegrenze des Scans in s ohne bzw. mit Routen (dieselbe Grenze wie beim Scan, ohne Warten auf den Funk) |
| `tables` | `{count, newest_at, oldest_at}` |
| `audit` | Zähler der letzten Normalisierung (`links`, `links_used`, `dropped_invalid`, `dropped_unknown_owner`, `dropped_self`, `dropped_relationship`, `dropped_over_limit`, `lqi_missing`, `routes`, `routes_dropped`) |
| `rtg_unsupported` | Anzahl gemerkter Router ohne `Mgmt_Rtg` |
| `last_seen_unit` | immer `ms` |
| `provenance` | Herkunft der Werte |

**Ablauf des gestreamten Scans:** ein Router nach dem anderen, 1 s Pause davor. Antwortet ein Router auf die erste Frage nicht, kommt er nach den übrigen erreichbaren Routern noch einmal dran (frühestens nach 5 s) und hält die Karte so nicht auf; Offline-Router kommen zuletzt mit einem Versuch. Ein einzelner Router (`ieee`) hat Vorrang vor einem laufenden Routertest.

**Push:** `network_map_changed` `{instance_id, reason, at}` (`reason`: `scan`, `query`, `table`, `observed`, `layout`, `unsupported`); die Oberfläche liest `network_map/get` daraufhin gebündelt neu (500 ms), ebenso nach `diagnosis_updated` und `diagnostics_changed` (Profiländerung färbt Linien neu).

**Lovelace-Karte (nur HA):** `custom:azd-network-map-card` mit `instance_id` (Standard erste Instanz), `neighbors`, `height` (200–1200 px), `title`. Sie liest nur `system/status` (falls keine Instanz angegeben) und `network_map/get`, löst keinen Scan aus und beendet ihr Abonnement beim Entfernen.

## Energy Scan und Kanalanalyse

**Was:** AZD stoppt Zigbee2MQTT über eine ausdrücklich eingerichtete Management-Schnittstelle, misst mit dem Coordinator die Empfangsenergie der Kanäle 11–26, speichert die Messung und startet Zigbee2MQTT wieder ([`energy_scan/`](../core/src/azd_core/energy_scan/)). **Warum:** Der Scan braucht den exklusiven Zugriff auf den Coordinator; ohne eigene, eingerichtete Schnittstelle darf AZD nichts stoppen. Gemessen wird nur bei Z-Stack-Coordinators (MT-Protokoll über TCP oder seriell). Es gibt keine geplanten Scans und keine HA-Aktion; ein Kanalwechsel passiert nie.

**Verfügbarkeit** (`energy_scan/status`, je Instanz `state` und `reason`): `available`; `unavailable` mit `replay`, `not_set_up` (keine Schnittstelle eingerichtet), `way_not_offered` (eingerichteter Weg in dieser Installation nicht vorhanden, andere Wege schon), `no_bridge_info` (noch kein `bridge/info`), `coordinator_address_unknown` (weder in der Einrichtung noch in `bridge/info` `config.serial.port`), `coordinator_not_accessible` (Gerätepfad für AZD nicht les- und schreibbar), `intervention_open` (Zigbee2MQTT eines früheren Scans ist noch nicht zurück); `unsupported` mit `no_way` (die Installation bietet gar keinen Weg, z. B. HA ohne Supervisor) oder `coordinator_not_zstack`. Die passive Diagnose läuft in jedem Fall unverändert.

**Wege**: `ha_supervisor` (nur HA mit Supervisor; Add-on per Slug, Stop/Start über den Supervisor). `status.ways` nennt die Wege der laufenden Installation. Der Weg `docker` (Container über einen Docker-Socket-Proxy) entfiel mit dem Standalone-Betrieb.

### Befehle

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `energy_scan/status` | `query` | `read` | `none` | `instance_id` (optional) | `{instances, ways, persistent}`; je Instanz `instance_id`, `state`, `reason`, `setup` (`{service {kind, target}, coordinator}` oder `null`), `coordinator {type, channel, address, address_source}`, `running_task` (ID oder `null`), `last_interruption_ms` (zuletzt gemessene Dauer ohne Zigbee2MQTT), `attention` (siehe unten), `foreign_operation` (`{operation, expires_at}` einer anderen Installation oder `null`), `scans` (Anzahl) |
| `energy_scan/list` | `query` | `read` | `none` | `instance_id` | `{scans, max_scans, over_limit, recommendation, channels, wifi_overlap, unit}`; `scans` neueste zuerst, je Scan zusätzlich `quietest` (bis zu drei Kanäle mit dem niedrigsten Wert) |
| `energy_scan/compare` | `query` | `read` | `none` | `a`, `b` (Scan-IDs derselben Instanz) | `{a, b, unit: "percentage_points", rows}`; `rows` je Kanal mit Wert in beiden Scans `{channel, a, b, diff}` (`diff` = `a` − `b`), größter Betrag zuerst |
| `energy_scan/settings` | `query` | `read` | `none` | – | `{settings, instances, limits, ways, candidates}`; `candidates.ha_supervisor` = Add-ons, deren Slug oder Name Zigbee2MQTT nennt (`{target, name, state}`) |
| `energy_scan/start` | `action` | `write` | `disruptive` | `instance_id`, `confirm: true` (Pflicht), `name` (optional, bis 80 Zeichen) | `{started, task}`; Aufgabe vom Typ `energy_scan` |
| `energy_scan/rename` | `action` | `write` | `none` | `id`, `name` (Text oder `null`) | der Scan |
| `energy_scan/delete` | `action` | `write` | `none` | `id` | `{deleted}` |
| `energy_scan/settings/update` | `action` | `write` | `none` | Felder aus der Tabelle unten; `instances: {<instance_id>: Einrichtung oder null}` | wie `energy_scan/settings` |

Einrichtung einer Instanz: `{"service": {"kind": "ha_supervisor", "addon": "<slug>"}, "coordinator": null}`. `coordinator` ist `tcp://host:port`, `socket://host:port`, `/dev/...` oder `null` (dann aus `bridge/info`). Ein serieller Pfad funktioniert nur, wenn AZD das Gerät selbst öffnen darf (Z2M ist während des Scans gestoppt). Es gibt keine fest eingebauten Add-on-Kennungen, Hosts oder Adressen.

**Start abgelehnt** (nichts wird gestoppt): `invalid_request` ohne `confirm: true` oder bei zu langem Namen; `unavailable`, wenn die Funktion nicht verfügbar ist, keine Live-MQTT-Verbindung besteht, eine andere Installation einen gültigen Marker gesetzt hat, noch ein Eingriff offen ist oder mehr als `max_scans` Scans gespeichert sind; `not_found` bei unbekannter Instanz. Läuft schon ein Scan der Instanz, lehnt der Befehl mit `unavailable` ab (`not started: already_running`). HA-Administratoren brauchen nur `confirm: true`; die Oberfläche fragt vorher mit einem eigenen Dialog.

**Ablauf** (`progress.stage` der Aufgabe): `checking` (Dienstzustand lesen) → Journal schreiben (ursprünglicher Zustand, geplante Änderung, `fsync`) und Marker setzen → `stopping` (Stop, warten auf `bridge/state` `offline` bzw. gestoppten Dienst) → `scanning` (`sweep`, `sweeps`: Durchläufe `ZDO_MGMT_NWK_UPDATE_REQ`, Mittelwert je Kanal) → `saving` → `restarting` (Start, warten auf `bridge/state` `online`). War Zigbee2MQTT schon gestoppt, startet AZD es nicht. Scheitert der Stopp, wartet AZD bis `stop_timeout_s`, ob der Dienst doch noch stoppt, und startet ihn dann wieder; ist der Zustand nicht lesbar, bleibt der Eingriff offen (`attention`). Beim Beenden von AZD wird ein schon abgeschickter Start noch bis 60 s abgewartet. Zigbee2MQTT wird nach Erfolg, Fehler, Zeitüberschreitung und Abbruch wieder gestartet; der Scan belegt den Funk der Instanz (`impact` `disruptive`) und hat eine Höchstdauer aus den Zeitgrenzen unten.

**Ergebnis der Aufgabe:** `result {scan_id, stopped_by_azd, z2m_restored, offline_ms}`. `reason.code`: `service_failed` (Stop/Start gescheitert, `status` = Meldung), `service_state_unknown`, `coordinator_failed` (`status` = `connect_failed`, `connection_lost`, `no_answer`, `start_failed`, `formation_failure`, `start_timeout`, `scan_refused`, `scan_timeout`, `scan_failed`, `bad_answer`), `z2m_not_back` (Messung gespeichert, aber Zigbee2MQTT kam nicht zurück; `status` = `start_z2m_manually`). Meldet der Coordinator `NetworkRestored`, gilt das als Erfolg; ein fehlgeschlagener oder abgebrochener Scan wird nicht gespeichert und steht nur im Verlauf.

**Scan** (Eintrag von `energy_scan/list`): `id`, `instance_id`, `name`, `at`, `local_hour` (Ortszeit, HA-Zeitzone bzw. Server), `channel` (Betriebskanal), `coordinator_type`, `values` (`"11"`…`"26"` → relative Energie 0–100 % mit einer Nachkommastelle; `null` = nicht gemessen, nie 0), `sweeps`, `duration_exp`, `network`, `task_id`, `offline_ms`, `z2m_restored`.

**Empfehlung** (`recommendation`): `state` = `insufficient`, solange weniger als `recommend_min_scans` Scans oder weniger als `recommend_min_windows` Tageszeitfenster (`day_windows` gleich lange Fenster) vorliegen; sonst `available` mit `channels` (bis zu drei: niedrigster Höchstwert über alle Scans, dann Mittelwert; Kanäle, die in einem Scan fehlen, zählen nicht) und `basis {from, to, method}`. Immer dabei: `scans`, `required_scans`, `windows`, `required_windows`, `automatic_change: false`.

**Einstellungen** (Abschnitt `energy_scan` des Konfigurationsmodells; HA `azd.settings`):

| Feld | Standard | Bereich | Wirkung |
|---|---|---|---|
| `max_scans` | 50 | 5–500 | gespeicherte Scans je Instanz; beim nächsten fällt der älteste unbenannte weg; sind alle älteren benannt, bleibt der neue trotzdem (N+1, `over_limit`), und bis ein Scan gelöscht oder sein Name entfernt ist, startet kein weiterer |
| `recommend_min_scans` | 3 | 2–50 | Scans für eine Empfehlung |
| `recommend_min_windows` | 2 | 1–24 | verschiedene Tageszeitfenster für eine Empfehlung |
| `day_windows` | 4 | 1–24, teilt 24 | Fenster je Tag (4 = je 6 h) |
| `stop_timeout_s`, `radio_timeout_s`, `restart_timeout_s` | 30, 120, 120 | 5–300, 10–600, 10–900 | Wartezeiten auf Stop, Coordinator, Neustart |
| `duration_exp`, `sweeps` | 4, 3 | 0–5, 1–10 | Messdauer je Kanal (Exponent nach Zigbee) und Durchläufe |
| `instances` | `{}` | – | Einrichtung je Instanz (siehe oben) |

**Hinweis bei Problemen** (`attention`): `{code, error, manual_steps, service, since}` mit `code` = `restart_failed` (Zigbee2MQTT kam nicht zurück) oder `waiting_for_access` (nach einem Neustart fehlt der Weg, z. B. Supervisor noch nicht bereit). Meldet Zigbee2MQTT danach `online` (auch nach einem Start von Hand), verschwindet der Hinweis.

**Journal und Wiederanlauf**: `azd-energy-scan.json` neben der Datenbank (HA `/config/azd/`) hält Installationskennung, Scans, offene Eingriffe und die letzte Unterbrechungsdauer; atomar geschrieben, eine unlesbare Datei wird als `.broken` beiseitegelegt. Ist beim Start ein Eingriff offen (Absturz, HA-Neustart, Neuladen des Eintrags), startet AZD Zigbee2MQTT wieder, sobald der Weg bereitsteht – außer es war vorher schon gestoppt. Ohne Datenbankpfad (Replay, Tests) bleibt alles im Arbeitsspeicher (`persistent: false`).

**Marker**: Während des Eingriffs steht retained `<base_topic>/bridge/azd/operation` `{installation, operation, task_id, since, expires_at}` am Broker. Eine andere AZD-Installation startet solange keinen Scan an diesem Netz; ein abgelaufener Marker blockiert nicht, und die Installation, die ihn setzte, räumt ihn beim nächsten Start weg. Einschränkung: Installationen an verschiedenen Brokern oder ohne diesen Marker (z. B. ältere AZD-Versionen) sieht AZD nicht.

**Ereignis:** Nach dem Eingriff speichert AZD ein Diagnoseereignis `planned_interruption` (`details {operation, task_id, from, to, duration_ms, restored, recovered}`), kein Ausfall und keine Netzstörung; es wird nicht exportiert.

**Push:** `energy_scan_changed` `{instance_id}` bei neuem, umbenanntem oder gelöschtem Scan, Start und Ende, neuer Bridge-Information und geänderter Einrichtung; dazu `task_changed` für die Aufgabe.

## Infrastruktur und Coordinator

**Was:** Regeln für Probleme der Infrastruktur statt einzelner Geräte, die Eigendiagnose je Instanz und des Cores, der Weg von Funk bis Home Assistant und die Coordinator-Angaben ([`infrastructure/`](../core/src/azd_core/infrastructure/)). **Warum:** Ein hängender Coordinator, ein Massenausfall oder eine gestörte Erfassung dürfen nicht als viele Geräteausfälle erscheinen. Schwellen, Ereignisse und Bewertung während einer Störung: [DATENMODELL.md](DATENMODELL.de.md#infrastruktur). AZD sendet dafür nichts von sich aus; nur die beiden Prüfungen unten senden auf Anforderung eine Anfrage an Zigbee2MQTT.

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `infrastructure/path` | `query` | `read` | `none` | `instance_id` | `{instance_id, generated_at, window_ms, segments, flags, flag_values, flag_reference, incidents}`, siehe unten |
| `coordinator/info` | `query` | `read` | `none` | `instance_id` | Netz- und Coordinator-Angaben aus `bridge/info`, siehe unten; fehlende Angaben sind `null` (Oberfläche: „unbekannt“) |
| `bridge/health` | `query` | `write` | `none` | `instance_id` | `{instance_id, received_at, stale, stale_after_ms, health}`; `health` = Positivliste von `bridge/health` (`healthy`, `process {uptime_s, memory_percent}`, `os {load_average, memory_percent}`, `mqtt {connected, queued, received, published}`, `devices` je IEEE `{messages, messages_per_sec, leave_count, network_address_changes}`) oder `null`. `write`, weil die Rohzähler an IEEE gebunden sind; `stale`, wenn Zigbee2MQTT es länger als `health_stale_min` nicht erneuert hat |
| `coordinator/check/result` | `query` | `read` | `none` | `instance_id` | letztes Ergebnis von `coordinator/check` oder `null` |
| `infrastructure/settings` | `query` | `read` | `none` | – | `{settings, effective, fields}` wie `diagnostics/engine`; `fields` je Schwelle `{kind, default, min, max, unit, origin, origin_note}` |
| `infrastructure/settings/update` | `action` | `write` | `none` | `settings` (Objekt; `null` = Standard) | wie `infrastructure/settings`; gespeichert unter `diagnostics.infrastructure` mit den Profilen |
| `bridge/health_check` | `action` | `write` | `passive` | `instance_id` | `{reachable, healthy, reason, error, elapsed_ms, timeout_s, checked_at}`. Ohne Antwort innerhalb `health_check_timeout_s` gilt die Bridge als nicht erreichbar (`reachable: false`, `reason: "no_answer"`), unabhängig von `healthy`; dann folgt ein Ereignis `test_failed` |
| `coordinator/check` | `action` | `write` | `active` | `instance_id` | startet die Aufgabe `coordinator_check` (`task/get`); Fortschritt in Sekunden gegen die gemessenen 43 s (`estimated`), Frist `coordinator_check_timeout_s`. Ergebnis: `healthy` (leere Liste), `missing_routers` (`[{ieee, name}]`), `timeout`, `read_failed` oder `unavailable` (Zigbee2MQTT während der Prüfung weg; Aufgabe `failed`, `missing_routers: null`, nie eine leere Erfolgsmeldung), bei Fehlschlag Ereignis `test_failed` |

Fehler: `invalid_request` ohne gültige `instance_id`, bei unbekannter oder ungültiger Schwelle; `not_found` bei unbekannter Instanz; `forbidden` ohne `write`; `unavailable` bei den beiden Prüfungen im Replay, ohne Verbindung oder mit Zigbee2MQTT offline, bei `coordinator/check` auch, wenn die Aufgabe nicht starten darf.

**`segments[]`** in Wegreihenfolge, je `{segment, state, reason, n, p50, p95, provenance, method, observed_at, oldest_at, window_ms}`: `radio` (gemessen, Zeitgeber der Anfrage im Sammler), `coordinator_queue` (gemessen, Warteschlange), `z2m` (gemessen, Verarbeitung bis zur Veröffentlichung), `mqtt` (geschätzt: Empfang minus Sendezeit des Pakets, abzüglich des kleinsten Werts der letzten Stunde), `azd` (gemessen, Verarbeitung im Core), `ha` (`not_measured`). `state`: `ok`, `no_data`, `not_measured` oder `disturbed` mit `reason` (`mqtt_disconnected`, `z2m_offline`). Fenster: `flags_window_min`. Gespeichert sind höchstens 60 min, unter hoher Last mindestens 20 min (Stichprobe mit Kleinst- und Größtwert je Minute); `oldest_at` ist der älteste noch vorhandene Wert, also der tatsächliche Beginn der Abdeckung, wenn er nach dem Fensteranfang liegt.

**`flags`**: `bridge_late`, `bridge_busy`, `mqtt_slow`; sie betreffen das ganze Netz, nie ein Gerät. `flag_values` nennt die verglichenen Werte, die Verzögerung der Ereignisschleife (`loop_lag`) und die MQTT-Laufzeit sind geschätzt (`estimated: true`). `flag_reference` = Schwellen.

**`incidents[]`**: offene Infrastrukturprobleme `{kind, type, certainty, since, correlation_id, devices, details}`; `kind` = `capture_disturbed`, `z2m_offline`, `coordinator_unresponsive`, `mass_outage`, `host_transport`.

**`coordinator/info`**: `received_at`, `z2m_version`, `herdsman_version`, `coordinator {type, ieee, firmware_revision, firmware_release, product, transport_rev, ezsp_version}`, `network {channel, pan_id, extended_pan_id}`, `mode {adapter, connection}` (`serial`, `tcp` oder `null`), `zerostack` (`confirmed` oder `not_zerostack` nach der Prüfung `zerostack/check`, sonst nur ein Hinweis: `suspected` aus `majorrel` unter 2 (TIs Z-Stack meldet 2.6 oder 2.7, ZeroStack eigene 1.x) oder dem Typtext, sonst `null`), `zerostack_telemetry` (wie `zerostack/status`, siehe [ZeroStack](#zerostack-coordinator-telemetrie)), `bridge_state`, `state {state, reason, type, firmware_revision, last_frame_at}` (`ok` = Funkverkehr beobachtet, `unresponsive`, `unknown`; `last_frame_at` = Zeit des letzten Funk-Frames oder `null`), `health {received_at, stale, stale_after_ms}`, `health_check`, `coordinator_check`, `host_card` (siehe unten). Gelesen wird nur diese Positivliste: der Netzwerkschlüssel (`config.advanced.network_key`) und Port oder Adresse des Adapters werden nie gelesen und erscheinen weder in API, Log noch Export.

**`host_card`** (nur HA): Coordinator-Board aus HA-Entitäten, `{state, reason, values}`. `state`: `unsupported` (Laufzeit ohne solche Entitäten, etwa Replay; `reason: "platform"`), `not_configured` (keine Entität zugeordnet), `unavailable` (`reason: "read_failed"`) oder `available`. `values[]` in fester Reihenfolge, je `{role, name, kind, value, unit, available, provenance: "host_entity", observed_at}`; `role` = `connection_mode`, `uptime` (`kind: "duration"`, Sekunden), `firmware`, `firmware_update` (`kind: "update"`, `value {available, installed, latest}`), `board_temperature` (`kind: "number"`, Einheit °C, °F oder K); ein `binary_sensor` (nur `connection_mode`) hat `kind: "binary"`, `value` `true`/`false` und zusätzlich `device_class`, die Oberfläche zeigt ihn übersetzt (bei `connectivity` „verbunden“/„getrennt“), nie `on`/`off`. Ohne verwertbaren Zustand ist `value` `null` und `available` `false`, nie 0. Die Zuordnung erfolgt in den Optionen des Integrationseintrags (Gerät wählen, AZD schlägt Entitäten anhand ihrer Metadaten vor, keine festen Entitäts-IDs) und wird mit der ID der Entitätsregistrierung gespeichert, sodass eine Umbenennung der Entität sie nicht bricht (früher gespeicherte Entitäts-IDs werden beim Laden umgestellt); zuordenbar sind nur `sensor`, `binary_sensor` und `update`, nie Schalter. Die Board-Temperatur wird nie vorgeschlagen, sie erscheint nur nach ausdrücklicher Auswahl. Gelesen werden nur Zustand, Anzeigename der Entität (`name`), Einheit, Geräteklasse und bei `update` `installed_version`/`latest_version`; eine Änderung anderer Attribute löst kein `infrastructure_updated` aus. Ändert sich eine zugeordnete Entität, folgt `infrastructure_updated`.

**Push:** `infrastructure_updated {instance_id, at}` nach jeder Änderung von Störungen, Hinweisen oder Prüfergebnissen und bei jedem neuen `bridge/health`; die Ereignisse selbst kommen wie alle über `diagnostic_event`.

## ZeroStack: Coordinator-Telemetrie

**Was:** Zusätzliche Messwerte direkt aus einem Coordinator mit ZeroStack-Firmware (Z-Stack mit Erweiterungen, Herkunft siehe [NOTICE](../NOTICE)): Wiederholungen und Signal beim ersten Funksprung je Gerät (erweitertes `AF_DATA_CONFIRM`), die Gerätetabelle des Coordinators und verworfene Duplikate ([`zerostack/`](../core/src/azd_core/zerostack/)). **Warum:** Diese Werte sieht nur der Coordinator selbst. **Opt-in:** Ohne Klick sendet AZD nichts Neues an den Coordinator. Die Prüfung ist ein einzelner `SYS_PING` über die Warteschlange von zigbee-herdsman, wie beim Start von Zigbee2MQTT; die Telemetrie ist standardmäßig aus. Beides ist seriell, ohne Funkverkehr (Wirkung `passive`).

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `zerostack/status` | `query` | `read` | `none` | `instance_id` | `{instance_id, state, reason, detected, checked_at, check_error, wanted, topo_interval, can_check, dup_overflow, period_ms, have, features, nodes, topo_at, topo_n, topo_off, dup_off, topo_error, dup_error, topo_fails, dup_fails, topo_retry_at, dup_retry_at}`, siehe unten |
| `zerostack/check` | `action` | `write` | `passive` | `instance_id` | bittet den Sammler um eine Prüfung (`SYS_PING`, Bit `MT_CAP_ZS`) und wartet bis 10 s auf die Antwort; wie `zerostack/status` plus `answered` (`false`: keine Antwort, der Zustand folgt mit dem nächsten Batch). Eine zweite Prüfung innerhalb von 10 s lehnt der Core mit `unavailable` ab (der Sammler würde sie ebenfalls übergehen) |
| `zerostack/settings/update` | `action` | `write` | `passive` | `instance_id`, `telemetry` (bool), optional `topo_interval` (60–3600 s, Standard 300) | speichert den Wunsch und sendet ihn an den Sammler; wartet bis 10 s auf einen festen Zustand; wie `zerostack/check` |
| `zerostack/history` | `query` | `read` | `none` | `instance_id`, `period` (`1h`, `24h` Standard, `7d`, `14d`), optional `ieee` | gespeicherter Verlauf der Telemetrie, siehe unten |
| `zerostack/devices` | `query` | `read` | `none` | `instance_id`, optional `ieee` | `{instance_id, source: "coordinator_zerostack", state, topo, topo_fresh, devices, period_ms}`; `devices` je IEEE, siehe unten. `topo_fresh` ist `true`, solange die Telemetrie an ist, das Lesen der Gerätetabelle nicht abgeschaltet ist und die neueste Tabelle höchstens zwei Leseabstände plus 1 min alt ist (Uhr des Core). Nur dann zeigt die Oberfläche den RSSI neben dem LQI |

Fehler: `invalid_request` ohne gültige `instance_id`, bei `telemetry` kein bool oder `topo_interval` außerhalb 60–3600; `forbidden` ohne `write`; `unavailable` im Replay, ohne Verbindung, mit Zigbee2MQTT offline, ohne prüfbaren Sammler (`can_check: false`) und beim Einschalten ohne bestätigtes ZeroStack (`detected` ≠ `yes`). Bei einem Fehler bleibt der gespeicherte Wunsch unverändert: Der Core sendet zuerst und speichert danach.

**`state`**: `unavailable` mit `reason` (`no_collector`, `waiting` = Sammler meldet sich noch nicht, `collector_outdated` = Sammler ohne ZeroStack-Meldungen seit 6 min, bitte aktualisieren, `not_zstack` = kein Z-Stack-Adapter, `not_zerostack` = geprüft, ohne ZeroStack), `not_checked`, `off`, `starting`, `on`, `unsupported` (Coordinator kennt die Abfrage nicht), `refused` (Coordinator gewährte unerwartete Bits; AZD setzt sie zurück, bleibt bis zum Neustart des Sammlers aus und schaltet den gespeicherten Wunsch aus, damit sich der Notfall nicht bei jedem Neustart wiederholt) oder `error` (keine oder ungültige Antwort, auch bei kurz geschlossener serieller Verbindung; der Sammler versucht es bis zu dreimal im Abstand von 5 min erneut). `detected`: `unknown`, `yes`, `no`, `unavailable`; das Ergebnis der Prüfung wird gespeichert. `have` = gewährte Bits (nur `0x02`, `0x08`, `0x20`; nie Mux oder `EXT_INCOMING`), `topo_off`/`dup_off` = Lesen der Gerätetabelle bzw. der Duplikatzähler nach drei Fehlern in Folge pausiert; mit `topo_retry_at`/`dup_retry_at` (Sammler mit Wiederholung) versucht der Sammler es dann erneut, mit wachsendem Abstand (zweifaches Leseintervall, dann doppelt so lang, höchstens 1 h), ohne (älterer Sammler) bleibt der Teil bis zum Neustart von Zigbee2MQTT aus. `topo_error`/`dup_error` = Grund des letzten Fehlschlags (`timeout` = keine Antwort in 2 s, `slow_answer` = Antwort kam nach der Frist, `status_0xNN` = Coordinator meldet einen Status ungleich 0, `malformed` = unerwartete Länge oder Form, `cursor` = Seitenfolge geht nicht vorwärts, `pages` = mehr als 64 Seiten), fehlt nach einem gelungenen Lesen; `topo_fails`/`dup_fails` = Fehlschläge in Folge. `dup_overflow` = übergelaufene Duplikatzähler in `period_ms`.

**Wiederherstellung:** Der Wunsch liegt in `azd-zerostack.json` im Datenordner. Meldet ein neu gestarteter Sammler einen anderen Zustand, sendet der Core den Wunsch erneut, höchstens alle 30 s, nie im Replay. Ausschalten, Stopp und ein Sammler-Update senden `want = 0`.

**`devices[ieee]`**: `{source: "coordinator_zerostack", link, topo, dup, direct, notes, period_ms}`. `link {n, sent, fail, noack, aps, retried, retried_pct, rssi {n, mean, min, last}}` = erster Funksprung der Sendungen an das Gerät (Gruppen ausgenommen); `topo {last_hop, rssi, lqi, hops, hops_kind, age_s, at}` = Sicht des Coordinators zum Lesezeitpunkt (`last_hop: "self"` = direkt), nie mit gemessenen Sprüngen vermischt; `dup {aps, nwk}`. `notes` sind Hinweise, keine Bewertung (die Diagnosestufen ändern sich nicht), mit den Grenzen des Vorgängerprojekts: `link_retries` (direktes Gerät, ab 10 Sendungen ≥ 30 % wiederholt), `weak_signal` (direktes Gerät, RSSI der Gerätetabelle ≤ −85 dBm oder LQI < 55). „Direkt“ heißt `last_hop: "self"` in der Gerätetabelle; ohne Tabelle (Bit `0x08` nicht gewährt oder abgeschaltet) entfallen diese beiden Hinweise, `dup_repeats` (≥ 30 Duplikate). Diese Live-Sicht liegt im Speicher, 24 h (`period_ms`); den gespeicherten Verlauf liefert `zerostack/history`.

**`zerostack/history`**: `{instance_id, period, start, end, resolution_ms, ieee, source: "coordinator_zerostack", complete, purged_before, buckets, summary, instance}`, ohne `ieee` zusätzlich `devices` und `device_count`. Auflösung: 5 min bei `1h` und `24h`, 1 h bei `7d` und `14d`; `start` ist auf die Auflösung abgerundet, `end` ist jetzt. `buckets` nur mit Daten, je `{t, n, sent, fail, noack, aps, retried, mac [0, 1, 2, ≥3 MAC-Wiederholungen], retried_pct, noack_pct, rssi_mean, rssi_min, dup_aps, dup_nwk, topo_n, topo_rssi_mean, topo_rssi_min, topo_lqi_mean, topo_direct_pct}` (ohne `ieee` über alle Geräte summiert, dazu `dup_overflow`; mit `ieee` dazu `last_hop` der neuesten Gerätetabelle im Abschnitt). `rssi_*` = RSSI der Bestätigungen beim ersten Funksprung, `topo_*` = Gerätetabelle des Coordinators (`topo_n` Lesungen, `topo_direct_pct` Anteil mit `last_hop: "self"`); Anteile und Mittel `null`, wenn nichts gezählt wurde. `summary` = dieselben Werte über den ganzen Zeitraum. `instance {dup_overflow, topo_reads, topo_entries_max, dropped}`; `dropped` = Werte im Zeitraum, die der Speicher nicht behalten konnte (Puffer voll, Schreibfehler), also eine Lücke. `devices` = höchstens 10 Geräte mit mindestens 10 Sendungen, absteigend nach `retried_pct`, dann `noack_pct`. `complete: false`, wenn vor `start` gelöscht wurde (`purged_before`, Aufbewahrung oder Größengrenze) oder `instance.dropped` größer 0 ist. `period` muss einer der vier Texte sein, sonst `invalid_request`. Offene, noch nicht geschriebene 5-Minuten-Abschnitte sind enthalten. Bei `7d` und `14d` ohne `ieee` kommen abgeschlossene Stunden aus den gespeicherten Stundensummen (gleiches Ergebnis, rund zehnmal schneller). Die Oberfläche liest den Verlauf nach einer neuen Bewertung (`diagnosis_updated`) höchstens alle 5 min neu. Speicherung und Grenzen: [DATENMODELL.md](DATENMODELL.de.md#zerostack-verlauf).

**Sammlerkanal:** `<base>/bridge/azd/config` (nicht gehalten), siehe [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.de.md#zerostack).

## Firmware-Vergleich

**Was:** AZD erkennt einen Wechsel der Coordinator-Firmware im Bridge-Spiegel (`bridge/info`: `coordinator.type`, `revision`, `release`) und vergleicht zwei gleich lange Zeiträume vor und nach dem Wechsel ([`firmware/`](../core/src/azd_core/firmware/)). **Warum:** Nach einem Update soll belegbar sein, ob das Netz besser oder schlechter läuft. Beide Befehle lesen nur gespeicherte Daten (Kennzahlen, Ereignisse, ZeroStack-Verlauf); es wird nichts an Zigbee2MQTT oder den Coordinator gesendet, also kein Funkverkehr. Herstellerunabhängig: Was ein Adapter nicht liefert, heißt `not_available`.

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `firmware/history` | `query` | `read` | `none` | `instance_id` | `{instance_id, current, since, changes}`: `current {type, revision, release}` = zuletzt bekannte Firmware (`null`, solange noch kein `bridge/info` mit Revision oder Release kam), `since` = seit wann sie gilt, `changes` = erkannte Wechsel, neueste zuerst, höchstens 50, je `{at, from, to, event_id}` (`from`/`to` wie `current`, `event_id` = Ereignis `firmware_changed`) |
| `firmware/compare` | `query` | `read` | `none` | `instance_id`, `before_from`, `after_from` (UTC ms), `span_ms` (1 h bis 14 Tage) | Vergleich der Zeiträume `[before_from, before_from + span_ms)` und `[after_from, after_from + span_ms)`, siehe unten |

Fehler: `invalid_request`, wenn der Zeitraum davor nicht vor dem danach endet, der Zeitraum danach nicht in der Vergangenheit beginnt oder `span_ms` außerhalb liegt; `unavailable`, solange der Speicher noch öffnet.

**Erkennung:** Ein Wechsel liegt vor, wenn ein Feld, das in beiden Versionen bekannt ist, sich ändert; ein nur fehlendes Feld (älteres Zigbee2MQTT ohne Release) ist keiner. Die zuerst gesehene Firmware wird nur gemerkt. Der letzte Stand liegt in `azd-firmware.json` im Datenordner; ein Neustart von AZD wiederholt kein Ereignis, und ein Update, das während eines Stopps von AZD eingespielt wurde, wird beim ersten `bridge/info` nach dem Start erkannt. Ein Ereignis, das vor einem Stopp nicht mehr gespeichert wurde, folgt beim nächsten Start mit derselben `id`.

**`firmware/compare`**: `{instance_id, span_ms, at, change, before, after, limits, figures, counts}`. `change` = neuester erkannter Wechsel zwischen den Zeiträumen (wie in `changes`) oder `null`. `before`/`after` = `{from, to, until, coverage_pct, recorded_ms, complete, gaps}`: `until` = Ende, höchstens jetzt (ein noch laufender Zeitraum endet jetzt, die Raten gelten für die erfasste Zeit), `coverage_pct` = Anteil des Zeitraums mit Aufzeichnung (Intervalle, in denen AZD irgendeine Beobachtung der Instanz hat), `recorded_ms` = erfasste Zeit, Bezugsgröße der Tagesraten. `limits {min_coverage_pct, min_requests, min_sent, min_events, threshold_pct}` = die festen Grenzen unten. `figures` = Liste in fester Reihenfolge, je `{key, unit, better: "lower", before, after, diff, diff_pct, verdict}`; `before`/`after` je `{state, reason, value, n, count}` mit `state` `ok`, `insufficient_data`, `no_data` oder `not_available` (`value` nur bei `ok`), `diff` = danach minus davor, `diff_pct` relativ zu davor (`null` bei 0), `verdict` `better`, `worse`, `unchanged`, `insufficient_data` oder `not_available`. `counts` = Anzahl je `verdict`. Kennzahlen und Regeln: [DATENMODELL.md](DATENMODELL.de.md#firmware-vergleich).

## Home Assistant: Entitäten, Aktionen und Ereignisse

**Was:** Diagnosewerte als HA-Entitäten, Aktionen für Automationen, Diagnoseereignisse auf dem HA-Ereignisbus, gefilterte und zusammengefasste Benachrichtigungen und Reparaturen-Hinweise. **Warum:** Diagnoseergebnisse sollen in Automationen nutzbar sein, ohne hunderte unnötige Entitäten. Bedienung: [INSTALLATION_HA.md](INSTALLATION_HA.de.md#entitäten-aktionen-und-benachrichtigungen). Nur HA (plattformspezifisch); die Logik liegt im Core unter [`automation/`](../core/src/azd_core/automation/), der HA-Adapter liefert nur aus.

- **Werte** (`automation/values.py`): `network_values(core, instance_id, keys)` und `device_values(core, instance_id, ieees, keys)` lesen ausschließlich über bestehende Lesebefehle (`stats/summary`, `diagnostics/evaluate`, `routing/routers`) mit Leserecht; berechnet wird nur, was eine aktivierte Entität braucht. Jeder Wert: `{value, state, reason, unit, period, provenance, start, end, observed_at, attributes}`; fehlt er, ist `value` `null` mit `state` ≠ `ok` und `reason`. Netzwerte: `network_state`, `coordinator`, `conspicuous_devices`, `response_time`, `unanswered_requests`, `retry_rate`, `bottleneck_routers`, `devices_total`, `devices_online`, `devices_offline`, `devices_unknown`, `devices_missing`, `devices_excluded`, `network_problem`, `communication_failure`; Gerätewerte: `category`, `response_time`, `unanswered_requests`, `router_uses`. Definitionen: [DATENMODELL.md](DATENMODELL.de.md#entitätswerte).
- **Aktionen** `azd.test_device`, `azd.test_network`, `azd.evaluate`, `azd.export` rufen `test/device/start`, `test/network/start`, `diagnostics/evaluate` bzw. `export/create` (`gzip_base64`) mit dem Recht des Aufrufers auf: Benutzer nach ihrer Rolle (Administrator = `write`), Automationen und Skripte ohne auslösenden Benutzer mit `write`. `forbidden` wird zu `Unauthorized`, `invalid_request`/`not_found` zu einem Eingabefehler, alles andere zu einem Ausführungsfehler, jeweils mit Befehl, Code und Text. Störende Befehle gibt es nicht als Aktion. `azd.export` legt bei jedem Aufruf eine neue Datei an und löscht keine alte: Eine Höchstzahl mit Löschen setzt eine zentrale, getestete Löschfunktion in der Integration voraus, die es noch nicht gibt (`scripts/safe_delete.py` gilt nur für Entwicklerskripte im Repository). Die ersten Entitätswerte liest die Integration sofort nach der Einrichtung; ist die Datenbank dann noch nicht offen, liest sie sie gleich nach dem Öffnen erneut (nicht erst nach dem Intervall von 5 min).
- **Verschwundene Geräte:** Die Aktion `azd.confirm_missing` ruft diesen Befehl auf:

| Name | Art | Recht | Wirkung | Parameter | Ergebnis |
|---|---|---|---|---|---|
| `availability/confirm_missing` | `action` | `write` | `none` | `instance_id` (Pflicht), optional `ieee` | `{instance_id, devices: [{ieee, name}]}`: im Inventar fehlende Geräte, die AZD vergisst ([DATENMODELL.md](DATENMODELL.de.md#ausfälle)); ohne `ieee` alle. `not_found`, wenn das Gerät nicht verschwunden ist |

- **Ereignisbus:** `azd_event` = `DiagnosticEvent.to_dict()` + `config_entry_id`, `instance_name` für jedes gespeicherte Ereignis; `azd_notification` = `Notification.to_dict()` (`instance_id`, `type`, `severity`, `key`, `correlation_id`, `first_at`, `last_at`, `sent_at`, `count`, `devices` (höchstens 50), `summaries` (höchstens 10), `event_ids` (höchstens 50), `types`, `correlation_ids`) + `device_names`, `config_entry_id`, `instance_name`. `summaries` sind die englischen Texte des Core; die Benachrichtigung in Home Assistant formuliert Titel, Kopf und Ereignisse aus Typ und Details in der Sprache von Home Assistant (Deutsch oder Englisch, [`notification_texts.py`](../custom_components/azd/notification_texts.py)); unbekannte Typen behalten den Core-Text.
- **Benachrichtigungen** (`automation/notifications.py`, `Notifier`): Filter nach Typ und Mindestkategorie (`event_severity`: `rating_changed` nach `to_level`; Massenausfall, Infrastrukturproblem und Coordinator-Verbindung `critical`, Ende eines Problems `info`; Kommunikation unterbrochen, Coordinator-Neustart, Stack-Status, Test fehlgeschlagen, Kopplung gescheitert, Host-Transport `warning`; alles andere `info`). Gruppen: gleiche `correlation_id`, sonst gleicher Typ; eine Gruppe wird nach `window_s` gesendet, je Typ höchstens eine Meldung in `cooldown_min` (15 min), Späteres wartet gesammelt. Fällige Gruppen gleichen Typs werden zu einer Meldung zusammengeführt (`merged`, alle Gruppen in `correlation_ids`). In einer schon gemeldeten Korrelationsgruppe zählen Ereignisse eines gemeldeten Typs und Problemenden nur (`late_correlated`); ein neuer Typ in derselben Gruppe ergibt eine Folgemeldung. Höchstens `MAX_GROUPS` = 200 Gruppen warten; weitere zählen in `dropped`. Einstellungen `NotificationSettings` (`enabled`, `types`, `min_severity`, `cooldown_min` 0–1440, `window_s` 0–3600), geprüft mit `parse_notification_settings`; in HA in den Optionen des Eintrags. Die Ruhezeit übersteht Neustarts: `Notifier.sent_times()` liefert je Typ den letzten Versand, `restore_sent_times(data, now)` übernimmt ihn wieder (unbekannte Typen, Zeiten in der Zukunft und solche älter als die längste Ruhezeit von 1440 min fallen weg). Der HA-Adapter hält die Zeiten je Eintrag in `.storage/azd.notifications` (`notification_store.py`), geschrieben nur nach einer gesendeten Meldung und 30 s verzögert; ein gelöschter Eintrag verliert seine Zeiten.
