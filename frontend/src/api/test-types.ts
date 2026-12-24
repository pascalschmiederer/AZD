// Answers of the active tests (docs/API.md "Active tests"). The core decides
// every number, code and verdict; the page only shows them.

import type { TaskInfo } from "./types.ts";

/** One query of a test: answer time or a classified failure. */
export interface TestAnswer {
    ok: boolean;
    ms: number | null;
    radio_ms: number | null;
    /** Failure code (``no_route``, ``timeout`` ...) and coordinator status (``zstack:0xcd``). */
    code: string | null;
    status: string | null;
    at: number;
    azd_ms: number | null;
}

/** Rating by the device's profile. */
export interface TestVerdict {
    answers: number;
    failures: number;
    attempts: number;
    p50: number | null;
    p95: number | null;
    flags: string[];
    excluded: string[];
    /** Wake-up test: flags that only count there, never as "slow". */
    wake_only?: string[];
    passed: boolean | null;
    insufficient: boolean;
    failures_rated: boolean;
    limits: Record<string, number>;
    profile: { id: string | null; mode: string };
}

export interface WakeSample extends TestAnswer {
    woke_at: number | null;
    wake_wait_ms: number;
    radio_wait_ms: number;
}

/** Result of one device. */
export interface TestRow {
    ieee: string;
    attribute: string | null;
    /** ``collector_read`` (genBasic/zclVersion over the collector's read channel, answered
     *  with the request id); as fallback ``property`` (a readable value over ``/get``) or
     *  ``basic_read`` (genBasic/zclVersion over ``/set``, time from the collector); null when
     *  nothing was asked. Missing in older results. */
    query?: string | null;
    /** Not over the collector's read channel (answers matched by time and content); null
     *  when nothing was asked. Missing in older results. */
    fallback?: boolean | null;
    /** The read channel fell silent in this run; from then on the fallback was used. */
    channel_lost?: boolean;
    answers: TestAnswer[];
    answered: number;
    total: number;
    median_ms: number | null;
    max_ms: number | null;
    reason: { code: string; status: string | null } | null;
    reasons: Record<string, number>;
    /** True: not heard passively either; null: unknown. */
    offline_suspected: boolean | null;
    hints: Array<{ code: string; certainty: string }>;
    verdict: TestVerdict | null;
    samples?: WakeSample[];
}

/** Device and network test. */
export interface DevicesResult {
    kind: "devices";
    queries: number;
    devices: number;
    tested: number;
    answered: number;
    total: number;
    unanswered: number;
    always: number;
    median_ms: number | null;
    slowest_ms: number | null;
    failed: number;
    no_answer_reasons: Record<string, number>;
    rows: TestRow[];
}

export interface WakeResult {
    kind: "wake";
    device: TestRow;
    samples: number;
    answered: number;
    unanswered: number;
}

export interface E2eResult {
    kind: "e2e";
    ieee: string;
    ok: boolean;
    answer: TestAnswer;
    sections: {
        total_ms: number | null;
        radio_ms: number | null;
        radio_reason: string | null;
        z2m_mqtt_ms: number | null;
        mqtt_ms: number | null;
        mqtt_reason: string;
        azd_ms: number | null;
    };
}

export type TestResult = DevicesResult | WakeResult | E2eResult;

export interface BackgroundState {
    enabled: boolean;
    interval_s: number;
    candidates: number | null;
    /** Why no check runs now (``off``, ``settling``, ``task_active`` ...), null: checking. */
    paused: string | null;
    checks: number;
    last: ({ at: number; ieee: string } & TestAnswer) | null;
    persistent: boolean;
    /** Why the kept state file was set aside at the start, or null. */
    load_error?: string | null;
}

/** ``test/status``: what the page "Tests" shows. */
export interface TestStatus {
    instance_id: string;
    tasks: TaskInfo[];
    wake_reads: TaskInfo[];
    wake_slots: { used: number; limit: number };
    radio: { task_id: string; type: string | null; since: number | null; waiting: string[] } | null;
    last: Record<string, TaskInfo>;
    recent: TaskInfo[];
    routers: number;
    routers_offline: number;
    network_test_retry_at: number | null;
    e2e_target: string | null;
    background: BackgroundState;
    limits: {
        queries: number;
        answer_timeout_s: number;
        wake_max_s: number;
        wake_samples: number;
        wake_max_no_answer: number;
        network_lock_s: number;
    };
    /** Query way of device and network tests: ``collector`` (read channel) or ``z2m_get``
     *  (fallback over Zigbee2MQTT). */
    channel: string;
    /** The collector reports round trip times: devices without a readable value can be tested. */
    collector?: boolean;
    replay: boolean;
}

/** Answer of a start: started, or refused with a code and a time. */
export interface TestStart {
    started: boolean;
    reason: string | null;
    task: TaskInfo | null;
    retry_at: number | null;
}

/** ``test/failures``: failure codes per device in a period. */
export interface TestFailures {
    instance_id: string;
    since: number | null;
    tasks: number;
    devices: Array<{ ieee: string; codes: Array<{ code: string; status: string | null; count: number }> }>;
}

export const TEST_TYPES = ["device_test", "network_test", "wake_test", "e2e_test"] as const;

/** Protocol names of the failure codes (technical names, not translated). */
export const CODE_NAMES: Readonly<Record<string, string>> = {
    no_route: "NWK_NO_ROUTE",
    mac_no_ack: "MAC_NO_ACK",
    aps_no_ack: "APS_NO_ACK",
    transaction_expired: "MAC_TRANSACTION_EXPIRED",
    channel_access_failure: "MAC_CHANNEL_ACCESS_FAILURE",
    unsupported_attribute: "UNSUPPORTED_ATTRIBUTE",
};

export function isTestType(type: string): boolean {
    return (TEST_TYPES as readonly string[]).includes(type);
}

export function resultOf(task: TaskInfo | null | undefined): TestResult | null {
    const result = task?.result as TestResult | null | undefined;
    return result && typeof result === "object" && "kind" in result ? result : null;
}
