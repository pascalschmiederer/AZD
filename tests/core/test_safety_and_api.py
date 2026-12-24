"""Test/production separation and the API model with server-side permissions."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from azd_core.adapters.local import PermissionAuthorizer
from azd_core.adapters.replay import ReplayTransport
from azd_core.api import (
    API_VERSION,
    Api,
    ApiRequest,
    ApiResponse,
    CommandKind,
    CommandSpec,
    ErrorCode,
    Impact,
)
from azd_core.ports import Permission, SafetyError, TransportKind
from azd_core.runtime import Core, RuntimeMode
from azd_testing import RecordingTransport

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory


@pytest.mark.parametrize(
    ("mode", "kind"),
    [
        (RuntimeMode.REPLAY, TransportKind.PRODUCTION),
        (RuntimeMode.TEST, TransportKind.PRODUCTION),
        (RuntimeMode.REPLAY, TransportKind.TEST),
        (RuntimeMode.PRODUCTION, TransportKind.TEST),
        (RuntimeMode.PRODUCTION, TransportKind.REPLAY),
    ],
)
def test_runtime_refuses_foreign_transport(
    make_core: CoreFactory, mode: RuntimeMode, kind: TransportKind
) -> None:
    with pytest.raises(SafetyError):
        make_core(mode).attach_transport(INSTANCE_ID, RecordingTransport(kind))


def test_replay_transport_never_sends() -> None:
    with pytest.raises(SafetyError):
        asyncio.run(ReplayTransport([]).publish("zigbee2mqtt/x/set", b"{}"))


def _call(core: Core, command: str, principal: Any = READER, **params: Any) -> ApiResponse:
    return asyncio.run(core.api.handle(ApiRequest("1", command, params), principal))


def test_reader_may_query_but_not_change(make_core: CoreFactory) -> None:
    core = make_core()
    info = _call(core, "system/info")
    assert info.ok
    assert info.result["api_version"] == API_VERSION
    denied = _call(core, "storage/settings/update", raw_retention_hours=24)
    assert denied.error is not None
    assert denied.error.code is ErrorCode.FORBIDDEN


def test_invalid_parameters_and_unknown_objects(make_core: CoreFactory) -> None:
    core = make_core()
    bad = _call(core, "storage/settings/update", WRITER, raw_retention_hours=0)
    assert bad.error is not None
    assert bad.error.code is ErrorCode.INVALID_REQUEST
    missing = _call(core, "device/list", instance_id="nope")
    assert missing.error is not None
    assert missing.error.code is ErrorCode.NOT_FOUND
    limit = _call(core, "event/recent", limit=0)
    assert limit.error is not None
    assert limit.error.code is ErrorCode.INVALID_REQUEST
    no_id = _call(core, "device/list")
    assert no_id.error is not None
    assert no_id.error.code is ErrorCode.INVALID_REQUEST
    no_events = _call(core, "event/recent", instance_id="nope")
    assert no_events.error is not None
    assert no_events.error.code is ErrorCode.NOT_FOUND


def test_unknown_command_and_version(make_core: CoreFactory) -> None:
    core = make_core()
    unknown = _call(core, "nope")
    assert unknown.error is not None
    assert unknown.error.code is ErrorCode.UNKNOWN_COMMAND
    old = asyncio.run(core.api.handle(ApiRequest("2", "system/info", {}, 0), READER))
    assert old.error is not None
    assert old.error.code is ErrorCode.UNSUPPORTED_VERSION


def test_internal_errors_are_masked() -> None:
    api = Api(PermissionAuthorizer())

    async def broken(params: Any) -> None:
        raise RuntimeError("secret detail")

    api.register(CommandSpec("x", CommandKind.QUERY, Permission.READ, Impact.NONE, "", broken))
    response = asyncio.run(api.handle(ApiRequest("1", "x"), READER))
    assert response.error is not None
    assert response.error.code is ErrorCode.INTERNAL
    assert "secret detail" not in response.error.message


def test_actions_must_require_write() -> None:
    api = Api(PermissionAuthorizer())

    async def noop(params: Any) -> None:
        return None

    with pytest.raises(ValueError, match="write"):
        api.register(CommandSpec("a", CommandKind.ACTION, Permission.READ, Impact.NONE, "", noop))
