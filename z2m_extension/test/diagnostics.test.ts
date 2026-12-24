/**
 * Coordinator diagnostics adapters under fault injection: an adapter that throws,
 * reports nonsense capabilities, hangs on stop or gets broken input disturbs neither
 * Zigbee2MQTT (its send path and the stream herdsman reads) nor the collector nor the
 * other adapters. Every published batch is checked against the core schema.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { COORDINATOR_DIAGNOSTICS } from "../src/coordinators.ts";
import { ADAPTER_STOP_MS, type CoordinatorDiagnostics, type DiagnosticsAdapter } from "../src/diagnostics.ts";
import { CONFIG_TOPIC } from "../src/index.ts";
import { unpiFrame } from "../src/unpi.ts";
import {
    assertValidBatch,
    EmberAdapter,
    type EzspDouble,
    type Harness,
    harness,
    IEEE_A,
    incoming,
    NWK_A,
    ZStackAdapter,
} from "./helpers.ts";

const BOOM = (): never => {
    throw new Error("injected adapter fault");
};

/** Throws from every method, including create's result. */
const throwing: DiagnosticsAdapter = {
    name: "throwing",
    create: () => ({
        install: BOOM,
        capabilities: BOOM,
        deliversFrames: BOOM,
        drain: BOOM,
        onUnpiFrame: BOOM,
        onConfig: BOOM,
        stop: BOOM,
        retire: BOOM,
    }),
};

function config(h: Harness, message: object): void {
    h.bus.emit("mqtt", { topic: `zigbee2mqtt/${CONFIG_TOPIC}`, message: JSON.stringify(message) });
}

function checkOutput(h: Harness): void {
    for (const p of h.mqtt.published) assertValidBatch(JSON.parse(p.payload));
}

async function send(h: Harness): Promise<unknown> {
    const frame = { cluster: { ID: 6 }, header: { transactionSequenceNumber: 3 } };
    return await (h.adapter as ZStackAdapter).sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, frame, 10_000, false, false);
}

test("an adapter that throws everywhere disturbs neither Zigbee2MQTT, the collector nor the other adapters", async () => {
    const adapter = new ZStackAdapter();
    const answer = { ok: "herdsman's answer" };
    adapter.script = async () => answer;
    const herdsman: Buffer[] = [];
    adapter.transport.on("data", (chunk: Buffer) => herdsman.push(chunk));
    // First in the list: the adapters after it must still run.
    const h = harness(adapter, { diagnostics: [throwing, ...COORDINATOR_DIAGNOSTICS] });
    await assert.doesNotReject(h.collector.start());
    assert.equal(await send(h), answer, "the send path keeps its result");
    const chunk = Buffer.from(incoming(NWK_A));
    adapter.transport.emit("data", chunk);
    assert.deepEqual(herdsman, [chunk], "herdsman still reads the stream");
    config(h, { action: "zerostack_check" });
    await h.clock.advance(5_000);
    assert.equal(h.mqtt.events("frame_rx").length, 1);
    assert.equal(h.mqtt.events("request_done").length, 1);
    // ZeroStack got the check behind the throwing adapter: a second state report.
    assert.ok(h.mqtt.events("zerostack").length >= 2);
    const { caps } = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.zerostack, "unsupported");
    assert.equal(caps.ash_errors, "unsupported");
    assert.ok(h.collector.faults >= 5, `faults ${h.collector.faults}`);
    checkOutput(h);
    await assert.doesNotReject(h.collector.stop());
});

test("an adapter that fails to be created falls back to its absent capabilities", async () => {
    const broken: DiagnosticsAdapter = {
        name: "broken",
        create: BOOM,
        absent: (caps) => caps.set("broken_source", "unsupported", "not available"),
    };
    const h = harness(new ZStackAdapter(), { diagnostics: [broken, ...COORDINATOR_DIAGNOSTICS] });
    await h.collector.start();
    await h.clock.advance(5_000);
    const { caps } = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.broken_source, "unsupported");
    assert.equal(caps.zerostack, "unsupported");
    assert.equal(h.collector.faults, 1);
    checkOutput(h);
    await h.collector.stop();
});

test("unknown capability states and names of an adapter are dropped whole; the event stays valid", async () => {
    const nonsense = (set: (caps: Parameters<CoordinatorDiagnostics["capabilities"]>[0]) => void) => ({
        name: "nonsense",
        create: (): CoordinatorDiagnostics => ({
            install: () => undefined,
            capabilities: set,
            stop: () => undefined,
            retire: () => undefined,
        }),
    });
    const h = harness(new ZStackAdapter(), {
        diagnostics: [
            nonsense((caps) => {
                caps.set("half_reported", "available", "would be fine alone");
                caps.set("odd", "maybe" as "available", "unknown state");
            }),
            nonsense((caps) => caps.set("", "available", "empty name")),
            nonsense((caps) => caps.set("frames", "limited", 42 as unknown as string)),
        ],
    });
    await h.collector.start();
    await h.clock.advance(5_000);
    const { caps, reasons } = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.half_reported, undefined, "nothing of a failing adapter is taken");
    assert.equal(caps.odd, undefined);
    assert.equal(caps.frames, "available");
    assert.equal(reasons.frames, "Z-Stack byte stream");
    assert.equal(h.collector.faults, 3);
    checkOutput(h);
    await h.collector.stop();
});

test("an adapter whose stop never ends holds up shutdown only for its limit; the others still stop", async () => {
    const hanging: DiagnosticsAdapter = {
        name: "hanging",
        create: () => ({
            install: () => undefined,
            capabilities: () => undefined,
            stop: () => new Promise<void>(() => undefined),
            retire: () => undefined,
        }),
    };
    const rejecting: DiagnosticsAdapter = {
        name: "rejecting",
        create: () => ({
            install: () => undefined,
            capabilities: () => undefined,
            stop: () => Promise.reject(new Error("injected rejection")),
            retire: () => undefined,
        }),
    };
    const adapter = new EmberAdapter({ ezsp: true });
    const e = adapter.ezsp as EzspDouble;
    const h = harness(adapter, { diagnostics: [hanging, rejecting, ...COORDINATOR_DIAGNOSTICS] });
    await h.collector.start();
    assert.ok(Object.hasOwn(e, "ezspIncomingMessageHandler"), "EmberZNet watched");
    let stopped = false;
    const stopping = h.collector.stop().then(() => {
        stopped = true;
    });
    await h.clock.advance(ADAPTER_STOP_MS - 1);
    assert.equal(stopped, false);
    await h.clock.advance(1 + 2_000);
    await stopping;
    assert.equal(stopped, true);
    assert.equal(Object.hasOwn(e, "ezspIncomingMessageHandler"), false, "EmberZNet restored after the hanging one");
    assert.equal(h.collector.faults, 1, "the rejection is a counted fault");
    assert.deepEqual(h.clock.timers, [], "no timer left");
});

test("broken frames and broken EZSP callbacks are ignored; herdsman gets them unchanged", async () => {
    // Z-Stack: frames the adapters look at (AF_DATA_CONFIRM, SYS_RESET_IND), too short, too
    // long, with a wrong checksum, and a ZeroStack reply nobody asked for.
    const adapter = new ZStackAdapter();
    const herdsman: Buffer[] = [];
    adapter.transport.on("data", (chunk: Buffer) => herdsman.push(chunk));
    const h = harness(adapter);
    await h.collector.start();
    const bad = unpiFrame(0x44, 0x80, [0]);
    bad[bad.length - 1] = (bad.at(-1) as number) ^ 0xff;
    const chunks = [
        unpiFrame(0x44, 0x80, []),
        unpiFrame(
            0x44,
            0x80,
            Array.from({ length: 40 }, (_, i) => i),
        ),
        unpiFrame(0x41, 0x80, []),
        unpiFrame(0x61, 0x73, [0, 1]),
        unpiFrame(0x60, 0x00, [0x02, 0x21, 0x73]), // MT RPC error: unknown command
        bad,
        Uint8Array.from([0xfe, 0xff, 0x00]),
    ].map((c) => Buffer.from(c));
    for (const c of chunks) adapter.transport.emit("data", c);
    assert.deepEqual(herdsman, chunks);
    // EmberZNet: callbacks with arguments of the wrong kind.
    const ember = new EmberAdapter({ ezsp: true });
    const e = ember.ezsp as EzspDouble;
    const passed: unknown[][] = [];
    e.on("messageSent", (...args: unknown[]) => passed.push(args));
    const h2 = harness(ember);
    await h2.collector.start();
    const watched = e as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const args of [
        [],
        [null, null, null, null],
        ["x", {}, { senderShortId: "a" }, 5],
        [-1, "0x", -5, 999, "x", "y", "z"],
    ]) {
        for (const name of [
            "ezspIncomingMessageHandler",
            "ezspIncomingRouteRecordHandler",
            "ezspMessageSentHandler",
            "ezspStackStatusHandler",
            "ezspIncomingNetworkStatusHandler",
            "ezspTrustCenterJoinHandler",
        ])
            try {
                watched[name]?.(...args);
            } catch {
                // herdsman's own handler may throw on such input; the collector must not add to it
            }
    }
    e.ash.emit("fatalError", "not a status");
    e.emit("ncpNeedsResetAndInit", -1);
    assert.equal(passed.length, 4, "herdsman's handler ran every time");
    await h.clock.advance(5_000);
    await h2.clock.advance(5_000);
    for (const x of [h, h2]) {
        checkOutput(x);
        for (const type of ["frame_rx", "route_record", "message_sent", "stack_status", "network_status", "ncp_error"])
            assert.deepEqual(x.mqtt.events(type), [], type);
        assert.equal(x.mqtt.events("coordinator_reset").length, 0);
        await x.collector.stop();
    }
    assert.equal(h.collector.faults + h2.collector.faults, 0, "broken input is not even a fault");
});
