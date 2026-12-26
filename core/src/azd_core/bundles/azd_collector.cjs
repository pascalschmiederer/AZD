"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  CONFIG_TOPIC: () => CONFIG_TOPIC,
  EVENTS_TOPIC: () => EVENTS_TOPIC,
  REQUEST_TOPIC: () => REQUEST_TOPIC,
  RESPONSE_TOPIC: () => RESPONSE_TOPIC,
  dataRequestFailure: () => dataRequestFailure,
  default: () => AzdCollector,
  srspStatus: () => srspStatus
});
module.exports = __toCommonJS(index_exports);
var import_node_crypto = require("node:crypto");
var import_node_perf_hooks = require("node:perf_hooks");

// src/batcher.ts
var BATCH_EVENTS = 500;
var MAX_EVENTS = 1e4;
var BATCH_INTERVAL_MS = 5e3;
var HEARTBEAT_MS = 6e4;
var Batcher = class {
  static {
    __name(this, "Batcher");
  }
  #o;
  #queue = [];
  #seq = 0;
  #dropped = 0;
  #timer = null;
  #busy = null;
  #lastSentAt;
  #closed = false;
  constructor(options) {
    this.#o = {
      intervalMs: BATCH_INTERVAL_MS,
      heartbeatMs: HEARTBEAT_MS,
      batchEvents: BATCH_EVENTS,
      maxEvents: MAX_EVENTS,
      ...options
    };
    this.#lastSentAt = this.#o.wall();
  }
  get queued() {
    return this.#queue.length;
  }
  get seq() {
    return this.#seq;
  }
  get dropped() {
    return this.#dropped;
  }
  start() {
    this.#closed = false;
    this.#arm(this.#o.intervalMs);
  }
  add(event) {
    if (this.#closed) return;
    if (this.#queue.length >= this.#o.maxEvents) {
      this.#dropped++;
      return;
    }
    this.#queue.push(event);
    if (this.#queue.length === this.#o.batchEvents) this.#arm(0);
  }
  /** Send everything that is queued (bounded by what MQTT accepts). */
  flush() {
    this.#busy ??= this.#drain().finally(() => {
      this.#busy = null;
    });
    return this.#busy;
  }
  /** Stop the timer; a last flush is up to the caller. */
  close() {
    this.#closed = true;
    if (this.#timer !== null) this.#o.clearTimeout(this.#timer);
    this.#timer = null;
  }
  #arm(ms2) {
    if (this.#closed) return;
    if (this.#timer !== null) this.#o.clearTimeout(this.#timer);
    this.#timer = this.#o.setTimeout(() => {
      this.#timer = null;
      void this.#tick();
    }, ms2);
    this.#timer?.unref?.();
  }
  async #tick() {
    try {
      await this.flush();
    } catch (error) {
      this.#o.onError(error);
    }
    this.#arm(this.#o.intervalMs);
  }
  async #drain() {
    try {
      this.#o.beforeDrain?.();
    } catch (error) {
      this.#o.onError(error);
    }
    let heartbeat = this.#queue.length === 0 && this.#o.wall() - this.#lastSentAt >= this.#o.heartbeatMs;
    while (this.#queue.length > 0 || this.#dropped > 0 || heartbeat) {
      heartbeat = false;
      const events = this.#queue.slice(0, this.#o.batchEvents);
      const dropped = this.#dropped;
      const sentAt = this.#o.wall();
      const payload = JSON.stringify({
        schema: "azd.collector.batch",
        version: 1,
        collector: { id: this.#o.collectorId, version: this.#o.collectorVersion },
        seq: this.#seq,
        sent_at: sentAt,
        dropped,
        events
      });
      let sent = false;
      try {
        sent = await this.#o.send(payload);
      } catch (error) {
        this.#o.onError(error);
      }
      if (!sent) return;
      this.#seq++;
      this.#dropped -= dropped;
      this.#queue.splice(0, events.length);
      this.#lastSentAt = sentAt;
    }
  }
};

// src/classify.ts
function classifyError(error) {
  const message = error?.message;
  const text = `${message ?? error ?? ""}`;
  if (/Inter-PAN mode/i.test(text)) return null;
  if (/NWK_NO_ROUTE|NO_ROUTE/i.test(text)) return "no_route";
  if (/MAC_NO_ACK/i.test(text)) return "no_ack";
  if (/MAC_TRANSACTION_EXPIRED|TRANSACTION_EXPIRED/i.test(text)) return "expired";
  if (/BUFFER_FULL|MAC_NO_RESOURCES|MAC_CHANNEL_ACCESS_FAILURE|CHANNEL_ACCESS_FAILURE/i.test(text)) return "busy";
  if (/^Timeout|'TIMEOUT'|\btimed? ?out\b/i.test(text) || error?.code === "TIMEOUT") {
    return "timeout";
  }
  return "other";
}
__name(classifyError, "classifyError");

// src/events.ts
var IEEE = /^0x[0-9a-f]{16}$/;
function ieeeOf(value) {
  if (typeof value !== "string") return null;
  const lower = value.toLowerCase();
  return IEEE.test(lower) ? lower : null;
}
__name(ieeeOf, "ieeeOf");
function nwkOf(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 65535 ? value : null;
}
__name(nwkOf, "nwkOf");
function intIn(value, min, max) {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;
}
__name(intIn, "intIn");
function ms(value) {
  return Math.max(0, Math.round(value * 10) / 10);
}
__name(ms, "ms");

// src/hooks.ts
function installWatch(target, name, watch, onError) {
  try {
    const record = target;
    const original = record[name];
    if (typeof original !== "function") return null;
    const hook = {
      target,
      name,
      wrapper: /* @__PURE__ */ __name(() => void 0, "wrapper"),
      desc: Object.getOwnPropertyDescriptor(target, name),
      active: true
    };
    hook.wrapper = function(...args) {
      if (!hook.active) return original.apply(this, args);
      let state = null;
      try {
        state = watch.before(args);
      } catch (error) {
        onError(error);
      }
      let result;
      try {
        result = original.apply(this, args);
      } catch (error) {
        settle(watch, state, void 0, error, true, onError);
        throw error;
      }
      try {
        if (isThenable(result)) {
          result.then(
            (value) => settle(watch, state, value, void 0, false, onError),
            (error) => settle(watch, state, void 0, error, true, onError)
          );
        } else {
          settle(watch, state, result, void 0, false, onError);
        }
      } catch (error) {
        onError(error);
      }
      return result;
    };
    Object.defineProperty(target, name, {
      value: hook.wrapper,
      writable: true,
      configurable: true,
      enumerable: hook.desc?.enumerable === true
    });
    return hook;
  } catch (error) {
    onError(error);
    return null;
  }
}
__name(installWatch, "installWatch");
function settle(watch, state, value, error, failed, onError) {
  try {
    watch.after(state, value, error, failed);
  } catch (e) {
    onError(e);
  }
}
__name(settle, "settle");
function isThenable(value) {
  return value !== null && typeof value === "object" && typeof value.then === "function";
}
__name(isThenable, "isThenable");
function restore(hook, onError) {
  hook.active = false;
  try {
    const record = hook.target;
    if (record[hook.name] === hook.wrapper) {
      if (hook.desc) Object.defineProperty(hook.target, hook.name, hook.desc);
      else delete record[hook.name];
    }
  } catch (error) {
    onError(error);
  }
}
__name(restore, "restore");

// src/unpi.ts
var SOF = 254;
var MAX_DATA = 250;
var INCOMING_FIXED = 17;
var INCOMING_TRAILER = 3;
var MAX_RELAYS = 32;
var AF_INCOMING_MSG = [68, 129];
var AF_DATA_CONFIRM = [68, 128];
var ZDO_SRC_RTG_IND = [69, 196];
var SYS_RESET_IND = [65, 128];
var ZDO_TC_DEV_IND = [69, 202];
var OTA_CLUSTER = 25;
var GP_CLUSTER = 33;
var RESPONSE_COMMANDS = /* @__PURE__ */ new Set([1, 4, 7, 9, 11, 13, 16, 18, 20, 22]);
var UnpiReader = class {
  static {
    __name(this, "UnpiReader");
  }
  #carry = new Uint8Array(0);
  /** Frame candidates dropped for a wrong checksum (one broken spot can add several). */
  fcsErrors = 0;
  /** Frame candidates dropped for a length above MAX_DATA. */
  lengthErrors = 0;
  #onFrame;
  #onError;
  constructor(onFrame, onError) {
    this.#onFrame = onFrame;
    this.#onError = onError;
  }
  /** Bytes held back for the next chunk. */
  get pending() {
    return this.#carry.length;
  }
  push(chunk) {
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
      if (end - pos < 5) break;
      const length = buf[pos + 1];
      if (length > MAX_DATA) {
        this.lengthErrors++;
        pos += 1;
        continue;
      }
      const total = length + 5;
      if (end - pos < total) break;
      let fcs = 0;
      for (let i = pos + 1; i < pos + total - 1; i++) fcs ^= buf[i];
      if (fcs !== buf[pos + total - 1]) {
        this.fcsErrors++;
        pos += 1;
        continue;
      }
      try {
        this.#onFrame(buf[pos + 2], buf[pos + 3], buf.subarray(pos + 4, pos + 4 + length));
      } catch (error) {
        this.#onError(error);
      }
      pos += total;
    }
    this.#carry = pos >= end ? new Uint8Array(0) : buf.slice(pos);
  }
};
function concat(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}
__name(concat, "concat");
var u16 = /* @__PURE__ */ __name((d, i) => d[i] | d[i + 1] << 8, "u16");
function zclHeader(payload) {
  if (payload.length < 3) return null;
  const control = payload[0];
  const at = control & 4 ? 3 : 1;
  if (payload.length < at + 2) return null;
  return { type: control & 3, tsn: payload[at], command: payload[at + 1] };
}
__name(zclHeader, "zclHeader");
function countable(p) {
  if (p.wasBroadcast || p.groupId !== 0 || p.clusterId === GP_CLUSTER || p.zcl === null) return false;
  if (p.zcl.type > 1) return false;
  return !(p.zcl.type === 0 && RESPONSE_COMMANDS.has(p.zcl.command));
}
__name(countable, "countable");
function isReportFrame(p) {
  if (p.clusterId === OTA_CLUSTER || p.clusterId === GP_CLUSTER || p.zcl === null) return false;
  if (p.zcl.type === 0) return p.zcl.command === 10;
  return p.zcl.type === 1;
}
__name(isReportFrame, "isReportFrame");
function parseIncoming(d) {
  if (d.length < INCOMING_FIXED) return null;
  const end = INCOMING_FIXED + d[16];
  if (end > d.length) return null;
  const trailing = d.length - end;
  const withTrailer = trailing === INCOMING_TRAILER;
  return {
    groupId: u16(d, 0),
    clusterId: u16(d, 2),
    srcAddr: u16(d, 4),
    srcEndpoint: d[6],
    wasBroadcast: d[8] !== 0,
    linkQuality: d[9],
    trailing,
    macSrc: withTrailer ? u16(d, end) : null,
    radius: withTrailer ? d[end + 2] : null,
    zcl: zclHeader(d.subarray(INCOMING_FIXED, end))
  };
}
__name(parseIncoming, "parseIncoming");
function parseSrcRtgInd(d) {
  if (d.length < 3) return null;
  const count = d[2];
  if (d.length < 3 + 2 * count) return null;
  const relays = [];
  for (let i = 0; i < Math.min(count, MAX_RELAYS); i++) relays.push(u16(d, 3 + 2 * i));
  return { srcAddr: u16(d, 0), relays };
}
__name(parseSrcRtgInd, "parseSrcRtgInd");
function parseResetInd(d) {
  if (d.length < 1) return null;
  const at = /* @__PURE__ */ __name((i) => d.length > i ? d[i] : null, "at");
  return {
    reason: d[0],
    transportRev: at(1),
    productId: at(2),
    majorRel: at(3),
    minorRel: at(4),
    hwRev: at(5)
  };
}
__name(parseResetInd, "parseResetInd");
function parseTcDeviceInd(d) {
  if (d.length < 12) return null;
  let ieee = "0x";
  for (let i = 9; i >= 2; i--) ieee += d[i].toString(16).padStart(2, "0");
  return { nwk: u16(d, 0), ieee, parent: u16(d, 10) };
}
__name(parseTcDeviceInd, "parseTcDeviceInd");
function unpiFrame(cmd0, cmd1, data) {
  const out = new Uint8Array(data.length + 5);
  out[0] = SOF;
  out[1] = data.length;
  out[2] = cmd0;
  out[3] = cmd1;
  out.set(Array.from(data), 4);
  let fcs = 0;
  for (let i = 1; i < out.length - 1; i++) fcs ^= out[i];
  out[out.length - 1] = fcs;
  return out;
}
__name(unpiFrame, "unpiFrame");

// src/ember.ts
var ASH_ERROR_COUNTERS = [
  "rxCrcErrors",
  "rxCommErrors",
  "rxTooShort",
  "rxTooLong",
  "rxBadControl",
  "rxBadLength",
  "rxBadAckNumber",
  "rxNoBuffer",
  "rxDuplicates",
  "rxOutOfSequence",
  "rxAckTimeouts",
  "rxCancelled",
  "txCancelled",
  "rxNakFrames",
  "txNakFrames",
  "rxReDataFrames",
  "txReDataFrames"
];
var INCOMING_BROADCAST = 4;
var INCOMING_MULTICAST_LOOPBACK = 3;
var INCOMING_BROADCAST_LOOPBACK = 5;
var OUTGOING_DIRECT = 0;
var DEVICE_LEFT = 2;
var DENY_JOIN = 2;
var ZDO_PROFILE = 0;
var SEND_TTL_MS = 6e4;
var SEND_MAX = 256;
var NCP_SAME_INCIDENT_MS = 1e3;
var SL_STATUS_MAX = 4294967295;
function isEmitter(value) {
  const e = value;
  return e !== null && typeof e === "object" && typeof e.on === "function" && (typeof e.removeListener === "function" || typeof e.off === "function");
}
__name(isEmitter, "isEmitter");
function unlisten(emitter, event, listener) {
  if (typeof emitter.removeListener === "function") emitter.removeListener(event, listener);
  else emitter.off?.(event, listener);
}
__name(unlisten, "unlisten");
function object(value) {
  return value !== null && typeof value === "object" ? value : null;
}
__name(object, "object");
var EmberTap = class {
  static {
    __name(this, "EmberTap");
  }
  #adapter;
  #sink;
  #hooks = [];
  #listeners = [];
  /** What works, and why not where it does not. */
  #on = /* @__PURE__ */ new Set();
  #why = /* @__PURE__ */ new Map();
  #sends = /* @__PURE__ */ new Map();
  #ashCounters = null;
  #ashLast = /* @__PURE__ */ new Map();
  #ashPending = /* @__PURE__ */ new Map();
  #lastAshFatal = null;
  constructor(adapter, sink) {
    this.#adapter = adapter;
    this.#sink = sink;
  }
  install() {
    const ezsp = object(this.#adapter.ezsp);
    if (ezsp === null) {
      const reason = "zigbee-herdsman's EmberAdapter has no ezsp layer";
      for (const f of [
        "frames",
        "route_records",
        "send_status",
        "confirm_time",
        "join_parent",
        "stack_status",
        "network_status",
        "ash_errors",
        "ncp_errors"
      ])
        this.#why.set(f, reason);
      return;
    }
    const onError = /* @__PURE__ */ __name((error) => this.#sink.fault(error), "onError");
    const watch = /* @__PURE__ */ __name((feature, name, before) => {
      const hook = installWatch(
        ezsp,
        name,
        {
          before: /* @__PURE__ */ __name((args) => {
            before(args);
            return null;
          }, "before"),
          after: /* @__PURE__ */ __name(() => void 0, "after")
        },
        onError
      );
      if (hook === null) {
        this.#why.set(feature, `zigbee-herdsman's Ezsp has no ${name}`);
        return false;
      }
      this.#hooks.push(hook);
      this.#on.add(feature);
      return true;
    }, "watch");
    watch("route_records", "ezspIncomingRouteRecordHandler", (a) => this.#routeRecord(a));
    watch("frames", "ezspIncomingMessageHandler", (a) => this.#incoming(a));
    if (watch("send_status", "ezspMessageSentHandler", (a) => this.#messageSent(a)))
      watch("confirm_time", "ezspSendUnicast", (a) => this.#sendUnicast(a));
    else this.#why.set("confirm_time", this.#why.get("send_status") ?? "");
    watch("stack_status", "ezspStackStatusHandler", (a) => this.#stackStatus(a));
    watch("network_status", "ezspIncomingNetworkStatusHandler", (a) => this.#networkStatus(a));
    watch("join_parent", "ezspTrustCenterJoinHandler", (a) => this.#trustCenterJoin(a));
    this.#installAsh(ezsp, onError);
  }
  #installAsh(ezsp, onError) {
    const ash = object(ezsp.ash);
    const counters = object(ash?.counters);
    if (counters === null || !ASH_ERROR_COUNTERS.some((n) => typeof counters[n] === "number")) {
      this.#why.set("ash_errors", "zigbee-herdsman's ASH layer has no readable counters");
    } else {
      this.#ashCounters = counters;
      for (const name of ASH_ERROR_COUNTERS) {
        const v = counters[name];
        if (typeof v === "number") this.#ashLast.set(name, v);
      }
      this.#on.add("ash_errors");
      const clear = installWatch(
        ash,
        "readAndClearCounters",
        {
          before: /* @__PURE__ */ __name(() => {
            this.#collectAsh();
            for (const name of this.#ashLast.keys()) this.#ashLast.set(name, 0);
            return null;
          }, "before"),
          after: /* @__PURE__ */ __name(() => void 0, "after")
        },
        onError
      );
      if (clear !== null) this.#hooks.push(clear);
    }
    let listening = false;
    if (isEmitter(ash)) {
      this.#listen(ash, "fatalError", (status) => this.#ncpError("ash", status));
      listening = true;
    }
    if (isEmitter(ezsp)) {
      this.#listen(ezsp, "ncpNeedsResetAndInit", (status) => this.#ncpError("ezsp", status));
      listening = true;
    }
    if (listening) this.#on.add("ncp_errors");
    else this.#why.set("ncp_errors", "zigbee-herdsman's EZSP and ASH layers emit no events");
  }
  #listen(emitter, event, fn) {
    const guarded = /* @__PURE__ */ __name((...args) => {
      try {
        fn(...args);
      } catch (error) {
        this.#sink.fault(error);
      }
    }, "guarded");
    emitter.on(event, guarded);
    this.#listeners.push({ emitter, event, fn: guarded });
  }
  uninstall() {
    const onError = /* @__PURE__ */ __name((error) => this.#sink.fault(error), "onError");
    for (let i = this.#hooks.length - 1; i >= 0; i--) restore(this.#hooks[i], onError);
    this.#hooks = [];
    for (const { emitter, event, fn } of this.#listeners) {
      try {
        unlisten(emitter, event, fn);
      } catch (error) {
        onError(error);
      }
    }
    this.#listeners = [];
    this.#sends.clear();
    this.#ashCounters = null;
    this.#on.clear();
  }
  /** Whether a feature is installed, with the reason when it is not. */
  has(feature) {
    return this.#on.has(feature);
  }
  capability(feature, reason) {
    if (this.#on.has(feature)) return ["available", reason];
    return ["unsupported", this.#why.get(feature) ?? "not installed"];
  }
  // ------------------------------------------------------------------ handlers
  /** (source, sourceEui, lastHopLqi, lastHopRssi, relayCount, relayList) */
  #routeRecord(a) {
    const nwk = nwkOf(a[0]);
    if (nwk === null) return;
    const ieee = ieeeOf(a[1]);
    if (ieee !== null) this.#sink.remember(ieee, nwk);
    const list = Array.isArray(a[5]) ? a[5] : [];
    const relays = [];
    for (const r of list.slice(0, MAX_RELAYS)) {
      const relay = nwkOf(r);
      if (relay === null) return;
      relays.push(relay);
    }
    const lqi = intIn(a[2], 0, 255);
    const rssi = intIn(a[3], -128, 127);
    this.#sink.emit({
      type: "route_record",
      t: this.#sink.wall(),
      nwk,
      relays,
      ...lqi === null ? {} : { last_hop_lqi: lqi },
      ...rssi === null ? {} : { last_hop_rssi: rssi }
    });
  }
  /** (type, apsFrame, packetInfo, messageContents) */
  #incoming(a) {
    const type = a[0];
    if (type === INCOMING_MULTICAST_LOOPBACK || type === INCOMING_BROADCAST_LOOPBACK) return;
    const aps = object(a[1]);
    const info = object(a[2]);
    if (aps === null || info === null || aps.profileId === ZDO_PROFILE) return;
    const src = nwkOf(info.senderShortId);
    const lqi = intIn(info.lastHopLqi, 0, 255);
    const cluster = intIn(aps.clusterId, 0, 65535);
    if (src === null || lqi === null || cluster === null) return;
    const contents = a[3] instanceof Uint8Array ? a[3] : null;
    const p = {
      groupId: intIn(aps.groupId, 0, 65535) ?? 0,
      clusterId: cluster,
      srcAddr: src,
      srcEndpoint: intIn(aps.sourceEndpoint, 0, 255) ?? 0,
      wasBroadcast: type === INCOMING_BROADCAST,
      linkQuality: lqi,
      trailing: 0,
      macSrc: null,
      radius: null,
      zcl: contents === null ? null : zclHeader(contents)
    };
    this.#sink.frame(p, intIn(info.lastHopRssi, -128, 127), this.#sink.wall(), this.#sink.now());
  }
  /** (type, indexOrDestination, apsFrame, messageTag, messageContents) */
  #sendUnicast(a) {
    const tag = intIn(a[3], 0, 65535);
    const nwk = nwkOf(a[1]);
    const aps = object(a[2]);
    if (a[0] !== OUTGOING_DIRECT || tag === null || nwk === null || aps === null) return;
    const now = this.#sink.now();
    for (const [k, v] of this.#sends) {
      if (now - v.start <= SEND_TTL_MS && this.#sends.size < SEND_MAX) break;
      this.#sends.delete(k);
    }
    this.#sends.delete(tag);
    this.#sends.set(tag, { nwk, cluster: aps.clusterId, profile: aps.profileId, start: now });
  }
  /** (status, type, indexOrDestination, apsFrame, messageTag) */
  #messageSent(a) {
    const status = intIn(a[0], 0, SL_STATUS_MAX);
    const nwk = nwkOf(a[2]);
    const aps = object(a[3]);
    if (status === null || a[1] !== OUTGOING_DIRECT || nwk === null || nwk === 0 || aps === null) return;
    const tag = intIn(a[4], 0, 65535);
    let elapsed = null;
    if (tag !== null) {
      const sent = this.#sends.get(tag);
      if (sent !== void 0 && sent.nwk === nwk && sent.cluster === aps.clusterId && sent.profile === aps.profileId) {
        this.#sends.delete(tag);
        elapsed = this.#sink.now() - sent.start;
      }
    }
    if (aps.profileId === ZDO_PROFILE) return;
    const ieee = this.#sink.ieeeOf(nwk);
    this.#sink.emit({
      type: "message_sent",
      t: this.#sink.wall(),
      nwk,
      ...ieee === null ? {} : { ieee },
      status,
      ...elapsed === null || elapsed > SEND_TTL_MS ? {} : { ms: ms(elapsed) }
    });
  }
  /** (status) */
  #stackStatus(a) {
    const status = intIn(a[0], 0, SL_STATUS_MAX);
    if (status === null) return;
    this.#sink.emit({ type: "stack_status", t: this.#sink.wall(), status });
    this.#sink.urgent();
  }
  /** (errorCode, target) */
  #networkStatus(a) {
    const code = intIn(a[0], 0, 255);
    const nwk = nwkOf(a[1]);
    if (code === null || nwk === null) return;
    const ieee = this.#sink.ieeeOf(nwk);
    this.#sink.emit({
      type: "network_status",
      t: this.#sink.wall(),
      nwk,
      ...ieee === null ? {} : { ieee },
      code
    });
  }
  /** (newNodeId, newNodeEui64, status, policyDecision, parentOfNewNodeId) */
  #trustCenterJoin(a) {
    if (a[2] === DEVICE_LEFT || a[3] === DENY_JOIN) return;
    const nwk = nwkOf(a[0]);
    const ieee = ieeeOf(a[1]);
    const parent = nwkOf(a[4]);
    if (nwk === null || ieee === null || parent === null) return;
    this.#sink.remember(ieee, nwk);
    this.#sink.emit({ type: "device_join", t: this.#sink.wall(), ieee, nwk, parent, source: "ember" });
  }
  #ncpError(source, raw) {
    const status = intIn(raw, 0, 255);
    if (status === null) return;
    const now = this.#sink.now();
    if (source === "ash") {
      this.#lastAshFatal = { status, at: now };
    } else {
      const last = this.#lastAshFatal;
      if (last !== null && last.status === status && now - last.at <= NCP_SAME_INCIDENT_MS) return;
    }
    this.#collectAsh();
    this.drain();
    this.#sink.emit({ type: "ncp_error", t: this.#sink.wall(), source, status });
    this.#sink.urgent();
  }
  // ------------------------------------------------------------------ ASH counters
  /** Adds what grew since the last read; a smaller value means herdsman cleared them. */
  #collectAsh() {
    const counters = this.#ashCounters;
    if (counters === null) return;
    for (const name of ASH_ERROR_COUNTERS) {
      const v = counters[name];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0) continue;
      const last = this.#ashLast.get(name) ?? 0;
      const grown = v >= last ? v - last : v;
      this.#ashLast.set(name, v);
      if (grown > 0) this.#ashPending.set(name, (this.#ashPending.get(name) ?? 0) + grown);
    }
  }
  /** Once per batch round: reports the error counters that grew. */
  drain() {
    this.#collectAsh();
    if (this.#ashPending.size === 0) return;
    const counts = {};
    for (const [name, n] of this.#ashPending) counts[name] = Math.min(n, 2 ** 31 - 1);
    this.#ashPending.clear();
    this.#sink.emit({ type: "ash_errors", t: this.#sink.wall(), counts });
  }
};
var EmberDiagnostics = class {
  static {
    __name(this, "EmberDiagnostics");
  }
  #tap;
  constructor(tap) {
    this.#tap = tap;
  }
  install() {
    this.#tap.install();
  }
  deliversFrames() {
    return this.#tap.has("frames");
  }
  drain() {
    this.#tap.drain();
  }
  /** EZSP callbacks instead of a byte stream: replaces the Z-Stack values. */
  capabilities(caps) {
    const tap = this.#tap;
    const set = /* @__PURE__ */ __name((name, [state, reason]) => caps.set(name, state, reason), "set");
    const frames = tap.has("frames");
    if (frames) caps.set("frames", "available", "EmberZNet incoming message callback (LQI and RSSI)");
    set("rssi", tap.capability("frames", "EmberZNet lastHopRssi of every frame"));
    caps.set("hops", "unsupported", "EmberZNet reports no last hop or radius per frame");
    set("route_records", tap.capability("route_records", "EmberZNet route record callback"));
    caps.set(
      "coordinator_reset",
      "unsupported",
      "EmberZNet sends no reset indication; serial link failures are ncp_errors"
    );
    set("join_parent", tap.capability("join_parent", "EmberZNet trust center join callback"));
    set("sequence", tap.capability("frames", "ZCL transaction numbers of received frames"));
    caps.set("transport_errors", "unsupported", "UNPI framing is Z-Stack only; EmberZNet reports ash_errors");
    caps.processing(frames, tap.capability("frames", "")[1]);
    set("send_status", tap.capability("send_status", "EmberZNet messageSent (SLStatus)"));
    set("confirm_time", tap.capability("confirm_time", "from ezspSendUnicast to its messageSent"));
    caps.set("retries", "unsupported", "EmberZNet retries inside the NCP and reports none per request");
    set("ash_errors", tap.capability("ash_errors", "error counters of the host's ASH layer"));
    set("ncp_errors", tap.capability("ncp_errors", "ASH fatal errors and EZSP reset requests"));
    set("stack_status", tap.capability("stack_status", "EmberZNet stack status callback"));
    set("network_status", tap.capability("network_status", "EmberZNet network status callback"));
  }
  stop() {
    this.#tap.uninstall();
  }
  retire() {
    this.#tap.uninstall();
  }
};
var emberDiagnostics = {
  name: "ember",
  create(ctx) {
    if (ctx.adapter === null || ctx.adapterName !== "EmberAdapter") return null;
    return new EmberDiagnostics(new EmberTap(ctx.adapter, ctx));
  },
  absent(caps) {
    for (const name of ["ash_errors", "ncp_errors", "stack_status", "network_status"])
      caps.set(name, "unsupported", "only the EmberZNet adapter reports this");
  }
};

// src/zerostack.ts
var SYS_SREQ = 33;
var SYS_SRSP = 97;
var SYS_SUBSYSTEM = 1;
var ZS_TOPOLOGY = 114;
var ZS_CAPS = 115;
var ZS_DUP_STATS = 116;
var MT_CAP_ZS = 8192;
var ZS_PROTOCOL = 1;
var ZS_WINDOW_HINT = 1;
var ZS_CAPS_EXT_CONFIRM = 2;
var ZS_CAPS_TOPOLOGY = 8;
var ZS_CAPS_DUP_STATS = 32;
var ZS_WANT_ALLOWED = ZS_CAPS_EXT_CONFIRM | ZS_CAPS_TOPOLOGY | ZS_CAPS_DUP_STATS;
var ZS_NEVER = 1 | 4;
var ZS_TIMING = {
  srspTimeoutMs: 2e3,
  shutdownMs: 3e3,
  startDelayMs: 2e3,
  resetDelayMs: 1e4,
  firstTopoMs: 3e3,
  cobsSettleMs: 300,
  windowMs: 6e4,
  /** The state is repeated this often, so a restarted core learns it without asking. */
  statusEveryMs: 3e5,
  /** Least time between two checks (the config topic is open to every broker client). */
  checkGapMs: 1e4,
  /** Least time between two switches on/off; a later wish waits for the rest. */
  switchGapMs: 1e4,
  /** After an error (no answer while herdsman is busy, say) the negotiation is retried. */
  retryMs: 3e5
};
var RETRIES_MAX = 3;
var TOPO_INTERVAL_DEFAULT_S = 300;
var TOPO_INTERVAL_MIN_S = 60;
var TOPO_INTERVAL_MAX_S = 3600;
var TOPO_MAX_PAGES = 64;
var TOPO_PAGE_MAX = 13;
var TOPO_ENTRY = 18;
var DUP_MAX = 32;
var CONFIRM_LEN = 10;
var NO_ACK = 127;
var STATUS_NO_ROUTE = 205;
var GROUP_GUARD_MAX = 64;
var MAX_DEVICES = 1024;
var FAILS_PAUSE = 3;
var RETRY_MAX_MS = 36e5;
var LATE_WINDOW_MS = 3e4;
function retryDelayMs(periodMs, fails) {
  if (fails < FAILS_PAUSE) return periodMs;
  return Math.min(RETRY_MAX_MS, periodMs * 2 ** (fails - FAILS_PAUSE + 1));
}
__name(retryDelayMs, "retryDelayMs");
function freshHealth() {
  return { fails: 0, error: null, paused: false, retryAt: null };
}
__name(freshHealth, "freshHealth");
function zsCapsFrame(want) {
  return unpiFrame(SYS_SREQ, ZS_CAPS, [ZS_PROTOCOL, want & ZS_WANT_ALLOWED, ZS_WINDOW_HINT]);
}
__name(zsCapsFrame, "zsCapsFrame");
function crc16x25(bytes) {
  let crc = 65535;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b++) crc = crc & 1 ? crc >>> 1 ^ 33800 : crc >>> 1;
  }
  return (crc ^ 65535) & 65535;
}
__name(crc16x25, "crc16x25");
function cobsEncode(bytes) {
  const out = [0];
  let codeAt = 0;
  let code = 1;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    if (byte === 0) {
      out[codeAt] = code;
      codeAt = out.length;
      out.push(0);
      code = 1;
    } else {
      out.push(byte);
      code++;
      if (code === 255) {
        out[codeAt] = code;
        codeAt = out.length;
        out.push(0);
        code = 1;
      }
    }
  }
  out[codeAt] = code;
  return Uint8Array.from(out);
}
__name(cobsEncode, "cobsEncode");
function cobsMuxFrame(seq, cmd0, cmd1, data) {
  const body = [seq, cmd0, cmd1, ...Array.from(data)];
  const crc = crc16x25(body);
  body.push(crc & 255, crc >>> 8);
  return Uint8Array.from([0, ...cobsEncode(body), 0]);
}
__name(cobsMuxFrame, "cobsMuxFrame");
function parseCapsReply(d) {
  if (d.length !== 11) return null;
  const b = /* @__PURE__ */ __name((i) => d[i], "b");
  return {
    status: b(0),
    version: b(1),
    have: b(2),
    rxBudget: b(3) | b(4) << 8,
    nodes: b(5) | b(6) << 8,
    features: (b(7) | b(8) << 8 | b(9) << 16 | b(10) << 24) >>> 0
  };
}
__name(parseCapsReply, "parseCapsReply");
function parseExtConfirm(d) {
  if (d.length !== CONFIRM_LEN) return null;
  const b = /* @__PURE__ */ __name((i) => d[i], "b");
  const noAck = b(7) === NO_ACK;
  return {
    status: b(0),
    dst: b(3) | b(4) << 8,
    macRetries: b(6),
    noAck,
    rssi: noAck ? null : b(7) << 24 >> 24,
    lqi: noAck ? null : b(8),
    apsRetries: b(9),
    sent: !(b(0) === STATUS_NO_ROUTE || noAck && b(8) === 255)
  };
}
__name(parseExtConfirm, "parseExtConfirm");
function ieeeFromLE(d, at) {
  let out = "0x";
  for (let i = 7; i >= 0; i--) out += d[at + i].toString(16).padStart(2, "0");
  return out;
}
__name(ieeeFromLE, "ieeeFromLE");
function parseTopologyPage(d) {
  if (d.length < 6 || d[0] !== 0) return null;
  const count = d[5];
  if (count > TOPO_PAGE_MAX || d.length < 6 + count * TOPO_ENTRY) return null;
  const b = /* @__PURE__ */ __name((i) => d[i], "b");
  const entries = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * TOPO_ENTRY;
    entries.push({
      nwk: b(o) | b(o + 1) << 8,
      ieee: ieeeFromLE(d, o + 2),
      lastHop: b(o + 10) | b(o + 11) << 8,
      rssi: b(o + 12) << 24 >> 24,
      lqi: b(o + 13),
      hops: b(o + 14),
      kind: b(o + 15),
      age: b(o + 16) | b(o + 17) << 8
    });
  }
  return { generation: b(1) | b(2) << 8, next: b(3) | b(4) << 8, entries };
}
__name(parseTopologyPage, "parseTopologyPage");
function parseDupStats(d) {
  if (d.length < 4 || d[0] !== 0) return null;
  const count = d[1];
  if (count > DUP_MAX || d.length < 4 + 4 * count) return null;
  const b = /* @__PURE__ */ __name((i) => d[i], "b");
  const entries = [];
  for (let i = 0; i < count; i++) {
    const o = 4 + 4 * i;
    entries.push({ nwk: b(o) | b(o + 1) << 8, aps: b(o + 2), nwkDups: b(o + 3) });
  }
  return { overflow: b(2) | b(3) << 8, entries };
}
__name(parseDupStats, "parseDupStats");
function isZsSrsp(buf) {
  if (!(buf instanceof Uint8Array) || buf.length < 5 || buf[0] !== 254) return false;
  const cmd1 = buf[3];
  if (buf[2] !== SYS_SRSP || cmd1 < ZS_TOPOLOGY || cmd1 > ZS_DUP_STATS) return false;
  if (buf.length !== buf[1] + 5) return false;
  let fcs = 0;
  for (let i = 1; i < buf.length - 1; i++) fcs ^= buf[i];
  return fcs === buf[buf.length - 1];
}
__name(isZsSrsp, "isZsSrsp");
var ZeroStack = class {
  static {
    __name(this, "ZeroStack");
  }
  #adapter;
  #zstack;
  #d;
  #detected = "unknown";
  #checkedAt = null;
  #checkError = null;
  #lastCheckStart = null;
  #telemetry = false;
  #topoInterval = TOPO_INTERVAL_DEFAULT_S;
  #state = "off";
  #refused = false;
  #sent = false;
  #have = 0;
  #features = null;
  #nodes = null;
  #topoAt = null;
  #topoN = null;
  #topo = freshHealth();
  #dup = freshHealth();
  #dupBusy = false;
  /** The last request that ran into its limit: a reply to it is a late answer. */
  #timedOut = null;
  #links = /* @__PURE__ */ new Map();
  #groupSends = /* @__PURE__ */ new Map();
  #chain = Promise.resolve();
  #pending = null;
  #frameHook = null;
  #groupHook = null;
  #startTimer = null;
  #topoTimer = null;
  #windowTimer = null;
  #statusTimer = null;
  #lastStatus = "";
  #closed = false;
  /** Set at once by stop() and retire(): running reads end after their current request. */
  #stopping = false;
  #retries = 0;
  #lastSwitchAt = null;
  #deferTimer = null;
  #deferred = null;
  constructor(adapter, adapterName, deps) {
    this.#adapter = adapter;
    this.#zstack = adapterName === "ZStackAdapter";
    this.#d = deps;
    if (this.#znp() === null) this.#detected = "unavailable";
  }
  /** Capability `zerostack` for the capability report. */
  capability() {
    if (this.#detected === "yes") return ["available", "the coordinator reports MT_CAP_ZS"];
    if (this.#detected === "no") return ["unsupported", "the coordinator does not report MT_CAP_ZS"];
    if (this.#detected === "unavailable")
      return ["unsupported", "only a Z-Stack coordinator with herdsman's request queue can be asked"];
    return ["unknown", "not checked yet; the check is started by the user"];
  }
  /**
   * The coordinator's device table (per-device RSSI of the last frame): `on` while it
   * is read, `paused` while reading it fails and is retried later, else `off`.
   */
  table() {
    if (this.#state !== "on" || (this.#have & ZS_CAPS_TOPOLOGY) === 0) return "off";
    if (((this.#features ?? 0) & ZS_CAPS_TOPOLOGY) === 0) return "off";
    return this.#topo.paused ? "paused" : "on";
  }
  /** Reports the first state; sends nothing to the coordinator. */
  start() {
    this.#report(true);
    this.#armStatus();
  }
  // ------------------------------------------------------------------ requests of the core
  /** One SYS_PING; the answer's MT_CAP_ZS decides `detected`. Rate-limited. */
  check() {
    if (this.#closed) return;
    const now = this.#d.wall();
    if (this.#lastCheckStart !== null && now - this.#lastCheckStart < ZS_TIMING.checkGapMs) {
      this.#report(true);
      return;
    }
    this.#lastCheckStart = now;
    void this.#run(async () => {
      await this.#ping();
      this.#report(true);
    });
  }
  /** The stored setting of the core: telemetry on or off and the topology interval. */
  configure(telemetry, topoInterval) {
    if (this.#closed || this.#stopping) return;
    const before = this.#telemetry;
    const now = this.#d.wall();
    if (telemetry !== before && this.#lastSwitchAt !== null && now - this.#lastSwitchAt < ZS_TIMING.switchGapMs) {
      this.#deferred = { telemetry, topoInterval };
      if (this.#deferTimer === null)
        this.#deferTimer = this.#d.setTimeout(
          () => {
            this.#deferTimer = null;
            const wish = this.#deferred;
            this.#deferred = null;
            if (wish !== null) this.configure(wish.telemetry, wish.topoInterval);
          },
          ZS_TIMING.switchGapMs - (now - this.#lastSwitchAt)
        );
      this.#report(true);
      return;
    }
    this.#deferred = null;
    if (telemetry !== before) this.#lastSwitchAt = now;
    const interval = topoInterval === null ? this.#topoInterval : Math.min(TOPO_INTERVAL_MAX_S, Math.max(TOPO_INTERVAL_MIN_S, Math.round(topoInterval)));
    const intervalChanged = interval !== this.#topoInterval;
    this.#telemetry = telemetry;
    this.#topoInterval = interval;
    if (telemetry && !before) {
      if (!this.#refused) this.#state = "starting";
      this.#retries = 0;
      this.#schedule(ZS_TIMING.startDelayMs);
    } else if (!telemetry && before) void this.#disable();
    else if (telemetry && intervalChanged && this.#state === "on") this.#armTopology(interval * 1e3);
    this.#report(true);
  }
  // ------------------------------------------------------------------ byte stream
  /** AF_DATA_CONFIRM from the raw stream: the extended form while telemetry is on. */
  onConfirm(data) {
    if (this.#state !== "on" || (this.#have & ZS_CAPS_EXT_CONFIRM) === 0) return;
    const c = parseExtConfirm(data);
    if (c === null || c.dst === 0 || c.dst >= 65528 || this.#groupSends.has(c.dst)) return;
    const ieee = this.#d.ieeeOf(c.dst);
    if (ieee === null) return;
    let z = this.#links.get(ieee);
    if (z === void 0) {
      if (this.#links.size >= MAX_DEVICES) return;
      z = {
        n: 0,
        sent: 0,
        fail: 0,
        noack: 0,
        aps: 0,
        mac: [0, 0, 0, 0],
        rssiN: 0,
        rssiSum: 0,
        rssiMin: null,
        rssiLast: null
      };
      this.#links.set(ieee, z);
    }
    z.n++;
    if (c.status !== 0) z.fail++;
    if (!c.sent) return;
    z.sent++;
    z.mac[Math.min(3, c.macRetries)]++;
    z.aps += c.apsRetries;
    if (c.noAck || c.rssi === null) {
      z.noack++;
      return;
    }
    z.rssiN++;
    z.rssiSum += c.rssi;
    z.rssiLast = c.rssi;
    if (z.rssiMin === null || c.rssi < z.rssiMin) z.rssiMin = c.rssi;
  }
  /** SYS_RESET_IND: the coordinator forgot what was negotiated; ask again later. */
  onReset() {
    if (!this.#enabled() || this.#refused || !this.#sent) return;
    this.#sent = false;
    this.#have = 0;
    this.#features = null;
    this.#nodes = null;
    this.#state = "starting";
    this.#stopPolling();
    this.#schedule(ZS_TIMING.resetDelayMs);
    this.#report();
  }
  // ------------------------------------------------------------------ shutdown
  /** `want = 0` (bounded), then every hook and timer goes. */
  async stop() {
    this.#stopping = true;
    let timer = null;
    const limit = new Promise((resolve) => {
      timer = this.#d.setTimeout(resolve, ZS_TIMING.shutdownMs);
    });
    try {
      await Promise.race([this.#disable(), limit]);
    } catch (error) {
      this.#d.fault(error);
    }
    if (timer !== null) this.#d.clearTimeout(timer);
    this.#close();
  }
  /** A newer copy takes over: `want = 0` in the background, then quiet. */
  retire() {
    this.#stopping = true;
    void this.#disable().finally(() => this.#close());
  }
  #close() {
    this.#closed = true;
    this.#clearTimer("start");
    this.#stopPolling();
    if (this.#deferTimer !== null) this.#d.clearTimeout(this.#deferTimer);
    this.#deferTimer = null;
    if (this.#statusTimer !== null) this.#d.clearTimeout(this.#statusTimer);
    this.#statusTimer = null;
    this.#removeHook("frame");
    this.#removeHook("group");
    this.#pending?.resolve(null);
  }
  // ------------------------------------------------------------------ internals
  #enabled() {
    return this.#telemetry && !this.#closed && !this.#stopping;
  }
  /** A Z-Stack adapter whose serial link is closed right now (not a lasting "unavailable"). */
  #linkClosed() {
    const znp = this.#adapter?.znp;
    return this.#zstack && znp?.transport?.isOpen === false;
  }
  #znp() {
    const znp = this.#adapter?.znp;
    if (!this.#zstack || znp === void 0 || znp === null) return null;
    if (typeof znp.queue?.run !== "function" || typeof znp.transport?.write !== "function") return null;
    if (typeof znp.onFrame !== "function" || typeof znp.request !== "function") return null;
    if (znp.transport.isOpen === false) return null;
    return znp;
  }
  #run(fn) {
    const next = this.#chain.then(fn).catch((error) => this.#d.fault(error));
    this.#chain = next;
    return next;
  }
  #clearTimer(which) {
    const timer = which === "start" ? this.#startTimer : which === "topo" ? this.#topoTimer : this.#windowTimer;
    if (timer !== null) this.#d.clearTimeout(timer);
    if (which === "start") this.#startTimer = null;
    else if (which === "topo") this.#topoTimer = null;
    else this.#windowTimer = null;
  }
  #schedule(ms2) {
    this.#clearTimer("start");
    this.#startTimer = this.#d.setTimeout(() => {
      this.#startTimer = null;
      void this.#negotiate();
    }, ms2);
  }
  #armStatus() {
    if (this.#closed) return;
    this.#statusTimer = this.#d.setTimeout(() => {
      this.#statusTimer = null;
      this.#report(true);
      this.#armStatus();
    }, ZS_TIMING.statusEveryMs);
  }
  /** The `zerostack` event, on change (or always with `force`). */
  #report(force = false) {
    const event = {
      type: "zerostack",
      t: this.#d.wall(),
      detected: this.#detected,
      ...this.#checkedAt === null ? {} : { checked_at: this.#checkedAt },
      ...this.#checkError === null ? {} : { check_error: this.#checkError },
      telemetry: this.#telemetry,
      topo_interval: this.#topoInterval,
      state: this.#enabled() || this.#refused ? this.#state : "off",
      ...this.#state === "on" ? { have: this.#have } : {},
      ...this.#state === "on" && this.#features !== null ? { features: this.#features } : {},
      ...this.#state === "on" && this.#nodes !== null ? { nodes: this.#nodes } : {},
      ...this.#topoAt === null ? {} : { topo_at: this.#topoAt },
      ...this.#topoN === null ? {} : { topo_n: this.#topoN },
      ...healthFields("topo", this.#topo),
      ...healthFields("dup", this.#dup)
    };
    const { t: _t, ...rest } = event;
    const key = JSON.stringify(rest);
    if (!force && key === this.#lastStatus) return;
    this.#lastStatus = key;
    this.#d.emit(event);
  }
  /** SYS_PING through herdsman; sets `detected`. Returns the capabilities or null. */
  async #ping() {
    const znp = this.#znp();
    if (znp === null) {
      if (this.#linkClosed()) {
        this.#checkedAt = this.#d.wall();
        this.#checkError = "the serial link to the coordinator is closed";
      } else this.#detected = "unavailable";
      return null;
    }
    try {
      const reply = await znp.request(SYS_SUBSYSTEM, "ping", { capabilities: 1 }, void 0, 2e3);
      const caps = reply?.payload?.capabilities;
      this.#checkedAt = this.#d.wall();
      if (typeof caps !== "number" || !Number.isInteger(caps)) {
        this.#checkError = "no capabilities in the answer";
        return null;
      }
      this.#checkError = null;
      this.#detected = (caps & MT_CAP_ZS) !== 0 ? "yes" : "no";
      return caps;
    } catch (error) {
      this.#checkedAt = this.#d.wall();
      this.#checkError = "no answer to SYS_PING";
      this.#d.warn(`ZeroStack check: the coordinator did not answer a ping (${describe(error)})`);
      return null;
    }
  }
  #negotiate() {
    return this.#run(async () => {
      if (!this.#enabled() || this.#refused) return;
      if (this.#znp() === null && this.#linkClosed()) {
        this.#state = "error";
        this.#report();
        this.#retryLater();
        return;
      }
      if (this.#znp() === null) {
        this.#state = "unsupported";
        this.#detected = "unavailable";
        this.#report();
        return;
      }
      this.#state = "starting";
      this.#have = 0;
      this.#features = null;
      this.#nodes = null;
      this.#stopPolling();
      this.#report();
      const caps = await this.#ping();
      if (!this.#enabled()) return;
      if (caps === null) {
        this.#state = "error";
        this.#report();
        this.#retryLater();
        return;
      }
      if ((caps & MT_CAP_ZS) === 0) {
        this.#state = "unsupported";
        this.#d.info("ZeroStack: the coordinator has no ZeroStack extensions; nothing was sent");
        this.#report();
        return;
      }
      const znp = this.#znp();
      if (znp === null || !this.#installFrameHook(znp)) {
        this.#state = "error";
        this.#report();
        return;
      }
      this.#installGroupGuard();
      const want = ZS_WANT_ALLOWED & ~(this.#d.hasStream() ? 0 : ZS_CAPS_EXT_CONFIRM);
      this.#sent = true;
      let refused = false;
      const raw = await this.#exchange(znp, ZS_CAPS, zsCapsFrame(want), async (data) => {
        const have = data.length > 2 ? data[2] : 0;
        if ((have & ~want) !== 0) {
          refused = true;
          await this.#emergency(znp, have);
        }
      });
      if (refused) {
        this.#removeHook("frame");
        this.#removeHook("group");
        this.#report();
        return;
      }
      const caps2 = raw === null ? null : parseCapsReply(raw);
      if (caps2 === null || caps2.status !== 0 || caps2.version !== ZS_PROTOCOL) {
        this.#state = "error";
        this.#d.warn(
          `ZeroStack: unexpected answer to SYS_ZS_CAPS (${raw === null ? "none" : hex(raw)}); telemetry stays off`
        );
        await this.#exchange(znp, ZS_CAPS, zsCapsFrame(0));
        this.#sent = false;
        this.#removeHook("frame");
        this.#removeHook("group");
        this.#report();
        this.#retryLater();
        return;
      }
      this.#retries = 0;
      this.#topo = freshHealth();
      this.#dup = freshHealth();
      this.#have = caps2.have;
      this.#features = caps2.features;
      this.#nodes = caps2.nodes;
      this.#state = "on";
      this.#d.info(
        `ZeroStack telemetry on (granted 0x${caps2.have.toString(16)}, features 0x${caps2.features.toString(16)}, ${caps2.nodes} nodes)`
      );
      this.#report();
      this.#armTopology(ZS_TIMING.firstTopoMs);
      this.#armWindow();
    });
  }
  /**
   * Granted something never requested (inside the queue, so herdsman cannot talk
   * meanwhile): COBS-Mux is undone with a COBS-framed request, then always `want = 0`.
   */
  async #emergency(znp, have) {
    this.#refused = true;
    this.#state = "refused";
    this.#d.warn(
      `ZeroStack: the coordinator granted 0x${have.toString(16)}, which was never requested; undoing it and keeping coordinator telemetry off until Zigbee2MQTT restarts`
    );
    if (have & 1) {
      try {
        znp.transport.write(cobsMuxFrame(1, SYS_SREQ, ZS_CAPS, [ZS_PROTOCOL, 0, ZS_WINDOW_HINT]));
      } catch (error) {
        this.#d.fault(error);
      }
      await this.#sleep(ZS_TIMING.cobsSettleMs);
    }
    const wait = this.#expect(ZS_CAPS);
    try {
      znp.transport.write(zsCapsFrame(0));
    } catch (error) {
      wait.cancel();
      this.#d.fault(error);
      return;
    }
    const reply = await wait.promise;
    const caps = reply === null ? null : parseCapsReply(reply);
    if (caps === null || caps.have !== 0) {
      this.#d.warn(
        "ZeroStack: could not confirm that the coordinator is back to plain UNPI; restart Zigbee2MQTT and the coordinator if devices stop answering"
      );
    } else {
      this.#sent = false;
      this.#d.info("ZeroStack: the coordinator is back to the standard protocol");
    }
  }
  /** Setting off, stop or retire: `want = 0` (best effort), then the stream is given back. */
  #disable() {
    return this.#run(async () => {
      this.#clearTimer("start");
      this.#stopPolling();
      try {
        const znp = this.#znp();
        if (this.#sent && znp !== null) await this.#exchange(znp, ZS_CAPS, zsCapsFrame(0));
      } catch (error) {
        this.#d.fault(error);
      } finally {
        this.#sent = false;
        this.#have = 0;
        this.#features = null;
        this.#nodes = null;
        if (!this.#refused) this.#state = "off";
        this.#removeHook("frame");
        this.#removeHook("group");
        if (!this.#closed) this.#report();
      }
    });
  }
  /** A few more tries after an error; herdsman is often busy right after a start. */
  #retryLater() {
    if (!this.#enabled() || this.#refused || this.#retries >= RETRIES_MAX) return;
    this.#retries++;
    this.#schedule(ZS_TIMING.retryMs);
  }
  #sleep(ms2) {
    return new Promise((resolve) => {
      this.#d.setTimeout(resolve, ms2);
    });
  }
  /** Expect the next SRSP of `cmd1`; resolves to its data or null after the timeout. */
  #expect(cmd1) {
    let settle2 = /* @__PURE__ */ __name(() => void 0, "settle");
    const promise = new Promise((r) => {
      settle2 = r;
    });
    const pending = {
      cmd1,
      done: false,
      timer: null,
      resolve: /* @__PURE__ */ __name((value) => {
        if (pending.done) return;
        pending.done = true;
        if (pending.timer !== null) this.#d.clearTimeout(pending.timer);
        if (this.#pending === pending) this.#pending = null;
        settle2(value);
      }, "resolve")
    };
    pending.timer = this.#d.setTimeout(() => {
      if (!pending.done) this.#timedOut = { cmd1, at: this.#d.wall() };
      pending.resolve(null);
    }, ZS_TIMING.srspTimeoutMs);
    this.#pending = pending;
    return { promise, cancel: /* @__PURE__ */ __name(() => pending.resolve(null), "cancel") };
  }
  /** One raw SREQ inside herdsman's queue; resolves to the reply data or null, never throws. */
  async #exchange(znp, cmd1, frame, onReply) {
    try {
      return await znp.queue.run(async () => {
        if (this.#frameHook === null && !this.#installFrameHook(znp)) return null;
        const wait = this.#expect(cmd1);
        try {
          znp.transport.write(frame);
        } catch (error) {
          wait.cancel();
          throw error;
        }
        const reply = await wait.promise;
        if (reply !== null && onReply) await onReply(reply);
        return reply;
      });
    } catch (error) {
      this.#d.fault(error);
      return null;
    }
  }
  #installFrameHook(znp) {
    if (this.#frameHook !== null) return true;
    try {
      const target = znp;
      const original = target.onFrame;
      const desc = Object.getOwnPropertyDescriptor(target, "onFrame");
      const self = this;
      const wrapper = /* @__PURE__ */ __name(function(...args) {
        if (isZsSrsp(args[0])) {
          try {
            self.#deliver(args[0]);
          } catch (error) {
            self.#d.fault(error);
          }
          return void 0;
        }
        return original.apply(this, args);
      }, "wrapper");
      Object.defineProperty(target, "onFrame", { value: wrapper, writable: true, configurable: true });
      this.#frameHook = { target, wrapper, desc };
      return true;
    } catch (error) {
      this.#d.fault(error);
      return false;
    }
  }
  /** Group sends in flight: their confirms carry a group id, not a device address. */
  #installGroupGuard() {
    const adapter = this.#adapter;
    if (this.#groupHook !== null || adapter === null || typeof adapter.sendZclFrameToGroup !== "function") return;
    const original = adapter.sendZclFrameToGroup;
    const desc = Object.getOwnPropertyDescriptor(adapter, "sendZclFrameToGroup");
    const self = this;
    const wrapper = /* @__PURE__ */ __name(function(...args) {
      const id = self.#groupBegin(args[0]);
      let result;
      try {
        result = original.apply(this, args);
      } catch (error) {
        self.#groupEnd(id);
        throw error;
      }
      const thenable = result;
      if (id !== null && thenable !== null && typeof thenable === "object" && typeof thenable.then === "function")
        result.then(
          () => self.#groupEnd(id),
          () => self.#groupEnd(id)
        );
      else self.#groupEnd(id);
      return result;
    }, "wrapper");
    try {
      Object.defineProperty(adapter, "sendZclFrameToGroup", {
        value: wrapper,
        writable: true,
        configurable: true,
        enumerable: desc?.enumerable === true
      });
      this.#groupHook = { target: adapter, wrapper, desc };
    } catch (error) {
      this.#d.fault(error);
    }
  }
  #groupBegin(id) {
    if (typeof id !== "number" || !Number.isInteger(id)) return null;
    if (!this.#groupSends.has(id) && this.#groupSends.size >= GROUP_GUARD_MAX) return null;
    this.#groupSends.set(id, (this.#groupSends.get(id) ?? 0) + 1);
    return id;
  }
  #groupEnd(id) {
    if (id === null) return;
    const n = (this.#groupSends.get(id) ?? 0) - 1;
    if (n > 0) this.#groupSends.set(id, n);
    else this.#groupSends.delete(id);
  }
  /** Put back what was there, only while the property is still ours. */
  #removeHook(which) {
    const hook = which === "frame" ? this.#frameHook : this.#groupHook;
    if (which === "frame") this.#frameHook = null;
    else {
      this.#groupHook = null;
      this.#groupSends.clear();
    }
    if (hook === null) return;
    const name = which === "frame" ? "onFrame" : "sendZclFrameToGroup";
    try {
      if (hook.target[name] === hook.wrapper) {
        if (hook.desc) Object.defineProperty(hook.target, name, hook.desc);
        else delete hook.target[name];
      }
    } catch (error) {
      this.#d.fault(error);
    }
  }
  #deliver(frame) {
    const pending = this.#pending;
    if (pending === null || pending.cmd1 !== frame[3]) {
      this.#lateAnswer(frame[3]);
      return;
    }
    pending.resolve(Uint8Array.from(frame.subarray(4, 4 + frame[1])));
  }
  /**
   * A reply to a request that already ran into its limit: the coordinator answers,
   * only too slowly. The failure is then reported as `slow_answer` instead of `timeout`.
   */
  #lateAnswer(cmd1) {
    const timedOut = this.#timedOut;
    if (timedOut === null || timedOut.cmd1 !== cmd1) return;
    this.#timedOut = null;
    const late = this.#d.wall() - timedOut.at + ZS_TIMING.srspTimeoutMs;
    if (late > ZS_TIMING.srspTimeoutMs + LATE_WINDOW_MS) return;
    const health = cmd1 === ZS_TOPOLOGY ? this.#topo : cmd1 === ZS_DUP_STATS ? this.#dup : null;
    if (health === null || health.error !== "timeout") return;
    health.error = "slow_answer";
    this.#d.info(
      `ZeroStack: a late answer to 0x${cmd1.toString(16)} came after ${late} ms (limit ${ZS_TIMING.srspTimeoutMs} ms)`
    );
    this.#report();
  }
  #stopPolling() {
    this.#clearTimer("topo");
    this.#clearTimer("window");
    this.#links.clear();
  }
  #armTopology(ms2) {
    this.#clearTimer("topo");
    if (!this.#enabled() || this.#state !== "on") return;
    if ((this.#have & ZS_CAPS_TOPOLOGY) === 0 || ((this.#features ?? 0) & ZS_CAPS_TOPOLOGY) === 0) return;
    const wait = this.#topo.paused && this.#topo.retryAt !== null ? this.#retryWait(this.#topo) : ms2;
    this.#topoTimer = this.#d.setTimeout(
      () => {
        this.#topoTimer = null;
        void this.#run(() => this.#topology()).then(
          () => this.#armTopology(retryDelayMs(this.#topoInterval * 1e3, this.#topo.fails))
        );
      },
      Math.max(0, wait)
    );
  }
  /**
   * Time until the next try of a paused reading, at most RETRY_MAX_MS. The retry time
   * is wall-clock time (it goes to the core); a clock set back must not push the next
   * try further away than the longest gap, so it is moved closer (also in the report).
   */
  #retryWait(health) {
    if (health.retryAt === null) return 0;
    const now = this.#d.wall();
    if (health.retryAt - now > RETRY_MAX_MS) health.retryAt = now + RETRY_MAX_MS;
    return Math.max(0, health.retryAt - now);
  }
  /**
   * One failed reading: counted; from the third in a row the reading is paused and
   * tried again later (`retryDelayMs`). The first pause is a warning in the log.
   */
  #failed(which, health, error, periodMs) {
    health.fails++;
    health.error = error;
    if (health.fails < FAILS_PAUSE) {
      this.#report();
      return;
    }
    const delay = retryDelayMs(periodMs, health.fails);
    health.retryAt = this.#d.wall() + delay;
    if (!health.paused) {
      health.paused = true;
      const what = which === "topo" ? "the device table (topology dump)" : "the duplicate counters";
      this.#d.warn(
        `ZeroStack: reading ${what} failed ${health.fails} times in a row (${error}); paused, next try in ${Math.round(delay / 1e3)} s with a growing gap`
      );
    }
    this.#report();
  }
  #succeeded(which, health) {
    if (health.fails === 0) return;
    if (health.paused) {
      const what = which === "topo" ? "device table" : "duplicate counters";
      this.#d.info(`ZeroStack: the ${what} can be read again after ${health.fails} failures`);
    }
    Object.assign(health, freshHealth());
    this.#report();
  }
  #armWindow() {
    this.#clearTimer("window");
    if (!this.#enabled() || this.#state !== "on") return;
    this.#windowTimer = this.#d.setTimeout(() => {
      this.#windowTimer = null;
      this.#flushLinks();
      this.#readDuplicates();
      this.#armWindow();
    }, ZS_TIMING.windowMs);
  }
  #flushLinks() {
    const t = this.#d.wall();
    for (const [ieee, z] of this.#links) {
      const event = {
        type: "zs_link",
        t,
        ieee,
        n: z.n,
        sent: z.sent,
        fail: z.fail,
        noack: z.noack,
        aps: z.aps,
        mac: [...z.mac],
        rssi_n: z.rssiN,
        rssi_sum: z.rssiSum,
        ...z.rssiMin === null ? {} : { rssi_min: z.rssiMin },
        ...z.rssiLast === null ? {} : { rssi_last: z.rssiLast }
      };
      this.#d.emit(event);
    }
    this.#links.clear();
  }
  /** Page the coordinator's device table; one restart when it changes between pages. */
  async #topology() {
    const znp = this.#znp();
    if (znp === null || !this.#enabled() || this.#state !== "on") return;
    for (let attempt = 0; attempt < 2; attempt++) {
      const entries = [];
      let cursor = 0;
      let generation = null;
      let pages = 0;
      let restart = false;
      let failed = null;
      for (; ; ) {
        if (!this.#enabled() || this.#state !== "on") return;
        if (pages >= TOPO_MAX_PAGES) {
          failed = "pages";
          break;
        }
        pages++;
        const raw = await this.#exchange(
          znp,
          ZS_TOPOLOGY,
          unpiFrame(SYS_SREQ, ZS_TOPOLOGY, [cursor & 255, cursor >>> 8])
        );
        const page = raw === null ? null : parseTopologyPage(raw);
        if (page === null) {
          failed = replyError(raw);
          if (this.#topo.fails === 0)
            this.#d.info(
              `ZeroStack: device table page ${pages} (cursor ${cursor}) failed: ${failed}` + (raw === null ? "" : ` (${hex(raw.subarray(0, 16))})`)
            );
          break;
        }
        if (generation !== null && page.generation !== generation && attempt === 0) {
          restart = true;
          break;
        }
        generation = page.generation;
        entries.push(...page.entries);
        if (page.next === 65535) break;
        if (page.next <= cursor) {
          failed = "cursor";
          break;
        }
        cursor = page.next;
      }
      if (restart) continue;
      if (failed !== null) {
        this.#failed("topo", this.#topo, failed, this.#topoInterval * 1e3);
        return;
      }
      this.#succeeded("topo", this.#topo);
      this.#acceptTopology(entries, generation ?? 0, pages);
      return;
    }
  }
  #acceptTopology(rows, generation, pages) {
    const byNwk = /* @__PURE__ */ new Map();
    for (const r of rows) byNwk.set(r.nwk, r.ieee);
    const entries = [];
    for (const r of rows) {
      if (r.nwk === 0 || entries.length >= MAX_DEVICES) continue;
      const lastHop = r.lastHop === r.nwk ? "self" : byNwk.get(r.lastHop) ?? this.#d.ieeeOf(r.lastHop);
      entries.push({
        ieee: r.ieee,
        last_hop: lastHop,
        rssi: r.rssi,
        lqi: r.lqi,
        ...r.hops > 0 ? { hops: r.hops } : {},
        ...r.kind <= 2 ? { hops_kind: r.kind } : {},
        ...r.age === 65535 ? {} : { age_s: r.age }
      });
    }
    const t = this.#d.wall();
    this.#topoAt = t;
    this.#topoN = entries.length;
    this.#d.emit({ type: "zs_topology", t, generation, pages, entries });
    this.#report();
  }
  /** Read and clear the duplicate counters once per window. */
  #readDuplicates() {
    if (this.#state !== "on" || this.#dupBusy) return;
    if (this.#dup.paused && this.#retryWait(this.#dup) > 0) return;
    if ((this.#have & ZS_CAPS_DUP_STATS) === 0 || ((this.#features ?? 0) & ZS_CAPS_DUP_STATS) === 0) return;
    this.#dupBusy = true;
    void this.#run(async () => {
      try {
        const znp = this.#znp();
        if (znp === null || !this.#enabled() || this.#state !== "on") return;
        const raw = await this.#exchange(znp, ZS_DUP_STATS, unpiFrame(SYS_SREQ, ZS_DUP_STATS, [0]));
        const stats = raw === null ? null : parseDupStats(raw);
        if (stats === null) {
          this.#failed("dup", this.#dup, replyError(raw), ZS_TIMING.windowMs);
          return;
        }
        this.#succeeded("dup", this.#dup);
        const entries = [];
        for (const e of stats.entries) {
          const ieee = this.#d.ieeeOf(e.nwk);
          if (ieee !== null && (e.aps > 0 || e.nwkDups > 0))
            entries.push({ ieee, aps: e.aps, nwk: e.nwkDups });
        }
        if (entries.length > 0 || stats.overflow > 0)
          this.#d.emit({ type: "zs_duplicates", t: this.#d.wall(), overflow: stats.overflow, entries });
      } finally {
        this.#dupBusy = false;
      }
    });
  }
};
var ZeroStackDiagnostics = class {
  static {
    __name(this, "ZeroStackDiagnostics");
  }
  #zs;
  constructor(ctx) {
    this.#zs = new ZeroStack(ctx.adapter, ctx.adapterName, {
      emit: /* @__PURE__ */ __name((event) => {
        ctx.emit(event);
        if (event.type === "zerostack") ctx.capabilitiesChanged();
      }, "emit"),
      fault: /* @__PURE__ */ __name((error) => ctx.fault(error), "fault"),
      info: /* @__PURE__ */ __name((message) => ctx.info(message), "info"),
      warn: /* @__PURE__ */ __name((message) => ctx.warn(message), "warn"),
      wall: /* @__PURE__ */ __name(() => ctx.wall(), "wall"),
      setTimeout: /* @__PURE__ */ __name((fn, ms2) => ctx.setTimeout(fn, ms2), "setTimeout"),
      clearTimeout: /* @__PURE__ */ __name((timer) => ctx.clearTimeout(timer), "clearTimeout"),
      ieeeOf: /* @__PURE__ */ __name((nwk) => ctx.ieeeOf(nwk), "ieeeOf"),
      hasStream: /* @__PURE__ */ __name(() => ctx.hasStream(), "hasStream")
    });
  }
  /** Reports the first state; sends nothing to the coordinator. */
  install() {
    this.#zs.start();
  }
  capabilities(caps) {
    const table = this.#zs.table();
    if (table === "on")
      caps.set(
        "rssi",
        "limited",
        "only the last frame per device, from the coordinator's device table (ZeroStack)"
      );
    else if (table === "paused")
      caps.set(
        "rssi",
        "unknown",
        "the coordinator's device table cannot be read right now; it is tried again later"
      );
    caps.set("zerostack", ...this.#zs.capability());
  }
  onUnpiFrame(cmd0, cmd1, data) {
    if (cmd0 === AF_DATA_CONFIRM[0] && cmd1 === AF_DATA_CONFIRM[1]) this.#zs.onConfirm(data);
    else if (cmd0 === SYS_RESET_IND[0] && cmd1 === SYS_RESET_IND[1]) this.#zs.onReset();
  }
  /** The only two actions of the config topic (docs/SAMMLER_VERTRAG.md). */
  onConfig(request) {
    if (request.action === "zerostack_check") {
      this.#zs.check();
    } else if (request.action === "zerostack_config" && typeof request.telemetry === "boolean") {
      const interval = intIn(request.topo_interval, TOPO_INTERVAL_MIN_S, TOPO_INTERVAL_MAX_S);
      this.#zs.configure(request.telemetry, interval);
    }
  }
  stop() {
    return this.#zs.stop();
  }
  retire() {
    this.#zs.retire();
  }
};
var zeroStackDiagnostics = {
  name: "zerostack",
  create: /* @__PURE__ */ __name((ctx) => new ZeroStackDiagnostics(ctx), "create")
};
function replyError(raw) {
  if (raw === null) return "timeout";
  if (raw.length > 0 && raw[0] !== 0) return `status_0x${raw[0].toString(16).padStart(2, "0")}`;
  return "malformed";
}
__name(replyError, "replyError");
function healthFields(prefix, h) {
  return {
    ...h.paused ? { [`${prefix}_off`]: true } : {},
    ...h.error === null ? {} : { [`${prefix}_error`]: h.error },
    ...h.fails === 0 ? {} : { [`${prefix}_fails`]: h.fails },
    ...h.paused && h.retryAt !== null ? { [`${prefix}_retry_at`]: h.retryAt } : {}
  };
}
__name(healthFields, "healthFields");
function hex(data) {
  return Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hex, "hex");
function describe(error) {
  return `${error?.message ?? error}`;
}
__name(describe, "describe");

// src/coordinators.ts
var COORDINATOR_DIAGNOSTICS = [zeroStackDiagnostics, emberDiagnostics];

// src/diagnostics.ts
var ADAPTER_STOP_MS = 5e3;
var STATES = /* @__PURE__ */ new Set(["available", "limited", "unsupported", "unknown"]);
var DiagnosticsHub = class {
  static {
    __name(this, "DiagnosticsHub");
  }
  #specs;
  #ctx;
  #entries = [];
  #installing = false;
  #changedWhileInstalling = false;
  constructor(specs, ctx) {
    this.#specs = specs;
    this.#ctx = {
      ...ctx,
      capabilitiesChanged: /* @__PURE__ */ __name(() => {
        if (this.#installing) this.#changedWhileInstalling = true;
        else ctx.capabilitiesChanged();
      }, "capabilitiesChanged")
    };
  }
  /** Creates every adapter, then installs each on its own: one that fails leaves the others running. */
  install() {
    this.#installing = true;
    try {
      for (const spec of this.#specs) {
        const entry = { spec, d: null };
        this.#entries.push(entry);
        try {
          entry.d = spec.create(this.#ctx);
        } catch (error) {
          this.#ctx.fault(error);
        }
      }
      for (const { d } of this.#entries) if (d !== null) this.#guard(() => d.install());
    } finally {
      this.#installing = false;
    }
    if (this.#changedWhileInstalling) {
      this.#changedWhileInstalling = false;
      this.#ctx.capabilitiesChanged();
    }
  }
  /** Names of the running adapters, for the start log. */
  names() {
    return this.#entries.filter((e) => e.d !== null).map((e) => e.spec.name);
  }
  deliversFrames() {
    for (const { d } of this.#entries) {
      if (d?.deliversFrames === void 0) continue;
      try {
        if (d.deliversFrames() === true) return true;
      } catch (error) {
        this.#ctx.fault(error);
      }
    }
    return false;
  }
  /**
   * Each adapter's capabilities are checked and staged first: an adapter that throws or
   * reports an unknown state adds nothing, so the capability event stays valid.
   */
  capabilities(set, processing) {
    for (const { spec, d } of this.#entries) {
      const staged = [];
      const caps = {
        set: /* @__PURE__ */ __name((name, state, reason) => {
          if (typeof name !== "string" || name.length === 0 || !STATES.has(state) || typeof reason !== "string")
            throw new Error(`diagnostics adapter ${spec.name}: invalid capability ${String(name)}`);
          staged.push([name, state, reason]);
        }, "set"),
        processing: /* @__PURE__ */ __name((frames, none) => staged.push(["z2m_processing", ...processing(frames, none)]), "processing")
      };
      try {
        if (d !== null) d.capabilities(caps);
        else spec.absent?.(caps);
      } catch (error) {
        this.#ctx.fault(error);
        continue;
      }
      for (const [name, state, reason] of staged) set(name, state, reason);
    }
  }
  drain() {
    for (const { d } of this.#entries) if (d?.drain !== void 0) this.#guard(() => d.drain?.());
  }
  onUnpiFrame(cmd0, cmd1, data) {
    for (const { d } of this.#entries)
      if (d?.onUnpiFrame !== void 0) this.#guard(() => d.onUnpiFrame?.(cmd0, cmd1, data));
  }
  onConfig(request) {
    for (const { d } of this.#entries) if (d?.onConfig !== void 0) this.#guard(() => d.onConfig?.(request));
  }
  /** One after the other, each bounded: a hanging adapter cannot hold up Zigbee2MQTT's shutdown. */
  async stop() {
    const entries = this.#entries;
    this.#entries = [];
    for (const { d } of entries) {
      if (d === null) continue;
      let stopped;
      try {
        stopped = d.stop();
      } catch (error) {
        this.#ctx.fault(error);
        continue;
      }
      if (stopped === void 0) continue;
      let timer = null;
      const limit = new Promise((resolve) => {
        timer = this.#ctx.setTimeout(resolve, ADAPTER_STOP_MS);
      });
      try {
        await Promise.race([stopped, limit]);
      } catch (error) {
        this.#ctx.fault(error);
      }
      if (timer !== null) this.#ctx.clearTimeout(timer);
    }
  }
  retire() {
    const entries = this.#entries;
    this.#entries = [];
    for (const { d } of entries) if (d !== null) this.#guard(() => d.retire());
  }
  #guard(fn) {
    try {
      fn();
    } catch (error) {
      this.#ctx.fault(error);
    }
  }
};

// src/reads.ts
var REQUEST_TOPIC = "bridge/azd/request";
var RESPONSE_TOPIC = "bridge/azd/response";
var RESPONSE_SCHEMA = "azd.collector.response";
var RESPONSE_VERSION = 1;
var ACTION_READ = "read_zcl_version";
var ACTION_LQI = "mgmt_lqi";
var ACTION_RTG = "mgmt_rtg";
var LQI_TABLE_REQUEST = 49;
var ROUTING_TABLE_REQUEST = 50;
var ZDO_NOT_SUPPORTED = 132;
var MAX_PAGE_ENTRIES = 64;
var MAX_REQUEST_BYTES = 1024;
var TIMEOUT_MIN_MS = 1e3;
var TIMEOUT_MAX_MS = 6e4;
var TIMEOUT_DEFAULT_MS = 1e4;
var GUARD_MS = 2e3;
var TABLE_GUARD_MS = 8e3;
var SETTLE_MAX_MS = 3e4;
var MAX_QUEUED = 8;
var MIN_GAP_MS = 250;
var SEEN_IDS = 64;
var ID = /^[A-Za-z0-9_-]{1,64}$/;
var GEN_BASIC = 0;
function zdoSender(adapter) {
  if (adapter === null) return null;
  const send = adapter.sendZdo;
  const overhead = adapter.hasZdoMessageOverhead;
  if (typeof send !== "function" || typeof overhead !== "boolean") return null;
  return {
    send: /* @__PURE__ */ __name((ieee, nwk, cluster, payload, disableResponse) => Promise.resolve(send.call(adapter, ieee, nwk, cluster, payload, disableResponse)), "send"),
    overhead
  };
}
__name(zdoSender, "zdoSender");
function tableRequest(overhead, start) {
  return Buffer.from(overhead ? [0, start] : [start]);
}
__name(tableRequest, "tableRequest");
var ReadChannel = class {
  static {
    __name(this, "ReadChannel");
  }
  #deps;
  #queue = [];
  #running = false;
  #stopped = false;
  #lastStart = Number.NEGATIVE_INFINITY;
  #seen = [];
  #wake = null;
  constructor(deps) {
    this.#deps = deps;
  }
  /** Reads waiting or running (for tests). */
  get pending() {
    return this.#queue.length + (this.#running ? 1 : 0);
  }
  /** A message on the request topic. Invalid ones without a usable id are ignored. */
  handle(message) {
    if (this.#stopped || typeof message !== "string" || message.length > MAX_REQUEST_BYTES) return;
    let request;
    try {
      request = JSON.parse(message);
    } catch {
      return;
    }
    if (request === null || typeof request !== "object" || Array.isArray(request)) return;
    const id = request.id;
    if (typeof id !== "string" || !ID.test(id)) return;
    if (this.#seen.includes(id)) return;
    this.#seen.push(id);
    if (this.#seen.length > SEEN_IDS) this.#seen.shift();
    const ieee = ieeeOf(request.ieee);
    const action = request.action;
    const table = action === ACTION_LQI || action === ACTION_RTG;
    const timeout = request.timeout_ms === void 0 ? TIMEOUT_DEFAULT_MS : intIn(request.timeout_ms, TIMEOUT_MIN_MS, TIMEOUT_MAX_MS);
    const start = request.start === void 0 ? 0 : intIn(request.start, 0, 255);
    const allowed = /* @__PURE__ */ new Set(["id", "action", "ieee", "timeout_ms", ...table ? ["start"] : []]);
    const tableAction = table ? action : void 0;
    if (action !== ACTION_READ && !table || ieee === null || timeout === null || start === null || Object.keys(request).some((key) => !allowed.has(key))) {
      this.#answer(id, ieee, { ok: false, code: "rejected" }, tableAction);
      return;
    }
    if (this.#queue.length >= MAX_QUEUED) {
      this.#answer(id, ieee, { ok: false, code: "channel_busy" }, tableAction);
      return;
    }
    this.#queue.push({ id, action, ieee, timeoutMs: timeout, start });
    this.#next();
  }
  /** Nothing more is started or answered; a running read ends on its own. */
  stop() {
    this.#stopped = true;
    this.#queue = [];
    if (this.#wake !== null) this.#deps.clearTimeout(this.#wake);
    this.#wake = null;
  }
  #next() {
    if (this.#running || this.#stopped || this.#wake !== null) return;
    const job = this.#queue.shift();
    if (job === void 0) return;
    const wait = this.#lastStart + MIN_GAP_MS - this.#deps.now();
    if (wait > 0) {
      this.#queue.unshift(job);
      this.#wake = this.#deps.setTimeout(() => {
        this.#wake = null;
        this.#next();
      }, wait);
      return;
    }
    this.#running = true;
    this.#lastStart = this.#deps.now();
    void this.#run(job).catch((error) => this.#deps.fault(error)).finally(() => {
      this.#running = false;
      this.#next();
    });
  }
  async #run(job) {
    if (job.action !== ACTION_READ) {
      await this.#runTable(job);
      return;
    }
    const device = this.#find(job.ieee, false);
    if (device === null) {
      this.#answer(job.id, job.ieee, { ok: false, code: "unknown_device" });
      return;
    }
    const endpoint = basicEndpoint(device);
    if (endpoint === null) {
      this.#answer(job.id, job.ieee, { ok: false, code: "no_endpoint" });
      return;
    }
    const read = endpoint.read;
    const start = this.#deps.now();
    let call;
    try {
      call = Promise.resolve(
        read.call(endpoint, "genBasic", ["zclVersion"], {
          disableRecovery: true,
          sendPolicy: "immediate",
          timeout: job.timeoutMs
        })
      );
    } catch (error) {
      call = Promise.reject(error);
    }
    const outcome = call.then(
      () => ({ ok: true, ms: ms(this.#deps.now() - start) }),
      (error) => {
        const code = classifyError(error);
        const radio = code === "no_route" || code === "no_ack" || code === "expired" || code === "busy";
        const status = radio ? null : zclStatus(error);
        if (status !== null) return { ok: true, ms: ms(this.#deps.now() - start), zclStatus: status };
        return { ok: false, code: code === null || code === "ok" ? "other" : code };
      }
    );
    await this.#settle(job, outcome);
  }
  /** Answers the outcome, or `no_result` when it does not settle in time. */
  async #settle(job, outcome) {
    const action = job.action === ACTION_READ ? void 0 : job.action;
    const guard = action === void 0 ? GUARD_MS : TABLE_GUARD_MS;
    const guarded = await this.#within(outcome, job.timeoutMs + guard);
    this.#answer(job.id, job.ieee, guarded ?? { ok: false, code: "no_result" }, action);
    if (guarded === null) {
      await this.#within(outcome, SETTLE_MAX_MS);
    }
  }
  /**
   * One page of the neighbour or routing table: the same `sendZdo` call with the same
   * bytes as zigbee-herdsman's `Device.lqi()`/`routingTable()`, which Zigbee2MQTT's
   * network map uses. herdsman waits for the answer with the adapter's own time limit.
   */
  async #runTable(job) {
    const device = this.#find(job.ieee, true);
    const zh = device?.zh;
    const nwk = nwkOf(zh?.networkAddress);
    if (device === null || nwk === null) {
      this.#answer(job.id, job.ieee, { ok: false, code: "unknown_device" }, job.action);
      return;
    }
    if (zh?.type === "EndDevice") {
      this.#answer(job.id, job.ieee, { ok: false, code: "end_device" }, job.action);
      return;
    }
    const disabled = device.options?.disabled === true;
    if (zh?.type !== "Router" && zh?.type !== "Coordinator" || disabled) {
      this.#answer(job.id, job.ieee, { ok: false, code: "rejected" }, job.action);
      return;
    }
    const zdo = this.#deps.zdo();
    if (zdo === null) {
      this.#answer(job.id, job.ieee, { ok: false, code: "rejected" }, job.action);
      return;
    }
    const lqi = job.action === ACTION_LQI;
    const cluster = lqi ? LQI_TABLE_REQUEST : ROUTING_TABLE_REQUEST;
    const start = this.#deps.now();
    let call;
    try {
      call = zdo.send(job.ieee, nwk, cluster, tableRequest(zdo.overhead, job.start), false);
    } catch (error) {
      call = Promise.reject(error);
    }
    const outcome = call.then(
      (response) => {
        const elapsed = ms(this.#deps.now() - start);
        const [status, body] = Array.isArray(response) ? response : [void 0, void 0];
        if (status === ZDO_NOT_SUPPORTED) return { ok: false, code: "not_supported" };
        if (status !== 0) {
          const zdoStatus = intIn(status, 0, 255);
          return zdoStatus === null ? { ok: false, code: "other" } : { ok: false, code: "zdo_status", zdoStatus };
        }
        const page = tablePage(body, lqi);
        return page === null ? { ok: false, code: "other" } : { ok: true, ms: elapsed, page };
      },
      (error) => {
        const code = classifyError(error);
        return { ok: false, code: code === null || code === "ok" ? "other" : code };
      }
    );
    await this.#settle(job, outcome);
  }
  /** The promise's value, or null when it does not settle within `limit` ms. */
  async #within(promise, limit) {
    let timer = null;
    const expired = new Promise((resolve) => {
      timer = this.#deps.setTimeout(() => resolve(null), limit);
    });
    try {
      return await Promise.race([promise, expired]);
    } finally {
      if (timer !== null) this.#deps.clearTimeout(timer);
    }
  }
  #find(ieee, coordinator) {
    for (const device of this.#deps.devices()) {
      const zh = device?.zh;
      if (zh === void 0 || ieeeOf(zh.ieeeAddr ?? device.ieeeAddr) !== ieee) continue;
      if (zh.type === "Coordinator" && !coordinator) return null;
      return device;
    }
    return null;
  }
  #answer(id, ieee, result, action) {
    if (this.#stopped) return;
    const response = {
      schema: RESPONSE_SCHEMA,
      version: RESPONSE_VERSION,
      collector: { id: this.#deps.collectorId, version: this.#deps.collectorVersion },
      id,
      t: this.#deps.wall(),
      ok: result.ok
    };
    if (ieee !== null) response.ieee = ieee;
    if (action !== void 0) response.action = action;
    if (result.ms !== void 0) response.ms = result.ms;
    if (result.code !== void 0) response.code = result.code;
    if (result.zclStatus !== void 0) response.zcl_status = result.zclStatus;
    if (result.zdoStatus !== void 0) response.zdo_status = result.zdoStatus;
    if (result.page !== void 0) {
      response.total = result.page.total;
      response.start = result.page.start;
      response.count = result.page.count;
      response.entries = result.page.entries;
    }
    void this.#deps.publish(JSON.stringify(response)).catch((error) => this.#deps.fault(error));
  }
};
function basicEndpoint(device) {
  const endpoints = device.zh.endpoints;
  if (!Array.isArray(endpoints) || endpoints.length === 0) return null;
  const withBasic = endpoints.find(
    (ep) => Array.isArray(ep?.inputClusters) && ep.inputClusters.includes(GEN_BASIC)
  );
  const endpoint = withBasic ?? endpoints[0];
  return typeof endpoint?.read === "function" ? endpoint : null;
}
__name(basicEndpoint, "basicEndpoint");
function zclStatus(error) {
  const e = error;
  const text = `${e?.message ?? error ?? ""}`;
  const match = /\bStatus '([A-Z_]+)'/.exec(text);
  return match ? match[1] : null;
}
__name(zclStatus, "zclStatus");
function field(entry, key, max) {
  return intIn(entry[key], 0, max);
}
__name(field, "field");
function tablePage(body, lqi) {
  if (body === null || typeof body !== "object") return null;
  const b = body;
  const total = intIn(lqi ? b.neighborTableEntries : b.routingTableEntries, 0, 255);
  const start = intIn(b.startIndex, 0, 255);
  const list = b.entryList;
  if (total === null || start === null || !Array.isArray(list)) return null;
  const entries = [];
  for (const raw of list.slice(0, MAX_PAGE_ENTRIES)) {
    const e = raw !== null && typeof raw === "object" ? raw : {};
    if (lqi) {
      entries.push({
        ieee: ieeeOf(e.eui64),
        nwk: nwkOf(e.nwkAddress),
        device_type: field(e, "deviceType", 3),
        relationship: field(e, "relationship", 7),
        depth: field(e, "depth", 255),
        lqi: field(e, "lqi", 255)
      });
    } else {
      const status = typeof e.status === "string" && /^[A-Z_]{1,40}$/.test(e.status) ? e.status : "UNKNOWN";
      entries.push({
        destination: nwkOf(e.destinationAddress),
        status,
        next_hop: nwkOf(e.nextHopAddress)
      });
    }
  }
  return { total, start, count: list.length, entries };
}
__name(tablePage, "tablePage");

// src/version.ts
var VERSION = "1.0.0-beta.16";

// src/index.ts
var EVENTS_TOPIC = "bridge/azd/events";
var CONFIG_TOPIC = "bridge/azd/config";
var MAX_CONFIG_BYTES = 1024;
var MARK = /* @__PURE__ */ Symbol.for("azd_collector.hooks");
var FAULT_LOG_LIMIT = 3;
var STOP_FLUSH_MS = 2e3;
var NAME = "azd_collector";
var MAX_ADDRESSES = 4096;
var MAX_CONFIRMS = 16;
var DATA_CONFIRM_TIMEOUT = 9999;
var PROC_STALE_MS = 1e4;
var SENT_TTL_MS = 3e4;
var SENT_MAX = 8;
var MAX_OPEN = 32;
function canListen(value) {
  const e = value;
  return e !== null && typeof e === "object" && typeof e.on === "function" && (typeof e.removeListener === "function" || typeof e.off === "function");
}
__name(canListen, "canListen");
function unlisten2(emitter, event, listener) {
  if (typeof emitter.removeListener === "function") emitter.removeListener(event, listener);
  else emitter.off?.(event, listener);
}
__name(unlisten2, "unlisten");
var AzdCollector = class {
  static {
    __name(this, "AzdCollector");
  }
  #zigbee;
  #mqtt;
  #eventBus;
  #logger;
  #settings;
  #wall;
  #now;
  #setTimeout;
  #clearTimeout;
  #randomId;
  #batchIntervalMs;
  #heartbeatMs;
  #started = false;
  /** Retired by a newer copy of the same class: Zigbee2MQTT's listener key is shared. */
  #sharesListenerKey = false;
  #batcher = null;
  #faults = 0;
  #adapter = null;
  #adapterName = null;
  #token = null;
  /** NWK -> IEEE, from address_seen; and the reverse, to forget an old NWK. */
  #ieeeByNwk = /* @__PURE__ */ new Map();
  #nwkByIeee = /* @__PURE__ */ new Map();
  #hooks = [];
  #roundTrips = false;
  #attempts = false;
  #frames = /* @__PURE__ */ new WeakMap();
  /** The request whose attempt is running synchronously right now (see #attempt). */
  #current = null;
  #confirms = false;
  /** Our own cluster requests per NWK, to tell their answers from the device's own frames. */
  #sent = /* @__PURE__ */ new Map();
  /** Requests waiting for their answer, per NWK. */
  #open = /* @__PURE__ */ new Map();
  /** Report frames waiting for Zigbee2MQTT to publish the device state: IEEE -> monotonic time. */
  #pending = /* @__PURE__ */ new Map();
  #prefix = "";
  #published = false;
  #attributeOutput = false;
  #resolveEntity = null;
  /** Why the byte stream is not read, when it is not. */
  #streamReason = "";
  #reportedFcs = 0;
  #reportedLength = 0;
  #transport = null;
  #reader = null;
  #chunkAt = 0;
  #chunkMono = 0;
  #rawSeen = false;
  #trailerFrames = 0;
  #plainFrames = 0;
  #deviceMessages = false;
  #lastCaps = "";
  /** Coordinator diagnostics adapters (coordinators.ts): EmberZNet, ZeroStack, ... */
  #diagnostics = null;
  #diagnosticsSpecs;
  #configTopic = null;
  /** Read channel of the core's device tests; null until the request topic is known. */
  #reads = null;
  #requestTopic = null;
  #runId = "";
  constructor(zigbee, mqtt, _state, _publishEntityState, eventBus, _enableDisableExtension, _restartCallback, _addExtension, settings, logger, options) {
    this.#zigbee = zigbee;
    this.#mqtt = mqtt;
    this.#eventBus = eventBus;
    this.#logger = logger;
    this.#settings = settings;
    const o = options ?? {};
    this.#wall = o.wall ?? (() => Date.now());
    this.#now = o.now ?? (() => import_node_perf_hooks.performance.now());
    this.#setTimeout = o.setTimeout ?? ((fn, delay) => setTimeout(fn, delay));
    this.#clearTimeout = o.clearTimeout ?? ((timer) => clearTimeout(timer));
    this.#randomId = o.randomId ?? (() => (0, import_node_crypto.randomUUID)());
    this.#batchIntervalMs = o.batchIntervalMs;
    this.#heartbeatMs = o.heartbeatMs;
    this.#diagnosticsSpecs = o.diagnostics;
  }
  /** Collector faults since start (for tests and the log). */
  get faults() {
    return this.#faults;
  }
  async start() {
    if (this.#started) return;
    this.#started = true;
    try {
      this.#runId = this.#randomId();
      this.#batcher = new Batcher({
        collectorId: this.#runId,
        collectorVersion: VERSION,
        send: /* @__PURE__ */ __name((payload) => this.#send(payload), "send"),
        wall: this.#wall,
        setTimeout: this.#setTimeout,
        clearTimeout: this.#clearTimeout,
        onError: /* @__PURE__ */ __name((error) => this.#fault(error), "onError"),
        beforeDrain: /* @__PURE__ */ __name(() => {
          this.#reportTransportErrors();
          this.#diagnostics?.drain();
        }, "beforeDrain"),
        ...this.#batchIntervalMs === void 0 ? {} : { intervalMs: this.#batchIntervalMs },
        ...this.#heartbeatMs === void 0 ? {} : { heartbeatMs: this.#heartbeatMs }
      });
    } catch (error) {
      this.#fault(error);
      this.#warn(`not started: ${describe2(error)}`);
      return;
    }
    let reduced = false;
    for (const step of [
      () => this.#listen(),
      () => this.#installHooks(),
      () => this.#snapshotAddresses(),
      () => this.#installReads(),
      () => this.#installDiagnostics(),
      () => this.#reportCapabilities()
    ]) {
      try {
        step();
      } catch (error) {
        this.#fault(error);
        reduced = true;
        this.#warn(`started with reduced features: ${describe2(error)}`);
      }
    }
    try {
      this.#batcher.start();
    } catch (error) {
      this.#fault(error);
    }
    if (!reduced) {
      try {
        this.#logger.info(
          `${NAME} ${VERSION} started: adapter ${this.#adapterName ?? "unknown"}, raw stream ${this.#reader !== null}, coordinator diagnostics ${this.#diagnostics?.names().join("+") || "none"} (frames ${this.#diagnostics?.deliversFrames() === true}), round trips ${this.#roundTrips}; publishing on ${EVENTS_TOPIC}`
        );
      } catch {
      }
    }
  }
  async stop() {
    const batcher = this.#batcher;
    this.#started = false;
    if (!this.#sharesListenerKey) {
      try {
        this.#eventBus.removeListeners(this);
      } catch (error) {
        this.#fault(error);
      }
    }
    this.#reads?.stop();
    this.#reads = null;
    const diagnostics = this.#diagnostics;
    this.#diagnostics = null;
    if (diagnostics !== null) {
      try {
        await diagnostics.stop();
      } catch (error) {
        this.#fault(error);
      }
    }
    this.#uninstallHooks();
    if (batcher !== null) {
      batcher.close();
      let timer = null;
      const limit = new Promise((resolve) => {
        timer = this.#setTimeout(resolve, STOP_FLUSH_MS);
      });
      try {
        await Promise.race([batcher.flush(), limit]);
      } catch (error) {
        this.#fault(error);
      }
      if (timer !== null) this.#clearTimeout(timer);
    }
    this.#batcher = null;
  }
  // ------------------------------------------------------------------ output
  #emit(event) {
    if (this.#started) this.#batcher?.add(event);
  }
  /**
   * Hands one batch to Zigbee2MQTT's MQTT client. Zigbee2MQTT swallows a failed
   * publish, so `true` means handed over, not delivered (see Batcher). The
   * `isEntityState` mark only tells Zigbee2MQTT's frontend not to mirror the batch
   * to its browser clients (the only reader of that mark in Zigbee2MQTT 2.x); it
   * changes nothing on MQTT.
   */
  async #send(payload) {
    if (typeof this.#mqtt.isConnected === "function" && !this.#mqtt.isConnected()) return false;
    await this.#mqtt.publish(EVENTS_TOPIC, payload, {
      clientOptions: { retain: false, qos: 0 },
      skipLog: true,
      meta: { isEntityState: true }
    });
    return true;
  }
  /** Quiet shutdown on behalf of a newer copy: nothing more is reported from here. */
  #retire(newerName) {
    this.#sharesListenerKey = newerName === this.constructor.name;
    this.#started = false;
    this.#reads?.stop();
    this.#reads = null;
    const diagnostics = this.#diagnostics;
    this.#diagnostics = null;
    diagnostics?.retire();
    this.#uninstallHooks();
    const batcher = this.#batcher;
    if (batcher !== null) {
      batcher.close();
      void batcher.flush().catch((error) => this.#fault(error));
    }
  }
  #warn(message) {
    try {
      this.#logger.warning(`${NAME}: ${message}`);
    } catch {
    }
  }
  #fault(error) {
    this.#faults++;
    if (this.#faults <= FAULT_LOG_LIMIT) {
      try {
        this.#logger.warning(`${NAME}: collector fault (ignored): ${describe2(error)}`);
      } catch {
      }
    }
  }
  // ------------------------------------------------------------------ Zigbee2MQTT events
  #listen() {
    const bus = this.#eventBus;
    const onAddress = /* @__PURE__ */ __name((data) => this.#guard(() => this.#addressOf(data?.device)), "onAddress");
    const onNew = /* @__PURE__ */ __name((data) => this.#guard(() => this.#addressOf(data?.device, true)), "onNew");
    if (typeof bus.onDeviceAnnounce === "function") bus.onDeviceAnnounce(this, onAddress);
    if (typeof bus.onDeviceNetworkAddressChanged === "function") bus.onDeviceNetworkAddressChanged(this, onAddress);
    if (typeof bus.onDeviceJoined === "function") bus.onDeviceJoined(this, onNew);
    if (typeof bus.onDeviceInterview === "function") bus.onDeviceInterview(this, onNew);
    if (typeof bus.onDeviceMessage === "function") {
      bus.onDeviceMessage(this, (data) => this.#guard(() => this.#onDeviceMessage(data)));
      this.#deviceMessages = true;
    }
    const resolve = this.#zigbee.resolveEntity;
    const current = this.#settings?.get?.();
    const base = current?.mqtt?.base_topic;
    if (typeof bus.onMQTTMessage === "function" && typeof base === "string") {
      this.#configTopic = `${base}/${CONFIG_TOPIC}`;
      this.#requestTopic = `${base}/${REQUEST_TOPIC}`;
      bus.onMQTTMessage(this, (data) => this.#guard(() => this.#onMessage(data)));
    }
    this.#attributeOutput = current?.advanced?.output === "attribute";
    if (typeof bus.onMQTTMessagePublished === "function" && typeof resolve === "function" && typeof base === "string") {
      this.#prefix = `${base}/`;
      this.#resolveEntity = (key) => resolve.call(this.#zigbee, key);
      bus.onMQTTMessagePublished(this, (data) => this.#guard(() => this.#onPublished(data)));
      this.#published = true;
    }
  }
  /**
   * Zigbee2MQTT published something: when it is the state of a device with a report
   * frame waiting, that frame's processing time is known. Only the topic and the
   * options are read, never the payload (it holds the sensor values).
   */
  #onPublished(data) {
    if (this.#pending.size === 0 || !this.#started || this.#resolveEntity === null) return;
    if (data?.options?.meta?.isEntityState !== true) return;
    const topic = data.topic;
    if (typeof topic !== "string" || !topic.startsWith(this.#prefix)) return;
    const name = topic.slice(this.#prefix.length);
    if (name.startsWith("bridge/")) return;
    const entity = this.#resolveEntity(name);
    const ieee = ieeeOf(entity?.ieeeAddr);
    if (ieee === null) return;
    const first = this.#pending.get(ieee);
    if (first === void 0) return;
    this.#pending.delete(ieee);
    const proc = this.#now() - first;
    if (proc > PROC_STALE_MS || proc < 0) return;
    this.#emit({ type: "state_published", t: this.#wall(), ieee, proc_ms: ms(proc) });
  }
  /**
   * A setting of the core on `<base>/bridge/azd/config`, handed to the coordinator
   * diagnostics adapters. Only two actions exist, both for ZeroStack; everything else
   * is ignored. The topic is open to every client with
   * write access to the broker: the worst such a client can do is a ping or switching
   * the telemetry, whose requests stay masked to the allowed bits (docs/SAMMLER_VERTRAG.md).
   */
  #onConfig(data) {
    const diagnostics = this.#diagnostics;
    if (!this.#started || diagnostics === null) return;
    const text = data.message;
    if (typeof text !== "string" || text.length > MAX_CONFIG_BYTES) return;
    let request;
    try {
      request = JSON.parse(text);
    } catch {
      return;
    }
    if (request === null || typeof request !== "object" || Array.isArray(request)) return;
    diagnostics.onConfig(request);
  }
  /** A message below the base topic: only the config and the request topic are looked at. */
  #onMessage(data) {
    const topic = data?.topic;
    if (topic === this.#configTopic) this.#onConfig(data);
    else if (topic === this.#requestTopic && this.#started) this.#reads?.handle(data.message);
  }
  #installReads() {
    if (this.#requestTopic === null || typeof this.#zigbee.devicesIterator !== "function") return;
    this.#reads = new ReadChannel({
      collectorId: this.#runId,
      collectorVersion: VERSION,
      devices: /* @__PURE__ */ __name(() => this.#zigbee.devicesIterator(), "devices"),
      zdo: /* @__PURE__ */ __name(() => zdoSender(this.#adapter), "zdo"),
      publish: /* @__PURE__ */ __name((payload) => this.#respond(payload), "publish"),
      now: this.#now,
      wall: this.#wall,
      setTimeout: this.#setTimeout,
      clearTimeout: this.#clearTimeout,
      fault: /* @__PURE__ */ __name((error) => this.#fault(error), "fault")
    });
  }
  /** An answer of the read channel, marked like the batches and never retained. */
  async #respond(payload) {
    if (!this.#started) return;
    if (typeof this.#mqtt.isConnected === "function" && !this.#mqtt.isConnected()) return;
    await this.#mqtt.publish(RESPONSE_TOPIC, payload, {
      clientOptions: { retain: false, qos: 0 },
      skipLog: true,
      meta: { isEntityState: true }
    });
  }
  /** The coordinator diagnostics adapters, each on its own (diagnostics.ts). */
  #installDiagnostics() {
    const hub = new DiagnosticsHub(this.#diagnosticsSpecs ?? COORDINATOR_DIAGNOSTICS, {
      adapter: this.#adapter,
      adapterName: this.#adapterName,
      emit: /* @__PURE__ */ __name((event) => this.#emit(event), "emit"),
      fault: /* @__PURE__ */ __name((error) => this.#fault(error), "fault"),
      info: /* @__PURE__ */ __name((message) => {
        try {
          this.#logger.info(`${NAME}: ${message}`);
        } catch {
        }
      }, "info"),
      warn: /* @__PURE__ */ __name((message) => this.#warn(message), "warn"),
      wall: this.#wall,
      now: this.#now,
      setTimeout: this.#setTimeout,
      clearTimeout: this.#clearTimeout,
      ieeeOf: /* @__PURE__ */ __name((nwk) => this.#ieeeByNwk.get(nwk) ?? null, "ieeeOf"),
      remember: /* @__PURE__ */ __name((ieee, nwk) => this.#remember(ieee, nwk), "remember"),
      frame: /* @__PURE__ */ __name((p, rssi, t, mono) => {
        this.#rawSeen = true;
        this.#frameRx(p, rssi, t, mono);
      }, "frame"),
      urgent: /* @__PURE__ */ __name(() => this.#flushNow(), "urgent"),
      hasStream: /* @__PURE__ */ __name(() => this.#reader !== null, "hasStream"),
      capabilitiesChanged: /* @__PURE__ */ __name(() => this.#reportCapabilities(), "capabilitiesChanged")
    });
    this.#diagnostics = hub;
    hub.install();
  }
  #guard(fn) {
    try {
      fn();
    } catch (error) {
      this.#fault(error);
    }
  }
  #snapshotAddresses() {
    for (const device of this.#zigbee.devicesIterator()) {
      try {
        this.#addressOf(device);
      } catch (error) {
        this.#fault(error);
      }
    }
  }
  #addressOf(device, onlyIfNew = false) {
    if (device?.zh?.type === "Coordinator") return;
    const ieee = ieeeOf(device?.ieeeAddr);
    const nwk = nwkOf(device?.zh?.networkAddress);
    if (ieee === null || nwk === null) return;
    if (onlyIfNew && this.#ieeeByNwk.get(nwk) === ieee) return;
    this.#remember(ieee, nwk);
    this.#emit({ type: "address_seen", t: this.#wall(), ieee, nwk });
  }
  #remember(ieee, nwk) {
    const old = this.#nwkByIeee.get(ieee);
    if (old !== void 0 && old !== nwk && this.#ieeeByNwk.get(old) === ieee) this.#ieeeByNwk.delete(old);
    const other = this.#ieeeByNwk.get(nwk);
    if (other !== void 0 && other !== ieee) this.#nwkByIeee.delete(other);
    this.#ieeeByNwk.delete(nwk);
    this.#ieeeByNwk.set(nwk, ieee);
    this.#nwkByIeee.set(ieee, nwk);
    while (this.#ieeeByNwk.size > MAX_ADDRESSES) {
      const [oldestNwk, oldestIeee] = this.#ieeeByNwk.entries().next().value;
      this.#ieeeByNwk.delete(oldestNwk);
      if (this.#nwkByIeee.get(oldestIeee) === oldestNwk) this.#nwkByIeee.delete(oldestIeee);
    }
  }
  /** Fallback for adapters without a readable raw stream: LQI per device message. */
  #onDeviceMessage(data) {
    if (this.#rawSeen || this.#diagnostics?.deliversFrames() === true) return;
    const device = data?.device;
    if (device?.zh?.type === "Coordinator") return;
    const nwk = nwkOf(device?.zh?.networkAddress);
    if (nwk === null) return;
    const ieee = ieeeOf(device?.ieeeAddr);
    const lqi = intIn(data.linkquality, 0, 255);
    this.#emit({
      type: "frame_rx",
      t: this.#wall(),
      nwk,
      ...ieee === null ? {} : { ieee },
      ...lqi === null ? {} : { lqi }
    });
  }
  // ------------------------------------------------------------------ adapter hooks
  #findAdapter() {
    for (const device of this.#zigbee.devicesIterator()) {
      const zh = device?.zh;
      const endpoints = zh?.endpoints;
      const first = Array.isArray(endpoints) ? endpoints[0] : void 0;
      const adapter = zh?.constructor?.adapter ?? first?.constructor?.adapter;
      if (adapter !== null && typeof adapter === "object") return adapter;
    }
    return null;
  }
  #installHooks() {
    const adapter = this.#findAdapter();
    if (adapter === null) {
      this.#warn("no adapter found; requests and the raw stream are not observed");
      return;
    }
    this.#adapter = adapter;
    this.#adapterName = adapter.constructor?.name ?? "unknown";
    const prior = adapter[MARK];
    if (typeof prior?.retire === "function") {
      try {
        prior.retire(this.constructor.name);
      } catch (error) {
        this.#fault(error);
      }
    }
    this.#token = { retire: /* @__PURE__ */ __name((newerName) => this.#retire(newerName), "retire") };
    Object.defineProperty(adapter, MARK, {
      value: this.#token,
      writable: true,
      configurable: true,
      enumerable: false
    });
    const onError = /* @__PURE__ */ __name((error) => this.#fault(error), "onError");
    const send = installWatch(
      adapter,
      "sendZclFrameToEndpoint",
      {
        before: /* @__PURE__ */ __name((args) => this.#beginRequest(args), "before"),
        after: /* @__PURE__ */ __name((state, value, error, failed) => this.#finishRequest(state, value, error, failed), "after")
      },
      onError
    );
    if (send !== null) {
      this.#hooks.push(send);
      this.#roundTrips = true;
    }
    const zstack = this.#adapterName === "ZStackAdapter";
    if (zstack) {
      const attempts = installWatch(
        adapter,
        "sendZclFrameToEndpointInternal",
        { before: /* @__PURE__ */ __name((args) => this.#attempt(args[4]), "before"), after: /* @__PURE__ */ __name(() => void 0, "after") },
        onError
      );
      if (attempts !== null) {
        this.#hooks.push(attempts);
        this.#attempts = true;
        const confirms = installWatch(
          adapter,
          "dataRequest",
          {
            before: /* @__PURE__ */ __name(() => this.#beginDataRequest(), "before"),
            after: /* @__PURE__ */ __name((state, value, error, failed) => this.#finishDataRequest(state, value, error, failed), "after")
          },
          onError
        );
        if (confirms !== null) {
          this.#hooks.push(confirms);
          this.#confirms = true;
        }
      }
    }
    const transport = adapter.transport;
    if (!zstack) {
      this.#streamReason = `adapter ${this.#adapterName} offers no Z-Stack byte stream`;
    } else if (!canListen(transport)) {
      this.#streamReason = "zigbee-herdsman offers no adapter.transport (before 11.0.0)";
    } else {
      this.#reader = new UnpiReader(this.#onRawFrame, onError);
      if (typeof transport.prependListener === "function") transport.prependListener("data", this.#onRawData);
      else transport.on("data", this.#onRawData);
      this.#transport = transport;
    }
  }
  /** Send what is pending at once: Zigbee2MQTT may stop right after this event. */
  #flushNow() {
    const batcher = this.#batcher;
    if (this.#started && batcher !== null) void batcher.flush().catch((error) => this.#fault(error));
  }
  #uninstallHooks() {
    for (let i = this.#hooks.length - 1; i >= 0; i--) restore(this.#hooks[i], (e) => this.#fault(e));
    this.#hooks = [];
    try {
      if (this.#transport !== null) unlisten2(this.#transport, "data", this.#onRawData);
    } catch (error) {
      this.#fault(error);
    }
    this.#transport = null;
    this.#reader = null;
    try {
      const adapter = this.#adapter;
      if (adapter !== null && this.#token !== null && adapter[MARK] === this.#token) delete adapter[MARK];
    } catch (error) {
      this.#fault(error);
    }
    this.#token = null;
    this.#roundTrips = false;
    this.#attempts = false;
    this.#confirms = false;
    this.#current = null;
    this.#pending.clear();
    this.#sent.clear();
    this.#open.clear();
  }
  #beginRequest(args) {
    const frame = args[3] !== null && typeof args[3] === "object" ? args[3] : null;
    const request = {
      ieee: ieeeOf(args[0]),
      frame,
      start: this.#now(),
      calls: 0,
      firstAt: null,
      prev: frame === null ? void 0 : this.#frames.get(frame),
      confirms: [],
      nwk: nwkOf(args[1]),
      cluster: frame?.cluster?.ID,
      tsn: intIn(
        frame?.header?.transactionSequenceNumber,
        0,
        255
      ),
      answer: null
    };
    if (frame !== null) this.#frames.set(frame, request);
    this.#noteSent(request.nwk, frame);
    this.#openRequest(request);
    return request;
  }
  /** Wait for the frame that answers `request`; #finishRequest ends that. */
  #openRequest(request) {
    if (request.nwk === null || request.tsn === null) return;
    let waiting = this.#open.get(request.nwk);
    if (waiting === void 0) {
      if (this.#open.size >= MAX_ADDRESSES) return;
      waiting = /* @__PURE__ */ new Set();
      this.#open.set(request.nwk, waiting);
    }
    if (waiting.size < MAX_OPEN) waiting.add(request);
  }
  #closeRequest(request) {
    if (request.nwk === null) return;
    const waiting = this.#open.get(request.nwk);
    if (waiting?.delete(request) && waiting.size === 0) this.#open.delete(request.nwk);
  }
  /** Keep the way of a frame that answers a waiting request (herdsman resolves right after). */
  #noteAnswer(p) {
    if (p.wasBroadcast || p.zcl === null || p.macSrc === null || p.radius === null) return;
    const waiting = this.#open.get(p.srcAddr);
    if (waiting === void 0) return;
    for (const request of waiting) {
      if (request.tsn === p.zcl.tsn && request.cluster === p.clusterId)
        request.answer = { last_hop: p.macSrc, radius: p.radius };
    }
  }
  /** Remember a cluster request of ours: the device's answer carries OUR TSN, not its own. */
  #noteSent(nwk, frame) {
    const header = frame?.header;
    const tsn = intIn(header?.transactionSequenceNumber, 0, 255);
    if (nwk === null || tsn === null || header?.frameControl?.frameType !== 1) return;
    const cluster = frame.cluster?.ID;
    let list = this.#sent.get(nwk);
    if (list === void 0) {
      if (this.#sent.size >= MAX_ADDRESSES) return;
      list = [];
      this.#sent.set(nwk, list);
    }
    const now = this.#now();
    while (list.length > 0 && now - list[0].at > SENT_TTL_MS) list.shift();
    if (list.length >= SENT_MAX) list.shift();
    list.push({ cluster, tsn, at: now });
  }
  /** Is this cluster frame the answer to one of our own requests? Consumes the match. */
  #isOurAnswer(p) {
    if (p.zcl === null || p.zcl.type !== 1) return false;
    const list = this.#sent.get(p.srcAddr);
    if (list === void 0) return false;
    const now = this.#now();
    const tsn = p.zcl.tsn;
    const i = list.findIndex((s) => s.tsn === tsn && s.cluster === p.clusterId && now - s.at <= SENT_TTL_MS);
    if (i < 0) return false;
    list.splice(i, 1);
    if (list.length === 0) this.#sent.delete(p.srcAddr);
    return true;
  }
  #attempt(frame) {
    if (frame === null || typeof frame !== "object") return;
    const request = this.#frames.get(frame);
    if (request === void 0) return;
    request.calls++;
    request.firstAt ??= this.#now();
    this.#current = request;
    queueMicrotask(() => {
      if (this.#current === request) this.#current = null;
    });
  }
  #beginDataRequest() {
    const request = this.#current;
    this.#current = null;
    return request === null ? null : { request, start: this.#now() };
  }
  #finishDataRequest(state, value, error, failed) {
    if (state === null || state.request.confirms.length >= MAX_CONFIRMS) return;
    const confirm = { ms: ms(this.#now() - state.start) };
    if (failed) {
      confirm.failure = dataRequestFailure(error);
      const status = confirm.failure === "srsp_rejected" ? srspStatus(error) : null;
      if (status !== null) confirm.srsp_status = status;
    } else if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255)
      confirm.status = value;
    else if (value === DATA_CONFIRM_TIMEOUT || value === null) confirm.failure = "no_confirm";
    else confirm.failure = "error";
    state.request.confirms.push(confirm);
  }
  #finishRequest(request, value, error, failed) {
    if (request === null) return;
    this.#closeRequest(request);
    if (request.frame !== null && this.#frames.get(request.frame) === request) {
      if (request.prev) this.#frames.set(request.frame, request.prev);
      else this.#frames.delete(request.frame);
    }
    if (request.ieee === null) return;
    let outcome;
    if (failed) outcome = classifyError(error);
    else if (value === void 0 || value === null)
      outcome = null;
    else outcome = "ok";
    if (outcome === null) return;
    const event = { type: "request_done", t: this.#wall(), ieee: request.ieee, outcome };
    if (outcome === "ok") event.rtt_ms = ms(this.#now() - request.start);
    if (request.firstAt !== null) event.queue_ms = ms(request.firstAt - request.start);
    if (this.#attempts && request.calls > 0) event.retries = Math.min(request.calls - 1, 255);
    if (request.confirms.length > 0) event.confirms = request.confirms;
    if (outcome === "ok" && request.answer !== null) Object.assign(event, request.answer);
    this.#emit(event);
  }
  // ------------------------------------------------------------------ raw stream
  #onRawData = /* @__PURE__ */ __name((chunk) => {
    try {
      if (!this.#started || this.#reader === null) return;
      this.#chunkAt = this.#wall();
      this.#chunkMono = this.#now();
      this.#reader.push(chunk);
    } catch (error) {
      this.#fault(error);
    }
  }, "#onRawData");
  #onRawFrame = /* @__PURE__ */ __name((cmd0, cmd1, data) => {
    if (cmd0 === AF_INCOMING_MSG[0] && cmd1 === AF_INCOMING_MSG[1]) {
      const incoming = parseIncoming(data);
      if (incoming !== null) this.#onIncoming(incoming);
    } else if (cmd0 === ZDO_SRC_RTG_IND[0] && cmd1 === ZDO_SRC_RTG_IND[1]) {
      const route = parseSrcRtgInd(data);
      if (route !== null) this.#onRoute(route);
    } else if (cmd0 === SYS_RESET_IND[0] && cmd1 === SYS_RESET_IND[1]) {
      const reset = parseResetInd(data);
      if (reset !== null) this.#onReset(reset);
    } else if (cmd0 === ZDO_TC_DEV_IND[0] && cmd1 === ZDO_TC_DEV_IND[1]) {
      const join = parseTcDeviceInd(data);
      if (join !== null) this.#onJoin(join);
    }
    this.#diagnostics?.onUnpiFrame(cmd0, cmd1, data);
  }, "#onRawFrame");
  /**
   * The coordinator restarted. herdsman 11.4.2 and later stops Zigbee2MQTT after an
   * unexpected reset, so the batch goes out at once instead of at the next tick.
   * `expected` is herdsman's own flag, read before herdsman sees this frame (our
   * listener runs first); older versions have none and it is left out.
   */
  #onReset(r) {
    this.#rawSeen = true;
    const expected = this.#adapter?.resetExpected;
    this.#emit({
      type: "coordinator_reset",
      t: this.#chunkAt,
      reason: r.reason,
      ...r.transportRev === null ? {} : { transport_rev: r.transportRev },
      ...r.productId === null ? {} : { product_id: r.productId },
      ...r.majorRel === null ? {} : { major_rel: r.majorRel },
      ...r.minorRel === null ? {} : { minor_rel: r.minorRel },
      ...r.hwRev === null ? {} : { hw_rev: r.hwRev },
      ...typeof expected === "boolean" ? { expected } : {}
    });
    this.#flushNow();
  }
  #onJoin(j) {
    this.#rawSeen = true;
    this.#remember(j.ieee, j.nwk);
    this.#emit({ type: "device_join", t: this.#chunkAt, ieee: j.ieee, nwk: j.nwk, parent: j.parent });
  }
  /** Dropped UNPI frames since the last report, once per batch round. */
  #reportTransportErrors() {
    const reader = this.#reader;
    if (reader === null) return;
    const fcs = reader.fcsErrors - this.#reportedFcs;
    const length = reader.lengthErrors - this.#reportedLength;
    if (fcs <= 0 && length <= 0 || !this.#started || this.#batcher === null) return;
    this.#emit({ type: "transport_errors", t: this.#wall(), fcs, length });
    this.#reportedFcs = reader.fcsErrors;
    this.#reportedLength = reader.lengthErrors;
  }
  #onIncoming(p) {
    this.#rawSeen = true;
    let firstOfKind;
    if (p.trailing === INCOMING_TRAILER) firstOfKind = this.#trailerFrames++ === 0;
    else firstOfKind = this.#plainFrames++ === 0;
    if (firstOfKind) this.#reportCapabilities();
    this.#frameRx(p, null, this.#chunkAt, this.#chunkMono);
  }
  /** A received cluster frame (Z-Stack byte stream or EmberZNet callback), `t` wall and `mono` monotonic time. */
  #frameRx(p, rssi, t, mono) {
    if (p.srcAddr === 0) return;
    this.#noteAnswer(p);
    const ieee = this.#ieeeByNwk.get(p.srcAddr) ?? null;
    const own = countable(p) && !this.#isOurAnswer(p);
    this.#emit({
      type: "frame_rx",
      t,
      nwk: p.srcAddr,
      ...ieee === null ? {} : { ieee },
      lqi: p.linkQuality,
      ...rssi === null ? {} : { rssi },
      ...p.macSrc === null || p.radius === null ? {} : { last_hop: p.macSrc, radius: p.radius },
      broadcast: p.wasBroadcast,
      ...own && p.zcl !== null ? { src_ep: p.srcEndpoint, zcl_tsn: p.zcl.tsn } : {}
    });
    if (ieee !== null && this.#published && !p.wasBroadcast && isReportFrame(p)) this.#notePending(ieee, mono);
  }
  /** A report frame that should make Zigbee2MQTT publish the device's state. */
  #notePending(ieee, mono) {
    const first = this.#pending.get(ieee);
    if (first !== void 0 && mono - first <= PROC_STALE_MS) return;
    this.#pending.delete(ieee);
    while (this.#pending.size >= MAX_ADDRESSES) {
      const oldest = this.#pending.keys().next().value;
      this.#pending.delete(oldest);
    }
    this.#pending.set(ieee, mono);
  }
  #onRoute(route) {
    this.#rawSeen = true;
    this.#emit({ type: "route_record", t: this.#chunkAt, nwk: route.srcAddr, relays: route.relays });
  }
  // ------------------------------------------------------------------ capabilities
  #reportCapabilities() {
    const caps = {};
    const reasons = {};
    const set = /* @__PURE__ */ __name((name, state, reason) => {
      caps[name] = state;
      reasons[name] = reason;
    }, "set");
    const adapter = this.#adapterName ?? "unknown";
    const raw = this.#reader !== null;
    const noStream = this.#streamReason || "no readable Z-Stack byte stream";
    if (raw || this.#deviceMessages) {
      set("frames", "available", raw ? "Z-Stack byte stream" : "Zigbee2MQTT device messages (LQI only)");
    } else {
      set("frames", "unsupported", "no source for received frames");
    }
    if (!raw) {
      set("hops", "unsupported", noStream);
    } else if (this.#trailerFrames + this.#plainFrames === 0) {
      set("hops", "unknown", "no frame received yet");
    } else if (this.#plainFrames === 0) {
      set("hops", "available", "the firmware appends last hop and radius");
    } else if (this.#trailerFrames === 0) {
      set("hops", "unsupported", "the firmware appends no last hop and radius");
    } else {
      set("hops", "limited", "only some frames carry last hop and radius");
    }
    set("route_records", raw ? "available" : "unsupported", raw ? "Z-Stack source route indications" : noStream);
    set("coordinator_reset", raw ? "available" : "unsupported", raw ? "Z-Stack SYS_RESET_IND" : noStream);
    set("join_parent", raw ? "available" : "unsupported", raw ? "Z-Stack ZDO_TC_DEV_IND" : noStream);
    set(
      "sequence",
      raw ? "available" : "unsupported",
      raw ? "ZCL transaction numbers of received frames" : noStream
    );
    set("transport_errors", raw ? "available" : "unsupported", raw ? "dropped UNPI frames" : noStream);
    const processing = /* @__PURE__ */ __name((frames, none) => {
      if (!frames) return ["unsupported", none];
      if (!this.#published) return ["unsupported", "Zigbee2MQTT offers no publish event or entity lookup"];
      if (this.#attributeOutput)
        return ["unsupported", "advanced.output is attribute: no device state message to time"];
      return ["available", "report frame to published device state"];
    }, "processing");
    set("z2m_processing", ...processing(raw, noStream));
    const confirmState = this.#confirms ? "available" : "unsupported";
    const confirmReason = this.#confirms ? "Z-Stack AF_DATA_CONFIRM" : "only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)";
    set("send_status", confirmState, confirmReason);
    set("confirm_time", confirmState, confirmReason);
    set(
      "round_trips",
      this.#roundTrips ? "available" : "unsupported",
      this.#roundTrips ? `adapter ${adapter}` : "the adapter's send method was not found"
    );
    set(
      "retries",
      this.#attempts ? "available" : "unsupported",
      this.#attempts ? "Z-Stack send attempts" : "only the Z-Stack adapter reports send attempts"
    );
    set("rssi", "unsupported", "the coordinator reports no RSSI per frame");
    if (this.#reads !== null)
      set("read_requests", "available", "read of genBasic zclVersion on request of the core");
    else set("read_requests", "unsupported", "Zigbee2MQTT offers no MQTT message event or device list");
    if (this.#reads === null)
      set("table_requests", "unsupported", "Zigbee2MQTT offers no MQTT message event or device list");
    else if (zdoSender(this.#adapter) === null)
      set("table_requests", "unsupported", `adapter ${adapter} offers no ZDO send (sendZdo)`);
    else set("table_requests", "available", "Mgmt_Lqi and Mgmt_Rtg pages on request of the core");
    this.#diagnostics?.capabilities(set, processing);
    const key = JSON.stringify(caps);
    if (key === this.#lastCaps) return;
    this.#lastCaps = key;
    this.#emit({ type: "capabilities", t: this.#wall(), caps, reasons });
  }
};
function srspStatus(error) {
  const message = `${error?.message ?? error ?? ""}`;
  const match = /failed with status '\(0x([0-9a-f]{2}):/i.exec(message);
  return match ? Number.parseInt(match[1], 16) : null;
}
__name(srspStatus, "srspStatus");
function dataRequestFailure(error) {
  const message = `${error?.message ?? error ?? ""}`;
  if (/^SRSP - /.test(message)) return "srsp_timeout";
  if (/failed with status/.test(message)) return "srsp_rejected";
  return "error";
}
__name(dataRequestFailure, "dataRequestFailure");
function describe2(error) {
  const e = error;
  return `${e?.stack ?? e?.message ?? error}`;
}
__name(describe2, "describe");
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CONFIG_TOPIC,
  EVENTS_TOPIC,
  REQUEST_TOPIC,
  RESPONSE_TOPIC,
  dataRequestFailure,
  srspStatus
});
module.exports = module.exports.default;
