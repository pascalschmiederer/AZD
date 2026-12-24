"""Runtime-independent API model v1 (queries, actions, results, errors, events).

Home Assistant (WebSocket) only translates its transport into :class:`ApiRequest` and
back; permissions are checked here, on the server side, for every command. See
docs/API.md.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field, replace
from enum import StrEnum
from typing import Any

from .ports import Authorizer, Permission, Principal

API_VERSION = 1

_LOGGER = logging.getLogger(__name__)


class ErrorCode(StrEnum):
    """Stable error codes; the message is for humans and may change."""

    INVALID_REQUEST = "invalid_request"
    UNSUPPORTED_VERSION = "unsupported_version"
    UNKNOWN_COMMAND = "unknown_command"
    FORBIDDEN = "forbidden"
    NOT_FOUND = "not_found"
    UNAVAILABLE = "unavailable"
    TIMEOUT = "timeout"
    INTERNAL = "internal"


class CommandKind(StrEnum):
    """Queries read; actions change state."""

    QUERY = "query"
    ACTION = "action"


class Impact(StrEnum):
    """What a command does to the Zigbee network (REQUIREMENTS: visible to the user)."""

    NONE = "none"
    PASSIVE = "passive"
    ACTIVE = "active"
    DISRUPTIVE = "disruptive"


class ApiInputError(ValueError):
    """Raised by handlers for invalid parameters; maps to ``invalid_request``."""


class ApiUnavailableError(Exception):
    """The runtime cannot perform the command (for example no connector)."""


class ApiNotFoundError(LookupError):
    """Raised by handlers when a referenced object does not exist."""


@dataclass(frozen=True, slots=True)
class ApiRequest:
    """One call; ``id`` is chosen by the caller and echoed in the response."""

    id: str
    command: str
    params: Mapping[str, Any] = field(default_factory=dict)
    api_version: int = API_VERSION


@dataclass(frozen=True, slots=True)
class ApiError:
    """Error part of a response."""

    code: ErrorCode
    message: str


@dataclass(frozen=True, slots=True)
class ApiResponse:
    """Result of a call: either ``result`` or ``error``."""

    id: str
    ok: bool
    result: Any = None
    error: ApiError | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data."""
        data: dict[str, Any] = {"api_version": API_VERSION, "id": self.id, "ok": self.ok}
        if self.ok:
            data["result"] = self.result
        elif self.error is not None:
            data["error"] = {"code": self.error.code.value, "message": self.error.message}
        return data


@dataclass(frozen=True, slots=True)
class ApiEvent:
    """Pushed to subscribers (status changes, diagnostic events)."""

    type: str
    data: Mapping[str, Any]

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data."""
        return {"api_version": API_VERSION, "type": self.type, "data": dict(self.data)}


type Handler = Callable[[Mapping[str, Any]], Awaitable[Any]]


@dataclass(frozen=True, slots=True)
class CommandSpec:
    """A registered command with its required permission and network impact."""

    name: str
    kind: CommandKind
    permission: Permission
    impact: Impact
    description: str
    handler: Handler

    def describe(self) -> dict[str, str]:
        """Public description for listings and documentation."""
        return {
            "name": self.name,
            "kind": self.kind.value,
            "permission": self.permission.value,
            "impact": self.impact.value,
            "description": self.description,
        }


#: Access of a command row: ``read`` queries, ``write`` actions and ``protected``
#: queries that need the write permission (they reveal payloads).
_ACCESS = {
    "read": (CommandKind.QUERY, Permission.READ),
    "write": (CommandKind.ACTION, Permission.WRITE),
    "protected": (CommandKind.QUERY, Permission.WRITE),
}


def command(
    name: str, access: str, description: str, handler: Handler, impact: Impact = Impact.NONE
) -> CommandSpec:
    """One row of a command table (name, access, description, handler, impact)."""
    kind, permission = _ACCESS[access]
    return CommandSpec(name, kind, permission, impact, description, handler)


class Api:
    """Command registry and dispatcher."""

    def __init__(self, authorizer: Authorizer) -> None:
        self._authorizer = authorizer
        self._commands: dict[str, CommandSpec] = {}

    def register(self, spec: CommandSpec) -> None:
        """Add a command; names are unique."""
        if spec.name in self._commands:
            raise ValueError(f"command {spec.name!r} already registered")
        if spec.kind is CommandKind.ACTION and spec.permission is not Permission.WRITE:
            raise ValueError(f"action {spec.name!r} must require the write permission")
        self._commands[spec.name] = spec

    def register_all(self, *specs: CommandSpec) -> None:
        """Add the rows of a command table."""
        for spec in specs:
            self.register(spec)

    def replace_handler(self, name: str, handler: Handler) -> None:
        """Swap the handler of a registered command (e.g. to block it in replay)."""
        self._commands[name] = replace(self._commands[name], handler=handler)

    def spec(self, name: str) -> CommandSpec | None:
        """Return the registered command ``name``."""
        return self._commands.get(name)

    def commands(self) -> list[dict[str, str]]:
        """Describe every command, sorted by name."""
        return [self._commands[name].describe() for name in sorted(self._commands)]

    async def handle(self, request: ApiRequest, principal: Principal) -> ApiResponse:
        """Execute ``request`` for ``principal``; never raises."""
        if request.api_version != API_VERSION:
            return _fail(request, ErrorCode.UNSUPPORTED_VERSION, f"API version {API_VERSION} only")
        spec = self._commands.get(request.command)
        if spec is None:
            return _fail(request, ErrorCode.UNKNOWN_COMMAND, f"unknown command {request.command!r}")
        if not isinstance(request.params, Mapping):
            return _fail(request, ErrorCode.INVALID_REQUEST, "params must be an object")
        try:
            if not self._authorizer.is_allowed(principal, spec.permission):
                return _fail(
                    request, ErrorCode.FORBIDDEN, f"{spec.permission.value} permission required"
                )
            result = await spec.handler(request.params)
        except ApiInputError as err:
            return _fail(request, ErrorCode.INVALID_REQUEST, str(err))
        except ApiNotFoundError as err:
            return _fail(request, ErrorCode.NOT_FOUND, str(err))
        except ApiUnavailableError as err:
            return _fail(request, ErrorCode.UNAVAILABLE, str(err))
        except TimeoutError:
            return _fail(request, ErrorCode.TIMEOUT, "the operation timed out")
        except Exception:
            _LOGGER.exception("command %s failed", request.command)
            return _fail(request, ErrorCode.INTERNAL, "internal error; see the log")
        return ApiResponse(request.id, True, result=result)


def _fail(request: ApiRequest, code: ErrorCode, message: str) -> ApiResponse:
    return ApiResponse(request.id, False, error=ApiError(code, message))
