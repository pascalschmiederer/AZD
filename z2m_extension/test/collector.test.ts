/**
 * The collector inside a fake Zigbee2MQTT. First what it must NEVER do (change a
 * send, leave hooks behind, stack hooks, throw out of start, publish elsewhere),
 * then what it reports; every published batch is checked against the core schema.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import AzdCollector, { EVENTS_TOPIC } from "../src/index.ts";
import {
    assertValidBatch,
    EmberAdapter,
    flush,
    type Harness,
    harness,
    IEEE_A,
    IEEE_R,
    incoming,
    logger,
    NWK_A,
    NWK_R,
    routeRecord,
    type ZStackAdapter,
} from "./helpers.ts";

const FRAME = { name: "zcl frame" };
/** One data request, confirmed with SUCCESS at once (the fake adapter's default). */
const OK = [{ ms: 0, status: 0 }];

async function started(h: Harness = harness()): Promise<Harness> {
    await h.collector.start();
    return h;
}

async function send(h: Harness, frame: object = { ...FRAME }, ieee = IEEE_A): Promise<unknown> {
    return await (h.adapter as ZStackAdapter).sendZclFrameToEndpoint(ieee, NWK_A, 1, frame, 10_000, false, false);
}

/** Every batch is valid and nothing else was published. */
function checkOutput(h: Harness): void {
    for (const p of h.mqtt.published) {
        assert.equal(p.topic, EVENTS_TOPIC);
        assert.equal(p.options?.clientOptions?.retain, false);
        assert.equal(p.options?.meta?.isEntityState, true, "kept away from the frontend clients");
        assertValidBatch(JSON.parse(p.payload));
    }
}

// ---------------------------------------------------------------- never

test("the send path keeps its result, its rejection and its synchronous throw", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const answer = { data: [1] };
    adapter.script = async () => answer;
    assert.equal(await send(h), answer);
    const failure = new Error("Data request failed with error: 'MAC_NO_ACK' (233)");
    adapter.script = async () => {
        throw failure;
    };
    await assert.rejects(send(h), (e) => e === failure);

    class Plain {
        promise = Promise.resolve("same");
        sendZclFrameToEndpoint(): unknown {
            return this.promise;
        }
    }
    const plain = new Plain();
    const p = await started(harness(plain as unknown as EmberAdapter));
    assert.equal(plain.sendZclFrameToEndpoint(), plain.promise, "the very same promise object");
    const thrower = {
        sendZclFrameToEndpoint(): never {
            throw new TypeError("sync");
        },
    };
    const t = await started(harness(thrower as unknown as EmberAdapter));
    assert.throws(() => thrower.sendZclFrameToEndpoint(), TypeError);
    await Promise.all([h.collector.stop(), p.collector.stop(), t.collector.stop()]);
});

test("stop restores the adapter, the transport and the event bus exactly", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    assert.ok(Object.hasOwn(adapter, "sendZclFrameToEndpoint"));
    assert.equal(adapter.znp.transport.listenerCount("data"), 1);
    assert.ok(h.bus.count() > 0);
    await h.collector.stop();
    assert.ok(!Object.hasOwn(adapter, "sendZclFrameToEndpoint"));
    assert.ok(!Object.hasOwn(adapter, "sendZclFrameToEndpointInternal"));
    assert.equal(adapter.znp.transport.listenerCount("data"), 0);
    assert.equal(h.bus.count(), 0);
    assert.equal(Object.getOwnPropertySymbols(adapter).length, 0);
    assert.equal(h.clock.timers.length, 0, "no timer left behind");
});

test("a wrapper put over ours survives our stop as a passthrough", async () => {
    const h = await started();
    const adapter = h.adapter as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
    const ours = adapter.sendZclFrameToEndpoint as (...a: unknown[]) => Promise<unknown>;
    const foreign = function (this: unknown, ...args: unknown[]): Promise<unknown> {
        return ours.apply(this, args);
    };
    adapter.sendZclFrameToEndpoint = foreign;
    await h.collector.stop();
    assert.equal(adapter.sendZclFrameToEndpoint, foreign);
    assert.deepEqual(await send(h), { ok: true });
});

test("a newer copy retires the older one's hooks: one request, one event", async () => {
    const h = await started();
    const second = new AzdCollector(
        h.zigbee,
        h.mqtt,
        null,
        null,
        h.bus,
        null,
        null,
        null,
        { get: () => ({ mqtt: { base_topic: "zigbee2mqtt" } }) },
        logger,
        {
            wall: h.clock.wall,
            now: h.clock.monotonic,
            setTimeout: h.clock.setTimeout,
            clearTimeout: h.clock.clearTimeout,
            randomId: () => "run-2",
        },
    );
    await second.start();
    const adapter = h.adapter as ZStackAdapter;
    assert.equal(adapter.znp.transport.listenerCount("data"), 1, "no stacked stream listener");
    await send(h);
    await h.clock.advance(5_000);
    const done = h.mqtt.batches().filter((b) => b.events.some((e: { type: string }) => e.type === "request_done"));
    assert.deepEqual(
        done.map((b) => b.collector.id),
        ["run-2"],
    );
    // The retired copy reports nothing more, and its stop leaves the newer copy intact
    // (hooks and the listeners Zigbee2MQTT keys by class name).
    const listeners = h.bus.count();
    adapter.znp.transport.emit("data", Buffer.from(incoming(NWK_A)));
    await h.clock.advance(5_000);
    const frames = h.mqtt.batches().filter((b) => b.events.some((e: { type: string }) => e.type === "frame_rx"));
    assert.deepEqual(
        frames.map((b) => b.collector.id),
        ["run-2"],
    );
    await h.collector.stop();
    assert.ok(Object.hasOwn(adapter, "sendZclFrameToEndpoint"), "the older copy's stop leaves the newer hooks");
    assert.equal(h.bus.count(), listeners, "the older copy's stop leaves the newer listeners");
    await second.stop();
    assert.ok(!Object.hasOwn(adapter, "sendZclFrameToEndpoint"));
});

test("start never throws, even with a broken Zigbee2MQTT", async () => {
    const lines = logger.lines.length;
    const broken = harness();
    broken.zigbee.devicesIterator = () => {
        throw new Error("not ready");
    };
    await assert.doesNotReject(broken.collector.start());
    assert.ok(broken.collector.faults >= 1);
    assert.ok(logger.lines.slice(lines).some((l) => l.includes("reduced features")));
    // The batches still run: a heartbeat shows the collector is alive.
    await broken.clock.advance(60_000);
    assert.ok(broken.mqtt.published.length >= 1);
    checkOutput(broken);
    await broken.collector.stop();
});

test("a fault while reading the stream never reaches herdsman's listener", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const herdsman: unknown[] = [];
    adapter.znp.transport.on("data", (chunk) => herdsman.push(chunk));
    Object.defineProperty(h.clock, "epoch", {
        get(): number {
            throw new Error("clock broke");
        },
    });
    const chunk = Buffer.from(incoming(NWK_A, { trailer: [NWK_R, 28] }));
    assert.doesNotThrow(() => adapter.znp.transport.emit("data", chunk));
    assert.equal(herdsman[0], chunk, "herdsman gets the same chunk");
    assert.ok(h.collector.faults >= 1);
    await h.collector.stop();
});

// ---------------------------------------------------------------- reports

test("start reports every device address (not the coordinator) and the capabilities", async () => {
    const h = await started();
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("address_seen").map((e) => [e.ieee, e.nwk]),
        [
            [IEEE_A, NWK_A],
            [IEEE_R, NWK_R],
        ],
    );
    const [caps] = h.mqtt.events("capabilities");
    assert.deepEqual(caps.caps, {
        frames: "available",
        hops: "unknown",
        route_records: "available",
        coordinator_reset: "available",
        join_parent: "available",
        sequence: "available",
        transport_errors: "available",
        z2m_processing: "available",
        send_status: "available",
        confirm_time: "available",
        round_trips: "available",
        retries: "available",
        rssi: "unsupported",
        zerostack: "unsupported",
        read_requests: "available",
        table_requests: "available",
        ash_errors: "unsupported",
        ncp_errors: "unsupported",
        stack_status: "unsupported",
        network_status: "unsupported",
    });
    checkOutput(h);
    await h.collector.stop();
});

test("frames, last hop, radius and route records from the raw stream", async () => {
    const h = await started();
    const transport = (h.adapter as ZStackAdapter).znp.transport;
    transport.emit("data", Buffer.from(routeRecord(NWK_A, [NWK_R])));
    transport.emit("data", Buffer.from(incoming(NWK_A, { lqi: 96, trailer: [NWK_R, 28] })));
    transport.emit("data", Buffer.from(incoming(0x0000, { lqi: 255, trailer: [0, 30] })));
    transport.emit("data", Buffer.from(incoming(0x7777, { lqi: 50, trailer: [0x7777, 30] })));
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("route_record").map((e) => [e.nwk, e.relays]),
        [[NWK_A, [NWK_R]]],
    );
    const frames = h.mqtt.events("frame_rx");
    assert.deepEqual(
        frames.map(({ t, ...rest }) => rest),
        [
            {
                type: "frame_rx",
                nwk: NWK_A,
                ieee: IEEE_A,
                lqi: 96,
                last_hop: NWK_R,
                radius: 28,
                broadcast: false,
                src_ep: 1,
                zcl_tsn: 1,
            },
            // Unknown sender: reported by address; the core resolves it later or counts it.
            {
                type: "frame_rx",
                nwk: 0x7777,
                lqi: 50,
                last_hop: 0x7777,
                radius: 30,
                broadcast: false,
                src_ep: 1,
                zcl_tsn: 1,
            },
        ],
        "the coordinator's own frames are skipped",
    );
    assert.equal(h.mqtt.events("capabilities").at(-1).caps.hops, "available");
    // A frame without trailer next to trailer frames: hops only partly readable.
    transport.emit("data", Buffer.from(incoming(NWK_A, { lqi: 90 })));
    await h.clock.advance(5_000);
    const plain = h.mqtt.events("frame_rx").at(-1);
    assert.equal(plain.last_hop, undefined);
    assert.equal(h.mqtt.events("capabilities").at(-1).caps.hops, "limited");
    checkOutput(h);
    await h.collector.stop();
});

test("with a raw stream, device messages are not counted twice", async () => {
    const h = await started();
    (h.adapter as ZStackAdapter).znp.transport.emit("data", Buffer.from(incoming(NWK_A, { lqi: 96 })));
    h.bus.emit("message", { device: h.zigbee.devices[1], linkquality: 96 });
    await h.clock.advance(5_000);
    assert.equal(h.mqtt.events("frame_rx").length, 1);
    await h.collector.stop();
});

test("requests: answer time, queue time, retries and failure kinds", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    adapter.script = async () => {
        h.clock.now += 42;
        return { data: [] };
    };
    await send(h);
    adapter.script = async () => {
        throw new Error("Data request failed with error: 'NWK_NO_ROUTE' (205)");
    };
    await send(h).catch(() => undefined);
    adapter.script = async () => {
        throw new Error("Timeout - 6699 - 1 - 10 - 6 - 11 after 10000ms");
    };
    await send(h).catch(() => undefined);
    adapter.script = async () => {
        throw new Error("Cannot send while in Inter-PAN mode");
    };
    await send(h).catch(() => undefined);
    adapter.script = async () => undefined; // no answer expected
    await send(h);
    await send(h, { ...FRAME }, "not an address");
    await flush();
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("request_done").map(({ t, ...rest }) => rest),
        [
            { type: "request_done", ieee: IEEE_A, outcome: "ok", rtt_ms: 42, queue_ms: 0, retries: 0, confirms: OK },
            { type: "request_done", ieee: IEEE_A, outcome: "no_route", queue_ms: 0, retries: 0, confirms: OK },
            { type: "request_done", ieee: IEEE_A, outcome: "timeout", queue_ms: 0, retries: 0, confirms: OK },
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

/** A request as herdsman builds it: cluster and transaction number are what an answer repeats. */
const request = (tsn: number, cluster = 6): object => ({
    cluster: { ID: cluster },
    header: { transactionSequenceNumber: tsn, frameControl: { frameType: 0 } },
});

test("an answered request names the last hop of the frame that carried its answer", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const frame = (tsn: number, hop: number, radius: number, extra = {}): void => {
        const options = { payload: [0x18, tsn, 0x01], trailer: [hop, radius] as [number, number], ...extra };
        adapter.znp.transport.emit("data", Buffer.from(incoming(NWK_A, options)));
    };
    adapter.script = async () => {
        frame(5, NWK_R, 28);
        // Not the answer: other transaction, other cluster, a broadcast, no last hop.
        frame(6, 0x7777, 20);
        frame(5, 0x7777, 20, { cluster: 0x0402 });
        frame(5, 0x7777, 20, { broadcast: true });
        frame(5, 0x7777, 20, { trailer: null });
        return { data: [] };
    };
    await send(h, request(5));
    // A repeated answer: the last one before herdsman resolves counts.
    adapter.script = async () => {
        frame(7, 0x7777, 27);
        frame(7, NWK_A, 30);
        return { data: [] };
    };
    await send(h, request(7));
    // Late answers belong to nothing: neither to the failed request nor to the next one.
    adapter.script = async () => {
        throw new Error("Timeout - 6699 - 1 - 10 - 6 - 11 after 10000ms");
    };
    await send(h, request(8)).catch(() => undefined);
    frame(8, NWK_R, 28);
    adapter.script = async () => ({ data: [] });
    await send(h, request(9));
    // The answer came, but herdsman reported a failure: no way for a request without a time.
    adapter.script = async () => {
        frame(10, NWK_R, 28);
        throw new Error("Data request failed with error: 'NWK_NO_ROUTE' (205)");
    };
    await send(h, request(10)).catch(() => undefined);
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("request_done").map((e) => [e.outcome, e.last_hop, e.radius]),
        [
            ["ok", NWK_R, 28],
            ["ok", NWK_A, 30],
            ["timeout", undefined, undefined],
            ["ok", undefined, undefined],
            ["no_route", undefined, undefined],
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

test("requests to one device at the same time keep their own last hop", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const answers = new Map<number, () => void>();
    adapter.script = (args) =>
        new Promise((resolve) => {
            const tsn = (args[3] as { header: { transactionSequenceNumber: number } }).header.transactionSequenceNumber;
            answers.set(tsn, () => resolve({ data: [] }));
        });
    const both = [send(h, request(1)), send(h, request(2))];
    await flush();
    for (const [tsn, hop] of [
        [2, NWK_R],
        [1, 0x5555],
    ] as const) {
        const payload = [0x18, tsn, 0x01];
        adapter.znp.transport.emit("data", Buffer.from(incoming(NWK_A, { payload, trailer: [hop, 29] })));
        answers.get(tsn)?.();
        await flush();
    }
    await Promise.all(both);
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("request_done").map((e) => e.last_hop),
        [NWK_R, 0x5555],
    );
    checkOutput(h);
    await h.collector.stop();
});

test("frames get their IEEE from the collector's own address table", async () => {
    const h = await started();
    const transport = (h.adapter as ZStackAdapter).znp.transport;
    const moved = h.zigbee.devices[1];
    (moved?.zh as { networkAddress: number }).networkAddress = 0x4242;
    h.bus.emit("nwk", { device: moved });
    transport.emit("data", Buffer.from(incoming(0x4242)));
    transport.emit("data", Buffer.from(incoming(NWK_A))); // the old address is forgotten
    transport.emit("data", Buffer.from(incoming(0x7777))); // never seen: NWK only
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("frame_rx").map((e) => [e.nwk, e.ieee]),
        [
            [0x4242, IEEE_A],
            [NWK_A, undefined],
            [0x7777, undefined],
        ],
    );
    checkOutput(h);
    await h.collector.stop();
});

test("a join or interview under a new address fills the table, once", async () => {
    const h = await started();
    await h.clock.advance(5_000);
    const before = h.mqtt.events("address_seen").length;
    const moved = h.zigbee.devices[2];
    (moved?.zh as { networkAddress: number }).networkAddress = 0x5151; // rejoin, no address change event
    h.bus.emit("joined", { device: moved });
    h.bus.emit("interview", { device: moved, status: "successful" });
    h.bus.emit("joined", { device: h.zigbee.devices[1] }); // known address: nothing new
    (h.adapter as ZStackAdapter).znp.transport.emit("data", Buffer.from(incoming(0x5151)));
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt
            .events("address_seen")
            .slice(before)
            .map((e) => [e.ieee, e.nwk]),
        [[IEEE_R, 0x5151]],
    );
    assert.equal(h.mqtt.events("frame_rx").at(-1).ieee, IEEE_R);
    await h.collector.stop();
});

test("a retired copy with another class name removes its own listeners", async () => {
    const h = await started();
    class AzdCollectorNext extends AzdCollector {}
    const next = new AzdCollectorNext(
        h.zigbee,
        h.mqtt,
        null,
        null,
        h.bus,
        null,
        null,
        null,
        { get: () => ({ mqtt: { base_topic: "zigbee2mqtt" } }) },
        logger,
        {
            wall: h.clock.wall,
            now: h.clock.monotonic,
            setTimeout: h.clock.setTimeout,
            clearTimeout: h.clock.clearTimeout,
        },
    );
    const own = h.bus.count();
    await next.start();
    assert.equal(h.bus.count(), own * 2);
    await h.collector.stop();
    assert.equal(h.bus.count(), own, "only the newer copy's listeners are left");
    await next.stop();
    assert.equal(h.bus.count(), 0);
});

test("a logger that throws cannot make start throw or stop the batches", async () => {
    const h = harness();
    const broken = {
        info(): void {
            throw new Error("log broke");
        },
        warning(): void {
            throw new Error("log broke");
        },
    };
    const c = new AzdCollector(
        h.zigbee,
        h.mqtt,
        null,
        null,
        h.bus,
        null,
        null,
        null,
        { get: () => ({ mqtt: { base_topic: "z" } }) },
        broken,
        {
            wall: h.clock.wall,
            now: h.clock.monotonic,
            setTimeout: h.clock.setTimeout,
            clearTimeout: h.clock.clearTimeout,
        },
    );
    h.zigbee.devicesIterator = () => {
        throw new Error("not ready");
    };
    await assert.doesNotReject(c.start());
    await h.clock.advance(60_000);
    assert.ok(h.mqtt.published.length >= 1);
    await c.stop();
});

test("announcements and address changes are reported", async () => {
    const h = await started();
    await h.clock.advance(5_000);
    const before = h.mqtt.events("address_seen").length;
    const moved = h.zigbee.devices[1];
    (moved?.zh as { networkAddress: number }).networkAddress = 0x4242;
    h.bus.emit("nwk", { device: moved });
    h.bus.emit("announce", { device: moved });
    h.bus.emit("announce", { device: undefined });
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt
            .events("address_seen")
            .slice(before)
            .map((e) => e.nwk),
        [0x4242, 0x4242],
    );
    await h.collector.stop();
});

test("another adapter: LQI from device messages, hops and retries unsupported", async () => {
    const h = await started(harness(new EmberAdapter()));
    h.bus.emit("message", { device: h.zigbee.devices[1], linkquality: 77 });
    h.bus.emit("message", { device: h.zigbee.devices[0], linkquality: 255 });
    await (h.adapter as EmberAdapter).sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, { ...FRAME }, 1000, false, false);
    await flush();
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.events("frame_rx").map(({ t, ...rest }) => rest),
        [{ type: "frame_rx", nwk: NWK_A, ieee: IEEE_A, lqi: 77 }],
    );
    const done = h.mqtt.events("request_done");
    assert.equal(done.length, 1);
    assert.equal(done[0].retries, undefined);
    assert.equal(done[0].queue_ms, undefined);
    const caps = h.mqtt.events("capabilities")[0].caps;
    assert.equal(caps.hops, "unsupported");
    assert.equal(caps.retries, "unsupported");
    assert.equal(caps.route_records, "unsupported");
    checkOutput(h);
    await h.collector.stop();
});

test("while MQTT is disconnected nothing is published; afterwards everything arrives", async () => {
    const h = harness();
    h.mqtt.connected = false;
    await h.collector.start();
    await h.clock.advance(15_000);
    assert.equal(h.mqtt.published.length, 0);
    h.mqtt.connected = true;
    await h.clock.advance(5_000);
    assert.deepEqual(
        h.mqtt.batches().map((b) => b.seq),
        [0],
    );
    assert.ok(h.mqtt.events("address_seen").length === 2);
    await h.collector.stop();
});

test("stop sends what is still queued", async () => {
    const h = await started();
    (h.adapter as ZStackAdapter).znp.transport.emit("data", Buffer.from(incoming(NWK_A)));
    await h.collector.stop();
    assert.equal(h.mqtt.events("frame_rx").length, 1);
    checkOutput(h);
});
