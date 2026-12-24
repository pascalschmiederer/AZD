/**
 * Table queries of the query channel: one page of the neighbour (`Mgmt_Lqi_req`) or
 * routing table (`Mgmt_Rtg_req`) of one router or the coordinator per request, sent with
 * the adapter's `sendZdo` like zigbee-herdsman's `Device.lqi()`/`routingTable()`, in the
 * same queue as the reads; nothing is sent beyond the page asked for.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { REQUEST_TOPIC, RESPONSE_TOPIC } from "../src/index.ts";
import { MIN_GAP_MS, SETTLE_MAX_MS, TABLE_GUARD_MS, tablePage } from "../src/reads.ts";
import type { Z2mDevice } from "../src/types.ts";
import {
    device,
    EmberAdapter,
    flush,
    type Harness,
    harness,
    IEEE_A,
    IEEE_R,
    NWK_R,
    type ZStackAdapter,
} from "./helpers.ts";

const BASE = "zigbee2mqtt";
const COORD = "0x00124b00000000c0";

function request(h: Harness, message: object): void {
    h.bus.emit("mqtt", { topic: `${BASE}/${REQUEST_TOPIC}`, message: JSON.stringify(message) });
}

// biome-ignore lint/suspicious/noExplicitAny: parsed JSON
function responses(h: Harness): any[] {
    return h.mqtt.published.filter((p) => p.topic === RESPONSE_TOPIC).map((p) => JSON.parse(p.payload));
}

const lqiPage = (total: number, start: number, n: number) => [
    0,
    {
        neighborTableEntries: total,
        startIndex: start,
        entryList: Array.from({ length: n }, (_, i) => ({
            extendedPanId: [1, 2, 3, 4, 5, 6, 7, 8],
            eui64: `0x00124b00000001${(start + i).toString(16).padStart(2, "0")}`,
            nwkAddress: 0x1000 + start + i,
            deviceType: 1,
            rxOnWhenIdle: 1,
            relationship: 2,
            reserved1: 0,
            permitJoining: 2,
            reserved2: 0,
            depth: 1,
            lqi: 200 - i,
        })),
    },
];

async function started(adapter?: ZStackAdapter | EmberAdapter): Promise<Harness> {
    const h = harness(adapter);
    await h.collector.start();
    return h;
}

test("one page of the neighbour table: herdsman's request bytes, entries reduced to the map's fields", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    adapter.zdo = async () => {
        await h.clock.advance(42);
        return lqiPage(5, 3, 2);
    };
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.caps.table_requests, "available");
    request(h, { id: "t-1", action: "mgmt_lqi", ieee: IEEE_R, start: 3, timeout_ms: 10_000 });
    await flush();
    await flush();
    // Exactly the call of Device.lqi(): IEEE, NWK, cluster 0x0031, start index, with response.
    assert.equal(adapter.zdoCalls.length, 1);
    const [ieee, nwk, cluster, payload, disableResponse] = adapter.zdoCalls[0] as [
        string,
        number,
        number,
        Buffer,
        boolean,
    ];
    assert.deepEqual([ieee, nwk, cluster, [...payload], disableResponse], [IEEE_R, NWK_R, 0x0031, [3], false]);
    const [answer] = responses(h);
    assert.deepEqual(answer, {
        schema: "azd.collector.response",
        version: 1,
        collector: { id: "run-1", version: answer.collector.version },
        id: "t-1",
        t: answer.t,
        ieee: IEEE_R,
        action: "mgmt_lqi",
        ok: true,
        ms: 42,
        total: 5,
        start: 3,
        count: 2,
        entries: [
            { ieee: "0x00124b0000000103", nwk: 0x1003, device_type: 1, relationship: 2, depth: 1, lqi: 200 },
            { ieee: "0x00124b0000000104", nwk: 0x1004, device_type: 1, relationship: 2, depth: 1, lqi: 199 },
        ],
    });
    // The extended PAN id and the other fields are never passed on.
    assert.ok(!JSON.stringify(answer).includes("extendedPanId"));
    await h.collector.stop();
});

test("routing table of the coordinator; the overhead byte where the adapter needs it", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    adapter.hasZdoMessageOverhead = true;
    adapter.zdo = async () => [
        0,
        {
            routingTableEntries: 2,
            startIndex: 0,
            entryList: [
                { destinationAddress: 0x1234, status: "ACTIVE", nextHopAddress: NWK_R, manyToOne: 1 },
                { destinationAddress: 0x2345, status: undefined, nextHopAddress: 0x10000 },
            ],
        },
    ];
    request(h, { id: "r-1", action: "mgmt_rtg", ieee: COORD });
    await flush();
    await flush();
    const [ieee, nwk, cluster, payload] = adapter.zdoCalls[0] as [string, number, number, Buffer];
    assert.deepEqual([ieee, nwk, cluster, [...payload]], [COORD, 0, 0x0032, [0, 0]]);
    const [answer] = responses(h);
    assert.equal(answer.ok, true);
    assert.deepEqual(
        [answer.total, answer.start, answer.count, answer.entries],
        [
            2,
            0,
            2,
            [
                { destination: 0x1234, status: "ACTIVE", next_hop: NWK_R },
                { destination: 0x2345, status: "UNKNOWN", next_hop: null },
            ],
        ],
    );
    await h.collector.stop();
});

test("NOT_SUPPORTED, another ZDO status, a timeout of herdsman and an end device", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const answers: unknown[] = [
        [0x84, undefined],
        [0x8d, undefined],
        new Error("Timeout - 15000ms"),
        new Error("Data request failed with status '(0xcd: NWK_NO_ROUTE)'"),
    ];
    adapter.zdo = async () => {
        const next = answers.shift();
        if (next instanceof Error) throw next;
        return next;
    };
    for (const [id, action] of [
        ["e1", "mgmt_rtg"],
        ["e2", "mgmt_lqi"],
        ["e3", "mgmt_lqi"],
        ["e4", "mgmt_lqi"],
    ])
        request(h, { id, action, ieee: IEEE_R });
    request(h, { id: "e5", action: "mgmt_lqi", ieee: IEEE_A });
    request(h, { id: "e6", action: "mgmt_lqi", ieee: "0x00124b00000000ff" });
    for (let i = 0; i < 8; i++) await h.clock.advance(MIN_GAP_MS);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.action, r.ok, r.code, r.zdo_status]),
        [
            ["e1", "mgmt_rtg", false, "not_supported", undefined],
            ["e2", "mgmt_lqi", false, "zdo_status", 0x8d],
            ["e3", "mgmt_lqi", false, "timeout", undefined],
            ["e4", "mgmt_lqi", false, "no_route", undefined],
            ["e5", "mgmt_lqi", false, "end_device", undefined],
            ["e6", "mgmt_lqi", false, "unknown_device", undefined],
        ],
    );
    // The end device and the unknown device were never asked.
    assert.equal(adapter.zdoCalls.length, 4);
    await h.collector.stop();
});

test("tables and reads share one queue: one radio query at a time, with the gap", async () => {
    const h = await started();
    const adapter = h.adapter as ZStackAdapter;
    const pending: ((value: unknown) => void)[] = [];
    adapter.zdo = () => new Promise((resolve) => pending.push(resolve));
    request(h, { id: "p0", action: "mgmt_lqi", ieee: IEEE_R, start: 0 });
    request(h, { id: "p1", action: "mgmt_lqi", ieee: IEEE_R, start: 2 });
    await flush();
    assert.equal(adapter.zdoCalls.length, 1, "the second page waits for the first");
    pending[0]?.(lqiPage(4, 0, 2));
    await flush();
    assert.equal(adapter.zdoCalls.length, 1, "and for the gap");
    await h.clock.advance(MIN_GAP_MS);
    assert.equal(adapter.zdoCalls.length, 2);
    assert.deepEqual([...((adapter.zdoCalls[1] ?? [])[3] as Buffer)], [2]);
    // herdsman does not end the page in time: no_result, the next query waits for it.
    request(h, { id: "p2", action: "mgmt_rtg", ieee: IEEE_R, timeout_ms: 2_000 });
    await h.clock.advance(10_000 + TABLE_GUARD_MS - 1);
    assert.equal(responses(h).length, 1, "herdsman's own time limit gets its chance first");
    await h.clock.advance(1);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.ok, r.code]),
        [
            ["p0", true, undefined],
            ["p1", false, "no_result"],
        ],
    );
    assert.equal(adapter.zdoCalls.length, 2);
    for (let i = 0; i < SETTLE_MAX_MS / 1_000 + 1; i++) await h.clock.advance(1_000);
    assert.equal(adapter.zdoCalls.length, 3, "after herdsman's longest wait the next query runs");
    await h.collector.stop();
});

test("without the adapter's ZDO send the capability is unsupported and nothing is sent", async () => {
    const h = await started(new EmberAdapter());
    await h.clock.advance(5_000);
    const caps = h.mqtt.events("capabilities").at(-1);
    assert.equal(caps.caps.table_requests, "unsupported");
    assert.match(caps.reasons.table_requests, /sendZdo/);
    request(h, { id: "n1", action: "mgmt_lqi", ieee: IEEE_R });
    await h.clock.advance(MIN_GAP_MS);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.code]),
        [["n1", "rejected"]],
    );
    await h.collector.stop();
});

test("a page that is no table answer is refused; entries are bounded", () => {
    assert.equal(tablePage(undefined, true), null);
    assert.equal(tablePage({ neighborTableEntries: 1, startIndex: 0 }, true), null);
    assert.equal(tablePage({ routingTableEntries: 300, startIndex: 0, entryList: [] }, false), null);
    const page = tablePage({ neighborTableEntries: 200, startIndex: 0, entryList: Array(100).fill({}) }, true);
    assert.equal(page?.count, 100);
    assert.equal(page?.entries.length, 64);
    assert.deepEqual(page?.entries[0], {
        ieee: null,
        nwk: null,
        device_type: null,
        relationship: null,
        depth: null,
        lqi: null,
    });
});

test("only routers and the coordinator are asked: no Green Power, unknown or disabled device", async () => {
    const h = harness();
    const devices = h.zigbee.devices;
    const add = (ieee: string, type: string, options?: object) => {
        const d = device(ieee, 0x4444, type, h.adapter) as Z2mDevice & { options?: object };
        if (options !== undefined) d.options = options;
        devices.push(d);
    };
    add("0x00124b00000000d1", "GreenPower");
    add("0x00124b00000000d2", "Unknown");
    add("0x00124b00000000d3", "Router", { disabled: true });
    add("0x00124b00000000d4", "Router", { disabled: false });
    await h.collector.start();
    const adapter = h.adapter as ZStackAdapter;
    for (const n of [1, 2, 3, 4]) request(h, { id: `g${n}`, action: "mgmt_lqi", ieee: `0x00124b00000000d${n}` });
    for (let i = 0; i < 6; i++) await h.clock.advance(MIN_GAP_MS);
    assert.deepEqual(
        responses(h).map((r) => [r.id, r.ok, r.code]),
        [
            ["g1", false, "rejected"],
            ["g2", false, "rejected"],
            ["g3", false, "rejected"],
            ["g4", true, undefined],
        ],
    );
    assert.deepEqual(
        adapter.zdoCalls.map((c) => c[0]),
        ["0x00124b00000000d4"],
    );
    await h.collector.stop();
});
