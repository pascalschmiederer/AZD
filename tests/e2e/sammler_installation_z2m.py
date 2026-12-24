"""Collector installation against a real, throwaway Zigbee2MQTT 2.x.

Was: Runs the core in production mode with the test MQTT client (tests/e2e/mqtt_client.py)
against a throwaway broker on which a real Zigbee2MQTT container runs (radio replaced
by tests/e2e/z2m_fake_adapter.cjs). ``--expect enabled``: install the shipped collector
through ``collector/install``, check answer, byte-identical code in
``bridge/extensions`` and the collector's own report, check how Zigbee2MQTT words a
rejection, then remove it. ``--expect disabled`` (``advanced.enable_external_js:
false``): AZD shows the reason and sends nothing.
Warum: Checks the installation from the interface against a throwaway Zigbee2MQTT;
started by scripts/sammler-installation-pruefen.sh, never against a real system.

Exit codes: 0 ok, 1 check failed, 2 Zigbee2MQTT did not show up in time.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from typing import Any

from mqtt_client import AiomqttConnector, BrokerConfig

from azd_core.adapters.local import (
    AsyncioTaskRunner,
    LocalEventBus,
    PermissionAuthorizer,
    SystemClock,
)
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest
from azd_core.collector_install import COLLECTOR_NAME, load_bundle
from azd_core.config import CONFIG_SCHEMA_VERSION, parse_config
from azd_core.ports import Permission, Principal
from azd_core.runtime import Core, CoreServices, RuntimeMode

INSTANCE = "00000000-0000-4000-8000-0000000000e3"
ADMIN = Principal("e2e", "E2E", frozenset({Permission.READ, Permission.WRITE}))
problems: list[str] = []


def build_core(host: str, port: int, base: str) -> Core:
    config = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [{"id": INSTANCE, "name": "Z2M", "base_topic": base}],
        }
    )
    clock = SystemClock()
    services = CoreServices(
        clock=clock,
        storage=MemoryStorage(),
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
        connector=AiomqttConnector(clock, BrokerConfig(host, port)),
    )
    return Core(RuntimeMode.PRODUCTION, config, services)


def install_status(core: Core) -> dict[str, Any]:
    instance = next(i for i in core.status()["instances"] if i["id"] == INSTANCE)
    result: dict[str, Any] = instance["collector_install"]
    return result


def check(condition: bool, text: str) -> None:
    print(
        ("ok    " if condition else "FEHLER ") + text, file=sys.stdout if condition else sys.stderr
    )
    if not condition:
        problems.append(text)


async def call(core: Core, command: str, **params: Any) -> tuple[Any, str | None]:
    params.setdefault("instance_id", INSTANCE)
    response = await core.api.handle(ApiRequest("1", command, params), ADMIN)
    return response.result, (response.error.code.value if response.error else None)


async def wait_for(predicate: Any, seconds: float) -> bool:
    async with asyncio.timeout(seconds):
        while not predicate():
            await asyncio.sleep(0.1)
    return True


async def enabled(core: Core) -> None:
    bundle = load_bundle()
    assert bundle is not None
    await wait_for(lambda: install_status(core)["extensions_known"], 30)
    status = install_status(core)
    check(status["blocked"] is None, f"installation possible (blocked={status['blocked']})")
    check(status["external_js"] is True, "bridge/info reports enable_external_js true")
    check(status["state"] == "not_installed", f"state before: {status['state']}")

    result, code = await call(core, "collector/install", version=bundle.version)
    check(code is None, f"collector/install answered without error ({code})")
    check(
        result is not None and result["phase"] == "confirmed",
        f"install confirmed: {result}",
    )
    status = install_status(core)
    installed = status["installed"] or {}
    check(installed.get("sha256") == bundle.sha256, "installed code is byte-identical (SHA-256)")
    check(status["running_version"] == bundle.version, "collector reported the shipped version")
    check(status["state"] == "current", f"state after install: {status['state']}")

    # A second save of the same version: Zigbee2MQTT stops the old copy, a new run reports.
    result, _ = await call(core, "collector/install", version=bundle.version)
    check(result is not None and result["phase"] == "confirmed", f"reinstall confirmed: {result}")

    # How Zigbee2MQTT words a rejection (AZD itself never sends another name or code).
    requester = core.management.requester(INSTANCE)
    reply = await requester.mutate("extension/save", {"name": "x.txt", "code": "1"}, 10)
    check(
        not reply.ok and "extension" in (reply.error or ""),
        f"Zigbee2MQTT rejection carries a text: {reply.error!r}",
    )

    result, code = await call(core, "collector/remove")
    check(
        code is None and result is not None and result["phase"] == "confirmed",
        f"remove confirmed: {result}",
    )
    status = install_status(core)
    check(status["state"] == "not_installed", f"state after remove: {status['state']}")
    check(COLLECTOR_NAME not in str(status["other_copies"]), "no copy left behind")


async def disabled(core: Core) -> None:
    await wait_for(lambda: install_status(core)["external_js"] is False, 30)
    status = install_status(core)
    check(status["blocked"] == "external_js_disabled", f"blocked: {status['blocked']}")
    bundle = load_bundle()
    assert bundle is not None
    sent_before = (core.management.request_stats(INSTANCE) or {}).get("sent", 0)
    _, code = await call(core, "collector/install", version=bundle.version)
    check(code == "unavailable", f"install refused before sending ({code})")
    sent_after = (core.management.request_stats(INSTANCE) or {}).get("sent", 0)
    check(sent_after == sent_before, "nothing was sent")


async def run(args: argparse.Namespace) -> int:
    core = build_core(args.host, args.port, args.base)
    await core.start()
    try:
        try:
            await wait_for(
                lambda: (
                    (core.bridge_mirror(INSTANCE).state == "online")
                    and core.bridge_mirror(INSTANCE).info is not None
                ),
                args.timeout,
            )
        except TimeoutError:
            print("Zigbee2MQTT did not come online in time", file=sys.stderr)
            return 2
        print(f"Zigbee2MQTT {core.bridge_mirror(INSTANCE).info.get('version')} online")  # type: ignore[union-attr]
        await (enabled(core) if args.expect == "enabled" else disabled(core))
    finally:
        await core.stop(5)
    return 1 if problems else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--base", default="zigbee2mqtt")
    parser.add_argument("--expect", choices=("enabled", "disabled"), required=True)
    parser.add_argument("--timeout", type=float, default=90.0)
    return asyncio.run(run(parser.parse_args()))


if __name__ == "__main__":
    sys.exit(main())
