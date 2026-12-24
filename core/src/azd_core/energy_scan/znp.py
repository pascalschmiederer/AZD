"""Energy scan on a Z-Stack (ZNP) coordinator over its MT serial protocol.

Zigbee2MQTT has no request for an energy scan, and a coordinator serves one host at a
time. So the scan runs while Zigbee2MQTT is stopped: AZD opens the coordinator itself
(TCP for network coordinators, a serial device otherwise), makes sure the network is
running, asks the coordinator for ``ZDO_MGMT_NWK_UPDATE_REQ`` on itself and reads the
energy values of ``ZDO_MGMT_NWK_UPDATE_NOTIFY``, then closes the connection so that
Zigbee2MQTT can open it again. Only standard library; nothing is written to the
coordinator's non-volatile memory. Commands and numbers follow the Z-Stack Monitor and
Test API as used by zigpy-znp, which the former project ran for the same purpose.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import struct
from collections.abc import Callable
from dataclasses import dataclass

from .settings import CoordinatorAddress

_LOGGER = logging.getLogger(__name__)

SOF = 0xFE
#: Command type bits of the first command byte.
SREQ, AREQ, SRSP = 0x20, 0x40, 0x60
#: Subsystems.
SYS, ZDO, UTIL, APP_CNF = 0x01, 0x05, 0x07, 0x0F
#: Command ids.
SYS_PING = 0x01
UTIL_GET_DEVICE_INFO = 0x00
ZDO_STARTUP_FROM_APP = 0x40
ZDO_MGMT_NWK_UPDATE_REQ = 0x37
ZDO_MGMT_NWK_UPDATE_NOTIFY = 0xB8
ZDO_STATE_CHANGE_IND = 0xC0
APP_CNF_BDB_COMMISSIONING_NOTIFICATION = 0x80
#: Device state "started as coordinator".
STATE_COORDINATOR = 9
#: BDB commissioning status: success, in progress, network restored, formation failure.
BDB_SUCCESS, BDB_IN_PROGRESS, BDB_NETWORK_RESTORED, BDB_FORMATION_FAILURE = 0x00, 0x01, 0x0D, 0x08
#: ZDO_STARTUP_FROM_APP answer: 0 = existing network restored.
STARTUP_RESTORED = 0
#: Zigbee channels 11 to 26 as channel mask.
ALL_CHANNELS = tuple(range(11, 27))
CHANNEL_MASK = sum(1 << c for c in ALL_CHANNELS)
#: Byte that tells the serial bootloader of CC2652 sticks to start the firmware.
SKIP_BOOTLOADER = b"\xef"
#: Seconds per ScanDuration unit: (2**n + 1) * 15.36 ms per channel.
_SYMBOL_S = 0.01536


class ZnpError(RuntimeError):
    """The coordinator did not answer as expected; ``code`` is stable, the text is not."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(slots=True)
class ScanReading:
    """Result of one energy scan: percent per channel (0-100), missing channels absent."""

    energy: dict[int, float]
    #: How the network was found: "running" or "restored" (started again by AZD).
    network: str
    sweeps: int


@dataclass(frozen=True, slots=True)
class Frame:
    cmd0: int
    cmd1: int
    data: bytes

    def encode(self) -> bytes:
        body = bytes([len(self.data), self.cmd0, self.cmd1]) + self.data
        fcs = 0
        for byte in body:
            fcs ^= byte
        return bytes([SOF]) + body + bytes([fcs])


class FrameParser:
    """Splits a byte stream into MT frames; broken frames are skipped."""

    def __init__(self) -> None:
        self._buf = bytearray()

    def feed(self, data: bytes) -> list[Frame]:
        self._buf.extend(data)
        frames: list[Frame] = []
        while True:
            start = self._buf.find(SOF)
            if start < 0:
                self._buf.clear()
                return frames
            del self._buf[:start]
            if len(self._buf) < 5:
                return frames
            length = self._buf[1]
            end = 5 + length
            if len(self._buf) < end:
                return frames
            body = bytes(self._buf[1 : end - 1])
            fcs = 0
            for byte in body:
                fcs ^= byte
            if fcs != self._buf[end - 1]:
                del self._buf[:1]  # not a frame start after all
                continue
            frames.append(Frame(body[1], body[2], body[3:]))
            del self._buf[:end]


class _Link:
    """One open connection with a reader task that sorts frames into waiting futures."""

    def __init__(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        read_transport: asyncio.BaseTransport | None = None,
    ) -> None:
        self.reader, self.writer = reader, writer
        #: Serial links read through their own pipe transport; it must be closed as well,
        #: or it keeps reading bytes meant for Zigbee2MQTT.
        self._read_transport = read_transport
        self._parser = FrameParser()
        self._waiters: list[tuple[Callable[[Frame], bool], asyncio.Future[Frame]]] = []
        self._task = asyncio.get_running_loop().create_task(self._read())

    async def _read(self) -> None:
        try:
            while data := await self.reader.read(256):
                for frame in self._parser.feed(data):
                    for match, future in list(self._waiters):
                        if not future.done() and match(frame):
                            future.set_result(frame)
                            break
        except OSError, asyncio.IncompleteReadError:
            pass
        for _match, future in self._waiters:
            if not future.done():
                future.set_exception(ZnpError("connection_lost", "coordinator connection closed"))

    def expect(self, match: Callable[[Frame], bool]) -> asyncio.Future[Frame]:
        future: asyncio.Future[Frame] = asyncio.get_running_loop().create_future()
        self._waiters.append((match, future))
        future.add_done_callback(lambda f: self._waiters.remove((match, f)))
        return future

    async def send(self, frame: Frame) -> None:
        self.writer.write(frame.encode())
        await self.writer.drain()

    async def request(self, subsystem: int, command: int, data: bytes, timeout_s: float) -> bytes:
        """Synchronous request; returns the data of the matching SRSP."""
        answer = self.expect(lambda f: f.cmd0 == SRSP | subsystem and f.cmd1 == command)
        await self.send(Frame(SREQ | subsystem, command, data))
        try:
            async with asyncio.timeout(timeout_s):
                return (await answer).data
        except TimeoutError as err:
            answer.cancel()
            text = f"no answer to MT command {subsystem:#x}/{command:#x}"
            raise ZnpError("no_answer", text) from err

    async def close(self) -> None:
        self._task.cancel()
        if self._read_transport is not None:
            self._read_transport.close()
        with contextlib.suppress(Exception):
            self.writer.close()
            await self.writer.wait_closed()
        with contextlib.suppress(asyncio.CancelledError):
            await self._task


async def _open(address: CoordinatorAddress, timeout_s: float) -> _Link:
    """Connect; a coordinator just released by Zigbee2MQTT may refuse for a moment."""
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_s
    while True:
        try:
            async with asyncio.timeout(max(0.1, deadline - loop.time())):
                if address.device is not None:
                    return await _open_serial(address.device)
                assert address.host is not None
                assert address.port is not None
                reader, writer = await asyncio.open_connection(address.host, address.port)
            return _Link(reader, writer)
        except (OSError, TimeoutError) as err:
            if loop.time() + 1.0 >= deadline:
                raise ZnpError("connect_failed", f"coordinator not reachable: {err}") from err
            await asyncio.sleep(1.0)


async def _open_serial(device: str) -> _Link:
    """Open a serial device raw at 115200 baud, 8N1, without flow control."""
    import termios  # noqa: PLC0415 - POSIX only; network coordinators need no termios

    fd = os.open(device, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
    read_transport: asyncio.BaseTransport | None = None
    try:
        attrs = termios.tcgetattr(fd)
        attrs[0] = 0  # iflag
        attrs[1] = 0  # oflag
        attrs[2] = termios.CS8 | termios.CREAD | termios.CLOCAL  # cflag
        attrs[3] = 0  # lflag
        attrs[4] = attrs[5] = termios.B115200
        termios.tcsetattr(fd, termios.TCSANOW, attrs)
        loop = asyncio.get_running_loop()
        reader = asyncio.StreamReader()
        write_file = os.fdopen(os.dup(fd), "wb", buffering=0)
        read_file = os.fdopen(fd, "rb", buffering=0)  # owns fd from here on
        fd = -1
        try:
            read_transport, _ = await loop.connect_read_pipe(
                lambda: asyncio.StreamReaderProtocol(reader), read_file
            )
            transport, protocol = await loop.connect_write_pipe(
                lambda: asyncio.StreamReaderProtocol(asyncio.StreamReader()), write_file
            )
        except BaseException:
            write_file.close()
            if read_transport is None:
                read_file.close()
            raise
        writer = asyncio.StreamWriter(transport, protocol, reader, loop)
        return _Link(reader, writer, read_transport)
    except BaseException:
        if read_transport is not None:
            read_transport.close()
        if fd >= 0:
            with contextlib.suppress(OSError):
                os.close(fd)
        raise


async def _ping(link: _Link, deadline: float) -> None:
    """Wake the firmware (skip a serial bootloader) and wait for SYS_PING until ``deadline``."""
    loop = asyncio.get_running_loop()
    while (remaining := deadline - loop.time()) > 0:
        link.writer.write(SKIP_BOOTLOADER)
        try:
            await link.request(SYS, SYS_PING, b"", min(2.0, remaining))
            return
        except ZnpError as err:
            if err.code != "no_answer":
                raise
    raise ZnpError("no_answer", "the coordinator does not answer (Z-Stack MT protocol)")


async def _ensure_network(link: _Link, timeout_s: float) -> str:
    """Return "running" or "restored"; start the stored network if it is not running.

    ``ZDO_STARTUP_FROM_APP`` restores the network from the coordinator's own memory
    (as Zigbee2MQTT does at its start). Any answer other than "restored" and any BDB
    notification other than success, in progress or ``NetworkRestored`` (for example
    ``FormationFailure``) ends the scan: AZD never forms a network.
    """
    info = await link.request(UTIL, UTIL_GET_DEVICE_INFO, b"", 5.0)
    if len(info) >= 13 and info[0] == 0 and info[12] == STATE_COORDINATOR:
        return "running"
    started = link.expect(lambda f: f.cmd0 == AREQ | ZDO and f.cmd1 == ZDO_STATE_CHANGE_IND)
    failed = link.expect(
        lambda f: (
            f.cmd0 == AREQ | APP_CNF
            and f.cmd1 == APP_CNF_BDB_COMMISSIONING_NOTIFICATION
            and bool(f.data)
            and f.data[0] not in (BDB_SUCCESS, BDB_IN_PROGRESS, BDB_NETWORK_RESTORED)
        )
    )
    try:
        answer = await link.request(ZDO, ZDO_STARTUP_FROM_APP, struct.pack("<H", 100), 10.0)
        if not answer or answer[0] != STARTUP_RESTORED:
            status = answer[0] if answer else None
            raise ZnpError("start_failed", f"network start answered {status} (not restored)")
        async with asyncio.timeout(timeout_s):
            while True:
                done, _ = await asyncio.wait({started, failed}, return_when="FIRST_COMPLETED")
                if failed in done:
                    status = failed.result().data[0]
                    failure = status == BDB_FORMATION_FAILURE
                    code = "formation_failure" if failure else "start_failed"
                    raise ZnpError(code, f"network start failed (BDB status {status:#04x})")
                frame = started.result()
                if frame.data and frame.data[0] == STATE_COORDINATOR:
                    return "restored"
                started = link.expect(
                    lambda f: f.cmd0 == AREQ | ZDO and f.cmd1 == ZDO_STATE_CHANGE_IND
                )
    except TimeoutError as err:
        raise ZnpError("start_timeout", "the network did not start in time") from err
    finally:
        started.cancel()
        failed.cancel()


async def energy_scan(
    address: CoordinatorAddress,
    *,
    duration_exp: int,
    sweeps: int,
    timeout_s: float,
    on_sweep: Callable[[int, int], None] | None = None,
) -> ScanReading:
    """Measure channels 11-26 ``sweeps`` times and average; always closes the link."""
    try:
        # Safety net: the steps keep their own deadline and name the failing step.
        async with asyncio.timeout(timeout_s + 5):
            return await _scan(address, duration_exp, sweeps, timeout_s, on_sweep)
    except TimeoutError as err:
        raise ZnpError("scan_timeout", "the coordinator did not finish in time") from err


async def _scan(
    address: CoordinatorAddress,
    duration_exp: int,
    sweeps: int,
    timeout_s: float,
    on_sweep: Callable[[int, int], None] | None,
) -> ScanReading:
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_s
    link = await _open(address, min(30.0, timeout_s))
    try:
        await _ping(link, deadline)
        network = await _ensure_network(link, max(1.0, deadline - loop.time()))
        sweep_s = len(ALL_CHANNELS) * (2**duration_exp + 1) * _SYMBOL_S
        raw: dict[int, list[int]] = {c: [] for c in ALL_CHANNELS}
        for sweep in range(sweeps):
            notify = link.expect(
                lambda f: f.cmd0 == AREQ | ZDO and f.cmd1 == ZDO_MGMT_NWK_UPDATE_NOTIFY
            )
            try:
                request = struct.pack("<HBIBBH", 0x0000, 0x02, CHANNEL_MASK, duration_exp, 1, 0)
                status = await link.request(ZDO, ZDO_MGMT_NWK_UPDATE_REQ, request, 5.0)
                if not status or status[0] != 0:
                    raise ZnpError("scan_refused", f"energy scan refused (status {status!r})")
                remaining = deadline - loop.time()
                if remaining <= 0:
                    raise ZnpError("scan_timeout", "no energy values in time")
                try:
                    async with asyncio.timeout(min(remaining, sweep_s * 4 + 10)):
                        frame = await notify
                except TimeoutError as err:
                    raise ZnpError("scan_timeout", "no energy values in time") from err
            finally:
                notify.cancel()
            for channel, value in _parse_notify(frame.data).items():
                raw[channel].append(value)
            if on_sweep is not None:
                on_sweep(sweep + 1, sweeps)
        energy = {c: round(sum(v) / len(v) * 100 / 255, 1) for c, v in raw.items() if v}
        return ScanReading(energy=energy, network=network, sweeps=sweeps)
    finally:
        await link.close()


def _parse_notify(data: bytes) -> dict[int, int]:
    """Energy value (0-255) per scanned channel of ``ZDO_MGMT_NWK_UPDATE_NOTIFY``."""
    if len(data) < 12:
        raise ZnpError("bad_answer", "energy answer too short")
    _src, status, mask, _total, _failures, count = struct.unpack_from("<HBIHHB", data)
    if status != 0:
        raise ZnpError("scan_failed", f"energy scan status {status:#04x}")
    channels = [c for c in range(32) if mask & (1 << c)]
    values = data[12 : 12 + count]
    if len(values) != count or count != len(channels):
        raise ZnpError("bad_answer", "energy answer does not match its channel mask")
    return {c: v for c, v in zip(channels, values, strict=True) if c in ALL_CHANNELS}
