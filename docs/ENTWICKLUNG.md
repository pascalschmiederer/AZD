# Development

**English** | [Deutsch](ENTWICKLUNG.de.md)

**What:** Starting point for developers: layout of the repository, setup, checks and the usual extensions (new command, new view, new diagnosis rule).
**Why:** Code and tests are well covered, but hard to get into without a guide. Anyone who wants to change something should find here the steps and the places that have to be updated along with it.

Binding rules for all contributors are in `AGENTS.md` and `CONTRIBUTING.md` in the repository root, structure and data flow in [ARCHITEKTUR.md](ARCHITEKTUR.md).

## Rules in brief

- **Language:** identifiers, code comments and docstrings in English; documentation bilingual with the same content, English as `X.md` and German as `X.de.md` (README and all files in `docs/`, e.g. [FUNKTIONEN.md](FUNKTIONEN.md) and [FUNKTIONEN.de.md](FUNKTIONEN.de.md)); update both versions on changes. Texts of the interface are in `frontend/src/locales/de.json` and `en.json`.
- **Comments explain the why** and name no task or requirement numbers (patterns `T-nnn`, `Ann.n`, `F-nnn`, `K-nnn`, `Z-nnn`, `Vnn`, `Gnn`). Test titles may carry IDs as evidence. `scripts/aufgabennummern-pruefen.py` checks this (part of `pruefen.sh`); scope in the header of the script.
- **Everything runs in `tmp/`:** caches, builds, test data and reports stay under `tmp/` (not versioned). Python via the launcher `scripts/im-tmp.sh`, Node only in the Docker container.
- **Version:** the only source is `VERSION`; all other version numbers are taken from it, `python3 scripts/version.py check` checks them. Only the release process sets the version; contributions do not change `VERSION` or other version fields.
- **Deleting** in scripts only via `scripts/safe_delete.py` (tested deletion helper with `--dry-run`).
- **Changes** come as a pull request on one topic with a description of what and why; procedure in `CONTRIBUTING.md`.

## Layout

```text
.
├── core/                  Python core azd_core (platform-independent, testable without Home Assistant)
│   └── src/azd_core/      api.py (command table, permissions), runtime.py (Core, wires up all modules),
│                          diagnosis/, routing/, networkmap/, operations/, active_tests/, storage/, …
├── custom_components/azd/ Home Assistant integration (Marketplace); azd_core is a symlink to core/src/azd_core
│   └── frontend/          built bundles azd-panel.js and azd-card.js (checked in, never edit by hand)
├── frontend/              interface in TypeScript and Lit
│   ├── src/views/         one file per view; src/router.ts (paths), src/components/app-shell.ts (navigation)
│   ├── src/locales/       de.json, en.json
│   └── test/              unit/ (Node test runner), browser/ (Playwright with a mock server)
├── z2m_extension/         collector azd_collector for Zigbee2MQTT (TypeScript, built into one file)
├── tests/                 core/, ha/, e2e/, azd_testing/ (simulators, test helpers), data/, testdaten/
├── scripts/               launcher, setup, checks, version and release tools
├── data/zerostack/        ZeroStack error catalogue (Apache-2.0)
├── docs/                  user and developer documentation
└── tmp/                   working directory (only tmp/.gitkeep is versioned)
```

Data flow in one sentence: the collector in Zigbee2MQTT sends raw events to `<base>/bridge/azd/events`, the HA integration passes them via the MQTT integration to the core, the core stores, rates and answers commands; the interface calls these commands via the WebSocket command `azd/command` and only shows what the core delivers. Details: [ARCHITEKTUR.md](ARCHITEKTUR.md), commands: [API.md](API.md), data and rules: [DATENMODELL.md](DATENMODELL.md), collector: [SAMMLER_VERTRAG.md](SAMMLER_VERTRAG.md).

**User documentation:** README.md, FUNKTIONEN.md, INSTALLATION_HA.md, SAMMLER_INSTALLATION.md, MIGRATION_ALTPROJEKT.md, EXPORTFORMAT.md and this file. **Developer documentation:** API.md, ARCHITEKTUR.md, DATENMODELL.md, SAMMLER_VERTRAG.md, TESTDATENFORMAT.md, `data/zerostack/LIESMICH.md`. The German versions end in `.de.md`.

## Setup

Requirements: Python 3.14, Docker (for collector, interface and end-to-end tests), Git.

```bash
bash scripts/entwicklung-einrichten.sh   # once: tmp/venv with core, development tools and HA test environment
```

The launcher `bash scripts/im-tmp.sh COMMAND …` runs a command with `tmp/` as the working directory and points `TMPDIR`, `TMP`, `TEMP` and `XDG_CACHE_HOME` there; from there the repository root is `../`. It is not a sandbox.

## Running the checks

Before `pruefen.sh` check whether a run is already active (`pgrep -fa pruefen.sh`); two runs interfere with each other through the shared containers and `tmp/`.

| Command | Checks |
|---|---|
| `bash scripts/pruefen.sh` | everything: core (ruff, mypy, version comparison, task numbers, pytest), data catalogue, HA integration (ruff, mypy, manifest, pytest), collector, end-to-end test, collector installation against a throwaway Zigbee2MQTT, interface including browser tests. Without Docker the container steps are visibly skipped (`AZD_SAMMLER_PFLICHT=1` turns that into an error). |
| `bash scripts/frontend-pruefen.sh` | interface in the Node container: Biome, `tsc`, unit tests, comparison of the checked-in bundles, browser tests in Chromium, Firefox and WebKit (Playwright container). `--ohne-browser` leaves out the browser tests. |
| `bash scripts/frontend-pruefen.sh --build` | rebuilds the checked-in bundles; **needed after every change under `frontend/src/`**, otherwise the bundle comparison fails. |
| `bash scripts/readme-bilder.sh` | creates the README images (`docs/bilder/`, German and English) from the test harness with made-up data; run again after visible changes to the views shown. |
| `bash scripts/sammler-pruefen.sh` | collector in the Node container: lint, types, tests, build, comparison with `core/src/azd_core/bundles/azd_collector.cjs` (`--build` rewrites it) |
| `bash scripts/sammler-e2e.sh` | collector, throwaway broker and core end to end |
| `python3 scripts/aufgabennummern-pruefen.py [DATEI …]` | task and requirement numbers in the documentation and in comments |

Single parts faster, each line from the repository root (the parentheses are subshells). The first line puts Python caches and temporary files into `tmp/`, as `pruefen.sh` does too:

```bash
export PYTHONPYCACHEPREFIX="$PWD/tmp/cache/pycache" TMPDIR="$PWD/tmp"
# Core tests (all or single files, -k for single tests); addopts already contains -q
(cd core && ../tmp/venv/bin/pytest -c pyproject.toml -o cache_dir=../tmp/cache/pytest --basetemp=../tmp/pytest-tmp ../tests/core/test_api_doc.py)
# Format, lint and types of the core
(cd core && ../tmp/venv/bin/ruff format --config pyproject.toml --check src ../tests/core && ../tmp/venv/bin/ruff check --config pyproject.toml src ../tests/core && ../tmp/venv/bin/mypy src ../tests/core)
# HA tests
(cd tests/ha && ../../tmp/venv/bin/pytest -p no:warnings --basetemp=../../tmp/pytest-tmp-ha test_panel.py)
# One Playwright file (after a full frontend-pruefen.sh, which installs the dependencies)
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/repo -w /repo/frontend -e HOME=/repo/tmp/frontend/home -e CI=1 --ipc=host \
  mcr.microsoft.com/playwright:v1.66.1-noble sh -c "npx --no-install playwright test -c test/browser/playwright.config.ts log.spec.ts --project=chromium"
```

The image of the Playwright line is in `scripts/frontend-pruefen.sh` (`playwright_image`); look there when the version changes.

**Pitfall with copies and additional worktrees:** `tmp/venv` only exists in the worktree in which `entwicklung-einrichten.sh` ran, and it installs `azd_core` editable from exactly this tree. Anyone checking in a copy with this venv otherwise unknowingly tests the code of the other tree. Remedy: run `entwicklung-einrichten.sh` in the copy or set `PYTHONPATH=<copy>/core/src` and check with `python -c "import azd_core; print(azd_core.__file__)"`.

## Starting the core, replay and test data

```bash
bash scripts/core-starten.sh                                       # with the example replay file, status as JSON
bash scripts/core-starten.sh --replay /path/FILE.jsonl --config /path/CONFIG.json
bash scripts/core-starten.sh --replay "$PWD/tests/testdaten/instabil_klein.json" --speed 10 --summary
bash scripts/im-tmp.sh venv/bin/python ../scripts/testdaten-erzeugen.py --pruefen
bash scripts/im-tmp.sh venv/bin/python -m azd_core.export --recording /path/RECORDING.jsonl --output export.json.gz
```

Give your own files with an absolute path, because the start runs in `tmp/`. A replay never sends. Formats: [TESTDATENFORMAT.md](TESTDATENFORMAT.md), [EXPORTFORMAT.md](EXPORTFORMAT.md). `python3 scripts/release-bauen.py` builds the release ZIP for the Marketplace into `tmp/release/azd.zip`. Load measurement: `bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py --help`.

## Adding a command

Every command is a row of a command table in the core. Home Assistant passes all commands through `azd/command` unchanged; nothing needs to be done for this in `custom_components/azd/`.

1. **Write the handler** in the matching module under `core/src/azd_core/` (or in a new module): an `async` method that gets the parameters as a mapping and returns JSON-serialisable data. Check parameters with the helpers from `azd_core/params.py` (`text_param`, `instance_param`, `ieee_param`, `int_param`, `bool_param`, …); they raise `ApiInputError`, which becomes `invalid_request`. For unknown instances and devices use `ApiNotFoundError`, for missing preconditions `ApiUnavailableError` from `azd_core/api.py`. The core is reachable via `core` (e.g. `core.config`, `core.bridge_mirror(instance_id)`, `core.services.clock`).
2. **Register** with `command(name, access, description, handler, impact)` from `azd_core/api.py`:
   - `access`: `"read"` (query for everyone), `"write"` (action for administrators only) or `"protected"` (query that still needs write permission, for example because it shows MQTT payloads).
   - `impact`: `Impact.NONE` (default), `PASSIVE`, `ACTIVE` (sends into the radio network) or `DISRUPTIVE` (interrupts Zigbee2MQTT). The interface shows the impact and asks first for consequential actions.
   - If the command belongs to an existing module, add the line in its `register_…_commands(core)` (e.g. `register_log_commands` in `z2m_log.py`; it creates the module instance, registers its methods and returns the instance). A new module gets a `register_…` function of its own, which is called in the constructor of `Core` in `runtime.py` next to the other `register_…_commands(self)`.
   - Basic commands without a module of their own (`system/*`, `instance/list`, `device/*`, `event/*`, `stats/*`, `storage/*`) are in `Core._register_commands` in `runtime.py`, their handlers are methods `_cmd_…` of `Core`. The core version is `__version__` from `azd_core._version`.
3. **Pin the permissions:** enter the command as `"name": [kind, permission, impact]` in `tests/core/command_access.json`, by hand and alphabetically, in the format of the file (one space of indentation, the list over several lines). Values: `query`/`action`, `read`/`write`, `none`/`passive`/`active`/`disruptive`; `protected` appears as `query` with `write`. Otherwise `test_access_and_impact_of_every_command_are_pinned` in `tests/core/test_api_doc.py` fails; this way every rating is a deliberate change.
4. **Document:** in [API.md](API.md) and [API.de.md](API.de.md) a table row in the section of the module; basic commands without impact in the table "Registered commands" (columns `Name | Kind | Permission | Parameters | Result | Errors`), commands with impact in the section of their module with the column "Impact". The row starts with `` | `name` | `query` or `action` | `` and names the permission `` `read` `` or `` `write` ``. `tests/core/test_api_doc.py` checks in `API.md` that every command is documented with kind and permission and that no removed command stays in a table.
5. **Test** in `tests/core/`: success, invalid parameters, permissions (reader refused for `write`/`protected`), no effect in replay if the command sends. Cores are provided by the fixture `make_core` from `tests/core/conftest.py`, which also has the users `READER` and `WRITER`; core tests run with `asyncio.run`, not with pytest-asyncio. Simulators for Zigbee2MQTT are in `tests/azd_testing/` (detailed template: `tests/core/test_z2m_log.py`). Smallest template see below.
6. **No sensor value in responses:** `tests/core/test_no_sensor_data.py` calls every query with data full of sensor values. If the new query needs parameters to deliver any data at all, add an entry in `_read_params`.
7. **Documentation outside API.md:** if the user sees the effect (new function in the interface or in Home Assistant), update [FUNKTIONEN.md](FUNKTIONEN.md) and [FUNKTIONEN.de.md](FUNKTIONEN.de.md), for a new module or data flow [ARCHITEKTUR.md](ARCHITEKTUR.md) and [ARCHITEKTUR.de.md](ARCHITEKTUR.de.md).
8. **Interface** (if it uses the command): response type in `frontend/src/api/*-types.ts`, call with `ctx.platform.client.call<Type>("name", params)`; for the browser tests answer the command in the mock server (`frontend/test/browser/*-fake.ts`, included in `harness.ts`).

Example (query without radio traffic). `z2m_log.py` already imports `Mapping` (`collections.abc`), `Any` (`typing`), `command` (`.api`) and `text_param` (`.params`) for this:

```python
# core/src/azd_core/z2m_log.py, method of the class Z2mLog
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

Then `command_access.json` (`"log/count": ["query", "write", "none"]`), a row in API.md and a test, for example:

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

Quick check: your own test, `test_api_doc.py`, `test_no_sensor_data.py`, `ruff format --check`, `ruff check` and `mypy` (lines above). Before the pull request `bash scripts/pruefen.sh`.

## Adding a view

1. **Write the element:** `frontend/src/views/<name>.ts` with a class that inherits from `SafeElement` (`components/safe-element.ts`) and implements `renderSafe()`; use styles from `styles.ts` (`shared`) and the building blocks from `components/ui.ts` (notice band, fact list, tables). Data comes from the core: via the store (`this.ctx.store`, shared sources with refresh) or directly with `this.ctx.platform.client.call(...)`. The view calculates and rates nothing itself.
2. **Register:** in `frontend/src/define.ts` with `define("azd-<name>", Class)`.
3. **Path:** in `frontend/src/router.ts` add the view to `ViewId`, a parser in `PATH_PARSERS` (first path segment) and an entry in `ROUTE_PATHS` (for sub-pages also `parentRoute`). Sub-pages of the settings are instead a `SettingsSection` with an entry in `SECTIONS` and in `views/settings.ts`.
4. **Navigation and display:** in `frontend/src/components/app-shell.ts` a navigation entry (icon from `@mdi/js`, text key `nav.<name>`; for administrators only via `platform.canWrite`) and the branch that renders the element. If the view follows the period of the header, add it to `PERIOD_VIEWS`.
5. **Texts:** every visible text as a key in `frontend/src/locales/de.json` **and** `en.json`. `test/unit/texts.test.ts` checks for equal keys and no plain text in templates.
6. **Tests:** logic without DOM in `test/unit/`; in the browser a `test/browser/<name>.spec.ts` against the mock server (`harness.ts`, commands in a `*-fake.ts`), with an accessibility check (axe), light and dark, narrow and wide, without fixed waiting times. `views.spec.ts` checks shared criteria over a list of all navigation targets; add the new view there.
7. **Build:** `bash scripts/frontend-pruefen.sh --build`, then `bash scripts/frontend-pruefen.sh`.
8. **Documentation:** [FUNKTIONEN.md](FUNKTIONEN.md) and [FUNKTIONEN.de.md](FUNKTIONEN.de.md).

## Adding a diagnosis rule

Rules are pure functions without input and output in `core/src/azd_core/diagnosis/rules.py`. `assess()` calls the checks per device (`_response`, `_requests`, `_signal`, `_routes`, `_availability`, `_health`, …); each appends reasons to `a.reasons` or recommendations to `a.recommendations`. `rate()` picks exactly one category from them.

1. **Create the reason:** in a suitable check or a new one that `assess()` calls, with `a.reasons.append(_reason(code, certainty=…, cause=…, values=…, reference=…, start=a.start, end=a.end))`. `values` are the measured values, `reference` the limits from the profile (`a.device.settings`) or the engine settings; `certainty` separates fact (`observed`) and assumption (`suspected`). If data is missing, no reason, but "not ratable" (`a.unrated`).
2. **Classify** in the sets at the top of `rules.py`: `EXCLUSION_KEY` (which excludable warning suppresses the reason, otherwise `None`), plus exactly one level: `WATCH_REASONS`, `WARNING_ALWAYS`, `WARNING_IF_PERSISTENT`/`CRITICAL_IF_PERSISTENT` (only if it persists, with `PERSISTENCE_KINDS`) or none at all (then it stays a hint without influence on the category; `INFO_REASONS` only documents such reasons). If it is based on measurements, also in `MEASURED_REASONS` (suppressed below the minimum amount and during the settling time).
3. **Limits:** new limits per device as a profile field in `core/src/azd_core/profiles/fields.py` (with default, range, unit, origin and justification in `origin_note`), network-wide thresholds of the engine in `diagnosis/settings.py`. If the warning is excludable, add its key to `WARNINGS` in `profiles/fields.py`.
4. **Interface:** texts `diag.code.<code>`, `diag.reason.<code>` (with placeholders), if needed `diag.key.<code>` and `diag.warning.<code>` in both locale files; the placeholders are filled by `frontend/src/views/diagnosis-format.ts` (one entry per code in the table `PARAMS`). Then build the bundles.
5. **Tests:** rule in `tests/core/test_diagnosis.py` (applies, just does not apply, too little data, exclusion), if needed a case in `tests/azd_testing/diagnosis_cases.py`; display in `frontend/test/unit/diagnosis.test.ts`.
6. **Documentation:** rule, limits and origin in [DATENMODELL.md](DATENMODELL.md#diagnosis-engine) and [DATENMODELL.de.md](DATENMODELL.de.md#diagnose-engine), for a visible change [FUNKTIONEN.md](FUNKTIONEN.md) and [FUNKTIONEN.de.md](FUNKTIONEN.de.md).

## Origin

AZD is a rebuild of the integration [`z2m_ha`](https://github.com/nphil/z2m_ha). Which parts are derived from it and where the ZeroStack error catalogue under `data/zerostack/` comes from is stated in `NOTICE`.
