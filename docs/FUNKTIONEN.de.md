# Funktionen von AZD

[English](FUNKTIONEN.md) | **Deutsch**

**Was:** Beschreibung aller Funktionen von Advanced Zigbee Diagnostics (AZD) aus Sicht der Bedienung, gegliedert nach den Seiten der Oberfläche.
**Warum:** Die README bleibt kurz; wer wissen will, was AZD im Einzelnen kann und wo es zu finden ist, liest hier weiter. Installation und Einrichtung: [INSTALLATION_HA.md](INSTALLATION_HA.de.md).

## Grundsätze

- **Ursachen statt Warnflut:** AZD soll echte Netzwerkprobleme zuverlässig erkennen und ihre Ursache eingrenzen, nicht möglichst viele Warnungen erzeugen.
- **Fehlende Werte bleiben fehlend:** Ohne Daten zeigt AZD „keine Daten“ mit Grund, nie 0 oder „gesund“. Tatsachen und Vermutungen sind getrennt gekennzeichnet.
- **Nur Diagnosedaten:** AZD speichert keine Messwerte von Sensoren und keine Geräteeinstellungen.
- **Senden nur auf Klick:** Im Normalbetrieb sendet AZD nichts an Zigbee2MQTT oder die Geräte. Was Funk belegt oder Zigbee2MQTT unterbricht, startet nur ein Administrator; folgenreiche Aktionen fragen vorher in einem eigenen Dialog nach. Angezeigt wird erst, was Zigbee2MQTT bestätigt hat.
- **Was Zigbee2MQTT schon kann, bleibt dort:** Umbenennen, Entfernen, Neu konfigurieren, Neu interviewen, Bindings, Reporting und Gruppen ändern, Geräte anlernen, Steuerung, Messwerte, Geräteeinstellungen und Firmware-Updates erledigt man in der Oberfläche von Zigbee2MQTT. AZD zeigt Bindings, Reporting und Gruppen nur an.
- **Rechte:** Alle angemeldeten Benutzer von Home Assistant sehen die Oberfläche. Ändern, Tests, Abfragen von Geräten, Export und das Zigbee2MQTT-Log gibt es nur für Administratoren; der Server lehnt solche Befehle für andere ab.
- **ZHA-Netze (experimentell):** Dort liest AZD nur mit. Was auf dieser Seite Antwortzeiten misst, etwas sendet oder zu Zigbee2MQTT gehört, gibt es dafür nicht und ist ausgeblendet: [ZHA.de.md](ZHA.de.md).

## Aufbau der Oberfläche

In Home Assistant erscheint AZD als Seitenleisteneintrag **Zigbee-Diagnose** (`/azd`), ein Panel für alle Zigbee2MQTT-Instanzen. Die Navigation:

| Seite | Inhalt |
|---|---|
| Übersicht | Zustand des Netzes auf einen Blick |
| Geräte | Geräteliste, Gruppen, Bindings, Gerätedetail |
| Diagnose | Gesamturteil und Geräte nach Bewertung; Stopps „Geräte“, „Router“ und „Coordinator bis HA“ |
| Router | Direkteinstieg in den Stopp „Router“ |
| Performance | Antwortzeit nach Rückweg, Hops und Routenwechsel |
| Netzwerkkarte | Coordinator, Router und End Devices mit Verbindungen |
| Funkanalyse | Energy Scan und Kanalempfehlung |
| Tests | Aktive Tests von Geräten und Routern |
| Aufgaben | Laufende, wartende und beendete Aufgaben |
| Ereignisse | Ereignisverlauf |
| Z2M-Log | Log von Zigbee2MQTT (nur Administratoren) |
| Einstellungen | Instanzen, Speicher, Export und Mitschnitt, System, Diagnoseprofile, Zigbee2MQTT, Sammler, Info |

**Auf dem Handy** (bis 870 px Breite) steht die Navigation als Leiste unten: Übersicht, Geräte, Router, Diagnose und **Mehr**. „Mehr“ öffnet von unten die übrigen Seiten; Esc, die Zurück-Geste oder ein Tipp daneben schließen es. Kopfzeile: Menü von Home Assistant, Titel, Zeitraum als Auswahlfeld („24 h ▾“) und Aktualisieren; darunter die Instanz, falls es mehrere gibt.

**Zeitraum:** Übersicht, Diagnose und Gerätedetail zeigen ihre Werte für einen Zeitraum von 1 h, 24 h, 7 Tagen oder 14 Tagen. Er wird in der Kopfzeile gewählt und gilt für alle drei Seiten; der Browser merkt ihn sich.

## Übersicht

- **Statusband** mit Tatsachen: „Kritisch“ und „Beobachten“ führen direkt zur gefilterten Geräteliste der Diagnose. Fehlt der Sammler, verlinkt ein Hinweis in **Einstellungen → Sammler**.
- **Kennzahlkarten:** Antwortzeit (Median und p95), unbeantwortete Anfragen, Retries je Anfrage und „Stabil seit“, daneben das Antwortzeitdiagramm. Fehlende Werte stehen mit Grund da. Ist das Netz gerade gestört, nennt „Stabil seit“, was offen ist und seit wann, etwa „2 Geräte mit Warnung, 1 kritisch · seit 13:52“ oder „Coordinator reagiert nicht · seit 13:52“; ein Klick führt zur Diagnose, gefiltert auf die Stufe, bzw. zu „Coordinator bis HA“.
- **Infrastruktur je Instanz:** Zustand von MQTT, Zigbee2MQTT, Datenerfassung (Sammler) und Datenbank. Bekommt AZD gerade keine Daten, heißt das „Keine Daten“; die Geräte gelten dann nicht als ausgefallen.
- **Weitere Karten**, sobald es Daten dafür gibt: „Aktive Router“ und „Funkkanäle“ (nach dem ersten Energy Scan).

Die Übersicht löst nichts aus.

## Geräte

- **Geräteliste** mit Suche, Filtern (Verfügbarkeit, Typ, Bereich aus Home Assistant, Diagnose) und Sortierung, standardmäßig nach der Diagnose. „Signal (LQI)“ und „Zuletzt gesehen“ sind wählbare Spalten, standardmäßig ausgeblendet; die Wahl merkt sich der Browser. Weitere Reiter: Gruppen und Bindings.
- **Gerätedetail**, im Kopf mit Verfügbarkeit, Typ, Stromquelle und „Batterie schwach“; ist die Diagnose nicht unauffällig, steht dort zuerst ein Chip „Kritisch“, „Warnung“, „Beobachten“ oder „Hinweis“, der per Klick zum Grund im Reiter „Diagnose“ springt:
  - Reiter **Diagnose:** Urteil mit allen weiteren Gründen und Hinweisen, auch denen des Coordinators (ZeroStack), wie in der Diagnoseliste und ihrem Seitenbereich; dazu Kennzahlen (auch zur Verfügbarkeit), Antwortzeitdiagramm und der Abschnitt **Route** (siehe [Routing](#routing)).
  - Reiter **Verlauf:** was mit dem Gerät im gewählten Zeitraum passiert ist, neueste zuerst und jeweils mit Zeit: Wechsel der Bewertung, Routen und Parents, Joins, Tests mit Ergebnis (mit Link zum Ergebnis), jeder Wechsel zwischen online und offline laut Zigbee2MQTT oder ZHA und die übrigen Ereignisse des Geräts. Alles stammt aus vorhandenen Daten; gesendet wird nichts. Joins reichen höchstens 2 Tage zurück.
  - Reiter **Verwaltung:** „Vom Gerät abrufen“ (fragt das Gerät nur auf Klick; Batteriegeräte sofort und, wenn sie schlafen, beim nächsten Aufwachen) und „Test starten“ (passender Test für das Gerät), dazu Bindings, Reporting, Inventarfelder mit Herkunft samt installierter Firmware-Version, Adressen und Gruppen, alles nur zur Anzeige.
- „Auf Karte zeigen“ öffnet die Netzwerkkarte mit diesem Gerät.

## Diagnose

Die Diagnose-Engine im Core bewertet jedes Gerät als **Kritisch**, **Warnung**, **Beobachten**, **Unauffällig** oder **Zu wenig Daten**, jeweils mit Gründen samt Messwert, Grenzwert und Zeitraum. Die Oberfläche bewertet nichts selbst.

- **Stopp „Geräte“:** Gesamturteil für den gewählten Zeitraum, darunter die Geräte nach Bewertung: Handlungsbedarf oben, unauffällige Geräte eingeklappt; die Suche findet auch diese. Weitere Gründe und Hinweise stehen in der Zeile hinter „Außerdem:“. Ein Klick öffnet die Diagnose des Geräts als Seitenbereich, mobil als Bottom-Sheet, mit Urteil und Ursache in einem Satz. Der Ursachensatz nennt die Messwerte; die Grenzwerte des Profils, an denen gemessen wurde, stehen nur hier im Seitenbereich (auf der Geräteseite über „Details und Grenzwerte“), darunter unter „Grenzwerte und Profil“ die einstellbaren Werte. Er schließt über das X, mit Esc oder per Klick daneben (auch über einem anderen Gerät der Liste: Dieser Klick schließt nur, erst der nächste öffnet ein anderes Gerät); beim Markieren von Text oder Ziehen bleibt er offen, und der Fokus kehrt zum Eintrag zurück, der ihn geöffnet hat. Ebenso der Seitenbereich, den die Geräteseite öffnet. Eine gefilterte Liste bleibt dahinter gefiltert, auch per Direktlink.
- **Route Discoveries** rechnet die Diagnose aus der Antwortzeit heraus. Nach einem Neustart von Zigbee2MQTT oder Coordinator gilt eine Einschwingzeit; währenddessen zeigt AZD die Bewertung von vor dem Neustart, gekennzeichnet als „vor dem Neustart“, und meldet daraus nichts neu. Ein Neustart nur des Sammlers löst keine Einschwingzeit aus. Aus `bridge/health` und `bridge/event` liest AZD nur Rejoins, Adresswechsel, stille Router und gescheiterte Pairings.
- **Hintergrundbewertung** alle 5 Minuten. Ein Wechsel der Stufe wird erst nach zwei gleichen Auswertungen als Ereignis gemeldet; daraus folgt auch „stabil seit“.

### Diagnoseprofile

Unter **Einstellungen → Diagnoseprofile** (nur Administratoren ändern):

- globale Werte, Werte je Instanz und Diagnoseprofile bearbeiten;
- eigene Profile anlegen, zuweisen und löschen; Standard- und Fallback-Profile werden aus den Inventarmerkmalen automatisch zugeordnet;
- je Gerät Profil, eigene Grenzen und ausgeschlossene Warnungen setzen;
- Vorschläge aus der eigenen Historie übernehmen;
- **„Wird regelmäßig vom Strom getrennt“** (Gruppe „Verfügbarkeit“, im Profil oder je Gerät) für Lampen hinter einem Wandschalter. Am einfachsten wählst du beim Gerät das fertige Profil **„Lampe am Wandschalter“**, dort ist sie eingeschaltet. AZD setzt und empfiehlt Option und Profil nie selbst. Ist sie an, sind Zeiten ohne Lebenszeichen ab 15 Minuten kein Problem: Anfragen ohne Antwort zählen dann nicht, und die Lampe gilt nicht als ausgefallen. Im Betrieb wird sie bewertet wie jedes andere Gerät. Nach 7 Tagen ohne Lebenszeichen steht sie trotzdem unter „Beobachten“, weil AZD „stromlos“ nicht von „defekt“ unterscheiden kann. Senden andere Geräte über die Lampe, weisen Diagnose und „Router“ darauf hin. Gespeichert wird weiter alles.

Ein leeres Feld zeigt, welchen Wert es von wo erbt (Standard → global → Instanz → Profil → Gerät). Einstellungen des Altprojekts lassen sich übernehmen: [MIGRATION_ALTPROJEKT.md](MIGRATION_ALTPROJEKT.de.md).

### Routing

- **Stopp „Router“** (eigener Navigationseintrag „Router“): je Router die Geräte, die über ihn senden, mit Anteil, Abhängigkeit, Engpass und kritischer Abhängigkeit. Bezugsgröße sind die Geräte mit Routendaten. Router ohne beobachteten Verkehr stehen getrennt und nie als „routet nicht“. Hängt ein End Device nur an einem Parent, ist das ein Hinweis, kein Befund.
- **Abschnitt „Route zum Coordinator“ im Gerätedetail:** die ganze Route Gerät → Parent → Router → Coordinator mit Quelle, Alter und Verlässlichkeit je Abschnitt. Ohne Route Record stehen unbekannte Hops statt erfundener Router; ein nur geschätzter Parent erscheint als „vermutet“. Darunter der Verlauf der Routen als Zeitleiste, der Last Hop am Coordinator je Minute, Kacheln zu Routen, Wechseln, Hops und längster Phase sowie die letzten Wechsel. Bei häufigen Wechseln springt die Ansicht mit Begründung auf 2 h.

### Performance

Die Seite **„Performance“** zeigt, wie schnell Antworten über welchen Weg ankommen. Sie wertet nur vorhandene Daten aus und sendet nichts. Zeitraum: 1 h, 24 h, 7 d oder 14 d; er gilt nur für diese Seite. Über 48 Stunden hinaus stammen die Werte aus Stundenwerten (höchstens 5 % daneben), und Vergleiche nach einem Routenwechsel gibt es nur für die letzten 48 Stunden. Die Stundenwerte bleiben so lange wie die 5-Minuten-Werte (Standard 14 Tage) und beginnen mit dem Update auf 1.0.0-beta.15.

- **Geräte mit mehreren Rückwegen:** Anteil, Antworten, Median und p95 je Rückweg und ob ein anderer Weg schneller war als der meistgenutzte. Der Rückweg ist der Last Hop der Antwort, also beobachtet; der Hinweg ist nicht bekannt. Unter 10 Antworten je Rückweg steht „zu wenig Daten“.
- **Nach Hops** und **nach Last Hop** über alle Geräte. Die zweite Tabelle vergleicht nicht die Router selbst, weil an jedem andere Geräte hängen.
- **Antwortzeit nach Routenwechsel:** Median davor und danach, wenn das Gerät auf beiden Seiten für 10 Antworten beim selben Weg blieb.
- **Route Discoveries** je Gerät, soweit der Coordinator sie meldet, und wie viele davon in Zeiten ohne Lebenszeichen fielen. Bei Geräten mit „Wird regelmäßig vom Strom getrennt“ stehen diese oben getrennt als „stromlos“.

Den Rückweg melden nur Z-Stack-Coordinatoren; bei anderen (z. B. EmberZNet) steht der Grund da.

### Coordinator bis HA

AZD erkennt, wenn ein Problem nicht an einzelnen Geräten liegt, sondern am Coordinator (hängt, obwohl verbunden), an vielen gleichzeitig ausgefallenen Geräten, an Host oder Integration oder an der eigenen Erfassung (Broker getrennt, keine Sammler-Daten, Zigbee2MQTT offline). Dann entsteht ein einziges Ereignis mit Zeitraum, die betroffenen Geräte stehen in dieser Zeit auf „nicht ausreichend bewertbar“ statt „fällt aus“, und nach 15 ruhigen Minuten folgt „stabilisiert“.

Der Stopp **„Coordinator bis HA“** zeigt:

- den Weg Funk → Coordinator → Zigbee2MQTT → MQTT → AZD → Home Assistant mit typischer und schlechtester Dauer je Abschnitt (gemessen, geschätzt oder nicht gemessen);
- netzweite Hinweise und offene Infrastrukturprobleme;
- Kanal, PAN ID, Coordinator-Typ, Firmware und Betriebsmodus, nie den Netzwerkschlüssel;
- nur für Administratoren: den Zustand von Zigbee2MQTT (`bridge/health`), „Jetzt prüfen“ (antwortet Zigbee2MQTT?) und die Prüfung auf Router, die in der Tabelle des Coordinators fehlen (rund 45 s, belegt den Funk, mit Rückfrage);
- die Karte **„Coordinator-Board“** mit Diagnose-Entitäten des Boards aus Home Assistant (Verbindungsmodus, Laufzeit, Firmware, Firmware-Update; die Board-Temperatur nur nach ausdrücklicher Auswahl). Jede Zuordnung bleibt änderbar, Schalter werden nie angeboten. Das Board-Gerät wird unter **Konfigurieren** des Integrationseintrags gewählt ([INSTALLATION_HA.md](INSTALLATION_HA.de.md#einrichtung)).

#### Firmware-Vergleich

AZD merkt sich die Firmware des Coordinators (Revision und Release aus `bridge/info`). Wechselt sie, entsteht genau ein Ereignis **„Firmware gewechselt“** mit alter und neuer Version, auch wenn AZD zwischendurch neu startet oder beim Update gar nicht lief. In den Antwortzeit-Diagrammen markiert eine senkrechte Linie den Zeitpunkt.

Die Karte **„Firmware-Vergleich“** am Stopp „Coordinator bis HA“ stellt zwei gleich lange Zeiträume vor und nach dem Update gegenüber (6 Stunden bis 14 Tage, ein Zeitpunkt genügt: der erkannte Wechsel oder „Update am“; „Nachher“ beginnt 30 Minuten nach dem Update). Verglichen werden Antwortzeit (Median und p95), unbeantwortete Anfragen, Retries, verlorene Berichte, Rejoins, Routenwechsel und Störungen im Netz, bei ZeroStack zusätzlich Funk-Retries und fehlende ACKs. Alles als Anteil oder je Tag, nicht als Summe, mit Abweichung in Einheit und Prozent und der Bewertung „besser“, „schlechter“ oder „gleich“. Bei zu wenig Daten steht „zu wenig Daten“ statt einer Bewertung, Werte, die der Adapter nicht liefert, heißen „nicht verfügbar“. Der Vergleich nutzt nur schon erfasste Daten und sendet nichts ins Netz.

## Netzwerkkarte

- Coordinator, Router und End Devices mit Verbindungen aus Neighbor Tables, beobachteten und früheren Routen; Legende (unter der Karte, sie verdeckt keinen Knoten), Suche, Filter (blenden Geräte samt Verbindungen aus; die Suche hebt nur hervor) und die Route eines gewählten Geräts zum Coordinator; ein gewähltes Gerät führt zu Diagnose, Geräteseite und „In Home Assistant öffnen“. Ein Klick auf eine leere Stelle der Karte oder Esc hebt die Auswahl auf; Verschieben der Karte nicht.
- Die Karte ist ein bewegliches Kräftemodell: Verbindungen ziehen wie Federn, End Devices bündeln sich um ihren Router. Jeder Router hängt an dem Router (oder Coordinator), über den seine Nachrichten laufen; fehlt eine beobachtete Route, zählt die beste Verbindung in Richtung Coordinator. So bildet jeder Zweig eine Gruppe. Mögliche Verbindungen neben diesen Hauptverbindungen sind blasser gezeichnet. Nach dem ersten Öffnen schwingt sie kurz ein und behält diese Ruhelage; beim Ziehen schwingen die Nachbarn mit, der abgelegte Knoten bleibt gepinnt. Auf Touch-Geräten: Tippen wählt, ein Finger verschiebt, zwei Finger zoomen; kommt beim Ziehen ein zweiter Finger dazu, kehrt der Knoten an seinen Platz zurück. Bei reduzierter Bewegung (Systemeinstellung) erscheint die Ruhelage ohne Animation. Das Layout speichert der Core je Instanz.
- Öffnen sendet nie etwas. **„Aktualisieren“** (nur Administratoren, frühestens alle 10 Minuten) fragt die Router nacheinander als Aufgabe ab. Mit einem aktuellen Sammler fragt AZD über dessen Abfragekanal Router für Router (dieselben Anfragen wie die Netzwerkkarte von Zigbee2MQTT): Karte und Aufgabe zählen „Router x von y“ mit, und jede Tabelle erscheint sofort. Ohne ihn fragt AZD die Netzwerkkarte von Zigbee2MQTT an. Der Hinweis davor nennt die Zahl der Router und die Wartegrenze des Scans aus dem Core (meist dauert er einige Sekunden je Router, z. B. 30 Router in rund 4 Minuten). Zigbee2MQTT meldet dabei keinen Zwischenstand je Router; Karte und Aufgabe sagen das, statt bei „0 von n“ stehen zu bleiben, und die Karte kommt am Ende auf einmal.
- Für Dashboards gibt es die Lovelace-Karte `custom:azd-network-map-card` ohne manuell angelegte Ressource ([INSTALLATION_HA.md](INSTALLATION_HA.de.md#lovelace-karte-zigbee-netzwerkkarte)).

## Funkanalyse (Energy Scan)

Nach einmaliger Einrichtung einer Management-Schnittstelle (Zigbee2MQTT-Add-on über den Supervisor von Home Assistant, [Einrichtung](INSTALLATION_HA.de.md#energy-scan-einrichten)) misst AZD auf Klick und nach Bestätigung die Belegung der Kanäle 11–26 an Z-Stack-Coordinators. Dafür stoppt es Zigbee2MQTT kurz (rund 30 s) und startet es danach in jedem Fall wieder, auch nach einem Absturz von AZD; die Unterbrechung gilt als geplant. Die Seite zeigt Betriebskanal, Lage der WLAN-Kanäle, gespeicherte Messungen mit Vergleich und erst ab mehreren Messungen zu verschiedenen Tageszeiten eine Kanalempfehlung. Den Kanal wechselt AZD nie.

## Tests

- Die Seite **„Tests“** fragt auf Klick ein Gerät, alle Router oder einzeln ausgewählte Router mehrfach ab. Das Gerät wählst du für jede Testart in derselben Liste mit Suche. Sie zeigt, wie lange eine Abfrage schon wartet, und je Abfrage Antwortzeit oder Fehlercode (z. B. `NWK_NO_ROUTE (0xcd)` mit Erklärung und „vermutlich offline“), Median, Langsamste und die Bewertung nach dem Profil des Geräts.
- **Batteriegeräte** bekommen einen Wake-up-Test: Er wartet ohne Funk auf das Aufwachen und fragt dann sofort, mit Warteschlange und Abbrechen.
- Dazu ein **Ende-zu-Ende-Test** über den Router nahe am Coordinator, **„Routing Tables abfragen“** auf Knopfdruck, **Fehlercodes je Gerät** der letzten 7 Tage und **Hintergrundprüfungen** einzelner Router in großem Abstand (standardmäßig aus, nie während anderer Aufgaben).
- Ohne Abfragekanal des Sammlers (siehe unten) wird über `<gerät>/get` von Zigbee2MQTT gefragt; die reine Funkzeit gibt es nur mit Sammler.
- **Geräte ohne abrufbaren Wert** (z. B. reine Repeater) bekommen stattdessen eine Grundabfrage: dieselbe kleine Leseabfrage von `genBasic`/`zclVersion`, mit der Zigbee2MQTT die Verfügbarkeit prüft. Zigbee2MQTT schickt dazu keine Antwortnachricht, deshalb kommt die Antwortzeit vom Sammler. Ohne Sammler lassen sich diese Geräte nicht testen; die Seite sagt das.
- **Abfragekanal des Sammlers:** Mit einem aktuellen Sammler schicken Gerätetest, Router-Test und Hintergrundprüfung jede Abfrage mit eigener Anfrage-ID über den Sammler, und nur seine Antwort auf genau diese Anfrage zählt. Normale Gerätemeldungen, Verfügbarkeitsprüfungen von Zigbee2MQTT und zwischengespeicherte Zustände können nicht mehr als Antwort gelten. Der Sammler liest dabei nur `genBasic`/`zclVersion`, eine Abfrage nach der anderen. Mit älterem oder ohne Sammler bleibt der bisherige Weg, und das Ergebnis zeigt „Fallback“. Antwortet der Sammler in einem Test einmal gar nicht, fragt der Test für den Rest über den bisherigen Weg und sagt das. Wake-up- und Ende-zu-Ende-Test nutzen weiter den bisherigen Weg.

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
| Instanzen | Eingerichtete Zigbee2MQTT-Instanzen (Anlegen und Ändern über **Geräte & Dienste** in Home Assistant); dazu „Geräte außerhalb von Zigbee2MQTT“ überall ausblenden |
| Speicher | Aufbewahrung und Größengrenze der Verlaufsdatenbank |
| Export und Mitschnitt | Pseudonymisierter Diagnoseexport und Mitschnitt (siehe [Daten und Export](#daten-und-export)) |
| System | Eigendiagnose je Instanz und von AZD (Verbindungen, Schnittstellen, Nachrichten pro Minute, Lücken, Fehler, Warnungen wie eine weitere Kopie des Sammlers unter anderem Namen), Speichermedium mit Schreibmenge und bei einer SD-Karte ein Hinweis zur Aufbewahrung, Schwellen der Infrastrukturregeln, ZeroStack-Telemetrie |
| Diagnoseprofile | siehe [Diagnoseprofile](#diagnoseprofile) |
| Zigbee2MQTT | Log-Level und Neustart von Zigbee2MQTT (nur Administratoren, mit Rückfrage) |
| Sammler | Sammler installieren, aktualisieren und entfernen (siehe [Sammler](#sammler)) |
| Info | Alle ermittelbaren Versionen (AZD, Home Assistant, Python, SQLite, Zigbee2MQTT, zigbee-herdsman, Coordinator, Sammler) und die Fähigkeiten je Instanz |

### ZeroStack-Telemetrie

Bei einem Z-Stack-Coordinator prüft **„Auf ZeroStack prüfen“** unter Einstellungen → System auf Klick, ob die Firmware ZeroStack kann (ein einzelner `SYS_PING` wie beim Start von Zigbee2MQTT, kein Funkverkehr). Erst danach erscheint der Schalter **„Telemetrie“**, standardmäßig aus. Eingeschaltet meldet der Coordinator Retries und Signal beim First Hop, seine Gerätetabelle und verworfene Duplikate. Die Werte erscheinen mit der Quelle „Coordinator (ZeroStack)“ in der Gerätediagnose, bei den Routern und unter „Route zum Coordinator“. Die Wahl gilt nach einem Neustart von Zigbee2MQTT wieder; ohne Klick sendet AZD nichts Neues an den Coordinator.

AZD speichert diese Werte in 5-Minuten-Abschnitten 14 Tage lang; unter dem Schalter zeigt **„Verlauf laut Coordinator“** für 1 h, 24 h, 7 T oder 14 T die gesendeten Frames, den Anteil mit Retry und ohne ACK, das ACK-RSSI, die verworfenen Duplikate und die Geräte mit den meisten Retries. Ein Neustart des Coordinators oder übergelaufene Zähler erzeugen keine Sprünge. Lässt sich die Gerätetabelle oder der Duplikatzähler dreimal hintereinander nicht lesen, pausiert der Sammler den Abruf und versucht es mit wachsendem Abstand (höchstens stündlich) erneut, statt bis zum nächsten Start aufzugeben; die Zeile nennt den Grund (zum Beispiel „keine Antwort“ oder „Antwort kam zu spät“) und den nächsten Versuch. Das RSSI je Gerät gilt in dieser Zeit als „gerade nicht verfügbar“, nicht als „nicht unterstützt“. Kurze Wechsel der Fähigkeiten während eines Starts erscheinen nicht als Ereignis.

## Sammler

Der Sammler `azd_collector` ist eine kleine Erweiterung für Zigbee2MQTT. Er liest mit, fragt nur auf Anforderung von AZD selbst etwas ab (Leseabfrage der Tests, ZeroStack nach Klick) und liefert, was nur innerhalb von Zigbee2MQTT sichtbar ist:

| Adapter | Daten |
|---|---|
| Z-Stack | aus dem Datenstrom des Coordinators: Funkzeiten, Last Hop, Hops, Sendestatus |
| EmberZNet | aus den EZSP-Rückrufen von zigbee-herdsman: RSSI, Sendestatus, Fehler der seriellen Verbindung |
| andere | nur Antwortzeiten und LQI |

Administratoren installieren, aktualisieren und entfernen ihn unter **Einstellungen → Sammler** mit Bestätigungsdialog (über die Erweiterungsverwaltung von Zigbee2MQTT 2.x; angezeigt wird erst, was Zigbee2MQTT und der laufende Sammler bestätigt haben) oder von Hand: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.de.md). Ohne Sammler fehlen die Diagnosedaten weitgehend.

## Home Assistant

- **Entitäten:** je Instanz wenige Diagnose-Entitäten (Netzzustand, Coordinator erreichbar, auffällige Geräte, Antwortzeit, unbeantwortete Anfragen, Geräte online, offline, verschwunden und ausgeschlossen, Netzwerkproblem, Kommunikationsausfall; Retries und Engpass-Router deaktiviert), Geräte-Entitäten nur für bis zu 20 ausdrücklich gewählte Geräte.
- **Aktionen** für Automationen: `azd.test_device`, `azd.test_network`, `azd.evaluate`, `azd.export` und `azd.confirm_missing`.
- **Ereignisse:** jedes Diagnoseereignis als `azd_event`; wichtige Ereignisse (Störungen, Neustarts, Datenlücken, geplante Unterbrechungen) zusätzlich im Logbuch.
- **Benachrichtigungen:** zusammengefasst mit Ruhezeit je Ereignistyp (bleibt über Neustarts erhalten) als `azd_notification` und als Benachrichtigung in Home Assistant; Reparaturen-Hinweise für offene Infrastrukturprobleme.

Einzelheiten: [INSTALLATION_HA.md](INSTALLATION_HA.de.md#entitäten-aktionen-und-benachrichtigungen).

## Daten und Export

- **Verlaufsdatenbank:** Beobachtungen und Ereignisse liegen in einer eigenen SQLite-Datenbank (`/config/azd/azd.db`, unabhängig vom Recorder) mit einstellbarer Aufbewahrung und Verdichtung. Sichern, Aktualisieren und Zurückgehen: [INSTALLATION_HA.md](INSTALLATION_HA.de.md#sichern-und-wiederherstellen).
- **Pseudonymisierter Diagnoseexport** unter **Einstellungen → Export und Mitschnitt** (nur Administratoren): künstliche IDs wie `R-003`, synthetische Adressen, keine Namen, Bereiche, Hostnamen oder Zugangsdaten; wählbar nach Geräten, Zeitraum und Datenarten. Bewegungs- und Anwesenheitsgeräte sowie Schaltzeitpunkte von Lampen, Steckdosen und Schaltern sind standardmäßig ausgeblendet. Vor dem Download zeigt eine Vorschau die erzeugte Datei. Pseudonymisierung garantiert keine vollständige Anonymität; Exporte vor der Weitergabe durchsehen. Format: [EXPORTFORMAT.md](EXPORTFORMAT.de.md).
- **Mitschnitt:** hält alle Rohdaten eines Zeitraums fest (1 bis 168 Stunden) und nimmt sie von Aufbewahrung und Größenbereinigung aus, bis du sie exportierst oder freigibst, höchstens 7 Tage. Er läuft auf dem Server weiter, auch wenn die Seite geschlossen ist. Größengrenze ist die Hälfte des Speicherlimits; an einer Grenze (Dauer oder Größe) stoppt er, ohne etwas zu löschen. „Freigeben“ gibt die Daten an die normale Aufbewahrung zurück; ein vollständiger Export aller Instanzen gibt sie von selbst frei.
- **Replay:** Exporte und erzeugte Testdatensätze lassen sich ohne Broker abspielen; ein Replay sendet nie, Aktionen sind dort gesperrt, und die Infrastrukturkarte zeigt statt einer MQTT-Verbindung „Replay, kein MQTT“ ([TESTDATENFORMAT.md](TESTDATENFORMAT.de.md)).

## Ressourcenbedarf

In einem Heimnetz mit rund 70–90 Geräten und Sammler braucht AZD in Home Assistant rund 50 MiB Arbeitsspeicher und auf einem Raspberry Pi 4 unter 1 % eines Kerns. Der Sammler kostet Zigbee2MQTT unter 0,1 % eines Kerns. Wichtigster Kostenpunkt ist die Schreiblast der Verlaufsdatenbank (im Heimnetz rund 0,4 GB/Tag); für große Netze ist eine SSD statt einer SD-Karte zu empfehlen. Zahlen für größere Netze: [INSTALLATION_HA.md](INSTALLATION_HA.de.md#ressourcenbedarf).
