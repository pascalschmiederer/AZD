/**
 * Read channel of the core: exactly one read of genBasic/zclVersion per request,
 * answered with the request's id; everything else is refused without radio traffic,
 * and nothing but the read's own outcome answers it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { REQUEST_TOPIC, RESPONSE_TOPIC } from "../src/index.ts";
import { GUARD_MS, MAX_QUEUED, MIN_GAP_MS, SETTLE_MAX_MS } from "../src/reads.ts";
import { assertValidBatch, flush, type Harness, harness, IEEE_A, IEEE_R, NWK_R } from "./helpers.ts";

const BASE = "zigbee2mqtt";
const COORD = "0x00124b00000000c0";

interface Call {
    cluster: string;
    attributes: string[];
    options: Record<string, unknown>;
    resolve: (value: unknown) => void;
    reject: (error: unknown) => void;
}

/** Gives the router two endpoints (genBasic only on the second) with a scripted read. */
function withEndpoints(h: Harness): Call[] {
    const calls: Call[] = [];
    const endpoint = (inputClusters: number[], id: number) => ({
        ID: id,
        inputClusters,
        read(cluster: string, attributes: string[], options: Record<string, unknown>): Promise<unknown> {
            assert.equal(id, 2, "the endpoint with genBasic is read");
            return new Promise((resolve, reject) => calls.push({ cluster, attributes, options, resolve, reject }));
        },
        write(): Promise<unknown> {
            throw new Error("never written");
        },
        command(): Promise<unknown> {
            throw new Error("no command is sent");
        },
    });
    const router = h.zigbee.devices.find((d) => d.ieeeAddr === IEEE_R);
    assert.ok(router?.zh);
    (router.zh as { endpoints: unknown }).endpoints = [endpoint([6], 1), endpoint([0, 6], 2)];
    return calls;
}

function request(h: Harness, message: object | string, topic = `${BASE}/${REQUEST_TOPIC}`): void {
    h.bus.emit("mqtt", { topic, message: typeof message === "string" ? message : JSON.stringify(message) });
}

// biome-ignore lint/suspicious/noExplicitAny: parsed JSON
function responses(h: Harness): any[] {
    return h.mqtt.published.filter((p) => p.topic === RESPONSE_TOPIC).map((p) => JSON.parse(p.payload));
}

async function started(): Promise<{ h: Harness; calls: Call[] }> {
    const h = harness();
    const calls = withEndpoints(h);
    await h.collector.start();
    return { h, calls };
}

const read = (id: string, ieee = IEEE_R, extra: object = {}) => ({
    id,
    action: "read_zcl_version",
    ieee,
    timeout_ms: 10_000,
    ...extra,
});

test("the capability is reported and a request reads genBasic zclVersion once, answered with its id", async () => {
    const { h, calls } = await started();
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.caps.read_requests, "available");
    request(h, read("q-1"));
    await flush();
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.cluster, "genBasic");
    assert.deepEqual(calls[0]?.attributes, ["zclVersion"]);
    assert.deepEqual(calls[0]?.options, { disableRecovery: true, sendPolicy: "immediate", timeout: 10_000 });
    await h.clock.advance(37);
    calls[0]?.resolve({ zclVersion: 8 });
    await flush();
    const [answer] = responses(h);
    assert.deepEqual(answer, {
        schema: "azd.collector.response",
        version: 1,
        collector: { id: "run-1", version: answer.collector.version },
        id: "q-1",
        t: h.clock.wall(),
        ieee: IEEE_R,
        ok: true,
        ms: 37,
    });
    const published = h.mqtt.published.find((p) => p.topic === RESPONSE_TOPIC);
    assert.deepEqual(published?.options, {
        clientOptions: { retain: false, qos: 0 },
        skipLog: true,
        meta: { isEntityState: true },
    });
    // The value read is never passed on.
    assert.ok(!published?.payload.includes("zclVersion"));
    for (const p of h.mqtt.published) if (p.topic !== RESPONSE_TOPIC) assertValidBatch(JSON.parse(p.payload));
    await h.collector.stop();
});

test("anything but the one read is refused without radio traffic", async () => {
    const { h, calls } = await started();
    const refused = [
        { id: "a1", action: "read", ieee: IEEE_R },
        { id: "a2", action: "write_zcl_version", ieee: IEEE_R },
        read("a3", IEEE_R, { cluster: "genOnOff" }),
        read("a4", IEEE_R, { attributes: ["onOff"] }),
        read("a5", IEEE_R, { command: "off" }),
        read("a6", "0x1234"),
        read("a7", IEEE_R, { timeout_ms: 999 }),
        read("a8", IEEE_R, { timeout_ms: 60_001 }),
        { id: "a9", action: "mgmt_bind", ieee: IEEE_R },
        { id: "a10", action: "mgmt_lqi", ieee: IEEE_R, start: 256 },
        { id: "a11", action: "mgmt_rtg", ieee: IEEE_R, start: -1 },
        { id: "a12", action: "mgmt_lqi", ieee: IEEE_R, cluster: 0x0033 },
        { id: "a13", action: "read_zcl_version", ieee: IEEE_R, start: 0 },
    ];
    for (const message of refused) request(h, message);
    const zdo = (h.adapter as { zdoCalls: unknown[] }).zdoCalls;
    // Without a usable id nothing is answered at all.
    for (const message of [
        read(""),
        read("x".repeat(65)),
        read("bad id"),
        { action: "read_zcl_version", ieee: IEEE_R },
        "not json",
        "[1]",
        "x".repeat(2_000),
    ])
        request(h, message);
    // Another topic is not the channel.
    request(h, read("b1"), `${BASE}/bridge/request/read`);
    await flush();
    assert.equal(calls.length, 0);
    assert.equal(zdo.length, 0);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.ok, r.code]),
        refused.map((m) => [m.id, false, "rejected"]),
    );
    await h.collector.stop();
});

test("only the read's own outcome answers: device messages and other requests do not", async () => {
    const { h, calls } = await started();
    const adapter = h.adapter as { sendZclFrameToEndpoint: (...args: unknown[]) => Promise<unknown> };
    request(h, read("q-1"));
    await flush();
    // The availability ping of Zigbee2MQTT and a report of the device in the meantime.
    await adapter.sendZclFrameToEndpoint(IEEE_R, NWK_R, 1, { cluster: { ID: 0 } }, 10_000);
    h.bus.emit("message", { device: h.zigbee.devices[2], linkquality: 90 });
    await h.clock.advance(3_000);
    assert.deepEqual(responses(h), []);
    calls[0]?.reject(new Error("Data request failed with status '(0xcd: NWK_NO_ROUTE)'"));
    await flush();
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.ok, r.code, r.ms]),
        [["q-1", false, "no_route", undefined]],
    );
    await h.collector.stop();
});

test("a read herdsman does not end is answered no_result; the next read waits for it", async () => {
    const { h, calls } = await started();
    request(h, read("q-1", IEEE_R, { timeout_ms: 2_000 }));
    request(h, read("q-2", IEEE_R, { timeout_ms: 2_000 }));
    await flush();
    assert.equal(calls.length, 1);
    await h.clock.advance(2_000 + GUARD_MS - 1);
    assert.deepEqual(responses(h), []);
    await h.clock.advance(1);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.code]),
        [["q-1", "no_result"]],
    );
    // Strictly one at a time: the second read waits until herdsman ends the first.
    await h.clock.advance(5_000);
    assert.equal(calls.length, 1);
    calls[0]?.resolve({});
    await flush();
    await h.clock.advance(MIN_GAP_MS);
    assert.equal(calls.length, 2);
    // The late settle answered nothing more.
    assert.equal(responses(h).length, 1);
    // A read that never ends holds the channel at most SETTLE_MAX_MS.
    await h.clock.advance(2_000 + GUARD_MS);
    request(h, read("q-3"));
    await flush();
    assert.equal(calls.length, 2);
    for (let i = 0; i < SETTLE_MAX_MS / 1_000 + 1; i++) await h.clock.advance(1_000);
    assert.equal(calls.length, 3);
    await h.collector.stop();
});

test("a ZCL status in the device's answer is an answer, a failed data request is not", async () => {
    const { h, calls } = await started();
    request(h, read("z-1"));
    await flush();
    await h.clock.advance(20);
    calls[0]?.reject(
        new Error(
            "ZCL command 0x00124b00000000aa/2 genBasic.read([\"zclVersion\"]) failed (Status 'UNSUPPORTED_ATTRIBUTE')",
        ),
    );
    await flush();
    await h.clock.advance(MIN_GAP_MS);
    request(h, read("z-2"));
    await flush();
    calls[1]?.reject(new Error("ZCL command failed (Data request failed with status '(0xe9: MAC_NO_ACK)')"));
    await flush();
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.ok, r.ms, r.zcl_status, r.code]),
        [
            ["z-1", true, 20, "UNSUPPORTED_ATTRIBUTE", undefined],
            ["z-2", false, undefined, undefined, "no_ack"],
        ],
    );
    await h.collector.stop();
});

test("reads run one at a time with a gap; a full queue and repeated ids are refused", async () => {
    const { h, calls } = await started();
    for (let i = 0; i < MAX_QUEUED + 3; i++) request(h, read(`q${i}`));
    request(h, read("q0")); // repeated: ignored
    await flush();
    assert.equal(calls.length, 1, "one read at a time");
    // One running, MAX_QUEUED waiting, two refused.
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.code]),
        [
            [`q${MAX_QUEUED + 1}`, "channel_busy"],
            [`q${MAX_QUEUED + 2}`, "channel_busy"],
        ],
    );
    calls[0]?.resolve({});
    await flush();
    assert.equal(calls.length, 1, "the next read waits for the gap");
    await h.clock.advance(MIN_GAP_MS);
    assert.equal(calls.length, 2);
    await h.collector.stop();
});

test("unknown devices and the coordinator are not read; nothing is answered after stop", async () => {
    const { h, calls } = await started();
    request(h, read("u1", "0x00124b00000000ff"));
    request(h, read("u2", COORD));
    request(h, read("u3", IEEE_A)); // no endpoint
    for (let i = 0; i < 4; i++) await h.clock.advance(MIN_GAP_MS);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.code]),
        [
            ["u1", "unknown_device"],
            ["u2", "unknown_device"],
            ["u3", "no_endpoint"],
        ],
    );
    request(h, read("s1"));
    await flush();
    await h.collector.stop();
    calls.at(-1)?.resolve({});
    request(h, read("s2"));
    await flush();
    assert.deepEqual(
        responses(h).map((r) => r.id),
        ["u1", "u2", "u3"],
    );
});
