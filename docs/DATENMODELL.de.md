# Internes Datenmodell v1

[English](DATENMODELL.md) | **Deutsch**

Beschreibt den implementierten Stand von [`azd_core.model`](../core/src/azd_core/model/__init__.py) und [`azd_core.config`](../core/src/azd_core/config.py). Bezeichner sind englisch, wie im Code.

## Grundlagen

| Thema | Festlegung | Quelle |
|---|---|---|
| Schemaversion Datenmodell | `SCHEMA_VERSION = 1`; bei inkompatibler Änderung erhöhen und Migration ergänzen | [`common.py`](../core/src/azd_core/model/common.py) |
| Schemaversion Konfiguration | `CONFIG_SCHEMA_VERSION = 1`; gleiche Regel | [`config.py`](../core/src/azd_core/config.py) |
| Zeitstempel | `EpochMs`: ganze Zahl, UTC-Millisekunden seit Unix-Epoche, `>= 0`; `bool` und Gleitkommazahlen werden abgelehnt (`validate_epoch_ms`) | [`common.py`](../core/src/azd_core/model/common.py) |
| Monotone Zeit | Nur über den Port `Clock.monotonic_ms()` (Gleitkomma-ms) zum Messen von Dauern; wird im Datenmodell nicht gespeichert | [`ports.py`](../core/src/azd_core/ports.py) |
| Instanz-ID | UUID-Text; neu erzeugt als UUID4 (`new_instance_id`). `validate_instance_id` akzeptiert jede von `uuid.UUID` lesbare Form und speichert die kanonische Schreibweise (klein, mit Bindestrichen) | [`common.py`](../core/src/azd_core/model/common.py) |
| IEEE-Adresse | `normalize_ieee`: 16 Hex-Ziffern, optional mit `0x`/`0X`, Leerraum am Rand wird entfernt; Ergebnis immer `0x` + 16 Kleinbuchstaben-Hex | [`common.py`](../core/src/azd_core/model/common.py) |
| Netzwerkadresse (NWK) | `validate_nwk`: Ganzzahl `0..0xFFFF`, kein `bool` | [`common.py`](../core/src/azd_core/model/common.py) |
| Fehler | Verstöße lösen `ModelError` (Unterklasse von `ValueError`) aus | [`common.py`](../core/src/azd_core/model/common.py) |

## Geräteidentität

### `DeviceKey`

| Feld | Typ | Regel |
|---|---|---|
| `instance_id` | `str` | geprüft und kanonisiert mit `validate_instance_id` |
| `ieee` | `str` | normalisiert mit `normalize_ieee` |

- Stabile Identität ist `(instance_id, ieee)`; gleiche IEEE in zwei Instanzen ergibt zwei Geräte.
- Name und NWK-Adresse sind veränderliche Attribute, nicht Teil der Identität.
- `to_dict()` → `{"instance_id": …, "ieee": …}`; `from_dict()` baut daraus wieder einen `DeviceKey`.

### Adresszeitleiste (`IdentityRegistry`)

Jedes Gerät hat eine Liste von `AddressAssignment(nwk, valid_from, valid_to)`. `valid_to = None` heißt „noch gültig“. Gültigkeit: `valid_from <= t < valid_to` (Ende exklusiv, `covers`).

`observe_address(key, nwk, at)` liefert:

| Ergebnis | Bedingung | Wirkung |
|---|---|---|
| `new` | Gerät hat noch keine Adresse | neue offene Zuordnung ab `at` |
| `unchanged` | gleiche `nwk` wie aktuelle Zuordnung, `at` nicht älter | keine |
| `changed` | andere `nwk`, `at` nicht älter | aktuelle Zuordnung wird bei `at` geschlossen, neue offen ab `at` |
| `late` | `at` liegt vor `valid_from` der aktuellen Zuordnung | ignoriert; Historie wird nicht umgeschrieben |

Weitere Regeln:

| Funktion | Verhalten |
|---|---|
| Wiederverwendung einer Adresse | Bei `new`/`changed` wird eine offene Zuordnung derselben `nwk` eines **anderen** Geräts derselben Instanz bei `at` geschlossen (nur wenn deren `valid_from <= at`). |
| `resolve(instance_id, nwk, at)` | Gerät, das `nwk` in dieser Instanz zum Zeitpunkt `at` hielt, sonst `None`. Andere Instanzen werden nie gefunden. |
| `address_at(key, at)` | Adresse des Geräts zum Zeitpunkt `at` oder `None`. |
| `history(key)` | Zeitleiste, älteste zuerst; unbekanntes Gerät → `ModelError`. |
| `ensure(key)` | Gerät ohne Adresse registrieren. |
| `set_name` / `name` | aktueller Anzeigename; Identität und Historie bleiben unberührt. |
| `devices(instance_id=None)` | bekannte Geräte, sortiert nach `(instance_id, ieee)`. |

Die Registry arbeitet im Speicher und merkt sich geänderte Geräte (`take_changed`). Die Laufzeit übergibt deren Stand (`snapshot` → `DeviceSnapshot(key, name, addresses)`) nach jeder Nachricht an den Speicher und lädt beim Start alle gespeicherten Geräte zurück (`restore`, ohne erneute Änderungsmeldung). Name und Adresszeitleiste überstehen so Neustarts (siehe [Persistenter Speicher](#persistenter-speicher-azd_corestorage)).

## `Observation`

Ein Wert zu einem Gerät zu einem Zeitpunkt ([`observation.py`](../core/src/azd_core/model/observation.py)).

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `device` | `DeviceKey` | ja | betroffenes Gerät |
| `kind` | `ObservationKind` | ja | was beschrieben wird |
| `at` | `EpochMs` | ja | Zeitpunkt |
| `value` | `int \| float \| str \| None` | – | Wert; `bool` verboten |
| `unit` | `Unit` | ja | Einheit |
| `provenance` | `Provenance` | ja | Herkunft |
| `method` | `str` | ja, nicht leer | Erhebungsmethode (z. B. `coordinator_frame_lqi`) |
| `quality` | `Quality` | nein, Standard `good` | Vertrauenswürdigkeit |
| `unavailable_reason` | `str \| None` | – | Grund für fehlenden Wert |

**Invariante:** Genau eines von `value` und `unavailable_reason` ist gesetzt. Ein fehlender Wert wird nie als `0` gespeichert. `available` ist `True`, wenn `value` gesetzt ist.

### Wertelisten

| Aufzählung | Werte |
|---|---|
| `ObservationKind` | `link_quality`, `signal_strength`, `round_trip_time`, `queue_time`, `retries`, `request_outcome`, `hop_count`, `last_hop`, `route_record`, `send_status`, `confirm_time`, `no_route_confirm_time`, `join_parent`, `report_sequence`, `reports_missed`, `z2m_processing_time` |
| `Provenance` | `measured`, `coordinator`, `derived`, `estimated` |
| `Quality` | `good`, `limited`, `unreliable` |
| `Unit` | `dBm`, `lqi`, `ms`, `s`, `count`, `%`, `hops`, `raw` (Zigbee-Rohwert oder Bezeichnung) |

Welche Kombinationen der Normalisierer erzeugt, steht in [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.de.md#abbildung-ereignis--observations). `request_outcome` kann neben den Werten des Sammler-Vertrags `coordinator_timeout` tragen (der Coordinator hat die Datenanfrage nicht quittiert; kein Gerätefehler). `send_status` trägt den Wertebereich als Präfix (`zstack:0xcd`, EmberZNet `slstatus:0x0c02`), damit Codes verschiedener Bereiche nie vermischt werden; Ursachengruppen in [`send_status.py`](../core/src/azd_core/model/send_status.py).

## `DiagnosticEvent`

Eintrag der Ereignishistorie einer Instanz ([`events.py`](../core/src/azd_core/model/events.py)).

| Feld | Typ | Standard | Regel |
|---|---|---|---|
| `instance_id` | `str` | – | `validate_instance_id` |
| `type` | `EventType` | – | |
| `at` | `EpochMs` | – | `validate_epoch_ms` |
| `certainty` | `Certainty` | – | |
| `summary` | `str` | – | nicht leer |
| `devices` | `tuple[str, ...]` | `()` | jede IEEE wird normalisiert |
| `details` | `Mapping[str, str \| int \| float \| bool \| None]` | `{}` | wird als `dict` kopiert; Werttypen nur per Typannotation, nicht zur Laufzeit geprüft |
| `correlation_id` | `str \| None` | `None` | |
| `id` | `str` | neue UUID4 | |

| `Certainty` | Bedeutung |
|---|---|
| `observed` | beobachtete Tatsache |
| `suspected` | vermutete Ursache; getrennt von Tatsachen |

| `EventType` | Auslöser (Normalisierer) |
|---|---|
| `data_gap` | fehlende Sammler-Batches |
| `collector_restarted` | neue Sammler-Laufkennung |
| `address_changed` | Gerät wechselt NWK-Adresse |
| `capability_changed` | Fähigkeit neu oder Zustand geändert |
| `coordinator_reset` | Coordinator meldet einen Neustart (`SYS_RESET_IND`, `details.reason`/`reason_name`) |
| `recording_stopped` | Mitschnitt an seiner Dauer- oder Größengrenze gestoppt (`details.reason` `duration`/`size`; [API.md](API.de.md#mitschnitt)) |
| `transport_failure` | EmberZNet: serielle Verbindung zum Coordinator ausgefallen (ASH-`fatalError` oder EZSP-Reset-Anforderung, `details.source`/`status`); nie einem Gerät zugerechnet |
| `stack_status` | EmberZNet: Stack-Status des Coordinators (`details.status` als `SLStatus`, `status_name` z. B. `network_down`) |

| `EventType` | Auslöser (Diagnose-Engine) |
|---|---|
| `rating_changed` | Bewertungsstufe eines Geräts hat sich nach der Hysterese geändert: `details` `from_level`, `to_level` (`normal`, `warning`, `critical`), `category`, `flags`, `facts`, `suspicions` (je kommagetrennte Grundcodes), `period_start`, `period_end`, `hysteresis_evaluations`; `certainty` `observed`, wenn alle stufenbestimmenden Gründe beobachtet sind, sonst `suspected` |
| `pairing_failed` | `device_leave` 12–20 s nach `device_joined`: `details` `joined_at`, `left_after_s`, `pairing_leave_min_s`, `pairing_leave_max_s`; immer `suspected` |

| `EventType` | Auslöser (Energy Scan) |
|---|---|
| `planned_interruption` | AZD hat Zigbee2MQTT für einen Energy Scan gestoppt und der Eingriff ist beendet: `details` `operation` (`energy_scan`), `task_id`, `from`, `to`, `duration_ms`, `restored` (Zigbee2MQTT wieder `online`), `recovered` (erst beim nächsten Start von AZD wiederhergestellt); `certainty` `observed`, `correlation_id` gemeinsam mit `recovery_action`. Geplant, kein Ausfall und keine Netzstörung |
| `recovery_action` | Wiederherstellungsmaßnahme: AZD hat ein selbst gestopptes Zigbee2MQTT wieder gestartet, nach dem Scan (`trigger` `after_scan`) oder beim nächsten Start nach einem unterbrochenen Scan (`after_interrupted_scan`); `details` `action` (`z2m_start`), `operation`, `trigger`, `from` (Start angestoßen), `to`, `restored`; `observed`. Andere Wiederherstellungen gibt es in Version 1 nicht |

| `EventType` | Auslöser (Bridge-Spiegel, [Firmware-Vergleich](#firmware-vergleich)) |
|---|---|
| `firmware_changed` | Die Coordinator-Firmware in `bridge/info` hat gewechselt (Revision, Release oder Typ): `details` `from_type`, `from_revision`, `from_release`, `to_type`, `to_revision`, `to_release` (Texte oder `null`); `observed`, genau ein Ereignis je Wechsel, auch über Neustarts von AZD |

| `EventType` | Auslöser (Infrastruktur, [Infrastruktur](#infrastruktur)) |
|---|---|
| `infrastructure_problem` | Coordinator hängt (`details.kind` `coordinator_unresponsive`) oder Host-/Transportproblem (`host_transport`); `details` `kind`, `phase` (`start`/`end`), `from`, beim Ende `to`, `duration_ms`, dazu die verglichenen Werte; immer `suspected` |
| `mass_outage` | viele Geräte zusammen offline (`kind` `mass_outage`, `offline_together`, `share_pct`, `needed`), `devices` = betroffene Geräte; `observed` |
| `capture_disturbed` | AZDs Erfassung gestört (`cause` `broker_disconnected` oder `no_collector_batch`); kein Geräteausfall; `observed` |
| `communication_interrupted` | Zigbee2MQTT meldet offline (`kind` `z2m_offline`); `observed` |
| `z2m_restarted` | Zigbee2MQTT wieder online nach offline (nicht bei geplantem Eingriff); `observed` |
| `stabilized` | nach einer Störung `stabilization_min` ohne neues Ereignis (`disturbed_from`, `last_disturbance_at`, `stabilization_min`); `observed` |
| `test_failed` | eine angeforderte Prüfung schlug fehl (`test` `health_check`/`coordinator_check`/`e2e_test`, `reason` `no_answer`/`timeout`/`read_failed` bzw. Fehlercode des Tests); `observed`. Ein fehlgeschlagener Ende-zu-Ende-Test geht zusätzlich in die Regel `coordinator_unresponsive` ein |

Zusammenhängende Ereignisse einer Störung tragen dieselbe `correlation_id`. `data_gap` hat zusätzlich die Quellen `mqtt_disconnected`, `transport_queue`, `azd_stopped`, `collector_restart` und `collector_dropped` ([Eigendiagnose](#eigendiagnose)). Alle Ereignistypen stehen mit eigener Positivliste der Details im Export ([EXPORTFORMAT.md](EXPORTFORMAT.de.md)).

Alle vom Normalisierer erzeugten Ereignisse haben `certainty = observed`.

## `Capability` / `CapabilitySet`

[`capabilities.py`](../core/src/azd_core/model/capabilities.py)

| Feld | Typ | Regel |
|---|---|---|
| `name` | `str` | nicht leer |
| `state` | `CapabilityState` | |
| `detected_at` | `EpochMs` | `validate_epoch_ms` |
| `reason` | `str \| None` | optional |

`CapabilityState`: `available`, `limited`, `unsupported`, `unknown`.

| `CapabilitySet` | Verhalten |
|---|---|
| `state(name)` | unbekannter Name → `unknown` |
| `update(cap)` | speichert; `True`, wenn Name neu oder Zustand anders (Grund allein zählt nicht) |
| `all()` | alle Einträge, sortiert nach Name |

`Capability.to_dict()` → `{"name", "state", "detected_at", "reason"}`; es gibt kein `from_dict` und kein `schema_version`-Feld.

**Ereignis `capability_changed`** ([`capability_gate.py`](../core/src/azd_core/ingest/capability_gate.py)): Der aktuelle Zustand steht sofort im `CapabilitySet` (Oberfläche); ein Ereignis entsteht nur nach diesen Regeln. **Warum:** Jeder Start des Cores meldete sonst alle Fähigkeiten neu, und jeder Start von Zigbee2MQTT kurze Zwischenzustände (RSSI „nicht unterstützt“, bis die ZeroStack-Telemetrie nach wenigen Sekunden wieder ausgehandelt ist; letzter Hop „unbekannt“ bis zum ersten Funkrahmen), die endgültig klangen.

| Regel | Verhalten |
|---|---|
| Bezug | der zuletzt als Ereignis veröffentlichte Zustand je Fähigkeit; nach einem Start des Cores aus den gespeicherten Ereignissen (neueste 500 `capability_changed` der Instanz, einmal vor dem ersten Batch) |
| Gleich dem Bezug | kein Ereignis |
| Erste 120 s eines Sammlerlaufs (`START_GRACE_MS`; auch der erste Batch nach einem Start des Cores) | abweichende Zustände werden nur gehalten; danach wird der zuletzt gemeldete veröffentlicht (mit dem Zeitpunkt, seit dem er gilt), außer er ist wieder der Bezug |
| Ohne Bezug (Fähigkeit nie gesehen) | erster bekannter Zustand sofort; `unknown` allein sagt nichts und wird nicht veröffentlicht |
| Danach | jede Änderung sofort |

In Ereignistexten heißt `unknown` „gerade nicht verfügbar“ (die Quelle gibt es, sie ist nur gerade nicht lesbar, etwa die Gerätetabelle eines ZeroStack-Coordinators), im Unterschied zu `unsupported` „nicht unterstützt“.

## Serialisierung

| Klasse | `to_dict` | `from_dict` |
|---|---|---|
| `Observation` | enthält `schema_version`, `device` als Objekt, Enums als Textwerte | prüft `schema_version == 1`, sonst `ModelError`; ungültige Felder/Enum-Werte → `ModelError("invalid observation: …")` |
| `DiagnosticEvent` | enthält `schema_version`, `devices` als Liste | prüft `schema_version == 1`; Fehler → `ModelError("invalid event: …")` |
| `DeviceKey` | `instance_id`, `ieee` | ohne Versionsprüfung |
| `Capability` | ohne `schema_version` | nicht vorhanden |

Beispiel `Observation.to_dict()`:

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

## Verlaufsabfragen

[`history.py`](../core/src/azd_core/model/history.py); gemeinsam für SQLite- und Arbeitsspeicher-Speicher.

| Typ | Inhalt |
|---|---|
| `EventQuery` | Filter `instance_id`, `ieee` (betroffenes Gerät), `types`, `start` (inklusive), `end` (exklusiv), `limit`, `cursor`; alle Bedingungen gelten zusammen |
| `EventPage` | `events` (neueste zuerst) und `next_cursor` (`None` auf der letzten Seite) |
| Cursor | Text `<at>:<id>` des letzten Ereignisses einer Seite. Sortierung `(at, id)` absteigend; die nächste Seite beginnt echt danach. Neu eintreffende Ereignisse verschieben daher keine Folgeseiten (stabil). |
| `StatsQuery` | `instance_id`, `start` (inklusive), `end` (exklusiv, muss nach `start` liegen), optional `ieee`, `kind`, `resolution` (`None` = automatisch), `cursor`, `summary_only` (nur Zusammenfassungen je Reihe, nie `raw`, ohne Seiten; dazu `device_intervals` = Intervalle mit Lebenszeichen je Gerät (siehe `availability`) und `recorded_intervals` = Intervalle mit irgendeiner Beobachtung irgendeines Geräts der Instanz, unabhängig von `ieee`/`kind`; die Datenbank fasst per SQL über dieselben Primärschlüsselbereiche zusammen statt Intervallobjekte zu bauen), `max_slices` (Intervalle aller abgefragten Geräte je Zeitabschnitt summiert, siehe [Statistik-Abfragen](#statistik-abfragen)) |
| `Resolution` | `raw` (Einzelwerte), `5m` (300 000 ms), `1h` (3 600 000 ms) |

## Persistenter Speicher (`azd_core/storage/`)

**Was:** SQLite-Datei mit Beobachtungen, Verdichtungen, Ereignissen und Geräteidentitäten ([`storage/`](../core/src/azd_core/storage/)). **Warum:** Historie und Ereignisverlauf müssen Neustarts überstehen, dürfen nicht unbegrenzt wachsen und den Event-Loop nicht blockieren.

### Betrieb

| Thema | Festlegung |
|---|---|
| Bibliothek | `sqlite3` der Standardbibliothek; keine Laufzeitabhängigkeit |
| Thread-Modell | Ein eigener Worker-Thread (`ThreadPoolExecutor(max_workers=1)`, Name `azd-storage`) besitzt die Verbindung und führt **jeden** Datenbankzugriff aus. Der Event-Loop füllt nur Puffer und wartet asynchron. Laufende Schreibvorgänge werden bei Abbruch des Aufrufers nicht abgebrochen; der abgebrochene Aufrufer wartet, bis der Auftrag im Thread fertig ist. Schreib- und Aufräumschritte laufen unter einer gemeinsamen Sperre. Gemessen (Test, 200 000 Zeilen schreiben und löschen, ca. 4 s Arbeit): Event-Loop-Verzögerung höchstens rund 12 ms. |
| Lebenszyklus | `configure` → `open` (prüft, legt beiseite, migriert, liefert Geräte) → `run` als Hintergrundaufgabe `storage` → `close` (schreibt den Puffer, Checkpoint, schließt). `Core.start` und `Core.stop` steuern das. |
| Öffnen im Hintergrund | `Core.start(wait_for_storage=False)` (HA) öffnet die Datei in der Hintergrundaufgabe `storage`, weil `quick_check` auf langsamen Datenträgern dauern kann. Instanzen verbinden sofort; `Core.ingest` wartet aber, bis die gespeicherten Geräte zurückgeladen sind. Nachrichten stauen sich so in der Warteschlange des Transports (10 000 je Instanz, Überlauf gezählt als `mqtt_queue_dropped` der Diagnose). Was dort verworfen wird, zählt nur der Transport; es erscheint **nicht** als `data_gap` im Verlauf (eine Lückenmeldung dafür gibt es noch nicht). **Warum** warten statt sofort verarbeiten: Sonst entstünden Adresszeitleisten doppelt (live und gespeichert) und Adresswechsel würden falsch gemeldet. Abfragen liefern bis dahin `unavailable` („storage is not ready yet“); `system/status` zeigt `storage.ready`. `system/status` nennt nur Dateinamen, keine Ordner (`path`, `set_aside`, Fehlertexte); vollständige Pfade stehen im Log und in den HA-Reparaturen (die Oberfläche zeigt nur Dateinamen). Schlägt das Öffnen fehl (`StorageError`, auch neuere Datenbank), wechselt der Core auf `MemoryStorage` (Live-Daten, Verlauf nur im Arbeitsspeicher), übernimmt den bisherigen Puffer und meldet den Grund in `Core.storage_failure` bzw. `storage.failure` (`storage_too_new` bei einer neueren Datei). Ohne `wait_for_storage=False` (Tests, Kommandozeile) öffnet `start` die Datei vorher und gibt einen `StorageError` weiter. |
| Datei | Verzeichnis wird angelegt (`0700`), Datei mit Rechten `0600`; `-wal`/`-shm` erhalten dieselben Rechte. Pfad legt die Laufzeit fest, in HA `/config/azd/azd.db`. Betrieb, Sicherung und Wiederherstellung: [INSTALLATION_HA.md](INSTALLATION_HA.de.md#verlaufsdatenbank). |
| Journal | WAL, `synchronous=NORMAL`, `wal_autocheckpoint=10000` (Checkpoint erst nach rund 40 MB statt 4 MB; oft geänderte Seiten werden so seltener in die Hauptdatei kopiert, laut Lasttest 38 % weniger geschriebene Bytes, siehe [ARCHITEKTUR.md](ARCHITEKTUR.de.md#lastziel)). Die `-wal`-Datei belegt dafür meist rund 40 MB, nach großen Transaktionen mehr (im Lasttest an der Größengrenze 66 MB = 63 MiB), und behält diese Größe bis zum nächsten Schließen oder Backup. Sie zählt nicht zur Größenobergrenze; auf der Platte sind also bis zu Obergrenze + rund 66 MB nötig, dazu die Reserve freier Seiten (1/64 der Grenze, siehe Zeile „Obergrenze“). `journal_size_limit` ist bewusst nicht gesetzt: Kürzen nach jedem Checkpoint würde die Datei immer wieder neu anlegen lassen, ohne den Höchstbedarf zu senken, `foreign_keys=ON`, `auto_vacuum=INCREMENTAL` (neue Dateien). Jeder Schreibvorgang ist eine Transaktion (`BEGIN IMMEDIATE` … `COMMIT`). Ein Prozessabbruch verliert nur den noch nicht geschriebenen Puffer, also bis zu `flush_interval_s` Daten (Standard 60 s; nach Schreibfehlern zusätzlich die Wartezeit des Backoffs), Test mit `SIGKILL`. Bei Stromausfall können mit `synchronous=NORMAL` zusätzlich alle Transaktionen fehlen, die seit dem letzten Checkpoint noch nicht auf dem Datenträger synchronisiert sind; durch den langen Checkpoint ist dieses Fenster größer als mit dem SQLite-Standard. In der Praxis begrenzt das Zurückschreiben des Betriebssystems das meist auf rund 30 s, garantiert ist das nicht. Die Datei bleibt in jedem Fall konsistent. |
| Integrität beim Öffnen | Versionsprüfung und `PRAGMA quick_check` über eine **schreibgeschützte** Verbindung (eine schreibende Verbindung würde beim Schließen eine `-wal`-Datei neben einer unlesbaren Datei löschen). Meldet SQLite Beschädigung (`SQLITE_CORRUPT`, `SQLITE_NOTADB`) oder liefert die Prüfung Befunde, wird die Datei samt `-wal`/`-shm` in `<name>.corrupt-<UTC-Zeit>` umbenannt (nie gelöscht; zuerst die Hauptdatei, dann `-wal`/`-shm`; schlägt ein Schritt fehl, wird alles zurückbenannt und mit `StorageError` gemeldet), im Log als Fehler und in `system/status` (`storage.set_aside`, `set_aside_reason`) gemeldet; danach entsteht eine neue leere Datenbank. Gesperrte oder nicht lesbare Dateien gelten nicht als beschädigt, sondern brechen nach höchstens 5 s Wartezeit mit `StorageError` ab. Startdauer gemessen (1 GB, 14 Mio. Rohzeilen, NVMe, Datei im Seitencache): `quick_check` 2,3 s, Zeilenzählung 0,07 s; die Zählung bleibt daher im Startpfad. Auf SD-Karten und ohne Cache ist ein Vielfaches zu erwarten (nicht gemessen). |
| Datensicherung (HA) | `pause()` setzt zuerst die Pause, wartet dann auf einen laufenden Schreib- oder Aufräumschritt, schreibt den Puffer ein letztes Mal und führt einen WAL-Checkpoint aus. Nach der Rückkehr ändert nichts mehr die Datei (Test mit Prüfsumme): Schreiben und Aufräumen prüfen die Pause unter der Sperre, ein laufendes Aufräumen bricht ab. Lesende Abfragen bleiben möglich und schreiben während der Pause nicht. Weitere Daten werden bis zur Puffergrenze gesammelt. `resume()` setzt fort. Die Pause bleibt auch gesetzt, wenn `pause()` fehlschlägt oder abgebrochen wird (die Daten bleiben dann im Puffer); Aufrufer rufen `resume()` deshalb in einem `finally` auf. HA: Backup-Plattform [`backup.py`](../custom_components/azd/backup.py) ruft `pause()` in `async_pre_backup` und `resume()` in `async_post_backup` auf; HA ruft `async_post_backup` auch nach Fehlern auf (geprüft in HA 2026.11: `finally` im Backup-Ablauf). Ein Supervisor-Backup meldet Beginn und Ende als getrennte Aufrufe, daher endet die Pause spätestens nach 30 Minuten von selbst. Wird `async_pre_backup` abgebrochen, wird sofort fortgesetzt. Nicht in der Sicherung sind die offenen ZeroStack-Abschnitte (bis rund 6 min, im Speicher des ZeroStack-Dienstes, nicht im Schreibpuffer): Sie gehen im laufenden Betrieb nicht verloren, sondern werden nach der Pause wie immer geschrieben; nur die Kopie endet früher. **Warum** nicht vorher schreiben: Die Pause gehört zur Speicherschicht, die den ZeroStack-Dienst nicht kennt; für reine Hinweiswerte lohnt die zusätzliche Kopplung nicht. |

### Schema und Migrationen

Version in `PRAGMA user_version`, aktuell `DB_SCHEMA_VERSION = 8` ([`schema.py`](../core/src/azd_core/storage/schema.py)). `MIGRATIONS[i]` hebt Version `i` auf `i + 1`, jeweils in einer eigenen Transaktion; ein Fehler rollt den Schritt vollständig zurück. Freigegebene Migrationen werden nie geändert, Änderungen kommen als neue Migration hinzu.

| Version | Inhalt |
|---|---|
| 1 | Grundschema: `meta`, `labels`, `devices`, `addresses`, `observations`, `rollups`, `rollup_values`, `events` |
| 2 | `event_devices` (Geräte je Ereignis) für den Gerätefilter, aus der JSON-Spalte `events.devices` befüllt. Zugleich der erste echte Migrationsschritt. |
| 3 | Schlüsselreihenfolge der Verdichtungen `(resolution, device_id, bucket, kind_id[, value_id])` statt `kind_id` vor `bucket`: ein Zeitraum eines Geräts ist so ein einziger Bereichszugriff auf den Primärschlüssel, für Abfragen wie für das Aufräumen (Test mit `EXPLAIN QUERY PLAN`). Der Migrationstest hebt eine Version-1-Datei mit Ereignis und Verdichtungen auf Version 3. |
| 4 | `rollup_hist`: Anzahl je Dauerklasse für Perzentile, gleiche Schlüsselreihenfolge. Vorhandene Verdichtungen ab `purged_raw` (Rohwerte vollständig vorhanden, Standard 48 h) bekommen ihre Klassen aus den Rohwerten; ältere bekommen keine, Perzentile über solche Intervalle sind als unvollständig markiert ([Kennzahlen](#antwortzeit-histogramme-und-genauigkeit)). Tests: Version-3-Datei mit Rohwerten (Nachfüllen) und ohne (unvollständig). |
| 5 | Rohwert-Index nach Zeitscheibe: `observations_slice` auf `(at / 120000, device_id, kind_id)` ersetzt `observations_series` auf `(device_id, kind_id, at)`. **Warum:** Mit der Reihe vorn landete jeder Schreibvorgang auf einer eigenen Indexseite je aktiver Reihe, verteilt über den ganzen Index, und das Löschen der ältesten Zeilen tat am anderen Ende dasselbe; am Lastziel war das der größte Teil der geschriebenen Bytes (Messung: [ARCHITEKTUR.md](ARCHITEKTUR.de.md#schreiblast-je-messwert)). Jetzt berührt ein Schreibvorgang nur die Seiten der laufenden 2-Minuten-Scheibe, und Löschen arbeitet zusammenhängend am Anfang des Index. Abfragen eines Geräts schlagen jede Scheibe ihres Zeitraums einzeln nach (höchstens 1 441 für 2 Tage, `RAW_SQL` mit `INDEXED BY`); `at` steht nicht im Index, der genaue Zeitraum wird an den Zeilen geprüft, die die Abfrage ohnehin liest. Ein Indexeintrag ist so mit rund 21 statt 25 Byte kleiner. Die Migration baut den neuen Index über alle vorhandenen Rohwerte (gemessen: 1 GiB mit 12 Mio. Rohzeilen 19,8 s einschließlich `quick_check` auf NVMe; auf SD-Karten länger; in HA läuft das Öffnen im Hintergrund) und überträgt danach das WAL in die Hauptdatei (`wal_checkpoint(TRUNCATE)`), damit kein WAL in Indexgröße liegen bleibt. Während des Neuaufbaus braucht SQLite vorübergehend freien Platz etwa in Größe des Index (bei 1 GiB rund 250 MB). Eine Datei der Version 5 lässt sich mit einem AZD-Stand mit Schema 4 (nur Entwicklungsstände vor der ersten öffentlichen Version) nicht mehr öffnen (die ältere Version lehnt eine neuere Schemaversion ab); zurück geht es nur über eine Sicherung. Die Breite der Scheibe ist Teil des Schemas (`RAW_SLICE_MS`). Tests: Version-4-Datei mit Rohwerten, Abfrageplan (`EXPLAIN QUERY PLAN`), Werte an Scheibengrenzen gegen `MemoryStorage`. |
| 6 | ZeroStack-Verlauf: `zs_buckets` und `zs_instance` ([ZeroStack-Verlauf](#zerostack-verlauf)). Nur neue, leere Tabellen; vorhandene Daten bleiben unberührt. Test: Version-5-Datei mit Ereignis wird gehoben, das Ereignis bleibt lesbar, danach geschriebene Abschnitte sind abfragbar. |
| 7 | ZeroStack-Stundensummen `zs_hours` (je `(hour, device_id)` dieselben Summen und Minima wie `zs_buckets`, ohne letzten Sprung) und Spalte `zs_instance.dropped` (Standard 0). Vorhandene vollständige Stunden bis zur Stunde des neuesten Abschnitts werden summiert, `meta.zs_hours_until` zeigt, bis wohin; der erste Schreibvorgang danach macht dort weiter. **Warum** eine neue Version statt Version 6 zu ändern: Version 6 lief schon in Entwicklungsständen vor einer Veröffentlichung; eine geänderte Migration 6 käme bei diesen Dateien nie an (sie stehen bereits auf 6). Test: Version-6-Datei mit Verlauf wird gehoben, die Stundensummen stimmen mit der Berechnung aus den 5-Minuten-Abschnitten überein. |
| 8 | Antwortzeiten je Rückweg: `way_times` und `way_changes` ([Antwortzeit nach Rückweg](#antwortzeit-nach-rückweg)). Nur neue, leere Tabellen; `meta.purged_ways` = Zeitpunkt nach dem neuesten Rohwert, ab dort sind die Wege gespeichert. Test: Version-7-Datei mit einer Antwort wird gehoben, die Grenze liegt direkt danach. |

Eine Datei mit höherer Version als bekannt wird mit `StorageTooNewError` (eine `StorageError`) („newer than this AZD supports“) abgelehnt und nicht verändert. In HA (`Core.start(wait_for_storage=False)`) läuft der Core dann mit Live-Daten und Verlauf nur im Arbeitsspeicher weiter (`storage.failure`, `storage_too_new`, siehe „Öffnen im Hintergrund“); nur beim Start ohne Hintergrund-Öffnen (Tests, Kommandozeile) bricht `Core.start` ab, ohne Instanzen zu verbinden. **Zurück auf eine ältere AZD-Version:** Eine Version vor dem ZeroStack-Verlauf (Schema 5, darunter 1.0.0-beta.1 und 1.0.0-beta.2), vor den Stundensummen (Schema 6, nur Entwicklungsstände) oder vor den Antwortzeiten je Rückweg (Schema 7, bis einschließlich 1.0.0-beta.14) lehnt eine Datei mit höherer Version so ab; der Verlauf bleibt unverändert, bis wieder eine passende AZD läuft. Wer dauerhaft zurück will, stellt die Sicherung von vor dem Update wieder her ([INSTALLATION_HA.md](INSTALLATION_HA.de.md#verlaufsdatenbank)); einen Rückweg-Migrationsschritt gibt es nicht.

| Tabelle | Inhalt |
|---|---|
| `meta` | Schlüssel/Wert, z. B. `purged_raw`, `purged_5m`, `purged_1h`, `purged_events` (Zeitpunkt, vor dem Daten gelöscht wurden) |
| `labels` | Wörterbuch aller Texte (Arten, Einheiten, Herkunft, Methode, Qualität, Textwerte, Gründe) → kleine Ganzzahl; spart Platz je Zeile |
| `devices` | `id`, `instance_id`, `ieee`, `name`; eindeutig je `(instance_id, ieee)` |
| `addresses` | Adresszeitleiste: `device_id`, `valid_from`, `nwk`, `valid_to` |
| `observations` | Rohmessungen: `device_id`, `kind_id`, `at`, `num` (Zahl, Typ bleibt erhalten) **oder** `text_id`, `unit_id`, `provenance_id`, `method_id`, `quality_id`, `reason_id` (`unavailable_reason`). Indizes `(at / 120000, device_id, kind_id)` (Zeitscheibe von 2 min vorn, ab Version 5) und `(at)` |
| `rollups` | Verdichtung je `(resolution, device_id, bucket, kind_id)`: `unit_id`, `count`, `missing`, `degraded`, `numeric`, `total`, `low`, `high` |
| `rollup_values` | Anzahl je Textwert: `(resolution, device_id, bucket, kind_id, value_id)` → `count` |
| `rollup_hist` | Anzahl je Dauerklasse (nur Einheit `ms`): `(resolution, device_id, bucket, kind_id, class)` → `count`; wird mit der Verdichtung gelöscht |
| `events` | alle Felder von `DiagnosticEvent`; `devices` und `details` als JSON; Indizes `(at, id)` und `(instance_id, at, id)` |
| `event_devices` | `(ieee, event_id)`, wird mit dem Ereignis gelöscht |
| `zs_buckets` | ZeroStack-Verlauf je `(bucket, device_id)` (5 min), Spalten siehe [ZeroStack-Verlauf](#zerostack-verlauf) |
| `zs_instance` | ZeroStack-Werte der Instanz je `(bucket, instance_id)`: `dup_overflow`, `topo_reads`, `topo_entries`, `dropped` (verlorene Werte, Lücke) |
| `zs_hours` | ZeroStack-Stundensummen je `(hour, device_id)` für abgeschlossene Stunden ([ZeroStack-Verlauf](#zerostack-verlauf)) |
| `way_times` | Antworten je `(hour, device_id, hop_id, hops, class)`: `count`; `hop_id` = Last Hop (Wörterbuch `labels`), `hop_id` und `hops` 0 = unbekannt, `class` = feine Zeitklasse ([Antwortzeit nach Rückweg](#antwortzeit-nach-rückweg)) |
| `way_changes` | Wechsel des Last Hop je `(hour, device_id)`: `count` |

### Gesammeltes Schreiben

| Regel | Wert |
|---|---|
| Puffer Beobachtungen | höchstens `storage.buffer_limit` (Standard 50 000) |
| Puffer Ereignisse | höchstens 10 000 |
| Geräte | je Gerät nur der neueste Stand; wird nie verworfen |
| Schreiben | alle `flush_interval_s` Sekunden (Standard 120, früher 60: schont SD-Karten) oder sofort, sobald der Puffer `min(5000, buffer_limit / 2)` Beobachtungen enthält; außerdem vor jeder Abfrage, vor `pause`, nach `resume` und in `close`. Beim Lastziel (rund 200 Beobachtungen/s) greift damit etwa alle 25 s die Größenschwelle von 5 000, im Netz des Nutzers (rund 10/s) das Intervall. Der Puffer (50 000) reicht beim Lastziel für gut 4 Minuten, bevor etwas verworfen würde, etwa wenn das Schreiben scheitert oder eine Backup-Pause so lange dauert. |
| Beim Beenden | Jedes geordnete Beenden schreibt den Puffer vollständig, bevor die Datei geschlossen wird: `Core.stop` (HA-Stopp und -Neustart), das Entladen oder Neuladen eines HA-Eintrags (`write_open_intervals`: Puffer und offene Intervalle, die gemeinsame Datei bleibt offen), das Ende einer HA-Backup-Pause (`resume` weckt das Schreiben) und ein Stopp während einer Backup-Pause (`close` hebt die Pause auf). Gemessen (Lasttest): ein voller Puffer von rund 48 000 Beobachtungen ist auf einer 1-GiB-Datei in 1,4 s geschrieben (NVMe, siehe [Lastziel](ARCHITEKTUR.de.md#lastziel)). Auf langsamen Datenträgern (SD-Karte) kann das Schließen mit dem abschließenden Checkpoint des WAL (bis rund 66 MB) länger dauern; die Daten sind dann aber schon im WAL gesichert (nicht gemessen, siehe [Lastziel](ARCHITEKTUR.de.md#lastziel)). **Folge des Intervalls:** Bei hartem Abbruch (SIGKILL, OOM, Ablauf der Stopp-Frist) fehlen bis zu `flush_interval_s` Daten (beim Lastziel bis zu rund 25 s, dann greift die Größenschwelle); bei Stromausfall siehe Zeile „Journal“. Offene 5-Minuten- und Stundenintervalle werden beim nächsten Start aus den Rohdaten neu berechnet (siehe [Verdichtung](#verdichtung)). |
| Überlauf | Neue Einträge jenseits der Grenze werden verworfen und gezählt (`dropped_observations`, `dropped_events`). Beim nächsten Schreiben entsteht je Instanz ein Ereignis `data_gap` mit `details.source = "storage_buffer"`, Anzahl und Zeitraum (`from`, `to`) der verworfenen Daten; es wird gespeichert und über den `EventBus` verteilt. Statistik-Abfragen führen es unter `gaps` auf. |
| Nicht speicherbare Werte | Vor dem Puffern geprüft: Zahlen endlich und im 64-Bit-Bereich, `at` zwischen 0 und Ende 9999, `details` als reines JSON (ohne `NaN`). Ungültiges wird verworfen, als `not_storable` und verworfen gezählt und im Lücken-Ereignis (`details.not_storable`) ausgewiesen. |
| Fehler durch einzelne Einträge | Scheitert ein Stapel an seinen Daten (`IntegrityError`, `DataError`, `InterfaceError`, `OverflowError`, `ValueError`, `TypeError`), wird er halbiert, bis der Eintrag gefunden ist; nur dieser wird verworfen und gezählt, der Rest geschrieben. |
| Sonstige Schreibfehler (Platte, E/A) | Der noch nicht geschriebene Teil kommt vor neuere Daten zurück in den Puffer (innerhalb der Grenzen). Wiederholung mit exponentieller Wartezeit 1, 2, 4 … 60 s (`write_backoff_s`), danach Rückkehr auf 0. Jede Fehlerart wird einmal mit Traceback geloggt, Wiederholungen nur gezählt (`write_errors`, `maintenance_errors`, `last_error`). Nach einem erfolgreichen Schreiben bzw. Aufräumlauf wird das wieder freigegeben (Meldung „working again“), ein späterer erneuter Ausfall erscheint also wieder vollständig im Log. `close` und `pause` versuchen trotz Wartezeit ein letztes Mal zu schreiben; was dann nicht geschrieben werden kann, wird als verworfen gezählt. |
| Abbruch während des Schreibens | Ein abgebrochener Aufrufer (z. B. `pause()` oder die Hintergrundaufgabe) wartet, bis der laufende Datenbankschritt fertig ist. Was danach noch nicht geschrieben ist – auch die restlichen Teile einer Fehlereingrenzung –, kommt zurück in den Puffer; bereits geschriebene Teile werden nicht wiederholt. Der Abbruch zählt nicht als Schreibfehler und wird danach weitergegeben; `close` schreibt den Rest. |
| Fehler nach dem `COMMIT` | Statuszahlen nach erfolgreichem Schreiben werden getrennt gelesen; ein Fehler dort gilt nicht als Schreibfehler, nichts wird doppelt geschrieben. |

### Verdichtung

Verdichtet wird beim Schreiben: Jeder Stapel wird je `(Gerät, Art, Intervall)` zusammengefasst. **Laufende Intervalle bleiben im Arbeitsspeicher**: Die Zusammenfassungen offener 5-Minuten- und Stundenintervalle liegen im Speicher-Thread und werden erst geschrieben, wenn das Intervall abgeschlossen ist, und zwar einmal, beim ersten Schreiben mindestens `ROLLUP_CLOSE_DELAY_MS` (60 s) nach dem Intervallende. **Warum:** Vorher wurde jede Verdichtungszeile bei jedem Schreiben (alle 60 s) neu geschrieben; am Lastziel war das der größte Teil der Schreiblast (siehe [Lastziel](ARCHITEKTUR.de.md#lastziel)), was SD-Karten und eMMC belastet.

| Regel | Verhalten |
|---|---|
| Rohdaten | unverändert bei jedem Schreiben (alle `flush_interval_s`) in einer Transaktion |
| Abschluss | Ein Intervall `[b, b + Länge)` ist ab `b + Länge + 60 s` fällig. Die Wartezeit deckt die Verzögerung des Sammlers (Batches alle 5 s). Fällige Intervalle werden gesammelt: Geschrieben wird im ersten Schreibvorgang ab `ROLLUP_CLOSE_BATCH_MS` (15 min) nach dem Fälligwerden des ältesten offenen Intervalls, und dann alle bis dahin fälligen zusammen (bei laufendem Verkehr also je vier 5-Minuten-Werte zusammen, alle 20 min; ein Stundenwert 16 min nach der vollen Stunde). **Warum:** Ein Schreibvorgang ändert je Gerät und Tabelle eine Seite, gleich ob er ein oder vier Intervalle trägt; im Zeitraffer am Lastziel sinkt die Schreiblast dadurch an der Größengrenze um gut ein Drittel ([ARCHITEKTUR.md](ARCHITEKTUR.de.md#speicherbereinigung-und-restliche-schreiblast)). Dafür liegen bis zu drei 5-Minuten-Intervalle mehr im Speicher, und alle 20 min dauert ein Schreibvorgang länger. Kommen keine neuen Daten, schreibt die Hintergrundschleife fällige Intervalle trotzdem (spätestens nach `flush_interval_s`); vor jedem Aufräumschritt werden fällige Intervalle geschrieben, damit die Aufbewahrung nicht vor ihnen läuft (Ausnahme: während der Wartezeit nach Schreibfehlern; ein danach geschriebenes, schon gekürztes Intervall kann dann wieder erscheinen). |
| Nachzügler | Werte zu einem schon geschriebenen Intervall (verspätete Beobachtungen bis 24 h, siehe Normalisierer) werden in derselben Transaktion wie ihre Rohdaten zur bestehenden Zeile addiert. Werte mit Zeitstempel in einem künftigen Intervall (Uhr der Quelle vorgehend) werden ebenso sofort addiert und nicht im Speicher gehalten. |
| Abfragen | `stats/query` liest die geschriebenen Zeilen und addiert die offenen Intervalle aus dem Speicher (im selben Thread, ohne sie zu schreiben); das laufende Intervall ist damit so aktuell wie der letzte Schreibvorgang. Ergebnis identisch mit der Berechnung aus den Rohdaten (Test gegen `MemoryStorage`). |
| Beenden und Backup | `close` (`Core.stop`: HA-Stopp), `write_open_intervals` (Entladen eines HA-Eintrags; der gemeinsame Speicher läuft weiter) und `pause` (vor dem HA-Backup, vor dem Checkpoint) schreiben alle offenen Intervalle. Spätere Werte desselben Intervalls werden danach addiert. |
| Harter Abbruch | Solange offene Intervalle nur im Speicher liegen, steht in `meta` je Auflösung der Beginn des ältesten offenen Intervalls (`open_5m`, `open_1h`; nur bei Änderung geschrieben). Findet der Start diese Marke, wurde der letzte Lauf nicht geordnet beendet: Die Verdichtungen ab der Marke werden gelöscht und in einer Transaktion aus den Rohdaten neu berechnet (Rohdaten werden ja bei jedem Schreiben gesichert). Damit geht bei Absturz, `SIGKILL` oder Stromausfall nichts zusätzlich verloren, nur wie bisher der ungeschriebene Puffer. Ausnahme: Sind die Rohdaten eines offenen Intervalls schon gelöscht (Rohdaten-Aufbewahrung von 1 h oder Kürzen an der Größengrenze bis unter 6 h), bleibt dieses Intervall wie geschrieben; dann fehlt der im Speicher gehaltene Teil dieses Intervalls (bei 1 h Rohdaten-Aufbewahrung im ungünstigsten Fall der ungeschriebene Teil der vorigen Stunde, die bis zu 16 min nach ihrem Ende offen bleibt). `system/status` meldet die Anzahl neu berechneter Zeilen (`open_rollups.recovered`), das Log eine Warnung. Scheitert die Neuberechnung (etwa volle Platte), öffnet AZD die Datei trotzdem, behält die Marken und versucht es beim nächsten Start erneut. Tests: Prozessabbruch mit `SIGKILL`, simulierter Absturz mit Vergleich gegen die Rohdaten, gelöschte Rohdaten, gescheiterte Neuberechnung. |
| Speichergrenze | Höchstens `OPEN_ROLLUP_LIMIT` = 100 000 Einträge (Reihe × Intervall, je rund 280 Byte mit Zahlwerten samt Verwaltung, mit Textwerten mehr; 100 000 Einträge rund 30 MB; im Zeitraffer am Lastziel höchstens 41 610 Einträge, rund 11,5 MB). Wird sie überschritten, werden alle offenen Einträge sofort geschrieben (`open_rollups.spills`, einmal als Warnung im Log); spätere Werte werden addiert. Gemessener Bedarf siehe [Lastziel](ARCHITEKTUR.de.md#lastziel). |
| Zähler | `rows.rollups_5m`/`rollups_1h` zählen geschriebene Zeilen; offene Intervalle stehen in `open_rollups.entries`. |

Intervalle sind an UTC ausgerichtet: `bucket = at - at mod Länge`, Beginn inklusive, Ende exklusiv. Eine Beobachtung genau auf der Grenze gehört zum neuen Intervall.

| Aggregat | Bedeutung |
|---|---|
| `count` | alle Beobachtungen, auch ohne Wert |
| `missing` | Beobachtungen ohne Wert (`unavailable_reason`); gehen nie als `0` in Summe, Minimum oder Mittelwert ein |
| `degraded` | Beobachtungen mit Qualität `limited` oder `unreliable` |
| `numeric_count`, `sum`, `min`, `max`, `mean` | nur Zahlenwerte; `mean = sum / numeric_count`, ohne Zahlenwerte `null` |
| `values` | Textwerte mit Anzahl, z. B. `last_hop` (`self` oder IEEE bzw. `nwk:0x…`), `route_record` (Relay-Liste oder `direct`), `request_outcome` (`ok`, `timeout`, …) |
| `histogram` | nur bei Dauern (Einheit `ms`) mit mindestens einem Wert: Klassennummer (als Text) → Anzahl; fehlt sonst, damit andere Aggregate unverändert bleiben |

**Kategoriale Arten:** Für Textwerte gibt es keine Mittelwerte; gezählt wird jede Ausprägung je Intervall. Daraus ergeben sich Anteile (z. B. Anteil `timeout` an allen Anfragen, Router-Nutzung über `last_hop`) mit nachvollziehbarer Bezugsgröße `count`. Die Zuordnung erfolgt nach Werttyp, nicht nach fester Artenliste. Wechsel zwischen aufeinanderfolgenden Werten (Routing-Änderungen) lassen sich aus Zählungen nicht ableiten; dafür bleiben die Rohdaten und später das Routing-Modul zuständig. **Dauern:** Zahlenwerte mit Einheit `ms` werden zusätzlich je Dauerklasse gezählt (`histogram`); daraus entstehen Median und p95 über beliebige Zeiträume ([Kennzahlen](#antwortzeit-histogramme-und-genauigkeit)).

### Aufbewahrung und Größenobergrenze

Läuft alle 60 Sekunden in `run` (auch bei längerem Schreibintervall), in kleinen Transaktionen (höchstens 20 000 Zeilen bzw. 50 Geräte je Schritt; im Lasttest an der Größengrenze 16 % weniger Schreiblast und halbe Aufräumzeit gegenüber 5 000 Zeilen). Vor jedem Schritt wird ein fälliges Schreiben ausgeführt (Intervall oder Puffergröße erreicht), sodass Aufräumen das Schreiben nicht aufhält. Ein Durchlauf endet nach 10 s; die Zeit wird vor jedem Schritt geprüft, ein Lauf kann sie also um einen Schritt überschreiten (gemessen bis rund 0,5 s auf NVMe). Ein abgebrochener Lauf geht nach 1 s weiter statt erst nach einer Minute. Pause und Schließen beenden einen Durchlauf am nächsten Schritt. Zeitquelle ist der Port `Clock` (Tests mit simulierter Zeit).

| Daten | Standard | Löschregel |
|---|---|---|
| Rohmessungen | 48 h | `at` älter als Grenze |
| 5-Minuten-Werte | 14 Tage | Intervallbeginn vor der auf 5 min abgerundeten Grenze, je Gerät ein Bereichszugriff auf den Primärschlüssel; nur wenn sich die Grenze seit dem letzten vollständigen Durchlauf verschoben hat |
| Stundenwerte | 90 Tage | wie oben, stundenweise |
| Ereignisse | 90 Tage | `at` älter als Grenze |
| ZeroStack-Verlauf | wie 5-Minuten-Werte (14 Tage) | Abschnittsbeginn älter als Grenze, je Schritt höchstens eine Stunde vom ältesten Abschnitt an (`purged_zs`); eine Stundensumme geht mit, sobald ihre ganze Stunde vor dem gelöschten Bereich liegt |
| Antwortzeiten je Rückweg | wie 5-Minuten-Werte (14 Tage) | Stunde älter als Grenze, je Schritt höchstens ein Tag von der ältesten Stunde an (`purged_ways`) |
| Obergrenze | 1 GB (1 GiB) | Genutzte Seiten der Hauptdatei (`(page_count - freelist_count) × page_size`, ohne WAL) über der Grenze: Es wird in dieser Reihenfolge gekürzt, jeweils das Älteste zuerst (`SHRINK_ORDER` in [`database.py`](../core/src/azd_core/storage/database.py)): 1. Rohmessungen älter als 6 h, 2. 5-Minuten-Werte älter als 24 h, 3. Stundenwerte älter als 7 Tage, 4. ZeroStack-Verlauf älter als 24 h, 5. Antwortzeiten je Rückweg älter als 48 h, 6. übrige 5-Minuten-Werte, 7. übrige Stundenwerte, 8. übriger ZeroStack-Verlauf, 9. übrige Antwortzeiten je Rückweg, 10. Ereignisse, 11. erst zuletzt die jüngsten 6 h Rohmessungen, damit die Grenze immer hält. **Warum:** Ohne Schutz würden am Lastziel die Rohmessungen ganz verdrängt (Verdichtungen allein brauchen dort mehr als 1 GB); 24 h 5-Minuten-Werte und 7 Tage Stundenwerte decken die Ansichten 24 h und 7 Tage in ihrer Auflösung. Je Schritt: 20 000 Rohmessungen (Index auf `at`; Zeilen mit demselben Zeitstempel wie die letzte gehen mit, je Schritt fallen so bis rund 1,4 MB weg; bei der kleinsten Grenze von 16 MB wird also bis rund 9 % mehr gekürzt als nötig), 1 h 5-Minuten-Werte, 1 Tag Stundenwerte, 1 h Ereignisse. Das älteste Intervall wird je Gerät über den Primärschlüssel gesucht und je Gerät gelöscht, ohne die Tabelle zu durchsuchen. Danach gibt `incremental_vacuum` freie Seiten ans Dateisystem zurück, aber nur, was über einer Reserve von 1/64 der Grenze liegt (16 MiB bei 1 GiB, `VACUUM_RESERVE_DIVISOR`). **Warum:** Die freien Seiten jeder Minute nehmen die nächsten Schreibvorgänge wieder auf; sie jede Minute zurückzugeben, verschob Seiten und kostete an der Grenze 16 % der geschriebenen Bytes. Die Datei kann dadurch um bis zu diese Reserve größer sein als die Grenze. |

Jede Löschung setzt `purged_*` auf den Zeitpunkt, bis zu dem Daten fehlen können. `system/status` zeigt das als `storage.purged_before`. Liegt dieser Zeitpunkt näher als die eingestellte Aufbewahrung, hat die Obergrenze gekürzt: `storage.effective_retention` (auch in `storage/settings`) nennt dann die tatsächlich erreichte Aufbewahrung (`raw_hours`, `rollup_5m_days`, `rollup_1h_days`, `event_days`, sonst `null`), damit die Oberfläche sie neben der Einstellung zeigen kann.

### Daten einer entfernten Instanz löschen

**Was:** Entfernen einer Instanz (in HA auch jedes Neuladen ihres Eintrags) trennt sie nur ab; ihre Zeilen und ihre Einträge in den `azd-*.json` bleiben. Nur auf ausdrückliche Anforderung für eine nicht mehr eingerichtete Instanz löscht `Core.delete_instance_data` sie (`azd_core/instance_data.py`). **Warum:** Ein Neuladen oder versehentliches Entfernen soll nichts kosten; umgekehrt sollen Datenbank und Statusdateien nicht dauerhaft Daten einer Instanz tragen, die es nicht mehr gibt.

- **Datenbank:** `Storage.delete_instance` löscht in einer Transaktion alle Zeilen der Instanz aus den Tabellen in `INSTANCE_DELETES` ([`instance_db.py`](../core/src/azd_core/storage/instance_db.py)): `observations`, `rollups`, `rollup_values`, `rollup_hist`, `zs_buckets`, `zs_hours`, `way_times`, `way_changes`, `addresses` (über die Geräte der Instanz), `event_devices` (über ihre Ereignisse), `events`, `zs_instance`, `devices`. Ein Test vergleicht die Liste mit allen Tabellen, die eine Spalte `instance_id`, `device_id` oder `event_id` haben; eine neue Tabelle fällt so auf. Gepufferte Daten der Instanz und ihre offenen Intervalle im Speicher werden verworfen. Während einer Backup-Pause wird abgelehnt (`StorageError`). Rohmessungen werden über die Geräte gefunden, also ohne passenden Index durch die ganze Tabelle; das ist bei großen Dateien ein einmaliger längerer Schreibvorgang (im Worker, Schreiben wartet derweil im Puffer), das WAL wächst um die gelöschten Seiten. Freie Seiten gibt die Aufbewahrung schrittweise zurück.
- **Statusdateien:** je Dienst `remove_instance` (Routing, Netzwerkkarte, Diagnose-Bewertung, Infrastruktur, ZeroStack-Einstellung, Aufgabenjournal, Energy Scans ohne offenen Eingriff, Aufzeichnung, Hintergrundprüfungen, Firmware, Online-/Offline-Wechsel), danach wird die Datei geschrieben. `forget` beim Trennen behält diese Daten.
- **Puffer und WAL:** Der Puffer der Instanz wird erst nach dem `COMMIT` verworfen; schlägt das Löschen fehl, bleibt alles wie vorher (Rollback). Danach überträgt ein `wal_checkpoint(TRUNCATE)` das WAL in die Hauptdatei (nicht während einer Backup-Pause, die das Löschen ohnehin ablehnt), damit das große WAL der Löschung nicht bis zum Schließen liegen bleibt.
- **Neuladen, Neustart, anderes Basistopic:** Diagnose-Spuren und offene Infrastrukturprobleme einer Instanz, die beim Start noch nicht konfiguriert ist, bleiben in ihren Dateien und werden übernommen, sobald die Instanz verbunden wird (in HA kommen die Instanzen erst nach dem Core-Start); die Lücke `azd_stopped` nach einem Stillstand von AZD erhält jede vorher bekannte Instanz dann einmal. Verworfen wird nur über `remove_instance`. Bekommt dieselbe Instanzkennung ein anderes Basistopic (HA: Eintrag neu konfiguriert, also ein anderes Netz), beginnen Routing-Stand, Netzwerkkarte und Firmware-Stand leer; das zuletzt genutzte Basistopic steht dafür in `azd-routing.json` (`base_topic` je Instanz).
- **Umfang vorab:** `Core.instance_data` nennt Geräte und Ereignisse genau, Rohmessungen geschätzt aus den 5-Minuten-Werten seit `purged_raw` (ohne Tabellendurchlauf), und die Einträge je Dienst.
- **Späte Ereignisse:** Laufende Vorgänge der gelöschten Instanz (Wiederherstellung nach einem Energy Scan, deren Eingriff bewusst stehen bleibt, auslaufende Aufgaben, Firmware-Meldungen) können danach noch einzelne Ereignisse mit ihrer Kennung schreiben; sie sind harmlos und werden beim nächsten Start wieder zum Löschen angeboten.
- **Backup während des Löschens:** Die Datenbank ist während des Löschens gegen ein Backup gesperrt; die Statusdateien werden danach geschrieben. Startet genau dazwischen ein Backup, kann es eine Datenbank ohne die Instanz mit Statusdateien enthalten, die sie noch nennen; nach einer Wiederherstellung wird sie wieder zum Löschen angeboten.

### Statistik-Abfragen

Gemeinsamer Code in [`aggregate.py`](../core/src/azd_core/storage/aggregate.py); SQLite- und Arbeitsspeicher-Speicher liefern für gleiche Daten identische Ergebnisse (Test).

| Regel | Festlegung |
|---|---|
| Automatische Auflösung | `raw` bis 2 h Spanne und nur mit `ieee`; `5m` bis 2 Tage; sonst `1h`. Reicht die gewählte Auflösung wegen Löschung (`purged_*`) nicht bis `start` zurück, wird die nächstgröbere genommen, die den Zeitraum abdeckt; deckt keine ihn ab, die mit der größten Abdeckung. Damit ergeben 1 h → `raw` (mit Gerät) bzw. `5m`, 24 h → `5m`, 7 und 14 Tage → `1h`. |
| Grenzen | `raw` höchstens 2 Tage und nur mit `ieee`, `5m` höchstens 35 Tage, `1h` höchstens 400 Tage. Damit passt jede einzelne Reihe auf eine Seite. |
| Seiten | Reihen sind nach `(ieee, kind)` sortiert. Eine Seite enthält nur ganze Reihen und höchstens 20 000 5-Minuten- oder Stundenwerte. Folgen weitere Reihen, stehen `truncated: true` und `next_cursor` (`<ieee>/<kind>` der ersten Reihe der nächsten Seite) im Ergebnis; mit `cursor` wird weitergelesen. Die API (`stats/query`) verpackt diese Position zusammen mit dem aufgelösten Zeitraum, der Auflösung und `instance_id`/`ieee`/`kind` in einen eigenen Cursor, damit alle Seiten dasselbe Zeitfenster zeigen; ein Cursor zu anderen Parametern wird abgelehnt. Die Datenbank liest dabei Gerät für Gerät über den Primärschlüssel und hört auf, sobald die Seite voll ist. Gemessen: 300 Geräte × 3 Arten, 24 h: 0,06 s und 2,9 MB je Seite (vorher ungeteilt 38 MB). Rohwerte (nur ein Gerät) werden nicht geteilt, sondern auf 10 000 Punkte gekürzt (`truncated: true`, Zusammenfassung vollständig). |
| Konsistenz | Bei `5m`/`1h` wird der Zeitraum auf ganze Intervalle erweitert (`start` abgerundet, `end` aufgerundet) und so im Ergebnis ausgewiesen. Zusammenfassung und Intervalle stammen aus genau diesen Daten. |
| Zeitabschnitte (`max_slices`) | Nur intern (`stats/series`), nicht über `stats/query`. Der Zeitraum wird in höchstens `max_slices` (1–1000) gleich lange Abschnitte aus ganzen Intervallen geteilt (`slice_ms` im Ergebnis); je Art entsteht eine Reihe mit `ieee` `null`, deren `buckets` die Summen aller Geräte und Intervalle eines Abschnitts sind (Anzahlen, Werte, Dauerklassen, Minimum, Maximum), dazu `devices` = Geräte mit mindestens einem Zahlenwert. Nie `raw`, ohne Seiten, nicht mit `summary_only`. Die Datenbank summiert in SQL (`GROUP BY` über die Primärschlüsselbereiche aller Geräte, plus offene Intervalle im Speicher); `MemoryStorage` gruppiert dieselben Intervalle in Python (`group_slices`), ein Test vergleicht beide. |
| Lücken | `gaps` listet (a) den gelöschten Anfang (`reason: "retention"`, `from`, `to`) und (b) alle `data_gap`-Ereignisse der Instanz, die im Zeitraum liegen oder vorher beginnen und mit `details.to` hineinreichen (`reason`: `collector` oder `storage_buffer`). `complete` ist nur ohne Lücken `true`. |

### ZeroStack-Verlauf

**Was:** Die Telemetrie eines ZeroStack-Coordinators ([API](API.de.md#zerostack-coordinator-telemetrie)) in 5-Minuten-Abschnitten in der Datenbank, abfragbar über 1 h, 24 h, 7 und 14 Tage (`zerostack/history`). **Warum:** Bis dahin lag sie nur im Speicher (24 h); ein Neustart verlor sie, und über Tage ließ sich nichts vergleichen, etwa vor und nach einem Firmware-Update.

| Thema | Festlegung |
|---|---|
| Werte je Gerät und Abschnitt (`zs_buckets`) | Summen: `n`, `sent`, `fail`, `noack` (fehlende Bestätigung), `aps` (APS-Wiederholungen), `mac1`/`mac2`/`mac3` (Sendungen mit 1, 2, ≥ 3 MAC-Wiederholungen; ohne Wiederholung = `sent` minus diese), `rssi_n`/`rssi_sum` (RSSI der Bestätigungen), `dup_aps`/`dup_nwk` (verworfene Duplikate), `topo_n` (Lesungen der Gerätetabelle mit diesem Gerät), `topo_rssi_sum`, `topo_lqi_sum`, `topo_direct` (Lesungen mit `last_hop: "self"`); Minima: `rssi_min`, `topo_rssi_min`, `topo_lqi_min`; `topo_hop_id` = letzter Sprung der neuesten Lesung (Wörterbuch `labels`) |
| Werte der Instanz (`zs_instance`) | `dup_overflow` (Summe), `topo_reads` (Lesungen), `topo_entries` (größte Tabelle) |
| Quelle | Die Fenster des Sammlers (`zs_link` je 60 s, `zs_duplicates` je Lesung, `zs_topology` je Lesung). **Zählerüberlauf und Coordinator-Neustart:** Gespeichert werden nur Summen dieser Fensterwerte; nichts wird aus laufenden Zählern des Coordinators durch Differenzbildung abgeleitet. Ein Neustart des Coordinators macht nur ein Fenster kleiner, ein Überlauf eines Zählers kann keinen Sprung erzeugen (Test mit Grenzwerten und Neustart mitten im Abschnitt). Annahme aus dem Vorgängerprojekt: `SYS_ZS_DUP_STATS` liest und löscht die Duplikatzähler; die 8-Bit-Werte je Gerät und Lesung (höchstens 255) werden addiert. |
| Offene Abschnitte | Wie die Verdichtungen: Ein Abschnitt bleibt im Speicher des Cores (`ZsHistory`), bis er 60 s nach seinem Ende geschlossen wird, und geht dann einmal in den Schreibpuffer (höchstens 20 000 Abschnitte); geschrieben wird mit dem normalen Schreibintervall **in derselben Transaktion wie Beobachtungen und Ereignisse** (ein Commit statt zwei, siehe Schreiblast). Spätere Fenster werden zur gespeicherten Zeile addiert. `Core.stop` und das Entfernen einer Instanz übergeben alle offenen Abschnitte. Bei hartem Abbruch fehlen die offenen Abschnitte (bis rund 6 min) und der ungeschriebene Puffer. Abfragen addieren die offenen Abschnitte. Schlägt das Öffnen der Datenbank fehl, übernimmt der Rückfallbetrieb im Arbeitsspeicher auch die gepufferten Abschnitte. Vor einer Sicherungspause werden die offenen Abschnitte nicht geschrieben (siehe „Datensicherung (HA)“). |
| Verlorene Werte (Lücke) | Was nicht gespeichert werden kann (Puffer voll, eine Zeile, die die Datenbank ablehnt, ungeschriebener Puffer beim Schließen), zählt `dropped_zerostack` im Speicherstatus und, außer beim Schließen, je Instanz und Abschnitt in `zs_instance.dropped`. `zerostack/history` meldet dann `instance.dropped` und `complete: false`, die Oberfläche zeigt die Lücke. Kein `data_gap`-Ereignis: Die ZeroStack-Werte sind Hinweise, keine Messreihen der Bewertung, und sollen „stabil seit“ und die Lückenstatistik nicht verändern. Die Merkliste der Lücken ist auf 10 000 Abschnitte begrenzt; darüber zählt nur noch `dropped_zerostack`. |
| Schlüssel und Abfrage | Primärschlüssel `(bucket, device_id)`, Abschnitt vorn wie beim Rohwert-Index (Version 5): Ein Schreibvorgang berührt nur die neuesten Seiten, Löschen arbeitet am Anfang. Ein Gerät wird Abschnitt für Abschnitt über den Primärschlüssel gelesen (`ZS_DEVICE_SQL`, Test mit `EXPLAIN QUERY PLAN`), alle Geräte einer Instanz per `GROUP BY` über den Zeitraum. **Stundensummen** (`zs_hours`, Version 7): Abgeschlossene Stunden (60 s nach Stundenende) werden beim nächsten Schreiben mit ZeroStack-Abschnitten einmal aus `zs_buckets` summiert; ein später Abschnitt einer schon summierten Stunde geht in derselben Transaktion in beide Tabellen. Die 7- und 14-Tage-Ansicht aller Geräte liest die summierten Stunden aus `zs_hours` (eine Zeile je Gerät und Stunde statt zwölf) und nur den Rest aus `zs_buckets`. Gemessen (Desktop, 100 Geräte × 14 Tage, Median aus 5): 14 Tage alle Geräte 705 → 66 ms, 7 Tage 350 → 32 ms; 24 h und ein einzelnes Gerät unverändert (47 bzw. 41 ms). `MemoryStorage` liefert dasselbe aus den 5-Minuten-Abschnitten (Test). |
| Speicherbedarf (gemessen 2026-12-24, NVMe, ohne WAL) | rund 50 Byte je Gerät und Abschnitt (48,7 Byte bei 88 Geräten × 14 Tage = 354 816 Zeilen, 17,3 MB; 52,3 Byte bei 1 024 Geräten × 1 Tag). Höchstens eine Zeile je Gerät und 5 min, auch bei kürzerem Leseintervall der Gerätetabelle. Bei 14 Tagen Aufbewahrung also rund 17 MB für ein Netz wie das des Nutzers (88 Geräte, alle in jedem Abschnitt), rund 210 MB bei 1 024 Geräten. Die Stundensummen kommen mit rund 9 % dazu (100 Geräte × 14 Tage: 21,2 → 23,1 MB). |
| Schreiblast (gemessen 2026-12-24, tatsächlich geschriebene WAL-Bytes) | Ein abgeschlossener Abschnitt von 100 Geräten in eigener Transaktion schrieb im Mittel rund 36 KB WAL (8–9 Seiten zu 4 KB: Blattseiten von `zs_buckets` und `zs_instance`, Elternseiten, Pointer-Map und Kopfseite beim Wachsen der Datei), also rund 10 MB je Tag. In derselben Transaktion wie die Beobachtungen sind es rund 5,5 KB weniger je Abschnitt, die Stundensummen eingerechnet (Simulation 6 h, Schreiben alle 120 s mit 200 Beobachtungen, 73 Abschnitte: 2,84 → 2,77 MB WAL je Stunde insgesamt), also rund 8,8 MB je Tag. Die ZeroStack-Schreiblast hängt an der Zahl der Schreibvorgänge mit neuen Abschnitten: Bis 5 min Schreibintervall trägt jeder solche Vorgang einen Abschnitt; erst ein längeres Intervall (Schreibprofil für SD-Karten) fasst mehrere Abschnitte in einem Vorgang zusammen und senkt sie. Messwerkzeug: Zeitraffer mit `Database` und abgeschaltetem automatischem Checkpoint, WAL-Wachstum in Rahmen zu Seitengröße + 24 Byte. |

### `MemoryStorage` (Abgrenzung)

[`memory.py`](../core/src/azd_core/adapters/memory.py) erfüllt denselben Port für Tests, Replay und die Kommandozeile: Ringpuffer (100 000 Beobachtungen, 10 000 Ereignisse) ohne Verdichtung und ohne zeitliche Aufbewahrung; Statistiken werden aus den Rohwerten im Puffer berechnet; was aus dem Ringpuffer fällt, setzt `purged_before`. Geräte bleiben nur im selben Objekt erhalten (Neustart des Cores im selben Prozess), nicht über Prozesse hinweg.

## Kennzahlen

**Was:** Definition jeder Kennzahl, die `stats/summary` ausgibt ([`metrics/`](../core/src/azd_core/metrics/)). **Warum:** Angezeigte Zahlen müssen nachvollziehbar sein (Quelle, Methode, Bezugsgröße, Zeitraum, Einheit, Mindestmenge, Aussagekraft), und verschiedene Verlustarten dürfen nicht zu einem „Paketverlust“ zusammenfallen. Ein Test vergleicht diesen Katalog mit [`catalog.py`](../core/src/azd_core/metrics/catalog.py) und mit der Ausgabe der API (`tests/core/test_metrics.py`).

### Gemeinsame Regeln

| Regel | Festlegung |
|---|---|
| Gerät und Instanz | Je Gerät unter `devices[].metrics`; für die Instanz unter `network`. `response_time`, `requests`, `unanswered_requests`, `timeouts`, `error_classes` und `retries` gibt es auf beiden Ebenen: Die Instanzwerte fassen die Aggregate aller abgefragten Geräte zusammen (Zählungen und Dauerklassen addiert, Perzentile nach derselben Methode, `devices` = Anzahl Geräte). |
| Zeitraum | `period` `1h`, `24h` (Standard), `7d`, `14d` (endet jetzt) oder `from`/`to` (höchstens 35 Tage). Gelesen werden immer Verdichtungen: bis 2 Tage `5m`, darüber `1h`; ist die feinere Auflösung gelöscht, die gröbere ([Statistik-Abfragen](#statistik-abfragen)). Deshalb gibt es Median und p95 auch für 7 und 14 Tage, wenn die Rohwerte (am Lastziel nur 6 h) längst gelöscht sind. Jede Kennzahl nennt `start` und `end` (auf ganze Intervalle erweitert); alle Kennzahlen einer Antwort haben denselben Zeitraum. Einzige Ausnahme: `not_evaluable_messages` (`scope: since_core_start`, `start`/`end` `null`), weil diese Zähler nicht je Intervall gespeichert werden. |
| Zustand | `state`: `ok` (Wert vorhanden), `insufficient_data` (unter der Mindestmenge, Text „n of m“, Felder `n`/`attempts`/`counted` und `min_samples` bzw. `min_counted`), `no_data` (nichts beobachtet), `not_supported` (Sammler oder Adapter liefert die Eingangsdaten nicht, aus der Fähigkeit `capabilities`), `not_countable` (Report-Zählung unregelmäßig), `unavailable` (Eingangsdaten fehlen grundsätzlich noch, z. B. Profil). Außer bei `ok` steht der Grund in `reason`. Fehlende Werte sind `null`, nie `0`, nie gesund, nie Erfolg. Zählerstände (`count`, `attempts`) stehen auch unter der Mindestmenge; Quoten, Mittelwerte und Perzentile nicht. |
| Vollständigkeit | `complete` ist `false`, sobald im Zeitraum eine Lücke liegt (`gaps` aus `stats/query`: `retention`, `collector`, `storage_buffer`); `incomplete_reason` nennt die Gründe. Lücken zählen weder als Verlust noch als Ausfall: In ihnen fehlen Beobachtungen einfach, keine Kennzahl rechnet sie als Fehlschlag. |
| Herkunft | `provenance` je Kennzahl: Herkunft ihrer Eingangswerte (`measured`, `coordinator`, `derived`, `estimated`). Beobachtungszeit ist der Zeitraum (`start`, `end`). |
| Mindestmengen | Konfigurierbar in `metrics` ([`MetricsSettings`](#metricssettings)): `min_samples` (Standard 5, wie Altprojekt), `reports_min_counted` (50) und `reports_min_ok_pct` (90), `stable_min_history_min` (60). Die Antwort nennt die geltenden Werte unter `settings`. |

### Antwortzeit-Histogramme und Genauigkeit

Dauern (Einheit `ms`: `round_trip_time`, `queue_time`, `confirm_time`, `no_route_confirm_time`, `z2m_processing_time`) werden in jeder Verdichtung zusätzlich je Klasse gezählt (Tabelle `rollup_hist`). Die 18 Klassengrenzen sind die des Altprojekts: 5, 10, 20, 35, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10 000 ms, annähernd logarithmisch (Verhältnis benachbarter Grenzen 1,33 bis 2). Klasse `i` enthält `(Grenze[i-1], Grenze[i]]`, Klasse 0 alles bis 5 ms, Klasse 18 alles über 10 s.

Perzentile entstehen wie im Altprojekt: Rang `q × n`, lineare Interpolation innerhalb der Klasse, in die der Rang fällt; die oberste belegte Klasse reicht nur bis zum exakten Maximum. **Genauigkeit:** höchstens eine Klassenbreite (z. B. 35–50 ms, 200–300 ms, 1–1,5 s); `p50_class` und `p95_class` nennen die Grenzen. p100 und ein einzelner Wert sind exakt. Ein Test mit bekannten Verteilungen belegt die Grenze. Verdichtungen aus der Zeit vor Schema 4, deren Rohwerte beim Update schon gelöscht waren, haben keine Klassen: Die Perzentile stammen dann nur aus den Werten mit Klassen (`histogram_count` kleiner als `n`, `complete: false`, Grund in `incomplete_reason`).

### Katalog

| Kennzahl | Quelle | Methode | Bezugsgröße | Zeitraum | Einheit | Mindestmenge | Aussagekraft |
|---|---|---|---|---|---|---|---|
| `response_time` | `round_trip_time` (gemessen im Z2M-Prozess, Aufruf bis Antwort inkl. Warteschlange und Adapter-Wiederholungen) | `p50`, `p95` aus Klassen (siehe oben), `max` exakt; `n` = beantwortete Anfragen | beantwortete Anfragen | gewählter Zeitraum | ms | `min_samples` Werte | Zeit, bis ein Gerät antwortet. Fehlgeschlagene Anfragen haben keine Antwortzeit und zählen nicht als 0 ms. Batteriegeräte, die nicht abgefragt werden, haben keine Werte (`no_data`). |
| `requests` | `request_outcome` | `attempts` = alle beobachteten Anfragen mit Ergebnis, `ok`, `success_rate` = `ok / attempts` in % | beobachtete Anfragen | gewählter Zeitraum | % | `min_samples` Anfragen für die Quote | Erfolgsquote der Anfragen von Z2M an das Gerät. Ohne Anfragen keine Quote. |
| `unanswered_requests` | `request_outcome` | `count` = Anfragen mit Ergebnis ≠ `ok` (auch `coordinator_timeout`), `share` = `count / attempts` in % | beobachtete Anfragen | gewählter Zeitraum | % | `min_samples` Anfragen für den Anteil | „Unbeantwortete Anfragen“, kein Paketverlust. Aufteilung in `timeouts` und `error_classes`. |
| `timeouts` | `request_outcome` = `timeout` | `count`, `share` = `count / attempts` in % | beobachtete Anfragen | gewählter Zeitraum | % | `min_samples` Anfragen für den Anteil | Zeitüberschreitungen der Anfrage im Adapter; getrennt von den übrigen Fehlerklassen. |
| `error_classes` | `request_outcome` | `counts` je Klasse `no_route`, `no_ack`, `expired`, `busy`, `other`, `coordinator_timeout` (immer genannt, auch 0) und jedem weiteren Wert | beobachtete Anfragen (`attempts`) | gewählter Zeitraum | Anzahl | keine (Zählung) | Fehlerklassen aus den herdsman-Fehlertexten. `coordinator_timeout`: der Coordinator hat die Datenanfrage nicht quittiert, kein Gerätefehler. |
| `unconfirmed_requests` | – | – | – | gewählter Zeitraum | Anzahl | – | Immer `not_supported`: Sammler-Vertrag v1 meldet Anfragen ohne erwartete Antwort nicht. Sie fließen daher auch in keine Quote ein. |
| `retries` | `retries` (nur Z-Stack, Fähigkeit `retries`) | `total` = Summe der Adapter-Wiederholungen, `requests` = Anfragen mit Wert, `rate` = `total / requests`, `max` | Anfragen mit Wiederholungszähler | gewählter Zeitraum | Anzahl je Anfrage | `min_samples` Anfragen | Wie oft der Adapter erneut senden musste. Auf anderen Adaptern `not_supported`, nicht 0. Einheit im Katalog `count` (Anzahl). |
| `link_quality` | `link_quality` (vom Coordinator gemeldete LQI je empfangenem Frame) | `mean`, `min`, `max`, `n` | empfangene Frames | gewählter Zeitraum | LQI | `min_samples` Frames | Empfangsqualität des letzten Hops am Coordinator, nicht der ganzen Strecke. Die Skala hängt vom Adapter ab. |
| `signal_strength` | `signal_strength` (RSSI, Fähigkeit `rssi`) | `mean`, `min`, `max`, `n` | empfangene Frames | gewählter Zeitraum | dBm | `min_samples` Frames | Wie `link_quality`; ohne RSSI-Daten des Adapters `not_supported`. |
| `hop_count` | `hop_count` | `n`, `direct` (Frames direkt vom Gerät, Herkunft `derived`, Wert 1), `estimated` (aus dem Restradius geschätzt, Qualität `limited`), `mean`, `max` über beide | Frames mit Hop-Angabe | gewählter Zeitraum | Hops | `min_samples` Frames | Geschätzte Werte gehen nie als gemessen ein: Sobald einer enthalten ist, lautet `provenance` `["derived", "estimated"]`. Die Schätzung nimmt einen Startradius an (`assumed_initial_radius`). |
| `report_gaps` | `report_sequence`, `reports_missed` (ZCL-Transaktionsnummern, Fähigkeit `sequence`) | `counted` = `ok + repeat + gap + other`, `missed` = Summe `reports_missed`, `missed_pct` = `missed / (counted + missed)` in % | gezählte Report-Frames | gewählter Zeitraum | % | `reports_min_counted` gezählte Frames, davon mindestens `reports_min_ok_pct` % `ok`; sonst `not_countable` ohne Zahl | Verlorene Reports. Nicht gleich allgemeinem Paketverlust: Manche Geräte teilen den Zähler über Endpunkte oder verbrauchen Nummern für Nachrichten an gebundene Geräte. |
| `missing_reports` | letztes Lebenszeichen des Geräts (Diagnose-Engine, im Arbeitsspeicher), `report_interval_min` des wirksamen Profils | `count` = ganze Meldeintervalle seit dem letzten Lebenszeichen (0, solange eines läuft), `overdue_ms` = Zeit über dem ersten Intervall, dazu `interval_min`, `last_seen` | Gerät | nur Zeiträume, die jetzt enden | Anzahl | – | Fehlende erwartete Meldungen. `unavailable` für Zeiträume, die nicht jetzt enden, und ohne erwartetes Meldeintervall im Profil; `no_data` ohne bekanntes Lebenszeichen seit dem Start. Lebenszeichen wie bei `availability`. |
| `availability` | Lebenszeichen des Geräts: empfangene Frames und was aus ihnen folgt (`link_quality`, `signal_strength`, `last_hop`, `hop_count`, `route_record`, `report_sequence`, `reports_missed`), `join_parent`, `z2m_processing_time` und beantwortete Anfragen (`round_trip_time` mit Wert). Gescheiterte Anfragen, Sendestatus und Bestätigungszeiten zählen nicht | `intervals_with_data` = Intervalle (Länge `bucket_ms`) mit mindestens einem Lebenszeichen, `intervals_recorded` = Intervalle, in denen irgendein Gerät der Instanz irgendeine Beobachtung hat (AZD hat erfasst; unabhängig vom Gerätefilter); `share` = Verhältnis in % | erfasste Intervalle | gewählter Zeitraum | % | 1 erfasstes Intervall und mindestens 1 Lebenszeichen | Lebenszeichen-Anteil. Ein Gerät, das selten meldet (Batterie, Fensterkontakt), hat zwangsläufig einen kleinen Anteil; bewertet wird das erst mit dem Meldeintervall seines Profils. Abhängig von der Intervalllänge der Auflösung. |
| `data_gaps` | Ereignisse `data_gap` (Sammler-Batches fehlen, Speicherpuffer übergelaufen); Zähler `batches_lost`, `collector_dropped_events` | `count`, `reasons` je Ursache, `unrecorded_ms` = Dauer der Lücken mit bekanntem Zeitraum; `since_core_start` = die beiden Zähler seit Start des Cores | Instanz | gewählter Zeitraum (`since_core_start`: seit Start) | Anzahl | mindestens 1 erfasstes Intervall, sonst `no_data` | MQTT- und Speicherlücken. Kein Verlust und kein Ausfall von Geräten. Gelöschte Daten (Aufbewahrung) zählen hier nicht, machen den Zeitraum aber unvollständig. Auch Stillstand von AZD, MQTT-Trennung, vom Transport verworfene Nachrichten, Sammler-Neustart und vom Sammler verworfene Ereignisse ein `data_gap` ([Eigendiagnose](#eigendiagnose)). `availability` zählt solche Zeiten trotzdem nicht gegen Geräte, weil nur Intervalle mit Daten der Instanz als erfasst gelten. |
| `not_evaluable_messages` | Zähler `IngestStats` | `counts` von `batches_rejected`, `batches_bad_time`, `events_invalid`, `events_unknown_type`, `events_bad_time`, `events_unresolved_device`, `internal_errors`, `total` | Instanz | seit Start des Cores | Anzahl | keine | Nachrichten, die AZD nicht auswerten konnte. Eigener Zeitraum (siehe Gemeinsame Regeln). |
| `stable_since` | Bewertungen der Geräte, Infrastrukturereignisse, `data_gap` | Zeitpunkt, seit dem netzweit kein Gerät in „Warnung“ oder „kritisch“ war und kein Infrastrukturereignis offen ist. `qualifier` `exact` (Ende der letzten Störung) oder `at_least` (Beginn der Aufzeichnung oder Ende einer späteren Erfassungslücke); Lücke ohne Ende: `no_data` „unbekannt“; laufende Störung: `stable: false` mit `open[]` (offene Geräte je Stufe mit Kennungen, offene Infrastrukturarten, je ältester Beginn) und `disturbed_since` | Instanz | ab Beginn der Aufzeichnung | Zeitpunkt (UTC-ms) | `stable_min_history_min` Minuten Historie | Zeigt nie mehr Stabilität als belegt. Grundlage sind die gespeicherten `rating_changed`-Ereignisse der Diagnose-Engine (höchstens 14 Tage zurück) und die Erfassungslücken; eine Störung beginnt mit `to_level` `warning`/`critical` und endet mit `normal`. Ohne jede Bewertung: `insufficient_data`. Lief AZD nicht durchgehend, gilt höchstens „seit diesem Start“ (`at_least`). Offene und beendete Infrastrukturprobleme zählen als Störung. Nur ohne `ieee` und für Zeiträume, die jetzt enden; sonst `unavailable`. Berechnung `stable_since()` in [`compute.py`](../core/src/azd_core/metrics/compute.py). |

### Antwortzeitverlauf

**Was:** `stats/series` liefert für Diagramme Median und p95 der Antwortzeit je Zeitabschnitt, für ein Gerät (`ieee`) oder die ganze Instanz ([`series.py`](../core/src/azd_core/metrics/series.py)). **Warum:** Die Oberfläche rechnet keine Statistik ; sie zeichnet nur, was der Core liefert.

| Regel | Festlegung |
|---|---|
| Zeitraum und Auflösung | wie `stats/summary`: `period` oder `from`/`to`; gelesen werden 5-Minuten-Werte bis 2 Tage, darüber Stundenwerte. Reichen die 5-Minuten-Werte wegen Löschung nicht bis zum Anfang zurück, gilt dieselbe [automatische Auflösung](#statistik-abfragen) wie bei `stats/summary`: Stundenwerte, wenn sie den Zeitraum abdecken, sonst die Auflösung, die weiter zurückreicht (Test: `tests/core/test_metrics_series.py`) |
| Zeitabschnitte | Der Zeitraum wird in gleich lange Abschnitte aus ganzen Intervallen geteilt, höchstens `max_points` (Standard 150, höchstens 500). Beispiele mit Standard: 1 h → 5 min, 24 h → 10 min, 7 d → 2 h, 14 d → 3 h je Abschnitt (rund 12, 144, 84, 112 Abschnitte). Weil der Zeitraum wie bei `stats/query` auf ganze Intervalle erweitert wird, kommt meist ein Abschnitt hinzu; der letzte kann kürzer sein und enthält das laufende Intervall. Jeder Abschnitt steht in `points[]`, auch ohne Daten |
| Werte je Abschnitt | Dauerklassen aller Intervalle und (ohne `ieee`) aller Geräte werden addiert; `p50`, `p95` nach derselben Methode wie [`response_time`](#antwortzeit-histogramme-und-genauigkeit), `max` exakt, `n` beantwortete Anfragen, `attempts` und `unanswered` aus `request_outcome`. Stammen Perzentile nur aus einem Teil der Werte (Intervalle vor Schema 4), nennt `reason` das und `complete` der Reihe ist `false` |
| Zustand je Abschnitt | `ok`; `insufficient_data` (weniger als `min_samples` beantwortete Anfragen, kein Wert, `n` bleibt); `outage` (mindestens `min_samples` Anfragen, keine beantwortet; mit weniger unbeantworteten Anfragen `insufficient_data`); `not_recorded` (keine Daten und Überschneidung mit einer Erfassungslücke aus `gaps`; eine Lücke ohne Ende reicht bis zum Ende des Zeitraums); `no_data` (sonst). Fehlende Werte sind `null`, nie 0. Lücken sind weder Verlust noch Ausfall |
| Gesamtzustand | `state` `ok`, sobald ein Abschnitt einen Wert hat; sonst `insufficient_data`, `not_supported` (Fähigkeit `round_trips` nicht unterstützt) oder `no_data`, jeweils mit `reason` |
| Herkunft | `provenance` `["measured"]`, Einheit `ms`; Beobachtungszeit `start`/`end` je Abschnitt |
| Last | Die Oberfläche liest die Reihe je nach Zeitraum alle 1 min (1 h), 5 min (24 h) oder 15 min (7 d, 14 d) neu, dazu nach Wiederverbindung und Rückkehr auf die Seite. Der Speicher summiert alle Geräte je Abschnitt in SQL (`max_slices`, [Statistik-Abfragen](#statistik-abfragen)): je Art kommt nur eine Zeile je Abschnitt in Python an statt einer je Gerät und Intervall. Die Antwort hat rund 25 KiB. Gemessen (Entwicklungsrechner, SQLite mit 499 Geräten, je Intervall Antwortzeiten, Anfrageergebnisse und LQI; jeweils beste von drei Abfragen): 24 h 2,08 → 0,69 s, 7 d 2,00 → 0,70 s, 1 h 0,11 → 0,03 s, ein Gerät unverändert rund 5 ms; die Antworten waren vorher und nachher gleich. Die Arbeit läuft im Speicher-Thread, nicht in der Event-Loop |

### Zeitanteile von Aufgaben

**Was:** Dauern, die Aufgaben und Verlauf je Aufgabe zeigen (`times`, [API](API.de.md#aufgaben-und-verlauf)). **Warum:** Wartezeiten dürfen nicht als Antwortzeit des Geräts erscheinen, und angezeigte Zahlen brauchen Quelle und Methode. Es sind Einzelwerte einer Aufgabe, keine Statistik; sie gehen nicht in `stats/summary` ein.

| Wert | Quelle | Methode | Einheit | fehlt, wenn |
|---|---|---|---|---|
| `total_ms` | AZD | Ende − Anlegen der Aufgabe | ms | Aufgabe aktiv oder nur beobachtet (`total_reason` `observed_end_only`) |
| `queue_ms` | AZD | Warten auf freien Funk der Instanz (Funkkoordinator), monotone Uhr | ms | nie gewartet: `0` |
| `wake_ms` | AZD | Warten auf das Aufwachen eines Batteriegeräts | ms | kein Batteriegerät |
| `response_ms` | AZD, gemessen | erstes Senden bis zur ersten Gerätenachricht | ms | keine Antwort |
| `radio_ms` | Sammler | `ROUND_TRIP_TIME` (`rtt_ms`, Adapter einschließlich Warteschlange von zigbee-herdsman) des Geräts ab dem ersten Senden; Näherung | ms | kein Sammlerwert (`radio_reason` `no_collector_data`) |
| `z2m_ms` | berechnet | `response_ms` − `radio_ms` (MQTT und Zigbee2MQTT), nicht kleiner als 0 | ms | einer der beiden Werte fehlt |

### Testergebnisse (aktive Tests)

**Was:** Antwortzeiten und Fehlercodes der aktiven Tests ([API](API.de.md#aktive-tests)). **Warum:** Angezeigte Zahlen brauchen Quelle, Methode und Zeitraum. Es sind Werte eines Tests im Ergebnis der Aufgabe (Verlauf, `azd-operations.json`), keine Statistik; sie gehen nicht in `stats/summary` ein. Ergebnisse der Hintergrundprüfungen stehen in `azd-background.json` neben der Datenbank (höchstens 2000 je Instanz, geschrieben frühestens 15 min nach einer Änderung und beim Beenden, [API](API.de.md#aktive-tests)).

| Wert | Quelle | Methode | Einheit | Zeitraum | fehlt, wenn |
|---|---|---|---|---|---|
| `answers[].ms` | AZD, gemessen | Senden von `<name>/get` bis zur Gerätenachricht mit dem abgefragten Schlüssel (enthält MQTT und Zigbee2MQTT), monotone Uhr | ms | eine Abfrage | keine Antwort (`code`) |
| `answers[].radio_ms` | Sammler | `ROUND_TRIP_TIME` des Geräts ab dem Senden (0,25 s Toleranz) | ms | eine Abfrage | kein Sammlerwert |
| `answers[].code`, `status` | Zigbee2MQTT (`bridge/logging`), AZD | Einordnung des Fehlertexts (`no_route`, `mac_no_ack`, …; Coordinator-Status wie `zstack:0xcd`); `timeout` nach `test_answer_timeout_s` | – | eine Abfrage | Antwort erhalten |
| `median_ms`, `max_ms` | berechnet | Median bzw. Maximum der beantworteten Abfragen eines Geräts | ms | ein Test | keine Antwort |
| `slowest_ms` (Routertest) | berechnet | größtes `max_ms` aller Geräte | ms | ein Test | keine Antwort |
| `offline_suspected` | berechnet | keine Antwort und seit `offline_quiet_s` keine passive Nachricht | – | Test | Antwort erhalten (`null`) |
| `wake_wait_ms`, `radio_wait_ms` (Wake-up-Test) | AZD | Warten auf das Aufwachen bzw. auf freien Funk; zählen nie zur Antwortzeit | ms | eine Probe | – |
| `sections.z2m_mqtt_ms` (Ende-zu-Ende) | berechnet | `ms` − `radio_ms` | ms | eine Abfrage | kein Sammlerwert |

### Relative Kanalenergie (Energy Scan)

**Was:** Empfangsenergie je Zigbee-Kanal 11–26, gemessen vom Coordinator während eines Energy Scans ([API](API.de.md#energy-scan-und-kanalanalyse)). **Warum:** Hinweis auf Störungen durch WLAN, Bluetooth oder Mikrowellen vor einem Kanalwechsel.

| Wert | Quelle | Methode | Einheit | Zeitraum | fehlt, wenn |
|---|---|---|---|---|---|
| `values["<kanal>"]` | Coordinator (Z-Stack, `ZDO_MGMT_NWK_UPDATE_NOTIFY`) | Mittel der Rohwerte 0–255 über `sweeps` Durchläufe, × 100 / 255, eine Nachkommastelle | % (relativ, keine dBm) | Messdauer je Kanal nach `duration_exp` (bei 4 rund 0,25 s), Zeitpunkt `at` | Kanal nicht gemeldet: `null`, nie 0 |

Der Betriebskanal enthält den eigenen Zigbee-Verkehr und ist deshalb höher. Eine Messung ist eine Momentaufnahme; die Empfehlung braucht mehrere Messungen zu verschiedenen Tageszeiten (`recommendation`) und bewertet keine Einzelmessung mit Rot/Gelb. WLAN-Kanäle 1, 6 und 11 werden nur als Frequenzlage angezeigt (`wifi_overlap`: 1 → 11–14, 6 → 16–19, 11 → 21–24), nicht gemessen.

**Speicherort:** `azd-energy-scan.json` neben der Datenbank (`version` 1, `installation_id`, `scans` älteste zuerst, `interventions` je Instanz, `last_interruption`), atomar geschrieben. Sie ist Teil der HA-Sicherung des Ordners `/config/azd/`.

### Entitätswerte

**Was:** Werte der HA-Entitäten ([`automation/values.py`](../core/src/azd_core/automation/values.py)). **Warum:** Automationen brauchen wenige, eindeutig definierte Diagnosewerte; jeder ist eine Sicht auf eine Kennzahl oben oder auf die Diagnose-Engine, keine neue Statistik. Gemeinsam: fehlt ein Wert, ist er `null` mit `state` und `reason`; `provenance` und `observed_at` stehen dabei. Keine Messwerte der Geräte (Test `test_values_carry_no_sensor_data`).

| Wert | Quelle | Methode | Zeitraum | Einheit | fehlt, wenn |
|---|---|---|---|---|---|
| `network_state` | letzte Hintergrundbewertung (`counts`), offene Infrastrukturprobleme (`coordinator_unresponsive`, `mass_outage`, `host_transport`, `z2m_offline`) | `critical` bei offenem Problem, sonst schlechteste Kategorie unter `critical`, `warning`, `watch`; `ok` nur, wenn mindestens ein Gerät `ok` ist | `period` der Engine (Standard 24 h) | – | noch keine Bewertung (`unavailable`) oder kein Gerät bewertbar (`insufficient_data`) |
| `conspicuous_devices` | wie oben | Anzahl `critical` + `warning` | wie oben | Geräte | noch keine Bewertung oder kein Gerät bewertet (dann `insufficient_data`, nicht 0) |
| `coordinator` | `coordinator_state` der Eigendiagnose | `true` bei `ok`, `false` bei `unresponsive`; `observed_at` = Zeit des letzten Funk-Frames (`last_frame_at`), nicht der Abfrage | aktuell | – | Zigbee2MQTT offline, Erfassung gestört, noch kein Frame (`reason` von dort) |
| `response_time` | [`response_time`](#katalog) | `p50` (Attribute `p95`, `max`, `n`) | 1 h (`ENTITY_PERIOD`) | ms | wie die Kennzahl |
| `unanswered_requests` | [`unanswered_requests`](#katalog) | `share` (Attribute `count`, `attempts`) | 1 h | % | wie die Kennzahl |
| `retry_rate` | [`retries`](#katalog) | `rate` (Attribute `total`, `requests`, `max`) | 1 h | Wiederholungen je Anfrage | wie die Kennzahl; nur Z-Stack |
| `bottleneck_routers` | `routing/routers` | Anzahl `bottlenecks` (Attribut `critical_dependencies`) | 1 h | Router | Routing-Zustand nicht `ok` |
| `devices_total`, `devices_online`, `devices_offline`, `devices_unknown`, `devices_missing`, `devices_excluded` | Verfügbarkeit laut Inventar, bekannte Geräte ([Ausfälle](#ausfälle)), wirksames Profil ([`device_status.py`](../core/src/azd_core/device_status.py)) | Anzahl Geräte je Zustand ohne Coordinator (Attribut `devices`, bei `devices_total` `counts`); `availability_check` aus, `regularly_unpowered` oder `disabled` heißt ausgeschlossen | aktuell | Geräte | Zigbee2MQTT oder ZHA nicht erreichbar oder noch keine Geräteliste (`unavailable`); online und offline auch, wenn für kein Gerät eine Verfügbarkeit gemeldet wird (`insufficient_data`) |
| `network_problem`, `communication_failure` | offene Infrastrukturprobleme wie bei `network_state`; Verfügbarkeit | `network_problem`: irgendeines davon; `communication_failure`: `coordinator_unresponsive`, `z2m_offline`, `zha_offline` oder alle aktiv geprüften Geräte offline (mindestens 3) (Attribut `causes`) | aktuell | – | kein Problem offen und Zigbee2MQTT oder ZHA nicht erreichbar |
| `category` (Gerät) | `diagnostics/evaluate` mit `ieee` | Kategorie (Attribute `level`, `flags`, `profile`) | `period` der Engine | – | Gerät nicht bewertet |
| `router_uses` (Router) | `routing/routers` | `uses` (abhängige Geräte); `0`, wenn der Router im Zeitraum nie letzter Hop war (`note`) | 1 h | Geräte | Routing-Zustand nicht `ok` oder Gerät dort unbekannt |

## Diagnoseprofile

Grenzwerte und Überwachungsfunktionen je Gerätetyp und Gerät. Code: [`azd_core/profiles/`](../core/src/azd_core/profiles/). Die Profile sind Teil des versionierten Konfigurationsmodells (Abschnitt `diagnostics` in `CoreConfig`) und werden in Home Assistant in `.storage/azd.settings` gespeichert (zusammen mit `storage`, `metrics` und `operations`). Ist dort beim Laden ein Abschnitt ungültig, gilt nur für ihn der Standard; sein gespeicherter Inhalt bleibt unverändert unter `rejected` erhalten und wird vom nächsten Speichern nicht überschrieben. Die Bewertung selbst (Flags, Kategorien) steht im Abschnitt [Diagnose-Engine](#diagnose-engine); hier stehen Felder, Vererbung, Zuordnung und Vorschläge.

### Aufbau

```json
{
  "version": 1,
  "global": {"<Feld>": "<Wert>"},
  "instances": {
    "<instance_id>": {
      "settings": {},
      "profiles": {"<profil_id>": {"name": "…", "settings": {}}},
      "devices": {"0x…": {"profile": "auto", "settings": {}}}
    }
  }
}
```

- Jede Ebene speichert nur, was auf ihr gesetzt ist. Ein leerer Wert (`null`, `""`) erbt und wird nicht gespeichert; Geerbtes wird nie eingefroren, spätere Änderungen der Eltern wirken also weiter.
- Profile, Geräteeinstellungen und Zuordnungen gelten je Instanz. Geräte sind per IEEE adressiert, ein Umbenennen in Z2M ändert nichts. Einträge nicht (mehr) konfigurierter Instanzen bleiben erhalten wie die Historie; in HA kommen die Instanzen erst nach dem Laden der Einstellungen hinzu.
- `profile` eines Geräts: `auto` (Standard, automatische Zuordnung), `none` (kein Profil, nur globale und Instanzwerte) oder eine Profil-ID. `auto` und `none` sind als Profil-ID gesperrt.
- Grenzen: höchstens 100 eigene Profile und 2000 Geräteeinträge je Instanz; Profil-ID `[a-zA-Z0-9_-]{1,64}`; Name höchstens 100 Zeichen, bei eigenen Profilen Pflicht, bei Standardprofilen optional (sonst übersetzter Name in der Oberfläche).

### Vererbung

Reihenfolge vom allgemeinen zum besonderen: eingebauter Standard (`default`) → `global` → `instance` → eingebaute Werte des Standardprofils (`standard_profile`) → eigene Werte des Profils (`profile`) → `device`. Jeder effektive Wert trägt seine Quelle (`{"value", "source"}`).

**Kopplung:** Ist `watch_ms` bzw. `watch_p95_ms` auf keiner Ebene gesetzt, aber `response_ms` bzw. `response_p95_ms`, folgt die Watch-Grenze der Antwortgrenze und trägt `coupled_to`. Beispiel: Thermostat mit 1500/25000 ms hat Watch 1500/25000 ms, 600 ms sind also kein `watch`. Ein ausdrücklich gesetzter Watch-Wert erbt unabhängig.

**Konsistenz:** In jeder effektiven Kombination gilt `watch_ms ≤ response_ms`, `watch_p95_ms ≤ response_p95_ms` und `failed_pct ≤ failing_pct`. Geprüft werden die globalen Werte (allein und mit jedem Standardprofil, für Instanzen ohne eigene Ebene), jede Instanz, jedes Profil (eingebaut und eigen) und jedes gespeicherte Gerät; ein Gerät auf `auto` gegen jedes Standard- und Rückfallprofil. Eine widersprüchliche Änderung wird ganz abgelehnt, der alte Stand bleibt.

### Felder

Bereiche inklusive; Ganzzahlfelder lehnen Bruchzahlen mit dem Feldnamen ab (ganzzahlige Gleitkommazahlen wie `10.0` werden als `10` gespeichert); `bool` gilt nicht als Zahl. Herkunft: Altprojekt = `diagnostic_policy.py` des Altprojekts, Entscheidung = bewusste Festlegung des Projekts, neu = mit Begründung. `null` als Standard heißt „nicht gesetzt, wird nicht bewertet“ (keine erfundenen Grenzwerte).

| Feld | Gruppe | Typ | Standard | Bereich | Einheit | Herkunft |
|---|---|---|---|---|---|---|
| `response_ms` | Antwortzeit | Zahl | 400 | 0–60000 | ms | Altprojekt (`LATENCY_SLOW_P50_MS`), Grenze für typische Antwortzeit (Median) |
| `response_p95_ms` | Antwortzeit | Zahl | 1000 | 0–60000 | ms | Altprojekt (`LATENCY_SLOW_P95_MS`) |
| `watch_ms` | Antwortzeit | Zahl | 200 | 0–60000 | ms | Altprojekt (`LATENCY_WATCH_P50_MS`), gelegentliche Verzögerung |
| `watch_p95_ms` | Antwortzeit | Zahl | 500 | 0–60000 | ms | Altprojekt (`LATENCY_WATCH_P95_MS`) |
| `failed_pct` | Verlust | Zahl | 10 | 0–100 | % | Altprojekt (`LATENCY_UNRELIABLE_FAIL_RATIO`) |
| `failing_pct` | Verlust | Zahl | 50 | 0–100 | % | Altprojekt (`LATENCY_FAILING_RATIO`) |
| `lost_pct` | Verlust | Zahl | 2 | 0–100 | % | Altprojekt (`LATENCY_LOSING_MIN_PCT`), verlorene Reports |
| `retry_pct` | Wiederholungen | Zahl | 20 | 0–100 | % | Altprojekt (`LATENCY_UNRELIABLE_RETRY_RATIO`) |
| `link_retry_pct` | Wiederholungen | Zahl | 30 | 0–100 | % | Altprojekt (`LATENCY_ZS_RETRY_RATIO`), Wiederholungen des Coordinators |
| `min_rssi` | Signal | Zahl | −85 | −130–0 | dBm | Altprojekt (`LATENCY_ZS_WEAK_RSSI`) |
| `min_lqi` | Signal | Ganzzahl | 50 | 0–255 | lqi | Altprojekt-Feld mit dem Standard der festen LQI-Stufen (unter 50 „schwach“); das Altprojekt hatte 55. Warnschwelle für `weak_signal`; die Anzeige-Stufen bleiben fest. Offen: ob das Feld einstellbar bleiben soll |
| `max_hops` | Hops | Ganzzahl | 4 | 1–32 | hops | Altprojekt (`LATENCY_FAR_HOPS`) |
| `report_interval_min` | Meldeintervall | Ganzzahl | `null` | 1–43200 | min | neu: hängt vom Gerätetyp ab, global daher nicht gesetzt; Batterie-Standardprofile siehe unten |
| `rejoins` | Netzbeitritte | Ganzzahl | 1 | 1–1000000 | Anzahl je gleitender Stunde | Altprojekt (dort je Health-Fenster); Zeitbezug eine gleitende Stunde im Zeitraum wie bei `route_changes`, Auflösung das Health-Intervall von Z2M (Standard 10 min) |
| `route_changes` | Routing | Ganzzahl | 20 | 0–1000000 | Anzahl/h | Altprojekt (`LATENCY_ROUTE_EVENTS_PER_HOUR`) |
| `availability_check` | Verfügbarkeit | bool | `true` | – | – | neu: der Z2M-Verfügbarkeitszustand wird ausgewertet, abschaltbar |
| `min_availability_pct` | Verfügbarkeit | Zahl | `null` | 0–100 | % | neu: Mindestanteil an Intervallen mit Lebenszeichen (Kennzahl `availability`); hängt vom Gerätetyp ab, daher nicht gesetzt |
| `regularly_unpowered` | Verfügbarkeit | bool | `false` | – | – | Entscheidung: Gerät wird regelmäßig vom Strom getrennt (Wandschalter), nur von Hand gesetzt; Wirkung unter [Regelmäßig stromlose Geräte](#regelmäßig-stromlose-geräte) |
| `min_samples` | Mindestmenge | Ganzzahl | 5 | 1–1000000 | Anzahl | Altprojekt (`LATENCY_MIN_SAMPLES`); ein gesetzter Wert ersetzt regelbezogene Mindestmengen |
| `background` | Prüfungen | bool | `false` | – | – | Entscheidung: Hintergrundprüfungen standardmäßig aus |
| `excluded_warnings` | Ausschlüsse | Liste | `[]` | Warnschlüssel unten | – | Altprojekt |
| `excluded_warnings_inherit` | Ausschlüsse | bool | – | – | – | neu: `true` neben einer eigenen Liste heißt „Liste des Elternteils verwenden, eigene Auswahl aufheben“ |

`route_changes` (Altprojekt 20/h) gilt je gleitender Stunde für die Gerätebewertung (`route_unstable`); das Flattern (12 Wechsel in 10 min) ist getrennt davon ein Hinweis `route_flapping` mit den Engine-Einstellungen `flapping_changes` und `flapping_window_min`.

### Warnungsausschlüsse

Schlüssel (Altprojekt, 19): `slow`, `watch`, `failing`, `unreliable`, `losing_reports`, `held_back`, `slow_route`, `route_unstable`, `path_varies`, `far`, `behind_weak_relay`, `link_retries`, `weak_signal`, `dup_repeats`, `rejoins`, `address_changes`, `silent`, `offline`, `not_answering`. `offline` (Verfügbarkeitswarnung) und `not_answering` (fehlende Antworten) sind getrennt. Ein Ausschluss entfernt nur das Flag, nie den Messwert.

Wirksam ist die Liste der spezifischsten Ebene, die `excluded_warnings` ohne `excluded_warnings_inherit: true` trägt (Gerät → Profil → Instanz → global → keine). Eine leere Liste ist eine eigene Auswahl „nichts ausschließen“ und keine Vererbung. `excluded_warnings_inherit: true` bewahrt die eigene Liste für ein erneutes Ausschalten der Vererbung. Das automatische Ausschalten der Vererbung beim Ändern der Auswahl ist Aufgabe des Editors; der Core speichert, was der Editor sendet. Die wirksame Liste samt Quelle (`source`) und ob die eigene Ebene erbt (`inherited`) liefert `diagnostics/effective` sofort nach jeder Änderung.

### Standard- und Rückfallprofile

Eingebaut und nicht gespeichert (kein Einfrieren). Eigene Werte überschreiben sie; „zurücksetzen“ entfernt die eigenen Werte, löschen lassen sie sich nicht. Die Profil-IDs vermeiden Sensornamen, damit keine API-Antwort einen enthält.

| ID | Art | Gerätetyp | eingebaute Werte | Herkunft |
|---|---|---|---|---|
| `router` | Standard | reiner Router (Repeater) | keine | Altprojekt (`routers`, ohne eigene Werte) |
| `light` | Standard | Lampe | keine | Altprojekt (`lights`) |
| `switched_light` | Standard, nur von Hand | Lampe am Wandschalter | `regularly_unpowered` `true` | neu: Nutzerentscheidung vom 2026-12-26; wird nie automatisch zugeordnet |
| `plug` | Standard | Steckdose | keine | Altprojekt (`plugs`) |
| `motion` | Standard | Bewegungsmelder | `report_interval_min` 1500 | Z2M-Standard `availability.passive.timeout` (1500 min) für Batteriegeräte |
| `climate_sensor` | Standard | Temperatursensor | `report_interval_min` 1500 | wie `motion` |
| `door_window` | Standard | Fensterkontakt | `report_interval_min` 1500 | wie `motion` |
| `remote` | Standard | Fernbedienung | keine | neu: Fernbedienungen senden nur bei Tastendruck, ein Meldeintervall wäre erfunden |
| `thermostat` | Standard | Heizkörperthermostat | `response_ms` 1500, `response_p95_ms` 25000, `report_interval_min` 1500 | Antwortgrenzen: neu; Beispielwerte des Altprojekts für Thermostate (DIAGNOSTIC_PROFILES.md, Prüfung 9). Das Standardprofil des Altprojekts war leer; die Übernahme als eingebauter Standard ist noch vom Nutzer zu bestätigen. Meldeintervall wie `motion` |
| `fallback_router` | Rückfall | Router ohne eindeutige Kategorie | keine | Festlegung des Projekts |
| `fallback_mains` | Rückfall | Endgerät mit Netzstrom | keine | Festlegung des Projekts |
| `fallback_battery` | Rückfall | Endgerät mit Batterie oder unbekannter Stromquelle | `report_interval_min` 1500 | Wert wie `motion` |

### Automatische Zuordnung

Aus Inventar-Merkmalen von `bridge/devices`: Gerätetyp, Stromquelle, Eingangs- und Ausgangscluster der Endpunkte und die Art der Exposes, reduziert auf Kategorien (`BridgeMirror.profile_tokens_of`, nur Namen, nie Messwerte). Reihenfolge der Regeln, die erste passende gilt:

| Regel | Profil | Grund (`reason`) |
|---|---|---|
| Typ `Coordinator` | `fallback_router` | `coordinator` |
| Expose `climate` oder Cluster `hvacThermostat` | `thermostat` | `category_heating` |
| Expose `light`, Cluster `lightingColorCtrl` oder `lightingBallastCfg` | `light` | `category_lighting` |
| Schalter (Expose `switch` oder Cluster `genOnOff`) **und** Messung (`power`/`energy`/`current` oder `seMetering`/`haElectricalMeasurement`), nicht Batterie | `plug` | `category_switched_metering` |
| nur ohne Aktor und ohne andere Sensoren (Wasser, Rauch, Gas, Vibration, CO): Bewegung (`occupancy`/`presence`, `msOccupancySensing`) | `motion` | `category_motion` |
| ebenso: Öffnungskontakt | `door_window` | `category_open_close` |
| ebenso: Expose `action` oder Batteriegerät, das `genOnOff`/`genLevelCtrl`/`genScenes`/`lightingColorCtrl` nur sendet | `remote` | `category_buttons` |
| ebenso: Temperatur/Feuchte (`msTemperatureMeasurement`, `msRelativeHumidity`) | `climate_sensor` | `category_climate` |
| Typ `Router` mit Definition, aber ohne funktionale Exposes (Untermerkmale neutraler Exposes wie `update` zählen nicht) | `router` | `dedicated_router` |
| sonstiger `Router`, auch ohne Definition (nicht unterstütztes Gerät) | `fallback_router` | `router_unclassified` |
| `EndDevice` mit Netzstrom | `fallback_mains` | `end_device_mains` |
| Netzstrom, Typ unbekannt | `fallback_mains` | `mains_type_unknown` |
| Batterie | `fallback_battery` | `end_device_battery` |
| Stromquelle unbekannt | `fallback_battery` | `power_source_unknown` |
| Gerät nicht im Inventar (nur vom Sammler gesehen) | `fallback_battery` | `no_inventory` |

`evidence` nennt die tragenden Merkmale (`cluster:<Name>`, `expose:<Kategorie>`, `output:<Cluster>`). Annahme: Bei unbekannter Stromquelle wird das nachsichtigere Batterie-Rückfallprofil gewählt, damit kein Gerät nach Netzgerät-Maßstäben falsch bewertet wird. Ein Schaltaktor ohne Messung (Relais, Unterputzschalter) erhält bewusst kein Steckdosenprofil, sondern `fallback_router`. Netzbetriebene Präsenzsensoren und Klimageräte erhalten `motion` bzw. `thermostat` und damit das Batterie-Meldeintervall von 1500 min; das ist für sie nachsichtig, erzeugt aber keine falsche Warnung (bei Bedarf eigenes Profil).

### Profilvorschläge

Nur lesend, nichts ändert sich vor `diagnostics/suggestion/apply`. Datengrundlage: Kennzahlen aus `stats/summary` über die letzten 14 Tage. Mindesthistorie 7 Tage (es gibt Daten im Bereich 14 bis 7 Tage vor jetzt) und mindestens 100 beantwortete Anfragen: fest. Das Fenster von 14 Tagen ist neu (längster Zeitraum von `stats/summary` mit festen Perioden) und ebenfalls fest. Methode (neu): vorgeschlagen werden die Obergrenzen der Histogrammklassen, in denen der beobachtete Median bzw. p95 liegt, also keine zusätzliche Marge; nur für Grenzen, die das Gerät heute überschreitet, und nur, wenn der Anteil unbeantworteter Anfragen höchstens dem effektiven `failed_pct` entspricht („zuverlässig“). Liegt ein beobachteter Wert über der größten Klasse (10 s), fehlt für dieses Feld die Obergrenze: Es steht in `out_of_range` und wird nicht vorgeschlagen, das andere Feld schon (so erhält ein Thermostat mit p95 über 10 s noch einen Median-Vorschlag). Ein Profilvorschlag nimmt die größte Klassenobergrenze der Geräte des Profils, die selbst genug zuverlässige Daten haben; liegt eines davon außerhalb, entfällt das Feld. Zustände: `suggested`, `within_limits`, `out_of_range`, `insufficient_history`, `insufficient_data`, `unreliable`; außer `suggested` ohne Werte.

## Diagnose-Engine

Bewertung jedes Geräts nach seinem wirksamen Diagnoseprofil. Code: [`azd_core/diagnosis/`](../core/src/azd_core/diagnosis/) (`rules.py` reine Regeln ohne Ein- und Ausgabe, `engine.py` Datenbeschaffung, Hysterese und Ereignisse, `health.py` Netzzustand aus `bridge/health` und `bridge/event`, `settings.py` Engine-Einstellungen). Grundlage sind dieselben Kennzahlen wie bei `stats/summary` ([Kennzahlen](#kennzahlen)); die Engine misst nichts selbst und sendet nichts an Zigbee2MQTT. Bewertungen werden nicht gespeichert, sondern bei jeder Abfrage aus den gespeicherten Daten neu berechnet; geänderte Grenzwerte wirken deshalb sofort auch rückwirkend. Gespeichert werden nur die Ereignisse `rating_changed` und `pairing_failed`.

### Kategorien

Jedes Gerät hat genau eine Kategorie: `critical`, `warning`, `watch`, `ok` oder `insufficient`. Die Kategorie folgt aus dem schwersten Grund (`severity` `critical` > `warning` > `watch`); Gründe mit `info` sind Hinweise und ändern die Kategorie nicht. Ohne Grund ist ein Gerät `insufficient`, solange es in der Einschwingzeit ist oder weniger Messwerte als `min_samples` hat (Grund `settling` bzw. `insufficient_data` mit `n of min_samples`), sonst `ok`. „Keine Daten“ ist nie „gesund“: fehlende Anfragen stehen unter `unrated` als `answers: not_measured` bzw. `not_supported`, fehlende Signalwerte als `signal: signal_unrated`.

**Backend ohne Antwortzeiten:** Kann das Backend einer Instanz Antworten grundsätzlich nicht messen (Funktion `response_times` fehlt), ist ein Gerät nie `ok`. Ohne Grund ist es `limited`, sobald es genug Messwerte hat oder nachweislich erreichbar ist, sonst `insufficient`. Nach einem Neustart endet die Einschwingzeit dann allein nach Zeit. Bei Zigbee2MQTT ändert sich nichts; dort kommt `limited` nie vor.

Für Ereignisse und Statusband gilt die Stufe `level`: `critical` → `critical`, `warning` → `warning`, alles andere → `normal`.

### Gründe

Jeder Grund trägt `code`, `exclusion` (Warnschlüssel, der ihn ausschließt), `severity`, `certainty` (`observed` Tatsache, `suspected` Vermutung, getrennt ausgewiesen), `cause`, `values` (Messwerte), `reference` (Grenzwerte samt Mindestmenge), `start`, `end` und für dauerabhängige Gründe `persistent` und `duration_ms`.

| Code | Bedingung (Grenzwerte aus dem Profil, sonst Engine-Einstellung) | Stufe | Ausschluss |
|---|---|---|---|
| `slow` | p50 ≥ `response_ms` oder p95 ≥ `response_p95_ms` der Antwortzeit, Routensuchen herausgerechnet | `warning`, wenn ≥ `persist_min` anhaltend, sonst `watch` | `slow` |
| `watch` | p50 ≥ `watch_ms` oder p95 ≥ `watch_p95_ms`, aber nicht `slow` | `watch` | `watch` |
| `failing` | ≥ `failing_min_attempts` Anfragen, unbeantwortet ≥ `failing_pct` %. Nicht mitgezählt (weder Versuch noch Fehlschlag, ausgewiesen unter `values.not_counted`): `coordinator_timeout` (kein Gerätefehler) und bei Endgeräten `expired` (schlafendes Gerät hat seinen Parent nicht rechtzeitig gefragt); bleibt nichts übrig: `unrated` `answers`/`only_not_device_failures` | `critical`, wenn anhaltend, sonst `watch` | `failing`; `not_answering` nimmt Fehlversuche ganz aus der Bewertung |
| `unreliable` | ≥ `unreliable_min_attempts` Anfragen (Zählung wie bei `failing`), unbeantwortet ≥ `failed_pct` % oder Wiederholungen ≥ `retry_pct` je 100 Anfragen; `values.by` nennt den Auslöser, `values.error_classes` die häufigste Fehlerklasse | `warning`, wenn anhaltend, sonst `watch` | `unreliable` |
| `losing_reports` | ≥ `losing_min_missed` verlorene Reports und Anteil ≥ `lost_pct` %, nur bei verlässlicher Zählung | `warning`, wenn anhaltend, sonst `watch` | `losing_reports` |
| `held_back` | p50 der Z2M-Verarbeitungszeit ≥ `held_back_ms` bei ≥ `held_back_min_reports` Werten; nicht bei Geräten mit `debounce` in `bridge/info` (ihre Zeit enthält die Entprellung): dann `unrated` `held_back`/`debounced` | `watch` | `held_back` |
| `weak_signal` | LQI-Mittel < `min_lqi` oder RSSI-Mittel ≤ `min_rssi`, nur wenn das Gerät direkt gehört wird: mit letzten Hops nur, wenn alle Frames im Zeitraum `self` hatten, sonst mittlere Hops < 1,5 (fest); nie aus der Coordinator-Sicht eines Relais. Ohne Hop-Werte und letzte Hops nur `suspected`, weil dann die Verbindung eines Relais gemeint sein kann | `info`, wenn alle Anfragen (≥ `min_samples`) beantwortet und Wiederholungen unter `retry_pct`/2 oder wenn nur `suspected` (fehlende Hop-Daten, etwa bei Adaptern ohne letzten Hop, machen kein Gerät auffällig), sonst `watch` | `weak_signal` |
| `far` | typische Hop-Zahl (häufigste, sonst Mittel) ≥ `max_hops` bei ≥ `far_min_samples` Werten, nur aus gemessenen Hops: direkt gehört oder Schätzung durch Route Records bestätigt (`values.basis` `direct`/`route`, [Hops](#hops)); unbestätigte Schätzungen ergeben keinen Grund, sondern `unrated` `far`/`hops_estimated` | `watch` | `far` |
| `route_unstable` | Routenwechsel (aufeinanderfolgende unterschiedliche bereinigte Route Records, Rohwerte höchstens 2 Tage) ≥ `route_events_min` und in einer gleitenden Stunde des Zeitraums ≥ `route_changes` (Spitzen zählen, kein Mittel über den Zeitraum); `values` `max_per_hour`, `hour_start`, `hour_end`, `reference.window` `sliding_hour`; `route_changes` 0 schaltet die Prüfung ab | `watch` | `route_unstable` |
| `route_flapping` | ≥ `flapping_changes` (12) Routenwechsel in einem gleitenden Fenster von `flapping_window_min` (10) min (11 ergeben noch keinen Hinweis) | `info` | `route_unstable` |
| `path_varies` | ≥ `path_varies_min_frames` (20) Frames mit letztem Hop und kein letzter Hop mit ≥ `path_varies_share_pct` (70) % Anteil | `info` | `path_varies` |
| `slow_route` | Gerät hinter einem Relais mit `slow`, `failing` oder `unreliable` (Relais aus der letzten Route, sonst letzter Hop mit ≥ 50 % Anteil); `values` `relay`, `relay_name`, `relay_category`, `relay_flags`, `via` (`route_record`/`last_hop`). Wird auch berechnet, wenn nur das Gerät abgefragt wird | `watch`, `suspected` | `slow_route` |
| `behind_weak_relay` | Relais wie bei `slow_route` mit beobachtetem `weak_signal` | `info` | `behind_weak_relay` |
| `route_search` | Bestätigungen mit `NWK_NO_ROUTE` ≥ `route_search_ms`; diese Werte fehlen in p50/p95 | `info`, `suspected` | – |
| `dup_repeats` | ≥ `dup_min` wiederholte Report-Nummern | `watch` | `dup_repeats` |
| `offline` | Z2M-Verfügbarkeit `offline` (nur bei `availability_check` und Zeiträumen, die jetzt enden); Dauer = jetzt − späterer Zeitpunkt aus „offline gemeldet“ und letztem Lebenszeichen; ohne beide unbekannt und damit nicht dauerhaft | `critical`, wenn ≥ `persist_min`, sonst `watch` | `offline` |
| `was_offline` | Ausfälle laut Backend, die im Zeitraum liegen oder hineinreichen und vorbei sind (nur bei `availability_check`; bei älteren Zeiträumen auch ein am Ende noch laufender). Keine eigene Mindestdauer: Was offline ist, entscheiden die Zeiten von Zigbee2MQTT bzw. ZHA. `values` `count`, `total_ms`, `longest_ms`, `last_start`, `last_end`, `last_ms`, siehe [Ausfälle](#ausfälle) | `watch` | `offline` |
| `missing_reports` | Profil erwartet `report_interval_min` und seit dem letzten Lebenszeichen ist mindestens ein Intervall vergangen (wie Kennzahl `missing_reports` `count` ≥ 1); ohne bekanntes Lebenszeichen `unrated` `missing_reports`/`no_sign_of_life` | `warning` | `silent` |
| `low_availability` | Lebenszeichen-Anteil < `min_availability_pct` | `watch` | `offline` |
| `unpowered` | nur mit `regularly_unpowered`: gerade nicht erreichbar oder Fehlversuche in Zeiten ohne Lebenszeichen; `values` `now`, `last_seen`, `failed`, `no_route` | `info`, `suspected` | – |
| `long_silent` | nur mit `regularly_unpowered`: seit mindestens 7 Tagen kein Lebenszeichen | `watch` | `silent` |
| `unpowered_router` | nur mit `regularly_unpowered`: andere Geräte sind von diesem Router abhängig (Grenzen wie bei der Router-Nutzung); `values.devices` | `info` | – |
| `rejoins` | höchste Zunahme von `leave_count` (Austritte, auf die eine Neuanmeldung folgt) laut `bridge/health` innerhalb einer gleitenden Stunde im Zeitraum ≥ `rejoins` und > 0 (`values` `count` = Höchstwert je Stunde, `total` = Zunahme im Zeitraum, `hour_start`; `reference.window` `sliding_hour`). Die Zeit einer Zunahme ist der Empfang des `bridge/health`, das sie zeigt; dieselbe Auswertung im Core gilt für alle Ansichten | `watch` | `rejoins` |
| `address_changes` | Zunahme von `network_address_changes` laut `bridge/health` im Zeitraum > 0 | `watch` | `address_changes` |
| `silent_router` | Router mit `messages` = 0 in `bridge/health` | `watch` | `silent`, `not_answering` |
| `pairing_failed` | gescheiterte Kopplung | `watch`, `suspected` | – |

Empfehlungen (`recommendations`) sind keine Gründe: `interference_or_distance`, wenn das Signal gut ist (LQI ≥ `min_lqi`, RSSI über `min_rssi`, ≥ `min_samples` Werte) und die Wiederholungen trotzdem ≥ `retry_pct` liegen.

Abweichungen vom Altprojekt: Hops und Signal werden als Mittelwert statt als typischer Wert bewertet (Kennzahlen); die Wiederholungsquote bezieht sich auf Anfragen statt auf Frames; `weak_signal` gilt nur für direkt gehörte Geräte, weil der Coordinator sonst die Verbindung des letzten Routers misst.

### Ausfälle

**Was:** AZD speichert jeden Wechsel zwischen `online` und `offline`, den Zigbee2MQTT oder ZHA für ein Gerät meldet ([`outages.py`](../core/src/azd_core/outages.py)). **Warum:** Der letzte Status allein verschweigt einen Ausfall, sobald das Gerät wieder da ist.

- **Speicher `azd-availability.json`** neben der Datenbank: je Instanz `changes` (`{ieee: [[at, state], …]}`, höchstens 500 je Gerät), `blind` (Zeiten ohne Beobachtung) und `blind_since`. Aufbewahrung wie die 5-Minuten-Werte (14 Tage); der letzte Status eines Geräts bleibt.
- **Bekannte Geräte** stehen in derselben Datei als `known` (`{ieee: [name, missing_since]}`). Ein Gerät kommt mit abgeschlossenem Interview hinzu. Fehlt es im Inventar, wird `missing_since` gesetzt, außer Zigbee2MQTT hat das Entfernen bestätigt (`bridge/response/device/remove`) oder ZHA hat es gemeldet, jeweils innerhalb von 10 Minuten; dann entfällt der Eintrag. Ein unvollständiger ZHA-Abruf wird nicht verglichen. Der Eintrag bleibt ohne Frist, bis das Gerät wieder da ist oder `availability/confirm_missing` ihn entfernt.
- **Ohne Beobachtung** ist die Zeit, in der AZD, Zigbee2MQTT oder ZHA nicht lief oder die Verbindung zum Broker fehlte. Sie zählt nie als Ausfall.
- **Vorgefundener Status:** Danach meldet das Backend jedes Gerät neu. Ein Status aus dieser Zeit und den 60 s danach heißt im Verlauf `exact: false`, weil der Wechsel früher gewesen sein kann. Beginnt ein Ausfall so, nennt `was_offline` ihn nicht; ein Gerät, das gerade offline ist, bekommt weiter `offline`.
- Endet ein Ausfall ohne Beobachtung, gilt er nur bis zum Beginn dieser Zeit als bekannt.

### Regelmäßig stromlose Geräte

**Was:** Mit `regularly_unpowered` bewertet die Engine ein Gerät nur für die Zeit, in der es zu hören war ([`power.py`](../core/src/azd_core/diagnosis/power.py)). **Warum:** Eine Lampe hinter einem Wandschalter ist oft zu Recht nicht erreichbar; Anfragen in dieser Zeit sagen nichts über das Netz. In einem echten Mitschnitt (2026-12-24, 31,6 min) kamen alle 25 Bestätigungen `NWK_NO_ROUTE` von vier solchen Lampen, die in der ganzen Zeit keinen Frame sendeten.

- **Ohne Lebenszeichen** heißt: mindestens 15 min lang kein Speicherintervall mit Lebenszeichen (Arten wie bei der Kennzahl `availability`), in `5m`-, ab 2 Tagen in `1h`-Auflösung. Die Intervalle direkt davor und danach zählen dazu, weil der Strom irgendwo darin aus- oder anging. Die Verfügbarkeit von Zigbee2MQTT ist dafür nicht nötig.
- **Nicht gezählt** werden in dieser Zeit unbeantwortete Anfragen, ihre Wiederholungen und lange Bestätigungen, auch nicht für die Dauer einer Störung. Antworten, Signal und Fehlversuche im Betrieb zählen wie sonst.
- **Entfallen:** `offline`, `was_offline`, `missing_reports`, `low_availability` und `silent_router`. Dafür gibt es die Hinweise `unpowered` und `unpowered_router`.
- **`long_silent`:** „Stromlos“ und „defekt“ sehen gleich aus, deshalb nach 7 Tagen ohne Lebenszeichen `watch`. Nach einem Neustart kommt der Zeitpunkt aus den Stundenwerten der letzten 14 Tage; ohne Lebenszeichen darin zählt der älteste Wert des Geräts.
- Das Gerät zählt nicht zu `mass_outage`, weder als Ausfall noch als Bezug.
- Gespeicherte Werte und die Kennzahlen (`stats/summary`) bleiben unverändert, ebenso die Mindestbedingungen der Profilvorschläge. Ein Ausfall unter 15 min und ein Ausfall im Betrieb über 15 min lassen sich nicht vom Ausschalten unterscheiden.

### Ausschlüsse und Mindestmengen

Ein ausgeschlossener Warnschlüssel (`excluded_warnings`) entfernt nur den Grund; er steht mit `excluded_by` unter `excluded`, der Messwert bleibt in den Kennzahlen. Die Regel-Mindestmengen (`failing_min_attempts`, `unreliable_min_attempts`, `route_events_min`, `far_min_samples`) gelten, solange das Gerät kein eigenes `min_samples` hat; ein eigenes (Geräte- oder Profilebene) ersetzt sie. Liegt die Gesamtzahl der Messwerte unter einem eigenen `min_samples`, oder ist das Gerät in der Einschwingzeit, entfallen alle messwertbasierten Gründe (`slow`, `watch`, `failing`, `unreliable`, `losing_reports`, `held_back`, `route_unstable`, `far`, `weak_signal`, `dup_repeats`, `route_search`) und stehen unter `suppressed`; Tatsachen von Zigbee2MQTT (`offline`, Health, Pairing) bleiben.

Feste Werte (neu, nicht einstellbar): ein Gerät gilt ab mittleren 1,5 Hops als „über Router gehört“, sofern keine letzten Hops vorliegen (sonst, sobald ein Frame nicht `self` hatte); „überträgt zuverlässig trotz schwachem Signal“ heißt alle Anfragen beantwortet und Wiederholungen unter der Hälfte von `retry_pct`; eine zweite Fehlerklasse wird genannt, wenn sie mindestens ein Drittel der Fehlschläge ausmacht; Rohwerte (Routensuche, Routenwechsel) werden höchstens 2 Tage zurück gelesen.

Vorrang der Regel-Mindestmengen: Mit Standard-`min_samples` 5 ist ein Gerät mit 4 Anfragen, davon 2 unbeantwortet, `failing` und nicht `insufficient`.

### Dauer, Hysterese, Einschwingzeit

- **Dauer:** Für `failing`, `unreliable`, `slow` und `losing_reports` misst die Engine die längste ununterbrochene Folge gestörter Speicherintervalle (`5m`, ab 2 Tagen `1h`) im Zeitraum; Lücken dazwischen zählen nicht mit. Gestört ist ein Intervall, das für sich die Profilgrenze erreicht: Anteil unbeantworteter Anfragen (ohne `coordinator_timeout`, bei Endgeräten ohne `expired`) ≥ `failed_pct`, Wiederholungen je Anfrage ≥ `retry_pct`, mindestens ein verlorener Report, bzw. Mittel ≥ `response_ms` oder Maximum ≥ `response_p95_ms`. Ab `persist_min` ist die Störung `persistent`; eine kurze Störung bleibt `watch`. Ohne messbare Dauer gilt sie als kurz. Die Quote selbst gilt über den ganzen Zeitraum; ein kurzer Totalausfall in 24 h kann darunter bleiben.
- **Hysterese:** Eine neue Stufe wird erst gemeldet, wenn sie `hysteresis_evaluations` Auswertungen in Folge gilt; dann entsteht ein Ereignis `rating_changed`. Der Zustand der Hysterese übersteht Neustarts (siehe unten, `azd-diagnosis.json`). Verschwindet ein gestörtes Gerät (entfernt), schließt ein `rating_changed` mit `category` `removed` die Störung. Die Auswertung läuft alle `evaluate_every_min` Minuten über den Zeitraum `period` (Hintergrundschleife prüft alle 30 s; im Replay auf der Replay-Uhr im Ingest-Pfad, deterministisch).
- **Einschwingzeit:** Nach einem Neustart von Zigbee2MQTT (`bridge/state` offline → online, im Arbeitsspeicher und als Ereignis `z2m_restarted`) oder Coordinator (`coordinator_reset`) ist ein Gerät `settling`, bis `settle_min` vergangen sind und seit dem Neustart `min_samples` Messwerte vorliegen. Ein neuer Lauf nur des Sammlers (`collector_restarted`, etwa nach Neuinstallation oder Aktualisierung, während Zigbee2MQTT online bleibt) löst keine Einschwingzeit aus: Am Funknetz ändert er nichts, die Bewertung läuft mit den vorhandenen Daten weiter; seine Aufzeichnungslücke bleibt als `data_gap` (`source` `collector_restart`) erfasst. **Warum:** Nach einer Neuinstallation des Sammlers standen sonst alle Geräte auf „Zu wenig Daten“, obwohl Stunden Verlauf gespeichert waren. Grenze: Startet Zigbee2MQTT neu, während AZD nicht läuft, sieht AZD weder `bridge/state` offline noch `z2m_restarted`; dann gibt es keine Einschwingzeit.
- **Bewertung vor dem Neustart:** Hätte ein Gerät in der Einschwingzeit keinen eigenen Grund (Kategorie `insufficient` nur wegen `settling`), zeigt die Engine seine Bewertung über einen gleich langen Zeitraum, der unmittelbar vor dem Neustart endet. Sie wird wie jede Bewertung aus den gespeicherten Werten berechnet (nichts zusätzlich gespeichert) und trägt `before_restart` `{restart_at, cause, start, end}`; `start`/`end` des Geräts sind dann die des früheren Zeitraums, der Grund `settling` steht zuletzt in `reasons`. War das Gerät auch davor nicht bewertbar (zu wenig Werte, oder noch in der Einschwingzeit eines früheren Neustarts), bleibt es `insufficient`. Tatsachen nach dem Neustart (z. B. `offline`) gehen vor: Dann gilt die aktuelle Bewertung. Sobald seit dem Neustart genug Messwerte vorliegen, bewertet die Engine neu. Die Hintergrundbewertung lässt Geräte mit `before_restart` in der Hysterese aus: Die angezeigte alte Bewertung erzeugt kein `rating_changed` und damit keine Benachrichtigung, weder eine neue Störung noch eine Entwarnung. **Warum:** Selten sendende Geräte standen nach jedem echten Neustart lange als „Zu wenig Daten“ da, und eine gemeldete Störung konnte während der Einschwingzeit als behoben und danach erneut gemeldet werden.
- **Hysterese über Neustarts (`azd-diagnosis.json`):** Je Gerät merkt die Engine die zuletzt gemeldete Stufe und eine noch wartende Stufe mit ihrer Zahl an Auswertungen ([`state.py`](../core/src/azd_core/diagnosis/state.py)). Gespeichert werden je Instanz `saved_at` und nur Geräte, die nicht „normal ohne wartende Stufe“ sind (`{ieee: [gemeldet, wartend, Anzahl]}`), in `azd-diagnosis.json` neben der Datenbank (HA `/config/azd/`). **Warum:** Aus den Ereignissen `rating_changed` allein ließ sich nur die gemeldete Stufe wiederherstellen; eine wartende Stufe begann nach jedem Neustart von vorn, und eine offene Störung ging verloren, wenn Größengrenze oder Aufbewahrung ihr Ereignis gelöscht hatten. **Schreiblast:** geschrieben wird nur nach einer Änderung der Bewertungszustände oder der Instanzen, frühestens 15 min nach ihr (Änderungen dazwischen teilen sich einen Schreibvorgang) und beim Beenden, atomar; ohne gestörtes Gerät und ohne entfernte Instanz entsteht keine Datei. Eine Instanz kommt erst nach vollständiger Wiederherstellung in die Datei; bis dahin bleibt ihr alter Eintrag unverändert. Beim Start gilt die Datei; Ereignisse `rating_changed` nach ihrem `saved_at` (Absturz nach einer Änderung) setzen die gemeldete Stufe und verwerfen die wartende. Ohne Eintrag der Instanz in der Datei (erster Start nach dem Update) wird wie bisher aus den Ereignissen wiederhergestellt. Einträge gelöschter Instanzen fallen beim Start weg; unlesbare Dateien werden als `.broken` beiseitegelegt, ungültige Einträge übersprungen (höchstens 20 000 Geräte). Ohne Datenbankpfad (Replay, Tests) nur im Arbeitsspeicher. Test: `tests/core/test_diagnosis_state.py`.

### Routensuche

Bestätigungen mit `NWK_NO_ROUTE` und Bestätigungszeit ≥ `route_search_ms` gelten als Routensuche. Ihre Zahl k wird aus den Rohwerten gezählt; reichen diese nicht über den ganzen Zeitraum (Rohwerte höchstens 2 Tage), wird aus den Dauerklassen geschätzt (`values.estimated`). Vor p50/p95 der Antwortzeit werden die k größten Werte des Histogramms entfernt; das ist eine Näherung, weil Antwortzeit und Bestätigungszeit verschiedene Beobachtungen sind.

### Netzzustand und Pairing

Aus `bridge/health` liest die Engine je Gerät nur `leave_count`, `network_address_changes` und `messages`, aus `bridge/event` nur `device_joined` und `device_leave` mit IEEE. Die Health-Zähler laufen in Zigbee2MQTT seit Start oder letztem Reset; die Engine merkt sich, wann sich ein Zähler geändert hat, und zählt die Zunahmen im Zeitraum (`reference` `period`). Der erste je gesehene Wert hat keinen bekannten Anfang (Start von Zigbee2MQTT oder letzter Reset, vielleicht vor Tagen) und ist nur die Basis: gezählt wird ab diesem Zeitpunkt (`reference` `since_first_seen`, `since` = erster Wert). Ein kleinerer Wert als zuvor gilt als Reset und zählt ab 0. Ein `device_leave` `pairing_leave_min_s` bis `pairing_leave_max_s` Sekunden nach `device_joined` ergibt das Ereignis `pairing_failed`. Health-Werte und Lebenszeichen liegen nur im Arbeitsspeicher; nach einem Neustart fehlen sie bis zur nächsten Meldung.

### Engine-Einstellungen

Gespeichert als `engine` im Abschnitt `diagnostics` der Konfiguration (HA `.storage/azd.settings`), nur Werte, die vom Standard abweichen; geprüft wie die Profile. Ändern über `diagnostics/engine/update` ([API.md](API.de.md#diagnose-engine)). Herkunft: `former` = Altprojekt `const.py`, `decision` = bewusste Festlegung des Projekts, `new` = neu festgelegt.

| Feld | Standard | Bereich | Einheit | Herkunft | Bedeutung |
|---|---|---|---|---|---|
| `period` | `24h` | `1h`, `24h`, `7d`, `14d` | – | new | Bewertungszeitraum, gleich dem Standard von `stats/summary` |
| `evaluate_every_min` | 5 | 1–60 | min | new | Abstand der Hintergrundbewertung (ein Speicherintervall) |
| `hysteresis_evaluations` | 2 | 1–10 | Anzahl | decision | Auswertungen, die eine neue Stufe halten muss |
| `persist_min` | 30 | 5–1440 | min | decision | ab dieser Dauer ist eine Störung dauerhaft |
| `settle_min` | 15 | 0–240 | min | decision | Einschwingzeit nach Neustart |
| `route_search_ms` | 6000 | 1000–60000 | ms | decision | Bestätigungszeit, ab der `NWK_NO_ROUTE` eine Routensuche ist |
| `pairing_leave_min_s`, `pairing_leave_max_s` | 12, 20 | 1–600 | s | decision | Fenster für gescheiterte Kopplung; min ≤ max |
| `held_back_ms` | 100 | 1–60000 | ms | former | p50 der Z2M-Verarbeitungszeit für `held_back` |
| `held_back_min_reports` | 5 | 1–100000 | Anzahl | former | Mindestmenge für `held_back` |
| `failing_min_attempts` | 4 | 1–100000 | Anzahl | former | Mindestanfragen für `failing` |
| `unreliable_min_attempts` | 5 | 1–100000 | Anzahl | former | Mindestanfragen für `unreliable` |
| `losing_min_missed` | 3 | 1–100000 | Anzahl | former | Mindestzahl verlorener Reports |
| `route_events_min` | 12 | 1–100000 | Anzahl | former | Mindestzahl Routenwechsel |
| `far_min_samples` | 10 | 1–100000 | Anzahl | former | Mindestzahl Hop-Werte für `far` |
| `dup_min` | 30 | 1–100000 | Anzahl | former | Mindestzahl wiederholter Reports |
| `dependency_min_share_pct` | 50 | 1–100 | % | decision | Mindestanteil eines Routers an den Frames eines Geräts für „abhängig“ |
| `dependency_min_messages` | 10 | 1–100000 | Anzahl | decision | Mindestzahl Frames über den Router für „abhängig“ |
| `dependency_max_age_h` | 24 | 1–336 | h | decision | letzte Nutzung höchstens so lange her für „abhängig“ |
| `bottleneck_pct` | 60 | 1–100 | % | former | Engpass: mehr als dieser Anteil der Geräte mit Pfaddaten hängt vom Router ab |
| `flapping_changes` | 12 | 2–1000 | Anzahl | decision | Routenwechsel im Fenster für `route_flapping` |
| `flapping_window_min` | 10 | 1–1440 | min | decision | gleitendes Fenster für `route_flapping` |
| `path_varies_min_frames` | 20 | 1–100000 | Anzahl | former | Mindestzahl Frames mit letztem Hop für `path_varies` |
| `path_varies_share_pct` | 70 | 1–100 | % | former | `path_varies`, wenn kein letzter Hop diesen Anteil erreicht |
| `short_view_changes` | 20 | 1–10000 | Anzahl | decision | Routenwechsel in 2 h, ab denen die Pfadansicht automatisch 2 h zeigt |
| `outside_devices` | `show` | `show`, `hide` | – | decision | Geräte, die nur der Sammler kennt: zeigen oder aus Listen, Bewertungen und Zählungen weglassen; aufgezeichnet werden sie weiter. Gilt erst, wenn das Inventar von Zigbee2MQTT da ist |

### Testbewertung

`rate_test` bewertet ein manuelles Testergebnis (Antwortzeiten, Fehlversuche, Wiederholungen) mit denselben Grenzwerten des wirksamen Profils (`slow`/`watch`, `failing`, `unreliable`). Die Zählungen bleiben unverändert; mit ausgeschlossenem `not_answering` werden Fehlversuche gezeigt, lassen den Test aber nicht scheitern.

## Routing-Analyse

Hops, letzter Hop, Router-Nutzung, Pfad und Parent je Gerät. Code: [`azd_core/routing/`](../core/src/azd_core/routing/) (`chains.py` Bereinigung, Fenster und feste Stufen, `precedence.py` Quellenvorrang, `usage.py` Router-Nutzung, `history.py` Routenverlauf, `state.py` zuletzt bekannte Route und Parent-Verlauf, `service.py` Abfragen). Abfragen: `routing/routers` und `routing/device` ([API.md](API.de.md#routing-analyse)). Alles ist passiv: AZD liest nur, was der Sammler beim Coordinator mitschneidet, und sendet nichts. Alle Werte sind die Sicht des Coordinators (`provenance` `coordinator`).

### Quellen und Richtung

| Quelle | Beobachtung | Was sie zeigt | Grenzen |
|---|---|---|---|
| Route Record (`ZDO_SRC_RTG_IND`) | `route_record` | vollständige Kette Gerät → Coordinator; Relais nächstes zum Gerät zuerst | kommt ab ZeroStack 1.0.1 nur bei Änderung von Route oder Parent (dedupliziert) und ist deshalb **kein Verkehrsmaß**; zählt nie als Nutzung eines Routers. „Kein neuer Route Record“ heißt meist „Route unverändert“, nicht „unbekannt“ |
| letzter Hop (`AF_INCOMING_MSG` `srcaddr`) | `last_hop`, `hop_count` | welcher Knoten den Frame dem Coordinator übergab; `self` = Gerät direkt | nennt nur den letzten Relais, nie die Zwischenstationen. Hops = angenommener Startradius − Restradius + 1 (`assumed_initial_radius`, Standard 30): für direkt gehörte Frames `derived` und genau, sonst `estimated` |
| Beitritt (`ZDO_TC_DEV_IND`) | `join_parent` | Parent beim Beitritt | nur beim Beitritt bzw. Neuanmeldung |
| Nachbartabelle (`Mgmt_Lqi`) | – | Child-Einträge, Linkqualität je Abschnitt | noch nicht abgefragt; Felder dazu `unknown` mit `needs_neighbor_or_routing_table` |
| Routingtabelle (`Mgmt_Rtg`) | – | Next Hop je Router-Ziel, nur Einträge `ACTIVE` | Momentaufnahme zum Abfragezeitpunkt, nicht für Endgeräte; nicht „systematisch zu niedrig“ und kein Maß für Verkehr |

**Richtung:** Route Record und letzter Hop beschreiben nur den Weg **Gerät → Coordinator** (`direction` `device_to_coordinator`). Für den Hinweg Coordinator → Gerät gibt es passiv keine Quelle; die Anzeige darf ihn höchstens als „vermutlich Umkehrung“ (`reverse` `presumed_reverse`) zeigen. Nachbartabellen gelten in Richtung ihres Besitzers: ein Child-Eintrag in der Tabelle von Router R heißt „R ist Parent“; Endgeräte sind nie Parent.

**Bereinigung:** Aus jeder Relaisliste entfernt AZD den Coordinator (`0x0000` oder seine IEEE) und doppelte Relais (erstes Vorkommen bleibt). Gezählt wird je Instanz, gespeichert in `azd-routing.json` (`relay_cleaning`: `route_records`, `route_records_cleaned`, `coordinator_removed`, `duplicates_removed`, `devices_not_kept`). Ein Relais ohne bekannte IEEE bleibt `nwk:0x….` und erscheint als unbekannt, nie als ein Gerät, das die Adresse später bekommt.

### Quellenvorrang

Für jede Aussage (Parent, Abschnitt eines Pfads) sammelt AZD Behauptungen `{value, source, rank, observed_at, reporter, estimated}` und entscheidet:

| Rang | Quelle (`source`) |
|---|---|
| 1 | `route_record` |
| 2 | `join` |
| 3 | `last_hop` |
| 4 | `neighbor_table` (Child-Eintrag) |
| 5 | `routing_table` (nur `ACTIVE`) |

1. Je Quelle zählt die neueste Behauptung; bei gleichem Rang gewinnt die neuere.
2. Eine höherrangige Quelle gewinnt, wenn sie nicht älter ist als jede abweichende niederrangige.
3. Ist eine abweichende niederrangige Behauptung neuer, ist das Ergebnis `contradictory`: `value` ist `null`, beide stehen unter `claims`, die abweichenden unter `conflicts`. AZD rät nie.
4. Übereinstimmende Quellen bestätigen sich (`confirmed`). Ohne Behauptung: `unknown`.

`reliability` kennt `confirmed`, `possibly_stale` (die letzte Route, wenn ein späterer letzter Hop nicht zu ihrem letzten Relais passt, `stale_reason` `later_last_hop_differs`), `contradictory`, `unknown` und `suspected` (nur eine Schätzung, siehe Parent; Anzeige „vermutet“, nie als Tatsache).

### Parent

Nur Endgeräte haben einen Parent im Sinne der Anzeige; bei Routern ist `parent.applicable` `false`. Quellen: erstes Relais des Route Records (ohne Relais: Coordinator), Beitritt, letzter Hop `self` (→ Coordinator) oder ein letzter Hop bei genau 2 Hops (→ dieser Router; nur gemessene Hops, also nicht aus dem angenommenen Startradius geschätzt, außer Route Records haben ihn bestätigt), Child-Einträge. Melden mehrere Router dasselbe Kind, ist der Parent `contradictory`, außer ein Route Record oder Beitritt ist neuer als alle Child-Einträge. **Vermuteter Parent** (Entscheidung vom 2026-12-23): Nennt keine Quelle den Parent, kam der letzte Frame aber nach geschätzter Hop-Zahl (angenommener Startradius, nicht durch Route Records bestätigt) über genau ein Relais, ist dieses Relais der vermutete Parent: `reliability` `suspected`, `certainty` `suspected`, `estimated` `true`, `suspected_reason` `last_hop_estimated_two_hops`. Er geht nicht in den Parent-Verlauf ein und gilt nie als Tatsache. Ohne Angabe ist der Parent `unknown` mit dem Hinweis `parent_unknown` und dem Zeitpunkt, zu dem das Gerät zuletzt gehört wurde; das ist kein Fehler (im echten Netz bei 7 von 59 Geräten). Der Parent-Verlauf (`history`) hält die letzten 20 Wechsel mit Quellen und Zeitraum.

**Child Aging:** Router mit der Koenkk-Z-Stack-Firmware schalten Child Aging ab (`zgChildAgingEnable = FALSE`) und behalten Child-Einträge, auch wenn das Kind längst gewechselt hat; der Coordinator verfährt für Xiaomi/Aqara ebenso. Ein Child-Eintrag trägt deshalb immer Abfragezeit und meldenden Router (`reporter`) und schlägt nie einen jüngeren Route Record.

Bei ZHA übernimmt der Parent-Verlauf den Parent auch aus den Neighbor Tables, die ZHA gelesen hat (Quelle `neighbor_table`), aber nur, solange genau eine aktuelle Tabelle das Gerät als Child nennt. Tabellen, die mehr als 9 Stunden älter sind als die neueste Angabe, zählen nicht. Beanspruchen zwei Router dasselbe Gerät, bleibt der zuletzt bekannte Parent stehen.

### Hops

`hops.value` ist die Hop-Zahl des letzten Frames, `hops.distribution` die Verteilung im Zeitraum (`{hops, count, direct, estimated}`). Geschätzte Hops gelten als gemessen (`basis` `route`), wenn Route Records den angenommenen Startradius bestätigen: ein Zeuge ist ein Route Record, dem innerhalb von 2 s ein Frame mit dessen letztem Relais als letztem Hop folgt; er stimmt, wenn die geschätzten Hops gleich Relais + 1 sind. Bestätigt bei mindestens 3 stimmenden und mindestens dreimal so vielen stimmenden wie abweichenden Zeugen. Kamen alle Frames direkt, ist `basis` `direct`; sonst `assumed`. Die Hop-Tabelle des Coordinators (`table_hops`) wird nie gemischt. Ohne Fähigkeit `hops` des Sammlers (EmberZNet, andere Adapter) sind Hops, letzter Hop und Router-Nutzung `not_supported`; die übrige Diagnose läuft weiter.

### Router-Nutzung und Abhängigkeit

Je Router zählt AZD die Geräte, deren Frames ihn als letzten Hop hatten: Anteil, Anzahl, Gesamtzahl und letzte Nutzung je Gerät. Ein Gerät ist **abhängig** (`dependent`), wenn der Anteil ≥ `dependency_min_share_pct` (50 %) bei ≥ `dependency_min_messages` (10) Nachrichten liegt und die letzte Nutzung höchstens `dependency_max_age_h` (24 h) zurückliegt, sonst **gelegentlich** (`occasional`). `uses` = abhängige Geräte. **Engpass:** mehr als `bottleneck_pct` (60 %) der Geräte mit Pfaddaten hängen von dem Router ab. **Kritische Abhängigkeit:** ein Gerät hängt von genau einem Router ab und keine Alternative wurde beobachtet (kein anderer letzter Hop, kein anderer letzter Relais im Route Record). Befund (`level` `finding`) ist das nur für Router und Geräte unbekannter Rolle; ein Endgerät hat normalerweise genau einen Parent, bei ihm ist es nur ein Hinweis (`hint`, Entscheidung vom 2026-12-23). Die Bezugsgröße des Engpasses sind die „Geräte mit Pfaddaten“ (`devices_with_path_data`); die Oberfläche nennt diese Zahl. Router ohne beobachteten Verkehr stehen getrennt mit „kein weitergeleiteter Verkehr beobachtet“ (`no_forwarded_traffic_observed`), nie „routet nicht“. Bei 99 % direkten Frames zeigt der Pfad keinen Relais: maßgeblich ist der letzte Hop mit dem größten Anteil, nicht der jüngste.

### Pfad und Verlauf

Der Pfad (`path`) kommt aus dem letzten Route Record (`kind` `route_record`), sonst aus dem häufigsten letzten Hop (`last_hop`) und sonst `unknown`. Ohne Route Record erfindet AZD keine Zwischenstationen: zwischen Gerät und letztem Relais steht ein Abschnitt „unbekannt (n Hops)“ (`unknown`, `unknown_hops`). Jeder Abschnitt nennt Quelle, Zeitpunkt, Alter, Richtung, Verlässlichkeit und Linkqualität; Letztere ist nur für den letzten Abschnitt bekannt, wenn alle Frames des Senders direkt kamen, sonst `unknown`.

Der Verlauf (`history`) zeigt je Kette Zeitanteil, Zahl der Route Records, Zeiträume und passende Frames. Selten heißt ein Zeitanteil unter 2 %. Der Streifen (`stripe`) vergleicht je Minute den letzten Hop der Frames mit dem letzten Relais der geltenden Route (`match`, `deviates`, `no_route`, `no_data`); weichen mehr als 20 % der Minuten mit Frames ab, setzt AZD `banner`. Ohne gewählten Zeitraum zeigt `routing/device` 24 h, bei mindestens `short_view_changes` (20) Wechseln in den letzten 2 h automatisch 2 h mit Grund. Ein Routenwechsel ist ein Route Record mit anderer bereinigter Kette als der vorige; der erste Route Record eines Zeitraums wird mit der davor bekannten Route verglichen, weil ZeroStack ab 1.0.1 nur bei Änderung meldet. Weicht die klare Mehrheit (> 50 %) späterer Frames vom letzten Relais der Route ab, folgt der Pfad den Frames (`route_superseded`). Router, die nur als Zwischenrelais in Route Records vorkamen, tragen `seen_only_in_route_records` statt „kein weitergeleiteter Verkehr beobachtet“.

### Zuletzt bekannte Route (`azd-routing.json`)

Je Instanz und Gerät hält AZD die letzte Route (`relays`, `at`, `first_seen`, `records`), den letzten Beitritt, den letzten Hop, den Parent-Verlauf (höchstens 20) und die letzten 50 Routenwechsel. Die Datei liegt neben der Datenbank, wird beim Beenden und im Betrieb atomar geschrieben und übersteht Neustarts: nach einer neuen Route, einem neuen Beitritts-Parent, Parent-Eintrag oder einer neuen Quelle dafür, dem ersten letzten Hop eines Geräts und einem neuen letzten Hop eines Endgeräts höchstens einmal je Minute, sonst höchstens alle 15 min (`SAVE_PROGRESS_EVERY_MS`: neuere Zeitpunkte, Zähler und der letzte Hop von Routern, der in belebten Netzen ständig wechselt und mit dem nächsten Frame wiederkommt). Geschrieben wird nur beim Eingang eines Batches. Die Datei wird ohne `fsync` ersetzt: In einem belebten Heimnetz ändert sich fast jede Minute eine Route, und das Synchronisieren kostete mehr Schreiblast als die Datenbank. Nach einem Absturz liegt die Datei bis zu 1 min bei wesentlichen Änderungen und bis zu 15 min bei Zeitpunkten (`at`, `last`), Zählern (`records`, `relay_cleaning`) und letzten Hops von Routern zurück; das wird nicht aus der Datenbank nachgetragen. Nach einem Stromausfall bleibt auf ext4 (Standard) und btrfs die vorige oder die neue Datei erhalten; auf anderen Dateisystemen kann sie leer sein, wird dann als `.broken` beiseitegelegt, und der Routing-Zustand beginnt neu; Grenzen: 20 000 Geräte je Datei, 32 Relais je Kette, 32 MiB. Eine defekte oder zu große Datei wird als `.broken` beiseitegelegt, nicht gelöscht; unvollständige Einträge einzelner Geräte werden verworfen. Der Start läuft in jedem Fall weiter, und ein Fehler der Routing-Analyse kostet einen Batch nie seine Speicherung. Entfernte Instanzen werden vergessen. Rohwerte für Verlauf und Wechsel liest AZD höchstens 2 Tage zurück (`complete` zeigt, ob das reicht).

### Feste Werte

| Wert | Festlegung | Herkunft |
|---|---|---|
| LQI-Stufen | unter 50 `weak`, 50–99 `medium`, 100–149 `good`, ab 150 `strong`; eine Funktion für alle Ansichten | Festlegung des Projekts |
| seltene Kette | Zeitanteil unter 2 % | neu |
| Abweichungsbanner | mehr als 20 % der Minuten mit Frames | neu |
| Zeugenfenster Radius | 2 s, mindestens 3 Zeugen, 3:1 | neu |
| kurze Pfadansicht | 2 h | Festlegung des Projekts |

### Antwortzeit nach Rückweg

[`routing/performance.py`](../core/src/azd_core/routing/performance.py) verknüpft zwei gespeicherte Rohwerte eines Geräts: die Antwort auf eine Anfrage (`round_trip_time`) und den Frame, der sie brachte (`last_hop`). Der Sammler stempelt die Antwort 1 bis 2 ms nach ihrem Frame. Regeln:

- Zu einer Antwort gehört ein Frame, der höchstens 20 ms davor oder 5 ms danach ankam. Fehlt er oder nennen mehrere Frames verschiedene Last Hops, bleibt der Rückweg der Antwort unbekannt; er wird nie geschätzt.
- Bekannt ist nur der Last Hop des Rückwegs. Der Hinweg ist unbekannt, und die Zeit enthält Hinweg, Gerät und Rückweg.
- Bis 48 Stunden sind Median und p95 aus den Einzelwerten gerechnet. Sie erscheinen erst ab 10 Antworten; darunter stehen sie auf `null`.
- Verglichen wird nur innerhalb eines Geräts: der schnellste Rückweg gegen den meistgenutzten, beide mit mindestens 10 Antworten. Unter 10 % Unterschied im Median gelten sie als gleich schnell.
- Ein Wechsel ist ein anderer Last Hop als bei der vorigen Antwort mit bekanntem Rückweg. Verglichen werden die bis zu 10 Antworten direkt davor und danach, solange der Rückweg gleich blieb; hat eine Seite weniger als 10, wird der Wechsel nur gezählt.
- Mehr als ein Hop ist aus dem Radius geschätzt (`estimated`).
- **Mehr als 48 Stunden, bis 14 Tage:** Rohwerte reichen höchstens 2 Tage zurück, und die 5-Minuten- und Stundenwerte verlieren die Paarung von Antwort und Last Hop. Der Weg wird deshalb schon beim Eintreffen an die Antwort gehängt und in derselben Transaktion wie die Beobachtungen in `way_times` gezählt ([`ways_db.py`](../core/src/azd_core/storage/ways_db.py)). Den Last Hop nennt `request_done` selbst; bei einem älteren Sammler, der ihn nicht sendet, zählt der letzte Frame höchstens 20 ms vor der Antwort. Kommen innerhalb von 20 ms zwei verschiedene Last Hops an, bleibt der Weg unbekannt.
  - Gespeichert ist je Stunde, Gerät, Last Hop und Hop-Zahl die Anzahl der Antworten je feiner Zeitklasse (jede Obergrenze 5 % über der vorigen). Median und p95 daraus weichen höchstens 5 % von den genauen ab. Geprüft mit einem Mitschnitt von 653 Antworten: gleiche Anzahl je Weg, gleiche Zahl der Wechsel, Median höchstens 1,4 % und p95 höchstens 2,7 % daneben.
  - Wechsel sind über den ganzen Zeitraum gezählt (`way_changes`; ein Wechsel über einen Neustart von Home Assistant hinweg fehlt). Der Vergleich davor und danach braucht Einzelantworten und umfasst nur die letzten 48 Stunden (`changes.timed_from`).
  - Route Discoveries kommen aus den 5-Minuten-Werten; „ohne Lebenszeichen“ gilt dann je 5-Minuten-Intervall.
  - Antworten von vor dem Update auf Schema-Version 8 werden nicht nachgetragen; `gaps` nennt den Zeitpunkt, ab dem Wege gespeichert sind.
  - Gemessen (Desktop, 100 Geräte mit je 350 Antworten am Tag): 14 Tage belegen rund 10 MB und sind in 0,4 s gelesen; das Schreiben kostet rund 20 MB WAL mehr am Tag.

### Routing-Kennzahlen

Jede Kennzahl der Routing-Analyse; ein Test hält die Tabelle gleich dem Katalog in [`routing/catalog.py`](../core/src/azd_core/routing/catalog.py).

| Kennzahl | Bedeutung | Quelle | Ort im Ergebnis |
|---|---|---|---|
| `router_share` | Anteil der Frames eines Geräts mit diesem Router als letztem Hop | letzter Hop | `routing/routers` `routers[].devices[].share` |
| `router_messages` | Anzahl dieser Frames, Gesamtzahl des Geräts, Summe je Router | letzter Hop | `count`, `total`, `routers[].messages` |
| `router_last_used` | letzte Nutzung je Gerät und Router | letzter Hop | `last_used` |
| `router_uses` | abhängige und gelegentliche Geräte je Router | letzter Hop | `uses`, `occasional`, `critical_dependents` |
| `bottleneck` | Router mit mehr als `bottleneck_pct` % abhängigen Geräten | letzter Hop | `routers[].bottleneck`, `bottlenecks` |
| `critical_dependency` | Gerät mit genau einem Router ohne beobachtete Alternative | letzter Hop, Route Record | `critical_dependencies` |
| `direct_share` | Anteil direkt gehörter Frames im Netz | letzter Hop | `direct_share` |
| `router_link` | LQI und Antwortzeit des Routers selbst | Coordinator | `routers[].link`, `routers[].response_time` |
| `last_hop_share` | Verteilung der letzten Hops eines Geräts | letzter Hop | `routing/device` `last_hop.shares[]` |
| `hop_count` | Hops, Verteilung und Grundlage | Radius, Route Record | `hops` |
| `segment_link` | Linkqualität je Pfadabschnitt | Coordinator (letzter Abschnitt) | `path.segments[].link` |
| `chain_share` | Zeitanteil, Dauer und Route Records je Kette | Route Record | `history.chains[]` |
| `last_hop_agreement` | Übereinstimmung letzter Hop und Route je Minute | letzter Hop, Route Record | `history.stripe`, `deviating_pct`, `banner` |
| `route_changes` | Routenwechsel, Höchstwert je gleitender Stunde, Flattern | Route Record | `history.changes`; Gründe `route_unstable`, `route_flapping` |
| `route_searches` | Bestätigungen mit `NWK_NO_ROUTE` für Anfragen an das Gerät | Sendebestätigung | `route_searches.count` |
| `way_response_time` | Antwortzeit je Rückweg (Last Hop der Antwort), je Hop-Zahl und je Last Hop über alle Geräte | Anfrage und ihr Frame | `routing/performance` `devices[].ways[]`, `hops[]`, `last_hops[]` |
| `way_comparison` | schnellster Rückweg eines Geräts gegen den meistgenutzten | Anfrage und ihr Frame | `routing/performance` `devices[].comparison` |
| `way_changes` | Wechsel des Last Hops zwischen Antworten, Antwortzeit davor und danach | Anfrage und ihr Frame | `routing/performance` `changes` |
| `relay_cleaning` | Bereinigungszähler der Relaislisten | Route Record | `relay_cleaning` |

## Netzwerkkarte

**Was:** Nachbar- und Routingtabellen je Router, Kartenlayout und Scan-Zusammenfassung je Instanz ([`networkmap/`](../core/src/azd_core/networkmap/)). **Warum:** siehe [API.md](API.de.md#netzwerkkarte). Befehle: [API.md](API.de.md#netzwerkkarte).

**Tabellen (`tables.py`):** je Router eine Tabelle mit `owner`, `at`, `source` (`azd_scan` eigener Scan, `z2m_request` Rückfall über `bridge/request/networkmap`, `zha_topology` von ZHA selbst gelesen, dort heißt `exact: false`, dass die Zeit nur „spätestens“ gilt, `z2m_observed` fremd angeforderte Z2M-Karte), `status` (`ok`, `failed`, `not_supported`, `offline_skipped`, `not_asked`), `reason`, `neighbors[]` (`{ieee, nwk, type, relationship, lqi, depth}`; `lqi` `null` = nicht gemessen, nie 0) und – nur mit „Routen mit auslesen“ – `routes_status`, `routes_at`, `routes[]` (`{destination, destination_ieee, status, next_hop, next_hop_ieee}`). Nur Einträge mit Status `ACTIVE` der Routing-Tabelle des Coordinators gehen in die Routing-Analyse ein: als Quelle `routing_table` (niedrigster Rang) mit der Abfragezeit der Tabelle für den letzten Abschnitt zum Coordinator (vermuteter Rückweg); fehlt jede andere Pfadquelle, ist es der einzige bekannte Abschnitt, der Rest bleibt „unbekannt“. Ein Router, der in einem neuen Scan nicht antwortet oder übersprungen wird, behält seine letzte erfolgreiche Tabelle mit ihrem Alter; `reason` nennt den Fehlschlag und die API zeigt ihn als `last_query`. Alte Routen bleiben, wenn nur die Routing-Tabelle fehlschlug.

**Z2M-Rohkarte:** `links[]` mit `target` = befragter Router, `source` = Nachbar, `linkquality`, `relationship` (0–3), `depth`, `routes[]`; `nodes[]` mit `failed` (`lqi`, `routingTable`) und `lastSeen`. `lastSeen` ist in Millisekunden seit 1970 (ISO-Text wird ebenfalls gelesen und in ms umgerechnet); die API liefert jede Zeit in ms (`last_seen_unit: "ms"`). Die Normalisierung zählt jede verworfene Zeile (`audit`): `links`, `links_used`, `dropped_invalid`, `dropped_unknown_owner`, `dropped_self`, `dropped_relationship` (> 3), `dropped_over_limit`, `lqi_missing`, `routes`, `routes_dropped`. Obergrenzen: 512 Einträge je Tabelle, 2000 Tabellen je Karte; Antworten auf `bridge/request/networkmap` bis 16 MiB (eine Karte mit 89 Geräten hat rund 280 KB). Eine Antwort auf `bridge/response/…` wird genau einmal dekodiert und dann geteilt (Anfrageschicht, Mitlesen der Karte, Zählwerte der beobachteten Aufgabe); vorher bis zu dreimal. Das Dekodieren bleibt auf der Ereignisschleife: Der JSON-Decoder von Python hält das GIL, ein Worker-Thread hielte die Schleife genauso lange an (gemessen). Die Tabellen baut ein Worker-Thread. Messung mit einer Karte von 600 Geräten (2 MB) auf einem ruhigen Rechner: längste Lücke der Ereignisschleife vorher rund 25 ms, nachher rund 14 ms (mit Dekodieren im Thread rund 12 ms).

**Verbindungen (`view.py`):** `observed` aus Route Record oder letztem Hop, `possible` aus Nachbartabellen, `historical` für Routenwechsel der letzten 24 h (höchstens 3 je Gerät), `unknown` für einen Pfad mit unbekannter Hop-Zahl. Bei drei und mehr Hops ohne bekannte Zwischenstationen gibt es keine Zwischenlinie. Der LQI einer Kante ist der kleinste gemessene Wert beider Seiten; „schwach“ heißt LQI unter dem kleineren `min_lqi` der wirksamen Profile beider Enden (Standard 50); die Stufen sind fest (< 50 schwach, < 100 mittel, < 150 gut, sonst stark). Standardmäßig zeigt die Karte je Router die 3 stärksten Nachbarverbindungen; Parent-/Kind-Beziehungen bleiben immer sichtbar.

**Layout (`layout.py`):** deterministisch und serverseitig: Coordinator bei (0, 0), Router auf Ringen nach Tiefe (Radius 180 + 140 je Stufe, Winkel aus einem SHA-256 der IEEE oder neben dem Anker), Endgeräte im Abstand 58 um ihren Parent, ohne Parent auf einem eigenen Ring; Mindestabstand 30 über eine Spiralsuche im Raster. Neue Knoten verschieben bekannte nicht; Offline-Router ohne Position stehen in der nicht gespeicherten Zone `offline`. Gezogene Knoten sind gepinnt; „Neu anordnen“ behält gepinnte (`keep_pinned`). Solange eine Instanz noch keine beantwortete Nachbartabelle hat (fehlgeschlagene oder übersprungene zählen nicht), ist das Layout vorläufig (nur aus Pfaden): Es wird nicht gespeichert (auch nicht ungepinnt gezogene Knoten), und mit der ersten beantworteten Tabelle werden alle nicht gepinnten Knoten neu gesetzt (`layout_version` steigt). Beim gestreamten Scan ist das die erste Tabelle des Scans, meist die des Coordinators; später eintreffende Router-Tabellen setzen bereits platzierte Knoten nicht mehr um.

**Kräftemodell (`frontend/src/views/map-force.ts`):** Die Positionen des Cores sind Startwerte. Im Browser rechnet ein deterministisches Kräftemodell (ohne Zufall, gleiche Eingabe, gleiche Ruhelage): Federn je Verbindung (beobachteter Weg stärker als mögliche, schwache und nicht gemessene schwächer, frühere und unbekannte kaum; Endgerät–Parent kurz und fest), Abstoßung zwischen Routern über einen Barnes-Hut-Baum, schwache Abstoßung aller Knoten in kurzer Reichweite über ein Raster, Mindestabstand zwischen Routern (Platz für Gruppe und Beschriftung), sanfter Zug zur Mitte, stärker für Knoten ohne Verbindung. Die Simulation kühlt ab und hält bei Ruhe an (keine Rechenlast im Ruhezustand). Die Ruhelage meldet der Browser mit Schreibrecht in einem Aufruf `network_map/layout/settle`; der Core merkt sie als `settled` (Menge `settled` in `azd-networkmap.json`, gespeichert wie die übrigen Positionen erst nach der ersten beantworteten Tabelle). Beim Öffnen bleiben `settled`, gepinnte und Offline-Zonen-Knoten fest; nur neue oder neu berechnete Knoten schwingen ein, daher verschiebt ein neues Gerät die übrigen nicht. Ziehen löst die Nachbarn bis zwei Verbindungen weit; nach dem Loslassen wird der Knoten gepinnt und die neue Ruhelage der Nachbarn gespeichert. „Neu anordnen“ verwirft `settled` mit den ungepinnten Positionen, die Karte schwingt frei neu ein. Ein Filter rechnet nur die sichtbaren Knoten in einem eigenen, nicht gespeicherten Layout; ohne Filter gelten wieder die gespeicherten Positionen (nur ein unter Filter gezogener und abgelegter Knoten wird wie sonst gepinnt und gespeichert). Eine Ruhelage, die zu einem Stand vor dem letzten „Neu anordnen“ gehört (`layout_version`), verwirft der Core. Ohne Schreibrecht (z. B. Lovelace-Karte) rechnet der Browser dieselbe Ruhelage, speichert sie aber nicht.

**Scan (`scan.py`):** gestreamt über die Tabellenabfragen des Sammlers (`collector.py`, Fähigkeit `table_requests`, [Vertrag](SAMMLER_VERTRAG.de.md#tabellenabfragen)), sonst Rückfall auf Zigbee2MQTTs Karte. Router strikt nacheinander, Coordinator zuerst, Offline-Router zuletzt mit einem Versuch (oder mit `skip_offline` übersprungen, Status `offline_skipped`). Vor jedem Router 1 s Pause; jede Seite einzeln (die nächste beginnt hinter allen gesendeten Einträgen der vorigen, auch verworfenen), bei Zeitlimit eine Wiederholung nach 5 s. Zeitlimit je Antwort nach Adapter: Z-Stack 10 s, Ember 15 s, sonst 15 s. Endgeräte werden sofort mit `end_device` abgelehnt. Ein Kanalaufruf, der sein Zeitlimit um mehr als 10 s überschreitet, zählt als Zeitüberschreitung. Ohne Wiederholung bleiben `not_supported`, `end_device`, `rejected`, `unknown_device` und `unavailable`; eine Seite mit anderem Startindex als angefragt wird wiederholt. Router ohne `Mgmt_Rtg` (`not_supported`) werden gemerkt (`rtg_unsupported`) und nicht erneut gefragt, bis `network_map/unsupported/reset`. Obergrenze: Ein Kanalaufruf dauert höchstens Zeitlimit + 10 s; ein Router, der nicht antwortet, kostet damit bis zu 1 s Pause + 2 × (Zeitlimit + 10) + 5 s (Z-Stack 46 s, Ember 56 s). Die Routing-Tabelle wird nur gefragt, wenn die Nachbartabelle kam; antwortet dann nur sie nicht, kommen weitere 2 × (Zeitlimit + 10) + 6 s dazu. Das ist mehr als die Formel des Altprojekts (Ziele/2 × 45 s). Fest begrenzt ist die ganze Aufgabe: gestreamt nach `max(120, ⌈n/2⌉ × 45)` s (mit Routen doppelt), im Rückfall nach dem Muster von Zigbee2MQTT (`(n + 1) × (1 + 2 × Zeitlimit + 5)` s, mit Routen doppelt, mindestens 120 s) plus 60 s; dazu kommen jeweils 30 min für das Warten auf den Funk hinter anderen Aufgaben. Die Aufgabengrenze ist die Summe; ist der Funk sofort frei, steht diese Zeit dem Scan selbst zur Verfügung. Das ist der schlechteste Fall. `network_map/get` liefert die Wartegrenze ohne Funkwarten (gestreamt die Aufgabengrenze, im Rückfall das Muster von Zigbee2MQTT ohne die 60 s, wie „wartet x von y s“ im laufenden Scan) vorab als `scan_estimate`; die Oberfläche nennt sie im Hinweis vor dem Scan. Im Rückfall meldet Zigbee2MQTT keinen Zwischenstand; der Fortschritt bleibt bis zum Ende bei 0 und trägt `mode` `not_streamed`, die Oberfläche zeigt dann statt „0 von n“ einen Hinweis. Erreicht ein gestreamter Scan mit vielen toten Routern die Aufgabengrenze, endet die Aufgabe mit Zeitüberschreitung; bis dahin gelesene Tabellen bleiben, die übrigen Router behalten ihren vorigen Stand. Sperrzeit zwischen manuellen Scans `operations.map_scan_min_interval_s` (Standard 600 s, 0–86400).

**Speicher `azd-networkmap.json`** neben der Datenbank (wie `azd-routing.json`, atomar geschrieben, unlesbare Datei wird beiseitegelegt): je Instanz `tables`, `positions` (`{ieee: [x, y, pinned]}`, höchstens 20000; ohne Tabellen nur gepinnte), `rtg_unsupported` (`{ieee: at}`), `scan` (letzte Zusammenfassung), `audit`, `layout_version`. Geschrieben 5 s nach einer Änderung und beim Beenden; eine entfernte Instanz wird vergessen. Beim Laden wird jeder Tabelleneintrag geprüft (IEEE, Beziehung, LQI 0–255, Netzwerkadressen, Routenstatus); beschädigte Einträge fallen weg, der Rest der Tabelle bleibt.

## Infrastruktur

**Was:** Regeln, die ein Problem der Infrastruktur von Problemen einzelner Geräte trennen, und was während eines solchen Problems mit den Bewertungen geschieht ([`infrastructure/`](../core/src/azd_core/infrastructure/)). **Warum:** Ein hängender Coordinator, ein Massenausfall, ein offline gemeldetes Zigbee2MQTT oder eine gestörte Erfassung sind keine Geräteausfälle. Befehle: [API.md](API.de.md#infrastruktur-und-coordinator).

### Regeln

Ausgewertet alle 10 s je Instanz (im Replay im Takt der Wiedergabe), aus Zählungen je Minute im Arbeitsspeicher; nichts davon sendet etwas. Die Regeln sind reine Funktionen in [`rules.py`](../core/src/azd_core/infrastructure/rules.py), jede gibt die verglichenen Werte und Schwellen mit aus.

| Art (`kind`) | Ereignis | `certainty` | Bedingung | Wirkung auf Geräte |
|---|---|---|---|---|
| `capture_disturbed` | `capture_disturbed` | `observed` | Broker getrennt, oder seit `capture_silence_s` kein Sammler-Paket, obwohl Zigbee2MQTT nicht offline ist und kein geplanter Eingriff läuft (Stille zählt erst ab Rückkehr von Zigbee2MQTT bzw. Broker) | alle „nicht ausreichend bewertbar“ |
| `z2m_offline` | `communication_interrupted` | `observed` | `bridge/state` offline, außer bei einem geplanten Eingriff (Energy Scan) | alle „nicht ausreichend bewertbar“ |
| `coordinator_unresponsive` | `infrastructure_problem` | `suspected` | im Fenster `hang_window_min` mindestens `hang_failed_pct` % von mindestens `hang_min_sends` Sendungen fehlgeschlagen **oder** mindestens `hang_srsp_timeouts` SRSP-Zeitüberschreitungen **oder** ein im Fenster fehlgeschlagener Ende-zu-Ende-Test (unabhängige Größe; Signal `e2e_failed`; nur mit Fehlercode `timeout`, `not_sent` oder `channel_access_failure`, nicht bei Fehlern des Geräts oder seiner Route wie `no_route` oder `mac_no_ack`), **und** Frame-Rate unter `hang_frame_rate_pct` % des Mittels der `hang_baseline_min` Minuten davor (nur mit mindestens `hang_baseline_min_frames` Frames dort; ohne bekannte frühere Rate nie). Hat ein Ende-zu-Ende-Test im Fenster geantwortet (`e2e_answered`), greift die Regel nicht, weil der Weg nachweislich antwortet; sie erkennt einen später beginnenden Hänger dann höchstens ein Fenster später. Fehlgeschlagen = Ergebnis außer `ok` und `expired` | alle „nicht ausreichend bewertbar“ |
| `mass_outage` | `mass_outage` | `observed` | mindestens `mass_outage_min_devices` und mindestens `mass_outage_pct` % der Geräte mit aktiver Verfügbarkeitsprüfung von Zigbee2MQTT (Router, die nicht batteriebetrieben sind, und netzbetriebene Geräte; ohne Coordinator) innerhalb des Fensters offline gegangen; die dichteste Gruppe zählt. Fenster: `mass_outage_window_s`, mindestens aktives Zeitlimit plus `max_jitter` aus `bridge/info` (`config.availability.active`) plus 60 s (`details.window_s`). Es zählt nur ein live gesehener Wechsel von online nach offline: keine gespeicherten Zustände beim Start, kein unveränderter Zustand und nichts in den 60 s nach `bridge/state` „online“, in denen Zigbee2MQTT alle Zustände erneut meldet (Messung 1) | die betroffenen Geräte „nicht ausreichend bewertbar“; ein Ereignis statt vieler |
| `host_transport` | `infrastructure_problem` | `suspected` | im Fenster `host_window_min` mindestens `host_rejections_min` Z-Stack-Ablehnungen `INVALIDPARAMETER` (0x02) oder mindestens `host_duplicates_min` `APS_DUPLICATE_ENTRY` (0xB8) | `failing` und `unreliable` werden unterdrückt |
| Hinweis `bridge_late` | – | – | p95 der Verarbeitungszeit in Zigbee2MQTT ≥ `bridge_late_p95_ms` bei mindestens `bridge_late_min_samples` Werten im Fenster `flags_window_min`; Geräte mit `debounce` (aus `bridge/info`, `config.devices` bzw. `config.device_options`) zählen nicht, weil ihre Zeit die Entprellung enthält | keine (netzweiter Hinweis) |
| Hinweis `bridge_busy` | – | – | p99 der geschätzten Verzögerung der Ereignisschleife ≥ `bridge_busy_p99_ms`; geschätzt je Minute als größte minus kleinste Verarbeitungszeit (ein konstantes `debounce` fällt heraus, eine Lastspitze hebt nur ihr Minutenfenster und damit das Maximum) | `held_back` wird unterdrückt |
| Hinweis `mqtt_slow` | – | – | p95 der geschätzten MQTT-Laufzeit ≥ `mqtt_slow_p95_ms` bei mindestens `mqtt_slow_min_samples` Paketen; Laufzeit = Empfang minus Sendezeit des Pakets, abzüglich des kleinsten Werts der letzten Stunde (Uhrenabweichung fällt heraus) | keine |

**Beginn und Ende:** Ein Problem beginnt, sobald die Bedingung erfüllt ist; bei Fensterregeln trägt das Startereignis die Erkennungszeit und `details.from` den Beginn des Fensters; bei Tatsachen wie `z2m_offline` tragen Startereignis und `details.from` den gemeldeten Zeitpunkt. Tatsachen enden sofort, Fensterregeln erst, wenn die Bedingung 60 s lang nicht mehr gilt (fester Wert, keine Einstellung). Das Endereignis hat `details.phase = "end"`, `to` und `duration_ms`. Offene Probleme stehen in `azd-infrastructure.json` neben der Datenbank und überstehen einen Neustart.

**Bewertung während eines Problems:** Statt „fällt aus“ oder „offline“ wird ein Gerät `insufficient`, erster Grund ist die Art des Problems (`severity: info`, `infrastructure: true`, `reference.correlation_id`); weggenommene Gründe stehen in `suppressed`, das Gerät nennt das Problem unter `infrastructure {kind, since, correlation_id}` ([`override.py`](../core/src/azd_core/infrastructure/override.py)). Die Hysterese der betroffenen Geräte ruht: Es entstehen keine `rating_changed`-Ereignisse. Für „stabil seit“ zählen die Zeiträume der Probleme als Störung.

**Zusammenhang:** Ereignisse einer Störung (Startereignisse, `z2m_restarted`, `collector_restarted`, `coordinator_reset`, `transport_failure`, `stack_status`, `data_gap`) teilen eine `correlation_id`. Die Gruppe bleibt offen, solange ein Problem offen ist oder innerhalb `stabilization_min` ein weiteres Ereignis folgt; danach entsteht `stabilized`.

### Eigendiagnose

| Wert | Herkunft |
|---|---|
| Speichermedium | `/sys/dev/block/MAJ:MIN` der Datenbankdatei; kennt `/sys` die Gerätenummer nicht (btrfs vergibt anonyme Nummern), die Quelle des Einhängepunkts aus `/proc/self/mountinfo` über `/sys/class/block/<name>`; bei Partitionen das Laufwerk: `mmcblk*` mit `device/type` `SD` → SD-Karte, `MMC` → eMMC; `nvme*` → NVMe; Pfad über USB → USB (unsicher); `sd*`/`hd*` mit `queue/rotational` 1 → Festplatte, 0 → SSD; `vd*`/`xvd*`/virtio → virtuell (unsicher); sonst oder ohne Blockgerät (Container, Netzlaufwerk) unbekannt. Hinweis „Rohdaten kürzer aufbewahren“ bei SD-Karte, USB, unbekannt oder unsicher (nicht bei virtuell); geändert wird nichts. Nur in Home Assistant fragt bei denselben Medien die allererste Einrichtung nach `raw_retention_hours` (Auswahl 6, 12, 24, 48 h, vorausgewählt 24; `SETUP_RETENTION_*` in `infrastructure/medium.py`), solange noch kein Eintrag und kein gespeicherter Abschnitt `storage` existiert |
| Schreibmenge | Feld 7 von `stat` des Laufwerks (geschriebene Sektoren à 512 Byte) beim Start und alle 10 min, hochgerechnet auf einen Tag, frühestens nach 10 min; gilt für das ganze Laufwerk, nicht nur AZD |
| Sammler-Daten | `receiving` (Paket jünger als `capture_silence_s`), `quiet`, `unknown`; nach erkannter Installation `setting_up` für `collector_setup_s`, danach `installed_no_data` |
| Lücken | `data_gap` mit `details.source`: `mqtt_disconnected` (Broker getrennt, `from`/`to`), `transport_queue` (vom Transport verworfene Nachrichten, `dropped_messages`; die HA-Warteschlange meldet sie im `TransportState.dropped`), `azd_stopped` (AZD lief länger als `azd_gap_min_s` nicht, aus dem Lebenszeichen in `azd-infrastructure.json`, `from`/`to`), `collector_restart` (zwischen letztem Paket des alten und erstem des neuen Sammler-Laufs, `from`/`to`), `collector_dropped` (vom Sammler verworfene Ereignisse, `dropped_events`); dazu wie bisher fehlende Pakete (`missing_batches`) und `storage_buffer` |


### Infrastruktur-Kennzahlen

Jede angezeigte Zahl der Infrastruktur- und Eigendiagnose; ein Test hält die Tabelle gleich dem Katalog in [`infrastructure/catalog.py`](../core/src/azd_core/infrastructure/catalog.py) und prüft, dass jede Zahl dieser Antworten zu einer Zeile gehört. Fehlende Werte sind `null` („nicht verfügbar“ bzw. „zu wenig Daten“), nie 0.

| Kennzahl | Quelle | Methode | Bezugsgröße | Zeitraum | Einheit | Mindestmenge | Aussagekraft |
|---|---|---|---|---|---|---|---|
| `segment_duration` | je Abschnitt: Funk und Warteschlange aus dem Sammler (`round_trip_time`, `queue_time`), Z2M aus `z2m_processing_time`, MQTT geschätzt (Empfang minus Sendezeit des Pakets, abzüglich des Minimums der letzten Stunde), AZD gemessen im Core | `p50`, `p95` (Rang-Perzentil), `n` | Messwerte des Abschnitts; unter Last je Minute höchstens 250 per Reservoir-Stichprobe (gleiche Chance für jeden Wert, fester Startwert), höchstens 5 000 insgesamt, damit mindestens 20 min abgedeckt sind; Kleinst- und Größtwert jeder Minute bleiben immer erhalten, eine Lastspitze erreicht also stets `max` (`infrastructure/samples.py`); `n` zählt die behaltenen Werte, `oldest_at` nennt den ältesten (ist `flags_window_min` länger als die Abdeckung, beginnt sie dort) | `flags_window_min` (`window_ms`) | ms | 1 Wert, sonst `no_data` | typische und schlechteste Dauer je Abschnitt; `ha` wird nicht gemessen |
| `z2m_processing` | `z2m_processing_time` (Sammler), ohne Geräte mit `debounce` (gilt ebenso für den Z2M-Abschnitt von `segment_duration` und für `loop_lag`) | `n`, `p50`, `p95`, `max` | Veröffentlichungen | `flags_window_min` | ms | `bridge_late_min_samples` für das Flag | Grundlage von `bridge_late` |
| `loop_lag` | Fenster der Verarbeitungszeit als Näherung der Ereignisschleife von Z2M | `windows`, `p50`, `p99`, `max`; `estimated: true` | Fenster | `flags_window_min` | ms | 1 Fenster | Näherung, keine Messung der Schleife; eine Lastspitze erhöht nur `max` |
| `mqtt_transit` | Sendezeit des Sammler-Pakets und Empfangszeit in AZD | `n`, `p50`, `p95`, `max`; `estimated: true` | Pakete | `flags_window_min` | ms | `mqtt_slow_min_samples` für das Flag | geschätzt, weil die Uhren abweichen können |
| `messages_per_min` | empfangene MQTT-Nachrichten und Sammler-Beobachtungen je Minute | Summe der letzten 5 vollen Minuten / 5; `covered_min` = schon erfasste volle Minuten | Instanz | 5 volle Minuten | Nachrichten/min | 5 volle Minuten seit Beginn der Zählung, sonst `null` mit `state: "too_little_data"` | Last der Instanz; direkt nach dem Start „zu wenig Daten“ statt eines zu kleinen Werts |
| `processing_ms` | Verarbeitungszeit eines Sammler-Pakets im Core | `n`, `p50`, `p95` | Pakete | 15 min | ms | 1 Paket, sonst `null` | Verzögerung durch AZD selbst |
| `transport_queue` | Warteschlange des Transports: eigene Warteschlange je Instanz | `queued` = jetzt wartende Nachrichten, `queue_limit` = Grenze | Instanz | Zeitpunkt der Abfrage | Nachrichten | keine; ohne eigene Warteschlange oder ohne Verbindung `null` | steigt sie Richtung Grenze, kommt AZD nicht nach; Überlauf siehe `transport_dropped` |
| `transport_dropped` | `TransportState.dropped` | verworfene Nachrichten seit Start des Transports | Instanz | seit Start des Transports | Anzahl | keine | wird zusätzlich als `data_gap` `transport_queue` gemeldet |
| `data_gaps` | Normalisierer: `batches_lost`, `collector_dropped_events` | Zähler | Instanz | seit Start des Cores | Anzahl | keine | fehlende Sammler-Pakete und vom Sammler verworfene Ereignisse |
| `internal_errors` | Zähler der Erfassung, der Regeln und der Diagnose-Engine; `evaluations` = Auswertungen der Regeln | Zähler | Core bzw. Instanz | seit Start des Cores | Anzahl | keine | Fehler in AZD selbst, nie im Netz |
| `active_tasks` | Aufgabenverwaltung | laufende und wartende Aufgaben aller Instanzen | Core | Zeitpunkt der Abfrage | Anzahl | keine | belegte Aufgabenplätze; Grenze `max_active_tasks` |
| `write_rate` | Feld 7 von `/sys/block/<laufwerk>/stat` | geschriebene Sektoren × 512 zwischen erster und letzter Probe, auf einen Tag hochgerechnet | Laufwerk der Datenbank (nicht nur AZD) | seit Start, Proben alle 10 min | Byte/Tag | 10 min zwischen zwei Proben, sonst `null` | Verschleiß bei SD-Karte und eMMC einschätzen |
| `disk_life` | Supervisor (`disk_life_time`, nur HA OS) | Wert des Supervisors | Datenträger des Hosts | Zeitpunkt der Abfrage | % | keine; ohne Supervisor `null` | verbrauchte Lebensdauer des eMMC |
| `host_uptime` | zugeordnete HA-Entität (nur HA): Zeitstempel des Starts oder Dauer mit Einheit | Sekunden seit dem Start bzw. umgerechnete Dauer | Coordinator-Board | Zeitpunkt der Abfrage; `observed_at` = letzte Änderung der Entität | s | keine; ohne Wert `null` | Laufzeit laut Board-Integration, Herkunft `host_entity` |
| `host_board_temperature` | zugeordnete HA-Entität (nur HA, nur nach ausdrücklicher Auswahl) | Wert der Entität, auf 0,1 gerundet | Coordinator-Board | Zeitpunkt der Abfrage; `observed_at` | °C, °F oder K wie in HA | keine; ohne Zahl oder unbekannte Einheit `null` | erklärt Überhitzung des Coordinators; kein Messwert eines Zigbee-Geräts |

### Einstellungen

Gespeichert als `infrastructure` im Abschnitt `diagnostics` (neben `engine` und den Profilen), nur Abweichungen vom Standard; geprüft wie die Profile; ändern über `infrastructure/settings/update`. Herkunft: `decision` = bewusste Festlegung des Projekts, `former` = Altprojekt `const.py`, `new` = Annahme dieser Phase (zur Bestätigung offen).

| Feld | Standard | Bereich | Einheit | Herkunft | Bedeutung |
|---|---|---|---|---|---|
| `hang_window_min` | 5 | 1–60 | min | decision | Fenster für fehlgeschlagene Sendungen und Frame-Rate |
| `hang_min_sends` | 20 | 1–100000 | Anzahl | decision | Mindestzahl Sendungen, ab der der Anteil zählt |
| `hang_failed_pct` | 90 | 1–100 | % | decision | Anteil fehlgeschlagener Sendungen |
| `hang_srsp_timeouts` | 5 | 1–100000 | Anzahl | new | SRSP-Zeitüberschreitungen, die als „gehäuft“ gelten |
| `hang_frame_rate_pct` | 10 | 1–100 | % | decision | Frame-Rate unter diesem Anteil des Vergleichszeitraums |
| `hang_baseline_min` | 60 | 10–240 | min | decision | Länge des Vergleichszeitraums vor dem Fenster |
| `hang_baseline_min_frames` | 30 | 1–100000 | Anzahl | new | Frames im Vergleichszeitraum, ab denen eine Rate bekannt ist |
| `mass_outage_pct` | 30 | 1–100 | % | decision | Anteil der Geräte, die zusammen offline gehen |
| `mass_outage_min_devices` | 5 | 2–100000 | Anzahl | decision | Mindestzahl Geräte |
| `mass_outage_window_s` | 720 | 10–3600 | s | decision | Zeitfenster für „zusammen“; wirksam mindestens das aktive Zeitlimit von Zigbee2MQTT plus Jitter plus 60 s (Messung 1) |
| `host_window_min` | 5 | 1–60 | min | new | Fenster für Ablehnungen und Duplikate |
| `host_rejections_min` | 10 | 1–100000 | Anzahl | new | `INVALIDPARAMETER` im Fenster |
| `host_duplicates_min` | 10 | 1–100000 | Anzahl | new | `APS_DUPLICATE_ENTRY` im Fenster |
| `flags_window_min` | 15 | 1–60 | min | new | Fenster der Hinweise und der Wegabschnitte; höchstens so lang, wie die Stichproben aufbewahrt werden (60 min); früher gespeicherte Werte bis 240 gelten als 60 |
| `bridge_late_p95_ms` | 50 | 1–60000 | ms | former | p95 der Verarbeitung in Zigbee2MQTT |
| `bridge_late_min_samples` | 20 | 1–100000 | Anzahl | former | Mindestzahl Werte für `bridge_late` |
| `bridge_busy_p99_ms` | 100 | 1–60000 | ms | former | p99 der geschätzten Verzögerung der Ereignisschleife |
| `mqtt_slow_p95_ms` | 100 | 1–60000 | ms | former | p95 der geschätzten MQTT-Laufzeit |
| `mqtt_slow_min_samples` | 5 | 1–100000 | Anzahl | former | Mindestzahl Pakete für `mqtt_slow` |
| `capture_silence_s` | 180 | 30–3600 | s | new | Stille, ab der die Erfassung als gestört gilt (drei Lebenszeichen des Sammlers) |
| `collector_setup_s` | 180 | 30–3600 | s | former | Einrichtungszeit nach der Installation |
| `stabilization_min` | 15 | 1–1440 | min | decision | ruhige Zeit bis `stabilized` |
| `azd_gap_min_s` | 120 | 10–86400 | s | new | Stillstand von AZD, ab dem eine Lücke entsteht |
| `health_stale_min` | 25 | 1–1440 | min | new | `bridge/health` gilt danach als veraltet |
| `health_check_timeout_s` | 10 | 1–120 | s | new | Frist von `bridge/health_check` |
| `coordinator_check_timeout_s` | 120 | 10–600 | s | former | Frist von `coordinator/check` (gemessen 43 s) |

## Firmware-Vergleich

**Was:** Erkennung eines Firmware-Wechsels des Coordinators und Vergleich zweier gleich langer Zeiträume davor und danach ([`firmware/`](../core/src/azd_core/firmware/), Befehle in [API.md](API.de.md#firmware-vergleich)). **Warum:** Ob ein Update das Netz verbessert oder verschlechtert, soll an Zahlen ablesbar sein, nicht am Gefühl.

**Zustand:** `azd-firmware.json` neben `azd.db` (atomar ersetzt, eine kaputte Datei wird als `.broken` beiseitegelegt wie bei den anderen Zustandsdateien): je Instanz `current {type, revision, release}`, `since` und höchstens 50 Wechsel `{at, from, to, event_id, published}`. `published: false` heißt, das Ereignis wurde vor einem Stopp nicht mehr gespeichert; es wird beim nächsten Start mit derselben `id` nachgeholt (der Speicher übergeht eine schon vorhandene `id`). Ohne Datenbankpfad (Replay, Tests) nur im Speicher.

**Grundsatz:** Jede Kennzahl ist eine Rate oder ein Lagewert, nie eine Summe; mehr oder weniger Verkehr nach dem Update verfälscht den Vergleich daher nicht. Tagesraten beziehen sich auf die erfasste Zeit (`recorded_ms`), nicht auf die Länge des Zeitraums. Quelle sind nur gespeicherte Daten; es entsteht kein Funkverkehr.

| Kennzahl (`key`) | Einheit | Quelle | Berechnung | Nicht verfügbar, wenn |
|---|---|---|---|---|
| `response_median`, `response_p95` | ms | `round_trip_time` aller Geräte | Median und p95 wie `stats/summary` (Instanzwert `response_time`) | Fähigkeit `round_trips` nicht unterstützt |
| `unanswered_share` | % | `request_outcome` | unbeantwortete Anfragen je Anfrage | wie oben |
| `retries_per_request` | je Anfrage | `retries` | Adapter-Wiederholungen je Anfrage (Instanzwert `retries.rate`) | Fähigkeit `retries` nicht unterstützt (EmberZNet) |
| `mac_retry_share` | % | ZeroStack-Verlauf | Sendungen mit MAC-Wiederholung je Sendung beim ersten Funksprung | ohne ZeroStack-Telemetrie |
| `report_loss_share` | % | `report_sequence`, `reports_missed` aller Geräte | fehlende Berichte je erwarteten Bericht, vertraut wie `report_gaps` (mindestens `reports_min_counted` gezählte Frames, davon `reports_min_ok_pct` fortlaufend) | Fähigkeit `sequence` nicht unterstützt oder Nummerierung verhält sich nicht wie ein Zähler |
| `noack_share` | % | ZeroStack-Verlauf | Sendungen ohne MAC-Bestätigung je Sendung | ohne ZeroStack-Telemetrie |
| `rejoins_per_day` | je Tag | `join_parent` | (Wieder-)Beitritte je erfassten Tag | Fähigkeit `join_parent` nicht unterstützt und nichts gezählt |
| `route_changes_per_day` | je Tag | `route_record` (5-Minuten-Werte bis 2 Tage Länge, darüber Stundenwerte) | Pfadwechsel aller Geräte je erfassten Tag: mehrere Pfade in einem Intervall zählen je einen Wechsel, ein Intervall ohne einen der Pfade davor einen weiteren (Untergrenze, in beiden Zeiträumen gleich gezählt) | Fähigkeit `route_records` nicht unterstützt und nichts gezählt |
| `disturbances_per_day` | je Tag | Ereignisse | Beginn einer Störung je erfassten Tag: `infrastructure_problem`, `mass_outage`, `communication_interrupted` (ohne `phase: end`), `coordinator_reset` (ohne `expected`), `transport_failure`, `stack_status` mit `network_down`. Geplante Eingriffe und Störungen der Erfassung zählen nicht | – |

**Zu wenig Daten** (`insufficient_data`, keine Bewertung): ein Zeitraum zu weniger als 50 % erfasst (`min_coverage_pct`); weniger als 30 Anfragen bzw. Antworten (`min_requests`) für Antwortzeit, unbeantwortete Anfragen und Wiederholungen; weniger als 100 Sendungen (`min_sent`) für die ZeroStack-Anteile; Werte des Zeitraums durch die Aufbewahrung gelöscht. Bei Zählwerten zusammen weniger als 5 Ereignisse (`min_events`), außer beide Seiten haben keines (dann `unchanged`). Ein Zeitraum ohne jeden Wert ist `no_data` und wird ebenfalls nicht bewertet.

**Bewertung:** Für alle Kennzahlen ist weniger besser. `unchanged`, wenn die Abweichung höchstens die Rauschgrenze der Kennzahl erreicht (5 ms Median, 10 ms p95, 0,5 Prozentpunkte bei Anfragen, Berichten und fehlenden Bestätigungen, 1 Prozentpunkt bei MAC-Wiederholungen, 0,02 Wiederholungen je Anfrage, 0,5 Ereignisse je Tag bei Rejoins und Störungen, 1 je Tag bei Pfadwechseln) oder unter 10 % des Werts davor bleibt (`threshold_pct`); sonst `better` oder `worse`. Ist eine Seite `not_available`, ist es die Kennzahl.

## Konfigurationsmodell v1

[`config.py`](../core/src/azd_core/config.py). `parse_config(data)` prüft alles und meldet **alle** Befunde gemeinsam in `ConfigError.problems` (Pfadangaben wie `instances[0].id`). Unbekannte Schlüssel werden ignoriert.

### `CoreConfig`

| Schlüssel | Typ | Standard | Regel |
|---|---|---|---|
| `schema_version` | int | – | muss `1` sein |
| `instances` | Liste von `InstanceConfig` | `[]` | muss Liste sein |
| `normalizer` | `NormalizerSettings` | Standardwerte | muss Objekt sein |
| `storage` | `StorageSettings` | Standardwerte | muss Objekt sein |
| `metrics` | `MetricsSettings` | Standardwerte | muss Objekt sein |
| `diagnostics` | Diagnoseprofile, siehe [Diagnoseprofile](#diagnoseprofile), und Engine-Einstellungen unter `engine` ([Diagnose-Engine](#engine-einstellungen)) | keine eigenen Werte | wird vollständig geprüft, Befunde mit Pfad (`diagnostics.instances.<id>.devices.<ieee>.settings.max_hops: …`) |
| `operations` | `OperationsSettings`: `max_active_tasks`, `max_wake_waiting`, `device_read_min_interval_s`, `history_limit`, Bereiche in [API.md](API.de.md#aufgaben-und-verlauf) | Standardwerte | muss Objekt sein, unbekannte Schlüssel und Werte außerhalb des Bereichs werden abgelehnt |
| `energy_scan` | Einstellungen und Einrichtung der Management-Schnittstelle je Instanz ([API.md](API.de.md#energy-scan-und-kanalanalyse)) | keine Einrichtung | wird vollständig geprüft (Befunde mit Pfad `energy_scan.instances.<id>.service…`); keine Zugangsdaten |

### `InstanceConfig`

| Schlüssel | Typ | Regel |
|---|---|---|
| `id` | str | gültige UUID (kanonisiert) |
| `name` | str | nicht leer, max. 100 Zeichen; wird getrimmt gespeichert |
| `base_topic` | str | nicht leer, kein `/` am Anfang oder Ende, keine `+` oder `#` |
| `backend` | str | optional, `zigbee2mqtt` (Standard) oder `zha`; wird nur geschrieben, wenn er vom Standard abweicht |

Eindeutigkeit: `id` und `base_topic` nur einmal. Den Broker bringt die HA-MQTT-Integration mit; eigene Broker (`BrokerConfig`) gibt es nicht mehr. Ein in älteren Daten gespeichertes Feld `broker` wird beim Lesen übergangen.

### `NormalizerSettings`

| Schlüssel | Standard | Erlaubt | Wirkung |
|---|---|---|---|
| `max_future_skew_ms` | `300000` (5 min) | `0..3600000` | max. Zukunftsabweichung eines Ereignisses gegenüber `sent_at` |
| `max_event_age_ms` | `86400000` (24 h) | `60000..2592000000` (30 d) | max. Alter eines Ereignisses gegenüber `sent_at` |
| `assumed_initial_radius` | `30` | `1..255` | angenommener Start-Radius für die Hop-Schätzung |
| `dedup_window` | `4096` | `16..1000000` | Anzahl gemerkter `(collector.id, seq)` zur Duplikaterkennung |

Alle Werte Ganzzahlen, kein `bool`. Ist ein Wert ungültig, wird ein Befund gemeldet.

### `StorageSettings`

| Schlüssel | Standard | Erlaubt | Wirkung |
|---|---|---|---|
| `raw_retention_hours` | `48` | `1..720` | Aufbewahrung Rohmessungen |
| `rollup_5m_retention_days` | `14` | `1..365` | Aufbewahrung 5-Minuten-Werte |
| `rollup_1h_retention_days` | `90` | `1..3650` | Aufbewahrung Stundenwerte |
| `event_retention_days` | `90` | `1..3650` | Aufbewahrung Ereignisverlauf |
| `max_size_mb` | `1024` | `16..1048576` | Obergrenze der Datenbank |
| `flush_interval_s` | `120` | `1..300` | Abstand des gesammelten Schreibens; ein gespeicherter Wert `5` oder `60` (alte Standards) wird beim Laden auf `120` umgestellt, andere Werte bleiben (`upgrade_stored_config`) |
| `buffer_limit` | `50000` | `1000..1000000` | höchstens gepufferte Beobachtungen |

Alle Werte Ganzzahlen, kein `bool`. Änderungen wirken beim nächsten Schreib- bzw. Aufräumschritt (`Storage.configure`).

### `MetricsSettings`

Mindestmengen der [Kennzahlen](#kennzahlen). Ganzzahlen, kein `bool`; wirken bei der nächsten Abfrage. Noch ohne eigene Oberfläche. In HA werden sie mit `.storage/azd.settings` gespeichert.

| Schlüssel | Standard | Erlaubt | Wirkung |
|---|---|---|---|
| `min_samples` | `5` | `1..1000` | Werte bzw. Anfragen, ab denen Perzentile, Quoten und Mittelwerte erscheinen (Altprojekt `LATENCY_MIN_SAMPLES`) |
| `reports_min_counted` | `50` | `1..100000` | gezählte Report-Frames, ab denen `report_gaps` gilt |
| `reports_min_ok_pct` | `90` | `1..100` | Mindestanteil `ok` in % für `report_gaps` |
| `stable_min_history_min` | `60` | `1..10080` | Mindesthistorie in Minuten für `stable_since` |

### Geheimnisbehandlung

Die Core-Konfiguration enthält keine Zugangsdaten (auch keine Broker-Passwörter); `CoreConfig.to_dict()` kann deshalb ungefiltert über die API gehen.
