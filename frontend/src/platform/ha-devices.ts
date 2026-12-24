// Link from a Zigbee device to its HA device page. HA registers Z2M
// devices with the identifier ("mqtt", "zigbee2mqtt_<ieee>"); only the HA adapter and
// the Lovelace card read `hass.devices`.

export interface HaDeviceEntry {
    id: string;
    identifiers?: Array<[string, string]>;
}

export type HaDevices = Record<string, HaDeviceEntry> | undefined;

const cache = new WeakMap<object, Map<string, string>>();

/** Path of the HA device page of ``ieee`` (``null``: HA does not know the device). */
export function haDeviceLink(devices: HaDevices, ieee: string): string | null {
    if (!devices) return null;
    let index = cache.get(devices);
    if (!index) {
        index = new Map();
        for (const entry of Object.values(devices)) {
            for (const [domain, id] of entry.identifiers ?? []) {
                if (domain === "mqtt" && id.startsWith("zigbee2mqtt_"))
                    index.set(id.slice("zigbee2mqtt_".length).toLowerCase(), entry.id);
            }
        }
        cache.set(devices, index);
    }
    const id = index.get(ieee.toLowerCase());
    return id ? `/config/devices/device/${encodeURIComponent(id)}` : null;
}
