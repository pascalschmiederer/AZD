"""Install, update and remove the collector from the AZD interface.

AZD ships the built collector ``azd_collector.cjs`` as package data
(``azd_core/bundles/``), so the Home Assistant integration carries
the same bytes. It is installed with the means of Zigbee2MQTT 2.x itself:
``bridge/request/extension/save`` with ``{"name", "code"}`` and
``bridge/request/extension/remove`` with ``{"name"}``. Zigbee2MQTT writes the file to
``external_extensions``, loads it without a restart, answers on
``bridge/response/extension/<op>`` (``status`` ``ok`` or ``error`` with a text) and
publishes ``bridge/extensions`` (retained, every external extension with its code).
With ``advanced.enable_external_js: false`` Zigbee2MQTT does not answer at all
(lib/controller.ts and lib/extension/externalJS.ts of Zigbee2MQTT 2.14.4).

Rules: only the shipped collector under its fixed name is ever sent, never
code from a request; the caller names the version it confirmed; a newer installed
collector is only replaced with ``allow_downgrade``; success means Zigbee2MQTT
answered ``ok``, ``bridge/extensions`` carries byte-identical code (SHA-256) and the
collector reported itself with the expected version and its capabilities from a new
run. Code of other extensions is only hashed and never stored, logged or returned.

Another version than the shipped one counts as not current, even if only the version
line differs (user decision 2026-12-24: the panel says when the collector does not
match AZD). With the setting ``collector_auto_update`` AZD installs the shipped
collector by itself once per bundle and instance when another version is installed;
never when none is installed, never over a changed copy of the same version.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from collections.abc import Coroutine, Mapping
from dataclasses import dataclass
from importlib import resources
from typing import TYPE_CHECKING, Any

from .api import (
    ApiEvent,
    ApiInputError,
    ApiUnavailableError,
    command,
)
from .bridge_requests import BridgeBusyError, BridgeClosedError, BridgeTimeoutError
from .params import bool_param, instance_param
from .payload import parse_json
from .ports import InboundMessage, SafetyError, TransportKind

if TYPE_CHECKING:
    from .ingest.normalizer import Normalizer
    from .runtime import Core

_LOGGER = logging.getLogger(__name__)

#: File name of the collector in Zigbee2MQTT (docs/SAMMLER_INSTALLATION.md).
COLLECTOR_NAME = "azd_collector.cjs"
#: Seconds AZD waits for the answer of Zigbee2MQTT (write file, load module).
SAVE_TIMEOUT_S = 30.0
REMOVE_TIMEOUT_S = 30.0
#: Seconds AZD waits after the answer for the collector to report itself (it sends
#: its capabilities with the first batch, at most 5 s after the start).
VERIFY_TIMEOUT_S = 60.0
#: Seconds AZD waits after a removal for ``bridge/extensions`` without the collector.
REMOVE_VERIFY_S = 10.0
#: Largest ``bridge/info`` and ``bridge/extensions`` looked at.
MAX_INFO_PAYLOAD = 2 * 1024 * 1024
MAX_EXTENSIONS_PAYLOAD = 16 * 1024 * 1024
#: Version line of the built collector (esbuild output of z2m_extension/src/version.ts).
_VERSION_LINE = re.compile(r'^var VERSION = "([0-9A-Za-z.+-]{1,64})";$', re.M)
_SEMVER = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+)(?:\.dev(\d+))?|-dev(\d+))?$")
#: Major version of Zigbee2MQTT, also of ``1.42.0-dev`` or ``2.0.0-dev``.
_MAJOR = re.compile(r"^\s*v?(\d+)\.")
#: Marker of the collector in code installed under another name.
_MARKER = "azd_collector"

PHASES_ACTIVE = ("sending", "verifying")
#: States in which the automatic update installs the shipped collector.
AUTO_STATES = ("update_available", "newer_installed", "unknown_version")
#: Seconds after a change before the automatic update starts (Zigbee2MQTT sends
#: ``bridge/info`` and ``bridge/extensions`` one after the other after its start).
AUTO_UPDATE_DELAY_S = 30.0


@dataclass(frozen=True, slots=True)
class CollectorBundle:
    """The collector shipped with this AZD."""

    code: str
    sha256: str
    version: str
    size: int
    #: Hash of the code without its version line (see ``code_digest``).
    digest: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {"version": self.version, "sha256": self.sha256, "size": self.size}


def load_bundle() -> CollectorBundle | None:
    """The shipped collector, or ``None`` if it is missing or unreadable."""
    try:
        raw = resources.files(__package__).joinpath("bundles", COLLECTOR_NAME).read_bytes()
        code = raw.decode("utf-8")
    except (OSError, UnicodeDecodeError) as err:
        _LOGGER.warning("collector bundle not available: %s", type(err).__name__)
        return None
    version = code_version(code)
    if version is None:
        _LOGGER.warning("collector bundle carries no version")
        return None
    return CollectorBundle(
        code, hashlib.sha256(raw).hexdigest(), version, len(raw), code_digest(code)
    )


def code_digest(code: str) -> str:
    """SHA-256 of ``code`` without its version line.

    Every release carries the project version in the collector (AGENTS.md), even when
    its code did not change. Two collectors with the same digest behave the same, so
    an older number alone is no reason to update (real test 2026-12-23).
    """
    return hashlib.sha256(_VERSION_LINE.sub("", code).encode("utf-8")).hexdigest()


def code_version(code: str) -> str | None:
    """Version written into a built collector, ``None`` if there is none."""
    match = _VERSION_LINE.search(code)
    return match.group(1) if match else None


def version_key(version: str | None) -> tuple[int, int, int, int, int] | None:
    """Sort key of ``X.Y.Z``, ``X.Y.Z-beta.N``, ``X.Y.Z-beta.N.devM`` or ``X.Y.Z-devM``.

    A beta sorts before its release, a development build before the version it leads to.
    """
    match = _SEMVER.match(version or "")
    if match is None:
        return None
    beta = match.group(4)
    dev = match.group(5) or match.group(6)
    last = 1 << 30
    return (
        int(match.group(1)),
        int(match.group(2)),
        int(match.group(3)),
        int(beta) if beta is not None else last,
        int(dev) if dev is not None else last,
    )


def compare_versions(installed: str | None, shipped: str) -> int | None:
    """-1 older, 0 equal, 1 newer than the shipped one; ``None`` if not comparable."""
    a, b = version_key(installed), version_key(shipped)
    if a is None or b is None:
        return None
    return (a > b) - (a < b)


@dataclass(slots=True)
class _Instance:
    """What AZD knows about the collector of one instance."""

    #: ``advanced.enable_external_js`` from ``bridge/info``; ``None`` if not reported.
    external_js: bool | None = None
    #: Zigbee2MQTT version from ``bridge/info``.
    z2m_version: str | None = None
    #: Whether ``bridge/extensions`` was received (Zigbee2MQTT 2.x with external JS).
    extensions_known: bool = False
    #: Our collector in ``bridge/extensions``: hash and version of its code.
    installed_sha256: str | None = None
    installed_digest: str | None = None
    installed_version: str | None = None
    installed: bool = False
    #: Other extensions that look like a copy of the collector (names only).
    other_copies: tuple[str, ...] = ()
    operation: dict[str, Any] | None = None
    changed: asyncio.Event | None = None
    #: The running operation; it belongs to the core, not to the request that started
    #: it, so a closed browser tab cannot leave it half done.
    task: asyncio.Task[dict[str, Any]] | None = None
    #: Automatic update: waiting to start, and the bundle (SHA-256) last tried.
    auto_pending: bool = False
    auto_tried: str | None = None

    def wake(self) -> None:
        if self.changed is not None:
            self.changed.set()


class CollectorInstaller:
    """Collector installation of all instances."""

    def __init__(self, core: Core) -> None:
        self._core = core
        self._bundle: CollectorBundle | None = None
        self._bundle_loaded = False
        self._instances: dict[str, _Instance] = {}
        #: Scale of all waiting times (tests make them short).
        self.time_scale = 1.0

    @property
    def bundle(self) -> CollectorBundle | None:
        """The shipped collector (read once)."""
        if not self._bundle_loaded:
            self._bundle = _SHIPPED_BUNDLE
            self._bundle_loaded = True
        return self._bundle

    def _state(self, instance_id: str) -> _Instance:
        state = self._instances.get(instance_id)
        if state is None:
            state = self._instances[instance_id] = _Instance()
        return state

    def forget(self, instance_id: str) -> None:
        """Instance removed or its base topic changed: start again from nothing."""
        state = self._instances.pop(instance_id, None)
        if state is not None:
            state.wake()

    # -- input ------------------------------------------------------------------------

    def on_message(self, instance_id: str, base_topic: str, message: InboundMessage) -> None:
        """``bridge/info`` and ``bridge/extensions`` of an instance."""
        if message.topic == f"{base_topic}/bridge/info":
            self._on_info(instance_id, message.payload)
        elif message.topic == f"{base_topic}/bridge/extensions":
            self._on_extensions(instance_id, message.payload)

    def _on_info(self, instance_id: str, payload: bytes) -> None:
        data = parse_json(payload, MAX_INFO_PAYLOAD)
        if not isinstance(data, Mapping):
            return
        state = self._state(instance_id)
        version = data.get("version")
        state.z2m_version = version[:64] if isinstance(version, str) else None
        config = data.get("config")
        advanced = config.get("advanced") if isinstance(config, Mapping) else None
        flag = advanced.get("enable_external_js") if isinstance(advanced, Mapping) else None
        state.external_js = flag if isinstance(flag, bool) else None
        state.wake()
        self.check_auto(instance_id)

    def _on_extensions(self, instance_id: str, payload: bytes) -> None:
        data = parse_json(payload, MAX_EXTENSIONS_PAYLOAD)
        state = self._state(instance_id)
        if not isinstance(data, list):
            state.extensions_known = False
            state.wake()
            return
        before = (state.extensions_known, state.installed, state.installed_sha256)
        state.extensions_known = True
        state.installed = False
        state.installed_sha256 = state.installed_version = state.installed_digest = None
        copies: list[str] = []
        for item in data:
            if not isinstance(item, Mapping):
                continue
            name, code = item.get("name"), item.get("code")
            if not isinstance(name, str) or not isinstance(code, str):
                continue
            if name == COLLECTOR_NAME:
                state.installed = True
                state.installed_sha256 = hashlib.sha256(code.encode("utf-8")).hexdigest()
                state.installed_version = code_version(code)
                state.installed_digest = code_digest(code)
            elif _MARKER in code and code_version(code) is not None and len(copies) < 8:
                copies.append(name[:128])
        changed = before != (True, state.installed, state.installed_sha256)
        changed = changed or tuple(copies) != state.other_copies
        state.other_copies = tuple(copies)
        state.wake()
        if changed and not (state.operation and state.operation["phase"] in PHASES_ACTIVE):
            # Changed in Zigbee2MQTT itself (by hand or another AZD): show it at once.
            self._push(instance_id, state)
        self.check_auto(instance_id)

    def on_ingest(self, instance_id: str) -> None:
        """A collector batch was processed: waiting installations look again."""
        state = self._instances.get(instance_id)
        if state is not None:
            state.wake()
            if state.auto_tried is None:
                self.check_auto(instance_id)

    # -- automatic update -------------------------------------------------------------

    def check_auto_all(self) -> None:
        """The setting changed: every instance looks whether it needs the update."""
        for instance in self._core.config.instances:
            self.check_auto(instance.id)

    def _auto_wanted(self, instance_id: str, state: _Instance) -> bool:
        bundle = self.bundle
        if bundle is None or not self._core.config.operations.collector_auto_update:
            return False
        if self._core.config.instance(instance_id) is None or state.task is not None:
            return False
        if state.operation and state.operation["phase"] in PHASES_ACTIVE:
            return False
        if state.auto_tried == bundle.sha256:
            return False  # once per bundle; a failure stays visible as the outcome
        status = self.status(instance_id, self._core.normalizer(instance_id))
        return status["state"] in AUTO_STATES and status["blocked"] is None

    def check_auto(self, instance_id: str) -> None:
        """Start the automatic update after a short wait if it is due."""
        state = self._instances.get(instance_id)
        if state is None or state.auto_pending or not self._auto_wanted(instance_id, state):
            return
        state.auto_pending = True
        try:
            self._core.services.tasks.start(
                f"collector_auto_update:{instance_id}", self._auto_update(instance_id, state)
            )
        except RuntimeError:
            state.auto_pending = False

    async def _auto_update(self, instance_id: str, state: _Instance) -> None:
        try:
            await asyncio.sleep(AUTO_UPDATE_DELAY_S * self.time_scale)
            bundle = self.bundle
            if bundle is None or not self._auto_wanted(instance_id, state):
                return
            state.auto_tried = bundle.sha256
            _LOGGER.info(
                "instance %s: updating the collector to %s by itself", instance_id, bundle.version
            )
            try:
                await self.install(
                    {"instance_id": instance_id, "version": bundle.version, "allow_downgrade": True}
                )
            except (ApiInputError, ApiUnavailableError) as err:
                _LOGGER.warning("instance %s: automatic collector update: %s", instance_id, err)
        finally:
            state.auto_pending = False

    # -- status -----------------------------------------------------------------------

    def other_copies(self, instance_id: str) -> tuple[str, ...]:
        """Names of further collector copies under another name (self-diagnosis)."""
        state = self._instances.get(instance_id)
        return state.other_copies if state is not None else ()

    def status(self, instance_id: str, normalizer: Normalizer | None) -> dict[str, Any]:
        """``collector_install`` of an instance in ``system/status`` (docs/API.md)."""
        state = self._state(instance_id)
        bundle = self.bundle
        running = normalizer.collector_version if normalizer is not None else None
        installed: dict[str, Any] | None = None
        if state.extensions_known and state.installed:
            installed = {
                "name": COLLECTOR_NAME,
                "version": state.installed_version,
                "sha256": state.installed_sha256,
                "matches_bundle": bundle is not None and state.installed_sha256 == bundle.sha256,
                # Same code as the shipped collector, perhaps under another version number.
                "same_code": bundle is not None and state.installed_digest == bundle.digest,
            }
        return {
            "bundle": bundle.to_dict() if bundle else None,
            "extensions_known": state.extensions_known,
            "installed": installed,
            "running_version": running,
            "other_copies": list(state.other_copies),
            "external_js": state.external_js,
            "state": self._judge(state, bundle, running),
            "blocked": self._blocked(instance_id, state),
            "operation": dict(state.operation) if state.operation else None,
        }

    @staticmethod
    def _judge(state: _Instance, bundle: CollectorBundle | None, running: str | None) -> str:
        if bundle is None:
            return "bundle_missing"
        if state.extensions_known:
            if not state.installed:
                return "not_installed"
            version = state.installed_version
        elif running is not None:
            version = running
        else:
            return "unknown"
        order = compare_versions(version, bundle.version)
        if order is None:
            return "unknown_version"
        if order < 0:
            return "update_available"
        if order > 0:
            return "newer_installed"
        if state.extensions_known and state.installed_sha256 != bundle.sha256:
            return "modified"
        return "current"

    def _blocked(self, instance_id: str, state: _Instance) -> str | None:
        """Why AZD cannot install now (reason code), ``None`` if it can try."""
        if self.bundle is None:
            return "bundle_missing"
        transport = self._core.transport_for(instance_id)
        if self._core.mode.value == "replay" or (
            transport is not None and transport.kind is TransportKind.REPLAY
        ):
            return "replay"
        if transport is None or not transport.state().connected:
            return "no_connection"
        mirror = self._core.bridge_mirror(instance_id)
        if mirror.state == "offline":
            return "z2m_offline"
        if mirror.info is None:
            return "z2m_unknown"
        major = _MAJOR.match(state.z2m_version or "")
        if major is not None and int(major.group(1)) < 2:
            return "z2m_too_old"
        if state.external_js is False:
            return "external_js_disabled"
        return None

    # -- operations -------------------------------------------------------------------

    def _begin(self, instance_id: str, action: str, version: str | None) -> _Instance:
        state = self._state(instance_id)
        if state.operation and state.operation["phase"] in PHASES_ACTIVE:
            raise ApiUnavailableError("a collector installation is already running")
        reason = self._blocked(instance_id, state)
        if reason is not None:
            raise ApiUnavailableError(f"collector installation not possible: {reason}")
        state.changed = asyncio.Event()
        state.operation = {
            "action": action,
            "phase": "sending",
            "version": version,
            "reason": None,
            "error": None,
            "started_at": self._core.services.clock.now_ms(),
            "finished_at": None,
        }
        self._push(instance_id, state)
        return state

    def _end(
        self,
        instance_id: str,
        state: _Instance,
        phase: str,
        reason: str | None = None,
        error: str | None = None,
    ) -> dict[str, Any]:
        operation = state.operation or {}
        operation.update(
            phase=phase,
            reason=reason,
            error=error,
            finished_at=self._core.services.clock.now_ms(),
        )
        state.operation = operation
        state.changed = None
        _LOGGER.info(
            "instance %s: collector %s %s%s",
            instance_id,
            operation.get("action"),
            phase,
            f" ({reason})" if reason else "",
        )
        self._push(instance_id, state)
        return dict(operation)

    def _push(self, instance_id: str, state: _Instance) -> None:
        self._core.push_update(
            ApiEvent(
                "collector_install_changed",
                {"instance_id": instance_id, "operation": dict(state.operation or {})},
            )
        )

    async def _request(
        self, instance_id: str, state: _Instance, path: str, payload: Mapping[str, Any], wait: float
    ) -> dict[str, Any] | None:
        """Send one request; the finished operation on failure, ``None`` on ``ok``."""
        management = self._core.management
        try:
            requester = management._ready(instance_id, self._core.bridge_mirror(instance_id))
            reply = await requester.mutate(
                path, payload, wait * self.time_scale, lock_key="collector"
            )
        except BridgeTimeoutError:
            return self._end(instance_id, state, "timeout", "z2m_no_answer")
        except (ApiUnavailableError, BridgeBusyError, BridgeClosedError, SafetyError) as err:
            return self._end(instance_id, state, "failed", "not_sent", str(err)[:200])
        except BaseException:
            self._end(instance_id, state, "failed", "internal")
            raise
        if not reply.ok:
            return self._end(instance_id, state, "failed", "z2m_rejected", reply.error or "")
        return None

    async def _wait(self, state: _Instance, done: Any, timeout_s: float) -> bool:
        """Wait until ``done()`` holds; ``False`` after the timeout."""
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout_s * self.time_scale
        while not done():
            changed = state.changed
            remaining = deadline - loop.time()
            if changed is None or remaining <= 0:
                return False
            try:
                async with asyncio.timeout(remaining):
                    await changed.wait()
            except TimeoutError:
                return bool(done())
            changed.clear()
        return True

    async def install(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Install or update the shipped collector (``collector/install``)."""
        instance_id = instance_param(self._core.config, params)
        bundle = self.bundle
        if bundle is None:
            raise ApiUnavailableError("this AZD carries no collector bundle")
        version = params.get("version")
        if version != bundle.version:
            # The dialog named a version; never install another one than confirmed.
            raise ApiInputError(f"version must be the shipped collector version {bundle.version}")
        allow_downgrade = bool_param(params, "allow_downgrade", default=False)
        normalizer = self._core.normalizer(instance_id)
        status = self.status(instance_id, normalizer)
        if status["state"] in ("newer_installed", "unknown_version") and not allow_downgrade:
            # A version AZD cannot order may be newer as well.
            raise ApiInputError(
                "a newer or unknown collector version is installed; replacing it needs"
                " allow_downgrade"
            )
        action = "install" if status["state"] in ("not_installed", "unknown") else "update"
        state = self._begin(instance_id, action, bundle.version)
        run_before = normalizer.collector_run if normalizer is not None else None
        reports_before = normalizer.capability_reports if normalizer is not None else 0
        return await self._detached(
            instance_id,
            state,
            self._install(instance_id, state, bundle, run_before, reports_before),
        )

    async def _detached(
        self, instance_id: str, state: _Instance, work: Coroutine[Any, Any, dict[str, Any]]
    ) -> dict[str, Any]:
        """Run ``work`` as a task of its own; the caller only waits for it."""

        async def guarded() -> dict[str, Any]:
            try:
                return await work
            except BaseException:
                if state.operation and state.operation["phase"] in PHASES_ACTIVE:
                    self._end(instance_id, state, "failed", "internal")
                raise
            finally:
                state.task = None

        task = asyncio.ensure_future(guarded())
        state.task = task
        return await asyncio.shield(task)

    async def _install(
        self,
        instance_id: str,
        state: _Instance,
        bundle: CollectorBundle,
        run_before: str | None,
        reports_before: int,
    ) -> dict[str, Any]:
        payload = {"name": COLLECTOR_NAME, "code": bundle.code}
        failed = await self._request(instance_id, state, "extension/save", payload, SAVE_TIMEOUT_S)
        if failed is not None:
            return failed
        if state.operation is not None:
            state.operation["phase"] = "verifying"
            self._push(instance_id, state)

        def code_ok() -> bool:
            return state.extensions_known and state.installed_sha256 == bundle.sha256

        def reported() -> bool:
            # Version and capabilities must come from a run started after the save.
            current = self._core.normalizer(instance_id)
            return (
                current is not None
                and current.collector_version == bundle.version
                and current.collector_run not in (None, run_before)
                and current.capability_run == current.collector_run
                and current.capability_reports > reports_before
            )

        await self._wait(state, lambda: code_ok() and reported(), VERIFY_TIMEOUT_S)
        if state.extensions_known and state.installed and not code_ok():
            return self._end(instance_id, state, "failed", "code_mismatch")
        if state.extensions_known and not state.installed:
            return self._end(instance_id, state, "timeout", "not_listed")
        if not code_ok():
            return self._end(instance_id, state, "timeout", "no_extension_list")
        if not reported():
            return self._end(instance_id, state, "timeout", "collector_silent")
        return self._end(instance_id, state, "confirmed")

    async def remove(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Remove the collector from Zigbee2MQTT (``collector/remove``)."""
        instance_id = instance_param(self._core.config, params)
        known = self._state(instance_id)
        if known.extensions_known and not known.installed:
            raise ApiInputError(f"{COLLECTOR_NAME} is not installed in Zigbee2MQTT")
        state = self._begin(instance_id, "remove", None)
        return await self._detached(instance_id, state, self._remove(instance_id, state))

    async def _remove(self, instance_id: str, state: _Instance) -> dict[str, Any]:
        payload = {"name": COLLECTOR_NAME}
        failed = await self._request(
            instance_id, state, "extension/remove", payload, REMOVE_TIMEOUT_S
        )
        if failed is not None:
            return failed
        if state.operation is not None:
            state.operation["phase"] = "verifying"
            self._push(instance_id, state)
        gone = await self._wait(
            state, lambda: state.extensions_known and not state.installed, REMOVE_VERIFY_S
        )
        if not gone:
            return self._end(
                instance_id,
                state,
                "timeout",
                "still_listed" if state.extensions_known else "no_extension_list",
            )
        return self._end(instance_id, state, "confirmed")


def register_collector_commands(core: Core) -> CollectorInstaller:
    """Register ``collector/install`` and ``collector/remove`` on ``core``."""
    installer = CollectorInstaller(core)
    core.api.register_all(
        command(
            "collector/install",
            "write",
            "Install or update the shipped collector in Zigbee2MQTT.",
            installer.install,
        ),
        command(
            "collector/remove", "write", "Remove the collector from Zigbee2MQTT.", installer.remove
        ),
    )
    return installer


#: Read once at import time: imports run outside the event loop (HA imports custom
#: integrations in an executor), the property below must not block the loop.
_SHIPPED_BUNDLE = load_bundle()
