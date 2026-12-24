/**
 * Reading the Z-Stack (ZNP) byte stream next to zigbee-herdsman.
 *
 * herdsman parses `AF_INCOMING_MSG` but drops what some firmwares append after the
 * ZCL payload: `macsrc` (uint16 LE, the node that handed the frame to the
 * coordinator: the last hop) and `radius` (uint8, NWK radius left on arrival). So
 * the collector cuts the raw stream into UNPI frames itself and only ever reads.
 * Its framing differs from herdsman's (`Znp.onTransportData` in 11.x) on purpose
 * where the stream is broken: herdsman drops a frame with a wrong checksum
 * together with all bytes its length field claims, this reader resumes one byte
 * after the start byte; and it rejects a length above the MT maximum (250) at
 * once. On an intact stream both see the same frames (cross-checked in the tests).
 * Derived from `UnpiReader`, `parseIncoming` and `parseSrcRtgInd` of the previous
 * project (z2m_ha_timing.js).
 */

const SOF = 0xfe;
/** Largest data length of an MT frame (herdsman's `MaxDataSize`). */
export const MAX_DATA = 250;
/** Bytes of AF_INCOMING_MSG before the ZCL payload. */
export const INCOMING_FIXED = 17;
/** macsrc (2) + radius (1) after the payload, on firmwares that send them. */
export const INCOMING_TRAILER = 3;
export const MAX_RELAYS = 32;

/** MT command ids (cmd0, cmd1) the collector reads (AREQ = 0x40 | subsystem). */
export const AF_INCOMING_MSG = [0x44, 0x81] as const;
/** AF_DATA_CONFIRM; ZeroStack's extended form (10 bytes) carries first-hop telemetry (zerostack.ts). */
export const AF_DATA_CONFIRM = [0x44, 0x80] as const;
export const ZDO_SRC_RTG_IND = [0x45, 0xc4] as const;
/** SYS_RESET_IND: reason, transportrev, productid, majorrel, minorrel, hwrev (herdsman `resetInd`). */
export const SYS_RESET_IND = [0x41, 0x80] as const;
/** ZDO_TC_DEV_IND: nwkaddr (u16), extaddr (8 bytes LE), parentaddr (u16) (herdsman `tcDeviceInd`). */
export const ZDO_TC_DEV_IND = [0x45, 0xca] as const;

/** ZCL clusters whose frames are not counted (OTA, Green Power). */
export const OTA_CLUSTER = 0x0019;
export const GP_CLUSTER = 0x0021;
/**
 * Global (foundation) commands that ANSWER something: their TSN is the requester's.
 * (0x05, write without response, is a request and is not in the list.)
 */
const RESPONSE_COMMANDS = new Set([0x01, 0x04, 0x07, 0x09, 0x0b, 0x0d, 0x10, 0x12, 0x14, 0x16]);

export type FrameHandler = (cmd0: number, cmd1: number, data: Uint8Array) => void;

/**
 * Cuts chunks into UNPI frames (`0xFE, length, cmd0, cmd1, data[length], fcs`).
 * Bytes before a start byte are skipped. A frame with a wrong checksum or a length
 * above MAX_DATA is dropped, and scanning resumes one byte after its start byte, so
 * a false start byte cannot swallow a real frame. It can delay one, though: a false
 * start byte with a plausible length makes the reader wait for that many bytes
 * before the checksum shows the mistake; the frames behind it are then read late
 * (and carry the later receipt time), never lost. What is kept between chunks is a
 * copy shorter than one frame (at most 254 bytes): memory stays bounded however
 * broken the stream is. Chunks are never modified; `data` is only valid during the
 * handler call.
 */
export class UnpiReader {
    #carry: Uint8Array = new Uint8Array(0);
    /** Frame candidates dropped for a wrong checksum (one broken spot can add several). */
    fcsErrors = 0;
    /** Frame candidates dropped for a length above MAX_DATA. */
    lengthErrors = 0;
    readonly #onFrame: FrameHandler;
    readonly #onError: (error: unknown) => void;

    constructor(onFrame: FrameHandler, onError: (error: unknown) => void) {
        this.#onFrame = onFrame;
        this.#onError = onError;
    }

    /** Bytes held back for the next chunk. */
    get pending(): number {
        return this.#carry.length;
    }

    push(chunk: unknown): void {
        if (!(chunk instanceof Uint8Array) || chunk.length === 0) return;
        const buf = this.#carry.length === 0 ? chunk : concat(this.#carry, chunk);
        const end = buf.length;
        let pos = 0;
        while (pos < end) {
            if (buf[pos] !== SOF) {
                const sof = buf.indexOf(SOF, pos);
                if (sof < 0) {
                    pos = end;
                    break;
                }
                pos = sof;
            }
            if (end - pos < 5) break; // start, length, cmd0, cmd1, checksum
            const length = buf[pos + 1] as number;
            if (length > MAX_DATA) {
                this.lengthErrors++;
                pos += 1;
                continue;
            }
            const total = length + 5;
            if (end - pos < total) break;
            let fcs = 0;
            for (let i = pos + 1; i < pos + total - 1; i++) fcs ^= buf[i] as number;
            if (fcs !== buf[pos + total - 1]) {
                this.fcsErrors++;
                pos += 1;
                continue;
            }
            try {
                this.#onFrame(buf[pos + 2] as number, buf[pos + 3] as number, buf.subarray(pos + 4, pos + 4 + length));
            } catch (error) {
                this.#onError(error);
            }
            pos += total;
        }
        this.#carry = pos >= end ? new Uint8Array(0) : buf.slice(pos);
    }
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
}

const u16 = (d: Uint8Array, i: number): number => (d[i] as number) | ((d[i + 1] as number) << 8);

export interface Incoming {
    groupId: number;
    clusterId: number;
    srcAddr: number;
    srcEndpoint: number;
    wasBroadcast: boolean;
    linkQuality: number;
    /** Bytes after the ZCL payload. */
    trailing: number;
    /** Last hop, or null when the firmware sends no trailer. */
    macSrc: number | null;
    /** NWK radius left on arrival, or null when the firmware sends no trailer. */
    radius: number | null;
    /** ZCL header of the payload, or null when it is too short. */
    zcl: ZclHeader | null;
}

export interface ZclHeader {
    /** Frame type: 0 global, 1 cluster specific. */
    type: number;
    tsn: number;
    command: number;
}

/** The ZCL header of a payload (frame control, optional manufacturer code, TSN, command). */
export function zclHeader(payload: Uint8Array): ZclHeader | null {
    if (payload.length < 3) return null;
    const control = payload[0] as number;
    const at = control & 0x04 ? 3 : 1; // a manufacturer code sits before the TSN
    if (payload.length < at + 2) return null;
    return { type: control & 0x03, tsn: payload[at] as number, command: payload[at + 1] as number };
}

/**
 * Whether a frame is one the device originated itself and that counts for report
 * numbering: unicast, no group, not Green Power, ZCL frame type 0 or 1 and no global
 * response command (those carry the requester's TSN). An answer to one of our own
 * cluster-specific requests also carries our TSN; the caller checks that.
 */
export function countable(p: Incoming): boolean {
    if (p.wasBroadcast || p.groupId !== 0 || p.clusterId === GP_CLUSTER || p.zcl === null) return false;
    if (p.zcl.type > 1) return false;
    return !(p.zcl.type === 0 && RESPONSE_COMMANDS.has(p.zcl.command));
}

/** Whether Zigbee2MQTT normally publishes a state for this frame: an attribute report or a cluster command. */
export function isReportFrame(p: Incoming): boolean {
    if (p.clusterId === OTA_CLUSTER || p.clusterId === GP_CLUSTER || p.zcl === null) return false;
    if (p.zcl.type === 0) return p.zcl.command === 0x0a;
    return p.zcl.type === 1;
}

/** An AF_INCOMING_MSG body, or null when it is malformed. */
export function parseIncoming(d: Uint8Array): Incoming | null {
    if (d.length < INCOMING_FIXED) return null;
    const end = INCOMING_FIXED + (d[16] as number);
    if (end > d.length) return null;
    const trailing = d.length - end;
    const withTrailer = trailing === INCOMING_TRAILER;
    return {
        groupId: u16(d, 0),
        clusterId: u16(d, 2),
        srcAddr: u16(d, 4),
        srcEndpoint: d[6] as number,
        wasBroadcast: d[8] !== 0,
        linkQuality: d[9] as number,
        trailing,
        macSrc: withTrailer ? u16(d, end) : null,
        radius: withTrailer ? (d[end + 2] as number) : null,
        zcl: zclHeader(d.subarray(INCOMING_FIXED, end)),
    };
}

export interface SourceRoute {
    /** The device whose route this is. */
    srcAddr: number;
    /** Relays, nearest to the device first, at most MAX_RELAYS. */
    relays: number[];
}

/** A ZDO_SRC_RTG_IND (route record) body, or null when it is malformed. */
export function parseSrcRtgInd(d: Uint8Array): SourceRoute | null {
    if (d.length < 3) return null;
    const count = d[2] as number;
    if (d.length < 3 + 2 * count) return null;
    const relays: number[] = [];
    for (let i = 0; i < Math.min(count, MAX_RELAYS); i++) relays.push(u16(d, 3 + 2 * i));
    return { srcAddr: u16(d, 0), relays };
}

export interface ResetInd {
    reason: number;
    transportRev: number | null;
    productId: number | null;
    majorRel: number | null;
    minorRel: number | null;
    hwRev: number | null;
}

/** A SYS_RESET_IND body, or null when it is empty. Bytes after the reason are optional. */
export function parseResetInd(d: Uint8Array): ResetInd | null {
    if (d.length < 1) return null;
    const at = (i: number): number | null => (d.length > i ? (d[i] as number) : null);
    return {
        reason: d[0] as number,
        transportRev: at(1),
        productId: at(2),
        majorRel: at(3),
        minorRel: at(4),
        hwRev: at(5),
    };
}

export interface TcDeviceInd {
    nwk: number;
    /** IEEE address in contract form (`0x` + 16 lower-case hex digits). */
    ieee: string;
    parent: number;
}

/** A ZDO_TC_DEV_IND body, or null when it is too short. The IEEE address is little-endian on the wire. */
export function parseTcDeviceInd(d: Uint8Array): TcDeviceInd | null {
    if (d.length < 12) return null;
    let ieee = "0x";
    for (let i = 9; i >= 2; i--) ieee += (d[i] as number).toString(16).padStart(2, "0");
    return { nwk: u16(d, 0), ieee, parent: u16(d, 10) };
}

/** Build one UNPI frame (tests and the end-to-end harness). */
export function unpiFrame(cmd0: number, cmd1: number, data: ArrayLike<number>): Uint8Array {
    const out = new Uint8Array(data.length + 5);
    out[0] = SOF;
    out[1] = data.length;
    out[2] = cmd0;
    out[3] = cmd1;
    out.set(Array.from(data), 4);
    let fcs = 0;
    for (let i = 1; i < out.length - 1; i++) fcs ^= out[i] as number;
    out[out.length - 1] = fcs;
    return out;
}
