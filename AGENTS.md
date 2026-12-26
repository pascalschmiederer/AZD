# Guidelines for contributors and AI agents

These rules apply to everyone who changes this repository, people and AI coding agents alike. Read them completely before you start. How to open issues and pull requests: [CONTRIBUTING.md](CONTRIBUTING.md).

## Scope of the project

- AZD (Advanced Zigbee Diagnostics) is a Home Assistant integration for Zigbee2MQTT. Home Assistant is the only supported platform; do not add standalone, Docker or other runtimes.
- The collector `azd_collector` (in `z2m_extension/`) and the core talk through the collector contract in [docs/SAMMLER_VERTRAG.md](docs/SAMMLER_VERTRAG.md). Keep changes compatible with it; a breaking change needs a new contract version and must be discussed in an issue first.
- Architecture, modules and dependency rules: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md). Getting started for developers: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).

## Language

- Code, identifiers, comments, docstrings, commit messages and pull requests in English. Keep names that are prescribed by APIs, tools or existing code.
- `README.md` is English, `README.de.md` German; both have the same content. The same applies to every file in `docs/`: `docs/X.md` is English, `docs/X.de.md` German. If you change one, change the other, or say in the pull request that a translation is still missing.
- User interface texts live in `frontend/src/locales/en.json` and `de.json`; add every new text to both. A text that tells the user where to click (an arrow path such as "Settings → System", the gear, "Configure") needs a check in `tests/ha/test_ui_instructions.py` that this place exists.

## Documentation and version

- Change the documentation together with the code it describes (README, `docs/`).
- Add every change users notice (new feature, changed behaviour or text, fixed bug) to `CHANGELOG.md` and `CHANGELOG.de.md` under "Unreleased" / "Unveröffentlicht". Leave out tests, CI and tooling. The release process moves these entries into the section of the new version, which becomes the text of the GitHub release.
- Do not change the version. `VERSION` and all version fields derived from it (manifest, Python packages, frontend) are set only by the release process.

## Structure

- When a change touches a large module, check whether it still has one clear responsibility. Split by responsibility only, never just because of its length.
- Keep the boundaries between data capture, storage, diagnosis, API and presentation; a split must not add dependencies across these layers.

## Tests and checks

- Add tests where they matter: relevant behaviour, error cases, security boundaries. Put them next to the existing ones (`tests/`, `frontend/test/`, `z2m_extension/test/`).
- Run everything with `tmp/` as working directory: `bash scripts/im-tmp.sh COMMAND …`. Caches, builds, test data and reports stay under `tmp/`. Only `tmp/.gitkeep` is versioned; never add anything else from `tmp/`.
- One-time setup: `bash scripts/entwicklung-einrichten.sh` (Python 3.14). Before a pull request `bash scripts/pruefen.sh` must pass. The collector and frontend checks need Docker; without Docker they are skipped with a notice, so say in the pull request which checks ran.
- Pull requests must pass the **Validate** and **Tests** workflows on GitHub (`.github/workflows/`). Locally, `bash scripts/pruefen.sh` with Docker runs the same checks; the workflows add hassfest, the Marketplace check (`hacs/action`) and Home Assistant's newest beta, and run the browser tests in Chromium only.
- After changes under `frontend/src/` rebuild the checked-in bundles with `bash scripts/frontend-pruefen.sh --build`.
- Tests and scripts must not create, change or delete files outside the repository.

## No real network data

- Never commit data from a real Zigbee network: no real device names, IEEE addresses, network addresses, PAN IDs, extended PAN IDs, network keys, IP addresses, host names, MQTT topics of a real setup, user names, tokens or passwords.
- This applies to tests, test data, fixtures, documentation, logs, screenshots and issue attachments. Use made-up or anonymised data only (for example the export in AZD's settings, which pseudonymises, and then check the result by hand).

## Deleting files safely

- Delete files in scripts only through `scripts/safe_delete.py`, which checks paths against fixed bases inside the repository and offers `--dry-run`.
- Never delete outside the repository, the repository root, `.git` or a whole base folder. Quote paths, separate them with `--`, no wildcards on unchecked variables, no blind `rm -rf`.
- Treat `git clean`, `git reset --hard` and similar commands the same way.
