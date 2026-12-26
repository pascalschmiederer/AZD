"""A real ZHA of Home Assistant on a made-up Z-Stack radio (no hardware, no sockets).

The integration, the packages ``zha``, ``zigpy`` and ``zigpy_znp`` are the installed ones;
only the methods of the radio library that talk to the serial port are replaced. Requests
into the network fail at once: AZD must not send any.
"""

from __future__ import annotations

import asyncio
import contextlib
import time
from collections.abc import AsyncGenerator, Callable
from dataclasses import dataclass, field
from typing import Any
from unittest.mock import patch

import zigpy.exceptions
import zigpy.types as t
import zigpy.zdo.types as zdo_t
from homeassistant.components.zha.helpers import get_zha_gateway
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import MockConfigEntry
from zigpy.device import Device, Status
from zigpy_znp import commands
from zigpy_znp.api import ZNP
from zigpy_znp.zigbee.application import ControllerApplication

COORDINATOR = "00:12:4b:00:00:00:00:01"
ROUTER = "00:12:4b:00:00:00:00:02"
SENSOR = "00:12:4b:00:00:00:00:03"
KEY = bytes(range(0xA0, 0xB0))
ON_OFF, BASIC, TEMPERATURE = 0x0006, 0x0000, 0x0402


@dataclass
class FakeRadio:
    """What the made-up coordinator knows and what was asked of it."""

    #: The running application objects, the newest last.
    apps: list[ControllerApplication] = field(default_factory=list)
    sent: list[Any] = field(default_factory=list)
    fail: bool = False
    devices: Callable[[ControllerApplication], None] | None = None

    @property
    def app(self) -> ControllerApplication:
        return self.apps[-1]

    def device(self, ieee: str) -> Device:
        device = self.app.get_device(ieee=t.EUI64.convert(ieee))
        assert isinstance(device, Device)
        return device

    def frame(self, source: int, last_hop: int, radius: int = 29) -> None:
        """A frame of ``source`` arrives over ``last_hop``."""
        message = commands.AF.IncomingMsg.Callback(
            GroupId=0,
            ClusterId=ON_OFF,
            SrcAddr=source,
            SrcEndpoint=1,
            DstEndpoint=1,
            WasBroadcast=False,
            LQI=77,
            SecurityUse=False,
            TimeStamp=0,
            TSN=1,
            Data=b"\x08\x01\x0a\x00\x00\x10\x01",
            MacSrcAddr=last_hop,
            MsgResultRadius=radius,
        )
        self.app._znp.frame_received(message.to_frame())


def add_device(
    app: ControllerApplication, ieee: str, nwk: int, *, router: bool, clusters: list[int]
) -> Device:
    """A device as ZHA knows it after its interview."""
    device: Device = app.add_device(t.EUI64.convert(ieee), t.NWK(nwk))
    device.node_desc = zdo_t.NodeDescriptor(
        logical_type=zdo_t.LogicalType.Router if router else zdo_t.LogicalType.EndDevice,
        complex_descriptor_available=0,
        user_descriptor_available=0,
        reserved=0,
        aps_flags=0,
        frequency_band=zdo_t.NodeDescriptor.FrequencyBand.Freq2400MHz,
        mac_capability_flags=(
            zdo_t.NodeDescriptor.MACCapabilityFlags.MainsPowered
            | zdo_t.NodeDescriptor.MACCapabilityFlags.RxOnWhenIdle
            | zdo_t.NodeDescriptor.MACCapabilityFlags.FullFunctionDevice
            if router
            else zdo_t.NodeDescriptor.MACCapabilityFlags.AllocateAddress
        ),
        manufacturer_code=4476,
        maximum_buffer_size=82,
        maximum_incoming_transfer_size=82,
        server_mask=11264,
        maximum_outgoing_transfer_size=82,
        descriptor_capability_field=0,
    )
    device.manufacturer, device.model = "Example", "Plug" if router else "Sensor"
    endpoint: Any = device.add_endpoint(1)
    endpoint.profile_id = 0x0104
    endpoint.device_type = 0x0051 if router else 0x0302
    for cluster in clusters:
        endpoint.add_input_cluster(cluster)
    endpoint.status = 1
    device.status = Status.ENDPOINTS_INIT
    device.last_seen = time.time() - 5
    device.lqi = 120
    return device


def neighbor(ieee: str, nwk: int, kind: str, relationship: str, lqi: int) -> zdo_t.Neighbor:
    """One entry of a neighbour table."""
    return zdo_t.Neighbor(
        extended_pan_id=t.EUI64.convert("aa:bb:cc:dd:ee:ff:00:11"),
        ieee=t.EUI64.convert(ieee),
        nwk=t.NWK(nwk),
        device_type=zdo_t.Neighbor.DeviceType[kind],
        rx_on_when_idle=zdo_t.Neighbor.RxOnWhenIdle.On,
        relationship=zdo_t.Neighbor.Relationship[relationship],
        reserved1=0,
        permit_joining=zdo_t.Neighbor.PermitJoins.Unknown,
        reserved2=0,
        depth=1,
        lqi=lqi,
    )


def route(destination: int, next_hop: int) -> zdo_t.Route:
    """One active entry of a routing table."""
    return zdo_t.Route(
        DstNWK=t.NWK(destination),
        RouteStatus=zdo_t.RouteStatus.Active,
        MemoryConstrained=0,
        ManyToOne=0,
        RouteRecordRequired=0,
        Reserved=0,
        NextHop=t.NWK(next_hop),
    )


def small_network(app: ControllerApplication) -> None:
    """A plug that routes and a sensor behind it, with the tables of an earlier scan."""
    known = {str(ieee) for ieee in app.devices}
    if ROUTER not in known:
        add_device(app, ROUTER, 0x1111, router=True, clusters=[BASIC, ON_OFF])
        add_device(app, SENSOR, 0x2222, router=False, clusters=[BASIC, TEMPERATURE])
    scan(app)


def scan(app: ControllerApplication) -> None:
    """ZHA scanned the network: new objects, as ``zigpy.topology`` stores them."""
    neighbors, routes = app.topology.neighbors, app.topology.routes
    neighbors[t.EUI64.convert(COORDINATOR)] = [neighbor(ROUTER, 0x1111, "Router", "Sibling", 180)]
    neighbors[t.EUI64.convert(ROUTER)] = [
        neighbor(COORDINATOR, 0x0000, "Coordinator", "Parent", 170),
        neighbor(SENSOR, 0x2222, "EndDevice", "Child", 90),
    ]
    routes[t.EUI64.convert(COORDINATOR)] = [route(0x2222, 0x1111)]
    routes[t.EUI64.convert(ROUTER)] = [route(0x0000, 0x0000)]


@contextlib.asynccontextmanager
async def fake_radio() -> AsyncGenerator[FakeRadio]:
    """Replace the serial side of ``zigpy_znp`` while the context is open."""
    radio = FakeRadio(devices=small_network)

    async def connect(self: ControllerApplication) -> None:
        if radio.fail:
            raise OSError("no such port")
        self._znp = ZNP(self.config)
        self._bind_callbacks()

    async def disconnect(self: ControllerApplication) -> None:
        self._znp = None

    async def load_network_info(self: ControllerApplication, *, load_devices: bool = False) -> None:
        node, network = self.state.node_info, self.state.network_info
        node.nwk, node.ieee = t.NWK(0), t.EUI64.convert(COORDINATOR)
        node.logical_type = zdo_t.LogicalType.Coordinator
        node.model, node.manufacturer, node.version = "CC2652", "Texas Instruments", "20240710"
        network.extended_pan_id = t.EUI64.convert("aa:bb:cc:dd:ee:ff:00:11")
        network.pan_id, network.channel, network.nwk_update_id = t.PanId(0x1A62), 15, 0
        network.network_key.key = t.KeyData(KEY)

    async def start_network(self: ControllerApplication) -> None:
        me = add_device(self, COORDINATOR, 0, router=True, clusters=[BASIC])
        description: Any = me.node_desc
        me.node_desc = description.replace(logical_type=zdo_t.LogicalType.Coordinator)
        radio.apps.append(self)
        if radio.devices is not None:
            radio.devices(self)

    async def send(self: ControllerApplication, packet: Any) -> None:
        radio.sent.append(packet)
        raise zigpy.exceptions.DeliveryError("nothing is sent in this test")

    async def nothing(self: ControllerApplication, *_args: Any, **_kwargs: Any) -> None:
        return None

    # Only two platforms: the others need packages of their own.
    platforms = patch("homeassistant.components.zha.PLATFORMS", (Platform.SENSOR, Platform.SWITCH))
    radio_side = patch.multiple(
        ControllerApplication,
        connect=connect,
        disconnect=disconnect,
        load_network_info=load_network_info,
        start_network=start_network,
        send_packet=send,
        permit=nothing,
        permit_ncp=nothing,
        force_remove=nothing,
        add_endpoint=nothing,
        _watchdog_feed=nothing,
        create=True,
    )
    with platforms, radio_side:
        yield radio


async def add_zha(hass: HomeAssistant) -> MockConfigEntry:
    """Set ZHA up as its own dialog would leave it."""
    entry = MockConfigEntry(
        domain="zha",
        title="CC2652",
        version=5,
        minor_version=2,
        data={
            "device": {"path": "/dev/ttyFAKE0", "baudrate": 115200, "flow_control": None},
            "radio_type": "znp",
        },
    )
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    if entry.state is ConfigEntryState.LOADED:
        # ZHA asks mains-powered devices for their state in the background after its
        # start: wait for it, so that a test counts only what is sent later.
        async with asyncio.timeout(30):
            while not get_zha_gateway(hass).config.allow_polling:  # noqa: ASYNC110
                await asyncio.sleep(0.01)
    await hass.async_block_till_done()
    return entry
