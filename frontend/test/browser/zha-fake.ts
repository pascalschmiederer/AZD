// A ZHA instance for the fake server, answered with what the real core returned for a
// made-up network (zha-antworten.json, written by scripts/zha-browserdaten.py). The times
// are moved so that the recording ends now.

import { ApiCallError, type ErrorCode, type InstanceConfig, type SystemStatus } from "../../src/api/types.ts";
import recorded from "./zha-antworten.json" with { type: "json" };

type Answers = Record<string, unknown> & { $now: number };
const RECORDED = recorded as unknown as Record<"extended" | "basic", Answers>;
/** Moments of the recording: within this span around its end (ms). */
const SPAN = 30 * 86_400_000;

/** The id of the ZHA instance in a mixed setup (the first instance of the other fakes stays). */
export const ZHA_ONLY = "11111111-1111-4111-8111-111111111111";
export const ZHA_SECOND = "33333333-3333-4333-8333-333333333333";

export class FakeZha {
    readonly mixed: boolean;
    readonly id: string;
    /** Changed by a test: ``null`` while ZHA starts, ``false`` when it is stopped. */
    online: boolean | null = true;
    private readonly data: Answers;
    private readonly query: URLSearchParams;

    constructor(query: URLSearchParams) {
        this.query = query;
        this.mixed = query.get("zha") === "mixed";
        this.id = this.mixed ? ZHA_SECOND : ZHA_ONLY;
        const source = RECORDED[query.get("zha") === "basic" ? "basic" : "extended"];
        const shift = Date.now() - source.$now;
        this.data = JSON.parse(JSON.stringify(source).replaceAll(ZHA_ONLY, this.id), (_, value) =>
            typeof value === "number" && Math.abs(value - source.$now) < SPAN ? value + shift : value,
        ) as Answers;
    }

    /** Answer for the ZHA instance; ``undefined`` when another fake is asked. */
    answer(command: string, params: Record<string, unknown>): unknown {
        // With ZHA alone also what is asked for the whole of AZD.
        if (!this.mixed && ["instance/list", "event/list", "task/list", "task/history"].includes(command))
            return this.data[command];
        if (params.instance_id !== this.id) return undefined;
        const key = params.ieee ? `${command} ${String(params.ieee)}` : command;
        const found = this.data[key];
        if (found === undefined) return undefined;
        const failure = (found as { $error?: ErrorCode } | null)?.$error;
        if (failure) throw new ApiCallError(failure, "recorded error");
        return found;
    }

    /** ``system/status`` with the ZHA instance alone or behind the others. */
    status(others: SystemStatus): SystemStatus {
        const own = structuredClone(this.data["system/status"]) as SystemStatus;
        const instance = own.instances[0];
        if (!instance?.zha) throw new Error("no ZHA instance recorded");
        instance.zha.online = this.online;
        if (this.query.get("zhaversion") === "new")
            Object.assign(instance.zha, { version: "2.9.0", version_tested: false });
        instance.zha.missing = (this.query.get("zhamissing") ?? "").split(",").filter(Boolean);
        return {
            ...others,
            generated_at: Date.now(),
            instances: this.mixed ? [...others.instances, instance] : [instance],
        };
    }

    /** The configured instance, for ``instance/list`` of a mixed setup. */
    config(): InstanceConfig {
        return (this.data["instance/list"] as InstanceConfig[])[0] as InstanceConfig;
    }
}
