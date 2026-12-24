// Preloaded into a throwaway Zigbee2MQTT 2.x container (node --require) by
// scripts/sammler-installation-pruefen.sh.
//
// Was: Replaces zigbee-herdsman's adapter factory with an adapter that needs no radio:
//      it starts as "resumed", reports a coordinator and network parameters and answers
//      nothing else. Everything above it is the real Zigbee2MQTT: MQTT, bridge,
//      bridge/request/extension/save and /remove, loading external extensions.
// Warum: Zigbee2MQTT exits without a working adapter before it starts its extensions;
//      the installation of the collector must be checked against the real Zigbee2MQTT
//      code without hardware and without the user's system.

"use strict";

const path = require("node:path");

const herdsman = path.join(process.cwd(), "node_modules", "zigbee-herdsman", "dist");
const { Adapter } = require(path.join(herdsman, "adapter", "adapter.js"));

class NoRadioAdapter extends Adapter {
    async start() {
        return "resumed";
    }
    async stop() {}
    async getCoordinatorIEEE() {
        return "0x00124b00000000c0";
    }
    async getCoordinatorVersion() {
        return { type: "no-radio test adapter", meta: {} };
    }
    async getNetworkParameters() {
        return { panID: 0x1a62, extendedPanID: "0xdddddddddddddddd", channel: 11, nwkUpdateID: 0 };
    }
    async supportsBackup() {
        return false;
    }
    async backup() {
        throw new Error("no backup in the test adapter");
    }
    async reset() {}
    async permitJoin() {}
    async addInstallCode() {}
    async setTransmitPower() {}
    async sendZdo(_ieee, nwk, clusterId) {
        // Only the coordinator's own descriptors at the first start: one endpoint.
        if (clusterId === 0x0005) return [0, { nwkAddress: nwk, endpointList: [1] }];
        if (clusterId === 0x0004)
            return [
                0,
                {
                    nwkAddress: nwk,
                    length: 0,
                    endpoint: 1,
                    profileId: 0x0104,
                    deviceId: 0x0005,
                    deviceVersion: 0,
                    inClusterList: [],
                    outClusterList: [],
                },
            ];
        throw new Error("no radio in the test adapter");
    }
    async sendZclFrameToEndpoint() {
        throw new Error("no radio in the test adapter");
    }
    async sendZclFrameToGroup() {}
    async sendZclFrameToAll() {}
    async sendZclFrameInterPANToIeeeAddr() {}
    async sendZclFrameInterPANBroadcast() {
        throw new Error("no radio in the test adapter");
    }
    async setChannelInterPAN() {}
    async restoreChannelInterPAN() {}
}

Adapter.create = async (networkOptions, transportOptions, backupPath, adapterOptions) =>
    new NoRadioAdapter(networkOptions, transportOptions, backupPath, adapterOptions);
