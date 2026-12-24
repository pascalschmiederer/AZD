/**
 * The few parts of Zigbee2MQTT and zigbee-herdsman the collector touches, typed
 * narrowly on purpose: everything is feature-detected at runtime, so these types
 * describe what we hope for, never what we rely on. Checked against Zigbee2MQTT
 * 2.14 and zigbee-herdsman 11.
 */

import type { DiagnosticsAdapter } from "./diagnostics.ts";

export interface Logger {
    info(message: string): void;
    warning(message: string): void;
    debug?(message: string): void;
}

export interface ZhDevice {
    ieeeAddr?: unknown;
    networkAddress?: unknown;
    type?: unknown;
    endpoints?: unknown;
}

export interface Z2mDevice {
    ieeeAddr?: unknown;
    zh?: ZhDevice;
}

export interface Zigbee {
    devicesIterator(): Iterable<Z2mDevice>;
    /** Zigbee2MQTT: device or group by friendly name; only used to map a state topic to an IEEE address. */
    resolveEntity?(key: string): unknown;
}

export interface MqttPublishOptions {
    clientOptions?: { retain?: boolean; qos?: 0 | 1 | 2 };
    skipLog?: boolean;
    /** Zigbee2MQTT 2.x: `isEntityState` keeps the message away from frontend clients. */
    meta?: { isEntityState?: boolean };
}

export interface Mqtt {
    publish(topic: string, payload: string, options?: MqttPublishOptions): Promise<void>;
    isConnected?(): boolean;
}

export type Listener<T> = (data: T) => void;

export interface EventBus {
    onDeviceAnnounce?(key: object, callback: Listener<{ device?: Z2mDevice }>): void;
    onDeviceNetworkAddressChanged?(key: object, callback: Listener<{ device?: Z2mDevice }>): void;
    onDeviceJoined?(key: object, callback: Listener<{ device?: Z2mDevice }>): void;
    onDeviceInterview?(key: object, callback: Listener<{ device?: Z2mDevice; status?: unknown }>): void;
    onDeviceMessage?(
        key: object,
        callback: Listener<{ device?: Z2mDevice; linkquality?: unknown; groupID?: unknown }>,
    ): void;
    /** Every publish of Zigbee2MQTT; the collector reads topic and options only, never the payload. */
    onMQTTMessagePublished?(
        key: object,
        callback: Listener<{ topic?: unknown; options?: { meta?: { isEntityState?: unknown } } }>,
    ): void;
    /** Every MQTT message below the base topic; the collector only reads `bridge/azd/config`. */
    onMQTTMessage?(key: object, callback: Listener<{ topic?: unknown; message?: unknown }>): void;
    removeListeners(key: object): void;
}

export interface Settings {
    get(): { mqtt: { base_topic: string } };
}

/** Test seams; Zigbee2MQTT passes ten constructor arguments, so this is undefined in production. */
export interface CollectorOptions {
    /** Wall clock, UTC ms. */
    wall?: () => number;
    /** Monotonic clock, ms. */
    now?: () => number;
    setTimeout?: (fn: () => void, ms: number) => unknown;
    clearTimeout?: (timer: unknown) => void;
    randomId?: () => string;
    batchIntervalMs?: number;
    heartbeatMs?: number;
    /** Coordinator diagnostics adapters instead of coordinators.ts (fault injection in tests). */
    diagnostics?: readonly DiagnosticsAdapter[];
}
