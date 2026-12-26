# Zielarchitektur

[English](ARCHITEKTUR.md) | **Deutsch**

**Stand:** Version siehe [`VERSION`](../VERSION). **Was:** Module, Abhängigkeitsregeln, Datenfluss, Auslieferung und Lastziel von Advanced Zigbee Diagnostics. **Warum:** Ein gemeinsamer, von Home Assistant unabhängiger Core mit klaren Grenzen verhindert doppelte Logik und einen neuen Monolithen.

Referenzen: [Datenmodell](DATENMODELL.de.md), [API](API.de.md), [Sammler-Vertrag](SAMMLER_VERTRAG.de.md).

## Überblick

```mermaid
flowchart LR
    radio["Coordinator / Zigbee-Geräte"] <--> z2m["Zigbee2MQTT"]
    z2m --- collector["azd_collector<br/>(Z2M-Erweiterung, TypeScript)"]
    collector -- "Rohereignis-Batches<br/>&lt;base&gt;/bridge/azd/events" --> broker["MQTT-Broker"]
    z2m <-- "bridge/* (Inventar, Requests)" --> broker
    broker <--> transport["MQTT-Transport<br/>(HA-MQTT)"]
    transport --> core["azd_core<br/>(Python, plattformunabhängig)"]
    core --> ha["HA-Adapter<br/>custom_components/azd"]
    ha --> fe["Gemeinsames Frontend<br/>TypeScript/Lit"]
    replay["Replay-Datei"] -. "nur Replay/Test" .-> core
```

## Module

Vorhanden = in dieser Version umgesetzt; sonst Zielphase.

| Modul | Ort | Verantwortung | Stand |
| --- | --- | --- | --- |
| Datenmodell | [`azd_core/model/`](../core/src/azd_core/model/) | Versioniertes internes Modell: Identität, Adresszeitleiste, Beobachtungen, Ereignisse, Fähigkeiten | vorhanden (v1) |
| Konfiguration | [`azd_core/config.py`](../core/src/azd_core/config.py) | Validiertes, versioniertes Konfigurationsmodell; Geheimnisse nur im Backend | vorhanden (v1) |
| Ports | [`azd_core/ports.py`](../core/src/azd_core/ports.py) | Schnittstellen zu Zeit, Konfiguration, Speicher, MQTT (mit Verbindungsstatus), Berechtigung, Ereignissen, Hintergrundaufgaben sowie `Connector`, über den die Laufzeit Verbindungen öffnet, prüft und Z2M-Instanzen erkennt | vorhanden |
| Erfassung | [`azd_core/ingest/`](../core/src/azd_core/ingest/) | Sammler-Vertrag prüfen, Rohereignisse ins Modell normalisieren, Datenqualität zählen | vorhanden (v1) |
| API | [`azd_core/api.py`](../core/src/azd_core/api.py) | Laufzeitunabhängige Befehle, serverseitige Berechtigung, Fehlercodes | vorhanden (v1) |
| Laufzeit | [`azd_core/runtime.py`](../core/src/azd_core/runtime.py) | Verdrahtung, Betriebsart Produktiv/Replay/Test, Status, Befehle | vorhanden |
| Gemeinsame Bausteine | [`params.py`](../core/src/azd_core/params.py), [`statefile.py`](../core/src/azd_core/statefile.py), [`payload.py`](../core/src/azd_core/payload.py), [`setting_fields.py`](../core/src/azd_core/setting_fields.py) | Prüfung von Befehlsparametern; JSON-Zustandsdateien neben der Datenbank (atomar schreiben, defekte als `.broken` beiseitelegen); MQTT-Nutzlasten mit Größengrenze dekodieren; Felder der Einstellungsabschnitte `engine` und `infrastructure` | vorhanden |
| Lokale Adapter | [`azd_core/adapters/`](../core/src/azd_core/adapters/) | Systemzeit, Ereignisverteilung, Berechtigung, Aufgaben, Speicher im Arbeitsspeicher (Tests, Replay, Kommandozeile), Replay | vorhanden |
| Testhilfen | [`tests/azd_testing/`](../tests/azd_testing/) | Manuelle Uhr, aufzeichnender Testtransport, Test-Connector, Simulatoren für Zigbee2MQTT und Z-Stack, erzeugte Testdatensätze; außerhalb des Pakets `azd_core` | vorhanden |
| Persistenz | [`azd_core/storage/`](../core/src/azd_core/storage/) | SQLite in eigenem Thread: versioniertes Schema mit Migrationen, Integritätsprüfung, gesammeltes Schreiben, Verdichtung (5 min, 1 h), Aufbewahrung, Größenobergrenze, Ereignis- und Statistik-Abfragen ([Details](DATENMODELL.de.md#persistenter-speicher-azd_corestorage)) | Core und HA (`/config/azd/azd.db`, Backup-Plattform, Repairs) vorhanden; Lasttest siehe [Lastziel](#lastziel) |
| Statistik | [`azd_core/metrics/`](../core/src/azd_core/metrics/) | Zeitfenster, Perzentile, Bezugsgrößen, Mindestmengen | Zeitfenster, Auflösungswahl und Aggregate in [`storage/aggregate.py`](../core/src/azd_core/storage/aggregate.py); Dauerklassen, Perzentile, Kennzahlkatalog und `stats/summary` in `metrics/` ([Kennzahlen](DATENMODELL.de.md#kennzahlen)); Antwortzeitverlauf für Diagramme `stats/series` in `metrics/series.py` ([Antwortzeitverlauf](DATENMODELL.de.md#antwortzeitverlauf)); die Summen je Zeitabschnitt über alle Geräte bildet der Speicher (SQLite in SQL, `max_slices`) |
| Diagnoseprofile | [`azd_core/profiles/`](../core/src/azd_core/profiles/) | Felder mit Herkunft, Standard- und Rückfallprofile, Zuordnung aus Inventar-Merkmalen, Vererbung, Ausschlüsse, Vorschläge; Abschnitt `diagnostics` der Konfiguration | Core und API vorhanden ([Diagnoseprofile](DATENMODELL.de.md#diagnoseprofile)); Editor: `frontend/src/views/profile-editor.ts` |
| Diagnose-Engine | [`azd_core/diagnosis/`](../core/src/azd_core/diagnosis/) | Bewertung nach effektivem Profil: Kategorie, Gründe mit Messwert, Grenzwert, Zeitraum und Tatsache/Vermutung, vorübergehend/dauerhaft, Einschwingzeit, Hysterese, Routensuche, Pairing, Netzzustand aus `bridge/health` | Core und API vorhanden ([Diagnose-Engine](DATENMODELL.de.md#diagnose-engine)): reine Regeln in `rules.py`, Datenbeschaffung, Hintergrundbewertung und Ereignis `rating_changed` in `engine.py`; Bewertungen werden nicht gespeichert, sondern je Abfrage aus den Kennzahlen berechnet; Ansicht: `frontend/src/views/diagnosis.ts` (Diagnoseseite, Gerätediagnose, Kurzkarte) und `profile-editor.ts`, die nur anzeigen, was der Core liefert; das Gesamturteil fasst nur die Anzahlen des Cores zusammen („Handlungsbedarf“ bei mindestens einem kritischen Gerät oder einer Warnung, sonst „Beobachten“ bzw. „Unauffällig“, ohne Bewertung „Noch keine Werte“) |
| Routing | [`azd_core/routing/`](../core/src/azd_core/routing/) | Hops, letzter Hop, Router-Nutzung, Abhängigkeiten, Engpässe, Pfad und Parent je Gerät mit Quellenvorrang (`precedence.py`), Routenverlauf, Antwortzeit nach Rückweg (`performance.py`); zuletzt bekannte Route und Parent-Verlauf in `azd-routing.json` neben der Datenbank ([Routing-Analyse](DATENMODELL.de.md#routing-analyse)) | Core, API (`routing/routers`, `routing/device`, `routing/performance`) und Ansicht vorhanden; Kind-Einträge und Link-LQI aus den Nachbartabellen der Netzwerkkarte |
| Netzwerkkarte | [`azd_core/networkmap/`](../core/src/azd_core/networkmap/) | Tabellen-Normalisierung mit Audit (`tables.py`), deterministisches Layout (`layout.py`), Kartenaufbau aus Tabellen, Routing-Pfaden und Verlauf (`view.py`), gestreamter Scan gegen den Port `TableChannel` (`scan.py`), Tabellenabfragen über den Abfragekanal des Sammlers (`collector.py`), Dienst mit Befehlen, Aufgabe `network_map` und Speicher `azd-networkmap.json` (`service.py`); Rückfall über `bridge/request/networkmap` ([Netzwerkkarte](DATENMODELL.de.md#netzwerkkarte), [API](API.de.md#netzwerkkarte)) | vorhanden; Ansicht `frontend/src/views/network-map.ts` mit `components/map-canvas.ts` (SVG, Zoom, Pan, Pinch, Ziehen) und `views/map-model.ts` (reine Anzeigeregeln); Lovelace-Karte `frontend/src/entry-card.ts` → `custom_components/azd/frontend/azd-card.js` (nur HA) |
| Operationen | [`azd_core/operations/`](../core/src/azd_core/operations/) | Aufgaben mit Zustand, Fortschritt, Zeitanteilen und Ergebnis; Funkkoordination je Instanz (eine funkintensive Aufgabe zur Zeit, Warteschlange nach Priorität); Journal `azd-operations.json` neben der Datenbank; nach einem Neustart werden offene Aufgaben als abgebrochen vermerkt, nichts startet von selbst; Verlauf mit beobachteten Netzwerkkarten der Z2M-Oberfläche ([API](API.de.md#aufgaben-und-verlauf)) | Grundgerüst vorhanden (Aufgabenarten „Vom Gerät abrufen“, Energy Scan, Netzwerkkarten-Scan `network_map`, aktive Tests) |
| Aktive Tests | [`azd_core/active_tests/`](../core/src/azd_core/active_tests/) | Geräte-, Router-, Wake-up- und Ende-zu-Ende-Tests als Aufgaben über den Funkkoordinator; Geräte-, Routertest und Hintergrundprüfung fragen über den Abfragekanal des Sammlers (`bridge/azd/request` → `bridge/azd/response`, Fähigkeit `read_requests`): je Abfrage eine Anfrage-ID, der Sammler liest `genBasic`/`zclVersion` und antwortet mit derselben ID, sonst zählt nichts (`probe.py`). Rückfall ohne diesen Kanal (Abfrageart im Ergebnis, `fallback: true`) sowie Wake-up- und Ende-zu-Ende-Test: Abfrage über Z2M `<name>/get` mit einem lesbaren Wert: Antwort = nächste Gerätenachricht mit dem Schlüssel, Fehler aus `bridge/logging`, Funkzeit aus `ROUND_TRIP_TIME` des Sammlers; Geräte ohne lesbaren Wert per Grundabfrage `<name>/set` `{"read":{"cluster":"genBasic","attributes":["zclVersion"]}}` nur mit aktivem Sammler: Antwort = `request_done` des Sammlers für das Gerät im Fenster, Fehler aus `bridge/logging` oder `request_done`; Bewertung über `rate_test` der Diagnose (`service.py`); Hintergrundprüfungen einzelner Router mit Hintergrund-Vorrang, standardmäßig aus, Ergebnisse in `azd-background.json` (`background.py`) ([API](API.de.md#aktive-tests)) | vorhanden; Ansicht `frontend/src/views/tests.ts` (Seite „Tests“, „Test starten“ in der Geräteverwaltung); Grenzen des Rückfalls: MQTT nicht von Zigbee2MQTT trennbar, Antwort aus dem Z2M-Zwischenspeicher (`cache_state`) oder eine Meldung des Geräts nicht sicher ausschließbar, ohne Sammler keine Funkzeit; bei der Grundabfrage zählt jede andere Anfrage an das Gerät mit, die im Fenster beginnt (±2 s Uhrenabweichung) (z. B. die Verfügbarkeitsprüfung von Z2M), und die Antwort kommt erst mit dem nächsten Sammler-Paket (Zeitlimit + 7 s) |
| Inventar | [`azd_core/inventory.py`](../core/src/azd_core/inventory.py) | Geräte, Gruppen, Netzdaten, Verfügbarkeit und Diagnosefelder einer Instanz mit allen Abfragen, unabhängig vom Backend; befüllt über `set_*`-Methoden, kennt kein Nachrichtenformat. `Core.inventory()` liefert es, `Core.bridge_mirror()` seine Zigbee2MQTT-Form | vorhanden |
| Backend | [`azd_core/backend.py`](../core/src/azd_core/backend.py) | Quelle einer Instanz (`backend`, `zigbee2mqtt` oder `zha`) und Funktionsliste je Backend; gefragt wird nach einer Funktion, nicht nach dem Namen | vorhanden |
| ZHA | [`azd_core/zha/`](../core/src/azd_core/zha/), [`custom_components/azd/zha.py`](../custom_components/azd/zha.py) | Der HA-Adapter liest ZHA (Grundstufe: Verwaltungen von Home Assistant; erweiterte Diagnose: Objekte von ZHA im Arbeitsspeicher) und übergibt dem Core einfache Daten als `ZhaSnapshot`; nur dieses eine Modul kennt ZHA. Der Core macht daraus Inventar, Beobachtungen, Ereignisse und Tabellen. Nur passiv; Schlüssel und Backups werden nie gelesen | vorhanden (experimentell) |
| Bridge-Spiegel | [`azd_core/bridge.py`](../core/src/azd_core/bridge.py) | Lesender Spiegel je Instanz von `bridge/info`, `devices`, `groups`, `state`, Verfügbarkeit und Diagnosefeldern der Gerätezustände (Positivliste, begrenzt, nur im Arbeitsspeicher); Lesebefehle und Push-Ereignisse ([API](API.de.md#bridge-spiegel-und-geräteverwaltung-lesend)) | vorhanden (nur lesend); Aktionen an Zigbee2MQTT (Vom Gerät abrufen, Log-Level, Neustart) in `management.py`; schreibende Geräteverwaltung bietet Zigbee2MQTT selbst |
| Z2M-Log | [`azd_core/z2m_log.py`](../core/src/azd_core/z2m_log.py) | Logpuffer je Instanz (nur im Arbeitsspeicher, nur `write`, nie gepusht) ([API](API.de.md#z2m-log)); Anlernen bietet Zigbee2MQTT selbst | vorhanden |
| Infrastruktur und Eigendiagnose | [`azd_core/infrastructure/`](../core/src/azd_core/infrastructure/) | Regeln für Coordinator-Hänger, Massenausfall, Host/Transport, netzweite Hinweise (reine Funktionen in `rules.py`); `monitor.py` zählt im Ingest-Pfad je Minute, wertet alle 10 s aus (im Replay im Takt der Wiedergabe), führt offene Probleme mit `correlation_id`, schreibt `data_gap` für MQTT-Trennung, verworfene Nachrichten und AZD-Stillstand und hält Lebenszeichen und offene Probleme in `azd-infrastructure.json`; `override.py` setzt Geräte während eines Problems auf „nicht ausreichend bewertbar“; `coordinator.py` liest `bridge/info` und `bridge/health` per Positivliste (nie den Netzwerkschlüssel); `medium.py` erkennt das Speichermedium über `/sys`; `host_card.py` schlägt Entitäten des Coordinator-Boards vor und normalisiert deren Werte, die HA über `custom_components/azd/coordinator_entities.py` liefert (nur HA) ([Infrastruktur](DATENMODELL.de.md#infrastruktur), [API](API.de.md#infrastruktur-und-coordinator)) | vorhanden; Ansicht `frontend/src/views/coordinator.ts` (Diagnose-Stopp „Coordinator bis HA“), `system.ts` (Einstellungen → System), `events.ts` (Ereignisverlauf) |
| Coordinator-Adapter | [`azd_core/ingest/`](../core/src/azd_core/ingest/) (Z-Stack, EmberZNet im Sammler), [`azd_core/zerostack/`](../core/src/azd_core/zerostack/) | Firmware-spezifische Telemetrie (ZeroStack, Z-Stack, weitere) | Z-Stack und Ember über den Sammler; ZeroStack-Telemetrie opt-in über den Sammlerkanal `bridge/azd/config` |
| Energy Scan und Management | [`azd_core/energy_scan/`](../core/src/azd_core/energy_scan/), [`custom_components/azd/supervisor.py`](../custom_components/azd/supervisor.py) | Port `ServiceControl` (Zigbee2MQTT stoppen, starten, Zustand) mit Adapter HA-Supervisor (Add-on); Z-Stack-MT-Client (`znp.py`, TCP oder seriell, nur Standardbibliothek); Scan als Aufgabe `energy_scan` über den Funkkoordinator; Journal und Scans in `azd-energy-scan.json`; Wiederanlauf nach Absturz; Marker `bridge/azd/operation` gegen parallele Installationen; Analyse (Empfehlung, Vergleich) in `analysis.py` ([API](API.de.md#energy-scan-und-kanalanalyse)) | vorhanden; Kanalwechsel verschoben; weitere Wege (systemd o. ä.) nach Bedarf |
| Export/Replay | [`azd_core/export/`](../core/src/azd_core/export/), [`replay_runner.py`](../core/src/azd_core/replay_runner.py), [`replay_summary.py`](../core/src/azd_core/replay_summary.py), Generator [`tests/azd_testing/datasets.py`](../tests/azd_testing/datasets.py) | Pseudonymisierter Export mit Positivliste ([Format](EXPORTFORMAT.de.md)); Testdatensätze, Replay sofort/Echtzeit/Faktor/schrittweise mit Replay-Uhr, vergleichbare Zusammenfassung ([Testdatenformat](TESTDATENFORMAT.de.md)); `replay_runner.py` und `replay_summary.py` gehören nicht ins HA-Paket | vorhanden |
| Werte und Benachrichtigungen | [`azd_core/automation/`](../core/src/azd_core/automation/) | Entitätswerte aus vorhandenen Lesebefehlen (`values.py`), Filter, Zusammenfassen und Ruhezeit für Benachrichtigungen (`notifications.py`, `Notifier` ohne eigenen Zeitgeber) | vorhanden (HA nutzt es) |
| HA-Adapter | `custom_components/azd/` | Config-Flow, HA-MQTT-Transport, WebSocket-Brücke, Entitäten (`sensor.py`, `binary_sensor.py`), Aktionen (`services.py`), Ereignisbus, Benachrichtigungen und Repairs (`notifications.py`) | vorhanden |
| Frontend | `frontend/` | Ansichten in TypeScript/Lit, HA-Bordmittel wo vorhanden | vorhanden |
| Sammler | `z2m_extension/` | Schlanke Z2M-Erweiterung `azd_collector`: Rohereignisse passiv abgreifen und bündeln; auf Anfrage des Cores genau eine Leseabfrage `genBasic`/`zclVersion` je Anfrage-ID (`src/reads.ts`, [Abfragekanal](SAMMLER_VERTRAG.de.md#abfragekanal)) ([Verhalten](SAMMLER_VERTRAG.de.md#verhalten-des-sammlers-azd_collector), [Installation](SAMMLER_INSTALLATION.de.md)) | vorhanden |

## Abhängigkeitsregeln

1. `azd_core` importiert keine Plattformbibliothek: weder `homeassistant` noch `aiohttp` noch `aiomqtt`. Der Test [`test_independence.py`](../tests/core/test_independence.py) erzwingt das. Der Core hat keine Laufzeitabhängigkeiten außer der Standardbibliothek.
2. Innerhalb des Core zeigen Abhängigkeiten nur nach innen: `model` hängt von nichts ab; `config`, `ports` und `ingest` nutzen `model`; `storage` nutzt `model`, `config` und `ports` (nie umgekehrt); `runtime` verbindet alles. Fachmodule (Statistik, Diagnose, Routing) arbeiten nur auf dem internen Modell, nie auf Rohformaten.
3. Adapter (HA, Replay, Test) implementieren Ports und übersetzen Transporte in `ApiRequest`/`ApiResponse`. Sie enthalten keine Diagnoselogik.
4. Das Frontend greift über eine einheitliche Zugriffsschicht auf die API v1 zu; Berechnungen bleiben im Core.
5. Firmware-spezifisches steckt in Coordinator-Adaptern bzw. im Sammler und wird über Fähigkeiten (`Capability`) gemeldet.

## Datenfluss

1. `azd_collector` beobachtet in Zigbee2MQTT empfangene Frames, gesendete und beantwortete Anfragen, Route Records und Coordinator-Telemetrie. Er bündelt sie begrenzt und veröffentlicht alle paar Sekunden einen Batch, nie als Retained-Nachricht.
2. Der MQTT-Transport der Instanz liefert die Batches an den Core. In HA ist das die vorhandene HA-MQTT-Verbindung.
3. Der Normalisierer prüft den Vertrag und erkennt Duplikate, Lücken, Retained-Nachrichten und unplausible Zeiten. Er ordnet Netzwerkadressen zeitrichtig Geräten zu und erzeugt Beobachtungen und Ereignisse mit Herkunft und Qualität.
4. Speicher und Ereignisweitergabe übernehmen die Ergebnisse. Der SQLite-Speicher puffert sie und schreibt sie jede Minute gesammelt in einem eigenen Thread (früher, sobald 5 000 Beobachtungen gepuffert sind, und immer beim Beenden); Geräteidentitäten samt Adresszeitleiste werden mitgeschrieben und beim Start geladen. Statistik und Diagnose arbeiten ausschließlich darauf.
5. Die API stellt Abfragen, Aktionen und Ereignisse bereit; der HA-Adapter übersetzt sie auf die WebSocket-API von HA.

Inventar und Gerätezustände liest der Bridge-Spiegel über ein Abonnement `<base>/#` je Instanz: Aus `bridge/info`, `devices`, `groups`, `state`, `<gerät>/availability` und `<gerät>` übernimmt er nur Felder einer Positivliste (bei Gerätenachrichten nur Signal, Batterie und `last_seen`; die Batterie verlässt den Core nur als Merker `battery_low`) und verwirft alles andere sofort. Er sendet nichts. Anfragen an `bridge/request/*` stellen nur die Aktionen an Zigbee2MQTT ([API](API.de.md#aktionen-an-zigbee2mqtt)).

Der Energy Scan ist der einzige Weg, auf dem AZD Zigbee2MQTT selbst stoppt: nur nach Bestätigung, nur über die je Instanz eingerichtete Management-Schnittstelle. Vor dem Stopp schreibt er Journal und Marker, misst dann direkt am Coordinator (Z2M hält den Port in dieser Zeit nicht) und startet Zigbee2MQTT danach in jedem Fall wieder; ein offener Eingriff wird beim nächsten Start von AZD abgeschlossen. Die Unterbrechung erscheint als `planned_interruption`; der Neustart von Zigbee2MQTT löst in der Diagnose die Einschwingzeit aus.

Die Diagnose-Engine liest die Kennzahlen aus dem Speicher (wie `stats/summary`), dazu aus dem Bridge-Spiegel Verfügbarkeit und Rolle, aus `outages.py` vergangene Ausfälle, aus dem Ingest-Pfad das letzte Lebenszeichen je Gerät und aus `bridge/health`, `bridge/event` und `bridge/state` Netzzustand, Kopplungen und Neustarts (nur im Arbeitsspeicher). Live prüft eine Hintergrundaufgabe alle 30 s, ob eine Bewertung fällig ist (Standard alle 5 min); im Replay ruft der Ingest-Pfad sie auf der Replay-Uhr auf. Stufenwechsel nach der Hysterese gehen als `rating_changed` in den Ereignisspeicher und über `diagnostic_event` an die Oberfläche, danach folgt `diagnosis_updated`. Der Zustand der Hysterese (gemeldete und wartende Stufe je Gerät) steht in `azd-diagnosis.json` neben der Datenbank, geschrieben frühestens 15 min nach einer Änderung und beim Beenden ([Diagnose-Engine](DATENMODELL.de.md#dauer-hysterese-einschwingzeit)).

Die Infrastrukturüberwachung bekommt im Ingest-Pfad jede Nachricht mit ihrer Verarbeitungszeit, zählt je Minute Frames, Sendungen, Fehlschläge und Z-Stack-Ablehnungen und sammelt die Zeiten der Wegabschnitte; aus dem Bridge-Spiegel liest sie `bridge/state`, Verfügbarkeitswechsel, `bridge/info` und `bridge/health`, vom Transport Verbindung und verworfene Nachrichten. Eine Hintergrundaufgabe wertet alle 10 s aus; vor jeder Bewertung der Diagnose-Engine gelten die offenen Probleme für die betroffenen Geräte, und ihre Hysterese ruht. AZD sendet dabei nichts; nur `bridge/health_check` und `coordinator/check` fragen auf Anforderung Zigbee2MQTT.

Die Routing-Analyse bekommt im Ingest-Pfad nach der Diagnose die Beobachtungen jedes Batches (`route_record`, `join_parent`, `last_hop`, `hop_count`) und hält daraus je Gerät die zuletzt bekannte Route, Beitritt, letzten Hop, Parent-Verlauf und Routenwechsel; gespeichert beim Beenden und nach einer Routen- oder Parent-Änderung höchstens einmal je Minute, sonst höchstens alle 15 min, ohne `fsync` ([DATENMODELL.md](DATENMODELL.de.md#zuletzt-bekannte-route-azd-routingjson)). Router-Nutzung, Hops und Verlauf rechnet sie je Abfrage aus den Kennzahlen und Rohwerten des Speichers. Die Diagnose-Engine fragt sie nach Routenwechseln je gleitender Stunde, Flattern, letzten Hops und Hop-Grundlage und bewertet die Relais eines Geräts mit (`slow_route`, `behind_weak_relay`), auch wenn nur dieses Gerät abgefragt wird.

## Frontend

`frontend/` enthält eine Lit-Anwendung in TypeScript für das HA-Panel und die Lovelace-Karte. Den Zugriff auf HA kapselt eine Plattformschicht (`src/platform/`): Verbindung, Sprache, Rechte und Theme kommen aus dem `hass`-Objekt; die Ansichten selbst greifen nicht auf HA-Objekte zu und laufen so auch im Browser-Testrahmen mit nachgebautem `hass`. Der Client bietet `call` und `subscribe` auf die API v1; je Seite gibt es genau ein Ereignisabo, egal wie viele Ansichten zuhören.

- **Daten:** Ein Store hält Status, Instanzen und Speichereinstellungen je als eigene Quelle mit Fehler- und Ladezustand. Weitere Lesebefehle (`device/list`, `device/get`, `group/list`, `event/list` …) holt `Store.query(befehl, parameter)` als gemeinsam genutzte, begrenzt zwischengespeicherte Quelle; Ansichten melden sich darüber an und ab. Push-Ereignisse (`bridge_changed`, `device_changed`, `diagnostic_event`, `energy_scan_changed`) laden betroffene Quellen gebündelt (500 ms) nach oder ändern einen Listeneintrag direkt. Gleichzeitige Abrufe werden zusammengelegt; kommt ein Push-Ereignis, während ein Abruf derselben Quelle unterwegs ist, folgt danach genau ein weiterer Abruf, weil die Antwort des laufenden den Stand vor der Änderung zeigen kann (sonst bliebe etwa ein längst beendeter Kartenscan als „läuft“ stehen). Als Rückfallebene für ein verlorenes Ereignis liest die Karte während eines Scans nach 10 Sekunden ohne Antwort neu, und die Aufgabenliste wird mit laufenden Aufgaben alle 15 Sekunden mit dem Status nachgelesen. Den letzten frischen Stand legt er begrenzt im `localStorage` ab und zeigt ihn nach einem Neustart oder Verbindungsverlust als „veraltet“ an. Der Status wird bei sichtbarer Seite alle 15 Sekunden und nach Ereignissen neu abgefragt.
- **Darstellung:** In HA werden vorhandene HA-Elemente (`ha-card`, `ha-svg-icon`) genutzt, sobald sie registriert sind; sonst zeichnen eigene schlanke Komponenten mit denselben HA-CSS-Variablen. Fehler einer Komponente bleiben auf diese beschränkt.
- **Ansichten:** Übersicht, Geräte (Reiter Liste, Gruppen, Bindings), Gerätedetail (Reiter „Diagnose“ `/devices/<instanz>/<ieee>` und „Verwaltung“ `/devices/<instanz>/<ieee>/manage`), Performance (`/performance`: Antwortzeit nach Rückweg, Hops und Routenwechsel, eigener Zeitraum), Funkanalyse (`/radio`: Energy Scan, Kanalbelegung als eigene SVG-Komponente `energy-chart.ts` (16 feste Balken mit Wertebeschriftung, Rahmen für den Betriebskanal, schraffierter WLAN-Zeile und Tabelle als Alternative brauchen keine Bibliothek), Vergleich, Empfehlung; Karte „Funkkanäle“ in der Übersicht nur mit gespeichertem Scan), Aufgaben (Reiter „Laufend und wartend“ und Verlauf, `/tasks`, `/tasks/history`; Kopfzeilen-Chip und Zähler in der Navigation zeigen laufende Aufgaben), Ereignisse und Einstellungen.
- **Texte:** Alle Texte stehen in `src/locales/de.json` und `en.json`; ein Test prüft gleiche Schlüssel, Platzhalter und dass keine festen Texte in Vorlagen stehen.
- **Build:** esbuild baut zwei Bundles, `custom_components/azd/frontend/azd-panel.js` (Panel) und `custom_components/azd/frontend/azd-card.js` (Lovelace-Karte). Beide liegen im Repository, damit das Marketplace-Paket ohne Node auskommt. Node läuft nur im Container (`scripts/frontend-pruefen.sh`, `--build` baut neu); die Prüfung vergleicht die eingecheckten Bundles mit einem frischen Build und führt Browser-Tests in Chromium, Firefox und WebKit (Playwright-Container) aus.

## Sicherheit von Test und Replay

Jeder Transport trägt eine Art (`production`, `replay`, `test`). Eine Laufzeit im Modus Replay oder Test lehnt Produktivtransporte technisch ab (`SafetyError`); der Replay-Transport verweigert jedes Senden. Im Replay folgt die Uhr des Cores der Zeit der abgespielten Nachrichten (`ReplayClock`), damit Ergebnisse nicht von der Rechnerzeit abhängen. Tests laufen ausschließlich mit Test- oder Replay-Transporten und ohne Netzwerkzugriff. Die Art ist eine Selbstauskunft des Transports: Die Trennung schützt vor Fehlbedienung und Programmierfehlern, nicht vor absichtlich falsch deklarierten Transporten. Den Produktivtransport erzeugt deshalb ausschließlich der Laufzeitadapter von HA.

## Auslieferung

| Ziel | Inhalt | Nicht enthalten |
| --- | --- | --- |
| Marketplace (ZIP-Release, `zip_release: true`) | `custom_components/azd/` mit HA-Adapter, Laufzeitteil von `azd_core` (darin der gebaute Sammler `bundles/azd_collector.cjs` für die Installation aus der Oberfläche), gebautem Frontend-Bundle und dem gebauten `azd_collector.cjs` für die Installation von Hand | Quellen von Frontend und Sammler, Replay-Kommandozeile, Beispiele, Tests (samt `tests/azd_testing`), Dokumentation |
| Entwicklung | gesamtes Repository; Umgebung unter `tmp/venv` | – |

Den Marketplace-Inhalt baut `scripts/release-bauen.py` ohne Beispiele, Kommandozeile, Replay-Starter und Replay-Zusammenfassung (die Testhilfen liegen ohnehin unter `tests/azd_testing/`); dazu kommen `LICENSE`, `NOTICE` und `LICENSE-APACHE-2.0`. `tests/core/test_release.py` listet den Inhalt und lädt den mitgelieferten Core ohne Replay-Werkzeuge. Die Version stammt immer aus `VERSION`; `scripts/version.py` überträgt sie in alle Ziele.

## Lastziel

| Größe | Wert |
| --- | --- |
| Geräte je Instanz | bis 500 |
| Instanzen je AZD | bis 3 |
| Dauerlast gesamt | 50 Zigbee-Nachrichten pro Sekunde |
| Referenznetz des Nutzers | 88 Geräte, ZeroStack-Coordinator |

Grenzen: begrenzte Warteschlangen und Puffer; bei Überlast werden verworfene Daten gezählt und als Lücke ausgewiesen. Blockierende Arbeit (Datenbank, Statistik) läuft außerhalb des Event-Loops von HA. Vor Version 1 wird der Lasttest erneut abgenommen.

### Lasttest

[`scripts/lasttest.py`](../scripts/lasttest.py) speist deterministisch erzeugte Collector-Batches (Vertrag v1, fester Seed) über den echten Ingest-Weg in einen Core mit SQLite-Speicher unter `tmp/`; kein Broker, kein Netzwerk. Der Verkehrsmix (Anteil Anfragen, Router, Hops, Wiederholungen, Fehlerarten, Aktivitätsverteilung, Adresswechsel) ist aus zusammengefassten Kennzahlen des Referenznetzes abgeleitet, ohne Inhalte zu übernehmen; der Anteil der Route Records (10 %) ist eine Annahme.

- Kurzlauf (rund 30 s): Teil von `scripts/pruefen.sh` über [`tests/core/test_lasttest.py`](../tests/core/test_lasttest.py), 20 s Echtzeit und 1 simulierter Tag (kleines Netz, 16-MiB-Grenze). Harte Grenzen: nichts verworfen, angenommene gleich geschriebene Messwerte, Loop-Verzögerung p99 unter 250 ms, Puffer nie voll, Beenden mit vollem Puffer unter 5 s ohne Verlust, Größengrenze eingehalten.
- Volllauf (rund 80 min, nur von Hand): `bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lasttest.py` (Optionen `--short`, `--mode realtime|timelapse`, `--seconds`, `--days`, `--seed`, `--folder`, `--instances`, `--devices`, `--rate`). Ergebnis als `ergebnis.json` und `zusammenfassung.md` unter `tmp/lasttest/`.
- Gemessen: Echtzeit 10 min mit 50 Nachrichten/s (CPU, RSS, Loop-Verzögerung, Puffer, `/proc/self/io`), Zeitraffer 3 simulierte Tage mit simulierter Uhr (Größe je Tag nach Roh, 5 min, 1 h, Ereignisse über `dbstat`; Dauer von Schreiben, Verdichtung, Aufbewahrung), Start (`quick_check`, Zählen) und Beenden mit vollem Puffer auf der 1-GiB-Datei, `stats/query` über eine ganze Instanz (alle Seiten).

Messumgebung: AMD Ryzen 7 5800X3D (8 Kerne), 31 GB RAM, NVMe-SSD (WD_BLACK SN850X, btrfs), Linux, Python 3.14.4, SQLite 3.46.1. **Raspberry Pi und SD-Karte sind nicht gemessen**; dort sind CPU-Zeiten und vor allem Schreibzeiten deutlich höher zu erwarten.

Ergebnisse vom 2026-12-23, bevor offene Verdichtungsintervalle im Speicher blieben (Werte danach: [Laufende Verdichtungsintervalle](#laufende-verdichtungsintervalle-im-speicher)) (Lauf `voll-3` mit dem damals eingebauten Stand: Schreiben alle 60 s, Checkpoint alle 10 000 Seiten, Aufräumen 20 000 Zeilen je Schritt, Kürzen nach `SHRINK_ORDER`; Rohwerte 48 h, Grenze 1 GiB). Einheiten: MiB = 1 048 576 Byte, GiB = 1024 MiB; die Einstellung „1 GB“ (`max_size_mb = 1024`) ist 1 GiB.

| Messung | Wert |
| --- | --- |
| Echtzeit 600 s, 3 x 500 Geräte | 29 916 Nachrichten (50,0/s), 119 703 Messwerte, nichts verworfen |
| CPU Core und Speicher | 3,7 s in 600 s (0,6 % eines Kerns) |
| Speicher (RSS) | 30 MiB vorher, Spitze 44 MiB |
| Loop-Verzögerung | p50 0,09 ms, p99 0,5 ms, max 130 ms |
| Puffer | höchstens 5 012 von 50 000; vorzeitiges Schreiben bei 5 000 etwa alle 25 s |
| Schreibtransaktion (kleine Datei) | p50 52 ms, p99 85 ms |
| Schreiblast Echtzeit | 464 MiB/h `write_bytes` (Datenbank am Ende 9,5 MiB, 72 Byte je Rohwert) |
| Schreibtransaktion an der Grenze (Zeitraffer 3 Tage) | p50 186 ms, p99 822 ms, max 1,27 s |
| Aufräumlauf je Minute an der Grenze | p50 16 ms, p99 834 ms, max 1,07 s (ganzer Lauf, nicht ein Schritt) |
| Grenze 1 GiB | erreicht nach 18,7 h, nie überschritten; Rohwerte am Ende von Tag 1/2/3: 17,9/15,5/13,5 h |
| Größe nach Tag 1/2/3 | Roh 928/835/741 MiB, 5 min 84/168/251 MiB, 1 h 9,8/19,5/29,1 MiB, Ereignisse unter 1 MiB |
| WAL | 63 MiB (66 MB) an der Grenze; zählt nicht zur Grenze |
| Schreiblast Zeitraffer je Tag | 118/168/177 GiB `write_bytes` (Tag 1 bis 18,7 h unter der Grenze) |
| Start auf 1 GiB | `quick_check` warm 2,9 s, kalt 5,4 bis 12,9 s (zwei Läufe); Zählen 0,3 s; Öffnen gesamt warm 3,2 s, kalt 13,4 s |
| Beenden | 0,06 s mit 1 664 Messwerten; 1,4 s mit vollem Puffer (48 078) auf 1 GiB |
| `stats/query` eine Instanz, alle Seiten | 24 h 2,1 s (5 min, 32 Seiten); 7 d 1,6 s (1 h, 24 Seiten); 14 d 3,4 s (1 h, 48 Seiten) |

Vergleich mit dem Vorlauf `voll-2` (gleicher Stand, aber Aufräumen 5 000 Zeilen je Schritt, Kürzen nur nach Alter): Schreiblast an der Grenze 124/196/205 GiB je Tag, Kürzen zusammen 946 s statt 727 s; die übrigen Werte lagen im Rahmen der Messschwankung (Echtzeit-Schreiblast 408 MiB/h, `quick_check` kalt 5,4 s). Innerhalb von 3 Tagen erreichen Rohwerte die geschützten 6 h noch nicht, das neue Kürzen greift im Zeitraffer also erst in der Hochrechnung.

Schreiblast nach Einstellung (Kurzexperimente mit 0,1 simuliertem Tag am Lastziel, `write_bytes` je simulierter Stunde): Schreiben alle 5 s mit Checkpoint alle 1 000 Seiten 7,0 GB; Checkpoint alle 10 000 Seiten 4,3 GB; alle 30 s 2,0 GB. Aufräumen an einer 128-MiB-Grenze (0,25 simulierte Tage): 5 000 Zeilen je Schritt 4,0 GB, 20 000 Zeilen 3,34 GB (16 % weniger), Aufräumzeit 77,5 s statt 34,8 s, längster Aufräumlauf 1,16 s statt 0,47 s. Kleines Netz (90 Geräte, 3 Nachrichten/s, ein Tag): 5 s 415 MB/h, 60 s mit langem Checkpoint 125 MB/h; Rohwerte 70 MiB je Tag, die 1-GiB-Grenze reicht dort bei weitem.

Hochrechnung am Lastziel mit Standard-Aufbewahrung: je Tag Roh 1,3 GiB, 5 min 84 MiB, 1 h 9,7 MiB. Ohne Grenze bräuchten Rohwerte (48 h) 2,6 GiB, 5-Minuten-Werte (14 d) 1,1 GiB, Stundenwerte (90 d) 0,9 GiB, zusammen rund 4,6 GiB. **1 GiB hält am Lastziel keine 48 h Rohwerte.** Mit der Kürzreihenfolge (siehe [DATENMODELL.md](DATENMODELL.de.md#aufbewahrung-und-größenobergrenze)) bleiben im Beharrungszustand 6 h Rohwerte, 1 Tag 5-Minuten-Werte, rund 62 Tage Stundenwerte und 90 Tage Ereignisse; `effective_retention` meldet das. Ohne den 6-h-Schutz wären die Rohwerte nach rund 11 Tagen ganz verdrängt worden.

Umgesetzt aus dem Lasttest: Schreiben standardmäßig alle 60 s statt 5 s (gespeicherte 5 s werden beim Laden umgestellt), WAL-Checkpoint alle 10 000 statt 1 000 Seiten (38 % weniger Schreiblast), Aufräumen in Schritten zu 20 000 statt 5 000 Zeilen, Größengrenze schützt 6 h Rohwerte, Puffer beim Beenden immer vollständig schreiben.

Grenzen der Messung: nur schnelle Hardware. Auf SD-Karten sind Schreib- und Aufräumzeiten und das Schließen mit Checkpoint (bis 66 MB WAL) deutlich länger; die Daten bleiben dabei im WAL gesichert.

### Laufende Verdichtungsintervalle im Speicher

Offene 5-Minuten- und Stundenintervalle bleiben im Arbeitsspeicher und werden einmal nach ihrem Ende geschrieben; nach einem Absturz werden sie aus den Rohdaten neu berechnet (Regeln: [DATENMODELL.md](DATENMODELL.de.md#verdichtung)). Gemessen am 2026-12-23 mit demselben Lasttest wie oben, alter Stand (Kopie per `git archive` unter `tmp/t005d/vorher`) und neuer Stand gleichzeitig auf demselben Rechner, gleicher Seed. Beide Läufe teilten sich CPU und Platte; Bytes sind je Prozess gezählt (`/proc/self/io`), Zeiten können sich gegenseitig beeinflusst haben.

| Messung | vorher | nachher |
| --- | --- | --- |
| **Lastziel** (3 × 500 Geräte, 50 Nachrichten/s) | | |
| Schreiblast Echtzeit (kleine Datei) | 465 MiB/h | 356 MiB/h (−23 %) |
| Schreiblast Zeitraffer je Tag 1/2/3 (an der 1-GiB-Grenze ab 18,7 h) | 117,5/171,3/181,9 GiB | 82,6/117,4/122,2 GiB (−30 bis −33 %) |
| Schreibvorgänge auf Verdichtungszeilen (3 Tage) | 47,7 Mio. | 6,2 Mio. (−87 %) |
| Schreibtransaktion Zeitraffer p50/p99 | 193/993 ms | 112/840 ms |
| Loop-Verzögerung Echtzeit p50/p99/max | 0,09/0,4/116 ms | 0,09/0,4/132 ms (unverändert im Rahmen der Schwankung) |
| CPU Core und Speicher (600 s) | 3,9 s | 3,8 s |
| RSS Spitze | 44 MiB | 54 MiB |
| Offene Intervalle höchstens | – | 15 938 (Echtzeit) bzw. 22 190 Einträge (Zeitraffer), geschätzt 4,9 bzw. 7,0 MiB (`sys.getsizeof`), Grenze 100 000 (rund 40 MB), nie übergelaufen |
| Beenden mit vollem Puffer auf 1 GiB | 1,4 s | 1,8 s (schreibt zusätzlich alle offenen Intervalle) |
| Öffnen warm; `stats/query` 24 h/7 d/14 d | 3,2 s; 2,1/1,7/3,4 s | 3,4 s; 2,2/1,7/3,6 s |
| **Netz mit 90 Geräten** (1 Instanz, 3 Nachrichten/s) | | |
| Schreiblast Echtzeit | 22,0 MiB/h | 19,7 MiB/h |
| Schreiblast Zeitraffer, 1 Tag | 2,93 GiB | 2,26 GiB (−23 %) |
| Schreibvorgänge auf Verdichtungszeilen je Tag | 638 804 | 124 164 (−81 %) |
| Offene Intervalle höchstens | – | 915 Einträge, rund 0,3 MiB |

Einordnung: Die Verdichtungszeilen werden jetzt fünf- bis zwölfmal seltener geschrieben. Die gesamte Schreiblast sinkt aber nur um ein Viertel bis ein Drittel, weil der Rest aus dem Einfügen der Rohwerte (Tabelle und zwei Indizes, verteilt über alle Geräte) und am Lastziel aus dem Kürzen an der Größengrenze stammt. Die Neuberechnung nach einem Absturz dauerte bei 720 000 Rohzeilen (1 h am Lastziel) rund 1,4 s zusätzlich beim Öffnen (unabhängige Prüfung). Ergebnisse: `tmp/t005d/{vorher,nachher}-{lastziel,netz90}/` (lokal); wiederholbar mit `scripts/lasttest.py` bzw. für das kleine Netz mit `--instances 1 --devices 90 --rate 3 --days 1`.

Vorschläge, nicht umgesetzt:

- Index `observations(at)` entfernen: siehe Vorschläge im Abschnitt „Schreiblast je Messwert“.
- Größengrenze nach Netzgröße vorschlagen (offen).
- Auf Raspberry Pi mit SD-Karte nachmessen.

### Schreiblast je Messwert

**Was:** Ursachen der hohen Schreiblast einzeln gemessen und die größte beseitigt: Der Rohwert-Index ist seit Schemaversion 5 nach einer 2-Minuten-Zeitscheibe geordnet (`(at / 120000, device_id, kind_id)` statt `(device_id, kind_id, at)`, [DATENMODELL.md](DATENMODELL.de.md#schema-und-migrationen)). **Warum:** In der ersten Messung in Home Assistant schrieb AZD am Lastziel rund 1,5 KB je gespeichertem Messwert von rund 72 Byte, Tendenz steigend mit der Dateigröße.

Messverfahren: Zeitraffer von `scripts/lasttest.py` (Generator, Schreibtakt und Aufräumen wie dort; 3 × 500 Geräte, 50 Nachrichten/s, rund 200 Messwerte/s; Rohwerte 48 h, Grenze 1 GiB, erreicht nach rund 19 simulierten Stunden), je simulierte Stunde ausgewertet: `wchar` (an das Dateisystem übergeben) und `write_bytes` (vom Dateisystem zum Schreiben vorgemerkt) aus `/proc/self/io`, geteilt durch die geschriebenen Messwerte. Jede Variante ändert genau eine Sache am Stand vor der Index-Umstellung (Entwicklungsstand vor der ersten öffentlichen Version), gleicher Seed. Werkzeug: `tmp/t032/tl.py` (lokal, nicht versioniert: eine Unterklasse des Zeitraffers aus `scripts/lasttest.py`, die je Stunde auswertet und je Variante eine Konstante oder einen Index austauscht; mit `scripts/lasttest.py --mode timelapse` lässt sich der umgesetzte Stand je simuliertem Tag nachmessen). Läufe teils gleichzeitig auf dem Messrechner unten. Angaben in Byte je Messwert, `wchar` / `write_bytes`:

| Variante | Stunde 1–6 | Stunde 7–18 | Stunde 25–30 (an der Grenze) |
| --- | --- | --- | --- |
| Stand vor der Index-Umstellung | 4 758 / 3 398 | 6 561 / 5 312 | 9 857 / 7 769 |
| seltener schreiben (bis 25 000 statt 5 000 Messwerte je Schreibvorgang) | 4 509 / 2 460 | 6 272 / 4 288 | 9 388 / 6 093 |
| Aufräumen in Schritten zu 100 000 statt 20 000 Zeilen (bis Stunde 10) | 4 758 / 3 407 | 6 248 / 5 043 | – |
| WAL-Checkpoint alle 1 000 statt 10 000 Seiten (bis Stunde 8) | 5 816 / 4 709 | 7 220 / 6 202 | – |
| Seitengröße 1 024 statt 4 096 Byte (bis Stunde 7) | 2 568 / 3 920 | 2 988 / 5 175 | – |
| ohne `incremental_vacuum` | 4 758 / 3 509 | 6 564 / 5 349 | 9 726 / 6 280 |
| Index `(device_id, at)` statt `(device_id, kind_id, at)` | 1 668 / 1 487 | 2 353 / 2 077 | 2 991 / 2 890 |
| Index nach 10-Minuten-Scheibe `(at / 600000, device_id, kind_id, at)` | 946 / 808 | 1 321 / 1 170 | 2 174 / 1 833 |
| dazu ohne `incremental_vacuum` | 946 / 784 | 1 316 / 1 162 | 2 036 / 1 573 |
| Index nach 2-Minuten-Scheibe mit `at` | 553 / 482 | 843 / 771 | 1 303 / 1 287 |
| **umgesetzt:** Index nach 2-Minuten-Scheibe ohne `at` | **515 / 444** | **787 / 713** | **1 224 / 1 219** |
| nur zur Zerlegung: 10-Minuten-Scheibe ohne Verdichtungen (bis Stunde 8) | 578 / 486 | 582 / 491 | – |
| nur zur Zerlegung: 10-Minuten-Scheibe ohne Index auf `at` (bis Stunde 8) | 892 / 743 | 1 139 / 1 009 | – |

Ursachen, Ergebnis:

1. **Rohwert-Index `(device_id, kind_id, at)`** (Hauptursache): Jeder Schreibvorgang (rund 5 000 Messwerte) hängt an jede darin aktive Reihe (Gerät × Art; im Zeitraffer rund 2 300 von 8 700) einen Eintrag an deren eigener Stelle im Index; fast jeder davon landet auf einer anderen 4-KiB-Seite, die ganz ins WAL und beim Checkpoint noch einmal in die Datei geschrieben wird. Das Löschen der ältesten Rohwerte (Aufbewahrung, Größengrenze) trifft dieselben Reihen am Anfang noch einmal. Darum wuchs die Schreiblast mit der Datei, und an der Grenze verdoppelte sie sich. Mit der Zeitscheibe vorn landen alle neuen Einträge in den wenigen Seiten der laufenden Scheibe, und gelöscht wird am Anfang des Index zusammenhängend: **an der Grenze −88 % (`wchar`) bzw. −84 % (`write_bytes`), davor −88 bis −89 % bzw. −87 %.** Die 2-Minuten-Scheibe schreibt rund 40 % weniger als die 10-Minuten-Scheibe, weil deren laufende Scheibe mehr Seiten hat. Ohne `at` im Index ist ein Eintrag 21 statt 29 Byte groß (alter Index 25 Byte); an der 1-GiB-Grenze blieben dadurch nach 30 Stunden 17,7 statt 16,8 Stunden Rohwerte (mit `at` nur 16,0). Abfragen eines Geräts (1 441 Scheiben für 2 Tage) waren gleich schnell oder schneller (2 h eine Art rund 10 ms, 48 h alle Arten 0,3–0,5 s statt 0,4–0,7 s).
2. **Schreibstapel und Abfragen:** Fünfmal größere Stapel sparen nur 4–5 % `wchar` (19–28 % `write_bytes`), weil ein großer Stapel fast ebenso viele verschiedene Reihen trifft; sie würden bei einem harten Abbruch aber bis zu 25 000 statt 5 000 Messwerte kosten. Mit dem neuen Index ist der Nutzen kleiner (nicht gemessen). Vor jeder Abfrage wird der Puffer geschrieben; das machte in der Echtzeitmessung nur rund 2–3 % der Bytes aus. Beides bleibt unverändert.
3. **WAL-Checkpoint, Seitengröße, Aufräumschritte, `synchronous`:** Checkpoint alle 1 000 Seiten schreibt mehr (bestätigt die bisherige Einstellung). Kleinere Seiten halbieren `wchar`, aber nicht `write_bytes`, weil das Dateisystem in 4-KiB-Blöcken schreibt; nicht übernommen (und nur durch `VACUUM` änderbar). Größere Aufräumschritte bringen nichts. `synchronous=NORMAL` bleibt; es ändert die Zahl der `fsync`, nicht die geschriebene Menge.
4. **`incremental_vacuum` an der Grenze:** Gibt jede Minute freie Seiten ans Dateisystem zurück und verschiebt dazu Seiten; an der Grenze kostet das 14–19 % der `write_bytes`. Nicht geändert (siehe Vorschläge).
5. **Verdichtungen** (jetzt der größte Rest; Zerlegung an der 10-Minuten-Variante): Beim Abschluss eines 5-Minuten-Intervalls werden im Zeitraffer rund 6 300 Zeilen in `rollups`, 1 800 in `rollup_values` und 1 700 in `rollup_hist` geschrieben, für rund 1 200 Geräte; die Schlüssel sind nach Gerät geordnet, das trifft wieder eine Seite je Gerät und Tabelle. Das sind 370–740 Byte je Messwert, steigend mit der Laufzeit (Vergleich mit der Variante ohne Verdichtungen, Stunden 1–8). Nicht geändert (siehe Vorschläge).
6. **Index auf `at`:** 55–180 Byte je Messwert (10-Minuten-Variante, Stunden 1–8); bleibt, weil Aufräumen und Kürzen darüber laufen.

Gesamt im Zeitraffer: Schreiblast an der Grenze von 9,9 auf 1,2 KB (`wchar`) bzw. 7,8 auf 1,2 KB (`write_bytes`) je Messwert, also auf rund ein Sechstel bis ein Achtel. Schreibtransaktion p50 158 → 36 ms, p99 981 → 273 ms; Aufräumlauf je Minute im Mittel 206 → 46 ms, längster 2,7 → 0,6 s. Nichts verworfen, gleiche Zahl Messwerte und Verdichtungen.

In Home Assistant am Lastziel sank `write_bytes` je Messwert von 1,36 auf 0,27 KB (−80 %, rund 5,4 statt 27 GB/Tag mit neuer Datei). Die Ereignisschleife hatte vorher wie nachher Ausreißer bis 69 bzw. 81 ms (erste Messung: 202 ms); jeder Ausreißer über 30 ms fiel in ein Fenster mit einem Lauf der Speicherbereinigung von Python von rund 50 ms, keiner hing an einem Schreibvorgang.

Vorschläge, nicht umgesetzt (was davon später umgesetzt wurde, steht im nächsten Abschnitt):

- Verdichtungen beim Abschluss nach Zeit statt nach Gerät schlüsseln oder mehrere Abschlüsse gemeinsam schreiben: würde den größten Rest (370–740 Byte je Messwert) deutlich senken, kostet aber Abfragezeit je Gerät bzw. Arbeitsspeicher.
- Index auf `at` entfernen und Rohwerte scheibenweise über den neuen Index löschen: rund 18 Byte je Rohwert weniger Platz (23 % des Rohwert-Platzes vor der Index-Umstellung) und weniger Schreiblast (siehe Punkt 6); braucht eine neue Löschlogik einschließlich der geschützten Bereiche eines Mitschnitts.
- Weniger Python-Objekte je Messwert anlegen (welche Objekte überwiegen, ist nicht untersucht): die Speicherbereinigung lief mit AZD rund 138-mal je Minute statt fast nie, die längsten Läufe dauerten rund 50 ms und sind die verbleibenden Ausreißer der Ereignisschleife.
- `incremental_vacuum` nur ausführen, wenn viele Seiten frei sind (z. B. nach Senken der Grenze): an der Grenze 14–19 % weniger `write_bytes`, dafür kann die Datei um diese freien Seiten über der Grenze liegen.

### Speicherbereinigung und restliche Schreiblast

**Was:** Gemessen, welche Python-Objekte je Messwert entstehen und wie sie die Speicherbereinigung von Python auslösen; die größten Quellen verringert. Die Reste der Schreiblast nach der Index-Umstellung einzeln gemessen; Verdichtungen werden gesammelt geschrieben, `incremental_vacuum` lässt eine Reserve freier Seiten stehen. **Warum:** Nach der Index-Umstellung waren die Ausreißer der Ereignisschleife in Home Assistant (bis 81 ms) Läufe der Speicherbereinigung, und an der Größengrenze stieg die Schreiblast auf das Dreifache der ersten Stunden.

**Wie die Speicherbereinigung pausiert** (Python 3.14.4, gemessen): Sie läuft, sobald rund 2 000 verfolgte Objekte (Container, Instanzen eigener Klassen) mehr angelegt als freigegeben wurden. Fast alle Läufe dauern unter 1 ms. In regelmäßigen Abständen beginnt aber ein neuer Durchgang, der alle erreichbaren Objekte des Prozesses markiert; dieser eine Lauf dauert so lange, wie der Heap groß ist, und er kommt umso öfter, je öfter die Speicherbereinigung insgesamt läuft. Nachgestellt mit einem synthetischen Heap (`tmp/t036/gcexp2.py`, lokal): 200 000 Einträge Ballast, 4 min, 1 000 / 4 000 / 8 000 länger lebende Objekte je Sekunde ergaben 1 / 3 / 4 lange Läufe von 17–27 ms; fünfmal so viel Ballast 89–130 ms. In Home Assistant hat der Heap rund 560 000–600 000 Objekte ohne und rund 650 000–670 000 mit AZD am Lastziel (gezählt 150 s nach dem Start); der lange Lauf dauert dort 50–60 ms. Weniger Objekte von AZD senken also vor allem, **wie oft** die Pause kommt, kaum **wie lang** sie ist.

**Objektquellen je Messwert:** Werkzeuge `tmp/t036/objekte.py` und `tmp/t036/stufen.py` (lokal): Core mit SQLite, Testdatensatz `gross` unter 3 Basistopics in Echtzeit, rund 220 Messwerte/s. `stufen.py` schaltet die Speicherbereinigung ab, führt den Speicher-Thread im selben Thread aus und misst je Stufe die Zunahme der verfolgten Objekte (angelegt minus freigegeben).

| Stufe (Objekte je Messwert, rund) | vorher | nachher |
| --- | --- | --- |
| Schreiben: Rohzeilen und Beiträge zu den Verdichtungen | 8,3 | 3,1 |
| Schreiben: Plan der Verdichtungen samt Kopien beim Abschluss | 4,9 | 0 |
| Normalisieren (je Messwert eine `Observation`, Ereignisse, Ergebnislisten) | 1,6 | 1,5 |
| Bridge-Spiegel (Gerätenachrichten von Zigbee2MQTT) | 1,1 | 1,1 |
| Zerlegen der Batches (lebt nur bis zum Ende des Batches) | 0,4–0,7 | 0,4–0,7 |
| Routing, Sammlerwerte je Gerät | 0,3 | 0,3–0,5 |

Hauptquelle war das Schreiben: je Messwert ein Zeilentupel, das bis zum `executemany` lebte, und je Reihe und Intervall ein Schlüssel, ein Tupel, ein `Aggregate` mit zwei leeren Dicts; beim Abschluss eines Intervalls wurden alle offenen Einträge (am Lastziel rund 20 000) kopiert. Umgesetzt:

1. `Aggregate` legt seine Dicts für Textwerte und Dauerklassen erst beim ersten Wert an; bis dahin teilen sich alle eine leere, schreibgeschützte Abbildung (`NO_COUNTS`).
2. Die Rohzeilen gehen einzeln als Generator an `executemany` statt als Liste.
3. Ein Objekt je Verdichtungseintrag (`_Entry`: `Aggregate` mit Einheit) statt Tupel, `Aggregate` und `_OpenEntry`; ein Beitrag wird selbst zum offenen Eintrag.
4. Beim Abschluss werden die offenen Einträge verliehen statt kopiert. Ein verliehener Eintrag wird nie verändert; trifft ein Nachzügler darauf, nimmt der frische Beitrag die Summe auf. Ein gescheiterter Schreibvorgang lässt die offenen Intervalle deshalb unverändert (Test `test_failed_closing_write_leaves_the_open_intervals_unchanged`).
5. Der Normalisierer hält je Instanz einen Geräteschlüssel je IEEE-Adresse, statt je Ereignis einen neuen anzulegen (spart auch die UUID-Prüfung je Ereignis).

Ergebnis im Core allein (240 s): Läufe der Speicherbereinigung 111 → 56 je Minute (8,4 → 4,3 je 1 000 Messwerte), verfolgte Objekte im Prozess rund 178 000 → 110 000. In Home Assistant am Lastziel (gleichzeitige Läufe `t036-vorher` und `t036-gc`, je 30 min): 137 → 79 Läufe je Minute, 16 → 10 Zehn-Sekunden-Fenster mit einem Lauf über 30 ms, Ausreißer der Ereignisschleife höchstens 63 → 45 ms, Fenster über 30 ms 7 → 2; der lange Lauf selbst blieb bei 50–60 ms. Den Ressourcenbedarf nach allen Änderungen nennt [INSTALLATION_HA.md](INSTALLATION_HA.de.md#ressourcenbedarf).

Gemessen und verworfen: `gc.freeze()` kurz nach dem Start. Es nimmt alle dann vorhandenen Objekte aus der Speicherbereinigung; der lange Lauf markiert danach nur noch, was später entstand. Als Messvariante (`lastmessung.py --gc-freeze`, 120 s nach dem Start) am Lastziel: längster Lauf 5,7 ms, Ereignisschleife höchstens 19 ms, kein Fenster über 30 ms. Es wirkt aber auf den ganzen Home-Assistant-Prozess: Ringförmig verkettete Objekte aus der Startzeit, die später frei werden (etwa nach dem Neuladen einer Integration oder der Automationen), gibt Python dann nie mehr frei; Werkzeuge wie die Profiler-Integration sehen die eingefrorenen Objekte nicht. Abhilfe wäre, das Einfrieren regelmäßig zu erneuern (`gc.unfreeze()`, ein voller Lauf, `gc.freeze()`), mit einer längeren Pause je Erneuerung. Geänderte Schwellen (`gc.set_threshold`) wirken ebenso prozessweit und ändern die Länge des langen Laufs nicht. **Entscheidung:** nicht umsetzen. Eine Integration soll das Verhalten der Speicherbereinigung des Home-Assistant-Prozesses nicht ändern; es träfe fremde Integrationen und das Neuladen (Risiko von Speicherlecks). Das Ziel unter 50 ms ist mit den Einsparungen oben bereits erreicht (Ereignisschleife höchstens 45–47 ms).

**Restliche Schreiblast** (Zeitraffer wie im vorigen Abschnitt, Werkzeug `tmp/t036/tl.py`, lokal; Byte je Messwert `wchar` / `write_bytes`, Stand nach der Index-Umstellung und den Änderungen oben):

| Variante | Stunde 1–6 | Stunde 7–18 | Stunde 25–30 (an der Grenze) |
| --- | --- | --- | --- |
| Stand nach der Index-Umstellung | 515 / 444 | 787 / 713 | 1 224 / 1 221 |
| nur zur Zerlegung: ohne Verdichtungen | 198 / 199 | 204 / 206 | 390 / 400 |
| nur zur Zerlegung: ohne Index auf `at` (bis Stunde 8) | 473 / 391 | – | – |
| ohne `incremental_vacuum` | 515 / 444 | 787 / 713 | 1 074 / 1 019 |
| Reserve von 16 MiB freien Seiten | 515 / 445 | 787 / 713 | 1 074 / 1 022 |
| Verdichtungen 15 min gesammelt | 451 / 293 | 682 / 434 | 987 / 770 |
| Verdichtungen 30 min gesammelt | 445 / 263 | 626 / 360 | 918 / 667 |
| Verdichtungen 55 min gesammelt | 386 / 233 | 604 / 311 | 893 / 590 |
| 15 min gesammelt und Reserve | 451 / 294 | 682 / 436 | 892 / 652 |
| 30 min gesammelt und Reserve | 445 / 263 | 626 / 360 | 823 / 538 |
| **umgesetzt** (15 min, Reserve 1/64 der Grenze; Lauf ohne Eingriffe) | **451 / 290** | **682 / 435** | **892 / 636** |

1. **Verdichtungen** sind der größte Rest: an der Grenze rund 820 von 1 220 Byte je Messwert. Beim Abschluss eines 5-Minuten-Intervalls ändert jeder Schreibvorgang je Gerät eine Seite in `rollups`, `rollup_values` und `rollup_hist`, gleich wie viele Intervalle er trägt. Umgesetzt: Fällige Intervalle warten 15 min auf die folgenden und werden dann gemeinsam geschrieben (`ROLLUP_CLOSE_BATCH_MS`, [DATENMODELL.md](DATENMODELL.de.md#verdichtung)). Abfragen sehen die wartenden Intervalle wie bisher aus dem Speicher; nach einem Absturz werden sie aus den Rohdaten neu berechnet. Preis: höchstens 41 610 statt 22 190 offene Einträge im Zeitraffer am Lastziel (rund 11,5 statt 6,2 MB nach `sys.getsizeof`, beide mit den kleineren Einträgen nach der Umstellung auf `_Entry`; die 7,0 MiB im Abschnitt „Laufende Verdichtungsintervalle im Speicher“ galten für die alten Einträge; Grenze 100 000, also noch rund 2,4-facher Abstand) und ein längerer Schreibvorgang alle 20 min (Schreibtransaktion p99 291 → 569 ms, längste 563 → 749 ms an der Grenze; im Speicher-Thread, die Ereignisschleife wartet nicht). 30 min sparen noch einmal rund 18 %, kosten aber 65 723 offene Einträge und Schreibvorgänge bis 1 s; jeder offene Eintrag ist zudem ein Objekt mehr für den langen Lauf der Speicherbereinigung. Nach Zeit geschlüsselte Verdichtungen wurden nicht weiter verfolgt: Abfragen eines Geräts bräuchten dann einen zweiten Index nach Gerät, der beim Schreiben wieder je Gerät eine Seite trifft; das Sammeln erreicht dasselbe ohne Abfragekosten.
2. **`incremental_vacuum`** an der Grenze: 12–17 %. Umgesetzt: Freie Seiten bis 1/64 der Grenze bleiben in der Datei (16 MiB bei 1 GiB, `VACUUM_RESERVE_DIVISOR`); die Datei kann um diese Reserve über der Grenze liegen. Wird die Grenze gesenkt, gibt das Aufräumen weiter alles darüber zurück.
3. **Index auf `at`:** in den ersten Stunden rund 42 / 53 Byte je Messwert (rund 10 %). Nicht umgesetzt: Ohne den Index brauchen das Löschen nach Alter, das Kürzen an der Grenze, die Neuberechnung nach einem Absturz und der Status (`oldest.raw` nach jedem Schreiben) eine neue Logik über die Zeitscheiben, einschließlich der geschützten Bereiche eines Mitschnitts; der Versuchslauf ohne Index wurde ab Stunde 9 so langsam (Durchsuchen der ganzen Tabelle), dass er abgebrochen wurde. Der Nutzen rechtfertigt das Risiko derzeit nicht.

Nichts verworfen, gleich viele Messwerte; die Abfragen sind mit und ohne Sammeln gegen die Berechnung aus den Rohdaten geprüft (`test_queries_match_the_raw_data_at_every_step`, `test_due_intervals_wait_and_are_written_together`). Gesamt im Zeitraffer an der Grenze: `write_bytes` je Messwert 1 221 → 636 (−48 %), in den ersten 18 Stunden −35 bis −39 %; gegenüber dem Stand vor der Index-Umstellung (7 769) rund ein Zwölftel.

### Schreiblast des ZeroStack-Verlaufs

**Was:** Die geschriebenen WAL-Bytes des ZeroStack-Verlaufs gemessen und den Verlauf in dieselbe Transaktion wie die Beobachtungen gelegt; abgeschlossene Stunden werden zusätzlich als Stundensumme gespeichert. **Warum:** Die frühere Angabe (rund 4,4 KB Nutzdaten je 5 min) unterschätzte die Schreiblast um ein Mehrfaches, weil jeder Commit ganze Seiten schreibt; die 14-Tage-Ansicht aller Geräte brauchte im Speicher-Worker rund 0,7 s.

Messung (Desktop, NVMe, 100 Geräte, Datei mit 14 Tagen Verlauf, automatischer Checkpoint abgeschaltet, WAL-Wachstum in Rahmen; Zeitraffer über 6 h mit Schreiben alle 120 s und 200 Beobachtungen je Schreibvorgang, 73 abgeschlossene Abschnitte):

| Größe | eigene Transaktion | gleiche Transaktion, mit Stundensummen |
| --- | --- | --- |
| WAL je abgeschlossenem Abschnitt (100 Geräte) | rund 36 KB (8–9 Seiten, gemessen) | rund 30,5 KB (abgeleitet aus der Differenz je Stunde) |
| WAL je Tag nur für den ZeroStack-Verlauf | rund 10 MB | rund 8,8 MB |
| WAL je Stunde insgesamt (mit den Beobachtungen) | 2,84 MB | 2,77 MB (−2,3 %) |
| 14 Tage alle Geräte (`zerostack/history`, Median aus 5) | 705 ms | 66 ms |
| 7 Tage alle Geräte | 350 ms | 32 ms |
| Dateigröße 14 Tage | 21,2 MB | 23,1 MB |

Die Seiten je Abschnitt sind die Blattseiten am Ende von `zs_buckets` und `zs_instance`, ihre Elternseiten, die Pointer-Map (inkrementelles Vacuum) und die Kopfseite, wenn die Datei wächst; sie fallen je Commit an, nicht je Zeile. Deshalb senkt nur ein Schreibintervall über 5 min (mehrere Abschnitte je Commit, Schreibprofil für SD-Karten) diesen Anteil weiter. Verworfen: Zwischenspeicher je Instanz, Zeitraum und Stunde im Speicher; bei 100 Geräten und 14 Tagen wären das zehntausende Python-Objekte, und späte Fenster, Aufbewahrung und Größengrenze müssten ihn jeweils ungültig machen. Die Stundensumme ist dagegen eine Zeile je Gerät und Stunde, geschrieben einmal je Stunde in derselben Transaktion wie die Abschnitte.
