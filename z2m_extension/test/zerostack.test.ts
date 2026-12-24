/**
 * ZeroStack check and opt-in telemetry against a simulated ZNP: the collector
 * sends nothing on its own, a check is one SYS_PING, telemetry asks only for the
 * allowed bits, undoes anything else, and gives the coordinator back with `want = 0`.
 */

import assert from "node:assert/strict";
import type { EventEmitter } from "node:events";
import { test } from "node:test";

import { CONFIG_TOPIC } from "../src/index.ts";
import { unpiFrame } from "../src/unpi.ts";
import {
    cobsMuxFrame,
    isZsSrsp,
    MT_CAP_ZS,
    parseCapsReply,
    parseExtConfirm,
    parseTopologyPage,
    RETRY_MAX_MS,
    ZS_NEVER,
    ZS_WANT_ALLOWED,
    zsCapsFrame,
} from "../src/zerostack.ts";
import {
    assertValidBatch,
    flush,
    type Harness,
    harness,
    IEEE_A,
    IEEE_R,
    logger,
    NWK_A,
    NWK_R,
    ZStackAdapter as ZStackBase,
} from "./helpers.ts";

const BASE = "zigbee2mqtt";
const FEATURES = 0x2a;

/**
 * A ZeroStack coordinator behind herdsman's `Znp`: `request` is herdsman's own SREQ
 * (only `ping` here), raw writes are answered by calling `onFrame` the way herdsman's
 * `onTransportData` does, so a ZeroStack reply reaches the hook first.
 */
class SimZnp {
    capabilities = 0x0179 | MT_CAP_ZS;
    /** What the coordinator grants for a request (default: exactly what was asked). */
    grant: (want: number) => number = (want) => want;
    answerCaps = true;
    /** Status byte of the SYS_ZS_CAPS reply (other than 0: the coordinator rejects it). */
    capsStatus = 0;
    /** The topology dump is never answered (each page runs into the 2 s limit). */
    topoSilent = false;
    /** Entries per topology page (13 at most, as the firmware sends). */
    pageSize = 13;
    /** Pages from this cursor on fail as `topoFail` says (Infinity: never). */
    topoFailFrom = Number.POSITIVE_INFINITY;
    topoFail: "silent" | "status" | "late" = "silent";
    /** Cursors of the topology requests, in order. */
    topoCursors: number[] = [];
    clock: { setTimeout(fn: () => void, ms: number): unknown } | null = null;
    have = 0;
    pings = 0;
    pingFails = false;
    writes: Uint8Array[] = [];
    herdsmanFrames: Uint8Array[] = [];
    topology: Array<{ nwk: number; ieee: string; lastHop: number; rssi: number; lqi: number; hops: number }> = [];
    dup = { overflow: 0, entries: [] as Array<{ nwk: number; aps: number; nwk2: number }> };
    #chain: Promise<unknown> = Promise.resolve();
    transport = {
        isOpen: true,
        write: (data: Uint8Array): void => {
            this.writes.push(Uint8Array.from(data));
            queueMicrotask(() => this.#answer(data));
        },
    };
    queue = {
        run: <T>(fn: () => Promise<T>): Promise<T> => {
            const next = this.#chain.then(fn);
            this.#chain = next.catch(() => undefined);
            return next;
        },
    };
    onFrame(buffer: Uint8Array): void {
        this.herdsmanFrames.push(buffer);
    }
    async request(subsystem: number, command: string): Promise<unknown> {
        assert.equal(subsystem, 1);
        assert.equal(command, "ping");
        this.pings++;
        if (this.pingFails) throw new Error("SRSP - SYS - ping after 2000ms");
        return { payload: { capabilities: this.capabilities } };
    }
    /** Raw ZeroStack SREQs written so far: [cmd1, data]. */
    raw(): Array<[number, number[]]> {
        return this.writes.filter((w) => w[0] === 0xfe).map((w) => [w[3] as number, Array.from(w.subarray(4, -1))]);
    }
    #reply(cmd1: number, data: number[]): void {
        (this as unknown as { onFrame: (b: Uint8Array) => void }).onFrame(unpiFrame(0x61, cmd1, data));
    }
    #answer(frame: Uint8Array): void {
        if (frame[0] !== 0xfe) return; // COBS-Mux: the simulator just leaves COBS-Mux
        const cmd1 = frame[3] as number;
        const data = Array.from(frame.subarray(4, 4 + (frame[1] as number)));
        if (cmd1 === 0x73) {
            if (!this.answerCaps) return;
            this.have = this.grant(data[1] as number);
            this.#reply(0x73, [this.capsStatus, 1, this.have, 0, 0, 3, 0, FEATURES, 0, 0, 0]);
        } else if (cmd1 === 0x72) {
            if (this.topoSilent) return;
            const cursor = (data[0] as number) | ((data[1] as number) << 8);
            this.topoCursors.push(cursor);
            if (cursor >= this.topoFailFrom) {
                if (this.topoFail === "status") this.#reply(0x72, [0x01, 7, 0, 0xff, 0xff, 0]);
                else if (this.topoFail === "late" && this.clock !== null)
                    this.clock.setTimeout(() => this.#reply(0x72, [0, 7, 0, 0xff, 0xff, 0]), 2_500);
                return;
            }
            const page = this.topology.slice(cursor, cursor + this.pageSize);
            const next = cursor + this.pageSize < this.topology.length ? cursor + this.pageSize : 0xffff;
            const rows: number[] = [];
            for (const r of page) {
                rows.push(r.nwk & 0xff, r.nwk >> 8);
                for (let i = 16; i >= 2; i -= 2) rows.push(Number.parseInt(r.ieee.slice(i, i + 2), 16));
                rows.push(r.lastHop & 0xff, r.lastHop >> 8, r.rssi & 0xff, r.lqi, r.hops, 0, 30, 0);
            }
            this.#reply(0x72, [0, 7, 0, next & 0xff, next >> 8, page.length, ...rows]);
        } else if (cmd1 === 0x74) {
            if ((this as unknown as { dupFail?: boolean }).dupFail) {
                this.#reply(0x74, [0x01, 0, 0, 0]);
                return;
            }
            const rows: number[] = [];
            for (const e of this.dup.entries) rows.push(e.nwk & 0xff, e.nwk >> 8, e.aps, e.nwk2);
            this.#reply(0x74, [0, this.dup.entries.length, this.dup.overflow & 0xff, this.dup.overflow >> 8, ...rows]);
        }
    }
}

/** Same class name as herdsman's adapter: the collector only talks to a `ZStackAdapter`. */
class ZStackAdapter extends ZStackBase {
    sim = new SimZnp();
    groups: unknown[] = [];
    constructor() {
        super();
        // The public byte stream stays the collector's; herdsman's Znp is the simulator.
        this.znp = this.sim as unknown as { transport: EventEmitter };
    }
    async sendZclFrameToGroup(groupId: number): Promise<void> {
        this.groups.push(groupId);
    }
}

async function zs(): Promise<Harness & { sim: SimZnp; adapter: ZStackAdapter }> {
    const adapter = new ZStackAdapter();
    const h = harness(adapter);
    adapter.sim.clock = h.clock;
    await h.collector.start();
    return Object.assign(h, { sim: adapter.sim, adapter });
}

function config(h: Harness, message: object | string, topic = `${BASE}/${CONFIG_TOPIC}`): void {
    for (const { cb } of (
        h.bus as unknown as { listeners: Map<string, Array<{ cb: (d: unknown) => void }>> }
    ).listeners.get("mqtt") ?? [])
        cb({ topic, message: typeof message === "string" ? message : JSON.stringify(message) });
}

/** The newest `zerostack` event, after the next batch went out (5 s). */
async function lastStatus(h: Harness): Promise<Record<string, unknown>> {
    await h.clock.advance(5_000);
    return h.mqtt.events("zerostack").at(-1);
}

async function lastCaps(h: Harness): Promise<Record<string, string>> {
    await h.clock.advance(5_000);
    return h.mqtt.events("capabilities").at(-1).caps;
}

/** An extended AF_DATA_CONFIRM (10 bytes) as ZeroStack sends it on the raw stream. */
function extConfirm(dst: number, { status = 0, mac = 0, rssi = -60, lqi = 200, aps = 0 } = {}): Uint8Array {
    return unpiFrame(0x44, 0x80, [status, 1, 7, dst & 0xff, dst >> 8, 1, mac, rssi & 0xff, lqi, aps]);
}

function checkBatches(h: Harness): void {
    for (const p of h.mqtt.published) assertValidBatch(JSON.parse(p.payload));
}

// ---------------------------------------------------------------- never on its own

test("without a request of the core nothing is sent to the coordinator", async () => {
    const h = await zs();
    await h.clock.advance(30 * 60_000);
    assert.equal(h.sim.pings, 0);
    assert.deepEqual(h.sim.writes, []);
    const status = await lastStatus(h);
    assert.equal(status.detected, "unknown");
    assert.equal(status.state, "off");
    assert.equal(status.telemetry, false);
    assert.equal((await lastCaps(h)).zerostack, "unknown");
    // The state is repeated, so a restarted core learns it without asking.
    assert.ok(h.mqtt.events("zerostack").length >= 6);
    checkBatches(h);
    await h.collector.stop();
    assert.deepEqual(h.sim.writes, [], "stop without telemetry sends nothing");
});

test("foreign topics, broken and unknown messages are ignored", async () => {
    const h = await zs();
    config(h, { action: "zerostack_check" }, `${BASE}/bridge/request/zerostack_check`);
    config(h, "{not json");
    config(h, { action: "zerostack_config", telemetry: "yes" });
    config(h, { action: "send", frame: [1, 2, 3] });
    config(h, "x".repeat(2_000));
    await h.clock.advance(10_000);
    assert.equal(h.sim.pings, 0);
    assert.deepEqual(h.sim.writes, []);
    await h.collector.stop();
});

// ---------------------------------------------------------------- check

test("a check is one SYS_PING through herdsman and confirms ZeroStack", async () => {
    const h = await zs();
    config(h, { action: "zerostack_check" });
    // Rate-limited: a second check within 10 s does not ping again.
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    assert.equal(h.sim.pings, 1);
    assert.deepEqual(h.sim.writes, [], "no raw frame for a check");
    const status = await lastStatus(h);
    assert.equal(status.detected, "yes");
    assert.equal(typeof status.checked_at, "number");
    assert.equal((await lastCaps(h)).zerostack, "available");
    checkBatches(h);
    await h.collector.stop();
});

test("a coordinator without MT_CAP_ZS is told apart; a failed check keeps the last answer", async () => {
    const h = await zs();
    h.sim.capabilities = 0x0179;
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    assert.equal((await lastStatus(h)).detected, "no");
    assert.equal((await lastCaps(h)).zerostack, "unsupported");
    h.sim.pingFails = true;
    await h.clock.advance(11_000);
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    const status = await lastStatus(h);
    assert.equal(status.check_error, "no answer to SYS_PING");
    assert.equal(status.detected, "no", "a failed check keeps the last answer");
    await h.collector.stop();
});

test("another adapter cannot be checked and nothing is sent", async () => {
    const h = harness();
    await h.collector.start();
    config(h, { action: "zerostack_check" });
    await h.clock.advance(2_000);
    assert.equal((await lastStatus(h)).detected, "unavailable");
    assert.equal((await lastCaps(h)).zerostack, "unsupported");
    await h.collector.stop();
});

// ---------------------------------------------------------------- telemetry

test("switched on: only the allowed bits, replies never reach herdsman, data per device", async () => {
    const h = await zs();
    const original = h.sim.onFrame;
    h.sim.topology = [
        { nwk: NWK_A, ieee: IEEE_A, lastHop: NWK_R, rssi: -71, lqi: 140, hops: 2 },
        { nwk: NWK_R, ieee: IEEE_R, lastHop: NWK_R, rssi: -55, lqi: 210, hops: 1 },
    ];
    h.sim.dup.entries = [{ nwk: NWK_A, aps: 4, nwk2: 1 }];
    config(h, { action: "zerostack_config", telemetry: true, topo_interval: 120 });
    await h.clock.advance(2_100);
    const caps = h.sim.raw().filter(([cmd]) => cmd === 0x73);
    assert.equal(caps.length, 1);
    assert.equal((caps[0]?.[1][1] ?? 0) & ZS_NEVER, 0, "never COBS-Mux or EXT_INCOMING");
    assert.equal(caps[0]?.[1][1], ZS_WANT_ALLOWED);
    assert.equal((await lastStatus(h)).state, "on");
    assert.equal((await lastStatus(h)).have, ZS_WANT_ALLOWED);
    assert.equal((await lastCaps(h)).rssi, "limited", "RSSI per device from the device table");
    assert.notEqual(h.sim.onFrame, original, "reply hook installed");

    const stream = (h.adapter as ZStackAdapter).transport as EventEmitter;
    stream.emit("data", Buffer.from(extConfirm(NWK_R, { mac: 2, rssi: -80, aps: 1 })));
    stream.emit("data", Buffer.from(extConfirm(NWK_R, { mac: 0, rssi: -70 })));
    stream.emit("data", Buffer.from(extConfirm(NWK_R, { mac: 1, rssi: 0x7f, lqi: 0 })));
    // A group send in flight: its confirm (group id as destination) is no device value.
    void (h.adapter as ZStackAdapter).sendZclFrameToGroup(NWK_A);
    stream.emit("data", Buffer.from(extConfirm(0x0001)));
    await h.clock.advance(61_000);

    const [topo] = h.mqtt.events("zs_topology");
    assert.equal(topo.entries.length, 2);
    assert.deepEqual(
        topo.entries.find((e: { ieee: string }) => e.ieee === IEEE_A),
        { ieee: IEEE_A, last_hop: IEEE_R, rssi: -71, lqi: 140, hops: 2, hops_kind: 0, age_s: 30 },
    );
    assert.equal(topo.entries.find((e: { ieee: string }) => e.ieee === IEEE_R).last_hop, "self");
    const links = h.mqtt.events("zs_link");
    assert.equal(links.length, 1);
    assert.deepEqual(
        { ...links[0], t: 0 },
        {
            type: "zs_link",
            t: 0,
            ieee: IEEE_R,
            n: 3,
            sent: 3,
            fail: 0,
            noack: 1,
            aps: 1,
            mac: [1, 1, 1, 0],
            rssi_n: 2,
            rssi_sum: -150,
            rssi_min: -80,
            rssi_last: -70,
        },
    );
    assert.deepEqual(h.mqtt.events("zs_duplicates")[0].entries, [{ ieee: IEEE_A, aps: 4, nwk: 1 }]);
    assert.ok(
        h.sim.herdsmanFrames.every((f) => !isZsSrsp(f)),
        "no ZeroStack reply reached herdsman's parser",
    );
    // Topology again after the configured interval.
    await h.clock.advance(120_000);
    assert.equal(h.mqtt.events("zs_topology").length, 2);
    checkBatches(h);

    // Off: want = 0, hook gone.
    config(h, { action: "zerostack_config", telemetry: false });
    await h.clock.advance(1_000);
    const last = h.sim
        .raw()
        .filter(([cmd]) => cmd === 0x73)
        .at(-1);
    assert.equal(last?.[1][1], 0);
    assert.equal(h.sim.have, 0);
    assert.equal(h.sim.onFrame, original, "hook removed exactly");
    assert.equal((await lastStatus(h)).state, "off");
    assert.equal((await lastCaps(h)).rssi, "unsupported");
    await h.collector.stop();
});

test("a granted bit that was never requested is undone and the state stays refused", async () => {
    const h = await zs();
    h.sim.grant = (want) => (want === 0 ? 0 : want | 0x05);
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(3_000);
    assert.equal((await lastStatus(h)).state, "refused");
    assert.ok(
        h.sim.writes.some((w) => w[0] === 0x00),
        "COBS-Mux left with a COBS-framed request",
    );
    assert.deepEqual(
        Array.from(h.sim.writes.find((w) => w[0] === 0x00) ?? []),
        Array.from(cobsMuxFrame(1, 0x21, 0x73, [1, 0, 1])),
    );
    assert.equal(
        h.sim
            .raw()
            .filter(([cmd]) => cmd === 0x73)
            .at(-1)?.[1][1],
        0,
        "then want = 0",
    );
    const before = h.sim.writes.length;
    config(h, { action: "zerostack_config", telemetry: false });
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(5_000);
    assert.equal(h.sim.writes.length, before, "no new negotiation until restart");
    assert.equal((await lastStatus(h)).state, "refused");
    await h.collector.stop();
});

test("a coordinator without MT_CAP_ZS gets no ZeroStack request", async () => {
    const h = await zs();
    h.sim.capabilities = 0x0179;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(3_000);
    assert.equal((await lastStatus(h)).state, "unsupported");
    assert.deepEqual(h.sim.writes, []);
    await h.collector.stop();
});

test("no answer to SYS_ZS_CAPS: error, want = 0, nothing polled", async () => {
    const h = await zs();
    h.sim.answerCaps = false;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(10_000);
    assert.equal((await lastStatus(h)).state, "error");
    await h.clock.advance(10 * 60_000);
    assert.ok(h.sim.raw().every(([cmd]) => cmd === 0x73));
    await h.collector.stop();
});

test("an answer to SYS_PING without capabilities is a failed check, nothing more is sent", async () => {
    const h = await zs();
    h.sim.capabilities = "unknown" as unknown as number;
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    const status = await lastStatus(h);
    assert.equal(status.check_error, "no capabilities in the answer");
    assert.equal(status.detected, "unknown");
    assert.deepEqual(h.sim.writes, []);
    checkBatches(h);
    await h.collector.stop();
});

test("a rejected SYS_ZS_CAPS (status other than 0): error, want = 0, nothing polled", async () => {
    const h = await zs();
    h.sim.capsStatus = 0xc2;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(10_000);
    assert.equal((await lastStatus(h)).state, "error");
    const caps = h.sim.raw().filter(([cmd]) => cmd === 0x73);
    assert.equal(caps.at(-1)?.[1][1], 0, "want = 0 after the rejection");
    await h.clock.advance(10 * 60_000);
    assert.ok(
        h.sim.raw().every(([cmd]) => cmd === 0x73),
        "no topology or duplicate reads",
    );
    assert.deepEqual(h.sim.herdsmanFrames, [], "no ZeroStack reply reached herdsman");
    checkBatches(h);
    await h.collector.stop();
});

test("a coordinator restart is negotiated again; stop sends want = 0", async () => {
    const h = await zs();
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(2_100);
    assert.equal((await lastStatus(h)).state, "on");
    const stream = (h.adapter as ZStackAdapter).transport as EventEmitter;
    stream.emit("data", Buffer.from(unpiFrame(0x41, 0x80, [0, 2, 1, 2, 7, 1])));
    await flush();
    assert.equal((await lastStatus(h)).state, "starting");
    await h.clock.advance(10_100);
    assert.equal((await lastStatus(h)).state, "on");
    assert.equal(h.sim.raw().filter(([cmd, d]) => cmd === 0x73 && d[1] !== 0).length, 2);
    await h.collector.stop();
    assert.equal(
        h.sim
            .raw()
            .filter(([cmd]) => cmd === 0x73)
            .at(-1)?.[1][1],
        0,
    );
});

test("switching on reports 'starting' at once, so the core never takes the old 'off' as the answer", async () => {
    const h = await zs();
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    config(h, { action: "zerostack_config", telemetry: true });
    const status = h.mqtt.events("zerostack");
    await h.clock.advance(5_000);
    const after = h.mqtt.events("zerostack");
    const first = after.slice(status.length).find((e: { telemetry: boolean }) => e.telemetry);
    assert.equal(first?.state, "starting");
    assert.equal(after.at(-1).state, "on");
    await h.collector.stop();
});

/** `n` devices the coordinator hears directly, with distinct addresses. */
function manyDevices(n: number): SimZnp["topology"] {
    return Array.from({ length: n }, (_, i) => ({
        nwk: 0x1000 + i,
        ieee: `0x00124b00000${(0x10000 + i).toString(16)}`,
        lastHop: 0x1000 + i,
        rssi: -60 - (i % 20),
        lqi: 200 - i,
        hops: 1,
    }));
}

test("a device table over several pages is read page by page", async () => {
    const h = await zs();
    h.sim.topology = manyDevices(30);
    config(h, { action: "zerostack_config", telemetry: true, topo_interval: 60 });
    await h.clock.advance(2_100 + 3_500);
    assert.deepEqual(h.sim.topoCursors, [0, 13, 26], "one request per page, cursor from the page before");
    await h.clock.advance(5_000);
    const [topo] = h.mqtt.events("zs_topology");
    assert.equal(topo.pages, 3);
    assert.equal(topo.entries.length, 30);
    assert.ok(topo.entries.every((e: { last_hop: string }) => e.last_hop === "self"));
    const status = await lastStatus(h);
    assert.equal(status.topo_n, 30);
    assert.equal(status.topo_error, undefined);
    checkBatches(h);
    await h.collector.stop();
});

test("a failing device table is paused, tried again with a growing gap and reported", async () => {
    const h = await zs();
    h.sim.topology = manyDevices(20);
    h.sim.topoFailFrom = 13; // the second page never comes
    config(h, { action: "zerostack_config", telemetry: true, topo_interval: 60 });
    await h.clock.advance(2_100 + 3_000 + 2_100); // negotiated, first reading failed on page 2
    let status = await lastStatus(h);
    assert.equal(status.topo_error, "timeout");
    assert.equal(status.topo_fails, 1);
    assert.equal(status.topo_off, undefined, "not paused after one failure");
    assert.equal((await lastCaps(h)).rssi, "limited");
    await h.clock.advance(2 * 62_100); // second and third failure
    status = await lastStatus(h);
    assert.equal(status.topo_fails, 3);
    assert.equal(status.topo_off, true);
    assert.ok(Number(status.topo_retry_at) > Number(status.t) + 100_000, "next try after twice the interval");
    const caps = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.caps.rssi, "unknown", "not 'unsupported': only unreadable right now");
    assert.match(caps.reasons.rssi, /cannot be read right now/);
    assert.ok(logger.lines.some((l) => /^warning .*failed 3 times in a row \(timeout\); paused/.test(l)));
    const tries = (): number => h.sim.topoCursors.filter((c) => c === 0).length;
    const before = tries();
    await h.clock.advance(100_000);
    assert.equal(tries(), before, "no try before the retry time");
    await h.clock.advance(25_000);
    assert.equal(tries(), before + 1, "tried again after 2 × 60 s");
    await h.clock.advance(200_000);
    assert.equal(tries(), before + 1, "the next gap is 4 × 60 s");
    h.sim.topoFailFrom = Number.POSITIVE_INFINITY; // the coordinator answers again
    await h.clock.advance(60_000);
    assert.equal(tries(), before + 2);
    status = await lastStatus(h);
    assert.equal(status.topo_off, undefined);
    assert.equal(status.topo_error, undefined);
    assert.equal(status.topo_retry_at, undefined);
    assert.equal(h.mqtt.events("zs_topology").at(-1).entries.length, 20);
    assert.equal((await lastCaps(h)).rssi, "limited");
    assert.ok(logger.lines.some((l) => /can be read again after 4 failures/.test(l)));
    checkBatches(h);
    await h.collector.stop();
});

test("a status other than 0 and a late answer are told apart from no answer", async () => {
    const h = await zs();
    h.sim.topology = manyDevices(5);
    h.sim.topoFailFrom = 0;
    h.sim.topoFail = "status";
    config(h, { action: "zerostack_config", telemetry: true, topo_interval: 60 });
    await h.clock.advance(2_100 + 3_100);
    assert.equal((await lastStatus(h)).topo_error, "status_0x01");
    h.sim.topoFail = "late";
    await h.clock.advance(60_000);
    assert.equal((await lastStatus(h)).topo_error, "slow_answer");
    assert.ok(
        h.sim.herdsmanFrames.every((f) => !isZsSrsp(f)),
        "the late answer did not reach herdsman",
    );
    await h.collector.stop();
});

test("a wall clock set back does not hold a paused reading longer than the longest gap", async () => {
    const h = await zs();
    const sim = h.sim as unknown as { dupFail: boolean };
    sim.dupFail = true;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(2_100 + 3 * 60_000 + 1_000);
    assert.equal((await lastStatus(h)).dup_off, true);
    sim.dupFail = false;
    h.clock.epoch -= 24 * 3_600_000; // the wall clock jumps back a day
    await h.clock.advance(RETRY_MAX_MS + 2 * 60_000);
    const status = await lastStatus(h);
    assert.equal(status.dup_off, undefined, "read again within the longest gap");
    assert.equal(status.dup_error, undefined);
    await h.collector.stop();
});

test("failing duplicate counters are paused and tried again later", async () => {
    const h = await zs();
    const sim = h.sim as unknown as { dupFail: boolean };
    sim.dupFail = true;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(2_100 + 3 * 60_000 + 1_000);
    let status = await lastStatus(h);
    assert.equal(status.dup_off, true);
    assert.equal(status.dup_error, "status_0x01");
    assert.ok(Number(status.dup_retry_at) > Number(status.t));
    sim.dupFail = false;
    await h.clock.advance(3 * 60_000);
    status = await lastStatus(h);
    assert.equal(status.dup_off, undefined);
    assert.equal(status.dup_error, undefined);
    await h.collector.stop();
});

test("stop during a topology read: the read ends after its current page and want = 0 goes out in time", async () => {
    const h = await zs();
    h.sim.topoSilent = true;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(2_100); // negotiated
    await h.clock.advance(3_500); // first topology page waits for its answer
    assert.equal(h.sim.raw().filter(([cmd]) => cmd === 0x72).length, 1);
    const stopped = h.collector.stop();
    await h.clock.advance(3_000);
    await stopped;
    assert.equal(h.sim.raw().filter(([cmd]) => cmd === 0x72).length, 1, "no further page after stop");
    assert.equal(
        h.sim
            .raw()
            .filter(([cmd]) => cmd === 0x73)
            .at(-1)?.[1][1],
        0,
        "want = 0 before the collector closed",
    );
    assert.equal(h.sim.have, 0);
});

test("after an error the negotiation is retried a few times", async () => {
    const h = await zs();
    h.sim.pingFails = true;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(3_000);
    assert.equal((await lastStatus(h)).state, "error");
    h.sim.pingFails = false;
    await h.clock.advance(5 * 60_000);
    assert.equal((await lastStatus(h)).state, "on");
    await h.collector.stop();
});

test("errors are retried at most three times", async () => {
    const h = await zs();
    h.sim.pingFails = true;
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(60 * 60_000);
    assert.equal(h.sim.pings, 4, "first try and three retries");
    await h.collector.stop();
});

test("rapid on/off from the open config topic waits for the switch gap", async () => {
    const h = await zs();
    config(h, { action: "zerostack_config", telemetry: true });
    await h.clock.advance(2_100);
    config(h, { action: "zerostack_config", telemetry: false });
    config(h, { action: "zerostack_config", telemetry: true });
    config(h, { action: "zerostack_config", telemetry: false });
    await h.clock.advance(1_000);
    assert.equal(h.sim.raw().filter(([cmd, d]) => cmd === 0x73 && d[1] === 0).length, 0, "not yet");
    await h.clock.advance(8_000);
    const caps = h.sim.raw().filter(([cmd]) => cmd === 0x73);
    assert.equal(caps.length, 2, "one negotiation and one want = 0, the last wish wins");
    assert.equal(caps.at(-1)?.[1][1], 0);
    await h.collector.stop();
});

test("a closed serial link is a failed check, not 'no Z-Stack'", async () => {
    const h = await zs();
    h.sim.transport.isOpen = false;
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    const status = await lastStatus(h);
    assert.equal(status.detected, "unknown");
    assert.equal(status.check_error, "the serial link to the coordinator is closed");
    h.sim.transport.isOpen = true;
    await h.clock.advance(10_000);
    config(h, { action: "zerostack_check" });
    await h.clock.advance(1_000);
    assert.equal((await lastStatus(h)).detected, "yes");
    await h.collector.stop();
});

// ---------------------------------------------------------------- frames and parsers

test("every SYS_ZS_CAPS request is masked to the allowed bits", () => {
    for (const want of [0x00, 0x01, 0x04, 0x05, 0xff]) {
        const frame = zsCapsFrame(want);
        assert.equal((frame[5] as number) & ZS_NEVER, 0);
        assert.equal(frame[5], want & ZS_WANT_ALLOWED);
    }
});

test("parsers reject wrong lengths", () => {
    assert.equal(parseCapsReply(new Uint8Array(10)), null);
    assert.equal(parseExtConfirm(new Uint8Array(3)), null);
    assert.equal(parseTopologyPage(Uint8Array.from([0, 0, 0, 0xff, 0xff, 14])), null);
    assert.equal(isZsSrsp(unpiFrame(0x61, 0x01, [0])), false, "SYS_PING reply is herdsman's");
    assert.equal(isZsSrsp(unpiFrame(0x61, 0x73, [0])), true);
});
