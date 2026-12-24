// Fake Zigbee2MQTT log command of the core for the browser tests. Behaves like
// azd_core/z2m_log.py: a buffer of the last lines with a cursor.

import { ApiCallError } from "../../src/api/types.ts";

export const LOG_COMMANDS = new Set(["log/list"]);

interface Line {
    seq: number;
    at: number;
    level: string;
    message: string;
}

export class FakeLog {
    lines: Line[] = [];
    seq = 0;
    logLevel = "info";

    /** Test control: a log line from Zigbee2MQTT. */
    add(level: string, message: string): void {
        this.seq += 1;
        this.lines.push({ seq: this.seq, at: Date.now(), level, message });
        if (this.lines.length > 1000) this.lines.splice(0, this.lines.length - 1000);
    }

    answer(command: string, params: Record<string, unknown>): unknown {
        if (command !== "log/list") throw new ApiCallError("unknown_command", command);
        const after = typeof params.after === "number" ? params.after : 0;
        const lines = this.lines.filter((l) => l.seq > after);
        return {
            instance_id: params.instance_id,
            lines: lines.slice(-1000),
            next: this.seq,
            first: this.lines[0]?.seq ?? this.seq + 1,
            gap: false,
            log_level: this.logLevel,
        };
    }
}
