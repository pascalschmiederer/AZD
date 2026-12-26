# Wechsel vom Altprojekt

[English](MIGRATION_ALTPROJEKT.md) | **Deutsch**

**Was:** Anleitung für den Umstieg von der bisherigen Integration `z2m` (Altprojekt, Fork von `nphil/z2m_ha`) auf Advanced Zigbee Diagnostics (`azd`), einschließlich Parallelbetrieb und Übernahme der Diagnoseeinstellungen.
**Warum:** Wer vom Altprojekt kommt, soll seine Grenzwerte und Profile nicht neu eingeben müssen und beide Integrationen eine Zeit lang vergleichen können. Übernommen werden Basistopic und Diagnosekonfiguration, nicht die Messhistorie, weil sie auf einer anderen Messbasis beruht.

## Was übernommen wird

| Aus dem Altprojekt | In AZD | Übernommen |
|---|---|---|
| Basistopic (Config-Eintrag von `z2m`) | Basistopic der Instanz | als Vorschlag bei der manuellen Einrichtung |
| Globale Grenzwerte (`defaults`) | Werte der Instanz | ja |
| Eingebaute Profile (Router, Steckdosen, Lampen, Bewegung, Temperatur, Thermostate) | Standardprofile `router`, `plug`, `light`, `motion`, `climate_sensor`, `thermostat` | eigene Werte und ein geänderter Name; unveränderte Profile hinterlassen keinen Eintrag |
| Eigene Profile | eigene Profile mit gleicher Kennung und gleichem Namen | ja; eine Kennung, die AZD selbst verwendet (etwa `router`), erhält das Präfix `former_` |
| Gerätezuordnung und Gerätewerte (per IEEE-Adresse) | Geräteeinträge | ja; „kein Profil“ wird zu „automatisch“, wie bei allen Geräten ohne Eintrag (siehe unten) |
| Warnungsausschlüsse | Warnungsausschlüsse | ja, dieselben 19 Warnungen |
| Hintergrundprüfungen je Profil oder Gerät | Feld `background` | ja, außer der globale Schalter des Altprojekts stand auf „aus“: dann wird kein „ein“ übernommen |
| Globaler Schalter der Hintergrundprüfungen | – | nein; AZD hat keinen solchen Schalter, Hintergrundprüfungen sind dort aus, bis sie eingeschaltet werden |
| Messhistorie (Minuten-, Stunden-, Tageswerte), Routen, Energy Scans, Log | – | nein; andere Messbasis, AZD beginnt mit eigener Historie |

Unterschiede nach der Übernahme:

- Geräte ohne Profil im Altprojekt bekommen in AZD die automatische Zuordnung. Für sie galten im Altprojekt nur die globalen Werte; AZD ordnet sie nach Gerätetyp einem Standardprofil zu, das eigene Werte mitbringen kann (siehe nächster Punkt). Wer das nicht möchte, stellt das Profil des Geräts in AZD auf „kein Profil“.
- Einem Gerät mit einem der eingebauten Profile gibt AZD zusätzlich die Werte seines Standardprofils, soweit das Altprojekt sie nicht selbst setzt, etwa das erwartete Meldeintervall von Batteriegeräten oder 1500/25000 ms Antwortzeit für Thermostate.
- `min_lqi` hat in AZD den Standard 50 statt 55; ein im Altprojekt ausdrücklich gesetzter Wert bleibt.
- `rejoins` zählt in AZD je gleitender Stunde statt je Health-Fenster von Zigbee2MQTT.
- Felder: [DATENMODELL.md](DATENMODELL.de.md#diagnoseprofile).

Ein Wert, den AZD nicht annimmt, wird weggelassen und im Dialog mit Pfad genannt (englisch, wie in der API). Trifft die umbenannte Kennung eines eigenen Profils auf ein weiteres eigenes Profil gleicher Kennung, wird das zweite nicht übernommen und genannt. Ergibt die Übernahme als Ganzes einen Widerspruch (etwa `watch_ms` über `response_ms`), wird nichts übernommen.

## Vorgehen

### 1. Sichern

Ein Backup von Home Assistant erstellen (**Einstellungen → System → Sicherungen**). Die Übernahme liest die Dateien des Altprojekts nur, ändert sie aber nicht.

### 2. AZD installieren und einrichten

Installation und Einrichtung wie in [INSTALLATION_HA.md](INSTALLATION_HA.de.md). Die automatische Einrichtung findet die Zigbee2MQTT-Instanz selbst; bei der manuellen Einrichtung ist das Basistopic des Altprojekts vorausgefüllt. Danach den Sammler `azd_collector` installieren ([SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.de.md)).

### 3. Diagnoseeinstellungen übernehmen

**Einstellungen → Geräte & Dienste → Advanced Zigbee Diagnostics → Konfigurieren → Aus dem Altprojekt übernehmen.** Der Menüpunkt erscheint nur, wenn `/config/.storage/z2m.latency` existiert.

1. Der Dialog zeigt, wie viele Werte, Profile und Geräteeinträge übernommen würden, das Basistopic des Altprojekts und was nicht übernommen wird. Bis hierhin ist nichts geändert.
2. „Jetzt übernehmen“ anhaken und absenden. Die Werte landen in der Instanz dieses Eintrags. Werte, die in AZD bereits gesetzt sind und die das Altprojekt nicht setzt, bleiben; setzt das Altprojekt denselben Wert, gilt dessen Wert.
3. Ergebnis in **Zigbee-Diagnose → Einstellungen → Diagnoseprofile** prüfen.

Betreut das Altprojekt eine andere Zigbee2MQTT-Instanz als dieser Eintrag, zeigt der Dialog beide Basistopics; dann im passenden Eintrag übernehmen. Wiederholen ist möglich und überschreibt nur die übernommenen Werte.

Ohne Dialog geht es auch über die API: Befehl `diagnostics/former/import` ([API.md](API.de.md)).

### 4. Parallelbetrieb

Beide Integrationen können gleichzeitig laufen: AZD hat die eigene Domain `azd`, eigene Einträge, ein eigenes Panel (`/azd` statt `/z2m`) und eigene Dateien (`/config/azd/`, `/config/.storage/azd.settings`). Keine der beiden liest oder schreibt die Dateien der anderen; AZD liest `z2m.latency` nur bei der Übernahme.

Dabei beachten:

- Beide hängen eine Erweiterung in Zigbee2MQTT ein: das Altprojekt `z2m_ha_lqi.js` und `z2m_ha_timing.js`, AZD `azd_collector`. Zigbee2MQTT führt alle aus; das kostet etwas mehr Rechenzeit.
- Hintergrundprüfungen und Netzwerktests des Altprojekts erzeugen Funkverkehr, den AZD als normalen Verkehr misst. Für einen sauberen Vergleich die Hintergrundprüfungen im Altprojekt abschalten.
- Ein Kartenscan oder Energy Scan sollte nicht in beiden gleichzeitig laufen. Ein Energy Scan stoppt Zigbee2MQTT für rund 30 s; währenddessen fehlen beiden die Daten.
- Benachrichtigungen und Reparaturen-Hinweise können doppelt kommen.

### 5. Altprojekt entfernen

Wenn AZD alles Benötigte zeigt:

1. Den Eintrag des Altprojekts unter **Geräte & Dienste** löschen und es im Marketplace deinstallieren bzw. `config/custom_components/z2m/` löschen.
2. Die Erweiterungen `z2m_ha_lqi.js` und `z2m_ha_timing.js` in Zigbee2MQTT entfernen (Oberfläche von Zigbee2MQTT, „Erweiterungen“). Das Altprojekt entfernt sie nicht selbst.
3. Home Assistant neu starten.
4. Optional die Dateien `/config/.storage/z2m.latency`, `z2m.energy_scans` und `z2m.log_restore` löschen. Ohne `z2m.latency` verschwindet der Menüpunkt zur Übernahme.

Zurück zum Altprojekt: AZD-Eintrag löschen, das Altprojekt wieder einrichten. Dessen Dateien sind unverändert, sofern sie nicht gelöscht wurden.

## Nachvollzug auf einer Testinstanz

Noch nicht auf einer Home-Assistant-Testinstanz nachvollzogen. Geprüft ist die Übernahme bisher mit einer Beispielkonfiguration des Altprojekts (aus dessen Code abgeleitet, künstliche Geräte; die eigene Prüfung des Altprojekts nimmt sie unverändert an): `tests/ha/daten_migration/altprojekt/z2m.latency`, Tests `tests/core/test_former.py` und `tests/ha/test_migration.py`.

Ablauf für den Nachvollzug (Testinstanz mit eingerichtetem Altprojekt, nicht das Produktivsystem):

| Schritt | Erwartet | Ergebnis |
|---|---|---|
| Im Altprojekt ein eigenes Profil anlegen, einem Gerät zuordnen, einen Wert eines Geräts überschreiben, eine Warnung ausschließen | gespeichert | offen |
| AZD installieren, manuelle Einrichtung öffnen | Basistopic des Altprojekts vorausgefüllt | offen |
| Konfigurieren → Aus dem Altprojekt übernehmen | Anzahl Werte, Profile, Geräte passt zum Altprojekt | offen |
| Übernehmen, Diagnoseprofile in AZD öffnen | Profil, Zuordnung, Gerätewert und Ausschluss vorhanden | offen |
| Beide eine Stunde parallel laufen lassen | beide Panels erreichbar, keine Fehler im Log | offen |
| Altprojekt entfernen, Erweiterungen entfernen, neu starten | AZD läuft unverändert weiter | offen |
