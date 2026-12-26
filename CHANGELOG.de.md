# Änderungen

[English](CHANGELOG.md) | **Deutsch**

Alle wichtigen Änderungen an AZD für Nutzer. Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionen folgen [Semantic Versioning](https://semver.org/lang/de/). Jedes GitHub-Release zeigt den englischen Abschnitt seiner Version.

## [Unveröffentlicht]

## [1.0.0-beta.19] - 2026-12-26

### Neu

- **Home Assistant:** acht neue Entitäten je Netz, von Anfang an aktiv: Anzahl der Geräte insgesamt, online, offline, unbekannt, verschwunden und ausgeschlossen, jeweils mit Namen und IEEE-Adressen der Geräte, dazu „Netzwerkproblem“ und „Kommunikationsausfall“. Online und offline kommen von Zigbee2MQTT oder ZHA; AZD sendet dafür nichts. Fällt Zigbee2MQTT oder ZHA selbst aus, gilt deshalb kein Gerät als offline.
- **Verschwundene Geräte:** AZD merkt sich ab diesem Update die bekannten Geräte und meldet, wenn eines in Zigbee2MQTT oder ZHA fehlt, ohne dass du es entfernt hast. Die neue Aktion `azd.confirm_missing` nimmt solche Geräte von der Liste. Bei ZHA ist dafür die erweiterte Diagnose nötig.
- **Geräte ausschließen** geht über das Diagnoseprofil, zum Beispiel „Lampe am Wandschalter“. Siehe [Entitäten](docs/INSTALLATION_HA.de.md#entitäten-aktionen-und-benachrichtigungen).

## [1.0.0-beta.18] - 2026-12-26

### Neu

- **Diagnose:** Vergangene Ausfälle. Hat Zigbee2MQTT oder ZHA ein Gerät als offline gemeldet, sagt die Diagnose das jetzt auch, wenn das Gerät wieder da ist, mit Beginn, Ende, Dauer und Anzahl. Bisher konnte so ein Gerät als unauffällig erscheinen. AZD merkt sich die Wechsel ab diesem Update 14 Tage lang; der Verlauf des Geräts zeigt jeden einzelnen. Zeiten, in denen AZD oder Zigbee2MQTT nicht lief, zählen nicht.

## [1.0.0-beta.17] - 2026-12-26

### Neu

- **ZHA (experimentell):** AZD kann jetzt auch ein ZHA-Netz diagnostizieren, mit oder ohne Zigbee2MQTT daneben. Es zeigt Geräte, Verfügbarkeit und Ausfälle, mit der zuschaltbaren erweiterten Diagnose auch Signalwerte, Netzwerkkarte, Parent und Verlauf. AZD liest nur mit: Es ändert nichts an ZHA und sendet nichts ins Netz. Antwortzeiten, Tests und Energy Scan gibt es dort nicht. An einem echten ZHA-Netz noch nicht geprüft; Rückmeldungen sind willkommen. Siehe [AZD mit ZHA](docs/ZHA.de.md).
- **ZHA-Version:** Die Übersicht sagt, wenn deine ZHA-Version mit AZD noch nicht geprüft ist, und nennt die Teile, die AZD nicht mehr lesen kann.
- **Export und Mitschnitt** gibt es auch für ZHA-Netze, ohne Replay.

### Geändert

- **Einrichtung:** AZD braucht die MQTT-Integration nicht mehr, wenn du nur ZHA nutzt. Für bestehende Einträge ändert sich nichts.
- **Performance:** Der Zeitraum bietet wie die anderen Seiten 1 h, 24 h, 7 d und 14 d; 48 h entfällt.

## [1.0.0-beta.16] - 2026-12-26

### Geändert

- **Dokumentation:** Installation, Updates und Entfernen sind jetzt für den Marketplace beschrieben, der seit 2026.11 in Home Assistant eingebaut ist (vorher HACS). Bestehende HACS-Installationen übernimmt der Marketplace.

## [1.0.0-beta.15] - 2026-12-26

### Neu

- **Performance:** Zeiträume 7 und 14 Tage. AZD speichert jetzt, wie schnell jedes Gerät über welchen Rückweg geantwortet hat. Diese Werte beginnen mit diesem Update, die längeren Zeiträume füllen sich also in den nächsten Tagen. Vergleiche nach einem Routenwechsel gibt es weiter nur für die letzten 48 Stunden.
- **Sammler:** Meldet den Last Hop direkt mit jeder Antwort (Z-Stack). Den Sammler dafür einmal aktualisieren; bis dahin ordnet AZD den Rückweg wie bisher über die Ankunftszeit zu.
- **Dokumentation:** Eine Seite dazu, [warum AZD entwickelt wurde](docs/WARUM_AZD.de.md).

### Geändert

- **Dokumentation:** Die bekannten Einschränkungen nennen jetzt, dass AZD nur mit Zigbee2MQTT funktioniert, nicht mit ZHA.
- **Datenbank:** Das Update erweitert die Verlaufsdatenbank. Versionen bis 1.0.0-beta.14 können sie danach nicht mehr öffnen; für den Weg zurück die Sicherung von vor dem Update wiederherstellen.

## [1.0.0-beta.14] - 2026-12-26

### Neu

- **„Wird regelmäßig vom Strom getrennt“:** Neue Option im Diagnoseprofil und je Gerät für Lampen hinter einem Wandschalter. Zeiten ohne Strom zählen dann nicht mehr als Störung, im Betrieb wird normal bewertet. Nach 7 Tagen ohne Lebenszeichen steht das Gerät unter „Beobachten“. Nutzen andere Geräte die Lampe als Router, weist AZD darauf hin.
- **Profil „Lampe am Wandschalter“:** Fertiges Diagnoseprofil mit dieser Option. Du wählst es beim Gerät aus, AZD ordnet es nie selbst zu.
- **Performance:** Route Discoveries zeigen, wie viele davon auf Zeiten ohne Lebenszeichen entfallen; die von Geräten mit der neuen Option stehen getrennt.

### Behoben

- **Performance:** Ein einzelner langsamer Weg staucht die Balken „Median bis p95“ nicht mehr zusammen.

## [1.0.0-beta.13] - 2026-12-26

### Neu

- **Neue Seite „Performance“:** Sie zeigt, wie schnell Geräte über welchen Weg antworten: je Gerät und Rückweg, nach Hops, vor und nach Routenwechseln, dazu die Route Discoveries. Zeitraum bis 48 Stunden, rein aus vorhandenen Daten. Der Vergleich nach Rückweg braucht einen Z-Stack-Coordinator.

## [1.0.0-beta.12] - 2026-12-26

### Geändert

- **Fachbegriffe einheitlich auf Englisch:** Zigbee-Begriffe heißen in der deutschen Oberfläche jetzt überall gleich, etwa Hop, Last Hop, Route, Frame, Join, Pairing, ACK, Retries, Neighbor Table, Routing Table, End Device und Endpoint. Aus „Weg zum Coordinator“ wird „Route zum Coordinator“, aus dem Abschnitt „Relais/Router“ wird „Router“.
- Die Home-Assistant-Entität „Wiederholungen je Anfrage“ heißt jetzt „Retries je Anfrage“. Bestehende Entitäts-IDs und selbst vergebene Namen bleiben.

## [1.0.0-beta.11] - 2026-12-26

### Geändert

- **„Weg zum Coordinator“:** Jeder Abschnitt zeigt jetzt beide Geräte und dazwischen zwei Pfeile, einen je Richtung, mit Empfangsbalken, LQI und, wo es ihn gibt, RSSI. Gestrichelt heißt: kein Wert bekannt. Quelle und Alter erscheinen beim Darüberfahren oder Antippen.
- Kennzahlen nennen unter jedem Wert nur noch, ob er gemessen oder berechnet ist; der Stand steht einmal darüber.
- Die Kennzeichen „aktiv“, „passiv“, „unterbrechend“ und „ohne Funkverkehr“ an Knöpfen und Aufgaben entfallen. Der Energy Scan fragt wie bisher vor dem Start nach.
- Untereinander stehende Knöpfe sind auf der Geräteseite und auf dem Handy gleich breit.
- Übersicht, Karte „Zigbee2MQTT“: Die Zeile „Anlernen“ entfällt.

### Behoben

- **Netzwerkkarte:** Mit manchen Filtern sprang die Karte in die Ecke, und ein Klick auf einen Knoten meldete „Ungültige Eingabe (x must be a number)“.
- „Weg zum Coordinator“: Im letzten Abschnitt fehlte der Empfang des Geräts, obwohl er aus einem Kartenscan bekannt war.

## [1.0.0-beta.10] - 2026-12-25

### Neu

- **Geräte außerhalb von Zigbee2MQTT ausblenden:** Ein Schalter unter Einstellungen → Instanzen lässt sie in allen Listen und Zählungen weg. Aufgezeichnet werden sie weiter, und die Geräteliste nennt, wie viele ausgeblendet sind.

### Geändert

- **Seite „Tests“:** Alle drei Testarten nutzen dieselbe Geräteliste mit Suche, und „Test starten“ steht immer an derselben Stelle. Es ist kein Gerät mehr vorgewählt; Geräte ohne Namen stehen am Ende.
- **„Firmware-Vergleich“:** Statt zweier Zeitpunkte genügt „Update am“. Das Feld ist immer ausgefüllt, und eine Fehlermeldung kommt erst nach „Vergleichen“.
- Hilfetexte sind an 26 Stellen deutlich kürzer.
- „MQTT verbunden seit“ und „offline seit“ nennen den Zeitpunkt statt „seit vor 3 Stunden“.

### Behoben

- Seiten zeigen beim erneuten Öffnen den aktuellen Stand, auch wenn sich etwas geändert hat, während sie geschlossen waren.
- Nach dem Bestätigen eines Tests wechselt AZD zuverlässig zur Seite des Tests. Vorher sprang die Ansicht manchmal gleich wieder zurück.
- **Übersicht, „Gerade gestört“:** Die Links („2 Geräte mit Warnung“) führen zu genau diesen Geräten. Vorher war die Liste oft leer, weil die Kachel die laufende Bewertung über 24 Stunden zählt, die Diagnose aber den oben gewählten Zeitraum.
- Die Zeitachse der Antwortzeiten nennt bei gut einem Tag auch die Uhrzeit, statt mehrmals dasselbe Datum.
- „Aktive Router“ sind nach der Zahl der Geräte sortiert, die auch die Balken zeigen.

## [1.0.0-beta.9] - 2026-12-25

1.0.0-beta.8 wurde nicht veröffentlicht; alle Änderungen stehen hier.

### Neu

- **Speicherprofil „SD-Karte schonen“:** Unter Einstellungen → Speicher setzt die Auswahl „Profil“ Aufbewahrung und Schreibintervall auf einmal („Standard“, „SD-Karte schonen“: Rohdaten 24 h und Schreiben alle 5 Minuten, oder „Eigene Werte“). Auf einer SD-Karte oder bei unsicherer Erkennung bietet die erste Einrichtung es an, und die Seite System weist darauf hin. Ohne Speichern ändert sich nichts.

### Behoben

- Die Netzwerkkarte zeigt einen Parent als „möglicherweise veraltet“, wenn eine spätere Nachricht über einen anderen Router kam, wie es die Geräteseite schon tat. Vorher konnte die Karte ihn noch als gemessen zeigen.
- **„Vom Gerät abrufen“ und „Gerät testen“ fragen sofort, auch bei Batteriegeräten.** Vorher wartete AZD bei ihnen bis zu 10 Minuten auf eine Meldung, obwohl viele (etwa Thermostate) gleich antworten. Schläft das Gerät wirklich, fragt AZD, sobald es sich wieder meldet; per Funk wecken lässt es sich nicht.
- **Sensoren ohne in Zigbee2MQTT abrufbaren Wert:** „Vom Gerät abrufen“ liest Temperatur, Feuchte, Luftdruck, Helligkeit, Anwesenheit und Batterie direkt vom Gerät, wenn es das zulässt. Sonst prüft der Knopf, ob das Gerät antwortet (braucht den Sammler).
- Ein Klick auf ein einzelnes Gerät wartet nicht mehr auf das Ende eines Routertests oder Kartenscans, sondern kommt zwischen zwei Geräten dran.
- **Netzwerkkarte: Router sind nach ihrem Weg gruppiert.** Jeder Router steht bei dem Router, über den seine Nachrichten laufen, und jeder Zweig bleibt zusammen; vorher zogen alle Verbindungen gleichzeitig und es entstand ein Knäuel. Mögliche Verbindungen neben den Hauptwegen sind blasser. Die Karte ordnet sich nach dem Update einmal neu an; von Hand gesetzte Geräte bleiben stehen.
- „Aktualisieren“ auf der Netzwerkkarte bleibt nicht mehr an einem stummen Router hängen: Er wird nach den anderen noch einmal gefragt (mit dem Sammler).
- Das Menü hat überall dieselbe Reihenfolge: Übersicht, Geräte, Router, Diagnose, danach die übrigen Seiten. Auf dem Handy steht dadurch „Router“ unten in der Leiste und die Netzwerkkarte unter „Mehr“.
- Die Kachel „Stabil seit“ zeigt nur die Dauer („5 Stunden“ statt „vor 5 Stunden“).
- Einstellungen → Speicher: Was man während des Speicherns eintippt, geht nicht mehr verloren.

## [1.0.0-beta.7] - 2026-12-24

### Neu

- **Geräte außerhalb von Zigbee2MQTT:** Die Geräteliste kennzeichnet Geräte, die Zigbee2MQTT nicht kennt, als „Nicht in Zigbee2MQTT“, statt sie als nicht verfügbar zu zeigen. Sie nennt, wann der Sammler zuletzt eine neue Adresse des Geräts gesehen hat, und erklärt über der Liste, was solche Geräte meist sind (entfernte Geräte, die sich weiter anmelden wollen). Ein neuer Filter „Herkunft“ blendet sie ein oder aus.

### Behoben

- **Wake-up-Test von Batteriesensoren ohne lesbaren Wert** (etwa Aqara-Tür- und Fensterkontakte): Er fragt jetzt wie der Gerätetest über den Abfragekanal des Sammlers, statt mit „nichts abrufbar“ abzulehnen.
- **Handy-Ansicht:** Die System-Einstellungen quetschen Werte nicht mehr in eine buchstabenbreite Spalte; auf schmalen Bildschirmen stehen Bezeichnungen über ihren Werten. Auch der Sammler-Hinweis in der Übersicht, „Weitere Prüfungen“ auf der Testseite, die Bewertungs-Chips neben langen Namen und die Reiter des Geräts passen jetzt auf den Bildschirm. Ein Browser-Test prüft jede Ansicht bei 360 px.
- Das Feld „Coordinator-Gerät“ unter Konfigurieren → Allgemein sagt jetzt, welches Gerät passt (Netzwerk-Coordinator mit eigener Integration, z. B. SMLIGHT SLZB), und dass es bei einem USB-Stick leer bleibt.

## [1.0.0-beta.6] - 2026-12-24

### Neu

- **Sammler automatisch aktualisieren:** neuer Schalter oben unter Einstellungen → Sammler. Ist er an und läuft in Zigbee2MQTT eine andere Sammler-Version als die mitgelieferte, installiert AZD nach kurzer Wartezeit selbst die passende. Gilt für alle Instanzen und ist standardmäßig aus. Ist kein Sammler installiert oder wurde er von Hand geändert, passiert nichts.
- Der Hinweis in der Übersicht hat jetzt eine Schaltfläche „Auf … aktualisieren“. Ein aktueller Sammler lässt sich in den Einstellungen neu installieren.

### Geändert

- Der Sammler gilt als nicht aktuell, sobald seine Version von der mitgelieferten abweicht, auch wenn sich nur die Versionsnummer geändert hat. Vorher meldete die Übersicht ein fälliges Update fast nie.
- Die Karte „Coordinator-Board“ erklärt, wo du das Coordinator-Gerät zuordnest und dass das optional ist.

### Behoben

- Das Zahnrad („Konfigurieren“) eines AZD-Eintrags unter Geräte & Dienste öffnete das AZD-Panel statt der Optionen; Name, Coordinator-Gerät, Entitäten und Benachrichtigungen ließen sich so nicht ändern. Es öffnet wieder die Optionen. Das Panel bleibt in der Seitenleiste; blendest du es dort aus, erreichst du es unter der Adresse `/azd`.

## [1.0.0-beta.5] - 2026-12-24

### Neu

- Dieser Changelog, auf Englisch und Deutsch. Jedes GitHub-Release zeigt die Änderungen seiner Version.

### Behoben

- Nach jedem Neustart von Home Assistant, also auch nach jedem Update, bot AZD erneut an, die Daten einer früher entfernten Instanz zu löschen, auch wenn du „Daten behalten“ gewählt hattest. AZD merkt sich diese Wahl jetzt. Bestätigst du sie einmal, kommt der Hinweis nicht wieder.
- Eine mit demselben Basis-Topic wieder hinzugefügte Instanz macht jetzt mit ihren behaltenen Daten weiter, wie im Hinweis angekündigt. Vorher bekam sie eine neue Kennung, und die alten Daten blieben ungenutzt.

## [1.0.0-beta.4] - 2026-12-24

Dieses Release enthält alle Änderungen von 1.0.0-beta.3. Diese Version wurde getaggt, aber nie als Release veröffentlicht, weil die automatischen Prüfungen auf GitHub fehlschlugen.

### Behoben

- Die Reparaturen-Hinweise zu übrig gebliebenen Daten („Daten von AZD übrig“) bestanden die Prüfung von Home Assistant (hassfest) nicht. Der Satz „Standard ist Behalten“ steht jetzt im ersten Schritt des Dialogs.

## [1.0.0-beta.3] - 2026-12-24

Nur getaggt, nicht als Release veröffentlicht. Alle Änderungen sind in 1.0.0-beta.4 enthalten.

### Neu

- **Geräteverlauf:** Der neue Reiter „Verlauf“ auf der Geräteseite zeigt die Ereignisse des Geräts im gewählten Zeitraum: Bewertungswechsel, Weg- und Parent-Wechsel, Neuanmeldungen, beendete Tests und die letzte Verfügbarkeitsmeldung. Ein Status-Chip im Kopf springt zum Grund.
- **Firmware-Vergleich:** Wechselt die Firmware des Coordinators, hält AZD das als Ereignis mit alter und neuer Version fest und vergleicht gleich lange Zeiträume vor und nach dem Update (Antwortzeit, unbeantwortete Anfragen, Wiederholungen, Neuanmeldungen, Wegwechsel und mehr). Zu finden unter „Coordinator bis HA“, mit Markierung in den Verlaufsdiagrammen und optionaler Benachrichtigung.
- **AZD sauber entfernen:** Nach dem Entfernen des letzten AZD-Eintrags bietet ein Reparaturen-Hinweis an, die gespeicherten Daten zu löschen (Standard ist Behalten, Löschen nur mit Bestätigung). Nach dem Entfernen eines von mehreren Einträgen lassen sich die Daten genau dieser Installation ebenso löschen.
- **ZeroStack-Verlauf:** Die Telemetrie von ZeroStack-Coordinatoren (MAC/APS-Wiederholungen, ACK-RSSI, fehlende ACKs, Duplikate) wird 14 Tage gespeichert und unter Einstellungen → System angezeigt.
- **Gerätetests über den Sammler:** Geräte- und Router-Tests laufen über einen Abfragekanal des Sammlers mit Anfrage-ID; so zählt nur die echte Antwort des Geräts. Ohne Sammler oder mit älterem Sammler nutzt AZD den bisherigen Weg und sagt das.
- **Kartenscan je Router:** Mit Sammler fragt der Kartenscan jeden Router nach seinen Tabellen und zählt „Router x von y“. Er sendet nicht mehr Funkverkehr als die Netzwerkkarte von Zigbee2MQTT.
- Die Karte „Stabil seit“ nennt die offene Störung, zum Beispiel „2 Geräte mit Warnung, 1 kritisch · seit 13:52“, und verlinkt dorthin.
- Exporte der gespeicherten Daten lassen sich mit Messreihen und Statistik wieder abspielen.

### Geändert

- Verständlichere Texte im Panel, in den Einrichtungsdialogen und in den Benachrichtigungen. „Vollaufzeichnung“ heißt jetzt **Mitschnitt**, „Schutz aufheben“ jetzt **Freigeben**, „Netzwerk stabil seit“ jetzt **Stabil seit**. Gründe in der Diagnose enthalten keine Zahlen mehr; die Grenzwerte stehen unter „Details und Grenzwerte“.
- Ein Neustart nur des Sammlers löst keine Einschwingzeit mehr aus. Nach einem echten Neustart von Zigbee2MQTT oder dem Coordinator zeigen Geräte ohne neuen Grund ihre Bewertung von vor dem Neustart, entsprechend gekennzeichnet und ohne Benachrichtigungen.
- Neuladen eines AZD-Eintrags behält Wege, Netzwerkkarte, Firmware-Verlauf und Diagnose. Nur ein anderes Basis-Topic verwirft Wege, Karte und Firmware.
- Schlägt die Topologie- oder Duplikatabfrage von ZeroStack fehl, pausiert der Sammler und versucht es später erneut, statt bis zum nächsten Neustart abzuschalten. Die Systemzeile nennt den Grund.
- Ohne Home-Assistant-Supervisor zeigt der Energy Scan „nicht unterstützt“ und der Verschleiß des Datenträgers „keine Angabe“, statt „nicht eingerichtet“ oder einer fehlenden Zeile.
- Die Dokumentation in `docs/` gibt es jetzt auf Englisch und Deutsch.
- Das README stellt klar, dass `advanced.enable_external_js: true` nur für den Sammler nötig ist. Neuinstallationen von Zigbee2MQTT ab 2.11.0 haben es standardmäßig aus.

### Behoben

- Diagnosezustände und offene Infrastrukturprobleme überstanden keinen Neustart von Home Assistant. Sie bleiben jetzt erhalten, und die Zeit, in der AZD nicht lief, wird als Lücke erfasst.
- Die Geräteseite zeigte nur den Hauptgrund einer Bewertung, etwa „Zu wenig Daten“, und verschwieg weitere Hinweise wie ein schwaches Signal. Liste, Seitenleiste und Geräteseite zeigen jetzt dieselben Hinweise.
- Seitenleisten und das „Mehr“-Blatt schließen jetzt per Klick daneben.
- Der Export enthält den letzten Hop (LQI, RSSI) von Route Records bei jedem Coordinator, nicht nur bei EmberZNet.

## [1.0.0-beta.2] - 2026-12-24

### Behoben

- Die Lizenzdatei ist reiner MIT-Text, damit GitHub und HACS sie erkennen.

## [1.0.0-beta.1] - 2026-12-24

Erste öffentliche Beta.

### Neu

- Diagnose jedes Zigbee2MQTT-Geräts mit Bewertung (kritisch, Warnung, beobachten, unauffällig) und dem Grund in einem Satz, mit eigenen Profilen für Batteriegeräte, schlafende Geräte und Steckdosen.
- Weg jedes Geräts zum Coordinator mit dem Signal auf jedem Hop und dem Wegverlauf.
- Übersicht, Router-Last und Engpässe, interaktive Netzwerkkarte.
- Funkanalyse mit Energy Scan aller 16 Zigbee-Kanäle (Home Assistant OS / Supervisor).
- Geräte-, Router- und Aufwachtests auf Knopfdruck.
- Home-Assistant-Entitäten, Aktionen, Ereignisse, Logbucheinträge und zusammengefasste Benachrichtigungen mit Ruhezeiten.
- Pseudonymisierter Export und Mitschnitt für Fehlerberichte und Wiedergabe.
- Optionaler Sammler `azd_collector` als externe Zigbee2MQTT-Erweiterung für Coordinator-Diagnose (ZeroStack, EmberZNet) und genauere Messungen.
- Ansicht für das Handy.
