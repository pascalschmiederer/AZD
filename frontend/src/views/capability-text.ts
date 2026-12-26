// Reasons of the capabilities: the collector and the integration report them in English;
// the panel shows them in the user's language. Unknown texts are shown as delivered.

import type { Translator } from "../i18n.ts";

const FIXED: Record<string, string> = {
    "Z-Stack byte stream": "zstack_stream",
    "Zigbee2MQTT device messages (LQI only)": "z2m_messages",
    "no source for received frames": "no_frame_source",
    "no readable Z-Stack byte stream": "no_stream",
    "no frame received yet": "no_frame_yet",
    "the firmware appends last hop and radius": "firmware_hops",
    "the firmware appends no last hop and radius": "firmware_no_hops",
    "only some frames carry last hop and radius": "some_hops",
    "Z-Stack source route indications": "zstack_route",
    "Z-Stack SYS_RESET_IND": "zstack_reset",
    "Z-Stack ZDO_TC_DEV_IND": "zstack_join",
    "ZCL transaction numbers of received frames": "zcl_sequence",
    "dropped UNPI frames": "unpi_dropped",
    "Zigbee2MQTT offers no publish event or entity lookup": "no_publish",
    "advanced.output is attribute: no device state message to time": "attribute_output",
    "report frame to published device state": "report_to_state",
    "Z-Stack AF_DATA_CONFIRM": "zstack_confirm",
    "only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)": "no_confirm",
    "the adapter's send method was not found": "no_send_method",
    "Z-Stack send attempts": "zstack_attempts",
    "only the Z-Stack adapter reports send attempts": "no_attempts",
    "the coordinator reports no RSSI per frame": "no_rssi",
    "only the EmberZNet adapter reports this": "ember_only",
    "the coordinator reports MT_CAP_ZS": "zs_yes",
    "read of genBasic zclVersion on request of the core": "read_on_request",
    "Zigbee2MQTT offers no MQTT message event or device list": "no_mqtt_event",
    "only the last frame per device, from the coordinator's device table (ZeroStack)": "zs_table_rssi",
    "the coordinator's device table cannot be read right now; it is tried again later": "zs_table_retry",
    "the coordinator does not report MT_CAP_ZS": "zs_no",
    "only a Z-Stack coordinator with herdsman's request queue can be asked": "zs_needs_zstack",
    "not checked yet; the check is started by the user": "zs_unchecked",
    "EmberZNet incoming message callback (LQI and RSSI)": "ember_frames",
    "EmberZNet lastHopRssi of every frame": "ember_rssi",
    "EmberZNet reports no last hop or radius per frame": "ember_no_hops",
    "EmberZNet route record callback": "ember_route",
    "EmberZNet sends no reset indication; serial link failures are ncp_errors": "ember_no_reset",
    "EmberZNet trust center join callback": "ember_join",
    "UNPI framing is Z-Stack only; EmberZNet reports ash_errors": "ember_no_unpi",
    "EmberZNet messageSent (SLStatus)": "ember_sent",
    "from ezspSendUnicast to its messageSent": "ember_confirm",
    "error counters of the host's ASH layer": "ember_ash",
    "ASH fatal errors and EZSP reset requests": "ember_ncp",
    "EmberZNet stack status callback": "ember_stack",
    "EmberZNet network status callback": "ember_network",
    "zigbee-herdsman's EmberAdapter has no ezsp layer": "no_ezsp",
    "zigbee-herdsman's ASH layer has no readable counters": "no_ash_counters",
    "zigbee-herdsman's EZSP and ASH layers emit no events": "no_ncp_events",
    "not installed": "not_installed",
    "zigbee-herdsman offers no adapter.transport (before 11.0.0)": "old_herdsman",
    "no Home Assistant Supervisor": "no_supervisor",
    "Supervisor data not ready yet": "supervisor_not_ready",
    "no Zigbee2MQTT add-on installed": "no_z2m_addon",
    "ZHA offers no way to observe this": "zha_never",
    "needs the extended ZHA diagnosis": "zha_extended",
    "the radio library of this coordinator does not report it": "zha_radio",
    "ZHA keeps the last frame per device; AZD reads it once a minute": "zha_last_frame",
    "not readable in this version of ZHA": "zha_unreadable",
};

const PATTERNS: Array<[RegExp, string, string[]]> = [
    [/^adapter (.+) offers no Z-Stack byte stream$/, "adapter_no_stream", ["adapter"]],
    [/^zigbee-herdsman's Ezsp has no (.+)$/, "ezsp_missing", ["name"]],
    [/^several Zigbee2MQTT add-ons \((.+)\); assignment to instances follows later$/, "several_addons", ["slugs"]],
    [
        /^Zigbee2MQTT add-on (\S+) \((.+)\) detected; the energy scan uses it once it is chosen in AZD$/,
        "addon_found",
        ["slug", "state"],
    ],
    [/^adapter (\S+)$/, "adapter", ["adapter"]],
];

/** ``reason`` in the user's language; unknown reasons as delivered. */
export function capabilityReason(i18n: Translator, reason: string): string {
    const key = FIXED[reason];
    if (key) return i18n.t(`capability.reason.${key}`);
    for (const [re, name, params] of PATTERNS) {
        const m = re.exec(reason);
        if (m)
            return i18n.t(`capability.reason.${name}`, Object.fromEntries(params.map((p, i) => [p, m[i + 1] ?? ""])));
    }
    return reason;
}

/** Reasons that only say another coordinator adapter would deliver this. */
const OTHER_ADAPTER = new Set([
    "ember_only",
    "no_attempts",
    "no_confirm",
    "adapter_no_stream",
    "ember_no_hops",
    "ember_no_reset",
    "ember_no_unpi",
    "no_ezsp",
    "zs_needs_zstack",
    "zha_radio",
]);

/** The capability is missing only because the coordinator uses another adapter. */
export function otherAdapterOnly(reason: string | null | undefined): boolean {
    if (!reason) return false;
    const key = FIXED[reason] ?? PATTERNS.find(([re]) => re.test(reason))?.[1];
    return key !== undefined && OTHER_ADAPTER.has(key);
}
