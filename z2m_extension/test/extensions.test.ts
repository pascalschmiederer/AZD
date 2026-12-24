/**
 * What the collector adds to contract v1 for Z-Stack (send status and confirm
 * time, coordinator restart, join parent, report numbering, Zigbee2MQTT processing
 * time, dropped UNPI frames) and how it degrades without the byte stream. Every
 * published batch is checked against the core schema.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { dataRequestFailure, srspStatus } from "../src/index.ts";
import { unpiFrame } from "../src/unpi.ts";
import {
    assertValidBatch,
    EmberAdapter,
    flush,
    type Harness,
    harness,
    IEEE_A,
    IEEE_R,
    incoming,
    NWK_A,
    resetInd,
    tcDeviceInd,
    ZStackAdapter,
} from "./helpers.ts";

const REPORT = [0x18, 0x07, 0x0a]; // global, TSN 7, report attributes
const READ_RSP = [0x18, 0x08, 0x01]; // global response: carries OUR TSN

async function started(h: Harness = harness()): Promise<Harness> {
    await h.collector.start();
    return h;
}

function zstack(h: Harness): ZStackAdapter {
    return h.adapter as ZStackAdapter;
}

function emit(h: Harness, bytes: Uint8Array): void {
    zstack(h).transport.emit("data", Buffer.from(bytes));
}

async function send(h: Harness, frame: object = { name: "zcl frame" }): Promise<unknown> {
    return await zstack(h).sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, frame, 10_000, false, false);
}

function checkOutput(h: Harness): void {
    for (const p of h.mqtt.published) assertValidBatch(JSON.parse(p.payload));
}

// ---------------------------------------------------------------- send status

test("every data request reports its AF_DATA_CONFIRM status and time", async () => {
    const h = await started();
    const adapter = zstack(h);
    adapter.confirm = async () => {
        h.clock.now += 6_400; // a long wait for a missing route
        return 0xcd;
    };
    await send(h);
    adapter.confirm = async () => 9999; // herdsman: no confirm within its timeout
    await send(h);
    adapter.confirm = async () => {
        throw new Error("SRSP - AF - dataRequest after 6000ms");
    };
    await send(h).catch(() => undefined);
    adapter.confirm = async () => {
        // herdsman's text: statusDescription() gives "(0x02: INVALID_PARAM)".
        throw new Error(
            "--> 'SREQ: AF - dataRequest' failed with status '(0x02: INVALID_PARAM)' (expected '(0x00: SUCCESS)')",
        );
    };
    await send(h).catch(() => undefined);
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("request_done").map((e) => e.confirms),
        [
            [{ ms: 6_400, status: 0xcd }],
            [{ ms: 0, failure: "no_confirm" }],
            [{ ms: 0, failure: "srsp_timeout" }],
            [{ ms: 0, failure: "srsp_rejected", srsp_status: 0x02 }],
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

test("a data request outside a watched attempt is not attributed to a request", async () => {
    const h = await started();
    await zstack(h).dataRequest(NWK_A, 1);
    await send(h);
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("request_done").map((e) => e.confirms),
        [[{ ms: 0, status: 0 }]],
    );
    await h.collector.stop();
});

test("herdsman's failure texts map to confirm failures", () => {
    assert.equal(dataRequestFailure(new Error("SRSP - AF - dataRequest after 6000ms")), "srsp_timeout");
    assert.equal(
        dataRequestFailure(new Error("--> 'SREQ' failed with status 'X' (expected 'SUCCESS')")),
        "srsp_rejected",
    );
    assert.equal(dataRequestFailure(new Error("Cannot request when znp has not been initialized yet")), "error");
    assert.equal(dataRequestFailure(null), "error");
    assert.equal(
        srspStatus(new Error("--> 'x' failed with status '(0x11: BUFFER_FULL)' (expected '(0x00: SUCCESS)')")),
        0x11,
    );
    assert.equal(srspStatus(new Error("--> 'x' failed with status 'odd'")), null);
});

// ---------------------------------------------------------------- coordinator restart

test("SYS_RESET_IND becomes coordinator_reset and is handed over at once", async () => {
    const h = await started();
    zstack(h).resetExpected = false;
    emit(h, resetInd(0x02));
    await flush(); // no timer: the batch goes out before Zigbee2MQTT can stop
    const [reset] = h.mqtt.events("coordinator_reset");
    const { t, ...rest } = reset;
    assert.deepEqual(rest, {
        type: "coordinator_reset",
        reason: 2,
        transport_rev: 2,
        product_id: 1,
        major_rel: 2,
        minor_rel: 7,
        hw_rev: 1,
        expected: false,
    });
    // A short body (reason only) and an adapter without the flag (herdsman 11.3.0).
    delete zstack(h).resetExpected;
    emit(h, unpiFrame(0x41, 0x80, [0x00]));
    await flush();
    const [, short] = h.mqtt.events("coordinator_reset");
    assert.deepEqual(Object.keys(short).sort(), ["reason", "t", "type"]);
    emit(h, unpiFrame(0x41, 0x80, [])); // empty: nothing to report
    await h.clock.advance(5_000);
    assert.equal(h.mqtt.events("coordinator_reset").length, 2);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- join parent

test("ZDO_TC_DEV_IND reports the parent and fills the address table", async () => {
    const h = await started();
    emit(h, tcDeviceInd(0x5151, IEEE_R, NWK_A));
    emit(h, incoming(0x5151, { payload: REPORT }));
    emit(h, unpiFrame(0x45, 0xca, [0x51, 0x51, 1, 2, 3])); // too short: ignored
    await h.clock.advance(5_000);
    const [join] = h.mqtt.events("device_join");
    assert.deepEqual([join.ieee, join.nwk, join.parent], [IEEE_R, 0x5151, NWK_A]);
    assert.equal(h.mqtt.events("device_join").length, 1);
    assert.equal(h.mqtt.events("frame_rx").at(-1).ieee, IEEE_R);
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- report numbering

test("only frames the device originated carry endpoint and TSN", async () => {
    const h = await started();
    emit(h, incoming(NWK_A, { payload: REPORT }));
    emit(h, incoming(NWK_A, { payload: READ_RSP }));
    emit(h, incoming(NWK_A, { payload: REPORT, broadcast: true }));
    emit(h, incoming(NWK_A, { payload: REPORT, cluster: 0x0021 })); // Green Power
    emit(h, incoming(NWK_A, { payload: [0x1c, 0x5f, 0x11, 0x09, 0x0a] })); // manufacturer specific
    // A cluster command of ours (TSN 0x42) and the device's answer with that TSN.
    const ours = { header: { transactionSequenceNumber: 0x42, frameControl: { frameType: 1 } }, cluster: { ID: 6 } };
    await send(h, ours);
    emit(h, incoming(NWK_A, { payload: [0x19, 0x42, 0x00] })); // our answer: not counted
    emit(h, incoming(NWK_A, { payload: [0x19, 0x42, 0x00] })); // the match is used up: the device's own
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("frame_rx").map((e) => [e.src_ep, e.zcl_tsn]),
        [
            [1, 7],
            [undefined, undefined],
            [undefined, undefined],
            [undefined, undefined],
            [1, 0x09],
            [undefined, undefined],
            [1, 0x42],
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- processing time

test("Zigbee2MQTT processing time from report frame to published state, payload never read", async () => {
    const h = await started();
    const entity = (name: string, extra: object = {}) => ({
        topic: `zigbee2mqtt/${name}`,
        get payload(): string {
            throw new Error("the payload must never be read");
        },
        options: { meta: { isEntityState: true } },
        ...extra,
    });
    emit(h, incoming(NWK_A, { payload: REPORT }));
    h.clock.now += 30;
    h.bus.emit("published", entity("Sensor A", { options: { meta: { isEntityState: false } } }));
    h.bus.emit("published", entity("bridge/state"));
    h.bus.emit("published", entity("Router R")); // nothing waiting for it
    h.bus.emit("published", entity("Sensor A"));
    h.bus.emit("published", entity("Sensor A")); // second publish: nothing waiting any more
    // Stale: a report never published within 10 s is not measured.
    emit(h, incoming(NWK_A, { payload: REPORT }));
    h.clock.now += 10_001;
    h.bus.emit("published", entity("Sensor A"));
    await h.clock.advance(5_000);
    const events = h.mqtt.events("state_published");
    assert.deepEqual(
        events.map((e) => [e.ieee, e.proc_ms]),
        [[IEEE_A, 30]],
    );
    assert.equal(h.collector.faults, 0, "the payload getter was never touched");
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- transport errors

test("dropped UNPI frames are reported once per batch round", async () => {
    const h = await started();
    const bad = incoming(NWK_A).slice();
    bad[bad.length - 1] = (bad[bad.length - 1] as number) ^ 0xff; // wrong checksum
    emit(h, bad);
    emit(h, new Uint8Array([0xfe, 0xff, 0x44, 0x81, 0x00])); // length above 250
    emit(h, incoming(NWK_A));
    await h.clock.advance(5_000);
    const [errors] = h.mqtt.events("transport_errors");
    assert.ok(errors.fcs >= 1, "wrong checksum counted");
    assert.ok(errors.length >= 1, "length counted");
    emit(h, incoming(NWK_A));
    await h.clock.advance(5_000);
    assert.equal(h.mqtt.events("transport_errors").length, 1, "nothing new, nothing reported");
    checkOutput(h);
    await h.collector.stop();
});

// ---------------------------------------------------------------- capabilities

test("without adapter.transport (herdsman before 11.0.0) only the stream capabilities are unsupported", async () => {
    const h = await started(harness(new ZStackAdapter({ publicTransport: false })));
    zstack(h).znp.transport.emit("data", Buffer.from(incoming(NWK_A, { trailer: [NWK_A, 30] })));
    await send(h);
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1);
    for (const name of [
        "hops",
        "route_records",
        "coordinator_reset",
        "join_parent",
        "sequence",
        "transport_errors",
        "z2m_processing",
    ]) {
        assert.equal(caps.caps[name], "unsupported", name);
        assert.match(caps.reasons[name], /before 11\.0\.0/);
    }
    for (const name of ["round_trips", "retries", "send_status", "confirm_time"]) {
        assert.equal(caps.caps[name], "available", name);
    }
    assert.equal(zstack(h).znp.transport.listenerCount("data"), 0, "the private stream is not read");
    assert.equal(h.mqtt.events("frame_rx").length, 0);
    assert.equal(h.mqtt.events("request_done").length, 1);
    checkOutput(h);
    await h.collector.stop();
});

test("another adapter: answer time and frames from device messages, the rest marked unsupported", async () => {
    const h = await started(harness(new EmberAdapter()));
    await (h.adapter as EmberAdapter).sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, {}, 10_000);
    h.bus.emit("message", { device: h.zigbee.devices[1], linkquality: 77 });
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1).caps;
    assert.equal(caps.round_trips, "available");
    assert.equal(caps.frames, "available");
    for (const name of [
        "hops",
        "sequence",
        "send_status",
        "confirm_time",
        "coordinator_reset",
        "join_parent",
        "z2m_processing",
        "transport_errors",
    ]) {
        assert.equal(caps[name], "unsupported", name);
    }
    const [done] = h.mqtt.events("request_done");
    assert.equal(done.confirms, undefined);
    assert.equal(h.mqtt.events("frame_rx")[0].zcl_tsn, undefined);
    checkOutput(h);
    await h.collector.stop();
});

test("with advanced.output attribute there is no state message to time", async () => {
    const h = harness();
    const settings = { get: () => ({ mqtt: { base_topic: "zigbee2mqtt" }, advanced: { output: "attribute" } }) };
    const { default: Collector } = await import("../src/index.ts");
    const c = new Collector(
        h.zigbee,
        h.mqtt,
        null,
        null,
        h.bus,
        null,
        null,
        null,
        settings,
        { info() {}, warning() {} },
        {
            wall: h.clock.wall,
            now: h.clock.monotonic,
            setTimeout: h.clock.setTimeout,
            clearTimeout: h.clock.clearTimeout,
            randomId: () => "run-2",
        },
    );
    await c.start();
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.caps.z2m_processing, "unsupported");
    assert.match(caps.reasons.z2m_processing, /attribute/);
    await c.stop();
});

test("stop removes the dataRequest hook", async () => {
    const h = await started();
    assert.ok(Object.hasOwn(h.adapter, "dataRequest"));
    await h.collector.stop();
    assert.ok(!Object.hasOwn(h.adapter, "dataRequest"));
});
