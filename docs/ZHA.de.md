# AZD mit ZHA

[English](ZHA.md) | **Deutsch**

**Was:** Wie AZD ein Netz der Integration „Zigbee Home Automation“ (ZHA) diagnostiziert, was es dort zeigt und was nicht.
**Warum:** ZHA gibt weniger Diagnosedaten her als Zigbee2MQTT. Hier steht, womit du rechnen kannst.

**Stand: experimentell.** Der ZHA-Teil ist mit dem echten ZHA-Code auf einem nachgebildeten Coordinator und mit erfundenen Netzen geprüft, noch nicht an einem echten ZHA-Netz. Rückmeldungen helfen: [Fehler melden](../README.de.md#fehler-melden).

## Grundsatz: nur lesen

AZD ändert nichts an ZHA, sendet nichts ins Zigbee-Netz und startet keine Scans. Den Netzwerkschlüssel, Link Keys und Backups von ZHA liest AZD nicht.

## Einrichten

1. AZD [installieren](INSTALLATION_HA.de.md#installation). MQTT brauchst du für ZHA nicht.
2. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Advanced Zigbee Diagnostics** und **ZHA (experimentell)** wählen. Zigbee2MQTT-Netze lassen sich zusätzlich hinzufügen; jedes Netz bekommt einen eigenen Eintrag.
3. Entscheiden, ob AZD die **erweiterte ZHA-Diagnose** nutzen soll. Sie ist aus, bis du sie einschaltest.

Ändern lässt sich das später: **Einstellungen → Geräte & Dienste → Advanced Zigbee Diagnostics → Zahnrad (Konfigurieren) → ZHA-Diagnose**.

### Mit oder ohne erweiterte Diagnose

| | Ohne | Mit |
| --- | --- | --- |
| Quelle | Geräte- und Entitätsverwaltung von Home Assistant | dazu interne Funktionen von ZHA |
| Geräte, Verfügbarkeit, Ausfälle | ja | ja |
| Gerätetyp, LQI, RSSI, zuletzt gehört | nein | ja, soweit ZHA sie kennt |
| Netzwerkkarte, Parent, End Devices je Router | nein | ja |
| Verlauf von Parent, Neighbor und Routing Tables | nein | ja |
| Beobachtete Routen (Route Records) | nein | ja, wenn der Coordinator sie meldet |
| Last Hop, Hops und Router-Nutzung | nein | nur mit Z-Stack-Coordinator |
| Wartungsrisiko | gering | ZHA kann diese Funktionen mit jeder Version von Home Assistant ändern |

## Die ersten Stunden

- **Sofort:** Geräte, Verfügbarkeit und ob ZHA läuft.
- **Nach einigen Stunden:** Die Netzwerkkarte wird vollständig. ZHA fragt die Neighbor und Routing Tables selbst ab, etwa alle vier Stunden; AZD liest das Ergebnis mit.
- **Nach etwa einem Tag:** Signalwerte und Verlauf ergeben ein verlässliches Bild.

ZHA nennt nicht, wann es eine Tabelle gelesen hat. Kennt AZD den Zeitpunkt nicht genau, steht „oder früher“ dabei. Im Verlauf eines Geräts heißt es dann „spätestens zu dieser Zeit“.

## Was es bei ZHA nicht gibt

- **Antwortzeiten, unbeantwortete Anfragen und Retries**, damit auch die Seite „Performance“. Dafür müsste AZD in den Sendeweg von ZHA eingreifen.
- **Tests auf Knopfdruck, Kartenscan und Energy Scan.** Über ZHA sendet AZD nichts.
- **Sammler, ZeroStack-Telemetrie und Z2M-Log.** Sie gehören zu Zigbee2MQTT.
- **Gruppen und Bindings.**

Diese Seiten und Knöpfe blendet AZD bei ZHA aus. Betreibst du beides, bleiben sie für deine Zigbee2MQTT-Netze da.

## Bewertung

Die Diagnose arbeitet mit denselben Regeln und Profilen wie bei Zigbee2MQTT. Weil Antwortzeiten fehlen, bekommt ein Gerät höchstens „Keine Auffälligkeiten (ohne Antwortzeiten)“ statt „Unauffällig“. Ein Eintrag in einer Routing Table gilt nie als beobachtete Route: Er sagt nur, wohin der Router senden würde.

## Meldungen zur ZHA-Version

- **„… ist mit AZD noch nicht geprüft“:** Deine ZHA-Version steht nicht auf der Liste der geprüften Versionen. Meist läuft trotzdem alles. Der Hinweis lässt sich ausblenden und kommt erst mit der nächsten Version wieder.
- **„AZD kann ZHA … nicht vollständig lesen“:** ZHA hat etwas geändert. Die Meldung nennt die betroffenen Teile. Schau nach einem Update von AZD.

Geprüfte Versionen: ZHA 2.4.2 (Home Assistant 2026.11.0) und 2.5.2 (Home Assistant 2026.12.3), beide mit nachgebildetem Coordinator.

Ein Fehler beim Lesen von ZHA lässt ZHA selbst und deine Zigbee2MQTT-Netze unberührt.

## Export

[Export und Mitschnitt](FUNKTIONEN.de.md#daten-und-export) gibt es auch für ZHA, pseudonymisiert wie bei Zigbee2MQTT. Gruppen und das Nachstellen (Replay) fehlen. ZHA kennt keine Gerätebeschreibung, an der AZD Bewegungsmelder erkennen könnte. Deshalb bleiben Zeitverläufe nur bei Geräten drin, deren Cluster alle unverfänglich sind; ohne erweiterte Diagnose bei keinem. Wer die Zeiten braucht, setzt den Haken „Bewegung und Anwesenheit mitnehmen“.
