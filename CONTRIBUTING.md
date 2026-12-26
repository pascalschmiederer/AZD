# Contributing to AZD

Thank you for helping. Please read [AGENTS.md](AGENTS.md) first; its rules apply to every change, whether written by a person or an AI agent.

## Issues

- Report bugs and ideas at https://github.com/pascalschmiederer/AZD/issues. For a wrong rating or a fault, attach an export from a full recording (see "Reporting a problem" in the README).
- For a bug, give the versions of AZD, Home Assistant and Zigbee2MQTT, the coordinator type, what you did, what you expected and what happened.
- Do not attach logs, exports or screenshots that show real device names, addresses, network keys, host names or credentials. Remove or replace them first.

## Pull requests

1. Open an issue first for larger changes, and always for changes to the collector contract.
2. Keep a pull request to one topic and describe what changes and why.
3. Update the documentation with the code; keep `README.md` and `README.de.md` in step. Add changes users notice to `CHANGELOG.md` and `CHANGELOG.de.md` under "Unreleased".
4. Do not change `VERSION` or other version fields.
5. Run the checks and state the result in the pull request:

```bash
bash scripts/entwicklung-einrichten.sh   # once
bash scripts/pruefen.sh                  # all checks; collector and frontend need Docker
```

Pull requests must pass the Validate and Tests workflows; they start on every push and pull request. Locally, `bash scripts/pruefen.sh` with Docker runs the same checks; only hassfest, the Marketplace check (`hacs/action`) and the test against Home Assistant's newest beta run on GitHub alone.

Details on the layout, the checks and common extensions: [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).

By contributing you agree that your contribution is licensed under the MIT License of this repository.
