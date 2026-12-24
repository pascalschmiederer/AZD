/**
 * The collector on a real zigbee-herdsman EmberAdapter, in both versions in
 * package.json (11.4.2 and 11.3.0). EZSP callback frames are written byte by byte as the
 * NCP sends them and handed to herdsman's own `Ezsp.callbackDispatch`, so herdsman's
 * parser decides the argument positions the collector reads. Only the edges a test
 * cannot have are replaced: no serial port is opened, and `ezspSendUnicast` (which
 * would talk to the NCP) answers OK. What this proves: the handler names and argument
 * order, that herdsman still handles every callback while the collector watches, the
 * real ASH counters and their hourly clear, and the real error events.
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { assertValidBatch, type EmberAdapter as FakeEmber, harness, IEEE_A, IEEE_R, NWK_A, NWK_R } from "./helpers.ts";

const require = createRequire(import.meta.url);
// biome-ignore lint/suspicious/noExplicitAny: herdsman's internals, typed loosely on purpose
type Any = any;
const quiet = (): void => undefined;

interface Herdsman {
    version: string;
    EmberAdapter: Any;
    EzspBuffalo: Any;
    FrameID: Any;
    Zcl: Any;
}

function load(pkg: string): Herdsman {
    const { EmberAdapter } = require(`${pkg}/dist/adapter/ember/adapter/emberAdapter.js`) as Any;
    const { EzspBuffalo } = require(`${pkg}/dist/adapter/ember/ezsp/buffalo.js`) as Any;
    const { EzspFrameID } = require(`${pkg}/dist/adapter/ember/ezsp/enums.js`) as Any;
    const { Zcl, setLogger } = require(pkg) as Any;
    setLogger({ debug: quiet, info: quiet, warning: quiet, error: quiet });
    const { version } = require(`${pkg}/package.json`) as { version: string };
    return { version, EmberAdapter, EzspBuffalo, FrameID: EzspFrameID, Zcl };
}

const VERSIONS = [load("zigbee-herdsman"), load("zigbee-herdsman-11.3")];
const SL_DELIVERY_FAILED = 0x0c02;
const SL_NETWORK_DOWN = 0x0016;
const IEEE_NEW = "0x00124b00000000ee";

for (const hv of VERSIONS) {
    const { EmberAdapter, EzspBuffalo, FrameID, Zcl } = hv;

    function realAdapter(): Any {
        const adapter = new EmberAdapter(
            { panID: 0x1a62, channelList: [11] },
            { path: "/azd-test/no-port", adapter: "ember" },
            "/azd-test/no-backup.json",
            {},
        );
        adapter.ezsp.setProtocolVersion(0x10); // what a current NCP negotiates
        adapter.sends = 0;
        // The one edge to the NCP: accept every unicast.
        adapter.ezsp.ezspSendUnicast = async () => [0, ++adapter.sends];
        adapter.on("disconnected", quiet);
        return adapter;
    }

    /** Write one callback frame as the NCP sends it and let herdsman dispatch it. */
    function dispatch(adapter: Any, id: number, write: (b: Any) => void): void {
        const ezsp = adapter.ezsp;
        const contents: Buffer = ezsp.callbackFrameContents;
        contents.fill(0);
        const b = new EzspBuffalo(contents, 0);
        b.writeUInt8(1); // sequence
        b.writeUInt8(0x90); // frame control low: callback
        b.writeUInt8(0x01); // frame control high: extended format version 1
        b.writeUInt16(id);
        write(b);
        ezsp.callbackFrameLength = b.getPosition();
        ezsp.callbackBuffalo.setPosition(5);
        ezsp.callbackDispatch();
    }

    function aps(b: Any, cluster: number, profile = 0x0104): void {
        b.writeEmberApsFrame({
            profileId: profile,
            clusterId: cluster,
            sourceEndpoint: 1,
            destinationEndpoint: 1,
            options: 0,
            groupId: 0,
            sequence: 4,
        });
    }

    test(`${hv.version}: frames with RSSI and route records, read as herdsman reads them`, async () => {
        const adapter = realAdapter();
        const payloads: Any[] = [];
        adapter.on("zclPayload", (p: Any) => payloads.push(p));
        const h = harness(adapter as unknown as FakeEmber);
        await h.collector.start();
        const report = Zcl.Frame.create(
            Zcl.FrameType.GLOBAL,
            Zcl.Direction.SERVER_TO_CLIENT,
            true,
            undefined,
            0x21,
            "report",
            "genOnOff",
            [{ attrId: 0, dataType: Zcl.DataType.BOOLEAN, attrData: 1 }],
            {},
        ).toBuffer();
        dispatch(adapter, FrameID.INCOMING_ROUTE_RECORD_HANDLER, (b) => {
            b.writeUInt16(NWK_A);
            b.writeIeeeAddr(IEEE_A);
            b.writeUInt8(188); // last hop LQI
            b.writeInt8(-55); // last hop RSSI
            b.writeUInt8(1);
            b.writeListUInt16([NWK_R]);
        });
        dispatch(adapter, FrameID.INCOMING_MESSAGE_HANDLER, (b) => {
            b.writeUInt8(0); // unicast
            aps(b, 0x0006);
            b.writeUInt16(NWK_A); // sender
            b.writeIeeeAddr("0x0000000000000000");
            b.writeUInt8(0xff);
            b.writeUInt8(0xff);
            b.writeUInt8(144); // LQI
            b.writeInt8(-67); // RSSI
            b.writeUInt32(0);
            b.writePayload(report);
        });
        await h.clock.advance(5_000);
        assert.equal(payloads.length, 1, "herdsman still handled the frame");
        assert.equal(payloads[0].linkquality, 144);
        const [route] = h.mqtt.events("route_record");
        assert.deepEqual(
            [route.nwk, route.relays, route.last_hop_lqi, route.last_hop_rssi],
            [NWK_A, [NWK_R], 188, -55],
        );
        const [frame] = h.mqtt.events("frame_rx");
        assert.deepEqual(
            [frame.nwk, frame.ieee, frame.lqi, frame.rssi, frame.src_ep, frame.zcl_tsn],
            [NWK_A, IEEE_A, 144, -67, 1, 0x21],
        );
        for (const p of h.mqtt.published) assertValidBatch(JSON.parse(p.payload));
        await h.collector.stop();
        assert.ok(!Object.hasOwn(adapter.ezsp, "ezspIncomingMessageHandler"), "restored");
    });

    test(`${hv.version}: herdsman's send path, its messageSent and the time between`, async () => {
        const adapter = realAdapter();
        const h = harness(adapter as unknown as FakeEmber);
        await h.collector.start();
        const frame = Zcl.Frame.create(
            Zcl.FrameType.SPECIFIC,
            Zcl.Direction.CLIENT_TO_SERVER,
            true, // no default response: herdsman waits for nothing
            undefined,
            0x31,
            "on",
            "genOnOff",
            {},
            {},
        );
        await adapter.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, frame, 2_000, true, false);
        assert.equal(adapter.sends, 1);
        h.clock.now += 37;
        dispatch(adapter, FrameID.MESSAGE_SENT_HANDLER, (b) => {
            b.writeUInt32(SL_DELIVERY_FAILED);
            b.writeUInt8(0); // direct
            b.writeUInt16(NWK_A);
            aps(b, 0x0006);
            b.writeUInt16(1); // the tag herdsman's send gave this unicast (its first)
        });
        await h.clock.advance(5_000);
        const [sent] = h.mqtt.events("message_sent");
        assert.deepEqual([sent.nwk, sent.ieee, sent.status, sent.ms], [NWK_A, IEEE_A, SL_DELIVERY_FAILED, 37]);
        await h.collector.stop();
    });

    test(`${hv.version}: stack status, network status and joins pass through to herdsman`, async () => {
        const adapter = realAdapter();
        const joined: Any[] = [];
        adapter.on("deviceJoined", (p: Any) => joined.push(p));
        const h = harness(adapter as unknown as FakeEmber);
        await h.collector.start();
        dispatch(adapter, FrameID.STACK_STATUS_HANDLER, (b) => b.writeUInt32(SL_NETWORK_DOWN));
        dispatch(adapter, FrameID.INCOMING_NETWORK_STATUS_HANDLER, (b) => {
            b.writeUInt8(0x0b);
            b.writeUInt16(NWK_R);
        });
        dispatch(adapter, FrameID.TRUST_CENTER_JOIN_HANDLER, (b) => {
            b.writeUInt16(0x6a6a);
            b.writeIeeeAddr(IEEE_NEW);
            b.writeUInt8(1); // unsecured join
            b.writeUInt8(1); // send key in the clear
            b.writeUInt16(NWK_R);
        });
        await h.clock.advance(5_000);
        assert.deepEqual(
            joined.map((p) => [p.ieeeAddr, p.networkAddress]),
            [[IEEE_NEW, 0x6a6a]],
            "herdsman still announced the join",
        );
        assert.deepEqual(
            h.mqtt.events("stack_status").map((e) => e.status),
            [SL_NETWORK_DOWN],
        );
        const [ns] = h.mqtt.events("network_status");
        assert.deepEqual([ns.nwk, ns.ieee, ns.code], [NWK_R, IEEE_R, 0x0b]);
        const [join] = h.mqtt.events("device_join");
        assert.deepEqual([join.ieee, join.nwk, join.parent, join.source], [IEEE_NEW, 0x6a6a, NWK_R, "ember"]);
        await h.collector.stop();
    });

    test(`${hv.version}: real ASH counters, herdsman's hourly clear and a fatal error`, async () => {
        const adapter = realAdapter();
        const h = harness(adapter as unknown as FakeEmber);
        await h.collector.start();
        const ash = adapter.ezsp.ash;
        assert.equal(typeof ash.counters.rxCrcErrors, "number");
        ash.counters.rxCrcErrors += 2;
        ash.counters.rxNakFrames += 1;
        const values = ash.readAndClearCounters(); // herdsman's watchdog, every hour
        assert.equal(values.length, 27);
        ash.counters.rxCrcErrors += 1;
        await h.clock.advance(5_000);
        assert.deepEqual(h.mqtt.events("ash_errors")[0].counts, { rxCrcErrors: 3, rxNakFrames: 1 });
        // The ASH layer emits fatalError; the EZSP layer passes it on as a reset request.
        ash.emit("fatalError", 0x52);
        adapter.ezsp.emit("ncpNeedsResetAndInit", 0x52);
        await h.clock.advance(5_000);
        assert.deepEqual(
            h.mqtt.events("ncp_error").map((e) => [e.source, e.status]),
            [["ash", 0x52]],
        );
        await h.collector.stop();
        assert.equal(ash.listenerCount("fatalError"), 0);
        assert.ok(!Object.hasOwn(ash, "readAndClearCounters"), "restored");
    });
}
