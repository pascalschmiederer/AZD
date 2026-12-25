"""Install, update and remove the collector from the interface (docs/API.md).

Runs against a simulated Zigbee2MQTT that behaves like lib/extension/externalJS.ts of
Zigbee2MQTT 2.14.4: ``extension/save`` publishes ``bridge/extensions`` (retained, name
and code of every extension) before it answers, an error answer carries a text, and with
``enable_external_js: false`` nothing answers. Nothing reaches a network.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
from collections.abc import Awaitable, Callable, Mapping
from pathlib import Path
from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.collector_install import (
    COLLECTOR_NAME,
    compare_versions,
    load_bundle,
    version_key,
)
from azd_core.ports import InboundMessage, Principal, TransportKind
from azd_core.runtime import Core, RuntimeMode
from azd_testing import RecordingTransport
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

ROOT = Path(__file__).resolve().parents[2]
BASE = "zigbee2mqtt"
NOW = 1_766_400_000_000
FOREIGN_CODE = "class Other { start() {} } // secret-token-1234"


class Z2M(SimulatedZ2M):
    """Simulated Zigbee2MQTT with external extensions (Zigbee2MQTT 2.x)."""

    def __init__(self) -> None:
        super().__init__(BASE)
        self.files: dict[str, str] = {"other.js": FOREIGN_CODE}
        #: What the collector reports after a save: its version, or None (silent).
        self.collector_reports: str | None = "same"
        self.tamper = False
        self.runs = 0
        self.answers["extension/save"] = self._save
        self.answers["extension/remove"] = self._remove

    def _publish_extensions(self) -> None:
        listed = [{"name": n, "code": c} for n, c in self.files.items()]
        self._later("bridge/extensions", listed)

    def _save(self, body: Mapping[str, Any]) -> tuple[str, Mapping[str, Any], str | None]:
        name, code = body["name"], body["code"]
        self.files[name] = code + ("\n// changed" if self.tamper else "")
        self._publish_extensions()
        version = None
        for line in code.splitlines():
            if line.startswith('var VERSION = "'):
                version = line.split('"')[1]
        if self.collector_reports is not None and version is not None:
            reported = version if self.collector_reports == "same" else self.collector_reports
            self.runs += 1
            self._batch_later(reported, f"run-{self.runs}")
        return "ok", {}, None

    def _remove(self, body: Mapping[str, Any]) -> tuple[str, Mapping[str, Any], str | None]:
        name = body["name"]
        if name not in self.files:
            return "error", {}, f"{name} (/app/data/external_extensions/{name}) doesn't exists"
        del self.files[name]
        self._publish_extensions()
        return "ok", {}, None

    def _batch_later(self, version: str, run: str) -> None:
        async def deliver() -> None:
            await asyncio.sleep(0.005)
            await self.batch(version, run)

        task = asyncio.get_running_loop().create_task(deliver())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def batch(
        self, version: str, run: str, *, capabilities: bool = True, seq: int = 0
    ) -> None:
        events = (
            [{"type": "capabilities", "t": NOW, "caps": {"frames": "available"}}]
            if capabilities
            else []
        )
        body = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": run, "version": version},
            "seq": seq,
            "sent_at": NOW,
            "events": events,
        }
        topic = f"{BASE}/bridge/azd/events"
        await self.inject(InboundMessage(topic, json.dumps(body).encode(), False, NOW))


class Harness:
    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = Z2M()
        core.attach_transport(INSTANCE_ID, self.z2m)
        self.events: list[Any] = []
        core.subscribe_updates(self.events.append)
        core.collector_install.time_scale = 0.01  # 30 s -> 0.3 s

    async def call(self, command: str, principal: Principal = WRITER, **params: Any) -> Any:
        params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    def status(self) -> dict[str, Any]:
        result: dict[str, Any] = self.core.status()["instances"][0]["collector_install"]
        return result

    def saves(self) -> list[dict[str, Any]]:
        return [body for path, body in self.z2m.requests if path == "extension/save"]


def _info(version: str = "2.14.4", external_js: bool | None = True) -> dict[str, Any]:
    advanced: dict[str, Any] = {"last_seen": "ISO_8601"}
    if external_js is not None:
        advanced["enable_external_js"] = external_js
    return {"version": version, "log_level": "info", "config": {"advanced": advanced}}


def _run(
    make_core: CoreFactory,
    body: Callable[[Harness], Awaitable[None]],
    *,
    info: dict[str, Any] | None = None,
    extensions: bool = True,
    mode: RuntimeMode = RuntimeMode.TEST,
) -> None:
    async def main() -> None:
        harness = Harness(make_core(mode=mode))
        await harness.core.start()
        await harness.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await harness.z2m.send("bridge/info", info or _info(), retained=True)
        if extensions:
            listed = [{"name": n, "code": c} for n, c in harness.z2m.files.items()]
            await harness.z2m.send("bridge/extensions", listed, retained=True)
        await body(harness)
        await harness.z2m.settle()
        await harness.core.stop()

    asyncio.run(main())


def _bundle() -> Any:
    bundle = load_bundle()
    assert bundle is not None
    return bundle


# -- the shipped bundle ----------------------------------------------------------------------


def test_bundle_ships_in_the_core_with_the_project_version() -> None:
    bundle = _bundle()
    raw = (ROOT / "core/src/azd_core/bundles" / COLLECTOR_NAME).read_bytes()
    assert bundle.sha256 == hashlib.sha256(raw).hexdigest()
    assert bundle.size == len(raw)
    assert bundle.version == (ROOT / "VERSION").read_text().strip()
    assert bundle.code.encode("utf-8") == raw


def test_version_order() -> None:
    assert compare_versions("0.0.54", "0.0.55") == -1
    assert compare_versions("0.0.55", "0.0.55") == 0
    assert compare_versions("0.1.0", "0.0.99") == 1
    assert compare_versions("0.1.0-beta.2", "0.1.0") == -1
    assert compare_versions("0.1.0-beta.2", "0.1.0-beta.1") == 1
    # Development builds sort before the version they lead to and after the one before.
    assert compare_versions("1.0.0-beta.8.dev3", "1.0.0-beta.8") == -1
    assert compare_versions("1.0.0-beta.8.dev3", "1.0.0-beta.8.dev2") == 1
    assert compare_versions("1.0.0-beta.8.dev1", "1.0.0-beta.7") == 1
    assert compare_versions("1.0.1-dev2", "1.0.1") == -1
    assert compare_versions("1.0.1-dev2", "1.0.0") == 1
    assert compare_versions("1.0.0-beta.8.dev3", "1.0.0-beta.8.dev3") == 0
    assert compare_versions("x", "0.0.1") is None
    assert version_key(None) is None


# -- commands and permissions ----------------------------------------------------------------


def test_commands_need_write(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        for name in ("collector/install", "collector/remove"):
            spec = h.core.api.spec(name)
            assert spec is not None
            assert spec.permission.value == "write"
            assert spec.kind.value == "action"
            assert spec.impact.value == "none"
        version = _bundle().version
        assert await h.call("collector/install", READER, version=version) == (None, "forbidden")
        assert await h.call("collector/remove", READER) == (None, "forbidden")
        assert h.z2m.requests == []

    _run(make_core, body)


# -- install ---------------------------------------------------------------------------------


def test_install_sends_only_the_shipped_code_and_waits_for_the_collector(
    make_core: CoreFactory,
) -> None:
    async def body(h: Harness) -> None:
        bundle = _bundle()
        assert h.status()["state"] == "not_installed"
        assert h.status()["blocked"] is None
        result, code = await h.call(
            "collector/install", version=bundle.version, code="evil()", name="x.js"
        )
        assert code is None
        assert result["phase"] == "confirmed", result
        assert result["action"] == "install"
        (save,) = h.saves()
        # Fixed name and the shipped bytes, whatever the request carried (criterion 3).
        assert save["name"] == COLLECTOR_NAME
        assert save["code"] == bundle.code
        assert isinstance(save["transaction"], str)
        status = h.status()
        assert status["state"] == "current"
        assert status["installed"]["matches_bundle"] is True
        assert status["installed"]["sha256"] == bundle.sha256
        assert status["running_version"] == bundle.version
        phases = [
            e.data["operation"]["phase"]
            for e in h.events
            if e.type == "collector_install_changed" and e.data["operation"]
        ]
        assert phases == ["sending", "verifying", "confirmed"]

    _run(make_core, body)


def test_other_extensions_are_never_returned(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        text = json.dumps(h.core.status())
        assert "secret-token-1234" not in text
        assert "Other" not in text

    _run(make_core, body)


def test_rejection_shows_the_text_of_zigbee2mqtt(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.answers["extension/save"] = lambda b: (
            "error",
            {},
            "azd_collector.cjs contains invalid code: boom",
        )
        result, code = await h.call("collector/install", version=_bundle().version)
        assert code is None
        assert result["phase"] == "failed"
        assert result["reason"] == "z2m_rejected"
        assert result["error"] == "azd_collector.cjs contains invalid code: boom"

    _run(make_core, body)


def test_no_answer_is_a_timeout(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.answers["extension/save"] = lambda b: None
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert (result["phase"], result["reason"]) == ("timeout", "z2m_no_answer")
        # The next attempt is possible again.
        assert h.status()["operation"]["phase"] == "timeout"

    _run(make_core, body, info=_info(external_js=None))


def test_silent_collector_is_a_timeout(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.collector_reports = None
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert (result["phase"], result["reason"]) == ("timeout", "collector_silent")

    _run(make_core, body)


def test_collector_with_another_version_is_not_success(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.collector_reports = "0.0.1"
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert (result["phase"], result["reason"]) == ("timeout", "collector_silent")

    _run(make_core, body)


def test_old_batches_of_the_previous_run_do_not_count(make_core: CoreFactory) -> None:
    """Reinstalling the same version needs a batch of a new run with capabilities."""

    async def body(h: Harness) -> None:
        version = _bundle().version
        await h.z2m.batch(version, "old-run")
        h.z2m.collector_reports = None
        task = asyncio.create_task(h.call("collector/install", version=version))
        await asyncio.sleep(0.05)
        await h.z2m.batch(version, "old-run", capabilities=True)
        result, _ = await task
        assert (result["phase"], result["reason"]) == ("timeout", "collector_silent")

    _run(make_core, body)


def test_installed_code_must_be_byte_identical(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.tamper = True
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert (result["phase"], result["reason"]) == ("failed", "code_mismatch")
        assert h.status()["state"] == "modified"

    _run(make_core, body)


def test_confirmed_version_must_be_the_shipped_one(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert await h.call("collector/install", version="0.0.1") == (None, "invalid_request")
        assert await h.call("collector/install") == (None, "invalid_request")
        assert h.z2m.requests == []

    _run(make_core, body)


def test_second_install_while_one_runs_is_refused(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        version = _bundle().version
        h.z2m.answers["extension/save"] = lambda b: None
        first = asyncio.create_task(h.call("collector/install", version=version))
        await asyncio.sleep(0.01)
        assert await h.call("collector/install", version=version) == (None, "unavailable")
        await first
        assert len(h.saves()) == 1

    _run(make_core, body)


# -- versions --------------------------------------------------------------------------------


def _with_installed(h: Harness, version: str, extra: str = "") -> list[dict[str, str]]:
    code = _bundle().code.replace(
        f'var VERSION = "{_bundle().version}";', f'var VERSION = "{version}";'
    )
    h.z2m.files[COLLECTOR_NAME] = code + extra
    return [{"name": n, "code": c} for n, c in h.z2m.files.items()]


def test_update_available_and_modified(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        older = _with_installed(h, "0.0.1", "\n// older code")
        await h.z2m.send("bridge/extensions", older, retained=True)
        assert h.status()["state"] == "update_available"
        assert h.status()["installed"]["version"] == "0.0.1"
        assert h.status()["installed"]["matches_bundle"] is False
        same = _with_installed(h, _bundle().version, "\n// edited by hand")
        await h.z2m.send("bridge/extensions", same, retained=True)
        assert h.status()["state"] == "modified"
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert result["phase"] == "confirmed"
        assert result["action"] == "update"
        assert h.status()["state"] == "current"

    _run(make_core, body)


def test_another_version_number_is_not_current(make_core: CoreFactory) -> None:
    """User decision 2026-12-24: another version than the shipped one is not current, even
    with the same code (collector 0.0.66 and 0.0.70 differed only in the version line)."""

    async def body(h: Harness) -> None:
        for version, state in (("0.0.1", "update_available"), ("99.0.0", "newer_installed")):
            await h.z2m.send("bridge/extensions", _with_installed(h, version), retained=True)
            assert h.status()["state"] == state, version
            assert h.status()["installed"]["version"] == version
            assert h.status()["installed"]["same_code"] is True
            assert h.status()["installed"]["matches_bundle"] is False

    _run(make_core, body)


async def _auto_on(h: Harness) -> None:
    request = ApiRequest("1", "operations/settings/update", {"collector_auto_update": 1})
    response = await h.core.api.handle(request, WRITER)
    assert response.error is None, response.error


async def _until(check: Callable[[], bool], timeout: float = 3.0) -> None:
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    while not check():
        assert loop.time() < deadline, "timed out"
        await asyncio.sleep(0.01)


def test_automatic_update_installs_the_shipped_version(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send("bridge/extensions", _with_installed(h, "0.0.1"), retained=True)
        await asyncio.sleep(0.5)
        assert h.saves() == []  # off by default
        await _auto_on(h)
        await _until(lambda: (h.status()["operation"] or {}).get("phase") == "confirmed")
        assert h.status()["state"] == "current"
        assert len(h.saves()) == 1
        # Once current, nothing more is sent.
        await asyncio.sleep(0.5)
        assert len(h.saves()) == 1

    _run(make_core, body)


def test_automatic_update_replaces_a_newer_version_too(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await _auto_on(h)
        await h.z2m.send("bridge/extensions", _with_installed(h, "99.0.0"), retained=True)
        await _until(lambda: h.status()["state"] == "current")
        assert len(h.saves()) == 1

    _run(make_core, body)


def test_automatic_update_leaves_missing_and_changed_collectors(make_core: CoreFactory) -> None:
    """No collector installed, or the shipped version edited by hand: nothing is sent."""

    async def body(h: Harness) -> None:
        await _auto_on(h)
        await asyncio.sleep(0.5)
        assert h.status()["state"] == "not_installed"
        same = _with_installed(h, _bundle().version, "\n// edited by hand")
        await h.z2m.send("bridge/extensions", same, retained=True)
        await asyncio.sleep(0.5)
        assert h.status()["state"] == "modified"
        assert h.saves() == []

    _run(make_core, body)


def test_automatic_update_tries_each_bundle_once(make_core: CoreFactory) -> None:
    """A failed attempt stays visible and is not repeated in a loop."""

    async def body(h: Harness) -> None:
        h.z2m.collector_reports = None  # the collector stays silent after the save
        await h.z2m.send("bridge/extensions", _with_installed(h, "0.0.1"), retained=True)
        await _auto_on(h)
        await _until(lambda: (h.status()["operation"] or {}).get("phase") == "timeout")
        await h.z2m.send("bridge/extensions", _with_installed(h, "0.0.1"), retained=True)
        await asyncio.sleep(0.5)
        assert len(h.saves()) == 1

    _run(make_core, body)


def test_newer_collector_is_not_downgraded_without_consent(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        newer = _with_installed(h, "99.0.0", "\n// newer code")
        await h.z2m.send("bridge/extensions", newer, retained=True)
        assert h.status()["state"] == "newer_installed"
        version = _bundle().version
        assert await h.call("collector/install", version=version) == (None, "invalid_request")
        assert h.saves() == []
        result, _ = await h.call("collector/install", version=version, allow_downgrade=True)
        assert result["phase"] == "confirmed"

    _run(make_core, body)


def test_unknown_installed_version_needs_consent(make_core: CoreFactory) -> None:
    """A version AZD cannot order may be newer: replacing it needs allow_downgrade."""

    async def body(h: Harness) -> None:
        dev = _with_installed(h, "0.2.0-dev", "\n// other code")
        await h.z2m.send("bridge/extensions", dev, retained=True)
        assert h.status()["state"] == "unknown_version"
        version = _bundle().version
        assert await h.call("collector/install", version=version) == (None, "invalid_request")
        assert h.saves() == []
        result, _ = await h.call("collector/install", version=version, allow_downgrade=True)
        assert result["phase"] == "confirmed"

    _run(make_core, body)


def test_without_extension_list_the_running_version_counts(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert h.status()["state"] == "unknown"
        await h.z2m.batch("0.0.1", "r1")
        assert h.status()["state"] == "update_available"
        assert h.status()["installed"] is None

    _run(make_core, body, extensions=False)


def test_copy_under_another_name_is_reported_by_name(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.files["azd_collector.js"] = _bundle().code
        listed = [{"name": n, "code": c} for n, c in h.z2m.files.items()]
        await h.z2m.send("bridge/extensions", listed, retained=True)
        assert h.status()["other_copies"] == ["azd_collector.js"]
        assert h.status()["state"] == "not_installed"
        # The self-diagnosis warns of it, and the warning goes with the copy.
        diagnosis = h.core.status()["instances"][0]["self_diagnosis"]
        assert "collector_copy" in diagnosis["warnings"]
        del h.z2m.files["azd_collector.js"]
        listed = [{"name": n, "code": c} for n, c in h.z2m.files.items()]
        await h.z2m.send("bridge/extensions", listed, retained=True)
        diagnosis = h.core.status()["instances"][0]["self_diagnosis"]
        assert "collector_copy" not in diagnosis["warnings"]

    _run(make_core, body)


# -- refused before sending (criterion 5) ----------------------------------------------------


def test_disabled_external_js_is_shown_and_nothing_is_sent(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert h.status()["blocked"] == "external_js_disabled"
        assert h.status()["external_js"] is False
        result = await h.call("collector/install", version=_bundle().version)
        assert result == (None, "unavailable")
        assert h.z2m.requests == []

    _run(make_core, body, info=_info(external_js=False), extensions=False)


def test_zigbee2mqtt_1_is_refused(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert h.status()["blocked"] == "z2m_too_old"
        assert await h.call("collector/install", version=_bundle().version) == (
            None,
            "unavailable",
        )
        await h.z2m.send("bridge/info", _info(version="1.42.0-dev"), retained=True)
        assert h.status()["blocked"] == "z2m_too_old"
        await h.z2m.send("bridge/info", _info(version="2.0.0-dev"), retained=True)
        assert h.status()["blocked"] is None
        assert h.z2m.requests == []

    _run(make_core, body, info=_info(version="1.42.0"))


@pytest.mark.parametrize("kind", ["mode", "transport"])
def test_replay_never_sends(make_core: CoreFactory, kind: str) -> None:
    async def main() -> None:
        core = make_core(RuntimeMode.REPLAY if kind == "mode" else RuntimeMode.TEST)
        transport = RecordingTransport(TransportKind.REPLAY)
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        info = json.dumps(_info()).encode()
        await transport.inject(InboundMessage(f"{BASE}/bridge/info", info, True, NOW))
        status = core.status()["instances"][0]["collector_install"]
        assert status["blocked"] == "replay"
        for name in ("collector/install", "collector/remove"):
            params = {"instance_id": INSTANCE_ID, "version": _bundle().version}
            response = await core.api.handle(ApiRequest("1", name, params), WRITER)
            assert response.error is not None
            assert response.error.code.value == "unavailable", name
        assert transport.published == []
        await core.stop()

    asyncio.run(main())


def test_unknown_instance_is_not_found(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        version = _bundle().version
        assert await h.call("collector/install", instance_id="nope", version=version) == (
            None,
            "not_found",
        )
        assert await h.call("collector/remove", instance_id="nope") == (None, "not_found")
        assert "nope" not in h.core.collector_install._instances

    _run(make_core, body)


def test_offline_zigbee2mqtt_is_refused(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send("bridge/state", {"state": "offline"}, retained=True)
        assert h.status()["blocked"] == "z2m_offline"
        version = _bundle().version
        assert await h.call("collector/install", version=version) == (None, "unavailable")
        assert h.z2m.requests == []

    _run(make_core, body)


# -- remove ----------------------------------------------------------------------------------


def test_remove(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert await h.call("collector/remove") == (None, "invalid_request")
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert result["phase"] == "confirmed"
        result, code = await h.call("collector/remove")
        assert code is None
        assert (result["phase"], result["action"]) == ("confirmed", "remove")
        assert h.z2m.requests[-1] == (
            "extension/remove",
            {"name": COLLECTOR_NAME, "transaction": h.z2m.requests[-1][1]["transaction"]},
        )
        assert h.status()["state"] == "not_installed"
        assert "other.js" in h.z2m.files

    _run(make_core, body)


def test_remove_error_text(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.files[COLLECTOR_NAME] = _bundle().code
        h.z2m.answers["extension/remove"] = lambda b: ("error", {}, "permission denied")
        result, _ = await h.call("collector/remove")
        assert (result["phase"], result["error"]) == ("failed", "permission denied")

    _run(make_core, body, extensions=False)


def test_remove_still_listed_is_a_timeout(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send("bridge/extensions", _with_installed(h, _bundle().version), retained=True)
        h.z2m.answers["extension/remove"] = lambda b: ("ok", {}, None)
        result, _ = await h.call("collector/remove")
        assert (result["phase"], result["reason"]) == ("timeout", "still_listed")

    _run(make_core, body)


# -- robustness ------------------------------------------------------------------------------


def test_closed_caller_does_not_leave_the_operation_running(make_core: CoreFactory) -> None:
    """A closed browser tab cancels the request, not the operation (criterion 2)."""

    async def body(h: Harness) -> None:
        version = _bundle().version
        h.z2m.collector_reports = None
        call = asyncio.create_task(h.call("collector/install", version=version))
        for _ in range(100):
            await asyncio.sleep(0.005)
            operation = h.status()["operation"]
            if operation and operation["phase"] == "verifying":
                break
        call.cancel()
        for _ in range(200):
            await asyncio.sleep(0.01)
            if h.status()["operation"]["phase"] not in ("sending", "verifying"):
                break
        operation = h.status()["operation"]
        assert (operation["phase"], operation["reason"]) == ("timeout", "collector_silent")
        h.z2m.collector_reports = "same"
        result, _ = await h.call("collector/install", version=version)
        assert result["phase"] == "confirmed"

    _run(make_core, body)


def test_saved_but_not_listed_is_a_timeout(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        def save(b: Mapping[str, Any]) -> tuple[str, Mapping[str, Any], str | None]:
            h.z2m._publish_extensions()
            return "ok", {}, None

        h.z2m.answers["extension/save"] = save
        result, _ = await h.call("collector/install", version=_bundle().version)
        assert (result["phase"], result["reason"]) == ("timeout", "not_listed")

    _run(make_core, body)


def test_capabilities_must_come_from_the_new_run(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        version = _bundle().version
        h.z2m.collector_reports = None
        call = asyncio.create_task(h.call("collector/install", version=version))
        await asyncio.sleep(0.05)
        await h.z2m.batch(version, "new-run", capabilities=False, seq=1)
        await h.z2m.batch(version, "old-run", capabilities=True, seq=2)
        await h.z2m.batch(version, "new-run", capabilities=False, seq=3)
        result, _ = await call
        assert (result["phase"], result["reason"]) == ("timeout", "collector_silent")

    _run(make_core, body)


def test_change_in_zigbee2mqtt_is_pushed(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.events.clear()
        await h.z2m.send("bridge/extensions", _with_installed(h, "0.0.1"), retained=True)
        assert [e.type for e in h.events].count("collector_install_changed") == 1
        await h.z2m.send("bridge/extensions", _with_installed(h, "0.0.1"), retained=True)
        assert [e.type for e in h.events].count("collector_install_changed") == 1

    _run(make_core, body)
