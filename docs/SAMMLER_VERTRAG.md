# Collector contract v1

**English** | [Deutsch](SAMMLER_VERTRAG.de.md)

Interface between `azd_collector` (in Zigbee2MQTT) and the core. Authoritative are the JSON schema [`collector_batch_v1.json`](../core/src/azd_core/schemas/collector_batch_v1.json), the parser [`contract.py`](../core/src/azd_core/ingest/contract.py) and the normaliser [`normalizer.py`](../core/src/azd_core/ingest/normalizer.py).

## Transport

| Item | Definition |
|---|---|
| Topic | `<base_topic>/bridge/azd/events` (`EVENTS_TOPIC = "bridge/azd/events"`); the core subscribes to it per instance in `Core.start()` |
| QoS | 0 or 1 (according to the schema description) |
| Retained | never; retained messages received by the core are discarded |
| Payload | one JSON object (UTF-8) per message = one batch |

## Behaviour of the collector `azd_collector`

Adds to the contract what the collector (`z2m_extension/`) actually delivers. Installation: [SAMMLER_INSTALLATION.md](SAMMLER_INSTALLATION.md).

| Item | Behaviour |
|---|---|
| Tick | one batch every 5 s or immediately at 500 events; at most 500 events per batch |
| Buffer | at most 10,000 waiting events; further ones are discarded and reported as `dropped` in the next batch |
| Sign of life | without events, a batch with an empty `events` list every minute |
| Broker not connected | nothing is handed over; the events stay in the buffer, `seq` only counts on after the handover to MQTT |
| Delivery | best effort: if a publication only fails in the MQTT client, Zigbee2MQTT swallows the error; the batch is then missing, without a gap in `seq` |
| QoS / Retained | QoS 0, never retained |
| Zigbee2MQTT interface | batches carry `meta.isEntityState`; Zigbee2MQTT 2.x therefore does not pass them on to browser windows of its interface (the only evaluation of the marker) |
| `collector.id` | random UUID per start of the extension |

| Event | Source | Notes |
|---|---|---|
| `frame_rx` | Z-Stack: `AF_INCOMING_MSG` (`0x44 0x81`) from the coordinator's byte stream (`adapter.transport`, public from zigbee-herdsman 11.0.0). EmberZNet: wrapper around `adapter.ezsp.ezspIncomingMessageHandler` (LQI and `rssi` = `lastHopRssi`, no `last_hop`/`radius`; ZDO profile `0` as well as multicast and broadcast loopback are left out). Other adapters: device messages of Zigbee2MQTT (LQI only). | `t` = reception of the data block at the host (EmberZNet: call of the callback). `last_hop` and `radius` only if the firmware appends the three bytes after the payload. Frames of the coordinator itself are left out. `ieee` comes from the collector's own address table (from `address_seen` and `device_join`) and is missing for an unknown address. `src_ep` and `zcl_tsn` (report numbering) only for frames the device created itself: unicast, no group, not Green Power (`0x0021`), ZCL frame type 0 or 1, no global response command (`0x01`, `0x04`, `0x07`, `0x09`, `0x0b`, `0x0d`, `0x10`, `0x12`, `0x14`, `0x16`) and no response to an own cluster-specific request (same TSN and same cluster within 30 s, at most 8 remembered per device). The TSN follows the frame control byte or the manufacturer code (bit 2). Rules from the former project (`z2m_ha_timing.js`, `countable`). |
| `request_done` | wrapper around `sendZclFrameToEndpoint` of the adapter | `rtt_ms` = call to response, including the queue. `queue_ms` and `retries` only with the Z-Stack adapter (calls of `sendZclFrameToEndpointInternal`). `confirms` only with the Z-Stack adapter: a wrapper around its `dataRequest` measures per data request the time until `AF_DATA_CONFIRM` and reads its status (return value of `dataRequest`; `9999` = no confirmation within the deadline → `no_confirm`). If `dataRequest` throws, `failure` is `srsp_timeout` (herdsman: `SRSP - AF - dataRequest after …ms`), `srsp_rejected` (`… failed with status '(0x11: BUFFER_FULL)' …`, the code is then in `srsp_status`) or `error`. `ms` starts at the call of `dataRequest` and thus also includes herdsman's waiting time for ZNP access and the SRSP response, not only the radio time. Like `request_done` itself, the confirmations of requests without an expected response are missing; `send_status_counts` therefore only counts requests with a response or error and overstates the share of errors. Matching: herdsman calls `dataRequest` synchronously within the attempt `sendZclFrameToEndpointInternal` (checked in 11.3.0 and 11.4.2); a `dataRequest` outside an observed attempt is not matched to any request. `last_hop` and `radius` (Z-Stack only) come from the received frame with the address, cluster and ZCL transaction number of the request, the last one before herdsman resolves it; without such a frame they are missing. Requests without an expected response and rejections in inter-PAN mode produce no event. |
| `route_record` | Z-Stack: `ZDO_SRC_RTG_IND`. EmberZNet: `ezspIncomingRouteRecordHandler` with `last_hop_lqi`/`last_hop_rssi` of the hop that handed the route record to the coordinator; the EUI of the source goes into the collector's address table. | EmberZNet: order of the relays as delivered, assumed in the direction of the Zigbee specification (index 0 closest to the source), not confirmed on hardware. Z-Stack: relays unchanged in the order in which Z-Stack delivers them in `relaylist` (no re-sorting, `parseSrcRtgInd` in `z2m_extension/src/unpi.ts`); with more than 32 relays only the first 32. Direction: index 0 is the relay closest to the source (for an end device its parent), the last element the neighbour of the coordinator, as in the route record of the Zigbee specification (R23 §3.4.5.3.2). That Z-Stack keeps this order is confirmed on a production network: parent = index 0 for 31 of 31 end devices, all 54 chains with at least two relays complete in this direction (recording of a production network with Z-Stack from 2026-12-22) |
| `address_seen` | at start all known devices except the coordinator, then announcements and address changes, also join and interview if the address is new | |
| `coordinator_reset` | Z-Stack: `SYS_RESET_IND` (`0x41 0x80`; payload like herdsman `resetInd`: `reason`, `transportrev`, `productid`, `majorrel`, `minorrel`, `hwrev`) | `t` = reception of the data block. Missing bytes after `reason` are left out. `expected` = herdsman's own flag `resetExpected`, read before herdsman processes the frame (the collector listens first); herdsman 11.3.0 does not have it, then the field is missing. The batch goes out immediately, not only at the next tick: since herdsman 11.4.2 Zigbee2MQTT stops after an unexpected restart. |
| `device_join` | Z-Stack: `ZDO_TC_DEV_IND` (`0x45 0xCA`; `nwkaddr` u16, `extaddr` 8 bytes little-endian, `parentaddr` u16, like herdsman `tcDeviceInd`). EmberZNet: `ezspTrustCenterJoinHandler` (`parentOfNewNodeId`), with `source: "ember"`; not for `DEVICE_LEFT` and not for a refused join (`DENY_JOIN`). | `parent` = NWK of the parent at join (`0` = coordinator). The address also goes into the own address table. |
| `state_published` | Z-Stack byte stream and Zigbee2MQTT event `onMQTTMessagePublished` | Start: a frame from the byte stream that normally triggers a state (attribute report `0x0a` or cluster-specific command, not OTA `0x0019`/Green Power, no broadcast), the first per device. End: the next publication with `meta.isEntityState` on `<base_topic>/<name>` (not `bridge/…`) whose name `zigbee.resolveEntity` maps to this device. With `advanced.output: attribute` Zigbee2MQTT only publishes `<name>/<attribute>`; the collector then reports `z2m_processing` as `unsupported`. `proc_ms` = difference; above 10 s it is discarded. Only topic and options are read, never the payload (it contains sensor readings). A `debounce` setting shows up as a longer processing time. |
| `transport_errors` | Z-Stack: the own UNPI reader | counters since the previous report, at most once per batch round and only if something changed: `fcs` = frame candidates with a wrong checksum, `length` = length field above 250. A single disturbed spot can yield several candidates, because the reader searches on one byte after the discarded start byte. |
| `message_sent` | EmberZNet: `ezspMessageSentHandler`, only unicast `DIRECT` to a device (not `0`), not ZDO | `status` = `SLStatus` (32 bit, own value range, never mixed with Z-Stack codes). `ms` = time from the call of `ezspSendUnicast` to this callback, matched via `messageTag`, destination, cluster and profile (at most 256 open sends, 60 s); missing if the send was not observed. `ieee` from the collector's address table, missing for an unknown address. |
| `ash_errors` | EmberZNet: counters `adapter.ezsp.ash.counters` (read only) | increase per counter since the previous report, at most once per batch round and only if something grew. Only error counters are counted: `rxCrcErrors`, `rxCommErrors`, `rxTooShort`, `rxTooLong`, `rxBadControl`, `rxBadLength`, `rxBadAckNumber`, `rxNoBuffer`, `rxDuplicates`, `rxOutOfSequence`, `rxAckTimeouts`, `rxCancelled`, `txCancelled`, `rxNakFrames`, `txNakFrames`, `rxReDataFrames`, `txReDataFrames`. herdsman resets the counters every hour (`readAndClearCounters`); a wrapper around it takes the increase right before. A smaller value without this wrapper (restart of the ASH layer) counts as a new start, never as a negative increase. |
| `ncp_error` | EmberZNet: event `fatalError` of the ASH layer (`source: "ash"`) and `ncpNeedsResetAndInit` of the EZSP layer (`source: "ezsp"`) | `status` = `EzspStatus`. If the reset request of the EZSP layer follows an ASH error within 1 s with the same status, it is the same disturbance and is not reported again. The ASH counters are reported first; the batch goes out immediately. |
| `stack_status` | EmberZNet: `ezspStackStatusHandler` | `status` = `SLStatus` (e.g. `0x0015` network up, `0x0016` network down, `0x0C18`/`0x0C19` join open/closed, `0x0C17` channel change). The batch goes out immediately. |
| `network_status` | EmberZNet: `ezspIncomingNetworkStatusHandler` (network status command, superset of `ezspIncomingRouteErrorHandler`, which is therefore not observed) | `nwk` = affected node, `code` = status code of the Zigbee specification (8 bit, e.g. `0x0B` many-to-one route error). |
| `capabilities` | at start and on every change | Names: `frames`, `hops`, `route_records`, `round_trips`, `retries`, `rssi`, `send_status`, `confirm_time`, `coordinator_reset`, `join_parent`, `sequence`, `z2m_processing`, `transport_errors`, `ash_errors`, `ncp_errors`, `stack_status`, `network_status`, `zerostack` (`unknown` until checked by the user, then `available` with `MT_CAP_ZS`, otherwise `unsupported`; without a Z-Stack adapter with usable ZNP access, `unsupported` straight away), `read_requests` (the [request channel](#request-channel) is ready; `unsupported` if Zigbee2MQTT offers no MQTT message event or no device list; an older collector does not report the name), `table_requests` (the request channel also answers [table queries](#table-queries) for the map scan; additionally `unsupported` if the adapter offers no `sendZdo` with `hasZdoMessageOverhead`; older collectors do not report the name). `rssi` is `unsupported` with Z-Stack; while the ZeroStack telemetry reads the device table, `limited` (only the last radio frame per device), while reading is paused after errors, `unknown` with the reason "the coordinator's device table cannot be read right now; it is tried again later" (the source exists, it is just not readable at the moment; older collectors then report `unsupported`). `reasons` names the reason. With EmberZNet `hops`, `retries`, `coordinator_reset` and `transport_errors` are always `unsupported` (EmberZNet delivers neither last hop, radius nor retries per request). Each EmberZNet source is set up separately: if a method or a field of the EZSP or ASH layer is missing, only the corresponding capability reports `unsupported` with a reason. Without `adapter.transport` (herdsman before 11.0.0) or with an adapter other than Z-Stack, all capabilities that need the byte stream report `unsupported` with a reason; response times, send status (Z-Stack only) and frames from device messages keep running. |

### Coordinator diagnostics adapters

Coordinator-specific sources hook into the collector through one common interface (`z2m_extension/src/diagnostics.ts`): today EmberZNet (`ember.ts`) and ZeroStack (`zerostack.ts`). The Z-Stack byte stream and the request hooks belong to the collector itself; adapters receive its frames (`onUnpiFrame`). A new adapter is one file exporting a `DiagnosticsAdapter` and one entry in `z2m_extension/src/coordinators.ts`; the order there decides which capabilities override which.

| Part | Behaviour |
|---|---|
| Selection | `create` decides from zigbee-herdsman's running objects whether the adapter applies (EmberZNet: adapter `EmberAdapter`, then each EZSP/ASH source on its own; ZeroStack: always, it answers the core's check on any coordinator). What the coordinator can do is learned from its answers (ZeroStack: bit `MT_CAP_ZS` of `SYS_PING`) and only after a request of the core, never from a firmware version number. If `create` returns nothing or fails, `absent` reports the adapter's capabilities as `unsupported` (EmberZNet: `ash_errors`, `ncp_errors`, `stack_status`, `network_status`). |
| Hooks | `install` (sends nothing to the coordinator), `capabilities`, optional `deliversFrames`, `drain` (once per batch round), `onUnpiFrame`, `onConfig` (the JSON object of the [config channel](#zerostack)), and `stop`/`retire`. |
| Fault isolation | Every call into an adapter is guarded: what it throws is a counted collector fault, the other adapters, Zigbee2MQTT's send path and the stream herdsman reads continue unchanged. The capabilities of an adapter are checked first (name not empty, state one of the four, reason a string); if it throws or reports anything else, none of its capabilities is taken, so the `capabilities` event stays valid. `stop` waits at most 5 s per adapter (ZeroStack itself needs at most 3 s for `want = 0`). Rejected or unknown answers of the coordinator are handled inside the adapter (ZeroStack: `check_error`, state `error`, `status_0xNN`, `malformed`, `timeout`; see below). |

Wire format: unchanged by this structure; only the order of the keys inside `caps`/`reasons` may differ (adapter capabilities come after the collector's own); JSON objects have no order and the core reads them as such.

## Batch envelope

| Field | Type | Required | Meaning |
|---|---|---|---|
| `schema` | str | yes | always `azd.collector.batch` |
| `version` | int | yes | always `1` |
| `collector.id` | str, not empty | yes | random ID of the collector run; new at every start of Zigbee2MQTT |
| `collector.version` | str | yes | collector version (project `VERSION`) |
| `seq` | int `>= 0` | yes | counts the batches of this run without gaps from `0` |
| `sent_at` | int (UTC ms) | yes | time of sending |
| `dropped` | int `>= 0` | no, `0` | events discarded by the collector since the previous batch (buffer full) |
| `events` | list | yes | events |

If the envelope is invalid, the whole batch is rejected (`ContractError`). This applies to: more than 1 MiB (`MAX_BATCH_BYTES`), not UTF-8 or not JSON, nested too deeply, `NaN`/`Infinity` anywhere, not an object, wrong `schema`/`version` or faulty fields. Additional fields are ignored.

## Event types

Every event is an object with `type` (str). Common required field of known types: `t` (int, UTC ms, `>= 0`). `nwk` values: int `0..65535`. IEEE: `^0x[0-9a-fA-F]{16}$` – the parser also requires the lower-case prefix `0x` and normalises to lower case. Optional fields may be missing or `null`.

| `type` | Field | Type / range | Required |
|---|---|---|---|
| `frame_rx` | `nwk` | NWK of the sender | yes |
| | `ieee` | IEEE or `null` | no |
| | `lqi` | int `0..255` | no |
| | `rssi` | int `-128..127` (dBm) | no |
| | `last_hop` | NWK of the node that handed the frame to the coordinator (MAC source) | no |
| | `radius` | int `0..255`, remaining NWK radius on arrival | no |
| | `broadcast` | bool (only `true`/`false`), default `false` | no |
| | `src_ep` | int `0..255`, source endpoint; only together with `zcl_tsn` | no |
| | `zcl_tsn` | int `0..255`, ZCL transaction sequence number; only together with `src_ep` | no |
| `request_done` | `ieee` | IEEE | yes |
| | `outcome` | `ok`, `timeout`, `no_route`, `no_ack`, `expired`, `busy`, `other` | yes |
| | `rtt_ms` | number `>= 0` | no |
| | `queue_ms` | number `>= 0` | no |
| | `retries` | int `0..255` | no |
| | `confirms` | list (max. 16) of objects `{ms, status}` or `{ms, failure}`, in the order of the data requests | no |
| | `last_hop` | NWK of the last hop of the frame that carried the answer; only with `outcome` `ok` | no |
| | `radius` | int `0..255`, NWK radius left on arrival of that frame | no |
| `route_record` | `nwk` | NWK of the sender | yes |
| | `relays` | list of NWK, max. 32, relay closest to the source first (direction source → coordinator) | yes |
| | `last_hop_lqi` | int `0..255`, LQI of the last hop (EmberZNet) | no |
| | `last_hop_rssi` | int `-128..127` (dBm), RSSI of the last hop (EmberZNet) | no |
| `address_seen` | `ieee` | IEEE | yes |
| | `nwk` | NWK | yes |
| `capabilities` | `caps` | object name → `available`/`limited`/`unsupported`/`unknown` | yes |
| | `reasons` | object name → text, default `{}` | no |
| `coordinator_reset` | `reason` | int `0..255`, reason byte | yes |
| | `transport_rev`, `product_id`, `major_rel`, `minor_rel`, `hw_rev` | int `0..255` | no |
| | `expected` | bool | no |
| `device_join` | `ieee` | IEEE | yes |
| | `nwk` | NWK of the device | yes |
| | `parent` | NWK of the parent (`0` = coordinator) | yes |
| | `source` | text: missing (Z-Stack) or `ember` | no |
| `state_published` | `ieee` | IEEE | yes |
| | `proc_ms` | number `>= 0` | yes |
| `transport_errors` | `fcs`, `length` | int `0..2^31-1` | yes |
| `message_sent` | `nwk` | NWK of the destination | yes |
| | `ieee` | IEEE or `null` | no |
| | `status` | int `0..2^32-1`, EmberZNet `SLStatus` | yes |
| | `ms` | number `>= 0` | no |
| `ash_errors` | `counts` | object counter name (not empty, at most 32) → int `0..2^31-1` | yes |
| `ncp_error` | `source` | `ash` or `ezsp` | yes |
| | `status` | int `0..255`, `EzspStatus` | yes |
| `stack_status` | `status` | int `0..2^32-1`, EmberZNet `SLStatus` | yes |
| `network_status` | `nwk` | NWK of the affected node | yes |
| | `ieee` | IEEE or `null` | no |
| | `code` | int `0..255`, status code of the Zigbee specification | yes |
| `zerostack` | `detected` | `unknown`, `yes`, `no`, `unavailable` | yes |
| | `checked_at` | UTC ms of the last check or `null` | no |
| | `check_error` | text (≤ 200) or `null` | no |
| | `telemetry` | bool, desired state | yes |
| | `topo_interval` | int `60..3600` (s) | yes |
| | `state` | `off`, `starting`, `on`, `unsupported`, `refused`, `error` | yes |
| | `have` | int `0..255`, granted bits | no |
| | `features` | int `0..2^32-1` | no |
| | `nodes`, `topo_n` | int `0..65535` | no |
| | `topo_at` | UTC ms of the last table read | no |
| | `topo_off`, `dup_off` | bool | no |
| | `topo_error`, `dup_error` | short code `[a-z0-9_]{1,32}` | no |
| | `topo_fails`, `dup_fails` | integer ≥ 1 | no |
| | `topo_retry_at`, `dup_retry_at` | epoch ms | no |
| `zs_link` | `ieee` | IEEE | yes |
| | `n`, `sent`, `fail`, `noack`, `aps`, `rssi_n` | int `0..2^31-1`; `sent ≤ n`, `fail ≤ n`, `noack ≤ sent`, `rssi_n ≤ sent − noack` | yes |
| | `mac` | list of 4 int: sent frames with 0, 1, 2, ≥ 3 MAC retries; sum = `sent` | yes |
| | `rssi_sum` | int, sum of the `rssi_n` signal values (`-128 · rssi_n ≤ rssi_sum ≤ 127 · rssi_n`) | yes |
| | `rssi_min`, `rssi_last` | int `-128..127` (dBm); only with `rssi_n > 0`; `rssi_min` at most the mean and `rssi_last` | no |
| `zs_topology` | `generation` | int `0..65535` | yes |
| | `pages` | int `1..64` | yes |
| | `entries` | list (max. 1024) of `{ieee, last_hop, rssi, lqi, hops, hops_kind, age_s}`; `last_hop` = IEEE, `"self"` (direct) or `null`; `rssi` `-128..127`, `lqi` `0..255` required, `hops` `0..255`, `hops_kind` `0..2`, `age_s` `0..65534` optional | yes |
| `zs_duplicates` | `overflow` | int `0..65535`, overflowed counters | yes |
| | `entries` | list (max. 32) of `{ieee, aps, nwk}`, each int `0..255` | yes |

Entry in `confirms`: `ms` (number `>= 0`, required) and exactly one of `status` (int `0..255`, Z-Stack value range) and `failure` (`no_confirm`, `srsp_timeout`, `srsp_rejected`, `error`; an unknown text is read as `error`); with `failure` optionally `srsp_status` (int `0..255`, status of the rejecting SRSP). `null` is not allowed in an entry. If an entry violates this, the whole `request_done` is invalid.

Capability names in `caps` must not be empty.

**Forward compatibility:** Unknown `type` values are allowed by the schema; the parser keeps them as `UnknownEvent`, the normaliser counts them (`events_unknown_type`) and does not evaluate them.

**Extensions within v1:** New fields and event types are only added as optional; `version` stays `1`. An older core without this extension ignores the new fields (`src_ep`, `zcl_tsn`, `confirms`) and counts the new types (`coordinator_reset`, `device_join`, `state_published`, `transport_errors`) as unknown; no batch and no known event is discarded because of this. An older collector does not send the fields; the core then does not produce the corresponding observations. New values of existing enumerations (e.g. of `outcome`) are not a compatible extension, because an older core discards the event as invalid; that is why the collector still reports an SRSP failure as `outcome: "other"`. Tests: `tests/core/test_collector_extensions.py` (with a frozen copy of the old parser under `tests/core/legacy/`).

**Extensions within v1 (EmberZNet):** likewise optional. An older core ignores the new fields `route_record.last_hop_lqi`/`last_hop_rssi` and `device_join.source`; it counts the new types `message_sent`, `ash_errors`, `ncp_error`, `stack_status` and `network_status` as unknown. That is why the Ember send status is carried by a type of its own and not by an entry in `confirms`: an entry without a Z-Stack `status` would make the whole `request_done` invalid for an older core. Tests: `tests/core/test_collector_ember.py`.

## ZeroStack

Optional coordinator telemetry of a ZeroStack firmware (Z-Stack with extensions). Without a request from the core the collector sends nothing to the coordinator; events and channel are compatible extensions of v1 (an older core counts the four types as unknown).

**Channel core → collector:** `<base_topic>/bridge/azd/config`, not retained, at most 1 KiB, JSON object. The collector only knows two actions, everything else is ignored:

| Message | Effect in the collector |
|---|---|
| `{"action": "zerostack_check"}` | one `SYS_PING` (bit `MT_CAP_ZS` = `0x2000`) via `znp.request` of zigbee-herdsman, deadline 2 s, at most every 10 s; result in `zerostack.detected`/`checked_at`. Only with a Z-Stack adapter with usable ZNP access, otherwise `detected: "unavailable"` |
| `{"action": "zerostack_config", "telemetry": bool, "topo_interval": 60..3600}` | On: `SYS_ZS_CAPS` (`0x21 0x73`) with `want` from the allowed bits `0x02` (extended `AF_DATA_CONFIRM`), `0x08` (device table), `0x20` (duplicate counters), only if a `SYS_PING` sent immediately before reports `MT_CAP_ZS`; never `0x01` (COBS mux) or `0x04` (`EXT_INCOMING`). The state switches to `starting` immediately. Off: `want = 0`. There are at least 10 s between two switches; an earlier wish waits, the last one applies. After `error` up to three new attempts at intervals of 5 min |

Every send runs in herdsman's queue (`queue.run`); the collector intercepts its own SRSP responses (`0x61 0x72/0x73/0x74`), herdsman never sees them. If the coordinator grants a bit that was not requested, the collector sends a COBS mux reset frame and `want = 0` and reports `refused` until the next start. An answer to `SYS_ZS_CAPS` with a status other than 0, another length or protocol version, or none within 2 s means `error`: the collector sends `want = 0` and reads nothing. A `SYS_PING` answer without capabilities is a failed check (`check_error`). A `SYS_RESET_IND` triggers a new negotiation. When the extension stops (also on update), a running query ends after its current request, then the collector sends `want = 0` (together at most 3 s). If the serial connection is closed at the moment, a check counts as failed (`check_error`), not as "no Z-Stack". Group sends are excluded from `zs_link`.

**Reports:** `zerostack` at start, after every change and every 5 min (the core uses this to recognise a collector that is too old). When switched on: `zs_link` per device from the extended confirmations, collected over 60 s; `zs_topology` after 3 s and then every `topo_interval` (`SYS_ZS_TOPOLOGY_DUMP`, page by page); `zs_duplicates` every 60 s (`SYS_ZS_DUP_STATS`). Every failure of a read is stated with a reason in `topo_error`/`dup_error` (`timeout` = no answer within 2 s, `slow_answer` = the answer did come after the deadline, `status_0xNN` = status not 0, `malformed`, `cursor` = page sequence does not move forward, `pages` = more than 64 pages) and `topo_fails`/`dup_fails`; after a successful read both are missing. After three failures in a row the collector pauses reading (`topo_off`/`dup_off`) and tries again at `topo_retry_at`/`dup_retry_at`, with a growing interval: twice the read interval (table: `topo_interval`, duplicate counters: 60 s), then twice as long each time, at most 1 h (also when the clock is set back: if the reported next attempt is more than 1 h away, the collector moves it to 1 h); a successful read resets everything, as does a new negotiation. The first pause is logged as a warning, the first failure of a series with page, cursor and start of the answer as info. **Compatibility:** An older core skips the new fields and shows `topo_off` as switched off, as before; an older collector does not send them, `topo_off` then means "off until restart" (the core tells the two apart by the missing `topo_retry_at`). Addresses are translated into IEEE via the own address table; unknown addresses are dropped.

**Limit:** Every MQTT client with write permission on `<base_topic>/bridge/#` can trigger the two actions, like any other request to Zigbee2MQTT. Nothing more than the masked query and `want = 0` is possible through it.

**Core:** stores the check result and the wish (`azd-zerostack.json`) and sends the wish again when a new collector run reports a different state (at most every 30 s, never in replay). The values produce no observations; they are kept in memory for 24 h (`zerostack/devices`, [API.md](API.md#zerostack-coordinator-telemetry)) and as history in the database ([DATENMODELL.md](DATENMODELL.md#zerostack-history)). A `zs_link` whose counters do not fit together (table above) is invalid and is counted, not used.

## Request channel

Queries of the core with a unique request ID: the read query for device test, router test and background check ([API](API.md#active-tests)) and the [table queries](#table-queries) of the map scan ([API](API.md#network-map)). The collector knows exactly three queries: read `genBasic`/`zclVersion` of the device, like the availability check of Zigbee2MQTT (zigbee-herdsman `Device.ping`), and one page each of the neighbour table (`Mgmt_Lqi_req`) or routing table (`Mgmt_Rtg_req`) of a router or the coordinator. The request does not choose cluster, attribute or command; writing commands and anything else are not possible through it.

**Request core → collector:** `<base_topic>/bridge/azd/request`, not retained, at most 1 KiB, JSON object with exactly these fields:

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | str | yes | request ID, 1–64 characters from `A–Z a–z 0–9 _ -`; the core takes a new UUID per query |
| `action` | str | yes | `read_zcl_version`; table queries `mgmt_lqi` (neighbour table) or `mgmt_rtg` (routing table) |
| `ieee` | IEEE | yes | device |
| `timeout_ms` | int | no | time limit of the read command, 1000–60000, default 10000; for table queries only the basis of the limit for `no_result` (`timeout_ms` + 8 s; zigbee-herdsman waits with the adapter's own time limit) |
| `start` | int | no | table queries only: start index of the page, 0–255, default 0 |

**Response collector → core:** `<base_topic>/bridge/azd/response`, QoS 0, never retained, with `meta.isEntityState` like the batches. One response per request with a valid `id` that is not among the last 64 remembered IDs; such a repetition is ignored, an older ID would be answered again (the core takes a new UUID per query). A request without a valid `id` gets no response. If a request waits in the collector's queue longer than the core waits (time limit + 5 s, for example when several cores test the same instance), the core gives it up as `channel_timeout`; the collector still reads, and the response then has no recipient. This is limited by the queue with at most 8 places.

| Field | Type | Meaning |
|---|---|---|
| `schema` / `version` | str / int | `azd.collector.response` / `1` |
| `collector` | obj | `id` and `version` of the collector run |
| `id` | str | request ID |
| `t` | int | time of the response (UTC ms) |
| `ieee` | IEEE | device, if the request carried a valid address |
| `ok` | bool | the device has answered |
| `ms` | float | only with `ok`: call of the read command until the response, herdsman's queue included (like `request_done.rtt_ms`) |
| `zcl_status` | str | only with `ok`, optional: the device answered with this ZCL status instead of the value (e.g. `UNSUPPORTED_ATTRIBUTE`); the radio path worked |
| `code` | str | only without `ok`: `timeout`, `no_route`, `no_ack`, `expired`, `busy`, `other` (classified like `request_done.outcome`); `unknown_device` (unknown; for the read query also the coordinator), `no_endpoint`, `channel_busy` (queue full), `rejected` (invalid request, nothing sent), `no_result` (zigbee-herdsman did not finish the query within `timeout_ms` + 2 s, for table queries + 8 s); table queries only: `end_device` (end device, nothing sent), `not_supported` (ZDO status `NOT_SUPPORTED`), `zdo_status` (other ZDO status, value in `zdo_status`) |
| `action` | str | table queries only: the action of the request |
| `total`, `start`, `count` | int | only table queries with `ok`: entries of the whole table, start index and number of entries of this page, as the device sent them (the next page starts at `start` + `count`) |
| `entries` | list | only table queries with `ok`, at most 64: `mgmt_lqi` per entry `{ieee, nwk, device_type (0–3), relationship (0–7), depth, lqi}`, `mgmt_rtg` per entry `{destination, status, next_hop}` (`status` = name from zigbee-herdsman such as `ACTIVE`, otherwise `UNKNOWN`); invalid values as `null`. The collector does not pass on the extended PAN ID and flags |
| `zdo_status` | int | only with `code` `zdo_status`: ZDO status of the response |

**Procedure in the collector:** read command `endpoint.read("genBasic", ["zclVersion"], {disableRecovery: true, sendPolicy: "immediate", timeout})` on the first endpoint with `genBasic`, otherwise the first one. Read and table queries share one queue: queries run strictly one after another, there are at least 250 ms between two starts, at most 8 wait; further ones get `channel_busy`. If the read command does not finish within `timeout_ms` + 2 s, the collector answers `no_result`; a later result produces no second response, and the next query only starts once zigbee-herdsman has finished the read command, at most 30 s later. An error with a ZCL status of the response (`Status '…'`, except for errors of the data request such as `NWK_NO_ROUTE`) counts as a response with `zcl_status`. After the stop nothing is answered any more. The read command runs through the observed send method and therefore also produces a `request_done`. The value read is never passed on.

**Matching in the core:** Only a non-retained response with a matching schema, an open `id` of this instance and the same `ieee` ends the query. Device messages (also cached states with `cache_state`), availability checks, other requests of the collector and responses with a foreign or expired `id` never count. Without a response within `timeout_ms` + 5 s, `channel_timeout` applies; the running test then asks via Zigbee2MQTT for the rest. `no_result` becomes `channel_error`, `unknown_device` becomes `not_in_inventory`; neither is rated as a failure of the device. The core does not evaluate `zcl_status`. An unusable time (`ms` negative, not finite or above 600,000) counts as a response without radio time.

**Side effect:** The read command runs through the observed send method; its `request_done` feeds into the passive response times and send status of the device like any other request.

### Table queries

Neighbour and routing tables page by page for the streamed map scan ([DATENMODELL](DATENMODELL.md#network-map)). **Why:** Zigbee2MQTT's own network map reports no intermediate state; via the collector the core queries router by router and shows "router x of y".

**Procedure in the collector:** per request exactly one call `adapter.sendZdo(ieee, nwk, 0x0031 or 0x0032, payload, false)` with the payload that zigbee-herdsman's `Zdo.Buffalo.buildRequest` writes for `Device.lqi()`/`routingTable()` (start index, with `hasZdoMessageOverhead` preceded by a zero byte). These are the same requests that Zigbee2MQTT's network map sends via zigbee-herdsman; zigbee-herdsman waits with the adapter's time limit (Z-Stack 10 s, EmberZNet 15 s). The NWK address comes from the device list of Zigbee2MQTT. Only devices of type `Router` or `Coordinator` that are not disabled in Zigbee2MQTT are queried (as with its network map); an end device is answered with `end_device`, a disabled device, Green Power or a device of unknown type with `rejected`, each without radio traffic. If zigbee-herdsman does not finish the query within `timeout_ms` + 8 s, the collector answers `no_result` (the longer margin than for the read query lets herdsman's own time limit, which only starts after its queue, take effect first); otherwise as with the read query. The collector never asks for a further page or a further router on its own and repeats nothing; order, pauses and repetition are decided by the core. A table query produces no `request_done` (`sendZdo` is not observed).

**Procedure in the core:** only during the map scan, i.e. on a button press or as its task, never automatically. Routers one after another, coordinator first, 1 s pause before each router, page by page without a pause of its own (the collector keeps 250 ms between two starts), on time limit or error one repetition of the same page after 5 s (Zigbee2MQTT repeats the whole table from page 0). Without repetition remain `not_supported`, `end_device`, `rejected`, `unknown_device` and a request that cannot be sent (MQTT disconnected), as well as all queries of a router that Zigbee2MQTT lists as offline (one attempt, with `skip_offline` none at all). Routers without `Mgmt_Rtg` are remembered and not asked again. The core queries a single router again at the earliest 30 s after the end of its last single query. `timeout_ms` is the adapter's time limit; the core waits at most time limit + 10 s per page. If a response carries a different `start` than requested (for example when Zigbee2MQTT's own map queries the same router at the same time and zigbee-herdsman mixes up the responses), it counts as an error and the page is repeated. The core discards entries with a relationship above 3 (`previous child`) and the device itself, as the Z2M map does, and replaces an EUI64 of zeros via the NWK address from the inventory. Only a response with an open `id` of this instance, the same `ieee` and the same `action` counts; without `action` it only counts as a rejection by an older collector (`ok: false`, `code: "rejected"`).

**Versions:** The core only uses the channel if the running collector reports `read_requests` = `available` (table queries: `table_requests` = `available`): in a packet of the last 5 min and not older than its report on `frames` (so an outdated entry does not count after a switch to an older collector). Otherwise it asks via Zigbee2MQTT (fallback, visible in the result). An older core sends no requests; the new capability is an unknown name for it. Without `table_requests` (older collector, adapter without `sendZdo`) the map scan asks Zigbee2MQTT's network map as before ("not streamed"). An older collector (without `table_requests`) answers a table query with `ok: false`, `code: "rejected"` and without the field `action`; the core treats this as a rejection without repetition; an older core skips table responses because their `id` is not open for it. The response is not a batch and has a topic of its own; it does not touch the batch contract v1.

**Limit:** Every MQTT client with write permission on `<base_topic>/bridge/#` can trigger read and table queries. With Zigbee2MQTT this is possible anyway via `<base_topic>/<device>/set` with `{"read": …}` and `<base_topic>/bridge/request/networkmap`; the channel can do less (only this attribute, one table page per request) and limits amount and rate itself. Anyone who wants to prevent this restricts write permission on `<base_topic>/bridge/azd/#` via the broker's ACL.

## Normalisation rules

Order per MQTT message (`Normalizer.ingest`):

| # | Rule | Consequence |
|---|---|---|
| 1 | retained | discarded, `batches_retained_ignored` |
| 2 | envelope invalid | discarded, `batches_rejected`, reason in `last_rejection` |
| 2a | `sent_at` outside `received_at - max_event_age_ms … received_at + max_future_skew_ms` (collector clock wrong) | discarded, `batches_bad_time`, reason in `last_rejection` |
| 3 | `(collector.id, seq)` already seen (window `dedup_window`, oldest evicted first) | discarded, `batches_duplicate` |
| 4 | `seq < last seq` of this `collector.id` (straggler, also from an older run) | `batches_late`; if the `seq` was noted as missing, `batches_lost -= 1`; no further event |
| 5 | previously unknown `collector.id` and there was already a run | event `collector_restarted` |
| 6 | `seq > last seq + 1` (per `collector.id`) | event `data_gap`, `batches_lost += missing`; the missing `seq` (at most `dedup_window`) are noted for stragglers |
| 7 | batch accepted | `batches_accepted`, `last_batch_at = received_at`, `collector_dropped_events += dropped`, `events_invalid += invalid single events` |
| 8 | per event: unknown type | `events_unknown_type` |
| 9 | per event: `t > sent_at + max_future_skew_ms` or `t < sent_at - max_event_age_ms` | discarded, `events_bad_time`; the time is never shifted |
| 10 | otherwise | mapping see below, then `events_accepted` |
| 11 | per event: mapping violates an invariant of the data model | `events_invalid` instead of `events_accepted` |

Every unexpected exception while processing a message (also when storing) is logged and counted as `internal_errors`; data collection continues with the next message.

Further rules:

- Invalid single events (wrong types, ranges, missing required fields) only discard this event and are counted.
- Missing values produce no observation; `0` is never stored as a substitute.
- A smaller `seq` than the last one (not a duplicate) is accepted without resetting the last `seq`.
- `data_gap`: `at = sent_at`, `details = {missing_batches, after_seq}`. `collector_restarted`: `at = sent_at`, `details = {previous, current}`. Both `certainty = observed`.
- Defaults and ranges of the limits: [DATENMODELL.md](DATENMODELL.md#normalizersettings).

## Mapping event → observations

### Device resolution

| Case | Device |
|---|---|
| `ieee` present | `DeviceKey(instance_id, ieee)`; with `frame_rx` the address `nwk` is observed as well |
| `ieee` missing (`frame_rx`, `route_record`) | address timeline: device that held `nwk` at time `t`; not resolvable → `events_unresolved_device`, no observation |

### Observations

Quality `good` unless stated otherwise.

| Event / condition | `kind` | Value | `unit` | `provenance` | `method` | `quality` |
|---|---|---|---|---|---|---|
| `frame_rx`, `lqi` set | `link_quality` | `lqi` | `lqi` | `coordinator` | `coordinator_frame_lqi` | `good` |
| `frame_rx`, `rssi` set | `signal_strength` | `rssi` | `dBm` | `coordinator` | `coordinator_frame_rssi` | `good` |
| `frame_rx`, `last_hop == nwk`, no broadcast | `last_hop` | `"self"` | `raw` | `coordinator` | `mac_source` | `good` |
| ditto | `hop_count` | `1` | `hops` | `derived` | `mac_source_is_sender` | `good` |
| `frame_rx`, `last_hop != nwk`, no broadcast | `last_hop` | IEEE of the relay or `nwk:0x....` | `raw` | `coordinator` | `mac_source` | `good` (relay resolved) / `limited` |
| ditto, `radius` set, estimate `>= 2` | `hop_count` | `assumed_initial_radius - radius + 1` | `hops` | `estimated` | `radius_assumed_initial` | `limited` |
| `request_done` | `request_outcome` | `outcome` | `raw` | `measured` | `collector_request` | `good` |
| `request_done`, `ok`, `rtt_ms` set | `round_trip_time` | `rtt_ms` | `ms` | `measured` | `collector_request_timer` | `good` |
| `request_done`, not `ok` | `round_trip_time` | `null`, `unavailable_reason = "request ended with <outcome>"` | `ms` | `measured` | `collector_request_timer` | `good` |
| `request_done`, `queue_ms` set | `queue_time` | `queue_ms` | `ms` | `measured` | `collector_queue_timer` | `good` |
| `request_done`, `retries` set | `retries` | `retries` | `count` | `measured` | `adapter_retries` | `good` |
| `route_record` | `route_record` | relay IEEE or `nwk:0x....`, comma-separated; empty list → `"direct"` | `raw` | `coordinator` | `route_record` | `good` (all relays resolved) / `limited` |
| `request_done`, per entry in `confirms` with `status` | `send_status` | `"zstack:0x.."` (value range as prefix) | `raw` | `coordinator` | `zstack_af_data_confirm` | `good` |
| ditto | `confirm_time` | `ms` | `ms` | `measured` | `collector_confirm_timer` | `good` |
| ditto, `status == 0xCD` (`NWK_NO_ROUTE`) | `no_route_confirm_time` | `ms` | `ms` | `measured` | `collector_confirm_timer` | `good` |
| `request_done`, per entry with `failure` | `send_status` and `confirm_time` | `null`, `unavailable_reason = "no AF_DATA_CONFIRM (<failure>)"` | `raw` / `ms` | `coordinator` | `zstack_af_data_confirm` | `good` |
| ditto with `srsp_status` | `send_status` instead of `null` | `"zstack:0x.."` (counted like a confirmation status) | `raw` | `coordinator` | `zstack_af_data_request_srsp` | `good` |
| `device_join` | `join_parent` | `"coordinator"` (`parent == 0`), IEEE of the parent or `nwk:0x....` | `raw` | `coordinator` | `zdo_tc_dev_ind`, with `source: "ember"` `ember_trust_center_join` | `good` (coordinator or resolved) / `limited` |
| `frame_rx` with `src_ep`/`zcl_tsn`, no broadcast, not the first frame of this counter | `report_sequence` | `ok` (+1), `repeat` (+0), `gap` (+2…+16), `other` (otherwise) | `raw` | `derived` | `zcl_tsn` | `good` |
| ditto, `gap` | `reports_missed` | distance − 1 | `count` | `derived` | `zcl_tsn` | `good` |
| `state_published` | `z2m_processing_time` | `proc_ms` | `ms` | `measured` | `collector_publish_timer` | `good` |
| `message_sent` | `send_status` | `"slstatus:0x...."` (at least four hex digits) | `raw` | `coordinator` | `ember_message_sent` | `good` |
| ditto, `ms` set | `confirm_time` | `ms` | `ms` | `measured` | `collector_message_sent_timer` | `good` |

Notes:

- `frame_rx` without `last_hop` or with `broadcast: true`: no `last_hop`/`hop_count` observation.
- Hop estimate: the sender's initial radius is unknown; `assumed_initial_radius` (default `30`) is assumed. If the calculation gives less than `2`, no observation is produced.
- `request_done` with `ok` without `rtt_ms`: no `round_trip_time` observation. The device is registered, an address is not.
- **Coordinator failure instead of device error:** If the request failed and its last data request has `failure: "srsp_timeout"` (the coordinator did not acknowledge the data request), the normaliser stores the value `coordinator_timeout` as `request_outcome` instead of the reported `outcome` and counts `requests_coordinator_timeout`. `round_trip_time` then carries `unavailable_reason = "request ended with coordinator_timeout"`.
- `confirms`: all observations of a request carry its time `t`; the order of the entries is preserved in the order of the observations. Every status is counted network-wide per value (`send_status_counts`, at most 256 values). Cause groups are provided by `azd_core.model.send_status`: coordinator bottleneck `0x10`, `0x11`, `0xB2`, `0xC7`, `0xF1`; radio interference `0xE1`; device problem `0xE9`, `0xF0`; success `0x00`; everything else `other`. Values of other ranges (e.g. Ember `SLStatus`, specification values from log texts such as `0xA7`) get a prefix of their own and never fall into these groups. Explanations DE/EN per code are in the ZeroStack catalogue (`data/zerostack/`, Apache-2.0, `NOTICE`); `catalog_id()` names the ID an entry would have; not every code has one (all codes of the cause groups have one, confirmed by a test). Groups and explanations are only displayed with the interface; until then the counts per code are in `system/status`.
- Report numbering: counter per device and source endpoint, at most 16,384 counters (oldest forgotten first). The first frame and the first after more than 30 min of silence only set the counter. A frame older than the last compared one of its counter (straggler) is not compared and is counted as `report_frames_out_of_order`. The rating "lost reports" (`losing_reports`) of the diagnosis is based on `report_sequence` and `reports_missed`. `reports_missed` is a raw value and on its own no proof of loss: some devices share one TSN counter across all endpoints, and messages to bound devices use up numbers the coordinator never sees. Only the confidence rule of the diagnosis (at least 50 frames, at least 90 % `ok`) turns it into a statement.
- EmberZNet: `message_sent` is counted network-wide in `send_status_counts`, even if the device cannot be resolved; the range `slstatus` only knows cause groups for `0x0000` (success), everything else is `other` (also `ZIGBEE_DELIVERY_FAILED` `0x0C02`, which only says that no confirmation came). There is no catalogue entry for `SLStatus`. `route_record.last_hop_lqi`/`last_hop_rssi` produce no observation: a route record is not traffic of the device; the values are currently not evaluated. `frame_rx.rssi` yields `signal_strength` as above.

### Events without observations

| Event | Effect |
|---|---|
| `address_seen` (and `frame_rx` with `ieee`) | address timeline: `changed` → event `address_changed` (`devices = [ieee]`, `details = {from_nwk, to_nwk}`); `late` → `events_late_address`; `new`/`unchanged` → nothing |
| `capabilities` | per name (sorted) `CapabilitySet.update`; new or state changed → event `capability_changed` (`details = {capability, state, reason}`) |
| `coordinator_reset` | event `coordinator_reset` (`at = t`, `certainty = observed`, `details = {reason, reason_name, expected, transport_rev, product_id, major_rel, minor_rel, hw_rev}`; missing data `null`); `coordinator_resets += 1`. `reason_name`: `0x00` `power_up`, `0x01` `external`, `0x02` `watchdog` (TI MT API), `0x70`–`0x7F` `watchdog` (ZeroStack), otherwise `unknown`. A restart is also recognisable by a new `collector.id` (`collector_restarted`) when Zigbee2MQTT restarts. |
| `device_join` | in addition to the observation `join_parent`: address timeline like `address_seen` |
| `transport_errors` | `transport_fcs_errors += fcs`, `transport_length_errors += length` |
| `ash_errors` | `ash_error_counts[name] += n` per counter (at most 64 names); errors of the serial connection, never attributed to a device |
| `ncp_error` | event `transport_failure` (`at = t`, `certainty = observed`, no devices, `details = {source, status}`); `ncp_errors += 1` |
| `stack_status` | event `stack_status` (`details = {status, status_name}`; `status_name`: `network_up`, `network_down`, `not_joined`, `channel_changed`, `network_opened`, `network_closed`, otherwise `unknown`) |
| `network_status` | `network_status_counts["zigbee_nwk:0x.."] += 1`; no assignment to devices yet |

## Counters (`IngestStats`)

Per instance, visible in `system/status` under `instances[].ingest`.

| Counter | Meaning |
|---|---|
| `batches_accepted` | accepted batches |
| `batches_duplicate` | batches discarded as duplicates |
| `batches_retained_ignored` | discarded retained messages |
| `batches_rejected` | batches with an invalid envelope |
| `batches_lost` | missing batches inferred from `seq` gaps, minus those that arrived later |
| `batches_late` | batches that arrived late (`seq` smaller than the last accepted one) |
| `collector_dropped_events` | sum of `dropped` from accepted batches |
| `batches_bad_time` | batches discarded because of an implausible `sent_at` |
| `events_accepted` | temporally plausible events of known types that were mapped (even if the device could not be resolved) |
| `events_invalid` | invalid single events |
| `events_unknown_type` | events of unknown type |
| `events_bad_time` | events discarded because of an implausible `t` |
| `events_unresolved_device` | events without a resolvable device (also unresolvable `nwk` in `route_record`) |
| `events_late_address` | address observations older than the current assignment |
| `observations_created` | observations produced |
| `internal_errors` | messages whose processing aborted with an unexpected exception |
| `coordinator_resets` | reported restarts of the coordinator |
| `requests_coordinator_timeout` | failed requests whose data request the coordinator did not acknowledge (SRSP timeout) |
| `transport_fcs_errors`, `transport_length_errors` | UNPI frame candidates discarded by the collector (checksum, length) |
| `report_frames_out_of_order` | frames with a report number older than the last compared one of their counter |
| `send_status_counts` | object `"zstack:0x.."` or `"slstatus:0x...."` → count, network-wide since the start of the core |
| `ash_error_counts`, `ncp_errors`, `network_status_counts` | EmberZNet: increase of the ASH error counters per name, failures of the serial connection, network status commands per code (`"zigbee_nwk:0x.."`). The three only appear in `system/status` once one of them has a value (Z-Stack instances stay unchanged). |
| `last_batch_at` | `received_at` of the last accepted batch (UTC ms) or `null` |
| `last_rejection` | reason of the last rejection or `null` |

## Replay file format

[`replay.py`](../core/src/azd_core/adapters/replay.py), function `load_replay` (detects the format itself, gzip allowed). Besides JSON Lines the replay reads the test data format (export `azd.export` v1 with section `messages`, [TESTDATENFORMAT.md](TESTDATENFORMAT.md)). JSON Lines (`load_jsonl`): UTF-8, one MQTT message per line, times absolute and unchanged.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `topic` | str | yes | MQTT topic |
| `received_at` | int (not bool) | yes | reception time, UTC ms |
| `retained` | bool | no, `false` | retain flag |
| `payload` | any JSON value or `{"base64": "<…>"}` | yes | a JSON value is encoded compactly as UTF-8; an object with exactly the key `base64` yields raw bytes |

- Empty lines and lines that start with `#` (after whitespace) are skipped.
- Errors → `ReplayFileError` with `<path>:<line>`.
- `ReplayTransport` delivers the messages in order to matching subscriptions (`+` and trailing `#` supported), optionally immediately, in real time, with a factor or step by step; the core's clock follows the time of the messages. `publish` always raises `SafetyError`.
- Start without Home Assistant: `python -m azd_core [--replay FILE] [--config FILE] [--speed max|realtime|FACTOR] [--start base|now|TIME] [--step] [--summary]`; exit codes `0` success, `2` configuration/arguments, `3` replay file unreadable ([`__main__.py`](../core/src/azd_core/__main__.py), usage in [TESTDATENFORMAT.md](TESTDATENFORMAT.md#replay)).

Example file: [`sample_batches.jsonl`](../core/src/azd_core/examples/sample_batches.jsonl). It contains a normal batch, a duplicate, a lost batch (`seq` 2), a retained message, an unknown event type, an implausible timestamp, an address change and a collector restart.
