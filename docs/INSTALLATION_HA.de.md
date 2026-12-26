# Installation in Home Assistant

[English](INSTALLATION_HA.md) | **Deutsch**

**Was:** Anleitung für die Installation und Einrichtung der Home-Assistant-Integration `azd`.
**Warum:** Die Integration soll ohne Kenntnis des Quellcodes installierbar sein.

**Stand:** in Entwicklung vor Version 1. Die Integration richtet Instanzen ein, verbindet sie mit dem Core und stellt die WebSocket-API, die Diagnose, die Verlaufsdatenbank und die Oberfläche in der Seitenleiste bereit. Was die Oberfläche im Einzelnen kann: [FUNKTIONEN.de.md](FUNKTIONEN.de.md). Diagnosedaten kommen erst an, wenn der Sammler `azd_collector` in Zigbee2MQTT installiert ist ([SAMMLER_INSTALLATION.de.md](SAMMLER_INSTALLATION.de.md)).

## Voraussetzungen

- Home Assistant 2026.11 oder neuer; der Marketplace ist eingebaut
- für Zigbee2MQTT: eingerichtete MQTT-Integration von Home Assistant, verbunden mit dem Broker, an dem Zigbee2MQTT hängt. Zigbee2MQTT selbst kann als Add-on, in Docker oder auf einem anderen Rechner laufen. Home Assistant hat genau einen Broker; Zigbee2MQTT an einem anderen Broker erreicht AZD nur über eine Broker-Bridge (siehe [KOMPATIBILITAET.de.md](KOMPATIBILITAET.de.md#installationsarten)).
- oder ZHA (experimentell): die Integration „Zigbee Home Automation“, ohne MQTT; siehe [ZHA.de.md](ZHA.de.md)
- für den Marketplace: ein GitHub-Konto, weil AZD als benutzerdefiniertes Repository hinzugefügt wird

## Installation

### Über den Marketplace

Der Marketplace installiert das Release-ZIP `azd.zip` (`zip_release` in `hacs.json`). Es enthält die Integration, den Laufzeitteil des Core und den gebauten Sammler `azd_collector.cjs` für Zigbee2MQTT. Den Sammler installiert ein Administrator auf Klick aus der AZD-Oberfläche (**Einstellungen → Sammler**, mit Bestätigungsdialog; fehlt er, verlinkt ein Hinweis in der Übersicht dorthin) oder von Hand; siehe [SAMMLER_INSTALLATION.de.md](SAMMLER_INSTALLATION.de.md).

1. Unter **Einstellungen → Marketplace** **Über Link hinzufügen** wählen und `https://github.com/pascalschmiederer/AZD` eintragen. Wird nach dem Typ gefragt, **Integration** wählen. Beim ersten Mal zeigt der Marketplace einen Hinweis zu den Risiken von Community-Inhalten und fordert dazu auf, GitHub zu verbinden.
2. Auf der Seite von **Advanced Zigbee Diagnostics** **Installieren** wählen.
3. Home Assistant neu starten.

Updates kommen danach ebenfalls über den Marketplace und stehen unter **Einstellungen → Updates**. Dateien in `config/custom_components/azd/` nicht von Hand ändern: Der Marketplace überschreibt sie beim nächsten Update.

### Ohne Marketplace

1. Das Release-ZIP `azd.zip` aus den [Releases auf GitHub](https://github.com/pascalschmiederer/AZD/releases) herunterladen (mit `SHA256SUMS` zum Prüfen) oder selbst bauen (der gebaute Sammler liegt versioniert unter `core/src/azd_core/bundles/`; `bash scripts/sammler-pruefen.sh` prüft ihn mit Docker gegen den Quelltext):

   ```bash
   python3 scripts/release-bauen.py
   ```

   Das Ergebnis liegt in `tmp/release/azd.zip`.
2. Den Inhalt des ZIP nach `config/custom_components/azd/` in Home Assistant entpacken. Die Datei `manifest.json` muss danach direkt in diesem Ordner liegen.
3. Home Assistant neu starten.

Wer später auf den Marketplace umsteigt, installiert AZD dort wie oben beschrieben; er übernimmt dann den Ordner.

## Einrichtung

Unter **Einstellungen → Geräte & Dienste → Integration hinzufügen → Advanced Zigbee Diagnostics**. Je Zigbee2MQTT-Instanz und für das ZHA-Netz entsteht ein eigener Eintrag. Alle Einträge teilen sich einen Core.

- **Automatisch:** AZD nutzt die vorhandene MQTT-Verbindung von Home Assistant, ohne eigene Zugangsdaten. Es liest die gespeicherte Meldung `<basistopic>/bridge/info` jeder Instanz und schlägt alle gefundenen, noch nicht eingerichteten Instanzen vor. Mehrstufige Basistopics wie `haus/zigbee2mqtt` werden erkannt. Meldet sich keine Instanz, öffnet sich die manuelle Eingabe.
- **Manuell:** Basistopic selbst eintragen (Standard: `zigbee2mqtt`, ist das Altprojekt eingerichtet, dessen Basistopic). Meldet sich auf diesem Topic keine Instanz, weist der Dialog darauf hin. Erneutes Absenden richtet es trotzdem ein, etwa wenn Zigbee2MQTT gerade nicht läuft.
- **Gefunden:** Meldet sich eine neue Zigbee2MQTT-Instanz am Broker, schlägt Home Assistant sie unter „Entdeckt“ vor (Basistopics mit bis zu drei Ebenen).
- **ZHA (experimentell):** Steht nur zur Wahl, wenn ZHA in Home Assistant eingerichtet ist. AZD fragt, ob es die erweiterte ZHA-Diagnose nutzen soll, und nennt, was sie bringt und was ZHA nicht liefern kann. Läuft ZHA nicht oder lässt es sich nicht lesen, sagt der Dialog das, und die erweiterte Diagnose bleibt aus. Einzelheiten und spätere Änderung: [ZHA.de.md](ZHA.de.md#einrichten).

Fehlen die MQTT-Integration und ZHA, bricht die Einrichtung mit einem Hinweis ab. Eine bereits eingerichtete Instanz wird nicht doppelt angelegt.

**Aufbewahrung bei der ersten Einrichtung:** Liegt das Konfigurationsverzeichnis von Home Assistant auf einer SD-Karte, auf einem USB-Datenträger oder auf einem Speicher, der nicht sicher erkannt wurde, bietet die allererste Einrichtung zusätzlich das Profil „SD-Karte schonen“ an: wie lange Rohdaten aufbewahrt werden (6, 12, 24 oder 48 Stunden, vorausgewählt 24 statt des Standards 48) und „Nur alle paar Minuten schreiben“ (angehakt: AZD schreibt alle 5 statt alle 2 Minuten; nach einem harten Absturz fehlen bis zu 5 Minuten Daten). Das Schreibintervall schont die Karte; die Aufbewahrung begrenzt vor allem die Dateigröße. Gefragt wird nur, solange noch kein AZD-Eintrag existiert und noch keine Speichereinstellungen gespeichert sind; auf einer sicher erkannten SSD, NVMe, eMMC oder Festplatte und bei weiteren Instanzen fragt der Dialog nichts. Der Wert landet in den Speichereinstellungen und lässt sich jederzeit unter Einstellungen → „Speicher“ ändern; dort wechselt „Profil“ zwischen „Standard“, „SD-Karte schonen“ und „Eigene Werte“.

Nach der Einrichtung:

- **Konfigurieren:** ein Menü mit drei Teilen, mit Einstellungen des Altprojekts ein vierter: **Aus dem Altprojekt übernehmen** ([MIGRATION_ALTPROJEKT.de.md](MIGRATION_ALTPROJEKT.de.md)). **Entitäten** und **Benachrichtigungen** stehen [unten](#entitäten-aktionen-und-benachrichtigungen). **Allgemein:** Anzeigenamen ändern, Eintrag in der Seitenleiste ein- oder ausblenden, optional das **Coordinator-Gerät** wählen: das HA-Gerät des Coordinator-Boards. Das gibt es nur bei einem Netzwerk-Coordinator mit eigener HA-Integration, etwa einem SMLIGHT SLZB über die SMLIGHT-Integration; ein USB-Stick hat meist kein solches Gerät, dann bleibt das Feld leer. Im zweiten Schritt schlägt AZD je Rolle eine Entität vor (Verbindungsmodus, Laufzeit, Firmware, Firmware-Update), erkannt an Domäne, Geräteklasse und Schlüssel, nicht an festen Entitäts-IDs. Jede Zuordnung lässt sich ändern oder leeren; wählbar sind nur Sensoren, binäre Sensoren und Update-Entitäten, nie Schalter. Die Board-Temperatur wird nie vorgeschlagen und erscheint nur, wenn sie ausgewählt wird. Eine Umbenennung der zugeordneten Entität in Home Assistant hebt die Zuordnung nicht auf. Ein binärer Sensor für den Verbindungsmodus erscheint übersetzt (etwa „verbunden“), nicht als „on“/„off“. Die Werte zeigt der Diagnose-Stopp „Coordinator bis HA“ als Karte „Coordinator-Board“; ein leeres Gerätefeld entfernt die Karte.
- **Neu konfigurieren:** Basistopic ändern. Die Instanz behält ihre Kennung und ihre Einstellungen.
- **Neu laden, Deaktivieren, Löschen:** ohne Neustart von Home Assistant.

Der Core läuft, solange Home Assistant läuft. Neu laden oder Entfernen eines Eintrags trennt nur dessen Instanz ab und schreibt den Puffer in die Datenbank.

## Oberfläche

Nach der Einrichtung erscheint in der Seitenleiste **Zigbee-Diagnose** (Symbol `mdi:graph-outline`, Adresse `/azd`). Der Titel richtet sich nach der Systemsprache von Home Assistant (**Einstellungen → System → Allgemein**) und wird beim Laden der Integration gesetzt: Deutsch ergibt „Zigbee-Diagnose“, jede andere Sprache „Zigbee Diagnostics“. Die Texte innerhalb der Seite folgen der Profilsprache des Benutzers. Es gibt ein Panel für alle Instanzen.

- **Übersicht:** Statusband, Kennzahlkarten mit Antwortzeitdiagramm und Zustand von MQTT, Zigbee2MQTT, Datenerfassung (Sammler) und Datenbank je Instanz. Der Zeitraum (1 h, 24 h, 7 oder 14 Tage) wird in der Kopfzeile gewählt und gilt auch für Diagnose und Gerätedetail. Die Übersicht löst nichts aus; fehlt der Sammler oder ist eine Aktualisierung verfügbar, verlinkt ein Hinweis in **Einstellungen → Sammler**.
- **Einstellungen → Info:** alle ermittelbaren Versionen (AZD, Home Assistant, Python, SQLite, Zigbee2MQTT, zigbee-herdsman, Coordinator, Sammler) und die Fähigkeiten je Instanz.
- **Geräte:** Liste mit Suche, Filtern (Verfügbarkeit, Typ, Bereich aus der HA-Geräteverwaltung) und Sortierung (Standard: nach der Diagnose; „Signal (LQI)“ und „Zuletzt gesehen“ sind wählbare Spalten, standardmäßig ausgeblendet); Reiter Gruppen und Bindings. Das Gerätedetail hat zwei Reiter: „Diagnose“ mit Urteil, Kennzahlen und Antwortzeitdiagramm, bei schwacher Batterie mit Warnhinweis; „Verwaltung“ mit Bindings und Reporting, den Inventarfeldern samt installierter Firmware-Version, Adressen und Gruppen. Firmware-Stände und -Updates bleiben in Zigbee2MQTT.
- **Aktionen (nur mit Schreibrecht):** im Gerätedetail, Reiter „Verwaltung“: „Vom Gerät abrufen“ (fragt das Gerät nur auf Klick; Batteriegeräte sofort und, wenn sie schlafen, beim nächsten Aufwachen innerhalb von 10 Minuten) und „Test starten“ (siehe [FUNKTIONEN.de.md](FUNKTIONEN.de.md#tests)); im Einstellungsreiter „Zigbee2MQTT“ Log-Level und Neustart von Zigbee2MQTT. Jede Aktion zeigt ihre Wirkung („ohne Funkverkehr“, „aktiv“, „unterbrechend“); folgenreiche Aktionen fragen vorher in einem eigenen Dialog nach, Abbrechen oder Esc sendet nichts. Danach zeigt AZD „läuft“, dann „bestätigt“ oder „abgelehnt“ mit dem Text von Zigbee2MQTT. Änderungen erscheinen erst, wenn Zigbee2MQTT sie bestätigt hat. Bindings, Reporting und Gruppen zeigt AZD nur an. Umbenennen, Entfernen, Neu konfigurieren, Neu interviewen, Bindings, Reporting, Gruppen und das Anlernen neuer Geräte erledigt man in der Oberfläche von Zigbee2MQTT; ebenso Steuerung, Messwerte, Geräteeinstellungen und Firmware-Updates. AZD sendet über die MQTT-Integration von Home Assistant an `<Basistopic>/bridge/request/…` und `<Basistopic>/<Gerät>/get`; der MQTT-Benutzer von Home Assistant braucht dort Schreibrecht, falls der Broker eine ACL nutzt.
- **Z2M-Log (nur mit Schreibrecht):** eigener Navigationspunkt mit den letzten 1.000 Zeilen des Zigbee2MQTT-Logs je Instanz (nur im Speicher, nach Neuladen der Seite wieder da). Mindestlevel und Textfilter wirken nur auf die Anzeige; Hochscrollen pausiert das Mitlaufen, „Zum neuesten“ setzt es fort. Leser sehen das Log nicht, weil es MQTT-Nutzdaten enthält.
- **Funkanalyse (Energy Scan):** misst die Belegung der Zigbee-Kanäle 11–26 (relativ 0–100 %), zeigt den Betriebskanal hervorgehoben, die Lage der WLAN-Kanäle 1, 6 und 11 (nicht gemessen), gespeicherte Messungen zum Vergleichen, Umbenennen und Löschen und erst ab mehreren Messungen zu verschiedenen Tageszeiten eine Kanalempfehlung. Den Kanal wechselt AZD nie. Für den Scan stoppt AZD Zigbee2MQTT (rund 30 s ohne Zigbee-Steuerung) und startet es danach wieder, auch bei Fehler oder Abbruch; vorher fragt ein Dialog mit der zuletzt gemessenen Dauer. Voraussetzungen: Zigbee2MQTT als Add-on, Z-Stack-Coordinator, Management-Schnittstelle eingerichtet (siehe [Energy Scan einrichten](#energy-scan-einrichten)). Die Übersicht zeigt die Karte „Funkkanäle“, sobald eine Messung gespeichert ist.
- **Performance:** Antwortzeit nach Rückweg, Hops, Last Hop und Routenwechsel, dazu Route Discoveries; eigener Zeitraum 1 h, 24 h, 7 d oder 14 d. Wertet nur vorhandene Daten aus und sendet nichts. Den Rückweg melden nur Z-Stack-Coordinatoren mit installiertem Sammler (siehe [FUNKTIONEN.de.md](FUNKTIONEN.de.md#performance)).
- **Netzwerkkarte:** Coordinator (Quadrat), Router (Kreis) und End Devices (Raute) mit Verbindungen aus Neighbor Tables, beobachteten und früheren Routen; Legende nur mit sichtbaren Arten und Zählern, „schwach“ gestrichelt, „nicht gemessen“ gepunktet. Suche (Name, Hersteller, Modell, mit „1/N“), Filter nach Rolle, Diagnose, Router, Signal und HA-Bereich, „Neighbors je Router“ (Standard 3). Ein gewähltes Gerät zeigt seine Route zum Coordinator, Diagnose, Geräteseite und „In Home Assistant öffnen“; Esc hebt die Auswahl auf. Öffnen sendet nie etwas. Nur Administratoren: Knoten ziehen (bleibt gepinnt), „Neu anordnen“ und „Aktualisieren“ (fragt die Neighbor Tables aller Router nacheinander ab, etwa 2 min bei 50 Routern, mit „Routen mit auslesen“ etwa 6 min; frühestens 10 min nach dem letzten Scan; läuft als Aufgabe und lässt sich abbrechen). Ohne gestreamten Abfragekanal des Sammlers fragt Zigbee2MQTT selbst ab („nicht gestreamt“, die Karte erscheint erst am Ende).
- **Ereignisse:** Ereignisverlauf, filterbar nach Zeitraum, Art, Instanz und Gerät; zusammenhängende Ereignisse einer Störung stehen als Gruppe, „beobachtet“ und „vermutet“ sind getrennt gekennzeichnet.
- **Diagnose → Coordinator bis HA:** Weg Funk → Coordinator → Zigbee2MQTT → MQTT → AZD → Home Assistant mit typischer und schlechtester Dauer je Abschnitt, netzweite Hinweise, offene Infrastrukturprobleme, Kanal, PAN ID, Coordinator-Typ, Firmware und Betriebsmodus (nie der Netzwerkschlüssel). Nur mit Schreibrecht: Zustand von Zigbee2MQTT (`bridge/health`), „Jetzt prüfen“ (fragt Zigbee2MQTT, ob es antwortet) und „Fehlende Router laut Coordinator“ (rund 45 s, belegt den Funk, mit Rückfrage).
- **Einstellungen → System:** Eigendiagnose je Instanz und von AZD (Speichermedium der Datenbank mit Schreibmenge pro Tag, bei SD-Karte oder unsicherer Erkennung ein Hinweis auf das Profil „SD-Karte schonen“; geändert wird nichts automatisch) sowie die Schwellen der Infrastrukturregeln. Zeile **ZeroStack-Telemetrie** (nur mit Schreibrecht bedienbar): „Auf ZeroStack prüfen“ fragt einen Z-Stack-Coordinator einmal, ob seine Firmware ZeroStack kann (seriell, kein Funkverkehr; braucht einen aktuellen Sammler). Erst bei „bestätigt“ erscheint der Schalter „Telemetrie“, standardmäßig aus. Eingeschaltet erscheinen Retries und Signal beim First Hop, die Sicht der Gerätetabelle des Coordinators und verworfene Duplikate mit der Quelle „Coordinator (ZeroStack)“ in der Gerätediagnose, bei den Routern und unter „Route zum Coordinator“. Die Wahl gilt nach einem Neustart von Zigbee2MQTT wieder. Der Sammler hört dafür auf `<Basistopic>/bridge/azd/config`; dorthin schreibt AZD über die MQTT-Integration.
- **Einstellungen → Diagnoseprofile, Zigbee2MQTT, Sammler:** Profile und Grenzwerte; Log-Level und Neustart von Zigbee2MQTT; Installation des Sammlers (siehe oben und [FUNKTIONEN.de.md](FUNKTIONEN.de.md#einstellungen)).
- **Einstellungen → Instanzen, Speicher, Export und Mitschnitt:** Instanzen (Ansicht; Anlegen und Ändern weiter über **Geräte & Dienste**), Speicher (Aufbewahrung, Größengrenze; ändern nur Administratoren), pseudonymisierter Export und Mitschnitt.
- **In der Seitenleiste anzeigen:** unter **Konfigurieren** eines beliebigen AZD-Eintrags abschaltbar; die Einstellung gilt für alle Einträge, ohne Neustart. Das Panel bleibt unter `/azd` erreichbar.

Alle angemeldeten Benutzer sehen das Panel; Benutzer ohne Administratorrecht sehen keine Schaltflächen zum Ändern, und der Server lehnt ändernde Befehle für sie ab.

## Verlaufsdatenbank

- **Speicherort:** `/config/azd/azd.db` (SQLite mit WAL, unabhängig vom Recorder von Home Assistant). Aufbau, Verdichtung und Aufräumen: [DATENMODELL.de.md](DATENMODELL.de.md#persistenter-speicher-azd_corestorage).
- **Start:** Die Datei wird im Hintergrund geöffnet und geprüft, damit die Integritätsprüfung auf einer SD-Karte die Einrichtung nicht verzögert. Bis dahin warten eingehende Sammler-Nachrichten in der Warteschlange (höchstens 10 000 je Instanz), Verlaufsabfragen melden `unavailable`. Was darüber hinaus ankommt, verwirft die Warteschlange und zählt es (`mqtt_queue_dropped` in der Diagnose); im Verlauf erscheint das nicht als Datenlücke.
- **Schreiben und Beenden:** AZD sammelt die Messwerte und schreibt sie einmal pro Minute in die Datei (bei sehr großen Netzen früher, sobald 5 000 Messwerte gepuffert sind). Beim Stoppen oder Neustarten von Home Assistant, beim Neuladen oder Entfernen eines Eintrags und am Ende einer Backup-Pause schreibt AZD den Puffer sofort; beim Stoppen wird die Datei danach geschlossen. Bei einem harten Abbruch (Prozess wird beendet, ohne dass Home Assistant herunterfährt) können die Messwerte der letzten Minute fehlen, bei Stromausfall auch etwas mehr (noch nicht vom Betriebssystem auf den Datenträger geschriebene Daten, meist rund 30 s); die Datei bleibt dabei konsistent. Die 5-Minuten- und Stundenwerte des laufenden Intervalls hält AZD im Arbeitsspeicher und schreibt sie erst nach Ende des Intervalls (schont den Datenträger); nach einem harten Abbruch berechnet AZD sie beim nächsten Start aus den gespeicherten Messwerten neu (Warnung im Log „history was not closed properly“). Ältere Installationen mit dem früheren Standard von 5 s werden beim Start auf eine Minute umgestellt.
- **Aufbewahrung:** Standard 48 Stunden Rohmessungen, 14 Tage 5-Minuten-Werte, 90 Tage Stundenwerte, 90 Tage Ereignisse, höchstens 1 GB. Neben der Datei liegt das WAL (`azd.db-wal`, meist rund 40 MB, bis rund 66 MB), das nicht zur Grenze zählt. Wird die Grenze erreicht, kürzt AZD zuerst Rohmessungen, behält davon aber mindestens 6 Stunden und kürzt vorher die ältesten verdichteten Werte; die tatsächlich erreichte Aufbewahrung meldet `storage/settings` als `effective_retention`. In großen Netzen reicht 1 GB nicht für 48 Stunden Rohmessungen (siehe [Lastziel](ARCHITEKTUR.de.md#lastziel)). Ändern lässt sie sich in der Oberfläche unter **Zigbee-Diagnose → Einstellungen → Speicher** oder über den WebSocket-Befehl `azd/command` mit `storage/settings/update` (Administratoren, [API.de.md](API.de.md)). Die Einstellungen liegen in `/config/.storage/azd.settings`.
- **Backup:** AZD meldet sich bei der Backup-Funktion von Home Assistant an. Vor dem Backup schreibt AZD den Puffer, überträgt das WAL in die Hauptdatei und pausiert das Schreiben; danach geht es weiter. Home Assistant meldet das Ende auch nach einem fehlgeschlagenen Backup. Weil ein Supervisor-Backup Beginn und Ende getrennt meldet, endet die Pause spätestens nach 30 Minuten von selbst (`BACKUP_PAUSE_LIMIT_S`, mit Warnung im Log). Länger zu pausieren hilft nicht, weil der Puffer (Standard 50 000 Beobachtungen) sonst ohnehin Daten verwerfen würde. Daten, die während der Pause ankommen, werden gesammelt und danach geschrieben.
- **Grenze der Backup-Pause:** Dauert ein Backup länger als 30 Minuten, oder ist die Datenbank beim Beginn nach 5 Minuten noch nicht geöffnet (dann wird gar nicht pausiert), kann die Kopie von `azd.db` inkonsistent sein. Genauer: Neue Daten landen zunächst nur im WAL (`azd.db-wal`); ein unvollständig kopiertes WAL verwirft SQLite beim Öffnen bis zur letzten vollständigen Transaktion, das ist unkritisch. Inkonsistent wird die Kopie erst, wenn ein Checkpoint (automatisch ab rund 10 000 Seiten, also etwa 40 MB im WAL) die Hauptdatei ändert, während das Backup sie liest. Nach einer Wiederherstellung prüft AZD die Datei beim Start (`quick_check`); erkennt die Prüfung den Schaden, wird die Datei beiseitegelegt und als Reparaturen-Hinweis gemeldet, AZD beginnt mit einer leeren Datenbank. In einem Versuch mit 40 künstlich aus zwei Ständen zusammengesetzten Dateien erkannte die Prüfung alle. Garantiert ist das nicht: Betrifft der Unterschied nur Datenseiten ohne Strukturänderung, kann eine solche Kopie die Prüfung bestehen und Werte aus zwei Zeitpunkten mischen. Beide Fälle meldet AZD beim Auftreten mit einer Warnung im Log.
- **Wiederherstellen, Aktualisieren, Zurückgehen:** siehe [Sichern und Wiederherstellen](#sichern-und-wiederherstellen) und [Aktualisieren und Zurückgehen](#aktualisieren-und-zurückgehen).

## Was AZD wo speichert

| Ort unter `/config` | Inhalt |
|---|---|
| `.storage/core.config_entries` | Instanzen (Basistopic, Kennung) und ihre Optionen (Name, Seitenleiste, Coordinator-Gerät, Entitäten, Benachrichtigungen); verwaltet von Home Assistant |
| `.storage/azd.settings` | Einstellungen: Speicher, Kennzahlen, Aufgaben, Diagnoseprofile mit Grenzwerten, Zuordnungen und Ausschlüssen, Energy-Scan-Einrichtung |
| `.storage/azd.notifications` | letzter Versand je Ereignistyp und Instanz, damit die Ruhezeit der Benachrichtigungen einen Neustart übersteht |
| `azd/azd.db` (mit `azd.db-wal`, `azd.db-shm`) | Verlauf: Messwerte, verdichtete Werte, Ereignisse, Geräte und Adressen |
| `azd/azd-*.json` | gespeicherte Energy Scans, Netzwerkkarte samt Layout und Nachbartabellen, Routing-Verlauf, offene Infrastrukturprobleme, Aufgabenjournal, Ergebnisse der Hintergrundprüfungen, Stand der Diagnose-Bewertung (gemeldete und wartende Stufen), Online-/Offline-Wechsel der Geräte, Merkdatei der Aufzeichnung |
| `azd/exports/` | Exporte der Aktion `azd.export` |

Entfernt man einen AZD-Eintrag, bleibt all das liegen; siehe [Entfernen](#entfernen) zum Löschen der Daten einer Instanz oder aller Daten.

Der Marketplace ersetzt bei einem Update nur `custom_components/azd/`; alles oben bleibt.

## Sichern und Wiederherstellen

- **Mit dem Backup von Home Assistant (empfohlen):** **Einstellungen → System → Sicherungen**. Das Backup enthält den ganzen Konfigurationsordner, also alle Orte oben. Die Option „Datenbank einschließen“ betrifft nur die Datenbank des Recorders von Home Assistant, nicht `azd/azd.db`; die AZD-Datenbank ist immer enthalten. Das Backup von Home Assistant ohne Supervisor lässt `*.db-shm` nur direkt im Konfigurationsordner weg; `azd/azd.db-shm` landet mit im Backup, ist aber harmlos, weil SQLite diese Hilfsdatei beim Öffnen neu aufbaut (für Supervisor-Backups nicht geprüft).
- **Konsistent im laufenden Betrieb:** Vor dem Backup schreibt AZD den Puffer, überträgt das WAL in `azd.db` und pausiert das Schreiben bis zum Ende (siehe „Backup“ und „Grenze der Backup-Pause“ oben). Die Datei `azd.db` im Backup ist damit für sich allein vollständig. Ein Test erstellt ein echtes Backup mit dem Backup-Modul von Home Assistant, während ungeschriebene Daten nur im WAL stehen, und spielt es wieder ein (`tests/ha/test_backup.py`).
- **Wiederherstellen:** Das Backup in Home Assistant wiederherstellen. Beim Start prüft AZD die Datei (`quick_check`) und hebt einen älteren Stand automatisch an (siehe unten). Daten nach dem Zeitpunkt des Backups fehlen.
- **Eigene Kopie ohne Backup von Home Assistant:** `azd.db` nie mit `cp` kopieren, solange Home Assistant läuft: Die neuesten Daten stehen dann nur im WAL, und eine Kopie während eines Checkpoints ist inkonsistent. Entweder Home Assistant vorher stoppen und den Ordner `azd/` kopieren, oder im laufenden Betrieb die Sicherungsfunktion von SQLite verwenden, die auch das WAL berücksichtigt. Mit dem Programm `sqlite3` (nicht in jeder Umgebung vorhanden):

  ```bash
  sqlite3 /config/azd/azd.db ".backup '/backup/azd-kopie.db'"
  ```

  Ohne `sqlite3`, mit Python:

  ```bash
  python3 -c "import sqlite3; s=sqlite3.connect('/config/azd/azd.db'); d=sqlite3.connect('/backup/azd-kopie.db'); s.backup(d); d.close(); s.close()"
  ```

  Zum Zurückspielen Home Assistant stoppen, die Kopie als `azd/azd.db` ablegen und die alten Dateien `azd/azd.db-wal` und `azd/azd.db-shm` entfernen (sie gehören zur alten Datei), dann starten. Für die Einstellungen zusätzlich `.storage/azd.settings` sichern.

## Aktualisieren und Zurückgehen

- **Vor einem Update** ein Backup von Home Assistant erstellen. Es ist der Rückweg.
- **Beim ersten Start nach dem Update** hebt AZD die Datenbank Stufe für Stufe auf das aktuelle Schema (`PRAGMA user_version`, jede Stufe in einer eigenen Transaktion; scheitert eine Stufe, bleibt der vorherige Stand vollständig erhalten). Veraltete Werte in den Einstellungen werden beim Laden angepasst; ein ungültiger Abschnitt fällt auf den Standard zurück und bleibt unverändert unter `rejected` in `.storage/azd.settings` erhalten. Profile, Einstellungen, Verlauf, gespeicherte Scans und Ereignisse bleiben. Geprüft wird das mit den gespeicherten Daten älterer Versionen (Entwicklungsstände 0.0.50 mit Schema 3 und 0.0.60 mit Schema 4, vor der ersten öffentlichen Version), die deren eigener Code erzeugt hat (`tests/ha/test_migration.py`, Daten in `tests/ha/daten_migration/`). Die Stufe auf Schema 5 baut den Index der Rohmessungen neu auf: bei einer Datei von 1 GB rund 20 s auf einer NVMe-SSD, auf einer SD-Karte länger, und vorübergehend rund 250 MB freier Platz. Home Assistant startet währenddessen normal, der Verlauf steht erst danach bereit.
- **Zurückgehen:** Das vor dem Update erstellte Backup wiederherstellen; es enthält auch `custom_components/azd/` in der alten Version. Das ist der einzige vollständige Rückweg. Ohne dieses Backup auf der Seite von AZD im Marketplace **⋮ → Andere Version installieren** wählen, die ältere Version auswählen und Home Assistant neu starten. Dann gilt: Hat das Update das Datenbankschema angehoben, lehnt die ältere Version `azd/azd.db` ab, ändert die Datei nicht und meldet das unter **Reparaturen** („Verlaufsdatenbank stammt aus einer neueren Version“); Live-Daten funktionieren weiter, nur ohne gespeicherten Verlauf. Nach erneutem Update auf die neuere Version ist der Verlauf wieder da. Einen Einstellungsabschnitt, den die ältere Version nicht annimmt, legt sie unter `rejected` ab, statt ihn zu löschen (das tut jede veröffentlichte Version; intern seit Entwicklungsstand 0.0.60), und arbeitet für ihn mit Standardwerten; auch nach erneutem Update bleibt er dort und muss von Hand zurückgeholt werden. Ein Herunterstufen der Datenbank selbst gibt es nicht.
- **Vom Altprojekt (`z2m`):** [MIGRATION_ALTPROJEKT.de.md](MIGRATION_ALTPROJEKT.de.md).

## Ressourcenbedarf

Gemessen als Zusatzlast gegenüber derselben Home-Assistant-Instanz ohne AZD (je 30 Minuten ohne und mit AZD, Messskript `scripts/lastmessung.py`): im Netz des Entwicklers (live, nur lesend gespiegelt) und am Lastziel mit einem erzeugten Testdatensatz in Echtzeit. Gemessen wurde auf einem Desktop-Prozessor; die Werte für Pi und Mini-PC sind daraus über die Einkernleistung hochgerechnet (Annahme, grobe Faktoren: Raspberry Pi 4 ≈ 8, Raspberry Pi 5 ≈ 3, Mini-PC mit Intel N100 ≈ 1,8).

| Netz | CPU (Mittel, Anteil eines Kerns) | Arbeitsspeicher | Schreiblast der Verlaufsdatenbank |
|---|---|---|---|
| rund 70–90 Geräte mit Sammler (gemessen am Netz des Entwicklers) | Pi 4 unter 1 %, Pi 5 und Mini-PC unter 0,5 % | +25–50 MiB | rund 0,3 GB/Tag |
| rund 500 Geräte | Pi 4 rund 5 %, Pi 5 rund 2 %, Mini-PC rund 1 % | +50 MiB | rund 1,2 GB/Tag |
| Lastziel 3 × 500 Geräte | Pi 4 rund 15 % (Spitzen um 30 %), Pi 5 rund 5–6 %, Mini-PC rund 3 % | +70–85 MiB | rund 4,6 GB/Tag |

- AZD sendet im Normalbetrieb keine MQTT-Nachrichten. Der Sammler kostet Zigbee2MQTT unter 0,1 % eines Kerns und höchstens rund 10 MiB; er sendet 12 Pakete je Minute.
- Die Schreiblast gilt für eine neue Datei in den ersten 30 Minuten, gemessen auf btrfs. AZD schreibt standardmäßig alle 120 s statt alle 60 s (seit dem internen Stand 0.1.0, vor der ersten öffentlichen Version); das spart im Heimnetz rund ein Drittel der Datenbank-Schreiblast, die Tabelle oben ist noch mit 60 s gemessen. Bei einem harten Absturz fehlen bis zu 2 Minuten Daten; die Anzeige bleibt aktuell, weil Abfragen den Puffer vorher schreiben. Höhere Werte (bis 300 s) senken die Schreiblast weiter. Mit wachsender Datei und an der Größengrenze steigt sie (im Zeitraffer am Lastziel an der Grenze gut doppelt so viel je Messwert wie in den ersten Stunden).
- Home Assistant stockt kurz, wenn die Speicherbereinigung von Python läuft; mit AZD kommt das öfter vor. Am Lastziel blieben die Verzögerungen unter 50 ms (auf einem Pi 4 hochgerechnet bis rund 0,4 s), bis 500 Geräte deutlich darunter.
- Die Aufbewahrung begrenzt die Größe der Datei (höchstens 1 GB), kaum die Schreibmenge je Stunde. Auf einer SD-Karte bei großen Netzen besser eine SSD verwenden; für das Lastziel ist ein Raspberry Pi 4 mit SD-Karte nicht zu empfehlen.

## Was AZD in Home Assistant prüft

- **Zigbee2MQTT-Add-on:** Läuft Home Assistant mit Supervisor, erkennt AZD ein installiertes Zigbee2MQTT-Add-on und meldet die Fähigkeit „Management verfügbar“. Die Erkennung wird alle fünf Minuten wiederholt. Gesteuert wird das Add-on nur für den Energy Scan und nur, nachdem es unter **Funkanalyse → Einrichten** ausgewählt wurde. Ohne Supervisor oder ohne Add-on heißt die Fähigkeit „nicht unterstützt“; alles andere läuft weiter.
- **Sammler-Daten:** Kommen 15 Minuten lang keine neuen Daten auf `<basistopic>/bridge/azd/events` an, nach der Einrichtung oder später im Betrieb, erscheint unter **Einstellungen → Reparaturen** der Hinweis „Keine Sammler-Daten“. Er verschwindet, sobald Daten eintreffen.
- **Verlaufsdatenbank nicht nutzbar** (gesperrt, Ordner nicht beschreibbar): Reparaturen-Hinweis „Verlaufsdatenbank nicht nutzbar“ mit Pfad und Grund. Die Integration läuft mit Live-Daten weiter; der Verlauf liegt bis zum Neustart nur im Arbeitsspeicher. Der Hinweis verschwindet beim nächsten Start, an dem die Datei wieder nutzbar ist.
- **Verlaufsdatenbank aus einer neueren Version:** eigener Hinweis; die Datei bleibt unverändert, AZD läuft ohne gespeicherten Verlauf weiter. Abhilfe: Integration wieder aktualisieren oder eine Sicherung aus dieser Version einspielen.
- **Beschädigte Verlaufsdatenbank:** Sie wird als `azd.db.corrupt-<Zeit>` beiseitegelegt (nie gelöscht) und durch eine leere ersetzt. Der Hinweis nennt den Dateinamen und bleibt, bis er ignoriert wird.

## Energy Scan einrichten

Der Energy Scan braucht eine ausdrücklich gewählte Management-Schnittstelle; ohne sie ist er „nicht verfügbar“ und alles andere läuft weiter. Ohne Supervisor (Home Assistant Container oder Core, Zigbee2MQTT in Docker oder auf einem anderen Rechner) gibt es keinen Weg; der Energy Scan heißt dann „nicht unterstützt“.

1. **Zigbee-Diagnose → Funkanalyse → Einrichten** (nur Administratoren).
2. **Weg:** „Home Assistant Supervisor (Add-on)“. Der Weg erscheint nur mit Supervisor (Home Assistant OS oder Supervised).
3. **Zigbee2MQTT-Add-on:** aus der Liste wählen (AZD bietet die installierten Add-ons an, deren Name oder Kennung Zigbee2MQTT enthält). Bei mehreren Instanzen je Instanz das passende Add-on.
4. **Adresse des Coordinators** (optional): leer lassen, wenn Zigbee2MQTT einen Netzwerk-Coordinator nutzt (`tcp://…` in `serial.port`); AZD liest sie dann aus `bridge/info`. Bei einem USB-Coordinator muss AZD das Gerät selbst öffnen können; das geht in Home Assistant OS meist nicht, weil der Stick dem Add-on zugeordnet ist ([HW]-Prüfung offen).
5. Speichern. Der Knopf **Energy Scan starten** wird aktiv, sobald Zigbee2MQTT einen Z-Stack-Coordinator meldet.

Ablauf und Sicherheit: Vor dem Stopp merkt sich AZD in `/config/azd/azd-energy-scan.json` den Zustand des Add-ons. Wird Home Assistant oder der Eintrag während des Scans neu gestartet, startet AZD das Add-on beim nächsten Start wieder (war es vorher gestoppt, bleibt es gestoppt). Kommt Zigbee2MQTT nicht zurück, zeigt die Funkanalyse einen Hinweis mit den manuellen Schritten (Add-on unter **Einstellungen → Add-ons** starten). Gespeichert werden höchstens 50 Messungen (einstellbar); benannte werden nie automatisch entfernt. Es gibt keine HA-Aktion und keinen Zeitplan, die einen Scan starten.

## Lovelace-Karte „Zigbee-Netzwerkkarte“

AZD bringt eine Dashboard-Karte mit; eine Ressource muss nicht angelegt werden. Solange mindestens ein AZD-Eintrag geladen ist, lädt Home Assistant das Modul `/azd_frontend/azd-card.js` automatisch; mit dem letzten Eintrag verschwindet es wieder. Im Dashboard-Editor erscheint die Karte unter **Karte hinzufügen** als „AZD Netzwerkkarte / network map“ (nach dem ersten Laden der Integration einmal die Seite neu laden).

```yaml
type: custom:azd-network-map-card
instance_id: 0b6f…   # optional, sonst die erste Instanz
neighbors: 3          # optional, 1–20 oder all
height: 420           # optional, 200–1200 px
title: Zigbee-Netz    # optional
```

Die Karte zeigt die zuletzt gespeicherte Topologie, löst nie einen Scan aus und ist für alle Benutzer lesbar. Änderungen (neuer Scan, Diagnoseprofile) erscheinen ohne Neuladen; ein angetipptes Gerät verlinkt in die AZD-Karte und auf die HA-Geräteseite.

## Entitäten, Aktionen und Benachrichtigungen

Andere Systeme erreichen dieselben Werte über die WebSocket-API ([API.de.md](API.de.md)). Alle Werte sind Diagnosewerte, nie Messwerte der Geräte.

**Netzweite Entitäten** je Eintrag, am Dienstgerät „AZD <Name>“:

| Entität | Standard | Wert | Zeitraum |
|---|---|---|---|
| Netzzustand | an | `ok`, `watch` (Beobachten), `warning`, `critical`: schlechteste Kategorie der letzten Bewertung, `critical` bei offenem Infrastrukturproblem | Bewertungszeitraum der Diagnose (Standard 24 h) |
| Coordinator erreichbar (binärer Sensor) | an | an: Coordinator reicht Frames weiter; aus: hängt, obwohl erreichbar; unbekannt: Zigbee2MQTT offline, Erfassung gestört oder noch kein Frame | aktuell |
| Auffällige Geräte | an | Anzahl Geräte in „Warnung“ oder „kritisch“ | wie Netzzustand |
| Antwortzeit (Median) | an | `response_time.p50` in ms | 1 h |
| Unbeantwortete Anfragen | an | `unanswered_requests.share` in % (keine Paketverluste) | 1 h |
| Retries je Anfrage | aus | `retries.rate`, nur Z-Stack | 1 h |
| Engpass-Router | aus | Anzahl Router, von denen mehr als die Engpass-Grenze der Geräte abhängt | 1 h |
| Geräte (`sensor.azd_devices_total`) | an | Anzahl aller bekannten Geräte ohne Coordinator; Anzahl je Zustand als Attribut | aktuell |
| Geräte online, offline, mit unbekanntem Status, verschwunden, ausgeschlossen (`sensor.azd_devices_online`, `_offline`, `_unknown`, `_missing`, `_excluded`) | an | Anzahl Geräte in diesem Zustand, siehe unten; Attribut `devices` mit `name`, `ieee` und `since` (seit) | aktuell |
| Netzwerkproblem (`binary_sensor.azd_network_problem`) | an | an: Ein Problem des ganzen Netzes ist offen, etwa Zigbee2MQTT oder ZHA offline, Coordinator reagiert nicht oder viele Geräte gleichzeitig offline. Ein einzelnes Gerät zählt nicht. Attribut `causes` (Ursachen) | aktuell |
| Kommunikationsausfall (`binary_sensor.azd_communication_failure`) | an | an: Es kommt gar nichts mehr durch: Zigbee2MQTT oder ZHA offline, Coordinator reagiert nicht oder alle netzbetriebenen Geräte offline (mindestens 3). Attribut `causes` | aktuell |

**Verfügbarkeit der Geräte:** Jedes bekannte Gerät ist in genau einem Zustand.

| Zustand | Bedeutung |
|---|---|
| Online, offline | wie Zigbee2MQTT oder ZHA es meldet. Deren Zeitgrenzen entscheiden; AZD sendet dafür keine Abfragen |
| Unbekannt | es wird nichts gemeldet (etwa weil die Verfügbarkeit in Zigbee2MQTT ausgeschaltet ist). Außerdem eine Minute lang nach einem Neustart, wenn ein Gerät vorher nicht offline war, und eine Minute lang, nachdem ein Gerät verschwunden ist; die Entitäten folgen beim nächsten Lesen, spätestens 5 Minuten danach |
| Verschwunden | AZD kannte das Gerät, Zigbee2MQTT oder ZHA führt es aber nicht mehr, etwa nach einer verlorenen Datenbank. Geräte, die du dort entfernst, während AZD läuft, zählen nicht; beim Entfernen, während AZD nicht läuft, kann es den Unterschied nicht erkennen |
| Ausgeschlossen | im Diagnoseprofil des Geräts ist „Verfügbarkeit von Zigbee2MQTT berücksichtigen“ aus oder „Wird regelmäßig vom Strom getrennt“ an (wie im Profil „Lampe am Wandschalter“), oder das Gerät ist in Zigbee2MQTT deaktiviert |

Ein verschwundenes Gerät bleibt aufgeführt, bis es wieder da ist oder du es mit der Aktion `azd.confirm_missing` bestätigst. Bei ZHA erkennt AZD verschwundene Geräte nur mit der erweiterten Diagnose. Fällt Zigbee2MQTT, ZHA oder die Verbindung dorthin aus, sind die sechs Geräte-Sensoren `nicht verfügbar`; kein Gerät gilt deshalb als offline. Geht ein Gerät offline oder kommt es zurück, aktualisiert AZD diese Entitäten innerhalb von Sekunden. Die Entitäts-IDs sind in jeder Sprache gleich; die eines zweiten Netzes erhalten den Zusatz `_2`. Der Recorder speichert nur die Anzahlen, nicht die Gerätelisten.

**Warum diese Auswahl:** Die aktiven Entitäten beantworten die Fragen, auf die eine Automation reagiert (Netz gestört? Coordinator weg? welche Geräte sind offline oder verschwunden? Netz langsam oder unzuverlässig?). „Retries je Anfrage“ gibt es nur mit Z-Stack und ist eher eine Detailgröße; „Engpass-Router“ braucht bei jeder Aktualisierung die Routing-Analyse. Beide lassen sich in der Entitätsliste einschalten.

**Geräte-Entitäten:** Unter **Konfigurieren → Entitäten** höchstens 20 Geräte wählen. Jedes erhält AZD-Kategorie (`ok`, `watch`, `warning`, `critical`, `insufficient`), AZD-Antwortzeit (Median, 1 h) und AZD unbeantwortete Anfragen (1 h), Router zusätzlich „AZD abhängige Geräte“ (Router-Nutzung, 1 h). Die Entitäten hängen am Gerät, das Zigbee2MQTT in Home Assistant angelegt hat (Kategorie „Diagnose“), sonst an einem eigenen Gerät unter dem Dienstgerät. Ein solches eigenes Gerät übernimmt eine Umbenennung in Zigbee2MQTT; legt Zigbee2MQTT das Gerät später in Home Assistant an, wechseln die Entitäten ohne Neuladen dorthin und das eigene Gerät entfällt. Nicht gewählte Geräte erhalten keine Entität, auch keine deaktivierte, damit große Netze die Entitätstabelle nicht füllen. Abwählen entfernt die Entitäten des Geräts und ein eigenes AZD-Gerät dazu; der Core wird dafür nicht neu geladen. Ein eigenes Gerät eines nicht mehr gewählten Geräts lässt sich auch in der Geräteansicht löschen.

**Fehlende Werte** sind `unbekannt` (bei den Geräte-Sensoren ohne Zigbee2MQTT oder ZHA `nicht verfügbar`), nie 0. Jede Entität nennt als Attribute `period`, `provenance` (Herkunft), `observed_at`, `period_start`, `period_end` und ohne Wert `data_state` und `reason` (z. B. „too few values (3 of 5)“). Die Werte werden alle 5 Minuten und kurz nach jeder Diagnose-Bewertung neu gelesen; deaktivierte Entitäten kosten keine Rechenzeit. Nach dem Start sind Netzzustand und Coordinator sofort da; Werte aus dem Verlauf (etwa Antwortzeit) zeigen `unbekannt` mit dem Grund „storage is not ready yet“, bis die AZD-Datenbank geöffnet ist, und folgen unmittelbar danach. Eindeutige Kennungen bestehen aus Instanzkennung und IEEE-Adresse: Umbenennen und Adresswechsel ändern sie nicht, zwei Instanzen mit gleichen Gerätenamen erhalten getrennte Entitäten.

**Aktionen** (für Automationen und Skripte, Antwortdaten über `response_variable`):

| Aktion | Wirkung | Recht | Felder | Antwort |
|---|---|---|---|---|
| `azd.test_device` | aktiv (sendet Abfragen) | Administrator oder Automation | `device_id` (Zigbee2MQTT-Gerät) oder `ieee`; `config_entry_id` nur bei mehreren Instanzen nötig; `wait` (Standard an), `timeout` (5–900 s, Standard 120) | `started`, `reason`, `retry_at`, `task_id`, `task` (mit `wait` die beendete Aufgabe samt `result`, siehe [Aktive Tests in API.md](API.de.md#aktive-tests); nach Ablauf von `timeout` der Zwischenstand mit `wait_timed_out`). Ein schlafendes Batteriegerät wird gefragt, sobald es sich meldet; das dauert oft länger als `timeout` |
| `azd.test_network` | aktiv | Administrator oder Automation | `config_entry_id`, `wait`, `timeout` | wie oben |
| `azd.evaluate` | keine | jeder angemeldete Benutzer | `config_entry_id`; optional `device_id` oder `ieee`, `period` (`1h`, `24h`, `7d`, `14d`) | `network_state`, `counts`, `incidents`, `devices` (ohne Gerät: alle in `critical`, `warning`, `watch`, höchstens 100), Zeitraum |
| `azd.export` | keine | Administrator oder Automation | `config_entry_id`, `period` (Standard 24 h) | `path` der Datei unter `/config/azd/exports/` (pseudonymisierter Export als `.json.gz`), `size`, `sha256` |
| `azd.confirm_missing` | keine | Administrator oder Automation | `config_entry_id`; optional `ieee` (sonst alle verschwundenen Geräte) | `devices`: die Geräte, die AZD nicht mehr erwartet |

Eine Automation ohne auslösenden Benutzer gilt als berechtigt, weil sie ein Administrator angelegt hat. Startet ein Benutzer ohne Administratorrecht ein Skript mit Test oder Export, lehnt Home Assistant ab. Löst er dagegen eine Automation manuell aus (etwa „Ausführen“ oder `automation.trigger`), läuft sie ohne auslösenden Benutzer und damit auch mit Test oder Export; das entspricht den Admin-Aktionen von Home Assistant. Wer das nicht will, gibt Benutzern ohne Administratorrecht keinen Zugriff auf solche Automationen. `azd.export` legt bei jedem Aufruf eine neue Datei an und löscht keine alten; bei regelmäßigem Export alte Dateien selbst entfernen (sie landen auch in Backups). Energy Scan und Neustart von Zigbee2MQTT gibt es nicht als Aktion, weil sie Zigbee2MQTT unterbrechen. Beispiel:

```yaml
triggers:
  - trigger: time
    at: "03:00:00"
actions:
  - action: azd.test_network
    data:
      config_entry_id: 0123456789abcdef   # AZD-Eintrag
      timeout: 600
    response_variable: test
  - if: "{{ (test.task.result.failed | default(0)) > 0 }}"   # ohne Ergebnis (wait_timed_out) kein Fehlalarm
    then:
      - action: notify.mobile_app_telefon
        data:
          message: "Routertest: {{ test.task.result.failed }} Router ohne Antwort"
```

**Ereignisse und Benachrichtigungen:**

- Jedes Diagnoseereignis erscheint auf dem Ereignisbus als `azd_event` (Felder wie im [Ereignisverlauf](API.de.md#registrierte-befehle), dazu `config_entry_id` und `instance_name`), ungefiltert.
- Wichtige Ereignisse stehen zusätzlich im HA-Logbuch unter „AZD <Instanz>“, in der Sprache von Home Assistant: Infrastrukturproblem, Massenausfall, Kommunikation unterbrochen, Zigbee2MQTT neu gestartet, stabilisiert, Datenlücke, Sammler neu gestartet, Coordinator-Neustart, Aufzeichnung gestoppt, Transportfehler, geplante Unterbrechung, Erfassung gestört und Wiederherstellungsmaßnahme. Häufige Ereignisse einzelner Geräte (Bewertung, Test, Fähigkeit) stehen nur im Ereignisverlauf von AZD.
- Benachrichtigungen fassen Ereignisse zusammen: Ereignisse mit gleicher Korrelation (eine Störung) ergeben eine Meldung, andere werden je Typ im **Zusammenfassungsfenster** (Standard 60 s) gesammelt. Je Ereignistyp kommt höchstens eine Meldung je **Ruhezeit** (Standard 15 min); was in die Ruhezeit fällt, wird gesammelt und danach in einer Meldung nachgereicht, auch wenn es mehrere getrennte Störungen sind. Innerhalb einer schon gemeldeten Störung zählen Wiederholungen eines gemeldeten Typs und das Ende des Problems nicht neu; ein neues Problem in derselben Störung (etwa der Coordinator hängt während einer Hoststörung) ergibt eine Folgemeldung. Die Ruhezeit gilt auch über einen Neustart von Home Assistant oder ein Neuladen des Eintrags hinweg (gespeichert in `.storage/azd.notifications`). Höchstens 200 Gruppen warten gleichzeitig; Wartendes verfällt beim Entladen oder Neuladen des Eintrags (Eintrag im Log). Jede Meldung erscheint als `azd_notification` (`type`, `severity`, `count`, `devices`, `device_names`, `summaries`, `event_ids`, `first_at`, `last_at`) und, wenn eingeschaltet, als Benachrichtigung in Home Assistant (eine je Instanz und Typ, eine neuere ersetzt die ältere). Deren Text steht in der Sprache von Home Assistant (Deutsch oder Englisch); `summaries` im Ereignis bleiben englisch.
- **Konfigurieren → Benachrichtigungen:** ein/aus, Benachrichtigung in Home Assistant ein/aus, Ereignistypen, Mindestkategorie (`info`, `warning`, `critical`; Standard `warning`), Ruhezeit (0–1440 min), Zusammenfassungsfenster (0–3600 s). Standardmäßig an sind nur Netzprobleme: Bewertung geändert, Massenausfall, Infrastrukturproblem, Kommunikation unterbrochen, Coordinator neu gestartet, Coordinator-Verbindung, Stack-Status, Test fehlgeschlagen, Pairing gescheitert. Ruhezeiten gelten bis zum Neustart von Home Assistant.
- **Reparaturen:** Solange ein Infrastrukturproblem offen ist (Coordinator hängt, Massenausfall, Verbindung zum Coordinator gestört, Zigbee2MQTT offline), steht ein Hinweis unter **Einstellungen → Reparaturen**; er verschwindet mit dem Ende des Problems von selbst.

## Rechte

- Lesende WebSocket-Befehle dürfen alle angemeldeten Benutzer ausführen.
- Ändernde Befehle dürfen nur Administratoren ausführen. Home Assistant prüft das serverseitig. Das gilt auch für „Vom Gerät abrufen“, Log-Level und Neustart von Zigbee2MQTT und für Energy Scan und dessen Einrichtung.
- Aktionen: `azd.evaluate` darf jeder angemeldete Benutzer; Tests und Export nur Administratoren und Automationen ohne auslösenden Benutzer (siehe oben).

## Diagnose

**Einstellungen → Geräte & Dienste → Advanced Zigbee Diagnostics → ⋮ → Diagnose herunterladen** liefert Version, Instanzkonfiguration, Verbindungs- und Erfassungsstatus, die Fähigkeiten und den Zustand der Verlaufsdatenbank (Pfad unter `/config`, Größe, Einträge, Fehler). Passwörter und andere Geheimnisse sind darin geschwärzt.

## Entfernen

Den Eintrag unter **Geräte & Dienste** löschen. Die Daten unter `/config/azd/` sowie `.storage/azd.settings` und `.storage/azd.notifications` bleiben dabei immer erhalten (siehe [Was AZD wo speichert](#was-azd-wo-speichert)).

- **Daten mit löschen:** Nach dem Entfernen des **letzten** Eintrags erscheint unter **Einstellungen → Reparaturen** der Hinweis „Daten von Advanced Zigbee Diagnostics nach dem Entfernen übrig“ mit Ordner, Größe und Dateiliste. Er bietet **Daten behalten** oder **Daten löschen …**; Löschen verlangt einen zweiten Schritt, der Größe und Inhalt noch einmal zeigt. Standard ist Behalten: Wer den Hinweis ignoriert oder Home Assistant vorher neu startet (der Hinweis übersteht keinen Neustart), behält alles. Wird AZD danach mit demselben Basistopic wieder eingerichtet, macht die Instanz mit den behaltenen Daten weiter (AZD merkt sich das Basistopic jeder entfernten Instanz in `.storage/azd.instances_left`; Löschen aller Daten entfernt auch diese Notiz).
- **Was gelöscht wird:** nur Dateien, die AZD selbst anlegt, nach fester Namensliste: `azd.db` mit `-wal`/`-shm`, beiseitegelegte `azd.db.corrupt-…`, die `azd-*.json` von AZD samt `.tmp`/`.broken`, in `exports/` die Dateien `azd-export-<zufall>.json.gz`, dazu `.storage/azd.settings` und `.storage/azd.notifications` (über die Speicherschnittstelle von Home Assistant). Andere Dateien bleiben, ebenso ihr Ordner; `exports/` und `azd/` verschwinden nur, wenn sie danach leer sind. Symbolische Links werden nicht verfolgt; ist `azd/` selbst ein Link, löscht AZD nichts.
- **Wann nicht gelöscht wird:** während ein Backup läuft (Hinweis „Ein Backup läuft“, später erneut versuchen) und sobald wieder ein AZD-Eintrag existiert. Vor dem Löschen schreibt AZD den Puffer und schließt die Verlaufsdatenbank; währenddessen kann keine Instanz starten. Lässt sich eine Datei nicht löschen, versucht AZD die übrigen trotzdem, entfernt die Einstellungen und nennt die verbliebenen Dateien.
- **Einzelne Instanz entfernen** (andere bleiben): Ruhezeiten der Benachrichtigungen und Ergebnisse der Hintergrundprüfungen dieser Instanz gehen sofort mit. Ihr Verlauf in der Datenbank und ihre Einträge in den `azd-*.json` (Routing-Verlauf, Netzwerkkarte, Diagnose-Bewertung, Firmware-Stand, ZeroStack-Wunsch, Aufgabenjournal, Energy Scans, Aufzeichnung) bleiben; Neuladen eines Eintrags behält sie ebenfalls. Hat die Instanz Daten hinterlassen, erscheint unter **Einstellungen → Reparaturen** der Hinweis „Daten der entfernten Zigbee2MQTT-Instanz … übrig“ mit Name, Kennung und Umfang (Geräte, Ereignisse, rund so viele Messwerte, Einträge in den Statusdateien). Er bietet **Daten behalten** (Standard) oder **Daten dieser Instanz löschen …** mit Bestätigungsschritt. Gelöscht werden nur die Zeilen dieser Instanz in `azd.db` (in einer Transaktion) und ihre Einträge in den `azd-*.json`; Dateien werden nicht gelöscht, andere Instanzen bleiben unverändert. Ein offener Energy-Scan-Eingriff bleibt stehen, damit AZD Zigbee2MQTT wieder starten kann, falls die Instanz zurückkommt. Nicht gelöscht wird während eines Backups und sobald ein Eintrag mit derselben Instanzkennung wieder eingerichtet ist; dann verschwindet der Hinweis. Der Hinweis ist nicht dauerhaft: Nach jedem Neustart von Home Assistant bietet AZD die Daten jeder entfernten Instanz ohne Eintrag erneut an (dann mit der Instanzkennung statt des Namens); „Daten behalten“ wird gemerkt: Danach kommt der Hinweis nicht wieder, auch nicht nach einem Neustart oder Update. Wird eine Instanz mit demselben Basistopic wieder hinzugefügt, macht sie unter ihrer alten Instanzkennung mit den behaltenen Daten weiter; ein späteres Entfernen fragt erneut. Ist die Datenbank beim Entfernen noch nicht geöffnet, erscheint der Hinweis erst nach dem nächsten Neustart; das Entfernen wartet nie darauf. Der Speicherplatz der gelöschten Zeilen wird schrittweise freigegeben (siehe [Verlaufsdatenbank](#verlaufsdatenbank)). Wird ein Eintrag auf ein anderes Basistopic umkonfiguriert (anderes Netz), beginnen Routing-Verlauf, Netzwerkkarte und Firmware-Stand dieser Instanz neu.

Danach auf der Seite von AZD im Marketplace **⋮ → Deinstallieren** wählen bzw. den Ordner `config/custom_components/azd/` löschen und Home Assistant neu starten. Wer die Daten erst nach einem Neustart loswerden will, löscht die oben genannten Dateien bei gestopptem Home Assistant von Hand.
