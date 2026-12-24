# Funktionen von AZD

[English](FUNKTIONEN.md) | **Deutsch**

**Was:** Beschreibung aller Funktionen von Advanced Zigbee Diagnostics (AZD) aus Sicht der Bedienung, gegliedert nach den Seiten der Oberfläche.
**Warum:** Die README bleibt kurz; wer wissen will, was AZD im Einzelnen kann und wo es zu finden ist, liest hier weiter. Installation und Einrichtung: [INSTALLATION_HA.md](INSTALLATION_HA.md).

## Grundsätze

- **Ursachen statt Warnflut:** AZD soll echte Netzwerkprobleme zuverlässig erkennen und ihre Ursache eingrenzen, nicht möglichst viele Warnungen erzeugen.
- **Fehlende Werte bleiben fehlend:** Ohne Daten zeigt AZD „keine Daten“ mit Grund, nie 0 oder „gesund“. Tatsachen und Vermutungen sind getrennt gekennzeichnet.
- **Nur Diagnosedaten:** AZD speichert keine Messwerte von Sensoren und keine Geräteeinstellungen.
- **Senden nur auf Klick:** Im Normalbetrieb sendet AZD nichts an Zigbee2MQTT oder die Geräte. Was Funk belegt oder Zigbee2MQTT unterbricht, startet nur ein Administrator; folgenreiche Aktionen fragen vorher in einem eigenen Dialog nach. Angezeigt wird erst, was Zigbee2MQTT bestätigt hat.
- **Was Zigbee2MQTT schon kann, bleibt dort:** Umbenennen, Entfernen, Neu konfigurieren, Neu interviewen, Bindings, Reporting und Gruppen ändern, Geräte anlernen, Steuerung, Messwerte, Geräteeinstellungen und Firmware-Updates erledigt man in der Oberfläche von Zigbee2MQTT. AZD zeigt Bindings, Reporting und Gruppen nur an.
- **Rechte:** Alle angemeldeten Benutzer von Home Assistant sehen die Oberfläche. Ändern, Tests, Abfragen von Geräten, Export und das Zigbee2MQTT-Log gibt es nur für Administratoren; der Server lehnt solche Befehle für andere ab.

## Aufbau der Oberfläche

In Home Assistant erscheint AZD als Seitenleisteneintrag **Zigbee-Diagnose** (`/azd`), ein Panel für alle Zigbee2MQTT-Instanzen. Die Navigation:

| Seite | Inhalt |
|---|---|
| Übersicht | Zustand des Netzes auf einen Blick |
| Geräte | Geräteliste, Gruppen, Bindings, Gerätedetail |
| Diagnose | Gesamturteil und Geräte nach Bewertung; Stopps „Geräte“, „Relais/Router“ und „Coordinator bis HA“ |
| Router | Direkteinstieg in den Stopp „Relais/Router“ |
| Netzwerkkarte | Coordinator, Router und Endgeräte mit Verbindungen |
| Funkanalyse | Energy Scan und Kanalempfehlung |
| Tests | Aktive Tests von Geräten und Routern |
| Aufgaben | Laufende, wartende und beendete Aufgaben |
| Ereignisse | Ereignisverlauf |
| Z2M-Log | Log von Zigbee2MQTT (nur Administratoren) |
| Einstellungen | Instanzen, Speicher, Export und Aufzeichnung, System, Diagnoseprofile, Zigbee2MQTT, Sammler, Info |

**Auf dem Handy** (bis 870 px Breite) steht die Navigation als Leiste unten: Übersicht, Geräte, Diagnose, Karte und **Mehr**. „Mehr“ öffnet von unten die übrigen Seiten; Esc, die Zurück-Geste oder ein Tipp daneben schließen es. Kopfzeile: Menü von Home Assistant, Titel, Zeitraum als Auswahlfeld („24 h ▾“) und Aktualisieren; darunter die Instanz, falls es mehrere gibt.

**Zeitraum:** Übersicht, Diagnose und Gerätedetail zeigen ihre Werte für einen Zeitraum von 1 h, 24 h, 7 Tagen oder 14 Tagen. Er wird in der Kopfzeile gewählt und gilt für alle drei Seiten; der Browser merkt ihn sich.

## Übersicht

- **Statusband** mit Tatsachen: „Kritisch“ und „Beobachten“ führen direkt zur gefilterten Geräteliste der Diagnose. Fehlt der Sammler, verlinkt ein Hinweis in **Einstellungen → Sammler**.
- **Kennzahlkarten:** Antwortzeit (Median und p95), unbeantwortete Anfragen, Wiederholungen je Anfrage und „Netzwerk stabil seit“, daneben das Antwortzeitdiagramm. Fehlende Werte stehen mit Grund da.
- **Infrastruktur je Instanz:** Zustand von MQTT, Zigbee2MQTT, Datenerfassung (Sammler) und Datenbank.
- **Weitere Karten**, sobald es Daten dafür gibt: „Aktive Router“ und „Funkkanäle“ (nach dem ersten Energy Scan).

Die Übersicht löst nichts aus.

## Geräte

- **Geräteliste** mit Suche, Filtern (Verfügbarkeit, Typ, Bereich aus Home Assistant, Diagnose) und Sortierung, standardmäßig nach der Diagnose. „Signal (LQI)“ und „Zuletzt gesehen“ sind wählbare Spalten, standardmäßig ausgeblendet; die Wahl merkt sich der Browser. Weitere Reiter: Gruppen und Bindings.
- **Gerätedetail**, im Kopf mit Verfügbarkeit, Typ, Stromquelle und „Batterie schwach“:
  - Reiter **Diagnose:** Urteil, Kennzahlen (auch zur Verfügbarkeit), Antwortzeitdiagramm und der Abschnitt **Route** (siehe [Routing](#routing)).
  - Reiter **Verwaltung:** „Vom Gerät abrufen“ (fragt das Gerät nur auf Klick; Batteriegeräte beim nächsten Aufwachen) und „Test starten“ (passender Test für das Gerät), dazu Bindings, Reporting, Inventarfelder mit Herkunft samt installierter Firmware-Version, Adressen und Gruppen, alles nur zur Anzeige.
- „Auf Karte zeigen“ öffnet die Netzwerkkarte mit diesem Gerät.

## Diagnose

Die Diagnose-Engine im Core bewertet jedes Gerät als **Kritisch**, **Warnung**, **Beobachten**, **Unauffällig** oder **Zu wenig Daten**, jeweils mit Gründen samt Messwert, Grenzwert und Zeitraum. Die Oberfläche bewertet nichts selbst.

- **Stopp „Geräte“:** Gesamturteil für den gewählten Zeitraum, darunter die Geräte nach Bewertung: Handlungsbedarf oben, unauffällige Geräte eingeklappt; die Suche findet auch diese. Ein Klick öffnet die Diagnose des Geräts als Seitenbereich, mobil als Bottom-Sheet, mit Urteil und Ursache in einem Satz. Eine gefilterte Liste bleibt dahinter gefiltert, auch per Direktlink.
- **Routensuchen** rechnet die Diagnose aus der Antwortzeit heraus. Nach einem Neustart gilt eine Einschwingzeit. Aus `bridge/health` und `bridge/event` liest AZD nur Neuanmeldungen, Adresswechsel, stille Router und gescheiterte Kopplungen.
- **Hintergrundbewertung** alle 5 Minuten. Ein Wechsel der Stufe wird erst nach zwei gleichen Auswertungen als Ereignis gemeldet; daraus folgt auch „stabil seit“.

### Diagnoseprofile

Unter **Einstellungen → Diagnoseprofile** (nur Administratoren ändern):

- globale Werte, Werte je Instanz und Diagnoseprofile bearbeiten;
- eigene Profile anlegen, zuweisen und löschen; Standard- und Rückfallprofile werden aus den Inventarmerkmalen automatisch zugeordnet;
- je Gerät Profil, eigene Grenzen und ausgeschlossene Warnungen setzen;
- Vorschläge aus der eigenen Historie übernehmen.

Ein leeres Feld zeigt, welchen Wert es von wo erbt (Standard → global → Instanz → Profil → Gerät). Einstellungen des Altprojekts lassen sich übernehmen: [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.md).

### Routing

- **Stopp „Relais/Router“** (eigener Navigationseintrag „Router“): je Router die Geräte, die über ihn senden, mit Anteil, Abhängigkeit, Engpass und kritischer Abhängigkeit. Bezugsgröße sind die Geräte mit Pfaddaten. Router ohne beobachteten Verkehr stehen getrennt und nie als „routet nicht“. Hängt ein Endgerät nur an einem Parent, ist das ein Hinweis, kein Befund.
- **Abschnitt „Route“ im Gerätedetail:** die ganze Route Gerät → Parent → Relais → Coordinator mit Quelle, Alter und Verlässlichkeit je Abschnitt. Ohne Route Record stehen unbekannte Hops statt erfundener Relais; ein nur geschätzter Parent erscheint als „vermutet“. Darunter der Verlauf der Relaisketten als Zeitleiste, der Last Hop am Coordinator je Minute, Kacheln zu Ketten, Wechseln, Hops und längster Phase sowie die letzten Wechsel. Bei häufigen Wechseln springt die Ansicht mit Begründung auf 2 h.

### Coordinator bis HA

AZD erkennt, wenn ein Problem nicht an einzelnen Geräten liegt, sondern am Coordinator (hängt, obwohl verbunden), an vielen gleichzeitig ausgefallenen Geräten, an Host oder Integration oder an der eigenen Erfassung (Broker getrennt, keine Sammler-Daten, Zigbee2MQTT offline). Dann entsteht ein einziges Ereignis mit Zeitraum, die betroffenen Geräte stehen in dieser Zeit auf „nicht ausreichend bewertbar“ statt „fällt aus“, und nach 15 ruhigen Minuten folgt „stabilisiert“.

Der Stopp **„Coordinator bis HA“** zeigt:

- den Weg Funk → Coordinator → Zigbee2MQTT → MQTT → AZD → Home Assistant mit typischer und schlechtester Dauer je Abschnitt (gemessen, geschätzt oder nicht gemessen);
- netzweite Hinweise und offene Infrastrukturprobleme;
- Kanal, PAN ID, Coordinator-Typ, Firmware und Betriebsmodus, nie den Netzwerkschlüssel;
- nur für Administratoren: den Zustand von Zigbee2MQTT (`bridge/health`), „Jetzt prüfen“ (antwortet Zigbee2MQTT?) und die Prüfung auf Router, die in der Tabelle des Coordinators fehlen (rund 45 s, belegt den Funk, mit Rückfrage);
- die Karte **„Coordinator-Board“** mit Diagnose-Entitäten des Boards aus Home Assistant (Verbindungsmodus, Laufzeit, Firmware, Firmware-Update; die Board-Temperatur nur nach ausdrücklicher Auswahl). Jede Zuordnung bleibt änderbar, Schalter werden nie angeboten. Das Board-Gerät wird unter **Konfigurieren** des Integrationseintrags gewählt ([INSTALLATION_HA.md](INSTALLATION_HA.md#einrichtung)).

## Netzwerkkarte

- Coordinator, Router und Endgeräte mit Verbindungen aus Nachbartabellen, beobachteten Wegen und früheren Routen; Legende, Suche, Filter (blenden Geräte samt Verbindungen aus; die Suche hebt nur hervor) und der Weg eines gewählten Geräts zum Coordinator; ein gewähltes Gerät führt zu Diagnose, Geräteseite und „In Home Assistant öffnen“.
- Die Karte ist ein bewegliches Kräftemodell: Verbindungen ziehen wie Federn, Endgeräte bündeln sich um ihren Router. Nach dem ersten Öffnen schwingt sie kurz ein und behält diese Ruhelage; beim Ziehen schwingen die Nachbarn mit, der abgelegte Knoten bleibt gepinnt. Auf Touch-Geräten: Tippen wählt, ein Finger verschiebt, zwei Finger zoomen; kommt beim Ziehen ein zweiter Finger dazu, kehrt der Knoten an seinen Platz zurück. Bei reduzierter Bewegung (Systemeinstellung) erscheint die Ruhelage ohne Animation. Das Layout speichert der Core je Instanz.
- Öffnen sendet nie etwas. **„Aktualisieren“** (nur Administratoren, frühestens alle 10 Minuten) fragt die Router nacheinander als Aufgabe ab; bis der Sammler einen eigenen Abfragekanal hat, über die Netzwerkkarte von Zigbee2MQTT.
- Für Dashboards gibt es die Lovelace-Karte `custom:azd-network-map-card` ohne manuell angelegte Ressource ([INSTALLATION_HA.md](INSTALLATION_HA.md#lovelace-karte-zigbee-netzwerkkarte)).

## Funkanalyse (Energy Scan)

Nach einmaliger Einrichtung einer Management-Schnittstelle (Zigbee2MQTT-Add-on über den Supervisor von Home Assistant, [Einrichtung](INSTALLATION_HA.md#energy-scan-einrichten)) misst AZD auf Klick und nach Bestätigung die Belegung der Kanäle 11–26 an Z-Stack-Coordinators. Dafür stoppt es Zigbee2MQTT kurz (rund 30 s) und startet es danach in jedem Fall wieder, auch nach einem Absturz von AZD; die Unterbrechung gilt als geplant. Die Seite zeigt Betriebskanal, Lage der WLAN-Kanäle, gespeicherte Messungen mit Vergleich und erst ab mehreren Messungen zu verschiedenen Tageszeiten eine Kanalempfehlung. Den Kanal wechselt AZD nie.

## Tests

- Die Seite **„Tests“** fragt auf Klick ein Gerät mit Netzstrom, alle Router oder einzeln ausgewählte Router mehrfach ab. Sie zeigt, wie lange eine Abfrage schon wartet, und je Abfrage Antwortzeit oder Fehlercode (z. B. `NWK_NO_ROUTE (0xcd)` mit Erklärung und „vermutlich offline“), Median, Langsamste und die Bewertung nach dem Profil des Geräts.
- **Batteriegeräte** bekommen einen Wake-up-Test: Er wartet ohne Funk auf das Aufwachen und fragt dann sofort, mit Warteschlange und Abbrechen.
- Dazu ein **Ende-zu-Ende-Test** über den Router nahe am Coordinator, **„Routing-Tabellen abfragen“** auf Knopfdruck, **Fehlercodes je Gerät** der letzten 7 Tage und **Hintergrundprüfungen** einzelner Router in großem Abstand (standardmäßig aus, nie während anderer Aufgaben).
- Gefragt wird über `<gerät>/get` von Zigbee2MQTT; die reine Funkzeit gibt es nur mit Sammler.
- **Geräte ohne abrufbaren Wert** (z. B. reine Repeater) bekommen stattdessen eine Grundabfrage: dieselbe kleine Leseabfrage von `genBasic`/`zclVersion`, mit der Zigbee2MQTT die Verfügbarkeit prüft. Zigbee2MQTT schickt dazu keine Antwortnachricht, deshalb kommt die Antwortzeit vom Sammler. Ohne Sammler lassen sich diese Geräte nicht testen; die Seite sagt das.

## Aufgaben

Abrufe, Tests, Kartenscan und Energy Scan laufen als Aufgaben im Hintergrund weiter, auch wenn die Seite geschlossen wird.

- Reiter **„Laufend und wartend“:** Fortschritt, Wartegrund und Abbrechen. Je Instanz belegt höchstens eine funkintensive Aufgabe den Funk; weitere warten in einer Warteschlange.
- Reiter **„Verlauf“:** beendete Aufgaben mit Ergebnis und Zeitanteilen (Warten, Funk, Zigbee2MQTT), auf Wunsch auch Netzwerkkarten, die in der Oberfläche von Zigbee2MQTT erstellt wurden.
- Nach einem Neustart von AZD sind unterbrochene Aufgaben als abgebrochen vermerkt; nichts startet von selbst neu.

## Ereignisse

Der Ereignisverlauf ist filterbar nach Zeitraum, Art, Instanz und Gerät. Zusammenhängende Ereignisse einer Störung stehen als Gruppe; „beobachtet“ und „vermutet“ sind getrennt gekennzeichnet.

## Z2M-Log

Nur für Administratoren, weil das Log MQTT-Nutzdaten enthält: die letzten 1.000 Zeilen des Zigbee2MQTT-Logs je Instanz, nur im Arbeitsspeicher. Mindestlevel und Textfilter wirken nur auf die Anzeige; Hochscrollen pausiert das Mitlaufen, „Zum neuesten“ setzt es fort.

## Einstellungen

| Reiter | Inhalt |
|---|---|
| Instanzen | Eingerichtete Zigbee2MQTT-Instanzen (Anlegen und Ändern über **Geräte & Dienste** in Home Assistant) |
| Speicher | Aufbewahrung und Größengrenze der Verlaufsdatenbank |
| Export und Aufzeichnung | Pseudonymisierter Diagnoseexport und Vollaufzeichnung (siehe [Daten und Export](#daten-und-export)) |
| System | Eigendiagnose je Instanz und von AZD (Verbindungen, Schnittstellen, Nachrichten pro Minute, Lücken, Fehler, Warnungen wie eine weitere Kopie des Sammlers unter anderem Namen), Speichermedium mit Schreibmenge und bei einer SD-Karte ein Hinweis zur Aufbewahrung, Schwellen der Infrastrukturregeln, ZeroStack-Telemetrie |
| Diagnoseprofile | siehe [Diagnoseprofile](#diagnoseprofile) |
| Zigbee2MQTT | Log-Level und Neustart von Zigbee2MQTT (nur Administratoren, mit Rückfrage) |
| Sammler | Sammler installieren, aktualisieren und entfernen (siehe [Sammler](#sammler)) |
| Info | Alle ermittelbaren Versionen (AZD, Home Assistant, Python, SQLite, Zigbee2MQTT, zigbee-herdsman, Coordinator, Sammler) und die Fähigkeiten je Instanz |

### ZeroStack-Telemetrie

Bei einem Z-Stack-Coordinator prüft **„Auf ZeroStack prüfen“** unter Einstellungen → System auf Klick, ob die Firmware ZeroStack kann (ein einzelner `SYS_PING` wie beim Start von Zigbee2MQTT, kein Funkverkehr). Erst danach erscheint der Schalter **„Telemetrie“**, standardmäßig aus. Eingeschaltet meldet der Coordinator Wiederholungen und Signal beim ersten Funksprung, seine Gerätetabelle und verworfene Duplikate. Die Werte erscheinen mit der Quelle „Coordinator (ZeroStack)“ in der Gerätediagnose, bei den Routern und unter „Weg zum Coordinator“. Die Wahl gilt nach einem Neustart von Zigbee2MQTT wieder; ohne Klick sendet AZD nichts Neues an den Coordinator.

## Sammler

Der Sammler `azd_collector` ist eine kleine Erweiterung für Zigbee2MQTT. Er liest passiv mit und liefert, was nur innerhalb von Zigbee2MQTT sichtbar ist:

| Adapter | Daten |
|---|---|
| Z-Stack | aus dem Datenstrom des Coordinators: Funkzeiten, letzter Router, Hops, Sendestatus |
| EmberZNet | aus den EZSP-Rückrufen von zigbee-herdsman: RSSI, Sendestatus, Fehler der seriellen Verbindung |
| andere | nur Antwortzeiten und LQI |

Administratoren installieren, aktualisieren und entfernen ihn unter **Einstellungen → Sammler** mit Bestätigungsdialog (über die Erweiterungsverwaltung von Zigbee2MQTT 2.x; angezeigt wird erst, was Zigbee2MQTT und der laufende Sammler bestätigt haben) oder von Hand: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md). Ohne Sammler fehlen die Diagnosedaten weitgehend.

## Home Assistant

- **Entitäten:** je Instanz wenige Diagnose-Entitäten (Netzzustand, Coordinator erreichbar, auffällige Geräte, Antwortzeit, unbeantwortete Anfragen; Wiederholungen und Engpass-Router deaktiviert), Geräte-Entitäten nur für bis zu 20 ausdrücklich gewählte Geräte.
- **Aktionen** für Automationen: `azd.test_device`, `azd.test_network`, `azd.evaluate` und `azd.export`.
- **Ereignisse:** jedes Diagnoseereignis als `azd_event`; wichtige Ereignisse (Störungen, Neustarts, Datenlücken, geplante Unterbrechungen) zusätzlich im Logbuch.
- **Benachrichtigungen:** zusammengefasst mit Ruhezeit je Ereignistyp (bleibt über Neustarts erhalten) als `azd_notification` und als Benachrichtigung in Home Assistant; Reparaturen-Hinweise für offene Infrastrukturprobleme.

Einzelheiten: [INSTALLATION_HA.md](INSTALLATION_HA.md#entitäten-aktionen-und-benachrichtigungen).

## Daten und Export

- **Verlaufsdatenbank:** Beobachtungen und Ereignisse liegen in einer eigenen SQLite-Datenbank (`/config/azd/azd.db`, unabhängig vom Recorder) mit einstellbarer Aufbewahrung und Verdichtung. Sichern, Aktualisieren und Zurückgehen: [INSTALLATION_HA.md](INSTALLATION_HA.md#sichern-und-wiederherstellen).
- **Pseudonymisierter Diagnoseexport** unter **Einstellungen → Export und Aufzeichnung** (nur Administratoren): künstliche IDs wie `R-003`, synthetische Adressen, keine Namen, Bereiche, Hostnamen oder Zugangsdaten; wählbar nach Geräten, Zeitraum und Datenarten. Bewegungs- und Anwesenheitsgeräte sowie Schaltzeitpunkte von Lampen, Steckdosen und Schaltern sind standardmäßig ausgeblendet. Vor dem Download zeigt eine Vorschau die erzeugte Datei. Pseudonymisierung garantiert keine vollständige Anonymität; Exporte vor der Weitergabe durchsehen. Format: [EXPORTFORMAT.md](EXPORTFORMAT.md).
- **Vollaufzeichnung:** schützt die Rohdaten eines Zeitraums bis zu 7 Tage vor der Bereinigung; sie läuft auf dem Server weiter, auch wenn die Seite geschlossen ist.
- **Replay:** Exporte und erzeugte Testdatensätze lassen sich ohne Broker abspielen; ein Replay sendet nie, Aktionen sind dort gesperrt, und die Infrastrukturkarte zeigt statt einer MQTT-Verbindung „Replay, kein MQTT“ ([TESTDATENFORMAT.md](TESTDATENFORMAT.md)).

## Ressourcenbedarf

In einem Heimnetz mit rund 70–90 Geräten und Sammler braucht AZD in Home Assistant rund 50 MiB Arbeitsspeicher und auf einem Raspberry Pi 4 unter 1 % eines Kerns. Der Sammler kostet Zigbee2MQTT unter 0,1 % eines Kerns. Wichtigster Kostenpunkt ist die Schreiblast der Verlaufsdatenbank (im Heimnetz rund 0,4 GB/Tag); für große Netze ist eine SSD statt einer SD-Karte zu empfehlen. Zahlen für größere Netze: [INSTALLATION_HA.md](INSTALLATION_HA.md#ressourcenbedarf).
