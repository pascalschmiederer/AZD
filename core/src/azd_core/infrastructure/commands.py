"""API commands of the coordinator and infrastructure diagnosis (docs/API.md).

Reading commands need ``read``; ``bridge/health`` needs ``write`` because its raw
counters are bound to IEEE addresses. ``bridge/health_check`` and
``coordinator/check`` send a request to Zigbee2MQTT and need ``write``; in
replay they answer ``unavailable``. Nothing is sent without such a request.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Mapping
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiUnavailableError,
    Impact,
    command,
)
from ..bridge_requests import BridgeBusyError, BridgeClosedError, BridgeTimeoutError
from ..operations.manager import TaskContext, TaskPlan, TaskRefused
from ..operations.model import TaskState
from ..params import instance_param, settings_change
from ..ports import SafetyError
from . import host_card
from .coordinator import missing_routers
from .monitor import InfrastructureMonitor
from .settings import FIELDS, INFRA_KEY, describe, validate_infra

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Task type of the check for missing routers.
TASK_COORDINATOR_CHECK = "coordinator_check"
#: Measured duration of ``coordinator_check``: base of the progress estimate.
EXPECTED_CHECK_S = 43


class InfrastructureService:
    """Commands, checks and the monitor of one core."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.monitor = InfrastructureMonitor(core)
        #: Scale of the waiting times (tests make them short).
        self.time_scale = 1.0
        #: Platform adapter of the coordinator card from host entities (HA only).
        self.host_card_provider: host_card.HostCardProvider | None = None

    # -- queries ------------------------------------------------------------------------

    async def path(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return self.monitor.path_view(instance_param(self.core.config, params))

    async def coordinator_info(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Network and coordinator facts; unknown values are ``None``."""
        instance_id = instance_param(self.core.config, params)
        st = self.monitor.state(instance_id)
        info = st.info
        mirror = self.core.bridge_mirror(instance_id)
        stale_ms = self.monitor.settings.health_stale_min * 60_000
        now = self.core.services.clock.now_ms()
        return {
            "instance_id": instance_id,
            "received_at": st.info_at,
            "z2m_version": info.get("z2m_version") if info else None,
            "herdsman_version": info.get("herdsman_version") if info else None,
            "coordinator": (info or {}).get("coordinator")
            or {
                "type": None,
                "ieee": None,
                "firmware_revision": None,
                "firmware_release": None,
                "product": None,
                "transport_rev": None,
                "ezsp_version": None,
            },
            "network": (info or {}).get("network")
            or {"channel": None, "pan_id": None, "extended_pan_id": None},
            "mode": (info or {}).get("mode") or {"adapter": None, "connection": None},
            # "confirmed" or "not_zerostack" from the user's check (SYS_PING),
            # otherwise "suspected" from majorrel 0 or the type text.
            "zerostack": self._zerostack(instance_id, info),
            "zerostack_telemetry": self.core.zerostack.telemetry_view(instance_id),
            "bridge_state": mirror.state,
            "state": self.monitor.coordinator_state(instance_id),
            "health": {
                "received_at": st.health_at,
                "stale": st.health_at is not None and now - st.health_at > stale_ms,
                "stale_after_ms": stale_ms,
            },
            "health_check": st.health_check,
            "coordinator_check": st.coordinator_check,
            "host_card": self.host_card(instance_id),
        }

    def _zerostack(self, instance_id: str, info: Mapping[str, Any] | None) -> str | None:
        detected = self.core.zerostack.telemetry_view(instance_id)["detected"]
        if detected == "yes":
            return "confirmed"
        if detected == "no":
            return "not_zerostack"
        return (info or {}).get("zerostack")

    def host_card(self, instance_id: str) -> dict[str, Any]:
        """Coordinator card from host entities; a failing adapter is logged."""
        provider = self.host_card_provider
        now = self.core.services.clock.now_ms()
        if provider is None:
            return host_card.card(None, now, supported=False)
        try:
            readings = provider(instance_id)
        except Exception:
            _LOGGER.exception("reading the coordinator entities failed")
            return {"state": "unavailable", "reason": "read_failed", "values": []}
        return host_card.card(readings, now, supported=True)

    async def bridge_health(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """``bridge/health`` with receive time and staleness (``write``)."""
        instance_id = instance_param(self.core.config, params)
        st = self.monitor.state(instance_id)
        stale_ms = self.monitor.settings.health_stale_min * 60_000
        now = self.core.services.clock.now_ms()
        return {
            "instance_id": instance_id,
            "received_at": st.health_at,
            "stale": st.health_at is not None and now - st.health_at > stale_ms,
            "stale_after_ms": stale_ms,
            "health": st.health,
        }

    async def check_result(self, params: Mapping[str, Any]) -> dict[str, Any] | None:
        instance_id = instance_param(self.core.config, params)
        return self.monitor.state(instance_id).coordinator_check

    async def settings(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return describe(self.core.config.diagnostics)

    async def update_settings(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Change thresholds; ``null`` returns a value to its default."""
        change = settings_change(params, INFRA_KEY, FIELDS, validate_infra)
        await self.core.profiles.save(change, None)
        return describe(self.core.config.diagnostics)

    # -- actions ------------------------------------------------------------------------

    def _requester(self, instance_id: str) -> Any:
        mirror = self.core.bridge_mirror(instance_id)
        # Raises ``unavailable`` in replay, without connection or with Z2M offline.
        return self.core.management._ready(instance_id, mirror)

    async def health_check(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Ask the bridge; no answer in time means "not reachable"."""
        instance_id = instance_param(self.core.config, params)
        try:
            requester = self._requester(instance_id)
        except SafetyError as err:
            raise ApiUnavailableError(str(err)) from err
        timeout = self.monitor.settings.health_check_timeout_s * self.time_scale
        now = self.core.services.clock.now_ms
        started = now()
        result: dict[str, Any]
        try:
            reply = await requester.read("health_check", {}, timeout)
        except BridgeTimeoutError:
            result = {
                "reachable": False,
                "healthy": None,
                "reason": "no_answer",
                "timeout_s": timeout,
            }
        except (BridgeClosedError, BridgeBusyError, SafetyError) as err:
            raise ApiUnavailableError(str(err)) from err
        else:
            healthy = reply.data.get("healthy")
            result = {
                "reachable": True,
                # The field alone says little (Zigbee2MQTT 2.13 always sends true).
                "healthy": healthy if isinstance(healthy, bool) else None,
                "reason": None if reply.ok else "error",
                "error": reply.error,
                "elapsed_ms": round(reply.elapsed_ms),
                "timeout_s": timeout,
            }
        result["checked_at"] = started
        self.monitor.state(instance_id).health_check = result
        if not result["reachable"]:
            await self._failed(instance_id, "health_check", "no_answer", started)
        else:
            self.core.push_update_infra(instance_id)
        return result

    async def coordinator_check(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Start the check for routers missing at the coordinator as a task."""
        instance_id = instance_param(self.core.config, params)
        try:
            self._requester(instance_id)
        except SafetyError as err:
            raise ApiUnavailableError(str(err)) from err
        timeout = self.monitor.settings.coordinator_check_timeout_s
        plan = TaskPlan(
            type=TASK_COORDINATOR_CHECK,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target={},
            run=lambda ctx: self._run_check(instance_id, ctx),
            key=f"{TASK_COORDINATOR_CHECK}:{instance_id}",
            max_duration_s=(timeout + 60) * self.time_scale,
        )
        try:
            task = self.core.operations.submit(plan)
        except TaskRefused as err:
            raise ApiUnavailableError(f"not started: {err.refusal.code}") from err
        return task.to_dict()

    async def _run_check(self, instance_id: str, ctx: TaskContext) -> None:
        st = self.monitor.state(instance_id)
        timeout = self.monitor.settings.coordinator_check_timeout_s * self.time_scale
        started = ctx.now_ms()
        loop = asyncio.get_running_loop()
        result: dict[str, Any]
        async with ctx.radio():
            begin = loop.time()
            try:
                requester = self._requester(instance_id)
            except Exception as err:  # Z2M went away since the start
                await self._check_failed(instance_id, ctx, started, "unavailable", str(err))
                return
            request = loop.create_task(requester.read("coordinator_check", {}, timeout))
            try:
                while not request.done():
                    elapsed = int((loop.time() - begin) / self.time_scale)
                    ctx.progress(
                        min(elapsed, EXPECTED_CHECK_S),
                        EXPECTED_CHECK_S,
                        unit="s",
                        estimated=True,
                        timeout_s=int(timeout / self.time_scale),
                    )
                    await asyncio.wait({request}, timeout=1.0 * self.time_scale)
                reply = request.result()
            except BridgeTimeoutError:
                await self._check_failed(instance_id, ctx, started, "timeout")
                return
            except Exception as err:  # bridge closed or busy: never a stale "healthy"
                await self._check_failed(instance_id, ctx, started, "unavailable", str(err))
                return
            finally:
                if not request.done():
                    request.cancel()
        routers = missing_routers(reply.data) if reply.ok else None
        if routers is None:
            # A failed read is never an empty success.
            await self._check_failed(instance_id, ctx, started, "read_failed", reply.error)
            return
        result = {
            "state": "healthy" if not routers else "missing_routers",
            "missing_routers": routers,
            "count": len(routers),
            "elapsed_ms": round(reply.elapsed_ms),
            "checked_at": started,
        }
        st.coordinator_check = result
        ctx.finish(TaskState.SUCCEEDED, result={k: v for k, v in result.items()})
        self.core.push_update_infra(instance_id)

    async def _check_failed(
        self, instance_id: str, ctx: TaskContext, started: int, code: str, error: Any = None
    ) -> None:
        """A coordinator check without a usable answer replaces the last result."""
        result: dict[str, Any] = {"state": code, "missing_routers": None, "checked_at": started}
        if error is not None:
            result["error"] = error
        self.monitor.state(instance_id).coordinator_check = result
        ctx.finish(TaskState.FAILED, result=result, reason={"code": code, "status": None})
        await self._failed(instance_id, TASK_COORDINATOR_CHECK, code, started)

    async def _failed(self, instance_id: str, test: str, reason: str, at: int) -> None:
        await self.core.publish_test_failed(
            instance_id,
            at,
            f"The check {test} failed ({reason}).",
            {"test": test, "reason": reason},
        )
        self.core.push_update_infra(instance_id)


def register_infrastructure_commands(core: Core) -> InfrastructureService:
    """Register the commands; returns the service (``core.infrastructure``)."""
    service = InfrastructureService(core)
    core.api.register_all(
        command(
            "infrastructure/path",
            "read",
            "Path segments end to end, network-wide flags and open incidents.",
            service.path,
        ),
        command(
            "coordinator/info",
            "read",
            "Network, coordinator, operating mode and check results.",
            service.coordinator_info,
        ),
        command(
            "bridge/health",
            "protected",
            "Last bridge/health with receive time; raw counters per IEEE.",
            service.bridge_health,
        ),
        command(
            "coordinator/check/result",
            "read",
            "Last result of the check for missing routers.",
            service.check_result,
        ),
        command(
            "infrastructure/settings",
            "read",
            "Thresholds of the infrastructure rules with defaults, ranges and origin.",
            service.settings,
        ),
        command(
            "infrastructure/settings/update",
            "write",
            "Change thresholds of the infrastructure rules (null = default).",
            service.update_settings,
        ),
        command(
            "bridge/health_check",
            "write",
            "Ask Zigbee2MQTT whether it answers; no answer in time = not reachable.",
            service.health_check,
            Impact.PASSIVE,
        ),
        command(
            "coordinator/check",
            "write",
            "Start the check for routers missing at the coordinator as a task.",
            service.coordinator_check,
            Impact.ACTIVE,
        ),
    )
    core.operations.register_type(
        TASK_COORDINATOR_CHECK, Impact.ACTIVE.value, "Fehlende Router laut Coordinator."
    )
    return service


__all__ = ["InfrastructureService", "register_infrastructure_commands"]
