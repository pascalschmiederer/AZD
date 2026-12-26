# Kompatibilität mit Coordinator-Adaptern

[English](KOMPATIBILITAET.md) | **Deutsch**

**Was:** Welche Funktion von AZD mit welchem Coordinator-Adapter und welcher Installationsart von Zigbee2MQTT und MQTT läuft und wie gut das belegt ist.
**Warum:** Was AZD messen kann, hängt vom Adapter ab. Auf echter Hardware geprüft ist bisher nur ein Z-Stack-Coordinator mit ZeroStack-Firmware; alles andere ist gegen den Quellcode von Zigbee2MQTT und zigbee-herdsman geprüft oder gar nicht unterstützt.

Die Tabellen auf dieser Seite gelten für Zigbee2MQTT. ZHA wird experimentell und mit weniger Funktionen unterstützt: [ZHA.de.md](ZHA.de.md).

## Stand je Eintrag

- **auf Hardware geprüft:** an einem echten Coordinator in einer echten Installation ausprobiert (Version und Datum in der Tabelle).
- **nur gegen Quellcode geprüft:** automatische Tests gegen den Code von Zigbee2MQTT bzw. zigbee-herdsman (zum Teil gegen dessen echte Adapterklassen ohne Funk), nicht an einem echten Coordinator dieses Typs.
- **nicht unterstützt:** der Adapter liefert die Angabe nicht. AZD zeigt „nicht unterstützt“.

Welche Werte eine Installation tatsächlich liefert, meldet der Sammler als Fähigkeiten; AZD zeigt sie unter **Einstellungen → Info** je Instanz. Einzelheiten zu den Fähigkeiten: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.de.md).

## Geprüfte Versionen

| Adapter | Stand | Firmware | Zigbee2MQTT / zigbee-herdsman | Home Assistant | Datum |
| --- | --- | --- | --- | --- | --- |
| Z-Stack mit ZeroStack | auf Hardware geprüft | ZeroStack, Release 1.0.4 | Zigbee2MQTT 2.14.4 | 2026.12.3 | 2026-12-22 bis 2026-12-24 |
| Z-Stack (TI-Firmware ohne ZeroStack) | nur gegen Quellcode geprüft | – | `ZStackAdapter` aus zigbee-herdsman 11.4.2 | – | – |
| EmberZNet | nur gegen Quellcode geprüft | – | `EmberAdapter` aus zigbee-herdsman 11.3.0 und 11.4.2 | – | – |
| deCONZ, ZiGate, ZBOSS, andere | nur gegen Quellcode geprüft | – | Schnittstellen von Zigbee2MQTT 2.14 | – | – |

## Funktionen je Adapter

Kurzzeichen: **HW** = auf Hardware geprüft, **QC** = nur gegen Quellcode geprüft, **–** = nicht unterstützt. Die Zahlen verweisen auf die Anmerkungen darunter.

| Funktion | Z-Stack mit ZeroStack | Z-Stack | EmberZNet | deCONZ | ZiGate | ZBOSS | andere |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Antwortzeit | HW | QC | QC | QC | QC | QC | QC |
| LQI | HW | QC | QC | QC (1) | QC (1) | QC (1) | QC (1) |
| RSSI | HW (2) | – | QC | – | – | – | – |
| Route Records | HW (3) | QC | QC (4) | – | – | – | – |
| Last Hop und Hops | QC (5) | – (5) | – | – | – | – | – |
| Performance: Vergleich nach Rückweg | QC (14) | QC (14) | – | – | – | – | – |
| Sendestatus | QC | QC | QC (6) | – | – | – | – |
| Wiederholungen | HW (7) | QC (7) | – | – | – | – | – |
| Gerätetest und Router-Test | HW (8) | QC | QC | QC | QC | QC | QC |
| Netzwerkkarte | HW (9) | QC | QC | QC | QC | QC | QC |
| Energy Scan | HW (10) | QC (10) | – | – | – | – | – |
| Neustart- und Fehlererkennung | QC (11) | QC (11) | QC (12) | QC (13) | QC (13) | QC (13) | QC (13) |

Anmerkungen:

1. Nur aus den Gerätenachrichten von Zigbee2MQTT. Ohne Nummerierung der Reports gibt es keine Lückenzählung (`sequence` nicht unterstützt) und keine Verarbeitungszeit in Zigbee2MQTT.
2. Nur „eingeschränkt“: der RSSI des letzten Funkrahmens je Gerät aus der Gerätetabelle des Coordinators, solange die ZeroStack-Telemetrie eingeschaltet ist (Einstellungen → System). Am Broker mitgelesen am 2026-12-24. Ohne Telemetrie: nicht unterstützt.
3. Die Reihenfolge der Relais ist an der echten Firmware belegt (Aufnahme vom 2026-12-22: Relais 0 war in allen Fällen der Parent).
4. Mit LQI und RSSI des letzten Hops. Die Reihenfolge der Relais ist aus der Zigbee-Spezifikation angenommen, nicht an Hardware belegt.
5. Aus den empfangenen Frames nur, wenn die Firmware letzten Hop und Radius anhängt; ohne das zeigen „Route zum Coordinator“ und „Router“ diese Teile als „nicht unterstützt“, die Router-Nutzung bleibt unbekannt. Unabhängig davon nennt die ZeroStack-Gerätetabelle den letzten Router je Gerät (an Hardware am 2026-12-24 gesehen).
6. EmberZNet-Status (`messageSent`, Wertebereich `SLStatus`), nie mit Z-Stack-Codes vermischt.
7. Z-Stack: Sendeversuche je Anfrage aus zigbee-herdsman (QC). ZeroStack zusätzlich: MAC- und APS-Wiederholungen beim ersten Funksprung aus der Telemetrie (HW, 2026-12-24). EmberZNet wiederholt im Coordinator und meldet keine Wiederholungen je Anfrage.
8. Gerätetest an einem Repeater ohne abrufbaren Wert über die Grundabfrage (`zclVersion`) bestätigt am 2026-12-24; der Router-Test lief im ersten Realtest am 2026-12-23. Die Abfragen laufen über Zigbee2MQTT und hängen nicht vom Adapter ab; die Grundabfrage braucht den Sammler.
9. Kartenscan über Zigbee2MQTT im Realtest am 2026-12-23 benutzt, auch mit Abbruch. Der Scan läuft über Zigbee2MQTT und hängt nicht vom Adapter ab.
10. Nur Z-Stack, nur mit dem Zigbee2MQTT-Add-on unter dem Home-Assistant-Supervisor. Einmal an einer echten Installation ausprobiert (Datum nicht festgehalten). Mit einem per USB angeschlossenen Coordinator ungetestet.
11. Neustart des Coordinators mit Grund (`SYS_RESET_IND`), verworfene Rahmen im Datenstrom und Hänger des Coordinators; nur gegen nach der MT-Spezifikation gebaute Beispiele geprüft.
12. Kein Neustart-Grund (`coordinator_reset` nicht unterstützt); stattdessen Ausfall der seriellen Verbindung (`ncp_errors`), ASH-Fehlerzähler und Stack-Status.
13. Nur Neustarts von Zigbee2MQTT (`bridge/state`, neuer Sammler-Lauf) und Hänger aus Antworten und Frame-Rate; kein Neustart-Grund des Coordinators.
14. Nur, wenn die Firmware den Last Hop anhängt (siehe 5). Mit einem Mitschnitt einer echten Installation mit Z-Stack und ZeroStack nachgerechnet (2026-12-24, 652 von 653 Antworten zugeordnet), die Seite selbst noch nicht im laufenden Betrieb geprüft.

## Installationsarten

AZD spricht Zigbee2MQTT nur über die MQTT-Integration von Home Assistant an. Wie Zigbee2MQTT läuft (Add-on, Docker, anderer Rechner), ändert daran nichts; abhängig vom Supervisor sind nur die Funktionen in der zweiten Tabelle.

**CT** = im Container geprüft am 2026-12-24: echtes Zigbee2MQTT 2.14.4 und mosquitto 2 in eigenen Docker-Netzen, nur der Funkadapter ersetzt (keine Geräte), Home Assistant 2026.11 im Test-Harness mit echter MQTT-Integration (`scripts/extern-mqtt-pruefen.sh`, `scripts/sammler-installation-pruefen.sh`).

| Funktion | Zigbee2MQTT in Docker oder auf anderem Rechner, Broker von Home Assistant | Zigbee2MQTT an einem zweiten Broker |
| --- | --- | --- |
| Erkennung über `bridge/info` (Vorschlag unter „Entdeckt“ und Schritt „Automatisch“) | CT | CT (1) |
| Manuelle Einrichtung mit eigenem, auch mehrstufigem Basistopic (z. B. `haus/zigbee`); ein Basistopic ohne Antwort wird nachgefragt | CT | CT (1) |
| Mehrere Instanzen nebeneinander, je mit eigenem Zustand | CT (2) | CT (1) |
| Sammler aus der Oberfläche installieren und entfernen | CT | CT (1) |
| Sammler von Hand in `external_extensions`, Zigbee2MQTT als Benutzer 1000:1000 mit eingebundenem Datenordner | CT (3) | – |
| Fehlende Schreibrechte in `external_extensions`: AZD zeigt „Fehlgeschlagen“ mit dem Text von Zigbee2MQTT (`EACCES`) | CT (3) | – |

Ohne Supervisor (Home Assistant Container oder Core) zeigt AZD jede Funktion, die ihn braucht, als nicht unterstützt; alles andere läuft weiter (Test `tests/ha/test_energy_scan.py`, ohne `hassio`):

| Funktion mit Supervisor | Ohne Supervisor |
| --- | --- |
| Erkennung des Zigbee2MQTT-Add-ons (Fähigkeit „Verwaltung von Zigbee2MQTT“) | „nicht unterstützt: kein Home Assistant Supervisor“ |
| Energy Scan (einziger Weg: Add-on über den Supervisor anhalten und starten) | „Energy Scan nicht unterstützt“ mit Grund; Systemstatus „Management-Schnittstelle: nicht unterstützt“; Start wird abgelehnt |
| Verschleiß des Datenträgers (nur Home Assistant OS) | „keine Angabe (nur Home Assistant OS mit Supervisor meldet ihn)“ |

Anmerkungen:

1. Home Assistant hat genau einen Broker: Die MQTT-Integration lässt nur einen Eintrag zu, und AZD nutzt deren Verbindung ohne eigene Zugangsdaten. Zigbee2MQTT an einem zweiten Broker erreicht AZD deshalb nur, wenn dieser Broker die Themen der Instanz in beide Richtungen an den Broker von Home Assistant weiterreicht, bei mosquitto z. B. `connection …`, `address …`, `topic <basistopic>/# both 0`. Geprüft über eine solche Bridge; ohne Bridge sieht AZD die Instanz nicht. Basistopics müssen über alle verbundenen Broker eindeutig sein.
2. Geprüft mit zwei Zigbee2MQTT an einem Broker (`zigbee2mqtt`, `haus/zigbee`) und einem dritten über die Bridge; die Sammler-Installation an einer Instanz lässt die andere unberührt.
3. Einmal von Hand geprüft (Zigbee2MQTT 2.14.4 im Container als Benutzer 1000:1000, Datenordner vom Host eingebunden): Die kopierte Datei lädt beim Start, die Installation aus AZD schreibt dorthin; mit schreibgeschütztem `external_extensions` lehnt Zigbee2MQTT mit `EACCES` ab. Nicht Teil der wiederholbaren Skripte.

## Was „nicht unterstützt“ bedeutet

Ein Wert, den der Adapter nicht liefert, ist nie 0, nie „in Ordnung“ und nie ein Fehler:

- Kennzahlen (Wiederholungen, RSSI, Hops, Report-Lücken) stehen auf „nicht unterstützt“ ohne Zahl; Entitäten in Home Assistant sind „unbekannt“ mit Grund.
- Die Bewertung lässt das betroffene Merkmal aus („nicht bewertbar“). Fehlen die Hop-Angaben, kann ein schwaches Signal das eines Relais sein: Es erscheint nur als vermuteter Hinweis und macht das Gerät nicht auffällig.
- Ohne letzten Hop ist die Router-Nutzung „nicht unterstützt“; kein Router wird als „ohne Verkehr“ oder „0 Nutzungen“ gezeigt.
- Daraus entstehen keine Infrastrukturereignisse und keine Benachrichtigungen.

Abgesichert ist das mit einem Replay je Adapterprofil (Z-Stack mit und ohne ZeroStack, EmberZNet, andere) in `tests/core/test_adapter_capabilities.py`: Mit weniger Daten wird kein Gerät schlechter bewertet als mit allen Daten.

## Mithelfen

Wer AZD mit einem anderen Coordinator betreibt, kann helfen, die Liste zu füllen: Fähigkeiten unter Einstellungen → Info, Firmware und Zigbee2MQTT-Version und was auffällt, am besten mit einem Diagnose-Export (siehe [README, „Fehler melden“](../README.de.md#fehler-melden)).
