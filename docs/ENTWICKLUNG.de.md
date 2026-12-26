# Entwicklung

[English](ENTWICKLUNG.md) | **Deutsch**

**Was:** Einstieg für Entwickler: Aufbau des Repositorys, Einrichten, Prüfungen und die üblichen Erweiterungen (neuer Befehl, neue Ansicht, neue Diagnoseregel).
**Warum:** Code und Tests sind gut abgesichert, aber ohne Anleitung schwer zugänglich. Wer etwas ändern will, soll hier die Schritte und die Stellen finden, die mitgezogen werden müssen.

Verbindliche Regeln für alle Mitwirkenden stehen in `AGENTS.md` und `CONTRIBUTING.md` in der Repository-Wurzel, Aufbau und Datenfluss in [ARCHITEKTUR.de.md](ARCHITEKTUR.de.md).

## Regeln in Kürze

- **Sprache:** Bezeichner, Code-Kommentare und Docstrings Englisch; Dokumentation zweisprachig mit gleichem Inhalt, Englisch als `X.md` und Deutsch als `X.de.md` (README und alle Dateien in `docs/`, z. B. [FUNKTIONEN.md](FUNKTIONEN.md) und [FUNKTIONEN.de.md](FUNKTIONEN.de.md)); bei Änderungen beide Fassungen nachführen. Texte der Oberfläche stehen in `frontend/src/locales/de.json` und `en.json`.
- **Kommentare erklären das Warum** und nennen keine Aufgaben- oder Anforderungsnummern (Muster `T-nnn`, `Ann.n`, `F-nnn`, `K-nnn`, `Z-nnn`, `Vnn`, `Gnn`). Testtitel dürfen Kennungen als Nachweis tragen. `scripts/aufgabennummern-pruefen.py` prüft das (Teil von `pruefen.sh`); Geltungsbereich im Kopf des Skripts.
- **Alles läuft in `tmp/`:** Caches, Builds, Testdaten und Berichte bleiben unter `tmp/` (nicht versioniert). Python über den Starter `scripts/im-tmp.sh`, Node nur im Docker-Container.
- **Version:** einzige Quelle ist `VERSION`; alle anderen Versionsangaben werden daraus übernommen, `python3 scripts/version.py check` prüft sie. Die Version setzt nur der Release-Prozess; Beiträge ändern `VERSION` und andere Versionsfelder nicht.
- **Löschen** in Skripten nur über `scripts/safe_delete.py` (getestete Löschhilfe mit `--dry-run`).
- **Änderungen** kommen als Pull Request zu einem Thema mit Beschreibung von Was und Warum; Ablauf in `CONTRIBUTING.md`.

## Aufbau

```text
.
├── core/                  Python-Core azd_core (plattformunabhängig, ohne Home Assistant testbar)
│   └── src/azd_core/      api.py (Befehlstabelle, Rechte), runtime.py (Core, verdrahtet alle Module),
│                          diagnosis/, routing/, networkmap/, operations/, active_tests/, storage/, …
├── custom_components/azd/ Home-Assistant-Integration (Marketplace); azd_core ist ein Symlink auf core/src/azd_core
│   └── frontend/          gebaute Bundles azd-panel.js und azd-card.js (eingecheckt, nie von Hand ändern)
├── frontend/              Oberfläche in TypeScript und Lit
│   ├── src/views/         eine Datei je Ansicht; src/router.ts (Pfade), src/components/app-shell.ts (Navigation)
│   ├── src/locales/       de.json, en.json
│   └── test/              unit/ (Node-Testrunner), browser/ (Playwright mit nachgebautem Server)
├── z2m_extension/         Sammler azd_collector für Zigbee2MQTT (TypeScript, Build zu einer Datei)
├── tests/                 core/, ha/, e2e/, azd_testing/ (Simulatoren, Testhilfen), data/, testdaten/
├── scripts/               Starter, Einrichtung, Prüfungen, Versions- und Release-Werkzeuge
├── data/zerostack/        ZeroStack-Fehlerkatalog (Apache-2.0)
├── docs/                  Nutzer- und Entwicklerdoku
└── tmp/                   Arbeitsverzeichnis (nur tmp/.gitkeep ist versioniert)
```

Datenfluss in einem Satz: Der Sammler in Zigbee2MQTT sendet Rohereignisse an `<base>/bridge/azd/events`, die HA-Integration reicht sie über die MQTT-Integration an den Core, der Core speichert, bewertet und beantwortet Befehle; die Oberfläche ruft diese Befehle über den WebSocket-Befehl `azd/command` auf und zeigt nur, was der Core liefert. Einzelheiten: [ARCHITEKTUR.de.md](ARCHITEKTUR.de.md), Befehle: [API.de.md](API.de.md), Daten und Regeln: [DATENMODELL.de.md](DATENMODELL.de.md), Sammler: [SAMMLER_VERTRAG.de.md](SAMMLER_VERTRAG.de.md).

**Nutzerdoku:** README.md, FUNKTIONEN.md, INSTALLATION_HA.md, SAMMLER_INSTALLATION.md, MIGRATION_ALTPROJEKT.md, EXPORTFORMAT.md und diese Datei. **Entwicklerdoku:** API.md, ARCHITEKTUR.md, DATENMODELL.md, SAMMLER_VERTRAG.md, TESTDATENFORMAT.md, `data/zerostack/LIESMICH.md`. Die deutschen Fassungen enden auf `.de.md`.

## Einrichten

Voraussetzungen: Python 3.14, Docker (für Sammler, Oberfläche und Ende-zu-Ende-Tests), Git.

```bash
bash scripts/entwicklung-einrichten.sh   # einmalig: tmp/venv mit Core, Entwicklungswerkzeugen und HA-Testumgebung
```

Der Starter `bash scripts/im-tmp.sh BEFEHL …` führt einen Befehl mit `tmp/` als Arbeitsverzeichnis aus und setzt `TMPDIR`, `TMP`, `TEMP` und `XDG_CACHE_HOME` dorthin; die Repository-Wurzel ist von dort `../`. Er ist keine Sandbox.

## Prüfungen starten

Vor `pruefen.sh` prüfen, ob schon ein Lauf aktiv ist (`pgrep -fa pruefen.sh`); zwei Läufe stören sich über die gemeinsamen Container und `tmp/`.

| Befehl | Prüft |
|---|---|
| `bash scripts/pruefen.sh` | alles: Core (ruff, mypy, Versionsabgleich, Aufgabennummern, pytest), Datenkatalog, HA-Integration (ruff, mypy, Manifest, pytest), Sammler, Ende-zu-Ende-Test, Sammler-Installation gegen ein Wegwerf-Zigbee2MQTT, Oberfläche samt Browser-Tests. Ohne Docker werden die Container-Schritte sichtbar übersprungen (`AZD_SAMMLER_PFLICHT=1` macht das zum Fehler). |
| `bash scripts/frontend-pruefen.sh` | Oberfläche im Node-Container: Biome, `tsc`, Unit-Tests, Abgleich der eingecheckten Bundles, Browser-Tests in Chromium, Firefox und WebKit (Playwright-Container). `--ohne-browser` lässt die Browser-Tests aus. |
| `bash scripts/frontend-pruefen.sh --build` | baut die eingecheckten Bundles neu; **nach jeder Änderung unter `frontend/src/` nötig**, sonst schlägt der Bundle-Abgleich fehl. |
| `bash scripts/readme-bilder.sh` | erzeugt die Bilder der README (`docs/bilder/`, Deutsch und Englisch) aus dem Test-Harness mit erfundenen Daten; nach sichtbaren Änderungen an den gezeigten Ansichten neu laufen lassen. |
| `bash scripts/sammler-pruefen.sh` | Sammler im Node-Container: Lint, Typen, Tests, Build, Abgleich mit `core/src/azd_core/bundles/azd_collector.cjs` (`--build` schreibt ihn neu) |
| `bash scripts/sammler-e2e.sh` | Sammler, Wegwerf-Broker und Core von Ende zu Ende |
| `python3 scripts/aufgabennummern-pruefen.py [DATEI …]` | Aufgaben- und Anforderungsnummern in der Doku und in Kommentaren |

Einzelne Teile schneller, jede Zeile von der Repository-Wurzel aus (die Klammern sind Subshells). Die erste Zeile legt Python-Caches und Temporäres nach `tmp/`, wie es `pruefen.sh` auch tut:

```bash
export PYTHONPYCACHEPREFIX="$PWD/tmp/cache/pycache" TMPDIR="$PWD/tmp"
# Core-Tests (alle oder einzelne Dateien, -k für einzelne Tests); addopts enthält schon -q
(cd core && ../tmp/venv/bin/pytest -c pyproject.toml -o cache_dir=../tmp/cache/pytest --basetemp=../tmp/pytest-tmp ../tests/core/test_api_doc.py)
# Format, Lint und Typen des Core
(cd core && ../tmp/venv/bin/ruff format --config pyproject.toml --check src ../tests/core && ../tmp/venv/bin/ruff check --config pyproject.toml src ../tests/core && ../tmp/venv/bin/mypy src ../tests/core)
# HA-Tests
(cd tests/ha && ../../tmp/venv/bin/pytest -p no:warnings --basetemp=../../tmp/pytest-tmp-ha test_panel.py)
# Eine Playwright-Datei (nach einem vollen frontend-pruefen.sh, das die Abhängigkeiten installiert)
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/repo -w /repo/frontend -e HOME=/repo/tmp/frontend/home -e CI=1 --ipc=host \
  mcr.microsoft.com/playwright:v1.66.1-noble sh -c "npx --no-install playwright test -c test/browser/playwright.config.ts log.spec.ts --project=chromium"
```

Das Image der Playwright-Zeile steht in `scripts/frontend-pruefen.sh` (`playwright_image`); bei einem Versionswechsel dort nachsehen.

**Falle bei Kopien und zusätzlichen Arbeitsbäumen:** `tmp/venv` gibt es nur im Arbeitsbaum, in dem `entwicklung-einrichten.sh` lief, und es installiert `azd_core` editierbar aus genau diesem Baum. Wer in einer Kopie mit diesem venv prüft, testet sonst unbemerkt den Code des anderen Baums. Abhilfe: in der Kopie `entwicklung-einrichten.sh` ausführen oder `PYTHONPATH=<kopie>/core/src` setzen und mit `python -c "import azd_core; print(azd_core.__file__)"` kontrollieren.

## Core starten, Replay und Testdaten

```bash
bash scripts/core-starten.sh                                       # mit der Beispiel-Replay-Datei, Status als JSON
bash scripts/core-starten.sh --replay /pfad/DATEI.jsonl --config /pfad/KONFIG.json
bash scripts/core-starten.sh --replay "$PWD/tests/testdaten/instabil_klein.json" --speed 10 --summary
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --pruefen
bash scripts/im-tmp.sh venv/bin/python -m azd_core.export --recording /pfad/AUFZEICHNUNG.jsonl --output export.json.gz
```

Eigene Dateien mit absolutem Pfad angeben, weil der Start in `tmp/` läuft. Ein Replay sendet nie. Formate: [TESTDATENFORMAT.de.md](TESTDATENFORMAT.de.md), [EXPORTFORMAT.de.md](EXPORTFORMAT.de.md). Das Release-ZIP für den Marketplace baut `python3 scripts/release-bauen.py` nach `tmp/release/azd.zip`. Lastmessung: `bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py --help`.

## Neuen Befehl hinzufügen

Jeder Befehl ist eine Zeile einer Befehlstabelle im Core. Home Assistant reicht alle Befehle unverändert über `azd/command` durch; in `custom_components/azd/` ist dafür nichts zu tun.

1. **Handler schreiben** im passenden Modul unter `core/src/azd_core/` (oder in einem neuen Modul): eine `async`-Methode, die die Parameter als Mapping bekommt und JSON-fähige Daten zurückgibt. Parameter mit den Helfern aus `azd_core/params.py` prüfen (`text_param`, `instance_param`, `ieee_param`, `int_param`, `bool_param`, …); sie werfen `ApiInputError`, das wird zu `invalid_request`. Für unbekannte Instanzen und Geräte `ApiNotFoundError`, für fehlende Voraussetzungen `ApiUnavailableError` aus `azd_core/api.py`. Der Core ist über `core` erreichbar (z. B. `core.config`, `core.bridge_mirror(instance_id)`, `core.services.clock`).
2. **Registrieren** mit `command(name, access, description, handler, impact)` aus `azd_core/api.py`:
   - `access`: `"read"` (Abfrage für alle), `"write"` (Aktion nur für Administratoren) oder `"protected"` (Abfrage, die trotzdem Schreibrecht braucht, etwa weil sie MQTT-Nutzdaten zeigt).
   - `impact`: `Impact.NONE` (Standard), `PASSIVE`, `ACTIVE` (sendet ins Funknetz) oder `DISRUPTIVE` (unterbricht Zigbee2MQTT). Die Oberfläche zeigt die Wirkung an und fragt bei folgenreichen Aktionen nach.
   - Gehört der Befehl zu einem vorhandenen Modul, die Zeile in dessen `register_…_commands(core)` ergänzen (z. B. `register_log_commands` in `z2m_log.py`; sie legt die Modulinstanz an, registriert deren Methoden und gibt die Instanz zurück). Ein neues Modul bekommt eine eigene `register_…`-Funktion, die im Konstruktor von `Core` in `runtime.py` neben den anderen `register_…_commands(self)` aufgerufen wird.
   - Grundbefehle ohne eigenes Modul (`system/*`, `instance/list`, `device/*`, `event/*`, `stats/*`, `storage/*`) stehen in `Core._register_commands` in `runtime.py`, ihre Handler sind Methoden `_cmd_…` von `Core`. Die Core-Version ist `__version__` aus `azd_core._version`.
3. **Rechte festschreiben:** den Befehl als `"name": [art, recht, wirkung]` in `tests/core/command_access.json` eintragen, von Hand und alphabetisch, im Format der Datei (eine Leerstelle Einrückung, die Liste über mehrere Zeilen). Werte: `query`/`action`, `read`/`write`, `none`/`passive`/`active`/`disruptive`; `protected` erscheint als `query` mit `write`. Sonst schlägt `test_access_and_impact_of_every_command_are_pinned` in `tests/core/test_api_doc.py` fehl; so ist jede Einstufung eine bewusste Änderung.
4. **Dokumentieren:** in [API.md](API.md) und [API.de.md](API.de.md) eine Tabellenzeile im Abschnitt des Moduls; Grundbefehle ohne Wirkung in der Tabelle „Registrierte Befehle“ (Spalten `Name | Art | Berechtigung | Parameter | Ergebnis | Fehler`), Befehle mit Wirkung im Abschnitt ihres Moduls mit Spalte „Wirkung“. Die Zeile beginnt mit `` | `name` | `query` oder `action` | `` und nennt das Recht `` `read` `` oder `` `write` ``. `tests/core/test_api_doc.py` prüft in `API.md`, dass jeder Befehl mit Art und Recht dokumentiert ist und kein entfernter Befehl in einer Tabelle bleibt.
5. **Testen** in `tests/core/`: Erfolg, ungültige Parameter, Rechte (Leser bei `write`/`protected` abgelehnt), im Replay keine Wirkung, falls der Befehl sendet. Kerne liefert die Fixture `make_core` aus `tests/core/conftest.py`, dort stehen auch die Benutzer `READER` und `WRITER`; Core-Tests laufen mit `asyncio.run`, nicht mit pytest-asyncio. Simulatoren für Zigbee2MQTT liegen in `tests/azd_testing/` (ausführliche Vorlage: `tests/core/test_z2m_log.py`). Kleinste Vorlage siehe unten.
6. **Kein Sensorwert in Antworten:** `tests/core/test_no_sensor_data.py` ruft jede Abfrage mit Daten voller Sensorwerte auf. Braucht die neue Abfrage Parameter, um überhaupt Daten zu liefern, in `_read_params` einen Eintrag ergänzen.
7. **Doku außerhalb von API.md:** Sieht der Nutzer die Wirkung (neue Funktion in der Oberfläche oder in Home Assistant), [FUNKTIONEN.md](FUNKTIONEN.md) und [FUNKTIONEN.de.md](FUNKTIONEN.de.md) nachführen, bei neuem Modul oder Datenfluss [ARCHITEKTUR.md](ARCHITEKTUR.md) und [ARCHITEKTUR.de.md](ARCHITEKTUR.de.md).
8. **Oberfläche** (falls sie den Befehl nutzt): Antworttyp in `frontend/src/api/*-types.ts`, Aufruf mit `ctx.platform.client.call<Typ>("name", params)`; für die Browser-Tests den Befehl im nachgebauten Server beantworten (`frontend/test/browser/*-fake.ts`, eingebunden in `harness.ts`).

Beispiel (Abfrage ohne Funkverkehr). `z2m_log.py` importiert dafür bereits `Mapping` (`collections.abc`), `Any` (`typing`), `command` (`.api`) und `text_param` (`.params`):

```python
# core/src/azd_core/z2m_log.py, Methode der Klasse Z2mLog
async def log_count(self, params: Mapping[str, Any]) -> dict[str, Any]:
    """Number of buffered log lines of one instance."""
    instance_id = text_param(params, "instance_id")
    return {"instance_id": instance_id, "count": len(self._buffer(instance_id).lines)}

# in register_log_commands:
core.api.register_all(
    command("log/list", "protected", "Last lines of the Zigbee2MQTT log.", log.log_list),
    command("log/count", "protected", "Number of buffered log lines.", log.log_count),
)
```

Danach `command_access.json` (`"log/count": ["query", "write", "none"]`), eine Zeile in API.md und ein Test, etwa:

```python
# tests/core/test_log_count.py
import asyncio

from azd_core.api import ApiRequest

from .conftest import READER, WRITER, CoreFactory


def test_log_count_needs_write(make_core: CoreFactory) -> None:
    async def main() -> None:
        core = make_core()
        await core.start()
        try:
            params = {"instance_id": "inst"}
            denied = await core.api.handle(ApiRequest("1", "log/count", params), READER)
            assert not denied.ok
            answer = await core.api.handle(ApiRequest("2", "log/count", params), WRITER)
            assert answer.ok
            assert answer.result == {"instance_id": "inst", "count": 0}
        finally:
            await core.stop()

    asyncio.run(main())
```

Schnell prüfen: der eigene Test, `test_api_doc.py`, `test_no_sensor_data.py`, `ruff format --check`, `ruff check` und `mypy` (Zeilen oben). Vor dem Pull Request `bash scripts/pruefen.sh`.

## Neue Ansicht hinzufügen

1. **Element schreiben:** `frontend/src/views/<name>.ts` mit einer Klasse, die von `SafeElement` (`components/safe-element.ts`) erbt und `renderSafe()` implementiert; Styles aus `styles.ts` (`shared`) und die Bausteine aus `components/ui.ts` (Hinweisband, Faktenliste, Tabellen) verwenden. Daten kommen vom Core: über den Store (`this.ctx.store`, gemeinsame Quellen mit Aktualisierung) oder direkt mit `this.ctx.platform.client.call(...)`. Die Ansicht rechnet und bewertet nichts selbst.
2. **Registrieren:** in `frontend/src/define.ts` mit `define("azd-<name>", Klasse)`.
3. **Pfad:** in `frontend/src/router.ts` die Ansicht in `ViewId` aufnehmen, einen Zerleger in `PATH_PARSERS` (erstes Pfadsegment) und einen Eintrag in `ROUTE_PATHS` ergänzen (bei Unterseiten auch `parentRoute`). Unterseiten der Einstellungen sind stattdessen ein `SettingsSection` mit Eintrag in `SECTIONS` und in `views/settings.ts`.
4. **Navigation und Anzeige:** in `frontend/src/components/app-shell.ts` einen Navigationseintrag (Symbol aus `@mdi/js`, Textschlüssel `nav.<name>`; nur für Administratoren über `platform.canWrite`) und den Zweig, der das Element rendert. Folgt die Ansicht dem Zeitraum der Kopfzeile, in `PERIOD_VIEWS` aufnehmen.
5. **Texte:** jeder sichtbare Text als Schlüssel in `frontend/src/locales/de.json` **und** `en.json`. `test/unit/texts.test.ts` prüft gleiche Schlüssel und keine Klartexte in Templates.
6. **Tests:** Logik ohne DOM in `test/unit/`; im Browser eine `test/browser/<name>.spec.ts` gegen den nachgebauten Server (`harness.ts`, Befehle in einer `*-fake.ts`), mit Barrierefreiheitsprüfung (axe), hell und dunkel, schmal und breit, ohne feste Wartezeiten. `views.spec.ts` prüft gemeinsame Kriterien über eine Liste aller Navigationsziele; die neue Ansicht dort ergänzen.
7. **Bauen:** `bash scripts/frontend-pruefen.sh --build`, danach `bash scripts/frontend-pruefen.sh`.
8. **Doku:** [FUNKTIONEN.md](FUNKTIONEN.md) und [FUNKTIONEN.de.md](FUNKTIONEN.de.md).

## Neue Diagnoseregel hinzufügen

Regeln sind reine Funktionen ohne Ein- und Ausgabe in `core/src/azd_core/diagnosis/rules.py`. `assess()` ruft je Gerät die Prüfungen auf (`_response`, `_requests`, `_signal`, `_routes`, `_availability`, `_health`, …); jede hängt Gründe an `a.reasons` oder Empfehlungen an `a.recommendations`. `rate()` wählt daraus genau eine Kategorie.

1. **Grund erzeugen:** in einer passenden Prüfung oder einer neuen, die `assess()` aufruft, mit `a.reasons.append(_reason(code, certainty=…, cause=…, values=…, reference=…, start=a.start, end=a.end))`. `values` sind die gemessenen Werte, `reference` die Grenzen aus dem Profil (`a.device.settings`) oder den Engine-Einstellungen; `certainty` trennt Tatsache (`observed`) und Vermutung (`suspected`). Fehlen Daten, kein Grund, sondern „nicht bewertbar“ (`a.unrated`).
2. **Einordnen** in die Mengen am Kopf von `rules.py`: `EXCLUSION_KEY` (welche ausschließbare Warnung den Grund unterdrückt, sonst `None`), dazu genau eine Stufe: `WATCH_REASONS`, `WARNING_ALWAYS`, `WARNING_IF_PERSISTENT`/`CRITICAL_IF_PERSISTENT` (nur wenn er anhält, mit `PERSISTENCE_KINDS`) oder gar keine (dann bleibt er ein Hinweis ohne Einfluss auf die Kategorie; `INFO_REASONS` dokumentiert solche Gründe nur). Beruht er auf Messwerten, auch in `MEASURED_REASONS` (wird unter der Mindestmenge und während der Einschwingzeit unterdrückt).
3. **Grenzwerte:** neue Grenzen je Gerät als Profilfeld in `core/src/azd_core/profiles/fields.py` (mit Standard, Bereich, Einheit, Herkunft und Begründung in `origin_note`), netzweite Schwellen der Engine in `diagnosis/settings.py`. Ist die Warnung ausschließbar, ihren Schlüssel in `WARNINGS` in `profiles/fields.py` aufnehmen.
4. **Oberfläche:** Texte `diag.code.<code>`, `diag.reason.<code>` (mit Platzhaltern), bei Bedarf `diag.key.<code>` und `diag.warning.<code>` in beiden Locale-Dateien; die Platzhalter füllt `frontend/src/views/diagnosis-format.ts` (ein Eintrag je Code in der Tabelle `PARAMS`). Danach Bundles bauen.
5. **Tests:** Regel in `tests/core/test_diagnosis.py` (greift, greift knapp nicht, zu wenig Daten, Ausschluss), bei Bedarf ein Fall in `tests/azd_testing/diagnosis_cases.py`; Darstellung in `frontend/test/unit/diagnosis.test.ts`.
6. **Doku:** Regel, Grenzen und Herkunft in [DATENMODELL.md](DATENMODELL.md#diagnosis-engine) und [DATENMODELL.de.md](DATENMODELL.de.md#diagnose-engine), bei sichtbarer Änderung [FUNKTIONEN.md](FUNKTIONEN.md) und [FUNKTIONEN.de.md](FUNKTIONEN.de.md).

## Herkunft

AZD ist ein Neubau der Integration [`z2m_ha`](https://github.com/nphil/z2m_ha). Welche Teile davon abgeleitet sind und woher der ZeroStack-Fehlerkatalog unter `data/zerostack/` stammt, steht in `NOTICE`.
