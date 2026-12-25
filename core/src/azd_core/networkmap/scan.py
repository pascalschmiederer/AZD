"""Map scan: neighbour (and routing) tables of every router.

Two ways, chosen per instance by :class:`~.service.NetworkMapService`:

* **Streamed** (:class:`StreamedScan`) over a query channel that asks one router and
  one table page at a time: the table queries of the collector's query channel
  (:mod:`.collector`, used while the collector reports ``table_requests``) or a channel
  registered with :meth:`~.service.NetworkMapService.register_channel`. It follows the
  pattern of the Zigbee2MQTT network map (output/RECHERCHE_ROUTEN_UND_PARENT.md 4.2):
  routers strictly one after the other, 1 s pause before each, every query (each page)
  repeated once after at least 5 s, answer timeout of the adapter (Z-Stack 10 s, Ember
  15 s). A router that stays silent on its first query is asked again after the other
  online routers, so it does not hold up the map. On top of that, routers that answered
  ``Mgmt_Rtg`` with ``NOT_SUPPORTED`` are remembered and not asked again, and offline
  routers come last with one try and no repetition, or are skipped. Every table is handed
  on as soon as it is complete.
* **Not streamed** (:func:`z2m_timeout_s`): Zigbee2MQTT's own
  ``bridge/request/networkmap`` walks all routers itself and answers once; the map then
  gets everything at the end ("nicht gestreamt").
"""

from __future__ import annotations

import asyncio
import math
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

from .tables import (
    MAX_ENTRIES,
    SOURCE_SCAN,
    STATUS_FAILED,
    STATUS_NOT_ASKED,
    STATUS_NOT_SUPPORTED,
    STATUS_OFFLINE_SKIPPED,
    STATUS_OK,
    Table,
)

#: Pause before each router and before a repetition (s); fixed like Zigbee2MQTT
#: (user decision of 2026-12-22).
PAUSE_S = 1.0
RETRY_PAUSE_S = 5.0
#: Answer timeout per query by adapter (s); unknown adapters get the longer one.
ADAPTER_TIMEOUT_S = {"zstack": 10.0, "ember": 15.0}
DEFAULT_TIMEOUT_S = 15.0
#: Most pages read per table (a table of 512 entries has far fewer).
MAX_PAGES = 64
#: Upper bound of a whole scan (old project): targets / 2 x 45 s, at least 2 min;
#: doubled with routing tables.
BOUND_PER_TWO_TARGETS_S = 45.0
MIN_BOUND_S = 120.0
#: A channel call that does not return within its timeout plus this margin counts as a
#: timeout, so a hanging channel cannot stretch the scan. Longer than the collector's own
#: margin for table queries (8 s), so its answer ``no_result`` still arrives.
CHANNEL_MARGIN_S = 10.0


def adapter_timeout_s(coordinator_type: str | None) -> float:
    """Answer timeout for the coordinator type of ``bridge/info``."""
    text = (coordinator_type or "").lower()
    if "zstack" in text or "z-stack" in text:
        return ADAPTER_TIMEOUT_S["zstack"]
    if "ember" in text or "ezsp" in text:
        return ADAPTER_TIMEOUT_S["ember"]
    return DEFAULT_TIMEOUT_S


def scan_bound_s(targets: int, routes: bool) -> float:
    """Budget of a streamed scan task: ``max(120, ceil(n/2) * 45)`` s, x2 with routes."""
    bound = max(MIN_BOUND_S, math.ceil(max(1, targets) / 2) * BOUND_PER_TWO_TARGETS_S)
    return bound * (2 if routes else 1)


def z2m_timeout_s(routers: int, routes: bool, timeout_s: float) -> float:
    """How long AZD waits for Zigbee2MQTT's own map: worst case of its pattern.

    Per router and query: 1 s pause, answer timeout, 5 s, answer timeout again.
    """
    per_query = PAUSE_S + 2 * timeout_s + RETRY_PAUSE_S
    return max(MIN_BOUND_S, (routers + 1) * per_query * (2 if routes else 1))


class ChannelError(Exception):
    """A table query that did not succeed; ``code`` says why."""

    def __init__(self, code: str, detail: str | None = None) -> None:
        super().__init__(detail or code)
        self.code = code


#: Codes of :class:`ChannelError`.
CODE_TIMEOUT = "timeout"
CODE_NOT_SUPPORTED = "not_supported"
CODE_END_DEVICE = "end_device"
CODE_ERROR = "error"
CODE_REJECTED = "rejected"
CODE_UNKNOWN_DEVICE = "unknown_device"
CODE_UNAVAILABLE = "unavailable"
#: Failures a repetition cannot change: nothing was sent, or the device said so.
FINAL_CODES = frozenset(
    {CODE_NOT_SUPPORTED, CODE_END_DEVICE, CODE_REJECTED, CODE_UNKNOWN_DEVICE, CODE_UNAVAILABLE}
)


@dataclass(slots=True)
class Page:
    """One page of a table answer: total entries of the table and this page's entries.

    ``count`` is the number of entries the device sent on this page, when the channel
    dropped some of them (relationship ``previous child``, no address); the next page
    starts behind all of them. ``None``: every entry sent is in ``entries``.
    """

    total: int
    entries: list[dict[str, Any]]
    count: int | None = None


@dataclass(frozen=True, slots=True)
class Target:
    """A router (or the coordinator) to ask."""

    ieee: str
    nwk: int | None
    role: str
    offline: bool = False


class TableChannel(Protocol):
    """Asks one router for one page of its neighbour or routing table."""

    async def neighbor_page(self, target: Target, start: int, timeout_s: float) -> Page: ...

    async def routing_page(self, target: Target, start: int, timeout_s: float) -> Page: ...


@dataclass(slots=True)
class ScanOptions:
    routes: bool = False
    skip_offline: bool = False
    timeout_s: float = DEFAULT_TIMEOUT_S


@dataclass(slots=True)
class ScanReport:
    """Counts of a finished scan (task result)."""

    asked: int = 0
    answered: int = 0
    failed: list[str] = field(default_factory=list)
    skipped_offline: list[str] = field(default_factory=list)
    routes_answered: int = 0
    routes_not_supported: int = 0
    routes_failed: int = 0
    queries: int = 0
    repeats: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "asked": self.asked,
            "answered": self.answered,
            "failed": len(self.failed),
            "failed_routers": list(self.failed),
            "skipped_offline": len(self.skipped_offline),
            "routes_answered": self.routes_answered,
            "routes_not_supported": self.routes_not_supported,
            "routes_failed": self.routes_failed,
            "queries": self.queries,
            "repeats": self.repeats,
        }


def order_targets(targets: list[Target], coordinator: str | None) -> list[Target]:
    """Coordinator first, then online routers, offline routers last."""

    def key(t: Target) -> tuple[int, int, str]:
        return (0 if t.ieee == coordinator else 1, 1 if t.offline else 0, t.ieee)

    return sorted(targets, key=key)


class _SilentError(Exception):
    """The first query of a router stayed unanswered: ask it again after the others."""


class StreamedScan:
    """One streamed scan over a :class:`TableChannel`."""

    def __init__(
        self,
        channel: TableChannel,
        targets: list[Target],
        options: ScanOptions,
        *,
        sleep: Callable[[float], Awaitable[None]],
        now_ms: Callable[[], int],
        on_table: Callable[[Table], None],
        on_progress: Callable[[int, int, dict[str, Any] | None], None],
        rtg_unsupported: set[str],
        on_rtg_unsupported: Callable[[str, int], None],
        between: Callable[[], Awaitable[None]] | None = None,
    ) -> None:
        self.channel = channel
        self.targets = targets
        self.options = options
        self.sleep = sleep
        self.now_ms = now_ms
        self.on_table = on_table
        self.on_progress = on_progress
        self.rtg_unsupported = rtg_unsupported
        self.on_rtg_unsupported = on_rtg_unsupported
        #: Called before each router: a click on one device may use the radio first.
        self.between = between
        self.report = ScanReport()

    async def run(self) -> ScanReport:
        total = len(self.targets)
        self.on_progress(0, total, None)
        done = 0
        online = [t for t in self.targets if not t.offline]
        silent: list[Target] = []
        for target in online:
            table = await self._turn(target, done, total)
            if table is None:
                silent.append(target)
                continue
            done += 1
            self._finish(table, done, total)
        if silent:
            self.on_progress(done, total, None)
            await self.sleep(RETRY_PAUSE_S)
        for target in silent:
            self.report.repeats += 1
            table = await self._turn(target, done, total, again=True)
            done += 1
            if table is not None:  # always: a second silence ends the router
                self._finish(table, done, total)
        for target in self.targets:
            if not target.offline:
                continue
            if self.options.skip_offline:
                table = Table(
                    owner=target.ieee,
                    at=self.now_ms(),
                    source=SOURCE_SCAN,
                    status=STATUS_OFFLINE_SKIPPED,
                    reason="offline",
                )
                self.report.skipped_offline.append(target.ieee)
            else:
                table = await self._turn(target, done, total)
            done += 1
            if table is not None:  # always: offline routers get one try
                self._finish(table, done, total)
        return self.report

    def _finish(self, table: Table, done: int, total: int) -> None:
        self.on_table(table)
        self.on_progress(done, total, None)

    async def _turn(
        self, target: Target, done: int, total: int, *, again: bool = False
    ) -> Table | None:
        """One router; ``None``: silent on its first query, it gets a second turn."""
        await self.sleep(PAUSE_S)
        if self.between is not None:
            await self.between()
        try:
            return await self._router(target, done, total, again)
        except _SilentError:
            return None

    async def _router(self, target: Target, done: int, total: int, again: bool) -> Table:
        report = self.report
        report.asked += 0 if again else 1
        table = Table(owner=target.ieee, at=self.now_ms(), source=SOURCE_SCAN)
        if target.role == "end_device":
            # An end device keeps no neighbour table of routers: a reason, no timeout.
            table.status, table.reason = STATUS_FAILED, CODE_END_DEVICE
            report.failed.append(target.ieee)
            return table
        try:
            table.neighbors = await self._pages(target, "lqi", done, total, again)
            table.at = self.now_ms()
            report.answered += 1
        except ChannelError as err:
            table.status = STATUS_NOT_SUPPORTED if err.code == CODE_NOT_SUPPORTED else STATUS_FAILED
            table.reason = err.code
            report.failed.append(target.ieee)
            return table
        if not self.options.routes:
            return table
        if target.ieee in self.rtg_unsupported:
            table.routes_status = STATUS_NOT_SUPPORTED
            table.reason = "remembered_not_supported"
            report.routes_not_supported += 1
            return table
        await self.sleep(PAUSE_S)
        try:
            table.routes = await self._pages(target, "rtg", done, total, again)
            table.routes_status, table.routes_at = STATUS_OK, self.now_ms()
            report.routes_answered += 1
        except ChannelError as err:
            if err.code == CODE_NOT_SUPPORTED:
                table.routes_status = STATUS_NOT_SUPPORTED
                self.rtg_unsupported.add(target.ieee)
                self.on_rtg_unsupported(target.ieee, self.now_ms())
                report.routes_not_supported += 1
            else:
                table.routes_status = STATUS_FAILED
                report.routes_failed += 1
            table.reason = err.code
        return table

    async def _pages(
        self, target: Target, query: str, done: int, total: int, again: bool
    ) -> list[dict[str, Any]]:
        entries: list[dict[str, Any]] = []
        start = 0
        for page_number in range(MAX_PAGES):
            page = await self._ask(target, query, start, page_number, done, total, again)
            entries.extend(page.entries[: MAX_ENTRIES - len(entries)])
            sent = page.count if page.count is not None else len(page.entries)
            start += sent
            if sent <= 0 or start >= page.total or len(entries) >= MAX_ENTRIES:
                break
        return entries

    async def _ask(
        self,
        target: Target,
        query: str,
        start: int,
        page: int,
        done: int,
        total: int,
        again: bool,
    ) -> Page:
        # The very first query decides whether the router answers at all: its repetition
        # waits until the others had their turn. A router that talks is repeated at once.
        first = query == "lqi" and start == 0
        attempts = 1 if target.offline else 2
        for attempt in range(2 if first and again else 1, attempts + 1):
            self.report.queries += 1
            self.on_progress(
                done,
                total,
                {
                    "ieee": target.ieee,
                    "query": query,
                    "page": page,
                    "attempt": attempt,
                    "since": self.now_ms(),
                    "timeout_ms": int(self.options.timeout_s * 1000),
                },
            )
            try:
                timeout = self.options.timeout_s
                call = (
                    self.channel.neighbor_page(target, start, timeout)
                    if query == "lqi"
                    else self.channel.routing_page(target, start, timeout)
                )
                return await asyncio.wait_for(call, timeout + CHANNEL_MARGIN_S)
            except ChannelError as err:
                if err.code in FINAL_CODES or attempt == attempts:
                    raise
            except TimeoutError as err:
                if attempt == attempts:
                    raise ChannelError(CODE_TIMEOUT) from err
            if first:
                raise _SilentError
            self.report.repeats += 1
            await self.sleep(RETRY_PAUSE_S)
        raise ChannelError(CODE_ERROR)  # not reached


__all__ = [
    "CODE_END_DEVICE",
    "CODE_NOT_SUPPORTED",
    "CODE_TIMEOUT",
    "STATUS_NOT_ASKED",
    "ChannelError",
    "Page",
    "ScanOptions",
    "ScanReport",
    "StreamedScan",
    "TableChannel",
    "Target",
    "adapter_timeout_s",
    "order_targets",
    "scan_bound_s",
    "z2m_timeout_s",
]
