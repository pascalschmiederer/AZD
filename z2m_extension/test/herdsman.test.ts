/**
 * The collector on a real zigbee-herdsman ZStackAdapter, not on a look-alike, in both
 * versions in package.json: 11.4.2 (Zigbee2MQTT dev) and 11.3.0 (Zigbee2MQTT 2.14.4).
 * herdsman's own send path, its internal retries, its response matching and its byte
 * parser all run. Only the two edges a test cannot have are replaced: the serial port
 * (bytes are pushed into the adapter's public `transport`, which nothing opens) and
 * the data request to the radio (`dataRequest` answers with a scripted MT status).
 * What this proves: argument positions, the hooks on the internal recursion and on
 * `dataRequest`, `adapter.transport` as the byte source, that herdsman still answers
 * while the collector listens, and that SYS_RESET_IND and ZDO_TC_DEV_IND are read
 * exactly as herdsman's own parser reads them.
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { tablePage, tableRequest } from "../src/reads.ts";
import {
    type ZStackAdapter as FakeZStack,
    harness,
    IEEE_A,
    IEEE_R,
    incoming,
    NWK_A,
    NWK_R,
    resetInd,
    tcDeviceInd,
} from "./helpers.ts";

const require = createRequire(import.meta.url);
// biome-ignore lint/suspicious/noExplicitAny: herdsman's internals, typed loosely on purpose
type Any = any;
const quiet = (): void => undefined;

interface Herdsman {
    version: string;
    ZStackAdapter: Any;
    Queue: Any;
    Zcl: Any;
    Zdo: Any;
}

function load(pkg: string): Herdsman {
    const { ZStackAdapter } = require(`${pkg}/dist/adapter/z-stack/adapter/zStackAdapter.js`) as Any;
    const { Queue } = require(`${pkg}/dist/utils`) as Any;
    const { Zcl, Zdo, setLogger } = require(pkg) as Any;
    setLogger({ debug: quiet, info: quiet, warning: quiet, error: quiet });
    const { version } = require(`${pkg}/package.json`) as { version: string };
    return { version, ZStackAdapter, Queue, Zcl, Zdo };
}

const VERSIONS = [load("zigbee-herdsman"), load("zigbee-herdsman-11.3")];

const SUCCESS = 0x00;
const MAC_NO_ACK = 0xe9;
const NWK_NO_ROUTE = 0xcd;

for (const hv of VERSIONS) {
    const { ZStackAdapter, Queue, Zcl, Zdo } = hv;
    let tsn = 0;

    function realAdapter(statuses: number[], answer: boolean): Any {
        const adapter = new ZStackAdapter(
            { panID: 0x1a62, channelList: [11] },
            { path: "/azd-test/no-port", adapter: "zstack" },
            "/azd-test/no-backup.json",
            {},
        );
        adapter.queue = new Queue(); // start() would create it after talking to the radio
        adapter.dataRequests = 0;
        adapter.dataRequest = async (
            _nwk: number,
            _ep: number,
            _src: number,
            _cluster: number,
            _r: number,
            data: Buffer,
        ) => {
            adapter.dataRequests++;
            const status = statuses.shift() ?? SUCCESS;
            if (status === SUCCESS && answer) {
                const request = Zcl.Header.fromBuffer(data);
                const response = Zcl.Frame.create(
                    Zcl.FrameType.GLOBAL,
                    Zcl.Direction.SERVER_TO_CLIENT,
                    true,
                    undefined,
                    request.transactionSequenceNumber,
                    "readRsp",
                    "genBasic",
                    [{ attrId: 0, status: 0, dataType: Zcl.DataType.UINT8, attrData: 3 }],
                    {},
                ).toBuffer();
                // The answer arrives as bytes from the radio, relayed by the router, in two chunks.
                const bytes = Buffer.from(
                    incoming(NWK_A, { lqi: 96, trailer: [NWK_R, 28], payload: response, cluster: 0x0000 }),
                );
                setImmediate(() => {
                    adapter.transport.emit("data", bytes.subarray(0, 9));
                    adapter.transport.emit("data", bytes.subarray(9));
                });
            }
            return status;
        };
        return adapter;
    }

    function readFrame(): Any {
        return Zcl.Frame.create(
            Zcl.FrameType.GLOBAL,
            Zcl.Direction.CLIENT_TO_SERVER,
            true,
            undefined,
            ++tsn,
            "read",
            "genBasic",
            [{ attrId: 0 }],
            {},
        );
    }

    test(`${hv.version}: herdsman answers through the collector's listener; the round trip and the frame are reported`, async () => {
        const adapter = realAdapter([SUCCESS], true);
        const h = harness(adapter as unknown as FakeZStack);
        await h.collector.start();
        assert.ok(Object.hasOwn(adapter, "sendZclFrameToEndpointInternal"), "the internal recursion is watched");

        const result: Any = await adapter.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, readFrame(), 2_000, false, false);
        assert.equal(result.address, NWK_A, "herdsman matched its answer");
        assert.equal(result.header.commandIdentifier, Zcl.Foundation.readRsp.ID);

        await h.clock.advance(5_000);
        const [done] = h.mqtt.events("request_done");
        assert.equal(done.outcome, "ok");
        assert.equal(done.ieee, IEEE_A);
        assert.equal(done.retries, 0);
        assert.equal(typeof done.rtt_ms, "number");
        assert.equal(typeof done.queue_ms, "number");
        assert.deepEqual([done.last_hop, done.radius], [NWK_R, 28], "the frame of the answer");
        const frames = h.mqtt.events("frame_rx").map(({ t, ...rest }) => rest);
        assert.deepEqual(frames, [
            { type: "frame_rx", nwk: NWK_A, ieee: IEEE_A, lqi: 96, last_hop: NWK_R, radius: 28, broadcast: false },
        ]);
        assert.equal(h.mqtt.events("capabilities").at(-1).caps.hops, "available");
        await h.collector.stop();
        assert.ok(!Object.hasOwn(adapter, "sendZclFrameToEndpoint"));
        assert.ok(!Object.hasOwn(adapter, "sendZclFrameToEndpointInternal"));
    });

    test(`${hv.version}: herdsman's own error and its retry are classified and counted`, async () => {
        const failing = realAdapter([MAC_NO_ACK], false);
        const h = harness(failing as unknown as FakeZStack);
        await h.collector.start();
        // disableRecovery: herdsman gives up at once with its DataConfirmError.
        await assert.rejects(
            failing.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, readFrame(), 2_000, false, true),
            /MAC_NO_ACK/,
        );
        await h.clock.advance(5_000);
        assert.deepEqual(
            h.mqtt.events("request_done").map((e) => [e.outcome, e.retries]),
            [["no_ack", 0]],
        );
        await h.collector.stop();

        // NWK_NO_ROUTE once, then success: herdsman waits 2 s and sends again (real time).
        const retrying = realAdapter([NWK_NO_ROUTE, SUCCESS], true);
        const r = harness(retrying as unknown as FakeZStack);
        await r.collector.start();
        await retrying.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, readFrame(), 2_000, false, false);
        assert.equal(retrying.dataRequests, 2);
        await r.clock.advance(5_000);
        assert.deepEqual(
            r.mqtt.events("request_done").map((e) => [e.outcome, e.retries]),
            [["ok", 1]],
        );
        // Both AF_DATA_CONFIRMs of the request, in order, with herdsman's own status values.
        assert.deepEqual(
            r.mqtt.events("request_done")[0].confirms.map((c: Any) => c.status),
            [NWK_NO_ROUTE, SUCCESS],
        );
        await r.collector.stop();
    });

    test(`${hv.version}: SYS_RESET_IND and ZDO_TC_DEV_IND are read as herdsman reads them`, async () => {
        const adapter = realAdapter([], false);
        assert.equal(adapter.transport, adapter.znp.transport, "the public transport is herdsman's byte source");
        const seen: Any[] = [];
        adapter.znp.on("received", (object: Any) => seen.push(object));
        adapter.on("disconnected", quiet);
        const h = harness(adapter as unknown as FakeZStack);
        await h.collector.start();
        const hasFlag = typeof adapter.resetExpected === "boolean";
        if (hasFlag) adapter.resetExpected = false; // a running network: the reset is unexpected
        adapter.transport.emit("data", Buffer.from(resetInd(0x02, [0x02, 0x01, 0x02, 0x07, 0x01])));
        adapter.transport.emit("data", Buffer.from(tcDeviceInd(0x5151, IEEE_R, NWK_A)));
        await h.clock.advance(5_000);

        const reset = seen.find((o) => o.command.name === "resetInd");
        const [ours] = h.mqtt.events("coordinator_reset");
        assert.deepEqual(
            [ours.reason, ours.transport_rev, ours.product_id, ours.major_rel, ours.minor_rel, ours.hw_rev],
            [
                reset.payload.reason,
                reset.payload.transportrev,
                reset.payload.productid,
                reset.payload.majorrel,
                reset.payload.minorrel,
                reset.payload.hwrev,
            ],
        );
        // 11.4.2 has herdsman's flag (read before herdsman handled the frame); 11.3.0 has none.
        assert.equal(ours.expected, hasFlag ? false : undefined);

        const join = seen.find((o) => o.command.name === "tcDeviceInd");
        const [joined] = h.mqtt.events("device_join");
        assert.deepEqual(
            [joined.ieee, joined.nwk, joined.parent],
            [join.payload.extaddr, join.payload.nwkaddr, join.payload.parentaddr],
        );
        assert.deepEqual([joined.ieee, joined.nwk, joined.parent], [IEEE_R, 0x5151, NWK_A]);
        await h.collector.stop();
    });

    test(`${hv.version}: a missing SRSP is reported as the coordinator's failure`, async () => {
        const adapter = realAdapter([], false);
        adapter.dataRequest = async () => {
            throw new Error("SRSP - AF - dataRequest after 6000ms");
        };
        const h = harness(adapter as unknown as FakeZStack);
        await h.collector.start();
        await assert.rejects(adapter.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, readFrame(), 2_000, false, false));
        await h.clock.advance(5_000);
        const [done] = h.mqtt.events("request_done");
        assert.equal(done.outcome, "other");
        assert.deepEqual(
            done.confirms.map((c: Any) => c.failure),
            ["srsp_timeout"],
        );
        await h.collector.stop();
    });

    test(`${hv.version}: table queries send herdsman's own request bytes and read its parsed answers`, async () => {
        const { LQI_TABLE_REQUEST, ROUTING_TABLE_REQUEST, LQI_TABLE_RESPONSE, ROUTING_TABLE_RESPONSE } = Zdo.ClusterId;
        assert.deepEqual([LQI_TABLE_REQUEST, ROUTING_TABLE_REQUEST], [0x0031, 0x0032]);
        for (const overhead of [false, true])
            for (const cluster of [LQI_TABLE_REQUEST, ROUTING_TABLE_REQUEST])
                for (const start of [0, 3, 255])
                    assert.deepEqual(
                        [...tableRequest(overhead, start)],
                        [...Zdo.Buffalo.buildRequest(overhead, cluster, start)],
                        `overhead ${overhead}, cluster ${cluster}, start ${start}`,
                    );
        // Mgmt_Lqi_rsp: status, total 5, start 3, 1 entry (ext PAN, EUI64 LE, NWK, type byte, permit, depth, LQI).
        // biome-ignore format: one line per field
        const lqi = Buffer.from([
            0x00, 5, 3, 1,
            1, 2, 3, 4, 5, 6, 7, 8,
            0xaa, 0x00, 0x00, 0x00, 0x00, 0x4b, 0x12, 0x00,
            0x4d, 0x3c,
            0x25, // router, rx on when idle, sibling
            0x02, 1, 180,
        ]);
        const parsedLqi = Zdo.Buffalo.readResponse(false, LQI_TABLE_RESPONSE, lqi);
        assert.equal(parsedLqi[0], 0);
        assert.deepEqual(tablePage(parsedLqi[1], true), {
            total: 5,
            start: 3,
            count: 1,
            entries: [{ ieee: IEEE_R, nwk: NWK_R, device_type: 1, relationship: 2, depth: 1, lqi: 180 }],
        });
        // Mgmt_Rtg_rsp: total 1, start 0, 1 entry: destination, status byte (ACTIVE, many-to-one), next hop.
        const rtg = Buffer.from([0x00, 1, 0, 1, 0x2b, 0x1a, 0x10, 0x4d, 0x3c]);
        const parsedRtg = Zdo.Buffalo.readResponse(false, ROUTING_TABLE_RESPONSE, rtg);
        assert.deepEqual(tablePage(parsedRtg[1], false)?.entries, [
            { destination: NWK_A, status: "ACTIVE", next_hop: NWK_R },
        ]);
        // NOT_SUPPORTED is the status of the answer, without a page.
        const refused = Zdo.Buffalo.readResponse(false, ROUTING_TABLE_RESPONSE, Buffer.from([0x84]));
        assert.deepEqual(refused, [0x84, undefined]);
    });

    test(`${hv.version}: the real Z-Stack adapter offers the ZDO send the table queries need`, async () => {
        const adapter = realAdapter([], false);
        assert.equal(typeof adapter.sendZdo, "function");
        assert.equal(adapter.hasZdoMessageOverhead, false);
        const h = harness(adapter as unknown as FakeZStack);
        await h.collector.start();
        await h.clock.advance(5_000);
        assert.equal(h.mqtt.events("capabilities").at(-1).caps.table_requests, "available");
        await h.collector.stop();
    });
}
