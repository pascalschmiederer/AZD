/**
 * Loads the built collector the way Zigbee2MQTT 2.x loads an external extension
 * (externalJS.ts: copy under a temporary name next to the others, `import()` it,
 * use `mod.default` and its class name) and runs it once with plain stand-ins.
 * The folder holds a package.json without "type", like /app/package.json above
 * /app/data in the Zigbee2MQTT container: there Node treats .js as CommonJS and
 * warns about ES module syntax. Called by scripts/sammler-pruefen.sh once per Node version;
 * the script also requires an empty stderr (no module-type warnings).
 *
 * Usage: node load.mjs <built file>
 */

import { randomUUID } from "node:crypto";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const built = process.argv[2];
const dir = mkdtempSync(path.join(tmpdir(), "azd-load-"));
writeFileSync(path.join(dir, "package.json"), '{ "name": "zigbee2mqtt-stand-in" }\n');
const ext = path.extname(built);
const file = path.join(dir, `.tmp-ed42d4f2-azd_collector-${randomUUID()}${ext}`);
copyFileSync(built, file);
let mod;
try {
    mod = await import(file);
} finally {
    rmSync(dir, { recursive: true, force: true });
}

const fail = (why) => {
    console.log(`FEHLER (Node ${process.version}): ${why}`);
    process.exit(1);
};
const Collector = mod.default;
if (typeof Collector !== "function" || Collector.name !== "AzdCollector")
    fail("default export is not class AzdCollector");

const published = [];
const mqtt = {
    publish: async (topic, payload, options) => {
        published.push({ topic, payload, options });
    },
    isConnected: () => true,
};
const bus = {
    onDeviceAnnounce() {},
    onDeviceNetworkAddressChanged() {},
    onDeviceMessage() {},
    removeListeners() {},
};
const zigbee = { devicesIterator: () => [] };
const settings = { get: () => ({ mqtt: { base_topic: "zigbee2mqtt" } }) };
const logger = { info() {}, warning() {}, debug() {}, error() {} };
const collector = new Collector(
    zigbee,
    mqtt,
    {},
    () => {},
    bus,
    () => {},
    () => {},
    () => {},
    settings,
    logger,
);
await collector.start();
await collector.stop();
if (collector.faults !== 0) fail(`${collector.faults} collector faults`);
if (published.length !== 1) fail(`${published.length} batches instead of 1`);
const [{ topic, payload, options }] = published;
const batch = JSON.parse(payload);
if (topic !== "bridge/azd/events" || batch.schema !== "azd.collector.batch" || options.clientOptions.retain !== false)
    fail("unexpected batch");
console.log(`Node ${process.version}: geladen wie Zigbee2MQTT, ein Batch mit ${batch.events.length} Ereignis(sen)`);
