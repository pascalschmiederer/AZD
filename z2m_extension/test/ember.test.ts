/**
 * The collector on an EmberZNet coordinator, stage by stage in the order of
 * against a look-alike of herdsman's EmberAdapter and Ezsp (helpers.ts). Each
 * private piece it relies on is also removed on its own: only the capability that needs
 * it may turn unsupported. Every published batch is checked against the core schema.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
    assertValidBatch,
    EmberAdapter,
    type EzspDouble,
    flush,
    type Harness,
    harness,
    IEEE_A,
    IEEE_R,
    NWK_A,
    NWK_R,
} from "./helpers.ts";

const UNICAST = 0;
const MULTICAST_LOOPBACK = 3;
const BROADCAST = 4;
const BROADCAST_LOOPBACK = 5;
const DIRECT = 0;
const VIA_BINDING = 2;
const HA = 0x0104;
const SL_OK = 0x0000;
const SL_DELIVERY_FAILED = 0x0c02;
const SL_NETWORK_DOWN = 0x0016;
const REPORT = [0x18, 0x07, 0x0a, 0x00, 0x00, 0x21, 0x01, 0x00]; // global, TSN 7, report attributes
const IEEE_NEW = "0x00124b00000000ee";

async function started(h: Harness = harness(new EmberAdapter({ ezsp: true }))): Promise<Harness> {
    await h.collector.start();
    return h;
}

function ezsp(h: Harness): EzspDouble {
    return (h.adapter as EmberAdapter).ezsp as EzspDouble;
}

function aps(cluster = 0x0006, { profileId = HA, groupId = 0, sourceEndpoint = 1 } = {}): object {
    return { profileId, clusterId: cluster, sourceEndpoint, destinationEndpoint: 1, options: 0, groupId, sequence: 9 };
}

function rx(
    h: Harness,
    nwk: number,
    { type = UNICAST, lqi = 150, rssi = -61, contents = REPORT, cluster = 0x0006, profileId = HA, groupId = 0 } = {},
): void {
    ezsp(h).ezspIncomingMessageHandler(
        type,
        aps(cluster, { profileId, groupId }),
        {
            senderShortId: nwk,
            senderLongId: "0x0000000000000000",
            bindingIndex: 0xff,
            addressIndex: 0xff,
            lastHopLqi: lqi,
            lastHopRssi: rssi,
            lastHopTimestamp: 0,
        } as unknown as { lastHopLqi: number; senderShortId: number },
        Buffer.from(contents),
    );
}

function checkOutput(h: Harness): void {
    for (const p of h.mqtt.published) assertValidBatch(JSON.parse(p.payload));
}

const strip = ({ t, ...rest }: { t: number }): object => rest;

// ---------------------------------------------------------------- capabilities

test("capabilities on EmberZNet: what EZSP delivers, and last hop, hops and retries unsupported", async () => {
    const h = await started();
    await h.clock.advance(5_000);
    const { caps, reasons } = h.mqtt.events("capabilities").at(-1);
    for (const name of [
        "frames",
        "rssi",
        "route_records",
        "send_status",
        "confirm_time",
        "join_parent",
        "sequence",
        "z2m_processing",
        "round_trips",
        "ash_errors",
        "ncp_errors",
        "stack_status",
        "network_status",
    ]) {
        assert.equal(caps[name], "available", name);
    }
    for (const name of ["hops", "retries", "coordinator_reset", "transport_errors"]) {
        assert.equal(caps[name], "unsupported", name);
        assert.ok(reasons[name].length > 0, name);
    }
    assert.match(reasons.hops, /last hop/);
    assert.match(reasons.retries, /retries/);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- (1) route records

test("(1) route records carry the last hop's LQI and RSSI and teach the address table", async () => {
    const h = await started();
    ezsp(h).ezspIncomingRouteRecordHandler(0x5151, IEEE_NEW, 201, -48, 2, [NWK_R, 0x1111]);
    ezsp(h).ezspIncomingRouteRecordHandler(NWK_A, IEEE_A, 99, -80, 0, []);
    rx(h, 0x5151);
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("route_record").map(strip), [
        { type: "route_record", nwk: 0x5151, relays: [NWK_R, 0x1111], last_hop_lqi: 201, last_hop_rssi: -48 },
        { type: "route_record", nwk: NWK_A, relays: [], last_hop_lqi: 99, last_hop_rssi: -80 },
    ]);
    // The EUI of the route record names the sender of the next frame.
    assert.equal(h.mqtt.events("frame_rx")[0].ieee, IEEE_NEW);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- (2) frames with RSSI

test("(2) every received cluster frame reports LQI and RSSI, never twice and never our own", async () => {
    const h = await started();
    rx(h, NWK_A, { lqi: 120, rssi: -70 });
    // Zigbee2MQTT's device message for the same frame is not reported a second time.
    h.bus.emit("message", { device: h.zigbee.devices[1], linkquality: 120 });
    rx(h, NWK_R, { type: BROADCAST, rssi: -90 });
    rx(h, NWK_A, { type: BROADCAST_LOOPBACK });
    rx(h, NWK_A, { type: MULTICAST_LOOPBACK });
    rx(h, NWK_A, { profileId: 0 }); // ZDO: not a cluster frame
    rx(h, 0); // the coordinator itself
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("frame_rx").map(strip), [
        { type: "frame_rx", nwk: NWK_A, ieee: IEEE_A, lqi: 120, rssi: -70, broadcast: false, src_ep: 1, zcl_tsn: 7 },
        { type: "frame_rx", nwk: NWK_R, ieee: IEEE_R, lqi: 150, rssi: -90, broadcast: true },
    ]);
    for (const e of h.mqtt.events("frame_rx")) {
        assert.equal(e.last_hop, undefined, "EmberZNet reports no last hop");
        assert.equal(e.radius, undefined);
    }
    checkOutput(h);
    await h.collector.stop();
});

test("(2) EmberZNet frames feed report numbering and the Zigbee2MQTT processing time", async () => {
    const h = await started();
    rx(h, NWK_A);
    h.clock.now += 12;
    h.bus.emit("published", { topic: "zigbee2mqtt/Sensor A", options: { meta: { isEntityState: true } } });
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("state_published").map(strip), [
        { type: "state_published", ieee: IEEE_A, proc_ms: 12 },
    ]);
    await h.collector.stop();
});

// ---------------------------------------------------------------- (3) send status

test("(3) send status of unicasts in the SLStatus range, with the time from ezspSendUnicast", async () => {
    const h = await started();
    const e = ezsp(h);
    const frame = { cluster: { ID: 0x0006 }, header: { transactionSequenceNumber: 3, frameControl: { frameType: 1 } } };
    await (h.adapter as EmberAdapter).sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, frame, 10_000, false, false);
    const [, , apsFrame, tag] = e.sent[0] as [number, number, object, number];
    h.clock.now += 42;
    e.ezspMessageSentHandler(SL_DELIVERY_FAILED, DIRECT, NWK_A, apsFrame, tag);
    // Unknown tag: status without time. ZDO, bindings and the coordinator: nothing.
    e.ezspMessageSentHandler(SL_OK, DIRECT, NWK_R, aps(), 0x77);
    e.ezspMessageSentHandler(SL_OK, DIRECT, NWK_R, aps(0x0005, { profileId: 0 }), 0x78);
    e.ezspMessageSentHandler(SL_OK, VIA_BINDING, 3, aps(), 0x79);
    e.ezspMessageSentHandler(SL_OK, DIRECT, 0, aps(), 0x7a);
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("message_sent").map(strip), [
        { type: "message_sent", nwk: NWK_A, ieee: IEEE_A, status: SL_DELIVERY_FAILED, ms: 42 },
        { type: "message_sent", nwk: NWK_R, ieee: IEEE_R, status: SL_OK },
    ]);
    // The request itself is timed as on every adapter; no Z-Stack confirms are invented.
    const [done] = h.mqtt.events("request_done");
    assert.equal(done.outcome, "ok");
    assert.equal(done.confirms, undefined);
    assert.equal(done.retries, undefined);
    checkOutput(h);
    await h.collector.stop();
});

test("(3) a tag reused for another destination or cluster is not timed", async () => {
    const h = await started();
    const e = ezsp(h);
    await e.ezspSendUnicast(DIRECT, NWK_A, aps(0x0006), 5, Buffer.from([0]));
    h.clock.now += 10;
    e.ezspMessageSentHandler(SL_OK, DIRECT, NWK_R, aps(0x0006), 5);
    e.ezspMessageSentHandler(SL_OK, DIRECT, NWK_A, aps(0x0008), 5);
    e.ezspMessageSentHandler(SL_OK, DIRECT, NWK_A, aps(0x0006), 5);
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("message_sent").map((m) => m.ms),
        [undefined, undefined, 10],
    );
    await h.collector.stop();
});

// ---------------------------------------------------------------- (4) ASH counters and fatal errors

test("(4) ASH error counters: only read, growth per batch round, herdsman's hourly clear detected", async () => {
    const h = await started();
    const ash = ezsp(h).ash;
    ash.counters.rxCrcErrors = 3;
    await h.clock.advance(5_000);
    ash.counters.rxCrcErrors = 5;
    ash.counters.txReDataFrames = 1;
    // herdsman's watchdog reads and clears every hour; what grew before is not lost.
    ash.readAndClearCounters();
    ash.counters.rxCrcErrors = 1;
    await h.clock.advance(5_000);
    await h.clock.advance(5_000); // nothing grew: no event
    // The ASH layer starts over (NCP reset): a smaller value is a new start, not negative.
    ash.counters.rxCrcErrors = 0;
    await h.clock.advance(5_000);
    ash.counters.rxCrcErrors = 2;
    ash.counters.rxAllFrames = 500; // not an error counter
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("ash_errors").map((e) => e.counts),
        [{ rxCrcErrors: 3 }, { rxCrcErrors: 3, txReDataFrames: 1 }, { rxCrcErrors: 2 }],
    );
    assert.equal(ash.clears, 1, "the collector never clears the counters itself");
    assert.equal(ash.counters.rxAllFrames, 500, "the collector never writes the counters");
    checkOutput(h);
    await h.collector.stop();
});

test("(4) a fatal ASH error and the reset request it causes are one event, sent at once", async () => {
    const h = await started();
    const e = ezsp(h);
    await h.clock.advance(5_000);
    const before = h.mqtt.published.length;
    e.ash.counters.rxAckTimeouts = 4;
    e.ash.emit("fatalError", 0x52);
    e.emit("ncpNeedsResetAndInit", 0x52);
    await flush();
    assert.ok(h.mqtt.published.length > before, "flushed without waiting for the tick");
    assert.deepEqual(h.mqtt.events("ncp_error").map(strip), [{ type: "ncp_error", source: "ash", status: 0x52 }]);
    assert.deepEqual(h.mqtt.events("ash_errors").at(-1).counts, { rxAckTimeouts: 4 });
    // A reset request of the EZSP layer alone (e.g. a transaction error) is its own event.
    h.clock.now += 5_000;
    e.emit("ncpNeedsResetAndInit", 0x31);
    await flush();
    assert.deepEqual(
        h.mqtt.events("ncp_error").map((x) => [x.source, x.status]),
        [
            ["ash", 0x52],
            ["ezsp", 0x31],
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- (5) stack, network and route errors

test("(5) stack status is sent at once, network status names the node", async () => {
    const h = await started();
    const e = ezsp(h);
    await h.clock.advance(5_000);
    const before = h.mqtt.published.length;
    e.ezspStackStatusHandler(SL_NETWORK_DOWN);
    await flush();
    assert.ok(h.mqtt.published.length > before);
    e.ezspIncomingNetworkStatusHandler(0x0b, NWK_R);
    e.ezspIncomingNetworkStatusHandler(0x00, 0x7777);
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("stack_status").map(strip), [{ type: "stack_status", status: SL_NETWORK_DOWN }]);
    assert.deepEqual(h.mqtt.events("network_status").map(strip), [
        { type: "network_status", nwk: NWK_R, ieee: IEEE_R, code: 0x0b },
        { type: "network_status", nwk: 0x7777, code: 0x00 },
    ]);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- (6) parent at join

test("(6) joins report their parent; leaving and denied joins do not", async () => {
    const h = await started();
    const e = ezsp(h);
    e.ezspTrustCenterJoinHandler(0x6a6a, IEEE_NEW, 1, 1, NWK_R); // unsecured join through a router
    e.ezspTrustCenterJoinHandler(NWK_A, IEEE_A, 0, 3, 0); // secured rejoin at the coordinator
    e.ezspTrustCenterJoinHandler(0x6b6b, "0x00124b00000000ef", 2, 3, 0); // left
    e.ezspTrustCenterJoinHandler(0x6c6c, "0x00124b00000000f0", 1, 2, 0); // denied
    rx(h, 0x6a6a);
    await h.clock.advance(5_000);
    assert.deepEqual(h.mqtt.events("device_join").map(strip), [
        { type: "device_join", ieee: IEEE_NEW, nwk: 0x6a6a, parent: NWK_R, source: "ember" },
        { type: "device_join", ieee: IEEE_A, nwk: NWK_A, parent: 0, source: "ember" },
    ]);
    assert.equal(h.mqtt.events("frame_rx")[0].ieee, IEEE_NEW);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- missing pieces

const PIECES: Array<[string, string[]]> = [
    ["ezspIncomingRouteRecordHandler", ["route_records"]],
    ["ezspIncomingMessageHandler", ["frames", "rssi", "sequence", "z2m_processing"]],
    ["ezspMessageSentHandler", ["send_status", "confirm_time"]],
    ["ezspSendUnicast", ["confirm_time"]],
    ["ezspStackStatusHandler", ["stack_status"]],
    ["ezspIncomingNetworkStatusHandler", ["network_status"]],
    ["ezspTrustCenterJoinHandler", ["join_parent"]],
];

for (const [method, lost] of PIECES) {
    test(`without Ezsp.${method} only ${lost.join(", ")} turn unsupported`, async () => {
        const adapter = new EmberAdapter({ ezsp: true });
        const e = adapter.ezsp as EzspDouble;
        Object.defineProperty(e, method, { value: undefined, configurable: true, writable: true });
        const h = await started(harness(adapter));
        await h.clock.advance(5_000);
        const { caps, reasons } = h.mqtt.events("capabilities").at(-1);
        for (const name of lost) {
            if (name === "frames") {
                // Zigbee2MQTT's device messages take over (LQI only).
                assert.equal(caps.frames, "available");
                assert.match(reasons.frames, /device messages/);
            } else {
                assert.equal(caps[name], "unsupported", name);
            }
        }
        for (const name of [
            "route_records",
            "send_status",
            "stack_status",
            "network_status",
            "join_parent",
            "ash_errors",
            "ncp_errors",
        ]) {
            if (!lost.includes(name)) assert.equal(caps[name], "available", name);
        }
        assert.equal(h.collector.faults, 0);
        checkOutput(h);
        await h.collector.stop();
    });
}

test("without readable ASH counters or emitters only ash_errors and ncp_errors turn unsupported", async () => {
    const adapter = new EmberAdapter({ ezsp: true });
    const e = adapter.ezsp as EzspDouble;
    (e as unknown as { ash: unknown }).ash = undefined;
    (e as unknown as { on: unknown }).on = undefined;
    const h = await started(harness(adapter));
    await h.clock.advance(5_000);
    const { caps } = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.ash_errors, "unsupported");
    assert.equal(caps.ncp_errors, "unsupported");
    assert.equal(caps.frames, "available");
    assert.equal(caps.send_status, "available");
    assert.equal(h.collector.faults, 0);
    await h.collector.stop();
});

test("an EmberAdapter without ezsp: only answer times and device messages, nothing crashes", async () => {
    const h = await started(harness(new EmberAdapter()));
    h.bus.emit("message", { device: h.zigbee.devices[1], linkquality: 77 });
    await h.clock.advance(5_000);
    const { caps } = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.round_trips, "available");
    assert.equal(caps.frames, "available");
    for (const name of [
        "rssi",
        "route_records",
        "send_status",
        "join_parent",
        "ash_errors",
        "ncp_errors",
        "stack_status",
        "network_status",
    ]) {
        assert.equal(caps[name], "unsupported", name);
    }
    assert.equal(h.mqtt.events("frame_rx").length, 1);
    assert.equal(h.collector.faults, 0);
    await h.collector.stop();
});

test("a throwing piece of input is a counted fault; herdsman's handler still runs", async () => {
    const h = await started();
    const e = ezsp(h);
    let seen = 0;
    e.on("stackStatus", () => seen++);
    let reads = 0;
    // Throws on the first read only (the collector's, which runs before herdsman's).
    const hostile = {
        lastHopLqi: 1,
        get senderShortId(): number {
            if (reads++ === 0) throw new Error("boom");
            return NWK_A;
        },
    };
    e.ezspIncomingMessageHandler(
        UNICAST,
        aps(),
        hostile as unknown as { lastHopLqi: number; senderShortId: number },
        Buffer.from(REPORT),
    );
    e.ezspStackStatusHandler(SL_OK);
    assert.equal(seen, 1);
    assert.ok(h.collector.faults >= 1);
    await h.collector.stop();
});

test("stop restores every EZSP method and removes every listener", async () => {
    const adapter = new EmberAdapter({ ezsp: true });
    const e = adapter.ezsp as EzspDouble;
    const methods = PIECES.map(([m]) => m);
    const ownBefore = methods.filter((m) => Object.hasOwn(e, m));
    const clearBefore = Object.hasOwn(e.ash, "readAndClearCounters");
    const listeners = [e.listenerCount("ncpNeedsResetAndInit"), e.ash.listenerCount("fatalError")];
    const h = await started(harness(adapter));
    for (const m of methods) assert.ok(Object.hasOwn(e, m), `${m} watched`);
    await h.collector.stop();
    assert.deepEqual(
        methods.filter((m) => Object.hasOwn(e, m)),
        ownBefore,
    );
    assert.equal(Object.hasOwn(e.ash, "readAndClearCounters"), clearBefore);
    assert.deepEqual([e.listenerCount("ncpNeedsResetAndInit"), e.ash.listenerCount("fatalError")], listeners);
    // After stop nothing is reported any more.
    const count = h.mqtt.published.length;
    rx(h, NWK_A);
    e.ash.emit("fatalError", 0x52);
    await h.clock.advance(70_000);
    assert.equal(h.mqtt.published.length, count);
});
