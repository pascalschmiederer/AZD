// Result of the Zigbee2MQTT log command (docs/API.md "Z2M log").

export interface LogLine {
    seq: number;
    at: number;
    level: string;
    message: string;
}

export interface LogPage {
    instance_id: string;
    lines: LogLine[];
    next: number;
    first: number;
    gap: boolean;
    log_level: string | null;
}
