// Coordinator firmware of the fake server: firmware/history and firmware/compare in the
// layout of the core (docs/API.md "Firmware comparison"). The first instance changed its
// firmware once, inside the 24-hour chart of the metrics fake; ?firmware=none has no
// change, ?firmware=event also lists the event "firmware_changed". Invented values only.

import type { CompareFigure, CompareSide, FirmwareCompare, FirmwareHistory } from "../../src/api/firmware-types.ts";
import type { DiagnosticEventInfo } from "../../src/api/types.ts";
import { ApiCallError } from "../../src/api/types.ts";
import { HOME } from "./fixtures.ts";

export const FIRMWARE_COMMANDS = new Set(["firmware/history", "firmware/compare"]);
/** Time of the change: inside the last 24 h of the metrics fake (its "now" is 18:30). */
export const FIRMWARE_CHANGE_AT = Date.UTC(2026, 11, 22, 12, 0);

const OLD = { type: "zStack3x0", revision: "20250101", release: "1.0.4" };
const NEW = { type: "zStack3x0", revision: "20261218", release: "1.0.5" };

function side(value: number | null, state: CompareSide["state"] = "ok", count: number | null = null): CompareSide {
    return { state, reason: state === "ok" ? null : "fake", value: state === "ok" ? value : null, n: 120, count };
}

function figure(
    key: string,
    unit: CompareFigure["unit"],
    before: CompareSide,
    after: CompareSide,
    verdict: CompareFigure["verdict"],
): CompareFigure {
    const both = before.value !== null && after.value !== null;
    const diff = both ? (after.value as number) - (before.value as number) : null;
    const pct = both && before.value ? Math.round((1000 * (diff as number)) / (before.value as number)) / 10 : null;
    return { key, unit, better: "lower", before, after, diff, diff_pct: pct, verdict };
}

export class FakeFirmware {
    readonly mode: string;
    /** Parameters of every firmware/compare, to check the chosen periods. */
    readonly asked: Array<Record<string, unknown>> = [];

    constructor(mode: string | null) {
        this.mode = mode ?? "";
    }

    answer(command: string, params: Record<string, unknown>): FirmwareHistory | FirmwareCompare {
        const id = String(params.instance_id ?? "");
        if (command === "firmware/history") {
            const changed = id === HOME && this.mode !== "none";
            return {
                instance_id: id,
                current: changed ? NEW : OLD,
                since: changed ? FIRMWARE_CHANGE_AT : FIRMWARE_CHANGE_AT - 30 * 86_400_000,
                changes: changed ? [{ at: FIRMWARE_CHANGE_AT, from: OLD, to: NEW, event_id: "fw-1" }] : [],
            };
        }
        if (command === "firmware/compare") return this.compare(id, params);
        throw new ApiCallError("unknown_command", command);
    }

    private compare(id: string, params: Record<string, unknown>): FirmwareCompare {
        this.asked.push(params);
        const span = Number(params.span_ms);
        const beforeFrom = Number(params.before_from);
        const afterFrom = Number(params.after_from);
        const figures = [
            figure("response_median", "ms", side(84), side(41), "better"),
            figure("response_p95", "ms", side(420), side(455), "unchanged"),
            figure("unanswered_share", "%", side(2.4), side(5.1), "worse"),
            figure("retries_per_request", "per_request", side(0.31), side(0.12), "better"),
            figure("mac_retry_share", "%", side(null, "not_available"), side(null, "not_available"), "not_available"),
            figure("report_loss_share", "%", side(0.8), side(null, "insufficient_data"), "insufficient_data"),
            figure("noack_share", "%", side(null, "not_available"), side(null, "not_available"), "not_available"),
            figure("rejoins_per_day", "per_day", side(1, "ok", 1), side(0, "ok", 0), "insufficient_data"),
            figure("route_changes_per_day", "per_day", side(14, "ok", 14), side(6, "ok", 6), "better"),
            figure("disturbances_per_day", "per_day", side(0, "ok", 0), side(0, "ok", 0), "unchanged"),
        ];
        const counts = { better: 0, worse: 0, unchanged: 0, insufficient_data: 0, not_available: 0 };
        for (const f of figures) counts[f.verdict] += 1;
        const period = (from: number, coverage: number) => ({
            from,
            to: from + span,
            until: from + span,
            coverage_pct: coverage,
            recorded_ms: Math.round((span * coverage) / 100),
            complete: coverage === 100,
            gaps: coverage === 100 ? 0 : 1,
        });
        return {
            instance_id: id,
            span_ms: span,
            at: afterFrom + span,
            change:
                id === HOME && this.mode !== "none"
                    ? { at: FIRMWARE_CHANGE_AT, from: OLD, to: NEW, event_id: "fw-1" }
                    : null,
            before: period(beforeFrom, 100),
            after: period(afterFrom, 92.5),
            limits: { min_coverage_pct: 50, min_requests: 30, min_sent: 100, min_events: 5, threshold_pct: 10 },
            figures,
            counts,
        };
    }

    /** The event of the change in front of the event page (?firmware=event). */
    events(
        page: { events: DiagnosticEventInfo[]; next_cursor: string | null },
        params: Record<string, unknown>,
    ): { events: DiagnosticEventInfo[]; next_cursor: string | null } {
        const type = typeof params.type === "string" ? params.type : "";
        if (this.mode !== "event" || (type && type !== "firmware_changed")) return page;
        const event: DiagnosticEventInfo = {
            id: "fw-1",
            instance_id: HOME,
            type: "firmware_changed",
            at: Date.now() - 10 * 60_000,
            certainty: "observed",
            summary: "Coordinator firmware changed from 1.0.4 (20250101) to 1.0.5 (20261218).",
            devices: [],
            details: {
                from_type: OLD.type,
                from_revision: OLD.revision,
                from_release: OLD.release,
                to_type: NEW.type,
                to_revision: NEW.revision,
                to_release: NEW.release,
            },
            correlation_id: null,
        };
        return { ...page, events: [event, ...page.events] };
    }
}
