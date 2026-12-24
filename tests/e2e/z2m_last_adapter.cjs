// Preloaded into a throwaway Zigbee2MQTT 2.x container (node --require) by
// scripts/lastmessung.py (load of the collector).
//
// Was: Builds on tests/e2e/z2m_fake_adapter.cjs (no radio) and makes the adapter look
//      like a Z-Stack adapter whose public byte stream (`adapter.transport`) delivers
//      AF_INCOMING_MSG attribute reports at a fixed rate (AZD_LAST_RATE frames per
//      second, AZD_LAST_DEVICES source addresses, with last hop and radius). Only the
//      collector listens to that stream; zigbee-herdsman does not parse it, so the
//      measured difference with and without the collector is the collector's own cost.
// Warum: Measures the collector's extra load in Zigbee2MQTT without hardware
//      and never in the user's Zigbee2MQTT.

"use strict";

const path = require("node:path");

require("./z2m_fake_adapter.cjs");

const herdsman = path.join(process.cwd(), "node_modules", "zigbee-herdsman", "dist");
const { Adapter } = require(path.join(herdsman, "adapter", "adapter.js"));

const rate = Math.max(0, Number(process.env.AZD_LAST_RATE || "0"));
const devices = Math.max(1, Math.min(4000, Number(process.env.AZD_LAST_DEVICES || "100")));

function unpiFrame(cmd0, cmd1, data) {
    const out = Buffer.alloc(data.length + 5);
    out[0] = 0xfe;
    out[1] = data.length;
    out[2] = cmd0;
    out[3] = cmd1;
    for (let i = 0; i < data.length; i++) out[4 + i] = data[i];
    let fcs = 0;
    for (let i = 1; i < out.length - 1; i++) fcs ^= out[i];
    out[out.length - 1] = fcs;
    return out;
}

const tsn = new Map();

/** One attribute report (genBasic-like, cluster 0x0402) from `src` via `hop`. */
function report(src, hop) {
    const seq = ((tsn.get(src) ?? 0) + 1) & 0xff;
    tsn.set(src, seq);
    const payload = [0x18, seq, 0x0a, 0x00, 0x00, 0x29, seq, 0x08];
    // biome-ignore format: one line per field of the MT layout
    const body = [
        0x00, 0x00, // group id
        0x02, 0x04, // cluster 0x0402
        src & 0xff, src >> 8,
        0x01, 0x01, // source and destination endpoint
        0x00, // unicast
        80 + (src % 150), // lqi
        0x00, // security use
        0x10, 0x20, 0x30, 0x40, // radio timestamp
        seq, // transaction sequence number
        payload.length,
        ...payload,
        hop & 0xff, hop >> 8, 0x1e, // last hop, radius
    ];
    return unpiFrame(0x44, 0x81, body);
}

const inner = Adapter.create;
Adapter.create = async (...args) => {
    const base = await inner(...args);
    const Base = base.constructor;
    // The collector reads the Z-Stack byte stream only from an adapter of this name.
    class ZStackAdapter extends Base {
        #timer = null;
        async start() {
            const result = await super.start();
            if (rate > 0) {
                let next = 0;
                const perTick = rate / 20;
                let carry = 0;
                this.#timer = setInterval(() => {
                    carry += perTick;
                    while (carry >= 1) {
                        carry -= 1;
                        const src = 0x1000 + (next % devices);
                        const hop = src % 7 === 0 ? src : 0x0100 + (src % 20);
                        next++;
                        this.transport.emit("data", report(src, hop));
                    }
                }, 50);
            }
            return result;
        }
        async stop() {
            if (this.#timer !== null) clearInterval(this.#timer);
            this.#timer = null;
            await super.stop();
        }
    }
    return new ZStackAdapter(...args);
};
