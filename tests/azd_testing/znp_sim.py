"""Simulated Z-Stack coordinator on a local TCP port for energy scan tests.

It speaks the few MT commands the energy scan uses and nothing else; it never touches
a radio. Tests set the network state, the start answer and the energy values per
channel, or make it stay silent.
"""

from __future__ import annotations

import asyncio
import contextlib
import struct
from dataclasses import dataclass, field

from azd_core.energy_scan import znp


@dataclass(slots=True)
class SimulatedCoordinator:
    """TCP server answering like a Z-Stack coordinator."""

    #: Raw energy 0-255 per channel; channels left out are not reported.
    energy: dict[int, int] = field(default_factory=lambda: {c: 70 for c in range(11, 27)})
    #: Network already running (device state 9) when AZD connects.
    running: bool = True
    #: Answer to ZDO_STARTUP_FROM_APP (0 = restored).
    startup_status: int = 0
    #: BDB commissioning status sent after the start (e.g. 0x0D restored, 0x08 failure).
    bdb_status: int | None = None
    #: Answer nothing at all.
    silent: bool = False
    #: Never send the energy values.
    drop_notify: bool = False
    #: Status inside the energy notification.
    notify_status: int = 0
    requests: list[tuple[int, int]] = field(default_factory=list)
    connections: int = 0
    open_connections: int = 0
    port: int = 0
    _server: asyncio.Server | None = None

    async def start(self) -> None:
        self._server = await asyncio.start_server(self._client, "127.0.0.1", 0)
        self.port = self._server.sockets[0].getsockname()[1]

    async def stop(self) -> None:
        if self._server is not None:
            self._server.close()
            with contextlib.suppress(Exception):
                await self._server.wait_closed()

    @property
    def address(self) -> str:
        return f"tcp://127.0.0.1:{self.port}"

    async def _client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.connections += 1
        self.open_connections += 1
        parser = znp.FrameParser()
        try:
            while data := await reader.read(256):
                for frame in parser.feed(data):
                    self.requests.append((frame.cmd0, frame.cmd1))
                    if not self.silent:
                        for answer in self._answers(frame):
                            writer.write(answer.encode())
                    await writer.drain()
        except ConnectionError, OSError:
            pass
        finally:
            self.open_connections -= 1
            writer.close()

    def _answers(self, frame: znp.Frame) -> list[znp.Frame]:
        sub = frame.cmd0 & 0x1F
        if sub == znp.SYS and frame.cmd1 == znp.SYS_PING:
            return [znp.Frame(znp.SRSP | znp.SYS, znp.SYS_PING, struct.pack("<H", 0x0179))]
        if sub == znp.UTIL and frame.cmd1 == znp.UTIL_GET_DEVICE_INFO:
            state = znp.STATE_COORDINATOR if self.running else 0
            data = bytes([0]) + bytes(8) + struct.pack("<HBBB", 0, 7, state, 0)
            return [znp.Frame(znp.SRSP | znp.UTIL, znp.UTIL_GET_DEVICE_INFO, data)]
        if sub == znp.ZDO and frame.cmd1 == znp.ZDO_STARTUP_FROM_APP:
            out = [znp.Frame(znp.SRSP | znp.ZDO, frame.cmd1, bytes([self.startup_status]))]
            if self.bdb_status is not None:
                data = bytes([self.bdb_status, 0x04, 0])
                out.append(znp.Frame(znp.AREQ | znp.APP_CNF, 0x80, data))
            if self.startup_status == 0 and self.bdb_status in (None, 0, 0x0D):
                self.running = True
                ready = bytes([znp.STATE_COORDINATOR])
                out.append(znp.Frame(znp.AREQ | znp.ZDO, znp.ZDO_STATE_CHANGE_IND, ready))
            return out
        if sub == znp.ZDO and frame.cmd1 == znp.ZDO_MGMT_NWK_UPDATE_REQ:
            out = [znp.Frame(znp.SRSP | znp.ZDO, frame.cmd1, bytes([0]))]
            if not self.drop_notify:
                channels = sorted(self.energy)
                mask = sum(1 << c for c in channels)
                values = bytes(self.energy[c] for c in channels)
                head = struct.pack("<HBIHHB", 0, self.notify_status, mask, 0, 0, len(channels))
                out.append(
                    znp.Frame(znp.AREQ | znp.ZDO, znp.ZDO_MGMT_NWK_UPDATE_NOTIFY, head + values)
                )
            return out
        return []
