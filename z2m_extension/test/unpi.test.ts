/**
 * Parser of the Z-Stack byte stream: framing rules, field offsets and the example
 * stream in fixtures/znp_stream.txt, cross-checked against herdsman's own parser.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

import { type Incoming, parseIncoming, parseSrcRtgInd, type SourceRoute, UnpiReader, unpiFrame } from "../src/unpi.ts";
import { incoming, routeRecord } from "./helpers.ts";

interface Seen {
    cmd: string;
    data: Uint8Array;
}

function reader(): { r: UnpiReader; seen: Seen[]; errors: unknown[] } {
    const seen: Seen[] = [];
    const errors: unknown[] = [];
    const r = new UnpiReader(
        (cmd0, cmd1, data) => seen.push({ cmd: `${cmd0.toString(16)}${cmd1.toString(16)}`, data: data.slice() }),
        (e) => errors.push(e),
    );
    return { r, seen, errors };
}

function chunks(): Buffer[] {
    const lines = readFileSync(new URL("fixtures/znp_stream.txt", import.meta.url), "utf8").split("\n");
    return lines.filter((l) => l.trim() !== "" && !l.startsWith("#")).map((l) => Buffer.from(l.trim(), "hex"));
}

test("frames split over chunks, garbage and a broken checksum", () => {
    const { r, seen } = reader();
    const frame = unpiFrame(0x44, 0x81, [1, 2, 3]);
    r.push(Buffer.from(frame.subarray(0, 2)));
    assert.equal(seen.length, 0);
    assert.equal(r.pending, 2);
    r.push(Buffer.from(frame.subarray(2)));
    assert.equal(seen.length, 1);
    const broken = Buffer.from(frame);
    broken[broken.length - 1] = (broken[broken.length - 1] as number) ^ 0xff;
    r.push(Buffer.concat([Buffer.from([0x00, 0x12]), broken, Buffer.from(frame)]));
    assert.equal(seen.length, 2, "the broken frame is dropped, the next one is read");
    assert.equal(r.pending, 0);
});

test("a false start byte cannot swallow a real frame", () => {
    const { r, seen } = reader();
    const real = unpiFrame(0x44, 0x81, [7, 7, 7, 7]);
    // A false start byte whose length (20) would cover the real frame, padded with a wrong checksum.
    r.push(Buffer.concat([Buffer.from([0xfe, 20, 0x00, 0x00]), real, Buffer.alloc(20)]));
    assert.equal(seen.length, 1);
    assert.deepEqual([...(seen[0] as Seen).data], [7, 7, 7, 7]);
});

test("a length above the MT maximum is a false start at once, not a wait", () => {
    const { r, seen } = reader();
    const real = unpiFrame(0x44, 0x81, [5, 5]);
    // 0xfe 0xff ... would make the reader wait for 260 bytes; 255 > 250 is rejected right away.
    r.push(Buffer.concat([Buffer.from([0xfe, 0xff, 0x01, 0x02]), real]));
    assert.equal(seen.length, 1);
    assert.equal(r.pending, 0);
});

test("memory stays bounded and junk never throws", () => {
    const { r, errors } = reader();
    for (const junk of ["text", null, 42, {}, Buffer.alloc(0), Buffer.from([0xfe]), Buffer.alloc(5000, 0xfe)]) {
        assert.doesNotThrow(() => r.push(junk));
        assert.ok(r.pending < 255);
    }
    assert.deepEqual(errors, []);
});

test("a throwing handler is reported, not propagated", () => {
    const errors: unknown[] = [];
    const r = new UnpiReader(
        () => {
            throw new Error("boom");
        },
        (e) => errors.push(e),
    );
    assert.doesNotThrow(() => r.push(unpiFrame(0x44, 0x81, [1])));
    assert.equal(errors.length, 1);
});

test("AF_INCOMING_MSG with and without the last-hop trailer", () => {
    const withTrailer = parseIncoming(incoming(0x1a2b, { lqi: 96, trailer: [0x3c4d, 28] }).subarray(4, -1));
    assert.deepEqual(
        { ...(withTrailer as Incoming) },
        {
            groupId: 0,
            clusterId: 6,
            srcAddr: 0x1a2b,
            srcEndpoint: 1,
            wasBroadcast: false,
            linkQuality: 96,
            trailing: 3,
            macSrc: 0x3c4d,
            radius: 28,
            // The default payload: global command 0x0a (report attributes), TSN 1.
            zcl: { type: 0, tsn: 1, command: 0x0a },
        },
    );
    const plain = parseIncoming(incoming(0x1a2b, { broadcast: true }).subarray(4, -1)) as Incoming;
    assert.equal(plain.macSrc, null);
    assert.equal(plain.radius, null);
    assert.equal(plain.wasBroadcast, true);
    assert.equal(parseIncoming(new Uint8Array(10)), null, "too short");
    const lying = incoming(0x1a2b).subarray(4, -1).slice();
    lying[16] = 200; // length beyond the body
    assert.equal(parseIncoming(lying), null);
});

test("ZDO_SRC_RTG_IND", () => {
    assert.deepEqual(parseSrcRtgInd(routeRecord(0x1a2b, [0x3c4d, 0x5e6f]).subarray(4, -1)), {
        srcAddr: 0x1a2b,
        relays: [0x3c4d, 0x5e6f],
    } satisfies SourceRoute);
    assert.deepEqual(parseSrcRtgInd(routeRecord(0x1a2b, []).subarray(4, -1)), { srcAddr: 0x1a2b, relays: [] });
    assert.equal(parseSrcRtgInd(new Uint8Array([0x2b, 0x1a, 3, 0x4d])), null, "count beyond the body");
    const many = Array.from({ length: 40 }, (_, i) => i + 1);
    assert.equal(parseSrcRtgInd(routeRecord(1, many).subarray(4, -1))?.relays.length, 32, "capped");
});

test("example stream: every frame is read as described", () => {
    const { r, seen } = reader();
    for (const chunk of chunks()) r.push(chunk);
    const parsed = seen.map((s) =>
        s.cmd === "4481" ? parseIncoming(s.data) : s.cmd === "45c4" ? parseSrcRtgInd(s.data) : null,
    );
    assert.deepEqual(
        parsed.map((p) =>
            p === null
                ? null
                : "relays" in p
                  ? ["route", p.srcAddr, p.relays]
                  : ["frame", p.srcAddr, p.linkQuality, p.macSrc, p.radius, p.wasBroadcast],
        ),
        [
            ["route", 0x1a2b, [0x3c4d]],
            ["frame", 0x1a2b, 96, 0x3c4d, 28, false],
            ["frame", 0x3c4d, 180, 0x3c4d, 30, false],
            ["frame", 0x3c4d, 170, 0x3c4d, 29, true],
            ["frame", 0x1a2b, 90, null, null, false],
        ],
    );
});

test("example stream: zigbee-herdsman reads the same fields", () => {
    const require = createRequire(import.meta.url);
    const { Frame } = require("zigbee-herdsman/dist/adapter/z-stack/unpi/frame.js");
    const { ZpiObject } = require("zigbee-herdsman/dist/adapter/z-stack/znp/zpiObject.js");
    const { r, seen } = reader();
    for (const chunk of chunks()) r.push(chunk);
    for (const s of seen) {
        const raw = Buffer.from(
            unpiFrame(Number.parseInt(s.cmd.slice(0, 2), 16), Number.parseInt(s.cmd.slice(2), 16), s.data),
        );
        const object = ZpiObject.fromUnpiFrame(Frame.fromBuffer(raw[1], 4 + (raw[1] as number), raw));
        if (s.cmd === "4481") {
            const ours = parseIncoming(s.data) as Incoming;
            assert.equal(object.command.name, "incomingMsg");
            assert.equal(object.payload.srcaddr, ours.srcAddr);
            assert.equal(object.payload.linkquality, ours.linkQuality);
            assert.equal(object.payload.wasbroadcast !== 0, ours.wasBroadcast);
            assert.equal(object.payload.clusterid, ours.clusterId);
        } else {
            const ours = parseSrcRtgInd(s.data) as SourceRoute;
            assert.equal(object.command.name, "srcRtgInd");
            assert.equal(object.payload.dstaddr, ours.srcAddr);
            assert.deepEqual(object.payload.relaylist, ours.relays);
        }
    }
    assert.equal(seen.length, 5);
});
