# Advanced Zigbee Diagnostics (AZD)

[![Validate](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml) [![Tests](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml) [![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories)

[English](README.md) | **Deutsch**

**Wissen, was im Zigbee-Netz los ist.** AZD ist eine Integration für Home Assistant und Zigbee2MQTT. Sie zeigt, welche Geräte wirklich Probleme haben, warum, und ob die Ursache beim Gerät, bei einem Router oder beim Coordinator liegt. Statt einer Flut von Warnungen gibt es eine klare Bewertung mit dem Grund in einem Satz.

![Übersicht](docs/bilder/uebersicht-de.png)

## Auf einen Blick

- **Weg zum Coordinator:** Für jedes Gerät die ganze Route über Parent und Relais bis zum Coordinator, mit Signalstärke an jedem Abschnitt (LQI, mit ZeroStack auch RSSI) und der Herkunft jeder Angabe. Dazu der Verlauf: welche Wege das Gerät im Zeitraum genommen hat, wie oft es gewechselt hat, wie lange ein Weg hielt und ob der letzte Sprung am Coordinator zur gespeicherten Route passt.
- **Übersicht:** Läuft die Erfassung, wie viele Geräte sind offline, kritisch oder zu beobachten. Dazu Kennzahlen wie Antwortzeit, unbeantwortete Anfragen und „Netzwerk stabil seit“ sowie der Zustand von MQTT, Zigbee2MQTT und Coordinator.
- **Diagnose je Gerät:** Kritisch, Warnung, Beobachten oder unauffällig, immer mit Grund, etwa „Antwortet nicht · 9 von 12 unbeantwortet“. Batteriegeräte, schlafende Geräte und Steckdosen werden nach eigenen Profilen bewertet.
- **Router und Engpässe:** Über welche Router die Geräte senden, welche Router zu viele Geräte tragen und welche Geräte an einem einzigen Router hängen.
- **Netzwerkkarte:** Eine bewegliche Karte mit Coordinator, Routern und Endgeräten, beobachteten Wegen, schwachen Verbindungen und früheren Routen.
- **Funkanalyse:** Energy Scan aller 16 Zigbee-Kanäle mit WLAN-Überlappung und gespeicherten Messungen zum Vergleichen.
- **Tests auf Knopfdruck:** Ein Gerät, alle Router oder ein Batteriegerät beim Aufwachen gezielt abfragen, mit Antwortzeit und Fehlercode.
- **Home Assistant:** Diagnose-Entitäten, Aktionen für Automationen, Ereignisse, Einträge im Logbuch und zusammengefasste Benachrichtigungen mit Ruhezeiten.
- **Export und Vollaufzeichnung:** Ein pseudonymisierter Export der Diagnosedaten für eine Fehlermeldung oder als Testdatensatz, mit Vorschau vor dem Herunterladen. Eine Vollaufzeichnung bewahrt die Rohdaten eines Zeitraums auf, damit sich ein Fehler später genau so abspielen lässt, wie er passiert ist.
- **Auf dem Handy:** Eine eigene Ansicht mit einer Leiste unten; alle weiteren Seiten liegen hinter „Mehr“.

AZD sendet im Normalbetrieb nichts ins Zigbee-Netz. Tests und Scans laufen nur, wenn du sie startest. Messwerte deiner Sensoren speichert AZD nicht.

## Bilder

### Weg zum Coordinator

Der ganze Weg eines Geräts mit Signal je Abschnitt, dazu der Verlauf der Route mit Wechseln und Abweichungen.

![Weg zum Coordinator](docs/bilder/weg-de.png)

### Diagnose

Alle Geräte nach Handlungsbedarf sortiert, mit dem Grund in einer Zeile.

![Diagnose](docs/bilder/diagnose-de.png)

### Gerät

Bewertung, Kennzahlen und Antwortzeiten eines Geräts im gewählten Zeitraum.

![Gerät](docs/bilder/geraet-de.png)

### Router

Nutzung, Engpässe und Abhängigkeiten. Bei Coordinatoren mit ZeroStack steht der RSSI neben dem LQI.

![Router](docs/bilder/router-de.png)

### Netzwerkkarte

Coordinator, Router und Endgeräte mit ihren Verbindungen. Ein Gerät antippen zeigt Details und den Weg.

![Netzwerkkarte](docs/bilder/karte-de.png)

### Funkanalyse

Wie belegt die Zigbee-Kanäle sind, wo WLAN überlappt und welcher Kanal am ruhigsten ist.

![Funkanalyse](docs/bilder/funkanalyse-de.png)

### Tests

Gezielte Abfragen mit dem Ergebnis je Gerät oder Router.

![Tests](docs/bilder/tests-de.png)

### Auf dem Handy

<img src="docs/bilder/handy-de.png" alt="Übersicht auf dem Handy" width="300">

## Loslegen

### Vorher

- Home Assistant 2026.11 oder neuer (getestet mit 2026.11 und 2026.12), mit HACS 2.x
- Zigbee2MQTT 2.x am selben MQTT-Broker wie die MQTT-Integration von Home Assistant
- Externe Erweiterungen in Zigbee2MQTT erlaubt (`advanced.enable_external_js`, standardmäßig an). Nur für den Sammler nötig.
- Eine frische Sicherung von Home Assistant und Zigbee2MQTT. Die Installation des Sammlers ändert ein laufendes Zigbee2MQTT.

### 1. Installieren

1. In HACS **⋮ → Benutzerdefinierte Repositories** öffnen, `https://github.com/pascalschmiederer/AZD` als Typ **Integration** hinzufügen und **Advanced Zigbee Diagnostics** herunterladen.
2. Home Assistant neu starten.

Ohne HACS: `azd.zip` aus den [Releases](https://github.com/pascalschmiederer/AZD/releases) nach `config/custom_components/azd/` entpacken und neu starten.

### 2. Einrichten

**Einstellungen → Geräte & Dienste → Integration hinzufügen → Advanced Zigbee Diagnostics.** AZD findet deine Zigbee2MQTT-Instanzen selbst und nutzt die MQTT-Verbindung von Home Assistant, ohne eigene Anmeldung. Läuft Home Assistant von SD-Karte oder USB-Stick, fragt AZD, wie lange Rohdaten bleiben sollen; dort sind 24 Stunden eine gute Wahl.

### 3. Sammler installieren

**Zigbee Diagnostics** in der Seitenleiste öffnen. Die Übersicht zeigt „Sammler nicht installiert“; auf **Sammler installieren** klicken und bestätigen. Fertig ist es, wenn die Karte **Bestätigt** zeigt. Ohne Sammler gibt es nur Antwortzeiten und LQI, keine Wege und keinen letzten Router. Klappt es nicht, nennt AZD den Grund; siehe [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.md).

### 4. Einen Tag Zeit lassen

Direkt nach dem Start zeigen viele Geräte **Zu wenig Daten**. Für eine Bewertung braucht es mindestens 5 Messungen je Gerät, Batteriegeräte, die selten melden, brauchen länger. Nach etwa einem Tag ist das Bild verlässlich. Vorschläge für Grenzwerte brauchen 7 Tage Verlauf.

### 5. Erster Blick

- **Einstellungen → Info:** welche Werte dein Coordinator und der Sammler liefern.
- **Übersicht:** Ist etwas kritisch oder offline?
- **Diagnose:** die Geräte, um die du dich kümmern solltest, jeweils mit Grund.
- **Ein Gerät → Weg zum Coordinator:** wie es den Coordinator erreicht und wo das Signal schwach ist.

### Optional: Energy Scan einrichten

Der Energy Scan misst, wie stark die 16 Zigbee-Kanäle belegt sind, etwa durch WLAN. Dafür muss AZD Zigbee2MQTT für etwa 30 Sekunden stoppen und danach wieder starten; deshalb steht am Knopf **unterbrechend**. Ohne Einrichtung ist der Scan einfach aus, alles andere läuft weiter. Geht nur mit einem Z-Stack-Coordinator.

**Funkanalyse → Einrichten** (nur Administratoren):

| Feld | Was wählen | Warum |
| --- | --- | --- |
| Weg | **Home Assistant Supervisor (Add-on)** | Über den Supervisor stoppt und startet AZD Zigbee2MQTT. Gibt es nur mit Home Assistant OS oder Supervised. |
| Zigbee2MQTT-Add-on | dein Zigbee2MQTT-Add-on | Damit AZD das richtige stoppt. Bei mehreren Instanzen je Instanz das passende Add-on. |
| Adresse des Coordinators | bei einem Netzwerk-Coordinator (`tcp://…`) leer lassen | AZD liest sie dann aus Zigbee2MQTT. Einen USB-Stick kann AZD unter Home Assistant OS meist nicht öffnen, weil er dem Add-on gehört. |
| Messungen für eine Empfehlung, Tageszeitfenster | Standard lassen (3 Messungen in 2 von 4 Sechs-Stunden-Fenstern) | Die WLAN-Last ändert sich über den Tag. Eine Kanalempfehlung aus einer einzigen Messung wäre geraten. |
| Höchstens gespeicherte Messungen | Standard lassen (50) | Ältere unbenannte Messungen fallen zuerst weg, benannte nie. |

Den Kanal wechselt AZD nie; es zeigt nur die Messungen und, sobald genug da sind, eine Empfehlung.

### Gut zu wissen

- Tests senden in dein Netz. Hintergrundprüfungen sind standardmäßig aus. Einen Energy Scan dann starten, wenn gerade niemand Licht braucht.
- Updates kommen über HACS. Bringt ein Update einen neueren Sammler mit, bietet die Übersicht die Aktualisierung an.
- Sichern, Aktualisieren, Entfernen und alle Einstellungen: [docs/INSTALLATION_HA.md](docs/INSTALLATION_HA.md).

## Fehler melden

Bewertet AZD etwas falsch oder zeigt einen Fehler, hilft ein pseudonymisierter Export am meisten. Beide Werkzeuge liegen unter **Einstellungen → Export und Aufzeichnung**.

1. **Vollaufzeichnung starten** (1 bis 168 Stunden, Standard 24), bevor oder sobald das Problem auftritt. Sie schützt die Rohdaten dieses Zeitraums vor der Bereinigung.
2. **Export erzeugen** mit der Quelle **Vollaufzeichnung**. Nur dieser Export enthält die Rohnachrichten von Zigbee2MQTT und dem Sammler, sodass sich der Fehler Schritt für Schritt abspielen lässt. Ein Export der **gespeicherten Daten** enthält Messwerte und Statistik, ein Abspielen baut daraus aber nur die Geräte auf, nicht die Bewertungen.
3. **Vorschau prüfen** und genau diese Datei herunterladen. Namen, IEEE- und Netzadressen, Bereiche, Hostnamen und Zugangsdaten werden ersetzt oder weggelassen; Bewegungs-, Anwesenheits- und Schaltzeiten standardmäßig auch. Gerätemodelle, Netzaufbau und zeitliche Muster können trotzdem Rückschlüsse erlauben, deshalb die Datei vor der Weitergabe durchsehen.
4. **Issue anlegen** unter https://github.com/pascalschmiederer/AZD/issues, beschreiben, was du erwartet hast und was passiert ist, und die Datei anhängen.

## Bekannte Einschränkungen

AZD ist eine Beta. Manches taucht in der Oberfläche auf, hängt aber vom Coordinator ab oder konnte noch nicht an echter Hardware geprüft werden. Welche Werte deine Umgebung liefert, steht unter **Einstellungen → Info** als Fähigkeiten je Instanz.

- **Geprüfte Hardware:** Bisher lief AZD an echter Hardware nur mit einem Z-Stack-Coordinator mit ZeroStack-Firmware (Home Assistant 2026.12, Zigbee2MQTT 2.14). Alles andere ist nur durch automatische Tests abgedeckt. Bei Z-Stack erscheinen letzter Router und Hop-Zahl nur, wenn die Firmware sie mitschickt.
- **EmberZNet (z. B. Sonoff ZBDongle-E, SkyConnect):** Vom Sammler unterstützt (RSSI je Nachricht, Sendestatus, Fehler der seriellen Verbindung), aber nur gegen den Ember-Code von Zigbee2MQTT (zigbee-herdsman) getestet, nicht mit einem echten Ember-Coordinator. EmberZNet meldet keinen letzten Router und keine Hop-Zahl; „Weg zum Coordinator“ und „Router“ zeigen diese Teile deshalb als „nicht unterstützt“. Die Reihenfolge der Relais in Routen, die ein Ember-Coordinator meldet, ist nach der Zigbee-Spezifikation angenommen und nicht bestätigt. Der Diagnose-Export enthält die Ember-eigenen Ereignisse noch nicht.
- **Andere Adapter (deCONZ, ZiGate, ZBOSS, …):** Nur Antwortzeiten und LQI. Weg, Router-Nutzung, Sendestatus und RSSI erscheinen als „nicht unterstützt“. Nicht an Hardware getestet.
- **Geräte ohne abrufbaren Wert (z. B. reine Repeater):** Geräte- und Router-Test erreichen sie mit einer Grundabfrage der Zigbee-Version, derselben Prüfung, die Zigbee2MQTT für die Verfügbarkeit nutzt. Die Antwort sieht AZD nur über den Sammler, daher lassen sich diese Geräte nur mit installiertem Sammler testen. Noch nicht an echter Hardware ausprobiert.
- **ZeroStack-Telemetrie:** Zähler verworfener Duplikate brauchen ZeroStack-Firmware 1.1 oder neuer.
- **Funkanalyse (Energy Scan):** Nur mit Z-Stack-Coordinatoren und nur mit dem Zigbee2MQTT-Add-on unter dem Home-Assistant-Supervisor (Home Assistant OS oder Supervised). Zigbee2MQTT stoppt während eines Scans etwa 30 s. Einmal an einer echten Installation ausprobiert; bei einem per USB angeschlossenen Coordinator kann AZD den Stick unter Home Assistant OS meist nicht öffnen, dieser Fall ist ungetestet.

Einzelheiten je Adapter: [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.md).

## Mehr dazu

- [Alle Funktionen im Einzelnen](docs/FUNKTIONEN.de.md)
- [Installation und Einrichtung](docs/INSTALLATION_HA.md)
- [Sammler von Hand installieren](docs/SAMMLER_INSTALLATION.md)
- [Wechsel von `z2m_ha`](docs/MIGRATION_ALTPROJEKT.md)

## Danksagung

- **[z2m_ha](https://github.com/nphil/z2m_ha)** von Nitin Philip (MIT). AZD ist ein Neubau dieser Integration. Der Austausch des Sammlers mit ZeroStack-Coordinatoren und die Schwellen der ZeroStack-Hinweise sind daraus abgeleitet.
- **[ZeroStack](https://github.com/smlight-tech/zerostack)** von SMLIGHT (Apache-2.0). Die Erklärungen der Statuscodes und Fehlerbilder des Coordinators beruhen auf seinem Diagnosekatalog, und die optionale Coordinator-Telemetrie nutzt die Erweiterungen der ZeroStack-Firmware. AZD enthält keine ZeroStack-Firmware.

## Lizenz

MIT, siehe [LICENSE](LICENSE). AZD ist ein Neubau der Integration `z2m_ha` (MIT, © 2026 Nitin Philip). Hinweise zu Fremdkomponenten: [NOTICE](NOTICE). Für Entwickler: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).
