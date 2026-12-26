# Advanced Zigbee Diagnostics (AZD)

[![Validate](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/validate.yml) [![Tests](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml/badge.svg)](https://github.com/pascalschmiederer/AZD/actions/workflows/tests.yml) [![Marketplace: custom repository](https://img.shields.io/badge/Marketplace-custom_repository-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/) [![Downloads](https://img.shields.io/github/downloads/pascalschmiederer/AZD/total)](https://github.com/pascalschmiederer/AZD/releases)

[English](README.md) | **Deutsch**

**Wissen, was im Zigbee-Netz los ist.** AZD ist eine Integration für Home Assistant, die mit Zigbee2MQTT und experimentell auch mit ZHA arbeitet. Sie zeigt, welche Geräte wirklich Probleme haben, warum, und ob die Ursache beim Gerät, bei einem Router oder beim Coordinator liegt. Statt einer Flut von Warnungen gibt es eine klare Bewertung mit dem Grund in einem Satz.

Warum es AZD gibt: [Die Idee dahinter](docs/WARUM_AZD.de.md).

![Übersicht](docs/bilder/uebersicht-de.png)

## Auf einen Blick

- **Route zum Coordinator:** Für jedes Gerät die ganze Route über Parent und Router bis zum Coordinator, mit Signalstärke an jedem Abschnitt (LQI, mit ZeroStack auch RSSI) und der Herkunft jeder Angabe. Dazu der Verlauf: welche Routen das Gerät im Zeitraum genommen hat, wie oft es gewechselt hat, wie lange eine Route hielt und ob der Last Hop am Coordinator zur gespeicherten Route passt.
- **Übersicht:** Auf einen Blick, ob alles läuft, welche Geräte Ärger machen und seit wann das Netz ruhig ist („Stabil seit“). Dazu Antwortzeiten, Anfragen ohne Antwort und der Zustand von MQTT, Zigbee2MQTT und Coordinator.
- **Diagnose je Gerät:** Kritisch, Warnung, Beobachten oder unauffällig, immer mit Grund, etwa „Antwortet nicht · 9 von 12 ohne Antwort“. Die Grenzwerte dazu stehen unter „Details und Grenzwerte“. Batteriegeräte, schlafende Geräte und Steckdosen werden nach eigenen Profilen bewertet. Lampen hinter einem Wandschalter bekommen das Profil „Lampe am Wandschalter“ und gelten ohne Strom dann nicht als Störung.
- **Router und Engpässe:** Über welche Router die Geräte senden, welche Router zu viele Geräte tragen und welche Geräte an einem einzigen Router hängen.
- **Performance:** Wie schnell jedes Gerät über welchen Rückweg antwortet, dazu Antwortzeiten nach Hops, vor und nach Routenwechseln. Bis zu 14 Tage zurück, rein aus vorhandenen Daten; der Vergleich nach Rückweg braucht einen Z-Stack-Coordinator.
- **Netzwerkkarte:** Eine bewegliche Karte mit Coordinator, Routern und End Devices, beobachteten Routen, schwachen Verbindungen und früheren Routen.
- **Funkanalyse:** Energy Scan aller 16 Zigbee-Kanäle mit WLAN-Überlappung und gespeicherten Messungen zum Vergleichen.
- **Tests auf Knopfdruck:** Ein Gerät, alle Router oder ein Batteriegerät beim Aufwachen gezielt abfragen, mit Antwortzeit und Fehlercode.
- **Home Assistant:** Diagnose-Entitäten, auch dazu, welche Geräte online, offline oder verschwunden sind, Aktionen für Automationen, Ereignisse, Einträge im Logbuch und zusammengefasste Benachrichtigungen mit Ruhezeiten.
- **Mit ZHA (experimentell):** Geräte, Ausfälle, Signalwerte, Netzwerkkarte und Verlauf eines ZHA-Netzes, nur lesend. [Was geht und was nicht](docs/ZHA.de.md).
- **Export und Mitschnitt:** Ein pseudonymisierter Export der Diagnosedaten für eine Fehlermeldung oder als Testdatensatz, mit Vorschau vor dem Herunterladen. Ein Mitschnitt hält alles fest, was in einem Zeitraum passiert, damit sich ein Fehler später genau so abspielen lässt, wie er passiert ist.
- **Auf dem Handy:** Eine eigene Ansicht mit einer Leiste unten; alle weiteren Seiten liegen hinter „Mehr“.

AZD sendet im Normalbetrieb nichts ins Zigbee-Netz. Tests und Scans laufen nur, wenn du sie startest. Messwerte deiner Sensoren speichert AZD nicht.

## Bilder

### Route zum Coordinator

Die ganze Route eines Geräts mit Signal je Abschnitt, dazu ihr Verlauf mit Wechseln und Abweichungen.

![Route zum Coordinator](docs/bilder/weg-de.png)

### Diagnose

Alle Geräte nach Handlungsbedarf sortiert, mit dem Grund in einer Zeile.

![Diagnose](docs/bilder/diagnose-de.png)

### Gerät

Bewertung, Kennzahlen und Antwortzeiten eines Geräts im gewählten Zeitraum.

![Gerät](docs/bilder/geraet-de.png)

### Router

Nutzung, Engpässe und Abhängigkeiten. Bei Coordinatoren mit ZeroStack steht der RSSI neben dem LQI.

![Router](docs/bilder/router-de.png)

### Performance

Welcher Rückweg wie schnell antwortet, je Gerät, nach Hops und nach Last Hop.

![Performance](docs/bilder/performance-de.png)

### Netzwerkkarte

Coordinator, Router und End Devices mit ihren Verbindungen. Ein Gerät antippen zeigt Details und die Route.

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

- Home Assistant 2026.11 oder neuer (getestet mit 2026.11 und 2026.12); der Marketplace ist eingebaut
- Eines von beiden:
  - **Zigbee2MQTT** 2.x am selben MQTT-Broker wie die MQTT-Integration von Home Assistant
  - **ZHA** (experimentell, weniger Funktionen, ohne MQTT); siehe [Mit ZHA](#mit-zha)
- Nur für den Sammler: externe Erweiterungen in Zigbee2MQTT erlaubt (`advanced.enable_external_js: true`). Bei Neuinstallationen ab Zigbee2MQTT 2.11.0 ist das standardmäßig aus. Die Basisdiagnose (Antwortzeiten, LQI, Verfügbarkeit) läuft auch ohne.
- Eine frische Sicherung von Home Assistant und, falls du es nutzt, Zigbee2MQTT. Die Installation des Sammlers ändert ein laufendes Zigbee2MQTT.

### 1. Installieren

[![AZD im Marketplace deines Home Assistant öffnen](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=pascalschmiederer&repository=AZD&category=integration)

Der Knopf öffnet AZD im Marketplace deines eigenen Home Assistant (über my.home-assistant.io). Das Hinzufügen des benutzerdefinierten Repositorys bestätigen, **Installieren** wählen, Home Assistant neu starten und mit Schritt 2 weitermachen. Oder von Hand:

1. **Einstellungen → Marketplace** öffnen, **Über Link hinzufügen** wählen und `https://github.com/pascalschmiederer/AZD` eintragen. Wird nach dem Typ gefragt, **Integration** wählen.
2. Auf der Seite von **Advanced Zigbee Diagnostics** **Installieren** wählen.
3. Home Assistant neu starten.

Beim ersten Mal zeigt der Marketplace einen Hinweis zu den Risiken von Community-Inhalten, den du bestätigen musst. Für benutzerdefinierte Repositorys braucht er außerdem eine Verbindung zu einem GitHub-Konto (**GitHub verbinden**); danach den Knopf oben noch einmal drücken.

Der Marketplace installiert das neueste Release und dessen `azd.zip`. Der Repository-Stand selbst ist nicht installierbar: Bietet der Marketplace einen Commit (z. B. „Version 8dc7f41“) statt einer Versionsnummer an, diesen nicht installieren, sondern auf der Seite von AZD **⋮ → Vorabversionen einschließen** wählen.

Ohne Marketplace: `azd.zip` aus den [Releases](https://github.com/pascalschmiederer/AZD/releases) nach `config/custom_components/azd/` entpacken und neu starten.

### 2. Einrichten

**Einstellungen → Geräte & Dienste → Integration hinzufügen → Advanced Zigbee Diagnostics.** Nutzt du ZHA, wählst du zuerst das Netz: Zigbee2MQTT oder **ZHA (experimentell)**. AZD findet deine Zigbee2MQTT-Instanzen selbst und nutzt die MQTT-Verbindung von Home Assistant, ohne eigene Anmeldung. Läuft Home Assistant von SD-Karte oder USB-Stick, fragt AZD, wie lange Rohdaten bleiben sollen; dort sind 24 Stunden eine gute Wahl.

### 3. Sammler installieren (nur Zigbee2MQTT)

**Zigbee Diagnostics** in der Seitenleiste öffnen. Die Übersicht zeigt „Sammler nicht installiert“; auf **Sammler installieren** klicken und bestätigen. Fertig ist es, wenn die Karte **Bestätigt** zeigt. Ohne Sammler gibt es nur Antwortzeiten und LQI, keine Routen und keinen Last Hop. Klappt es nicht, nennt AZD den Grund; siehe [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.de.md).

### 4. Einen Tag Zeit lassen

Direkt nach dem Start zeigen viele Geräte **Zu wenig Daten**. Für eine Bewertung braucht es mindestens 5 Messungen je Gerät, Batteriegeräte, die selten melden, brauchen länger. Nach etwa einem Tag ist das Bild verlässlich. Vorschläge für Grenzwerte brauchen 7 Tage Verlauf.

### 5. Erster Blick

- **Einstellungen → Info:** welche Werte dein Coordinator und der Sammler liefern.
- **Übersicht:** Ist etwas kritisch oder offline?
- **Diagnose:** die Geräte, um die du dich kümmern solltest, jeweils mit Grund.
- **Ein Gerät → Route zum Coordinator:** wie es den Coordinator erreicht und wo das Signal schwach ist.

### Mit ZHA

ZHA gibt weniger Diagnosedaten her als Zigbee2MQTT, und die Unterstützung ist neu. AZD liest nur mit: Es ändert nichts an ZHA und sendet nichts ins Netz.

1. Beim Hinzufügen der Integration **ZHA (experimentell)** wählen.
2. Die **erweiterte ZHA-Diagnose** einschalten, wenn du mehr als Geräte und Verfügbarkeit willst. Sie bringt Signalwerte, Netzwerkkarte, Parent und Verlauf, nutzt aber interne Funktionen von ZHA, die sich mit jeder Version von Home Assistant ändern können. Sie ist aus, bis du dich entscheidest.
3. Den Sammler überspringen; bei ZHA gibt es keinen. Der Netzwerkkarte ein paar Stunden Zeit lassen: ZHA liest die Tabellen selbst, etwa alle vier Stunden.

| | Zigbee2MQTT | ZHA |
| --- | --- | --- |
| Bewertung, Ausfälle, Ereignisse, Entitäten, Benachrichtigungen | ja | ja, ohne Antwortzeiten |
| Signalwerte, Netzwerkkarte, Parent, Verlauf | ja | mit der erweiterten Diagnose |
| Routen und genutzte Router | je nach Coordinator | je nach Coordinator, mit der erweiterten Diagnose |
| Antwortzeiten, Retries, Seite „Performance“ | ja | nein |
| Tests, Kartenscan, Energy Scan | ja | nein |
| Export und Mitschnitt | ja | ja, ohne Replay |

Ist deine ZHA-Version mit AZD noch nicht geprüft oder kann AZD einen Teil nicht mehr lesen, steht das auf der Übersicht. Alles Weitere: [AZD mit ZHA](docs/ZHA.de.md).

### Optional: Energy Scan einrichten

Der Energy Scan misst, wie stark die 16 Zigbee-Kanäle belegt sind, etwa durch WLAN. Dafür muss AZD Zigbee2MQTT für etwa 30 Sekunden stoppen und danach wieder starten. Ohne Einrichtung ist der Scan einfach aus, alles andere läuft weiter. Geht nur mit Zigbee2MQTT und einem Z-Stack-Coordinator.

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
- Updates kommen über den Marketplace und stehen unter **Einstellungen → Updates**. Läuft danach ein anderer Sammler als der mitgelieferte, bietet die Übersicht die Aktualisierung an; auf Wunsch aktualisiert AZD ihn selbst (Einstellungen → Sammler).
- Sichern, Aktualisieren, Entfernen und alle Einstellungen: [docs/INSTALLATION_HA.md](docs/INSTALLATION_HA.de.md).

## Datenschutz

Alles läuft lokal in deinem Home Assistant. AZD hat keine Telemetrie, keinen Cloud-Dienst und kein Konto und baut keine Verbindung zu Servern im Internet auf: keine Nutzungsstatistik, keine Update-Abfrage, keine nachgeladenen Schriften oder Skripte. AZD spricht nur mit deinem eigenen MQTT-Broker und Zigbee2MQTT, liest ZHA innerhalb von Home Assistant, falls du es hinzufügst, und, für den optionalen Energy Scan, mit dem Supervisor von Home Assistant oder deinem Coordinator im eigenen Netz. Alle Daten bleiben in `/config/azd/` und im Speicher von Home Assistant. Ein Export entsteht nur, wenn du ihn anstößt, und du entscheidest, ob du ihn weitergibst. Entfernst du den letzten AZD-Eintrag, bleiben die Daten erhalten; ein Hinweis unter **Einstellungen → Reparaturen** bietet an, sie zu löschen, und zeigt vorher Größe und Inhalt (Standard ist Behalten). Entfernst du einen von mehreren Einträgen, gilt dasselbe nur für die Daten dieser Instanz. Installation und Updates über den Marketplace laden AZD von GitHub; das macht der Marketplace, nicht AZD.

## Fehler melden

Bewertet AZD etwas falsch oder zeigt einen Fehler, hilft ein pseudonymisierter Export am meisten. Beide Werkzeuge liegen unter **Einstellungen → Export und Mitschnitt**.

1. **Mitschnitt starten** (1 bis 168 Stunden, Standard 24), bevor oder sobald das Problem auftritt. AZD behält dann alle Rohdaten dieses Zeitraums, bis du sie exportiert oder freigegeben hast (höchstens 7 Tage).
2. **Export erstellen** mit der Quelle **Mitschnitt**. Nur dieser Export enthält die Rohnachrichten von Zigbee2MQTT und dem Sammler, sodass sich der Fehler Schritt für Schritt abspielen lässt. Ein Export der **gespeicherten Daten** enthält Messwerte und Statistik, ein Abspielen baut daraus aber nur die Geräte auf, nicht die Bewertungen.
3. **Vorschau prüfen** und genau diese Datei herunterladen. Namen, IEEE- und Netzadressen, Bereiche, Hostnamen und Zugangsdaten werden ersetzt oder weggelassen; Bewegungs-, Anwesenheits- und Schaltzeiten standardmäßig auch. Gerätebestand (Modelle und Anzahl), Netzaufbau und zeitliche Muster können trotzdem Rückschlüsse erlauben, deshalb die Datei vor der Weitergabe durchsehen.
4. **Issue anlegen** unter https://github.com/pascalschmiederer/AZD/issues, beschreiben, was du erwartet hast und was passiert ist, und die Datei anhängen.

## Bekannte Einschränkungen

AZD ist eine Beta. Manches taucht in der Oberfläche auf, hängt aber vom Coordinator ab oder konnte noch nicht an echter Hardware geprüft werden. Welche Werte deine Umgebung liefert, steht unter **Einstellungen → Info** als Fähigkeiten je Instanz.

- **ZHA ist experimentell:** Geprüft mit dem echten ZHA-Code auf einem nachgebildeten Coordinator, noch nicht an einem echten ZHA-Netz. Antwortzeiten, Retries, Tests und Energy Scan gibt es nicht. Die erweiterte Diagnose stützt sich auf interne Funktionen von ZHA, die sich mit jeder Version von Home Assistant ändern können. Siehe [AZD mit ZHA](docs/ZHA.de.md).
- **Geprüfte Hardware:** Bisher lief AZD an echter Hardware nur mit einem Z-Stack-Coordinator mit ZeroStack-Firmware (Home Assistant 2026.12, Zigbee2MQTT 2.14). Alles andere ist nur durch automatische Tests abgedeckt. Bei Z-Stack erscheinen Last Hop und Hop-Zahl nur, wenn die Firmware sie mitschickt.
- **EmberZNet (z. B. Sonoff ZBDongle-E, SkyConnect):** Vom Sammler unterstützt (RSSI je Nachricht, Sendestatus, Fehler der seriellen Verbindung), aber nur gegen den Ember-Code von Zigbee2MQTT (zigbee-herdsman) getestet, nicht mit einem echten Ember-Coordinator. EmberZNet meldet keinen Last Hop und keine Hop-Zahl; „Route zum Coordinator“ und „Router“ zeigen diese Teile deshalb als „nicht unterstützt“, und auf der Seite „Performance“ fehlt der Vergleich nach Rückweg. Die Reihenfolge der Router in Routen, die ein Ember-Coordinator meldet, ist nach der Zigbee-Spezifikation angenommen und nicht bestätigt. Der Diagnose-Export enthält die Ember-eigenen Ereignisse noch nicht.
- **Andere Adapter (deCONZ, ZiGate, ZBOSS, …):** Nur Antwortzeiten und LQI. Route, Router-Nutzung, Sendestatus und RSSI erscheinen als „nicht unterstützt“. Nicht an Hardware getestet.
- **Geräte ohne abrufbaren Wert (z. B. reine Repeater):** Geräte- und Router-Test erreichen sie mit einer Grundabfrage der Zigbee-Version, derselben Prüfung, die Zigbee2MQTT für die Verfügbarkeit nutzt. Die Antwort sieht AZD nur über den Sammler, daher lassen sich diese Geräte nur mit installiertem Sammler testen. Der bisherige Weg über Zigbee2MQTT (jetzt der Fallback) ist an einem echten Repeater mit Z-Stack-Coordinator bestätigt; der neue Abfragekanal des Sammlers ist bisher nur gegen ein nachgebautes Zigbee2MQTT geprüft, nicht auf echter Hardware.
- **ZeroStack-Telemetrie:** Zähler verworfener Duplikate brauchen ZeroStack-Firmware 1.1 oder neuer.
- **Funkanalyse (Energy Scan):** Nur mit Z-Stack-Coordinatoren und nur mit dem Zigbee2MQTT-Add-on unter dem Home-Assistant-Supervisor (Home Assistant OS oder Supervised). Zigbee2MQTT stoppt während eines Scans etwa 30 s. Einmal an einer echten Installation ausprobiert; bei einem per USB angeschlossenen Coordinator kann AZD den Stick unter Home Assistant OS meist nicht öffnen, dieser Fall ist ungetestet.

Was je Adapter und Funktion auf Hardware geprüft, nur gegen den Quellcode geprüft oder nicht unterstützt ist, mit Versionen und Datum: [Kompatibilitätsliste](docs/KOMPATIBILITAET.de.md). Einzelheiten je Adapter: [docs/SAMMLER_INSTALLATION.md](docs/SAMMLER_INSTALLATION.de.md).

## Mehr dazu

- [Warum ich AZD entwickelt habe](docs/WARUM_AZD.de.md)
- [Alle Funktionen im Einzelnen](docs/FUNKTIONEN.de.md)
- [Installation und Einrichtung](docs/INSTALLATION_HA.de.md)
- [AZD mit ZHA](docs/ZHA.de.md)
- [Sammler von Hand installieren](docs/SAMMLER_INSTALLATION.de.md)
- [Wechsel von `z2m_ha`](docs/MIGRATION_ALTPROJEKT.de.md)

## Danksagung

- **[z2m_ha](https://github.com/nphil/z2m_ha)** von Nitin Philip (MIT). AZD ist ein Neubau dieser Integration. Der Austausch des Sammlers mit ZeroStack-Coordinatoren und die Schwellen der ZeroStack-Hinweise sind daraus abgeleitet.
- **[ZeroStack](https://github.com/smlight-tech/zerostack)** von SMLIGHT (Apache-2.0). Die Erklärungen der Statuscodes und Fehlerbilder des Coordinators beruhen auf seinem Diagnosekatalog, und die optionale Coordinator-Telemetrie nutzt die Erweiterungen der ZeroStack-Firmware. AZD enthält keine ZeroStack-Firmware.

## Lizenz

MIT, siehe [LICENSE](LICENSE). AZD ist ein Neubau der Integration `z2m_ha` (MIT, © 2026 Nitin Philip). Hinweise zu Fremdkomponenten: [NOTICE](NOTICE). Für Entwickler: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.de.md).
