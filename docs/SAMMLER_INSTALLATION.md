# Sammler `azd_collector` installieren und entfernen

**Was:** Diese Anleitung beschreibt, wie die Zigbee2MQTT-Erweiterung `azd_collector` gebaut, installiert, geprüft und wieder entfernt wird: aus der AZD-Oberfläche oder von Hand.
**Warum:** Hops, letzter Router, Antwortzeiten und Route Records gibt es nur innerhalb von Zigbee2MQTT. Ohne den Sammler bekommt AZD keine Diagnosedaten.

## Was der Sammler tut

- Er hört nur mit und sendet nichts an Geräte oder den Coordinator.
- Er veröffentlicht ausschließlich auf `<basistopic>/bridge/azd/events`, nie als gespeicherte (retained) Nachricht. Die Batches sind so gekennzeichnet, dass Zigbee2MQTT sie nicht an geöffnete Browserfenster seiner Oberfläche weiterreicht. Das Kennzeichen wirkt nur dort; auf MQTT ändert es nichts.
- Zustellung nach bestem Bemühen: Ist der Broker getrennt, wartet der Batch im Puffer. Scheitert eine Veröffentlichung erst im MQTT-Client, verschluckt Zigbee2MQTT den Fehler; der Batch fehlt dann. Für eine Diagnose genügt das, denn ein einzelner fehlender Batch verfälscht keine Werte, er verringert nur die Stichprobe.
- Er sendet etwa alle 5 Sekunden einen Batch nach dem [Sammler-Vertrag](SAMMLER_VERTRAG.md). Ist nichts zu melden, geht jede Minute ein leerer Batch raus. Daran erkennt AZD, dass der Sammler läuft.
- Fehler im Sammler fängt er selbst ab und protokolliert die ersten drei als Warnung. Zigbee2MQTT läuft unverändert weiter.
- Was er liefern kann, hängt vom Coordinator ab:

| Angabe | Fähigkeit | Z-Stack (z. B. SMLIGHT, Sonoff ZBDongle-P) | EmberZNet (z. B. Sonoff ZBDongle-E, SkyConnect) | andere Adapter (deCONZ, ZiGate, ZBOSS, …) |
| --- | --- | --- | --- | --- |
| empfangene Frames mit LQI | `frames` | ja, aus dem Datenstrom des Coordinators | ja, aus dem EZSP-Rückruf für eingehende Nachrichten | ja, aus den Gerätenachrichten von Zigbee2MQTT |
| RSSI je Frame | `rssi` | nein; Signalwerte je Gerät liefert mit ZeroStack-Firmware die einschaltbare Coordinator-Telemetrie (Einstellungen → System) | ja (`lastHopRssi`) | nein |
| letzter Router und Radius (Hops) | `hops` | ja, wenn die Firmware beides anhängt | nein (EmberZNet meldet beides nicht) | nein |
| Route Records | `route_records` | ja | ja, mit LQI und RSSI des letzten Hops | nein |
| Antwortzeiten und Ergebnis von Anfragen | `round_trips`, `retries` | ja, mit Warte- und Wiederholungsanzahl | ja, ohne Warte- und Wiederholungsanzahl (EmberZNet wiederholt im Coordinator) | ja, ohne Warte- und Wiederholungsanzahl |
| Sendestatus und Bestätigungszeit | `send_status`, `confirm_time` | ja (`AF_DATA_CONFIRM`, Z-Stack-Codes) | ja (`messageSent`, eigener Wertebereich `SLStatus`) | nein |
| Neustart des Coordinators mit Grund (`SYS_RESET_IND`) | `coordinator_reset` | ja | nein; Ausfälle der seriellen Verbindung siehe `ncp_errors` | nein |
| Parent beim Beitritt | `join_parent` | ja (`ZDO_TC_DEV_IND`) | ja (Trust-Center-Beitritt) | nein |
| Nummerierung der Reports (Lücken) | `sequence` | ja | ja | nein |
| Verarbeitungszeit in Zigbee2MQTT | `z2m_processing` | ja | ja | nein |
| verworfene Rahmen im Datenstrom | `transport_errors` | ja (UNPI) | nein; siehe `ash_errors` | nein |
| Fehlerzähler der seriellen Verbindung (ASH) | `ash_errors` | nein | ja, nur gelesen; herdsmans stündliches Zurücksetzen wird erkannt | nein |
| Ausfall der seriellen Verbindung (ASH-`fatalError`, EZSP-Reset-Anforderung) | `ncp_errors` | nein | ja | nein |
| Stack-Status (Netz auf/ab, Beitritt offen/zu, Kanalwechsel) | `stack_status` | nein | ja | nein |
| Netz- und Routenfehler (Network-Status-Befehle) | `network_status` | nein | ja | nein |

Den Datenstrom des Coordinators liest der Sammler über die öffentliche Schnittstelle `adapter.transport` von zigbee-herdsman (ab 11.0.0). Fehlt sie (ältere Zigbee2MQTT-Versionen), melden nur die Fähigkeiten, die den Datenstrom brauchen, „nicht unterstützt“; Antwortzeiten, Sendestatus und Frames aus den Gerätenachrichten laufen weiter.

Bei EmberZNet liest der Sammler keinen Datenstrom, sondern hängt beobachtende Hüllen an die Rückrufe der EZSP-Schicht von zigbee-herdsman (`adapter.ezsp`) und liest die Zähler der ASH-Schicht. Diese Teile sind intern in zigbee-herdsman (geprüft mit 11.3.0 und 11.4.2). Fehlt einer davon, meldet nur die Fähigkeit, die ihn braucht, „nicht unterstützt“ mit Grund; alle anderen laufen weiter. Ohne erkennbare EZSP-Schicht arbeitet der Sammler wie bei anderen Adaptern. Ein Ausfall der seriellen Verbindung und ein Stack-Status gehen sofort raus, nicht erst beim nächsten Takt, weil Zigbee2MQTT danach oft stoppt. Ein EZSP-Versionskonflikt verhindert schon den Start von Zigbee2MQTT; der Sammler läuft dann nicht, AZD sieht nur `bridge/state` und keine Batches. Was tatsächlich verfügbar ist, meldet der Sammler als Fähigkeiten mit Grund. AZD zeigt sie im Systemstatus der Instanz.

## Voraussetzungen

- Zigbee2MQTT 2.x mit Node 22.2 oder neuer (geprüft gegen die Schnittstellen von 2.14 und zigbee-herdsman 11.3.0 und 11.4.2)
- AZD ist eingerichtet und hört auf dasselbe Basistopic. In Home Assistant: [INSTALLATION_HA.md](INSTALLATION_HA.md).

## Bauen

Der Build läuft im Node-Container (Docker nötig). Ergebnis ist eine einzelne CommonJS-Datei mit der Endung `.cjs`. So lädt Node sie unabhängig davon, ob über dem Datenverzeichnis von Zigbee2MQTT eine `package.json` mit oder ohne `"type"` liegt:

```bash
bash scripts/sammler-pruefen.sh
```

Ergebnis: `tmp/z2m/azd_collector.cjs`. Das Skript prüft vorher Formatierung, Typen und Tests und lädt den Build danach so, wie Zigbee2MQTT es tut, mit Node 22.2, der aktuellen Node 22 und Node 24. Zum Schluss vergleicht es den Build mit dem ausgelieferten Sammler `core/src/azd_core/bundles/azd_collector.cjs`; weichen sie ab, übernimmt `bash scripts/sammler-pruefen.sh --build` den Build. Diese versionierte Datei liefert AZD im HACS-ZIP aus, damit die Installation aus der Oberfläche überall dieselben Bytes sendet; ihre Versionszeile führt `scripts/version.py` mit. Mit der HACS-Installation liegt der Sammler außerdem für die Installation von Hand in `config/custom_components/azd/azd_collector.cjs`.

## Installieren

> **Hinweis:** Die Installation verändert ein laufendes Zigbee2MQTT. AZD installiert den Sammler nur auf Klick eines Administrators und nach einem Bestätigungsdialog. Auf einem produktiven System erst installieren, wenn der Betreiber zugestimmt hat.

### Aus der AZD-Oberfläche

Voraussetzungen: Zigbee2MQTT 2.x mit erlaubten externen Erweiterungen (`advanced.enable_external_js`, Standard `true`), AZD verbunden, HA-Administrator (Schreibrecht).

1. In der Übersicht im Hinweisband „Sammler nicht installiert“ auf „Sammler installieren“ klicken, oder in der Karte „Datenerfassung“ unter „Sammler in Zigbee2MQTT“.
2. Der Dialog nennt Instanz, Version, Wirkung (ändert nur Zigbee2MQTT, sendet nichts an Geräte) und die Prüfsumme des Codes. Mit „Sammler installieren“ bestätigen.
3. AZD sendet `bridge/request/extension/save` mit dem mitgelieferten Code unter dem Namen `azd_collector.cjs` und zeigt „Läuft“. „Bestätigt“ erscheint erst, wenn Zigbee2MQTT zugestimmt hat, der dort gespeicherte Code bytegleich mit dem mitgelieferten ist (SHA-256) und sich der Sammler mit der erwarteten Version und seinen Fähigkeiten gemeldet hat. Sonst zeigt AZD „Fehlgeschlagen“ mit dem Text von Zigbee2MQTT oder „Zeitüberschreitung“ mit dem Grund.

Die Karte zeigt mitgelieferte, installierte und gemeldete Version, den Vergleich der Prüfsumme und den Zustand. Ist eine ältere Version installiert, steht dort „Aktualisierung verfügbar“ mit der Schaltfläche „Auf … aktualisieren“; eine abweichende Kopie gleicher Version lässt sich neu installieren. Eine neuere installierte Version oder eine, deren Reihenfolge AZD nicht bestimmen kann (z. B. `0.2.0-dev`), ersetzt AZD nur, wenn man das im Dialog ausdrücklich bestätigt. Ist der installierte Sammler von Hand geändert, sagt der Dialog, dass diese Änderungen verloren gehen. „Sammler entfernen“ sendet `bridge/request/extension/remove`.

Geht es nicht, nennt AZD den Grund und verlinkt auf diese Anleitung:

| Anzeige | Ursache | Abhilfe |
| --- | --- | --- |
| „lässt keine externen Erweiterungen zu (advanced.enable_external_js: false)“ | Zigbee2MQTT hat externe Erweiterungen abgeschaltet; es beantwortet die Anfrage dann gar nicht | Einstellung in Zigbee2MQTT auf `true` setzen und neu starten, oder von Hand installieren (Weg 2 unten) |
| „Zigbee2MQTT … ist zu alt“ | Zigbee2MQTT 1.x | Zigbee2MQTT aktualisieren |
| „Zeitüberschreitung: Zigbee2MQTT hat nicht geantwortet“ | meist abgeschaltete externe Erweiterungen bei älteren Zigbee2MQTT-Versionen, die das nicht in `bridge/info` melden | wie oben |
| „Fehlgeschlagen: Zigbee2MQTT meldet …“ | Zigbee2MQTT konnte die Datei nicht schreiben oder laden; der Text kommt von Zigbee2MQTT | Log von Zigbee2MQTT prüfen; eine fehlerhafte Datei benennt Zigbee2MQTT beim nächsten Start in `.invalid` um |
| „hat sich nicht mit Version … gemeldet“ | Zigbee2MQTT hat gespeichert, der Sammler sendet aber nicht | Log von Zigbee2MQTT prüfen (Zeile `azd_collector … started`) |
| „führt den Sammler aber nicht in seiner Liste“ / „führt den Sammler aber weiter in seiner Liste“ | Zigbee2MQTT hat zugestimmt, die Liste der Erweiterungen passt aber nicht dazu | Log von Zigbee2MQTT prüfen, Zigbee2MQTT neu starten |

AZD installiert nie anderen Code und nie unter anderem Namen. Liegt eine Kopie unter einem anderen Namen in Zigbee2MQTT (z. B. `azd_collector.js` von Hand), nennt AZD sie in der Karte und im Dialog und lässt sie unverändert. Zigbee2MQTT führt von beiden nur eine aus, nach einem Neustart womöglich die Kopie statt des AZD-Sammlers; „Sammler entfernen“ kann dann auch die gerade laufende Kopie anhalten. Die Kopie deshalb in Zigbee2MQTT unter „Erweiterungen“ entfernen.

### Von Hand

Ein Weg genügt:

1. **Über die Zigbee2MQTT-Oberfläche:** Unter „Erweiterungen“ (Extensions) eine neue Erweiterung mit dem Namen `azd_collector.cjs` anlegen, den Inhalt von `tmp/z2m/azd_collector.cjs` einfügen und speichern. Zigbee2MQTT lädt sie sofort.
2. **Als Datei:** `azd_collector.cjs` in den Ordner `external_extensions` im Datenverzeichnis von Zigbee2MQTT kopieren (beim Add-on `/config/zigbee2mqtt/external_extensions/`) und Zigbee2MQTT neu starten.

Zum Aktualisieren die Erweiterung unter demselben Namen neu speichern. Zigbee2MQTT stoppt dabei die alte Kopie. Läuft eine ältere Kopie doch noch, legt die neue sie still (Hooks, Mitlesen, Batches), bevor sie eigene Hooks setzt. Es wird also nichts doppelt gemeldet.

## Prüfen

- Im Log von Zigbee2MQTT steht nach dem Laden eine Zeile wie `azd_collector 0.0.7 started: adapter ZStackAdapter, raw stream true, EZSP callbacks false, round trips true; publishing on bridge/azd/events`. Bei EmberZNet steht dort `adapter EmberAdapter, raw stream false, EZSP callbacks true`.
- In AZD steigt unter `system/status` bei der Instanz `ingest.batches_accepted`. Der Repairs-Hinweis „Keine Sammler-Daten“ verschwindet.
- Lesend von außen: `scripts/rauchtest.py` (siehe unten) zählt die eingehenden Batches.

## Entfernen

1. In AZD in der Karte „Datenerfassung“ „Sammler entfernen“ wählen, oder in der Zigbee2MQTT-Oberfläche unter „Erweiterungen“ `azd_collector.cjs` löschen, oder die Datei aus `external_extensions` entfernen und Zigbee2MQTT neu starten.
2. Beim Entfernen nimmt der Sammler alle Hooks zurück und sendet den Rest seines Puffers. Er hinterlässt nichts in Zigbee2MQTT: keine Einstellungen, keine gespeicherten Nachrichten.

Nach etwa 15 Minuten ohne Daten meldet AZD in Home Assistant den Hinweis „Keine Sammler-Daten“. Er verschwindet mit dem Entfernen der Instanz in AZD oder wenn der Sammler wieder sendet.

## Lesender Rauchtest

`scripts/rauchtest.py` meldet sich am Broker an und abonniert nur `+/bridge/info` (bis drei Ebenen) und `<basistopic>/bridge/azd/events`. Es sendet nichts. Ausgegeben werden gefundene Instanzen (Basistopic, Version, Coordinator-Typ) und eingegangene Batches, keine Zugangsdaten und keine weiteren Inhalte von `bridge/info`.

```bash
# Zugangsdaten in tmp/rauchtest.env eintragen (nie versioniert), dann:
tmp/venv/bin/python -B scripts/rauchtest.py --seconds 60
```

## Entwicklung und Tests

| Befehl | Inhalt |
| --- | --- |
| `bash scripts/sammler-pruefen.sh` | Biome (Format, Lint), TypeScript-Typprüfung, Node-Tests, Build, Laden wie Zigbee2MQTT mit Node 22.2, 22 und 24 (ohne Warnung) |
| `bash scripts/sammler-e2e.sh` | Ende-zu-Ende: gebauter Sammler im Node-Testrahmen → Wegwerf-Broker (mosquitto) → AZD-Core im Produktivmodus |
| `bash scripts/sammler-installation-pruefen.sh` | Installation aus der Oberfläche gegen ein echtes, frisches Zigbee2MQTT 2.14.4 im Container (eigenes Docker-Netz, Wegwerf-Broker, Daten in anonymen Volumes, danach entfernt). Nur der Funkadapter ist ersetzt (`tests/e2e/z2m_fake_adapter.cjs`, ohne Hardware). Geprüft: installieren, bytegleicher Code, Meldung des Sammlers aus Zigbee2MQTT heraus, erneut installieren, Ablehnungstext, entfernen; mit `advanced.enable_external_js: false` wird nichts gesendet |
| `bash scripts/pruefen.sh` | alle Prüfungen einschließlich der beiden obigen; ohne Docker werden die Sammler-Schritte mit Hinweis übersprungen, mit `AZD_SAMMLER_PFLICHT=1` ist das ein Fehler |

- Die Node-Abhängigkeiten liegen unter `tmp/z2m/node_modules`. `z2m_extension/node_modules` ist nur ein Verweis darauf.
Was die Tests abdecken und was nicht:

- **Echter zigbee-herdsman-Adapter:** `test/herdsman.test.ts` setzt den Sammler auf einen echten `ZStackAdapter` aus zigbee-herdsman 11.4.2. Ersetzt sind nur die serielle Schnittstelle (Bytes werden in den Transport geschoben) und die Funkanfrage `dataRequest` (liefert einen vorgegebenen Status). Damit laufen herdsmans Sendepfad, Wiederholungen, Antwortzuordnung und Byte-Parser echt mit.
- **Echter Ember-Adapter:** `test/herdsman-ember.test.ts` setzt den Sammler auf einen echten `EmberAdapter` aus zigbee-herdsman 11.4.2 und 11.3.0. Die Rückrufe werden Byte für Byte so geschrieben, wie der Coordinator sie sendet, und von herdsmans eigenem `callbackDispatch` gelesen; ersetzt ist nur `ezspSendUnicast` (antwortet mit OK). `test/ember.test.ts` prüft jede Stufe einzeln an einem nachgebauten Adapter und dass das Fehlen jedes einzelnen internen Teils nur die zugehörige Fähigkeit abschaltet. Mit echter Ember-Hardware ist nichts geprüft. Die Reihenfolge der Relais in Ember-Route-Records ist nicht an Hardware belegt; angenommen ist dieselbe Richtung wie in der Zigbee-Spezifikation (Index 0 nächst der Quelle).
- **Laden:** Der gebaute Sammler wird so geladen wie in Zigbee2MQTT und läuft in `scripts/sammler-installation-pruefen.sh` in einem echten Zigbee2MQTT 2.14.4 (ohne Funk: der Adapter meldet nur sich selbst, keine Geräte). Im Einsatz erprobt ist der Sammler mit Zigbee2MQTT 2.14.4 und Home Assistant 2026.12.3 an einem echten Z-Stack-Coordinator mit ZeroStack-Firmware. EmberZNet ist nur gegen den echten `EmberAdapter` von zigbee-herdsman ohne Hardware geprüft (siehe oben), nicht an einem echten Ember-Coordinator.
- **Datenstrom:** Die Beispiele in `z2m_extension/test/fixtures/znp_stream.txt` sind nach der MT-Spezifikation gebaut. Ein Test liest sie zusätzlich mit dem Parser von zigbee-herdsman und vergleicht die Felder. Die Reihenfolge der Relais in Route Records (`ZDO_SRC_RTG_IND`) ist an einer echten Z-Stack-Firmware belegt: In einer Aufnahme vom 2026-12-22 war Relais 0 in 31 von 31 Fällen der Parent. Rohe Datenstrom-Aufzeichnungen von echter Hardware als Testfixtures fehlen noch.
