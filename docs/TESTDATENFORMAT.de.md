# Testdatenformat und Replay

[English](TESTDATENFORMAT.md) | **Deutsch**

**Was:** Versionierte Testdatensätze, mit denen AZD ohne Zigbee-Netz, Broker und Coordinator läuft: im Core-Test und an der Kommandozeile. **Warum:** Analysen und Oberfläche sollen reproduzierbar prüfbar sein; derselbe Datensatz liefert in jedem Lauf dieselben Werte.

## Format

Ein Testdatensatz **ist** ein Export im Format `azd.export` v1 ([EXPORTFORMAT.md](EXPORTFORMAT.de.md), Schema [`export_v1.json`](../core/src/azd_core/schemas/export_v1.json)) mit dem Abschnitt `messages`, als JSON-Datei (`.json`) oder gzip (`.json.gz`). Jeder anonymisierte Export mit `messages` lässt sich daher direkt abspielen; bei einem Export der gespeicherten Daten kommen Rohwerte und Statistik hinzu (Abschnitt „Export der gespeicherten Daten“). Die Versionierung folgt `format_version` des Exports; dazu kommt der optionale Block `dataset`:

| Feld | Inhalt |
|---|---|
| `testdata_version` | `1`; inkompatible Änderungen an diesen Regeln erhöhen die Version |
| `id` | Kennung, zugleich Dateiname (`stabil_klein`) |
| `title`, `description` | kurze englische Beschreibung des Netzes |
| `cases` | abgedeckte Fälle, siehe Tabelle unten |
| `generator` | `{script, seed}`: Erzeugerskript und Startwert der Simulation |

Abspielbar sind die Topics `…/bridge/info`, `…/bridge/state`, `…/bridge/devices`, `…/bridge/groups`, `…/<ID>`, `…/<ID>/availability` und `…/bridge/azd/events` (Sammler-Batches, [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.de.md)). Damit erhalten alle Ansichten Inventar, Zustand, Verfügbarkeit, Gruppen, Bindings und Sammler-Daten.

### Export der gespeicherten Daten

Ein Export der Oberfläche oder der API (`selection.origin = "live"`, ebenso `database`) enthält in `messages` nur eine Momentaufnahme des Bridge-Spiegels, keine Sammler-Batches. Damit Bewertungen und Wege nicht leer bleiben, übernimmt das Replay bei diesen Exporten zusätzlich die Abschnitte `observations` und `statistics` in den Speicher ([`replay_stored.py`](../core/src/azd_core/adapters/replay_stored.py)):

- **Rohwerte** (`observations`) gehen denselben Weg wie normalisierte Sammler-Daten (Speicher, Diagnose, Routing-Zustand, Sammler-Werte im Gerätedetail), zeitlich eingereiht zwischen die Nachrichten; die Uhr des Replays folgt ihnen. Künstliche IDs in Werten (`last_hop`, `route_record`, `join_parent`) werden wieder zu den synthetischen IEEE-Adressen aus `devices[]` (sonst `bridge/devices`); ein Wert mit unbekannter ID entfällt. Herkunft und Methode stehen nicht im Export: Hop-Anzahlen eingeschränkter Qualität gelten wie beim Sammler als geschätzt, alle übernommenen Werte tragen die Methode `export_import`.
- **Statistik** (`statistics`) wird je Intervall gespeichert und von jeder Abfrage in 5-Minuten- oder Stundenauflösung wie eine Verdichtung der Datenbank mitgezählt. Rohwerte haben Vorrang: Ein Intervall, in dem ein Rohwert derselben Reihe liegt, entfällt. Reihen ohne Intervalle (Schaltgeräte, nur Zusammenfassung) zählen einmal kurz vor dem Ende des Zeitraums, weil der Export ihnen absichtlich keinen Zeitpunkt mitgibt. Rohwerte gelten bis zum letzten übernommenen Intervall als gelöscht, die automatische Auflösung wählt dort also wie nach Ablauf der Rohdaten-Aufbewahrung die Verdichtung.
- **Zeiten** werden wie die der Nachrichten verschoben (gleicher Basiswert bzw. `--start`).
- **Nicht übernommen:** Ereignisse (`events`; Bewertungswechsel entstehen im Replay neu), Lücken der Statistik und vom Export weggelassene Daten (Bewegung/Anwesenheit, Rohwerte von Schaltgeräten). Exporte eines Mitschnitts (`origin = "recording"`) bleiben unverändert: Ihre Rohwerte stammen aus den enthaltenen Sammler-Batches.

Geprüft in [`test_replay_stored.py`](../tests/core/test_replay_stored.py): Ein abgespielter Datensatz wird als Live-Export ausgegeben und erneut abgespielt; Bewertungen, Pfade, Router-Nutzung und Statistik je Gerät stimmen überein (bis auf die je Export neuen IDs).

**Rohe Payloads** (nur in Testdatensätzen, vom Export nie geschrieben): `{"base64": "…"}` liefert genau diese Bytes und wird nicht verändert (ungültiges JSON, kaputte Kodierung); `{"json": …}` liefert einen beliebigen JSON-Wert außerhalb der Positivliste (falsches Schema, falsche Version, unbekannte Ereignisse), dessen Zeiten wie üblich verschoben werden.

**Zeit:** Datensätze sind relativ (`time.mode = "relative"`, Beginn `0`). Beim Laden addiert das Replay einen Basiswert, standardmäßig **2026-01-01 00:00 UTC** (`1767225600000`), wahlweise die aktuelle Zeit (`now`) oder eine feste Zeit; das gilt auch für Zeiten in den Payloads (`sent_at` und `t` der Sammler-Batches, `permit_join_end`, `last_seen`). Absolute Exporte und JSON-Lines-Aufzeichnungen bleiben unverändert. Während des Replays folgt die Uhr des Cores der Zeit der Nachrichten und läuft nie rückwärts; Altersgrenzen, Verfügbarkeit und Statistik hängen so nicht von der Rechnerzeit ab.

**Grenzen:** höchstens 128 MiB, auch nach dem Entpacken; Zeiten nach dem Verschieben zwischen 1970 und 2200; Dateien ohne Nachrichten, mit Daten hinter dem gzip-Ende, größere oder unlesbare Dateien führen zu `ReplayFileError` (Kommandozeile Exit-Code 3).

## Datensätze

Alle Datensätze in [`tests/testdaten/`](../tests/testdaten/) sind **erzeugt**, nicht aufgezeichnet: [`scripts/testdaten-erzeugen.py`](../scripts/testdaten-erzeugen.py) simuliert ein Netz ([`tests/azd_testing/datasets.py`](../tests/azd_testing/datasets.py)), spielt es als Aufzeichnung durch den Export (Standardauswahl: ohne Bewegungs-/Anwesenheitsdaten, Schaltzeitpunkte nur zusammengefasst) und ergänzt den Block `dataset`. Die Sammler-Batches nutzen die erste Erweiterung des Sammler-Formats v1 (Sendestatus, Bestätigungszeiten, Report-Nummern, Verarbeitungszeit, Coordinator-Reset, Transportfehler).

| Datei | Fälle | Inhalt |
|---|---|---|
| `stabil_klein.json` | stabil, klein | 21 Geräte und Coordinator, alle erreichbar, sauberer Sammler-Strom, 30 min |
| `instabil_klein.json` | instabil, klein | flatternder Router, Zeitüberschreitungen, Rejoin mit neuer Adresse, verlorene Batches, vom Sammler verworfene Ereignisse, Lücken in Report-Nummern, 30 min |
| `gross.json.gz` | groß, stabil | 500 Geräte in einer Instanz (Lastziel), rund 17 Frames/s über 10 min |
| `schwache_router.json` | schwache Router | Router mit schlechter Verbindung zum Coordinator, dahinter sechs Endgeräte und ein Router; mittlerer und starker Router zum Vergleich |
| `wiederholungen.json` | häufige Retries | Anfragen mit bis zu drei Wiederholungen (MAC no ack, no route), wiederholte und übersprungene Report-Nummern |
| `schlafende_geraete.json` | schlafende Batteriegeräte | 14 Batteriegeräte mit Meldungen alle 20–55 min, abgelaufene Anfragen, zwei mit `battery_low`, eines offline, 60 min |
| `routing_wechsel.json` | Routing-Wechsel | Router fällt aus, Kinder treten über einen anderen Router neu bei und kehren teils zurück; Routen und letzte Hops wechseln |
| `router_nutzung.json` | Router-Nutzung, Pfade | geteilte Wege (70/30, 60/40), fünf Endgeräte hinter einem Router, ein Router ohne weitergeleiteten Verkehr, ein Gerät vier Hops entfernt, Routen, die 12- bzw. 11-mal in 10 min wechseln, ein Route Record mit `0x0000` und doppeltem Relais, ein nicht auflösbares Relais, 60 min |
| `coordinator_ausfall.json` | Coordinator-Ausfall | unbestätigte Datenanfragen, Transportfehler, unerwarteter `coordinator_reset` (Watchdog), Zigbee2MQTT zwei Minuten offline, neuer Sammler-Lauf |
| `fehlerhafte_telemetrie.json` | fehlerhafte Telemetrie | ungültiges JSON, falsches Schema und falsche Version, NaN, retained, doppelte und verspätete Batches, falsche Sammler-Uhr, ungültige, unbekannte, zu alte und nicht zuordenbare Ereignisse, verworfene Ereignisse, 20 min |

**Deterministisch:** Simulation und Pseudonymisierung haben feste Startwerte (`generator.seed`, Exportschlüssel `azd-testdaten-<id>`), gzip schreibt keinen Zeitstempel. Zweimal mit derselben AZD-Version erzeugt ergibt byteweise dieselben Dateien; `--pruefen` vergleicht ohne `generator.version`, damit ein Versionssprung allein keine Abweichung ist.

**Erwartete Werte:** [`tests/testdaten/erwartet/<id>.json`](../tests/testdaten/erwartet/) ist die vergleichbare Zusammenfassung ([`replay_summary.py`](../core/src/azd_core/replay_summary.py)) nach vollständigem Replay ab dem Basiswert: Ingest- und Sammler-Zähler, Fähigkeiten, Bridge, je Gerät Inventar, Verfügbarkeit, Zustand, Adressen, letzte Kommunikation, Sammler-Werte und die Statistik der Geräteseite (`stats/query`, letzte 24 h: je Art Anzahl, fehlende, Minimum, Mittel, Maximum bzw. gezählte Werte wie Ergebnis, Sendestatus, letzter Hop), Gruppen, Bindings, Ereignisse (nach Zeit, Typ und Geräten sortiert, weil Ereignis-IDs zufällig sind), die Bewertungen der Diagnose-Engine und kompakt Router-Nutzung und Pfad je Gerät (`routing/routers`, `routing/device`). Sie wird über die API-Befehle gelesen und ist deshalb über den Core (`tests/core/test_testdaten.py`) in jedem Lauf dieselbe.

**Datenschutz:** keine echten Namen, IEEE-Adressen oder Netzdaten; die Simulation verwendet erfundene Hersteller und Modelle (`AZD-Sim`, `SIM-…`), der Export ersetzt Namen und Adressen zusätzlich durch künstliche IDs und synthetische Adressen. Keine Sensormesswerte: Gerätezustände enthalten nur `linkquality`, `last_seen` und `battery_low`. Die Regeln für Bewegung/Anwesenheit und Schaltzeitpunkte aus [EXPORTFORMAT.md](EXPORTFORMAT.de.md) gelten. Die Tests prüfen das bei jedem Lauf.

```bash
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py            # alle neu schreiben
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --nur gross # einzelne
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --pruefen   # nur vergleichen, Exit 1 bei Abweichung
```

Nach einer gewollten Änderung an Simulation, Export oder Analyse werden Datensätze und erwartete Werte neu erzeugt und die Abweichungen im Diff durchgesehen.

**Eigene Daten:** Ein Export der eigenen Instanz mit `messages` ist ebenfalls ein Testdatensatz: aus einer Aufzeichnung (`python -m azd_core.export --recording …`) mit allen Sammler-Batches, aus der Oberfläche mit Momentaufnahme, Rohwerten und Statistik. Er wird vor der Weitergabe oder dem Einchecken durchgesehen (Hinweis im Feld `notice`).

## Replay

Ein Replay sendet nie: Der Replay-Transport lehnt jedes `publish` mit `SafetyError` ab, es gibt keine Verbindung zu einem Broker. Aktionen an Geräten und Bridge antworten mit `unavailable`, ebenso Änderungen der Speichereinstellungen (`storage/settings/update`) und der Mitschnitt (`recording/*` außer `recording/status`).

**Kommandozeile** ([`__main__.py`](../core/src/azd_core/__main__.py)):

```bash
bash scripts/core-starten.sh --replay "$PWD/tests/testdaten/instabil_klein.json" --summary
```

| Option | Bedeutung |
|---|---|
| `--replay DATEI` | Testdatensatz (`.json`, `.json.gz`) oder JSON-Lines-Aufzeichnung; ohne Angabe das Beispiel `sample_batches.jsonl` |
| `--speed` | `max` (Standard, so schnell wie möglich), `realtime` (aufgezeichnete Abstände) oder Faktor (`10` = zehnmal so schnell) |
| `--start` | Beginn relativer Daten: `base` (Standard, 2026-01-01 00:00 UTC), `now`, ISO 8601 mit Zone oder UTC-ms |
| `--step` | schrittweise: Enter = nächste Nachricht, `c` = bis zum Ende, `s` = Zwischenstand, `q` = beenden |
| `--summary` | statt des Status die vergleichbare Zusammenfassung ausgeben |
| `--config DATEI` | Konfiguration (JSON); ohne Angabe Basistopic aus der Datei |

Exit-Codes: `0` Erfolg, `2` Argumente oder Konfiguration, `3` Datei unlesbar.

Home Assistant hat keinen Replay-Modus. Ein Browser-Test der Oberfläche mit einem abgespielten Datensatz lief über das Standalone-Image und entfällt mit ihm.
