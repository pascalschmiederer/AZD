/**
 * End-to-end harness: the built collector (the very file that ships,
 * tmp/z2m/azd_collector.cjs) inside a fake Zigbee2MQTT, publishing to a real
 * (throwaway) MQTT broker. It replays the example Z-Stack stream, adds a join, a
 * report with its published state and a coordinator restart, answers one
 * request and stops, which flushes the last batch. Started by scripts/sammler-e2e.sh;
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
await adapter.sendZclFrameToEndpoint(IEEE_A, NWK_A, 1, { name: "read" }, 10_000, false, false);
await sleep(500);
await collector.stop();
await client.endAsync();
console.log(`collector done: ${collector.faults} faults; ${logger.lines.join(" | ")}`);
process.exit(collector.faults === 0 ? 0 : 1);
