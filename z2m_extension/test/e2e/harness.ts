/**
 * End-to-end harness: the built collector (the very file that ships,
 * tmp/z2m/azd_collector.cjs) inside a fake Zigbee2MQTT, publishing to a real
 * (throwaway) MQTT broker. It replays the example Z-Stack stream, adds a join, a
 * report with its published state and a coordinator restart, answers one
 * request, publishes a small inventory like Zigbee2MQTT, answers the core's reads on
 * the read channel (a device test of the router) and its table queries (a map scan of
 * coordinator and router) and stops, which flushes the last batch. Started by scripts/sammler-e2e.sh;
 * the Python side (tests/e2e/sammler_e2e.py) feeds what arrives into the AZD core.
 *
 * Environment: AZD_E2E_BROKER (mqtt://host:port), AZD_E2E_BASE (base topic),
 * AZD_E2E_COLLECTOR (built file, default tmp/z2m/azd_collector.cjs).
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";

import mqtt from "mqtt";

import type AzdCollectorType from "../../src/index.ts";
import type { Mqtt, MqttPublishOptions } from "../../src/types.ts";
import {
    FakeBus,
    fakeZigbee,
    IEEE_A,
    IEEE_R,
    incoming,
    logger,
    NWK_A,
    NWK_R,
    resetInd,
    tcDeviceInd,
    ZStackAdapter,
} from "../helpers.ts";

const broker = process.env.AZD_E2E_BROKER ?? "mqtt://127.0.0.1:1883";
const base = process.env.AZD_E2E_BASE ?? "azd-e2e";
const built = process.env.AZD_E2E_COLLECTOR ?? new URL("../../../tmp/z2m/azd_collector.cjs", import.meta.url).pathname;
const AzdCollector = createRequire(import.meta.url)(built) as typeof AzdCollectorType;

const client = await mqtt.connectAsync(broker, { clientId: `azd-e2e-collector-${process.pid}`, reconnectPeriod: 0 });
const bridge: Mqtt = {
    async publish(topic: string, payload: string, options?: MqttPublishOptions): Promise<void> {
        await client.publishAsync(`${base}/${topic}`, payload, {
            qos: options?.clientOptions?.qos ?? 0,
            retain: options?.clientOptions?.retain ?? false,
        });
    },
    isConnected: () => client.connected,
};

const adapter = new ZStackAdapter();
adapter.script = async () => {
    await sleep(15);
    return { data: [] };
};
const zigbee = fakeZigbee(adapter);
const bus = new FakeBus();
// The router answers the read of the read channel through the watched send method.
let reads = 0;
const router = zigbee.devices.find((d) => d.ieeeAddr === IEEE_R);
(router?.zh as { endpoints: unknown }).endpoints = [
    {
        inputClusters: [0, 6],
        async read(_cluster: string, _attributes: string[], options: { timeout: number }): Promise<unknown> {
            reads++;
            await adapter.sendZclFrameToEndpoint(
                IEEE_R,
                NWK_R,
                1,
                { name: "read", cluster: { ID: 0 } },
                options.timeout,
            );
            return { zclVersion: 8 };
        },
    },
];
// The neighbour tables of the map scan, as herdsman's sendZdo returns them parsed.
const neighbor = (eui64: string, nwkAddress: number, deviceType: number, lqi: number) => ({
    extendedPanId: [0, 0, 0, 0, 0, 0, 0, 0],
    eui64,
    nwkAddress,
    deviceType,
    rxOnWhenIdle: 1,
    relationship: 2,
    reserved1: 0,
    permitJoining: 0,
    reserved2: 0,
    depth: 1,
    lqi,
});
adapter.zdo = async (args) => {
    await sleep(10);
    const [ieee, , cluster] = args as [string, number, number];
    if (cluster !== 0x0031) return [0x84, undefined];
    const entry = ieee === IEEE_R ? neighbor("0x00124b00000000c0", 0, 0, 210) : neighbor(IEEE_R, NWK_R, 1, 200);
    return [0, { neighborTableEntries: 1, startIndex: 0, entryList: [entry] }];
};
// Messages below the base topic reach the collector like Zigbee2MQTT's MQTT event.
client.on("message", (topic, payload) => bus.emit("mqtt", { topic, message: payload.toString() }));
await client.subscribeAsync(`${base}/bridge/azd/request`);
const collector = new AzdCollector(
    zigbee,
    bridge,
    null,
    null,
    bus,
    null,
    null,
    null,
    { get: () => ({ mqtt: { base_topic: base } }) },
    logger,
    { batchIntervalMs: 200 },
);
await collector.start();

const stream = readFileSync(new URL("../fixtures/znp_stream.txt", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "" && !l.startsWith("#"));
for (const line of stream) {
    adapter.transport.emit("data", Buffer.from(line.trim(), "hex"));
    await sleep(5);
}
// a device joins through the router, reports, Zigbee2MQTT publishes its state
// (the payload is never read), and the coordinator restarts.
adapter.transport.emit("data", Buffer.from(tcDeviceInd(0x5151, "0x00124b00000000bb", NWK_R)));
adapter.transport.emit("data", Buffer.from(incoming(NWK_A, { payload: [0x18, 0x31, 0x0a] })));
await sleep(20);
bus.emit("published", { topic: `${base}/Sensor A`, options: { meta: { isEntityState: true } } });
adapter.transport.emit("data", Buffer.from(resetInd(0x02)));
await sleep(5);
// The inventory the core needs to test the router, as Zigbee2MQTT publishes it.
await client.publishAsync(`${base}/bridge/state`, JSON.stringify({ state: "online" }), { qos: 1, retain: true });
const inventory = [
    { ieee_address: "0x00124b00000000c0", friendly_name: "Coordinator", type: "Coordinator" },
    {
        ieee_address: IEEE_R,
        friendly_name: "Router R",
        type: "Router",
        power_source: "Mains (single phase)",
        interview_state: "SUCCESSFUL",
        definition: { model: "R", vendor: "V", exposes: [] },
    },
];
await client.publishAsync(`${base}/bridge/devices`, JSON.stringify(inventory), { qos: 1, retain: true });
await adapter.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, { name: "read" }, 10_000, false, false);
// The core tests the router (three reads over the channel), then scans the map (one
// neighbour table of the coordinator and one of the router); then the last answer goes out.
for (let i = 0; i < 300 && (reads < 3 || adapter.zdoCalls.length < 2); i++) await sleep(100);
await sleep(500);
await collector.stop();
await client.endAsync();
console.log(
    `collector done: ${collector.faults} faults, ${reads} reads, ${adapter.zdoCalls.length} table queries; ` +
        logger.lines.join(" | "),
);
process.exit(collector.faults === 0 ? 0 : 1);
