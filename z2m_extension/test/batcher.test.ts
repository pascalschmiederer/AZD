/** Batching: numbering, bounds, retry while disconnected, heartbeat, schema. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { Batcher, type BatcherOptions } from "../src/batcher.ts";
import type { CollectorEvent } from "../src/events.ts";
import { assertValidBatch, FakeClock } from "./helpers.ts";

interface Sent {
    // biome-ignore lint/suspicious/noExplicitAny: parsed JSON
    batches: any[];
    online: boolean;
}

function make(
    clock: FakeClock,
    overrides: Partial<BatcherOptions> = {},
): { b: Batcher; sent: Sent; errors: unknown[] } {
    const sent: Sent = { batches: [], online: true };
    const errors: unknown[] = [];
    const b = new Batcher({
        collectorId: "run-1",
        collectorVersion: "0.0.0",
        send: async (payload) => {
            if (!sent.online) return false;
            sent.batches.push(JSON.parse(payload));
            return true;
        },
        wall: clock.wall,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        onError: (e) => errors.push(e),
        ...overrides,
    });
    return { b, sent, errors };
}

const frame = (clock: FakeClock, nwk = 1): CollectorEvent => ({ type: "frame_rx", t: clock.wall(), nwk, lqi: 100 });

test("a batch every interval, numbered without gaps, valid against the core schema", async () => {
    const clock = new FakeClock();
    const { b, sent } = make(clock);
    b.start();
    b.add(frame(clock));
    b.add(frame(clock, 2));
    await clock.advance(4_999);
    assert.equal(sent.batches.length, 0);
    await clock.advance(1);
    b.add(frame(clock, 3));
    await clock.advance(5_000);
    assert.deepEqual(
        sent.batches.map((x) => [x.seq, x.events.length]),
        [
            [0, 2],
            [1, 1],
        ],
    );
    for (const batch of sent.batches) assertValidBatch(batch);
    assert.equal(sent.batches[0].collector.id, "run-1");
    b.close();
});

test("a full batch goes out at once; batches never exceed the batch size", async () => {
    const clock = new FakeClock();
    const { b, sent } = make(clock, { batchEvents: 3 });
    b.start();
    for (let i = 0; i < 7; i++) b.add(frame(clock, i));
    await clock.advance(0);
    assert.deepEqual(
        sent.batches.map((x) => x.events.length),
        [3, 3, 1],
    );
    b.close();
});

test("overflow is dropped and reported once as dropped", async () => {
    const clock = new FakeClock();
    const { b, sent } = make(clock, { maxEvents: 2, batchEvents: 10 });
    b.start();
    for (let i = 0; i < 5; i++) b.add(frame(clock, i));
    assert.equal(b.dropped, 3);
    await clock.advance(5_000);
    assert.equal(sent.batches[0].dropped, 3);
    assert.equal(sent.batches[0].events.length, 2);
    b.add(frame(clock));
    await clock.advance(5_000);
    assert.equal(sent.batches[1].dropped, 0);
    b.close();
});

test("while MQTT is down nothing is lost or renumbered", async () => {
    const clock = new FakeClock();
    const { b, sent } = make(clock);
    b.start();
    sent.online = false;
    b.add(frame(clock));
    await clock.advance(10_000);
    assert.equal(sent.batches.length, 0);
    assert.equal(b.queued, 1);
    sent.online = true;
    await clock.advance(5_000);
    assert.deepEqual(
        sent.batches.map((x) => x.seq),
        [0],
    );
    b.close();
});

test("a throwing send is reported and retried", async () => {
    const clock = new FakeClock();
    let fail = true;
    const sent: unknown[] = [];
    const { b, errors } = make(clock, {
        send: async (payload) => {
            if (fail) throw new Error("socket closed");
            sent.push(payload);
            return true;
        },
    });
    b.start();
    b.add(frame(clock));
    await clock.advance(5_000);
    assert.equal(errors.length, 1);
    fail = false;
    await clock.advance(5_000);
    assert.equal(sent.length, 1);
    b.close();
});

test("an idle collector sends an empty heartbeat batch", async () => {
    const clock = new FakeClock();
    const { b, sent } = make(clock);
    b.start();
    await clock.advance(55_000);
    assert.equal(sent.batches.length, 0);
    await clock.advance(10_000);
    assert.equal(sent.batches.length, 1);
    assert.deepEqual(sent.batches[0].events, []);
    assertValidBatch(sent.batches[0]);
    b.close();
});

test("after close nothing is accepted and no timer is left", async () => {
    const clock = new FakeClock();
    const { b } = make(clock);
    b.start();
    b.close();
    b.add(frame(clock));
    assert.equal(b.queued, 0);
    assert.equal(clock.timers.length, 0);
});
