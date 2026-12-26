# Sammler-Vertrag v1

[English](SAMMLER_VERTRAG.md) | **Deutsch**

Schnittstelle zwischen `azd_collector` (in Zigbee2MQTT) und dem Core. Maßgeblich sind das JSON-Schema [`collector_batch_v1.json`](../core/src/azd_core/schemas/collector_batch_v1.json), der Parser [`contract.py`](../core/src/azd_core/ingest/contract.py) und der Normalisierer [`normalizer.py`](../core/src/azd_core/ingest/normalizer.py).

## Transport

| Punkt | Festlegung |
|---|---|
| Topic | `<base_topic>/bridge/azd/events` (`EVENTS_TOPIC = "bridge/azd/events"`); der Core abonniert es je Instanz in `Core.start()` |
| QoS | 0 oder 1 (laut Schema-Beschreibung) |
| Retained | nie; vom Core empfangene retained Nachrichten werden verworfen |
| Nutzlast | ein JSON-Objekt (UTF-8) je Nachricht = ein Batch |

## Verhalten des Sammlers `azd_collector`

Ergänzt den Vertrag um das, was der Sammler (`z2m_extension/`) tatsächlich liefert. Installation: [SAMMLER_INSTALLATION.de.md](SAMMLER_INSTALLATION.de.md).

| Punkt | Verhalten |
|---|---|
| Takt | ein Batch alle 5 s oder sofort bei 500 Ereignissen; höchstens 500 Ereignisse je Batch |
| Puffer | höchstens 10.000 wartende Ereignisse; weitere werden verworfen und im nächsten Batch als `dropped` gemeldet |
| Lebenszeichen | ohne Ereignisse jede Minute ein Batch mit leerer `events`-Liste |
| Broker nicht verbunden | nichts wird übergeben; die Ereignisse bleiben im Puffer, `seq` zählt erst nach der Übergabe an MQTT weiter |
| Zustellung | nach bestem Bemühen: scheitert eine Veröffentlichung erst im MQTT-Client, verschluckt Zigbee2MQTT den Fehler; der Batch fehlt dann, ohne Lücke in `seq` |
| QoS / Retained | QoS 0, nie retained |
| Zigbee2MQTT-Oberfläche | Batches tragen `meta.isEntityState`; Zigbee2MQTT 2.x reicht sie deshalb nicht an Browserfenster seiner Oberfläche weiter (einzige Auswertung des Kennzeichens) |
| `collector.id` | Zufalls-UUID je Start der Erweiterung |

| Ereignis | Quelle | Hinweise |
|---|---|---|
| `frame_rx` | Z-Stack: `AF_INCOMING_MSG` (`0x44 0x81`) aus dem Bytestrom des Coordinators (`adapter.transport`, öffentlich ab zigbee-herdsman 11.0.0). EmberZNet: Hülle um `adapter.ezsp.ezspIncomingMessageHandler` (LQI und `rssi` = `lastHopRssi`, kein `last_hop`/`radius`; ausgelassen werden ZDO-Profil `0` sowie Multicast- und Broadcast-Loopback). Andere Adapter: Gerätenachrichten von Zigbee2MQTT (nur LQI). | `t` = Empfang des Datenblocks beim Host (EmberZNet: Aufruf des Rückrufs). `last_hop` und `radius` nur, wenn die Firmware die drei Bytes nach den Nutzdaten anhängt. Frames des Coordinators selbst werden ausgelassen. `ieee` stammt aus der eigenen Adresstabelle des Sammlers (aus `address_seen` und `device_join`) und fehlt bei unbekannter Adresse. `src_ep` und `zcl_tsn` (Report-Nummerierung) nur bei Frames, die das Gerät selbst erzeugt hat: Unicast, keine Gruppe, nicht Green Power (`0x0021`), ZCL-Rahmentyp 0 oder 1, kein globaler Antwortbefehl (`0x01`, `0x04`, `0x07`, `0x09`, `0x0b`, `0x0d`, `0x10`, `0x12`, `0x14`, `0x16`) und keine Antwort auf eine eigene clusterspezifische Anfrage (gleiche TSN und gleicher Cluster innerhalb von 30 s, höchstens 8 je Gerät gemerkt). Die TSN steht hinter dem Frame-Control-Byte bzw. hinter dem Herstellercode (Bit 2). Regeln aus dem Altprojekt (`z2m_ha_timing.js`, `countable`). |
| `request_done` | Hülle um `sendZclFrameToEndpoint` des Adapters | `rtt_ms` = Aufruf bis Antwort, inklusive Warteschlange. `queue_ms` und `retries` nur beim Z-Stack-Adapter (Aufrufe von `sendZclFrameToEndpointInternal`). `confirms` nur beim Z-Stack-Adapter: eine Hülle um dessen `dataRequest` misst je Datenanfrage die Zeit bis `AF_DATA_CONFIRM` und liest dessen Status (Rückgabewert von `dataRequest`; `9999` = keine Bestätigung innerhalb der Frist → `no_confirm`). Wirft `dataRequest`, ist `failure` `srsp_timeout` (herdsman: `SRSP - AF - dataRequest after …ms`), `srsp_rejected` (`… failed with status '(0x11: BUFFER_FULL)' …`, der Code steht dann in `srsp_status`) oder `error`. `ms` beginnt beim Aufruf von `dataRequest` und enthält damit auch herdsmans Wartezeit auf den ZNP-Zugriff und die SRSP-Antwort, nicht nur die Funkzeit. Wie `request_done` selbst fehlen die Bestätigungen von Anfragen ohne erwartete Antwort; `send_status_counts` zählt daher nur Anfragen mit Antwort oder Fehler und überzeichnet den Anteil der Fehler. Zuordnung: herdsman ruft `dataRequest` synchron im Versuch `sendZclFrameToEndpointInternal` auf (geprüft in 11.3.0 und 11.4.2); ein `dataRequest` außerhalb eines beobachteten Versuchs wird keiner Anfrage zugeordnet. `last_hop` und `radius` (nur Z-Stack) stammen aus dem empfangenen Frame mit Adresse, Cluster und ZCL-Transaktionsnummer der Anfrage, dem letzten, bevor herdsman sie auflöst; ohne solchen Frame fehlen sie. Anfragen ohne erwartete Antwort und Ablehnungen im Inter-PAN-Modus erzeugen kein Ereignis. |
| `route_record` | Z-Stack: `ZDO_SRC_RTG_IND`. EmberZNet: `ezspIncomingRouteRecordHandler` mit `last_hop_lqi`/`last_hop_rssi` des Hops, der den Route Record an den Coordinator übergab; die EUI der Quelle geht in die Adresstabelle des Sammlers. | EmberZNet: Reihenfolge der Relais wie geliefert, angenommen in Richtung der Zigbee-Spezifikation (Index 0 nächst der Quelle), nicht an Hardware belegt. Z-Stack: Relais unverändert in der Reihenfolge, in der Z-Stack sie in `relaylist` liefert (keine Umsortierung, `parseSrcRtgInd` in `z2m_extension/src/unpi.ts`); bei mehr als 32 Relais nur die ersten 32. Richtung: Index 0 ist das Relais nächst der Quelle (beim Endgerät dessen Parent), das letzte Element der Nachbar des Coordinators, wie im Route Record der Zigbee-Spezifikation (R23 §3.4.5.3.2). Dass Z-Stack diese Reihenfolge beibehält, ist am Produktivnetz belegt: Parent = Index 0 bei 31 von 31 Endgeräten, alle 54 Ketten mit mindestens zwei Relais in dieser Richtung lückenlos (Aufnahme eines Produktivnetzes mit Z-Stack vom 2026-12-22) |
| `address_seen` | beim Start alle bekannten Geräte außer dem Coordinator, danach Ankündigungen und Adresswechsel, außerdem Beitritt und Interview, wenn die Adresse neu ist | |
| `coordinator_reset` | Z-Stack: `SYS_RESET_IND` (`0x41 0x80`; Nutzlast wie herdsman `resetInd`: `reason`, `transportrev`, `productid`, `majorrel`, `minorrel`, `hwrev`) | `t` = Empfang des Datenblocks. Fehlende Bytes nach `reason` werden ausgelassen. `expected` = herdsmans eigenes Kennzeichen `resetExpected`, gelesen bevor herdsman den Rahmen verarbeitet (der Sammler hört als Erster mit); herdsman 11.3.0 hat es nicht, dann fehlt das Feld. Der Batch geht sofort raus, nicht erst beim nächsten Takt: seit herdsman 11.4.2 stoppt Zigbee2MQTT nach einem unerwarteten Neustart. |
| `device_join` | Z-Stack: `ZDO_TC_DEV_IND` (`0x45 0xCA`; `nwkaddr` u16, `extaddr` 8 Byte little-endian, `parentaddr` u16, wie herdsman `tcDeviceInd`). EmberZNet: `ezspTrustCenterJoinHandler` (`parentOfNewNodeId`), mit `source: "ember"`; nicht bei `DEVICE_LEFT` und nicht bei abgelehntem Beitritt (`DENY_JOIN`). | `parent` = NWK des Parents beim Beitritt (`0` = Coordinator). Die Adresse geht auch in die eigene Adresstabelle. |
| `state_published` | Z-Stack-Bytestrom und Zigbee2MQTT-Ereignis `onMQTTMessagePublished` | Start: ein Frame aus dem Bytestrom, der normalerweise einen Zustand auslöst (Attribut-Report `0x0a` oder clusterspezifischer Befehl, nicht OTA `0x0019`/Green Power, kein Broadcast), der erste je Gerät. Ende: die nächste Veröffentlichung mit `meta.isEntityState` auf `<basistopic>/<name>` (nicht `bridge/…`), deren Name `zigbee.resolveEntity` auf dieses Gerät abbildet. Mit `advanced.output: attribute` veröffentlicht Zigbee2MQTT nur `<name>/<attribut>`; dann meldet der Sammler `z2m_processing` als `unsupported`. `proc_ms` = Differenz; über 10 s wird verworfen. Gelesen werden nur Topic und Optionen, nie die Nutzlast (sie enthält Messwerte). Eine `debounce`-Einstellung erscheint als längere Verarbeitungszeit. |
| `transport_errors` | Z-Stack: der eigene UNPI-Leser | Zähler seit der vorigen Meldung, höchstens einmal je Batch-Runde und nur, wenn sich etwas geändert hat: `fcs` = Rahmenkandidaten mit falscher Prüfsumme, `length` = Längenfeld über 250. Eine einzige gestörte Stelle kann mehrere Kandidaten ergeben, weil der Leser ein Byte nach dem verworfenen Startbyte weitersucht. |
| `message_sent` | EmberZNet: `ezspMessageSentHandler`, nur Unicast `DIRECT` an ein Gerät (nicht `0`), nicht ZDO | `status` = `SLStatus` (32 Bit, eigener Wertebereich, nie mit Z-Stack-Codes vermischt). `ms` = Zeit vom Aufruf von `ezspSendUnicast` bis zu diesem Rückruf, zugeordnet über `messageTag`, Ziel, Cluster und Profil (höchstens 256 offene Sendungen, 60 s); fehlt, wenn die Sendung nicht beobachtet wurde. `ieee` aus der Adresstabelle des Sammlers, fehlt bei unbekannter Adresse. |
| `ash_errors` | EmberZNet: Zähler `adapter.ezsp.ash.counters` (nur gelesen) | Zuwachs je Zähler seit der vorigen Meldung, höchstens einmal je Batch-Runde und nur, wenn etwas gewachsen ist. Gezählt werden nur Fehlerzähler: `rxCrcErrors`, `rxCommErrors`, `rxTooShort`, `rxTooLong`, `rxBadControl`, `rxBadLength`, `rxBadAckNumber`, `rxNoBuffer`, `rxDuplicates`, `rxOutOfSequence`, `rxAckTimeouts`, `rxCancelled`, `txCancelled`, `rxNakFrames`, `txNakFrames`, `rxReDataFrames`, `txReDataFrames`. herdsman setzt die Zähler stündlich zurück (`readAndClearCounters`); eine Hülle darum nimmt den Zuwachs direkt davor mit. Ein kleinerer Wert ohne diese Hülle (Neustart der ASH-Schicht) zählt als Neubeginn, nie als negativer Zuwachs. |
| `ncp_error` | EmberZNet: Ereignis `fatalError` der ASH-Schicht (`source: "ash"`) und `ncpNeedsResetAndInit` der EZSP-Schicht (`source: "ezsp"`) | `status` = `EzspStatus`. Folgt die Reset-Anforderung der EZSP-Schicht innerhalb 1 s mit demselben Status auf einen ASH-Fehler, ist sie dieselbe Störung und wird nicht nochmals gemeldet. Vorher werden die ASH-Zähler gemeldet; der Batch geht sofort raus. |
| `stack_status` | EmberZNet: `ezspStackStatusHandler` | `status` = `SLStatus` (z. B. `0x0015` Netz auf, `0x0016` Netz ab, `0x0C18`/`0x0C19` Beitritt offen/zu, `0x0C17` Kanalwechsel). Der Batch geht sofort raus. |
| `network_status` | EmberZNet: `ezspIncomingNetworkStatusHandler` (Network-Status-Befehl, Obermenge von `ezspIncomingRouteErrorHandler`, der deshalb nicht beobachtet wird) | `nwk` = betroffener Knoten, `code` = Statuscode der Zigbee-Spezifikation (8 Bit, z. B. `0x0B` Many-to-One-Routenfehler). |
| `capabilities` | beim Start und bei jeder Änderung | Namen: `frames`, `hops`, `route_records`, `round_trips`, `retries`, `rssi`, `send_status`, `confirm_time`, `coordinator_reset`, `join_parent`, `sequence`, `z2m_processing`, `transport_errors`, `ash_errors`, `ncp_errors`, `stack_status`, `network_status`, `zerostack` (`unknown` bis zur Prüfung durch den Nutzer, danach `available` mit `MT_CAP_ZS`, sonst `unsupported`; ohne Z-Stack-Adapter mit nutzbarem ZNP-Zugriff gleich `unsupported`), `read_requests` (der [Abfragekanal](#abfragekanal) ist bereit; `unsupported`, wenn Zigbee2MQTT kein MQTT-Nachrichtenereignis oder keine Geräteliste bietet; ein älterer Sammler meldet den Namen nicht), `table_requests` (der Abfragekanal beantwortet auch [Tabellenabfragen](#tabellenabfragen) für den Kartenscan; zusätzlich `unsupported`, wenn der Adapter kein `sendZdo` mit `hasZdoMessageOverhead` bietet; ältere Sammler melden den Namen nicht). `rssi` ist bei Z-Stack `unsupported`; solange die ZeroStack-Telemetrie die Gerätetabelle liest, `limited` (nur der letzte Funkrahmen je Gerät), solange das Lesen nach Fehlern pausiert, `unknown` mit dem Grund „the coordinator's device table cannot be read right now; it is tried again later“ (die Quelle gibt es, sie ist nur gerade nicht lesbar; ältere Sammler melden dann `unsupported`). `reasons` nennt den Grund. Bei EmberZNet sind `hops`, `retries`, `coordinator_reset` und `transport_errors` immer `unsupported` (EmberZNet liefert weder letzten Hop, Radius noch Wiederholungen je Anfrage). Jede EmberZNet-Quelle wird einzeln eingerichtet: Fehlt eine Methode oder ein Feld der EZSP- oder ASH-Schicht, meldet nur die zugehörige Fähigkeit `unsupported` mit Grund. Ohne `adapter.transport` (herdsman vor 11.0.0) oder bei einem anderen Adapter als Z-Stack melden alle Fähigkeiten, die den Bytestrom brauchen, `unsupported` mit Grund; Antwortzeiten, Sendestatus (nur Z-Stack) und Frames aus Gerätenachrichten laufen weiter. |

### Coordinator-Diagnoseadapter

Koordinatorspezifische Quellen hängen über eine gemeinsame Schnittstelle am Sammler (`z2m_extension/src/diagnostics.ts`): heute EmberZNet (`ember.ts`) und ZeroStack (`zerostack.ts`). Der Z-Stack-Bytestrom und die Anfrage-Hooks gehören zum Sammler selbst; Adapter bekommen seine Frames (`onUnpiFrame`). Ein neuer Adapter ist eine Datei, die einen `DiagnosticsAdapter` exportiert, und ein Eintrag in `z2m_extension/src/coordinators.ts`; die Reihenfolge dort entscheidet, welche Fähigkeiten welche überschreiben.

| Teil | Verhalten |
|---|---|
| Auswahl | `create` entscheidet anhand der laufenden Objekte von zigbee-herdsman, ob der Adapter passt (EmberZNet: Adapter `EmberAdapter`, danach jede EZSP-/ASH-Quelle einzeln; ZeroStack: immer, er beantwortet die Prüfung des Cores bei jedem Koordinator). Was der Koordinator kann, ergibt sich aus seinen Antworten (ZeroStack: Bit `MT_CAP_ZS` von `SYS_PING`) und nur nach einer Anfrage des Cores, nie aus einer Versionsnummer der Firmware. Liefert `create` nichts oder scheitert, meldet `absent` die Fähigkeiten des Adapters als `unsupported` (EmberZNet: `ash_errors`, `ncp_errors`, `stack_status`, `network_status`). |
| Einhängepunkte | `install` (sendet nichts an den Koordinator), `capabilities`, optional `deliversFrames`, `drain` (einmal je Batch-Runde), `onUnpiFrame`, `onConfig` (das JSON-Objekt des [Einstellungskanals](#zerostack)) sowie `stop`/`retire`. |
| Fehlerabschottung | Jeder Aufruf in einen Adapter ist abgesichert: Was er wirft, ist ein gezählter Sammlerfehler; die anderen Adapter, der Sendepfad von Zigbee2MQTT und der Bytestrom, den herdsman liest, laufen unverändert weiter. Die Fähigkeiten eines Adapters werden erst geprüft (Name nicht leer, Zustand einer der vier, Grund ein Text); wirft er oder meldet er anderes, wird keine seiner Fähigkeiten übernommen, das Ereignis `capabilities` bleibt also gültig. `stop` wartet je Adapter höchstens 5 s (ZeroStack braucht für `want = 0` selbst höchstens 3 s). Abgelehnte oder unbekannte Antworten des Koordinators behandelt der Adapter selbst (ZeroStack: `check_error`, Zustand `error`, `status_0xNN`, `malformed`, `timeout`; siehe unten). |

Übertragungsformat: durch diese Struktur unverändert; nur die Reihenfolge der Schlüssel in `caps`/`reasons` kann abweichen (Adapterfähigkeiten folgen nach denen des Sammlers); JSON-Objekte haben keine Reihenfolge, und der Core liest sie so.

## Batch-Hülle

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `schema` | str | ja | immer `azd.collector.batch` |
| `version` | int | ja | immer `1` |
| `collector.id` | str, nicht leer | ja | Zufallskennung des Sammlerlaufs; neu bei jedem Start von Zigbee2MQTT |
| `collector.version` | str | ja | Sammler-Version (Projekt-`VERSION`) |
| `seq` | int `>= 0` | ja | zählt Batches dieses Laufs lückenlos ab `0` |
| `sent_at` | int (UTC-ms) | ja | Sendezeitpunkt |
| `dropped` | int `>= 0` | nein, `0` | vom Sammler seit dem vorigen Batch verworfene Ereignisse (Puffer voll) |
| `events` | Liste | ja | Ereignisse |

Ist die Hülle ungültig, wird der ganze Batch abgelehnt (`ContractError`). Das gilt für: mehr als 1 MiB (`MAX_BATCH_BYTES`), kein UTF-8 oder kein JSON, zu tief verschachtelt, `NaN`/`Infinity` an beliebiger Stelle, kein Objekt, falsches `schema`/`version` oder fehlerhafte Felder. Zusätzliche Felder werden ignoriert.

## Ereignistypen

Jedes Ereignis ist ein Objekt mit `type` (str). Gemeinsames Pflichtfeld bekannter Typen: `t` (int, UTC-ms, `>= 0`). `nwk`-Werte: int `0..65535`. IEEE: `^0x[0-9a-fA-F]{16}$` – der Parser verlangt ebenfalls das kleine Präfix `0x` und normalisiert auf Kleinbuchstaben. Optionale Felder dürfen fehlen oder `null` sein.

| `type` | Feld | Typ / Bereich | Pflicht |
|---|---|---|---|
| `frame_rx` | `nwk` | NWK des Absenders | ja |
| | `ieee` | IEEE oder `null` | nein |
| | `lqi` | int `0..255` | nein |
| | `rssi` | int `-128..127` (dBm) | nein |
| | `last_hop` | NWK des Knotens, der den Frame an den Koordinator übergab (MAC-Quelle) | nein |
| | `radius` | int `0..255`, verbleibender NWK-Radius bei Ankunft | nein |
| | `broadcast` | bool (nur `true`/`false`), Standard `false` | nein |
| | `src_ep` | int `0..255`, Quell-Endpunkt; nur zusammen mit `zcl_tsn` | nein |
| | `zcl_tsn` | int `0..255`, ZCL-Transaktionsnummer; nur zusammen mit `src_ep` | nein |
| `request_done` | `ieee` | IEEE | ja |
| | `outcome` | `ok`, `timeout`, `no_route`, `no_ack`, `expired`, `busy`, `other` | ja |
| | `rtt_ms` | Zahl `>= 0` | nein |
| | `queue_ms` | Zahl `>= 0` | nein |
| | `retries` | int `0..255` | nein |
| | `confirms` | Liste (max. 16) von Objekten `{ms, status}` oder `{ms, failure}`, in Reihenfolge der Datenanfragen | nein |
| | `last_hop` | NWK des Last Hop des Frames, der die Antwort brachte; nur bei `outcome` `ok` | nein |
| | `radius` | int `0..255`, verbliebener NWK-Radius bei Ankunft dieses Frames | nein |
| `route_record` | `nwk` | NWK des Absenders | ja |
| | `relays` | Liste von NWK, max. 32, nächstes Relais zur Quelle zuerst (Richtung Quelle → Coordinator) | ja |
| | `last_hop_lqi` | int `0..255`, LQI des letzten Hops (EmberZNet) | nein |
| | `last_hop_rssi` | int `-128..127` (dBm), RSSI des letzten Hops (EmberZNet) | nein |
| `address_seen` | `ieee` | IEEE | ja |
| | `nwk` | NWK | ja |
| `capabilities` | `caps` | Objekt Name → `available`/`limited`/`unsupported`/`unknown` | ja |
| | `reasons` | Objekt Name → Text, Standard `{}` | nein |
| `coordinator_reset` | `reason` | int `0..255`, Grund-Byte | ja |
| | `transport_rev`, `product_id`, `major_rel`, `minor_rel`, `hw_rev` | int `0..255` | nein |
| | `expected` | bool | nein |
| `device_join` | `ieee` | IEEE | ja |
| | `nwk` | NWK des Geräts | ja |
| | `parent` | NWK des Parents (`0` = Coordinator) | ja |
| | `source` | Text: fehlt (Z-Stack) oder `ember` | nein |
| `state_published` | `ieee` | IEEE | ja |
| | `proc_ms` | Zahl `>= 0` | ja |
| `transport_errors` | `fcs`, `length` | int `0..2^31-1` | ja |
| `message_sent` | `nwk` | NWK des Ziels | ja |
| | `ieee` | IEEE oder `null` | nein |
| | `status` | int `0..2^32-1`, EmberZNet `SLStatus` | ja |
| | `ms` | Zahl `>= 0` | nein |
| `ash_errors` | `counts` | Objekt Zählername (nicht leer, höchstens 32) → int `0..2^31-1` | ja |
| `ncp_error` | `source` | `ash` oder `ezsp` | ja |
| | `status` | int `0..255`, `EzspStatus` | ja |
| `stack_status` | `status` | int `0..2^32-1`, EmberZNet `SLStatus` | ja |
| `network_status` | `nwk` | NWK des betroffenen Knotens | ja |
| | `ieee` | IEEE oder `null` | nein |
| | `code` | int `0..255`, Statuscode der Zigbee-Spezifikation | ja |
| `zerostack` | `detected` | `unknown`, `yes`, `no`, `unavailable` | ja |
| | `checked_at` | UTC-ms der letzten Prüfung oder `null` | nein |
| | `check_error` | Text (≤ 200) oder `null` | nein |
| | `telemetry` | bool, gewünschter Zustand | ja |
| | `topo_interval` | int `60..3600` (s) | ja |
| | `state` | `off`, `starting`, `on`, `unsupported`, `refused`, `error` | ja |
| | `have` | int `0..255`, gewährte Bits | nein |
| | `features` | int `0..2^32-1` | nein |
| | `nodes`, `topo_n` | int `0..65535` | nein |
| | `topo_at` | UTC-ms des letzten Tabellenlesens | nein |
| | `topo_off`, `dup_off` | bool | nein |
| | `topo_error`, `dup_error` | Kurzcode `[a-z0-9_]{1,32}` | nein |
| | `topo_fails`, `dup_fails` | Ganzzahl ≥ 1 | nein |
| | `topo_retry_at`, `dup_retry_at` | Epoch-ms | nein |
| `zs_link` | `ieee` | IEEE | ja |
| | `n`, `sent`, `fail`, `noack`, `aps`, `rssi_n` | int `0..2^31-1`; `sent ≤ n`, `fail ≤ n`, `noack ≤ sent`, `rssi_n ≤ sent − noack` | ja |
| | `mac` | Liste aus 4 int: gesendete Frames mit 0, 1, 2, ≥ 3 MAC-Wiederholungen; Summe = `sent` | ja |
| | `rssi_sum` | int, Summe der `rssi_n` Signalwerte (`-128 · rssi_n ≤ rssi_sum ≤ 127 · rssi_n`) | ja |
| | `rssi_min`, `rssi_last` | int `-128..127` (dBm); nur mit `rssi_n > 0`; `rssi_min` höchstens Mittel und `rssi_last` | nein |
| `zs_topology` | `generation` | int `0..65535` | ja |
| | `pages` | int `1..64` | ja |
| | `entries` | Liste (max. 1024) von `{ieee, last_hop, rssi, lqi, hops, hops_kind, age_s}`; `last_hop` = IEEE, `"self"` (direkt) oder `null`; `rssi` `-128..127`, `lqi` `0..255` Pflicht, `hops` `0..255`, `hops_kind` `0..2`, `age_s` `0..65534` optional | ja |
| `zs_duplicates` | `overflow` | int `0..65535`, übergelaufene Zähler | ja |
| | `entries` | Liste (max. 32) von `{ieee, aps, nwk}`, je int `0..255` | ja |

Eintrag in `confirms`: `ms` (Zahl `>= 0`, Pflicht) und genau eines von `status` (int `0..255`, Z-Stack-Wertebereich) und `failure` (`no_confirm`, `srsp_timeout`, `srsp_rejected`, `error`; ein unbekannter Text wird als `error` gelesen); bei `failure` optional `srsp_status` (int `0..255`, Status der ablehnenden SRSP). `null` ist in einem Eintrag nicht erlaubt. Verletzt ein Eintrag das, ist das ganze `request_done` ungültig.

Fähigkeitsnamen in `caps` dürfen nicht leer sein.

**Vorwärtskompatibilität:** Unbekannte `type`-Werte sind laut Schema erlaubt; der Parser behält sie als `UnknownEvent`, der Normalisierer zählt sie (`events_unknown_type`) und wertet sie nicht aus.

**Erweiterungen innerhalb von v1:** Neue Felder und Ereignistypen kommen nur optional hinzu; `version` bleibt `1`. Ein älterer Core ohne diese Erweiterung ignoriert die neuen Felder (`src_ep`, `zcl_tsn`, `confirms`) und zählt die neuen Typen (`coordinator_reset`, `device_join`, `state_published`, `transport_errors`) als unbekannt; kein Batch und kein bekanntes Ereignis wird deshalb verworfen. Ein älterer Sammler sendet die Felder nicht; der Core erzeugt dann die zugehörigen Observations nicht. Neue Werte bestehender Aufzählungen (z. B. von `outcome`) sind keine verträgliche Erweiterung, weil ein älterer Core das Ereignis als ungültig verwirft; deshalb meldet der Sammler einen SRSP-Ausfall weiter als `outcome: "other"`. Tests: `tests/core/test_collector_extensions.py` (mit einer eingefrorenen Kopie des alten Parsers unter `tests/core/legacy/`).

**Erweiterungen innerhalb von v1 (EmberZNet):** ebenso optional. Neue Felder `route_record.last_hop_lqi`/`last_hop_rssi` und `device_join.source` ignoriert ein älterer Core; die neuen Typen `message_sent`, `ash_errors`, `ncp_error`, `stack_status` und `network_status` zählt er als unbekannt. Den Ember-Sendestatus trägt deshalb ein eigener Typ und kein Eintrag in `confirms`: Ein Eintrag ohne Z-Stack-`status` würde dort das ganze `request_done` eines älteren Cores ungültig machen. Tests: `tests/core/test_collector_ember.py`.

## ZeroStack

Optionale Coordinator-Telemetrie einer ZeroStack-Firmware (Z-Stack mit Erweiterungen). Ohne Anforderung durch den Core sendet der Sammler nichts an den Coordinator; Ereignisse und Kanal sind verträgliche Erweiterungen von v1 (ein älterer Core zählt die vier Typen als unbekannt).

**Kanal Core → Sammler:** `<base_topic>/bridge/azd/config`, nicht gehalten, höchstens 1 KiB, JSON-Objekt. Der Sammler kennt nur zwei Aktionen, alles andere wird ignoriert:

| Nachricht | Wirkung im Sammler |
|---|---|
| `{"action": "zerostack_check"}` | ein `SYS_PING` (Bit `MT_CAP_ZS` = `0x2000`) über `znp.request` von zigbee-herdsman, Frist 2 s, höchstens alle 10 s; Ergebnis in `zerostack.detected`/`checked_at`. Nur bei einem Z-Stack-Adapter mit nutzbarem ZNP-Zugriff, sonst `detected: "unavailable"` |
| `{"action": "zerostack_config", "telemetry": bool, "topo_interval": 60..3600}` | Ein: `SYS_ZS_CAPS` (`0x21 0x73`) mit `want` aus den erlaubten Bits `0x02` (erweitertes `AF_DATA_CONFIRM`), `0x08` (Gerätetabelle), `0x20` (Duplikatzähler), nur wenn ein unmittelbar vorher gesendeter `SYS_PING` `MT_CAP_ZS` meldet; nie `0x01` (COBS-Mux) oder `0x04` (`EXT_INCOMING`). Der Zustand springt sofort auf `starting`. Aus: `want = 0`. Zwischen zwei Umschaltungen liegen mindestens 10 s; ein früherer Wunsch wartet, der letzte gilt. Nach `error` bis zu drei neue Versuche im Abstand von 5 min |

Jede Sendung läuft in herdsmans Warteschlange (`queue.run`); die eigenen SRSP-Antworten (`0x61 0x72/0x73/0x74`) fängt der Sammler ab, herdsman sieht sie nie. Gewährt der Coordinator ein nicht angefordertes Bit, sendet der Sammler einen COBS-Mux-Rücksetzrahmen und `want = 0` und meldet `refused` bis zum nächsten Start. Eine Antwort auf `SYS_ZS_CAPS` mit einem Status ungleich 0, anderer Länge oder Protokollversion oder keine Antwort binnen 2 s bedeutet `error`: Der Sammler sendet `want = 0` und liest nichts. Eine `SYS_PING`-Antwort ohne Fähigkeiten ist eine fehlgeschlagene Prüfung (`check_error`). Ein `SYS_RESET_IND` löst eine neue Aushandlung aus. Beim Stopp der Erweiterung (auch Update) endet eine laufende Abfrage nach ihrer aktuellen Anfrage, dann sendet der Sammler `want = 0` (zusammen höchstens 3 s). Ist die serielle Verbindung gerade geschlossen, gilt eine Prüfung als fehlgeschlagen (`check_error`), nicht als „kein Z-Stack“. Gruppen-Sendungen werden aus `zs_link` ausgenommen.

**Meldungen:** `zerostack` beim Start, nach jeder Änderung und alle 5 min (der Core erkennt daran einen zu alten Sammler). Eingeschaltet: `zs_link` je Gerät aus den erweiterten Bestätigungen, gesammelt über 60 s; `zs_topology` nach 3 s und dann alle `topo_interval` (`SYS_ZS_TOPOLOGY_DUMP`, seitenweise); `zs_duplicates` alle 60 s (`SYS_ZS_DUP_STATS`). Jeder Fehlschlag eines Lesens steht mit Grund in `topo_error`/`dup_error` (`timeout` = keine Antwort in 2 s, `slow_answer` = die Antwort kam nach der Frist doch noch, `status_0xNN` = Status ungleich 0, `malformed`, `cursor` = Seitenfolge geht nicht vorwärts, `pages` = mehr als 64 Seiten) und `topo_fails`/`dup_fails`; nach einem gelungenen Lesen fehlen beide. Nach drei Fehlern in Folge pausiert der Sammler das Lesen (`topo_off`/`dup_off`) und versucht es zu `topo_retry_at`/`dup_retry_at` erneut, mit wachsendem Abstand: zweifaches Leseintervall (Tabelle: `topo_interval`, Duplikatzähler: 60 s), dann jeweils doppelt so lang, höchstens 1 h (auch wenn die Uhr zurückgestellt wird: liegt der gemeldete nächste Versuch weiter als 1 h entfernt, rückt der Sammler ihn auf 1 h heran); ein gelungenes Lesen setzt alles zurück, ebenso eine neue Aushandlung. Die erste Pause steht als Warnung im Log, der erste Fehlschlag einer Folge mit Seite, Cursor und Antwortanfang als Info. **Verträglichkeit:** Ein älterer Core übergeht die neuen Felder und zeigt `topo_off` wie bisher als abgeschaltet; ein älterer Sammler sendet sie nicht, `topo_off` heißt dann „bis zum Neustart aus“ (der Core unterscheidet das am fehlenden `topo_retry_at`). Adressen werden über die eigene Adresstabelle in IEEE übersetzt; unbekannte Adressen fallen weg.

**Grenze:** Jeder MQTT-Client mit Schreibrecht auf `<base_topic>/bridge/#` kann die beiden Aktionen auslösen, wie jede andere Anfrage an Zigbee2MQTT. Mehr als die maskierte Abfrage und `want = 0` ist darüber nicht möglich.

**Core:** speichert Prüfergebnis und Wunsch (`azd-zerostack.json`) und sendet den Wunsch erneut, wenn ein neuer Sammlerlauf einen anderen Zustand meldet (höchstens alle 30 s, nie im Replay). Die Werte erzeugen keine Observations; sie liegen 24 h im Speicher (`zerostack/devices`, [API.de.md](API.de.md#zerostack-coordinator-telemetrie)) und als Verlauf in der Datenbank ([DATENMODELL.de.md](DATENMODELL.de.md#zerostack-verlauf)). Ein `zs_link`, dessen Zähler nicht zusammenpassen (Tabelle oben), ist ungültig und wird gezählt, nicht verwendet.

## Abfragekanal

Abfragen des Cores mit eindeutiger Anfrage-ID: die Leseabfrage für Geräte-, Routertest und Hintergrundprüfung ([API](API.de.md#aktive-tests)) und die [Tabellenabfragen](#tabellenabfragen) des Kartenscans ([API](API.de.md#netzwerkkarte)). Der Sammler kennt genau drei Abfragen: `genBasic`/`zclVersion` des Geräts lesen, wie die Verfügbarkeitsprüfung von Zigbee2MQTT (zigbee-herdsman `Device.ping`), und je eine Seite der Nachbartabelle (`Mgmt_Lqi_req`) oder Routing-Tabelle (`Mgmt_Rtg_req`) eines Routers oder des Coordinators. Cluster, Attribut und Befehl wählt die Anfrage nicht; schreibende Befehle und alles andere sind darüber nicht möglich.

**Anfrage Core → Sammler:** `<base_topic>/bridge/azd/request`, nicht gehalten, höchstens 1 KiB, JSON-Objekt mit genau diesen Feldern:

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `id` | str | ja | Anfrage-ID, 1–64 Zeichen aus `A–Z a–z 0–9 _ -`; der Core nimmt eine neue UUID je Abfrage |
| `action` | str | ja | `read_zcl_version`; Tabellenabfragen `mgmt_lqi` (Nachbartabelle) oder `mgmt_rtg` (Routing-Tabelle) |
| `ieee` | IEEE | ja | Gerät |
| `timeout_ms` | int | nein | Zeitlimit des Lesebefehls, 1000–60000, Standard 10000; bei Tabellenabfragen nur die Grundlage der Grenze für `no_result` (`timeout_ms` + 8 s; zigbee-herdsman wartet mit dem eigenen Zeitlimit des Adapters) |
| `start` | int | nein | nur Tabellenabfragen: Startindex der Seite, 0–255, Standard 0 |

**Antwort Sammler → Core:** `<base_topic>/bridge/azd/response`, QoS 0, nie gehalten, mit `meta.isEntityState` wie die Batches. Eine Antwort je Anfrage mit gültiger `id`, die nicht unter den letzten 64 gemerkten IDs ist; eine solche Wiederholung wird ignoriert, eine ältere ID würde erneut beantwortet (der Core nimmt je Abfrage eine neue UUID). Eine Anfrage ohne gültige `id` bleibt ohne Antwort. Wartet eine Anfrage in der Warteschlange des Sammlers länger, als der Core wartet (Zeitlimit + 5 s, etwa wenn mehrere Cores dieselbe Instanz testen), gibt der Core sie als `channel_timeout` auf; der Sammler liest trotzdem, die Antwort hat dann keinen Abnehmer. Das ist durch die Warteschlange mit höchstens 8 Plätzen begrenzt.

| Feld | Typ | Bedeutung |
|---|---|---|
| `schema` / `version` | str / int | `azd.collector.response` / `1` |
| `collector` | obj | `id` und `version` des Sammlerlaufs |
| `id` | str | Anfrage-ID |
| `t` | int | Zeit der Antwort (UTC-ms) |
| `ieee` | IEEE | Gerät, wenn die Anfrage eine gültige Adresse trug |
| `ok` | bool | das Gerät hat geantwortet |
| `ms` | float | nur bei `ok`: Aufruf des Lesebefehls bis zur Antwort, herdsmans Warteschlange eingeschlossen (wie `request_done.rtt_ms`) |
| `zcl_status` | str | nur bei `ok`, optional: das Gerät hat mit diesem ZCL-Status statt des Werts geantwortet (z. B. `UNSUPPORTED_ATTRIBUTE`); der Funkweg hat funktioniert |
| `code` | str | nur ohne `ok`: `timeout`, `no_route`, `no_ack`, `expired`, `busy`, `other` (Einordnung wie `request_done.outcome`); `unknown_device` (unbekannt; bei der Leseabfrage auch der Coordinator), `no_endpoint`, `channel_busy` (Warteschlange voll), `rejected` (ungültige Anfrage, nichts gesendet), `no_result` (zigbee-herdsman hat die Abfrage nicht innerhalb von `timeout_ms` + 2 s beendet, bei Tabellenabfragen + 8 s); nur Tabellenabfragen: `end_device` (Endgerät, nichts gesendet), `not_supported` (ZDO-Status `NOT_SUPPORTED`), `zdo_status` (anderer ZDO-Status, Wert in `zdo_status`) |
| `action` | str | nur Tabellenabfragen: die Aktion der Anfrage |
| `total`, `start`, `count` | int | nur Tabellenabfragen mit `ok`: Einträge der ganzen Tabelle, Startindex und Zahl der Einträge dieser Seite, wie das Gerät sie gesendet hat (die nächste Seite beginnt bei `start` + `count`) |
| `entries` | Liste | nur Tabellenabfragen mit `ok`, höchstens 64: `mgmt_lqi` je Eintrag `{ieee, nwk, device_type (0–3), relationship (0–7), depth, lqi}`, `mgmt_rtg` je Eintrag `{destination, status, next_hop}` (`status` = Name von zigbee-herdsman wie `ACTIVE`, sonst `UNKNOWN`); ungültige Werte als `null`. Erweiterte PAN-ID und Flags gibt der Sammler nicht weiter |
| `zdo_status` | int | nur mit `code` `zdo_status`: ZDO-Status der Antwort |

**Ablauf im Sammler:** Lesebefehl `endpoint.read("genBasic", ["zclVersion"], {disableRecovery: true, sendPolicy: "immediate", timeout})` auf dem ersten Endpunkt mit `genBasic`, sonst dem ersten. Lese- und Tabellenabfragen teilen eine Warteschlange: Abfragen laufen streng nacheinander, zwischen zwei Starts liegen mindestens 250 ms, höchstens 8 warten; weitere erhalten `channel_busy`. Erledigt sich der Lesebefehl nicht innerhalb von `timeout_ms` + 2 s, antwortet der Sammler `no_result`; ein späteres Ergebnis erzeugt keine zweite Antwort, und die nächste Abfrage startet erst, wenn zigbee-herdsman den Lesebefehl beendet hat, höchstens 30 s später. Ein Fehler mit ZCL-Status der Antwort (`Status '…'`, außer bei Fehlern der Datenanfrage wie `NWK_NO_ROUTE`) gilt als Antwort mit `zcl_status`. Nach dem Stopp wird nichts mehr beantwortet. Der Lesebefehl läuft durch die beobachtete Sendemethode und erzeugt deshalb auch ein `request_done`. Der gelesene Wert wird nie weitergegeben.

**Zuordnung im Core:** Nur eine nicht gehaltene Antwort mit passendem Schema, offener `id` dieser Instanz und gleichem `ieee` beendet die Abfrage. Gerätenachrichten (auch zwischengespeicherte Zustände mit `cache_state`), Verfügbarkeitsprüfungen, andere Anfragen des Sammlers und Antworten mit fremder oder abgelaufener `id` zählen nie. Ohne Antwort innerhalb von `timeout_ms` + 5 s gilt `channel_timeout`; danach fragt der laufende Test für den Rest über Zigbee2MQTT. `no_result` wird zu `channel_error`, `unknown_device` zu `not_in_inventory`; beide werden nicht als Ausfall des Geräts bewertet. `zcl_status` liest der Core nicht aus. Eine unbrauchbare Zeit (`ms` negativ, nicht endlich oder über 600 000) zählt als Antwort ohne Funkzeit.

**Nebenwirkung:** Der Lesebefehl läuft durch die beobachtete Sendemethode; sein `request_done` fließt wie jede andere Anfrage in die passiven Antwortzeiten und Sendestatus des Geräts ein.

### Tabellenabfragen

Seitenweise Nachbar- und Routing-Tabellen für den gestreamten Kartenscan ([DATENMODELL](DATENMODELL.de.md#netzwerkkarte)). **Warum:** Zigbee2MQTTs eigene Netzwerkkarte meldet keinen Zwischenstand; über den Sammler fragt der Core Router für Router und zeigt „Router x von y“.

**Ablauf im Sammler:** je Anfrage genau ein Aufruf `adapter.sendZdo(ieee, nwk, 0x0031 bzw. 0x0032, nutzlast, false)` mit der Nutzlast, die zigbee-herdsmans `Zdo.Buffalo.buildRequest` für `Device.lqi()`/`routingTable()` schreibt (Startindex, bei `hasZdoMessageOverhead` mit vorangestelltem Null-Byte). Das sind dieselben Anfragen, die Zigbee2MQTTs Netzwerkkarte über zigbee-herdsman sendet; zigbee-herdsman wartet mit dem Zeitlimit des Adapters (Z-Stack 10 s, EmberZNet 15 s). Die NWK-Adresse kommt aus der Geräteliste von Zigbee2MQTT. Gefragt werden nur Geräte vom Typ `Router` oder `Coordinator`, die in Zigbee2MQTT nicht deaktiviert sind (wie bei dessen Netzwerkkarte); ein Endgerät wird mit `end_device`, ein deaktiviertes Gerät, Green Power oder ein Gerät unbekannten Typs mit `rejected` beantwortet, jeweils ohne Funkverkehr. Erledigt zigbee-herdsman die Abfrage nicht innerhalb von `timeout_ms` + 8 s, antwortet der Sammler `no_result` (der längere Spielraum als bei der Leseabfrage lässt herdsmans eigenes Zeitlimit, das erst nach seiner Warteschlange beginnt, zuerst greifen); sonst wie bei der Leseabfrage. Der Sammler fragt nie von sich aus eine weitere Seite, keinen weiteren Router und wiederholt nichts; Reihenfolge, Pausen und Wiederholung bestimmt der Core. Eine Tabellenabfrage erzeugt kein `request_done` (`sendZdo` wird nicht beobachtet).

**Ablauf im Core:** nur beim Kartenscan, also auf Knopfdruck oder als dessen Aufgabe, nie automatisch. Router nacheinander, Coordinator zuerst, 1 s Pause vor jedem Router, Seite für Seite ohne eigene Pause (der Sammler hält 250 ms zwischen zwei Starts), bei Zeitlimit oder Fehler eine Wiederholung derselben Seite nach 5 s (Zigbee2MQTT wiederholt die ganze Tabelle ab Seite 0). Ohne Wiederholung bleiben `not_supported`, `end_device`, `rejected`, `unknown_device` und eine nicht sendbare Anfrage (MQTT getrennt), ebenso alle Abfragen eines Routers, den Zigbee2MQTT als offline führt (ein Versuch, mit `skip_offline` gar keiner). Router ohne `Mgmt_Rtg` werden gemerkt und nicht erneut gefragt. Einen einzelnen Router fragt der Core frühestens 30 s nach dem Ende seiner letzten Einzelabfrage erneut. `timeout_ms` ist das Zeitlimit des Adapters; der Core wartet höchstens Zeitlimit + 10 s je Seite. Trägt eine Antwort einen anderen `start` als angefragt (etwa wenn zugleich Zigbee2MQTTs eigene Karte denselben Router fragt und zigbee-herdsman die Antworten vertauscht), gilt sie als Fehler und die Seite wird wiederholt. Einträge mit Beziehung über 3 (`previous child`) und das Gerät selbst verwirft der Core wie bei der Z2M-Karte, eine EUI64 aus Nullen ersetzt er über die NWK-Adresse aus dem Inventar. Nur eine Antwort mit offener `id` dieser Instanz, gleichem `ieee` und gleicher `action` zählt; ohne `action` zählt sie nur als Ablehnung eines älteren Sammlers (`ok: false`, `code: "rejected"`).

**Versionen:** Der Core nutzt den Kanal nur, wenn der laufende Sammler `read_requests` = `available` meldet (Tabellenabfragen: `table_requests` = `available`): in einem Paket der letzten 5 min und nicht älter als sein Bericht zu `frames` (so zählt ein veralteter Eintrag nach einem Wechsel auf einen älteren Sammler nicht). Sonst fragt er über Zigbee2MQTT (Rückfall, im Ergebnis sichtbar). Ein älterer Core sendet keine Anfragen; die neue Fähigkeit ist für ihn ein unbekannter Name. Ohne `table_requests` (älterer Sammler, Adapter ohne `sendZdo`) fragt der Kartenscan wie bisher Zigbee2MQTTs Netzwerkkarte („nicht gestreamt“). Ein älterer Sammler (ohne `table_requests`) beantwortet eine Tabellenabfrage mit `ok: false`, `code: "rejected"` und ohne Feld `action`; der Core wertet das als Ablehnung ohne Wiederholung; ein älterer Core übergeht Tabellenantworten, weil ihre `id` bei ihm nicht offen ist. Die Antwort ist kein Batch und hat ein eigenes Topic; sie berührt den Batch-Vertrag v1 nicht.

**Grenze:** Jeder MQTT-Client mit Schreibrecht auf `<base_topic>/bridge/#` kann Lese- und Tabellenabfragen auslösen. Das geht über `<base_topic>/<gerät>/set` mit `{"read": …}` und `<base_topic>/bridge/request/networkmap` bei Zigbee2MQTT ohnehin; der Kanal kann weniger (nur dieses Attribut, je Anfrage eine Tabellenseite) und begrenzt Menge und Takt selbst. Wer das verhindern will, beschränkt das Schreibrecht auf `<base_topic>/bridge/azd/#` über die ACL des Brokers.

## Regeln der Normalisierung

Reihenfolge je MQTT-Nachricht (`Normalizer.ingest`):

| # | Regel | Folge |
|---|---|---|
| 1 | retained | verworfen, `batches_retained_ignored` |
| 2 | Hülle ungültig | verworfen, `batches_rejected`, Grund in `last_rejection` |
| 2a | `sent_at` außerhalb `received_at - max_event_age_ms … received_at + max_future_skew_ms` (Uhr des Sammlers falsch) | verworfen, `batches_bad_time`, Grund in `last_rejection` |
| 3 | `(collector.id, seq)` bereits gesehen (Fenster `dedup_window`, älteste zuerst verdrängt) | verworfen, `batches_duplicate` |
| 4 | `seq < letzte seq` dieser `collector.id` (Nachzügler, auch aus einem älteren Lauf) | `batches_late`; war die `seq` als fehlend vermerkt, `batches_lost -= 1`; kein weiteres Ereignis |
| 5 | bisher unbekannte `collector.id` und es gab schon einen Lauf | Ereignis `collector_restarted` |
| 6 | `seq > letzte seq + 1` (je `collector.id`) | Ereignis `data_gap`, `batches_lost += fehlende`; die fehlenden `seq` (höchstens `dedup_window`) werden für Nachzügler vermerkt |
| 7 | Batch angenommen | `batches_accepted`, `last_batch_at = received_at`, `collector_dropped_events += dropped`, `events_invalid += ungültige Einzelereignisse` |
| 8 | je Ereignis: unbekannter Typ | `events_unknown_type` |
| 9 | je Ereignis: `t > sent_at + max_future_skew_ms` oder `t < sent_at - max_event_age_ms` | verworfen, `events_bad_time`; Zeit wird nie verschoben |
| 10 | sonst | Abbildung siehe unten, danach `events_accepted` |
| 11 | je Ereignis: Abbildung verletzt eine Invariante des Datenmodells | `events_invalid` statt `events_accepted` |

Jede unerwartete Ausnahme bei der Verarbeitung einer Nachricht (auch beim Speichern) wird protokolliert und als `internal_errors` gezählt; die Erfassung läuft mit der nächsten Nachricht weiter.

Weitere Regeln:

- Ungültige Einzelereignisse (falsche Typen, Bereiche, fehlende Pflichtfelder) verwerfen nur dieses Ereignis und werden gezählt.
- Fehlende Werte erzeugen keine Observation; nie wird `0` als Ersatz gespeichert.
- Eine kleinere `seq` als die letzte (kein Duplikat) wird angenommen, ohne die letzte `seq` zurückzusetzen.
- `data_gap`: `at = sent_at`, `details = {missing_batches, after_seq}`. `collector_restarted`: `at = sent_at`, `details = {previous, current}`. Beide `certainty = observed`.
- Standardwerte und Bereiche der Grenzwerte: [DATENMODELL.de.md](DATENMODELL.de.md#normalizersettings).

## Abbildung Ereignis → Observations

### Geräteauflösung

| Fall | Gerät |
|---|---|
| `ieee` vorhanden | `DeviceKey(instance_id, ieee)`; bei `frame_rx` wird zusätzlich die Adresse `nwk` beobachtet |
| `ieee` fehlt (`frame_rx`, `route_record`) | Adresszeitleiste: Gerät, das `nwk` zum Zeitpunkt `t` hielt; nicht auflösbar → `events_unresolved_device`, keine Observation |

### Observations

Qualität `good`, sofern nicht anders angegeben.

| Ereignis / Bedingung | `kind` | Wert | `unit` | `provenance` | `method` | `quality` |
|---|---|---|---|---|---|---|
| `frame_rx`, `lqi` gesetzt | `link_quality` | `lqi` | `lqi` | `coordinator` | `coordinator_frame_lqi` | `good` |
| `frame_rx`, `rssi` gesetzt | `signal_strength` | `rssi` | `dBm` | `coordinator` | `coordinator_frame_rssi` | `good` |
| `frame_rx`, `last_hop == nwk`, kein Broadcast | `last_hop` | `"self"` | `raw` | `coordinator` | `mac_source` | `good` |
| dito | `hop_count` | `1` | `hops` | `derived` | `mac_source_is_sender` | `good` |
| `frame_rx`, `last_hop != nwk`, kein Broadcast | `last_hop` | IEEE des Relais oder `nwk:0x....` | `raw` | `coordinator` | `mac_source` | `good` (Relais aufgelöst) / `limited` |
| dito, `radius` gesetzt, Schätzung `>= 2` | `hop_count` | `assumed_initial_radius - radius + 1` | `hops` | `estimated` | `radius_assumed_initial` | `limited` |
| `request_done` | `request_outcome` | `outcome` | `raw` | `measured` | `collector_request` | `good` |
| `request_done`, `ok`, `rtt_ms` gesetzt | `round_trip_time` | `rtt_ms` | `ms` | `measured` | `collector_request_timer` | `good` |
| `request_done`, nicht `ok` | `round_trip_time` | `null`, `unavailable_reason = "request ended with <outcome>"` | `ms` | `measured` | `collector_request_timer` | `good` |
| `request_done`, `queue_ms` gesetzt | `queue_time` | `queue_ms` | `ms` | `measured` | `collector_queue_timer` | `good` |
| `request_done`, `retries` gesetzt | `retries` | `retries` | `count` | `measured` | `adapter_retries` | `good` |
| `route_record` | `route_record` | Relais-IEEE bzw. `nwk:0x....`, kommagetrennt; leere Liste → `"direct"` | `raw` | `coordinator` | `route_record` | `good` (alle Relais aufgelöst) / `limited` |
| `request_done`, je Eintrag in `confirms` mit `status` | `send_status` | `"zstack:0x.."` (Wertebereich als Präfix) | `raw` | `coordinator` | `zstack_af_data_confirm` | `good` |
| dito | `confirm_time` | `ms` | `ms` | `measured` | `collector_confirm_timer` | `good` |
| dito, `status == 0xCD` (`NWK_NO_ROUTE`) | `no_route_confirm_time` | `ms` | `ms` | `measured` | `collector_confirm_timer` | `good` |
| `request_done`, je Eintrag mit `failure` | `send_status` und `confirm_time` | `null`, `unavailable_reason = "no AF_DATA_CONFIRM (<failure>)"` | `raw` / `ms` | `coordinator` | `zstack_af_data_confirm` | `good` |
| dito mit `srsp_status` | `send_status` statt `null` | `"zstack:0x.."` (gezählt wie ein Bestätigungsstatus) | `raw` | `coordinator` | `zstack_af_data_request_srsp` | `good` |
| `device_join` | `join_parent` | `"coordinator"` (`parent == 0`), IEEE des Parents oder `nwk:0x....` | `raw` | `coordinator` | `zdo_tc_dev_ind`, bei `source: "ember"` `ember_trust_center_join` | `good` (Coordinator oder aufgelöst) / `limited` |
| `frame_rx` mit `src_ep`/`zcl_tsn`, kein Broadcast, nicht der erste Frame dieses Zählers | `report_sequence` | `ok` (+1), `repeat` (+0), `gap` (+2…+16), `other` (sonst) | `raw` | `derived` | `zcl_tsn` | `good` |
| dito, `gap` | `reports_missed` | Abstand − 1 | `count` | `derived` | `zcl_tsn` | `good` |
| `state_published` | `z2m_processing_time` | `proc_ms` | `ms` | `measured` | `collector_publish_timer` | `good` |
| `message_sent` | `send_status` | `"slstatus:0x...."` (mindestens vier Hexziffern) | `raw` | `coordinator` | `ember_message_sent` | `good` |
| dito, `ms` gesetzt | `confirm_time` | `ms` | `ms` | `measured` | `collector_message_sent_timer` | `good` |

Hinweise:

- `frame_rx` ohne `last_hop` oder mit `broadcast: true`: keine `last_hop`-/`hop_count`-Observation.
- Hop-Schätzung: Der Start-Radius des Senders ist unbekannt; angenommen wird `assumed_initial_radius` (Standard `30`). Ergibt die Rechnung weniger als `2`, entsteht keine Observation.
- `request_done` mit `ok` ohne `rtt_ms`: keine `round_trip_time`-Observation. Das Gerät wird registriert, eine Adresse nicht.
- **Coordinator-Ausfall statt Gerätefehler:** Ist die Anfrage gescheitert und hat ihre letzte Datenanfrage `failure: "srsp_timeout"` (der Coordinator hat die Datenanfrage nicht quittiert), speichert der Normalisierer als `request_outcome` den Wert `coordinator_timeout` statt des gemeldeten `outcome` und zählt `requests_coordinator_timeout`. `round_trip_time` trägt dann `unavailable_reason = "request ended with coordinator_timeout"`.
- `confirms`: Alle Observations einer Anfrage tragen deren Zeitpunkt `t`; die Reihenfolge der Einträge bleibt in der Reihenfolge der Observations erhalten. Jeder Status wird netzweit je Wert gezählt (`send_status_counts`, höchstens 256 Werte). Ursachengruppen liefert `azd_core.model.send_status`: Coordinator-Engpass `0x10`, `0x11`, `0xB2`, `0xC7`, `0xF1`; Funkstörung `0xE1`; Geräteproblem `0xE9`, `0xF0`; Erfolg `0x00`; alles andere `other`. Werte anderer Bereiche (z. B. Ember `SLStatus`, Spezifikationswerte aus Logtexten wie `0xA7`) bekommen ein eigenes Präfix und fallen nie in diese Gruppen. Erklärungen DE/EN je Code stehen im ZeroStack-Katalog (`data/zerostack/`, Apache-2.0, `NOTICE`); `catalog_id()` nennt die Kennung, die ein Eintrag hätte; nicht jeder Code hat einen (alle Codes der Ursachengruppen haben einen, per Test belegt). Angezeigt werden Gruppen und Erklärungen erst mit der Oberfläche; bis dahin stehen die Zählungen je Code in `system/status`.
- Report-Nummerierung: Zähler je Gerät und Quell-Endpunkt, höchstens 16 384 Zähler (älteste zuerst vergessen). Der erste Frame und der erste nach mehr als 30 min Stille setzen den Zähler nur. Ein Frame, der älter ist als der zuletzt verglichene seines Zählers (Nachzügler), wird nicht verglichen und als `report_frames_out_of_order` gezählt. Die Bewertung „verlorene Reports“ (`losing_reports`) der Diagnose beruht auf `report_sequence` und `reports_missed`. `reports_missed` ist ein Rohwert und für sich allein kein Verlustnachweis: Manche Geräte teilen einen TSN-Zähler über alle Endpunkte, und Nachrichten an gebundene Geräte verbrauchen Nummern, die der Coordinator nie sieht. Erst die Vertrauensregel der Diagnose (mindestens 50 Frames, mindestens 90 % `ok`) macht daraus eine Aussage.
- EmberZNet: `message_sent` wird netzweit in `send_status_counts` gezählt, auch wenn das Gerät nicht auflösbar ist; Ursachengruppen kennt der Bereich `slstatus` nur für `0x0000` (Erfolg), alles andere ist `other` (auch `ZIGBEE_DELIVERY_FAILED` `0x0C02`, das nur sagt, dass keine Bestätigung kam). Für `SLStatus` gibt es keinen Katalogeintrag. `route_record.last_hop_lqi`/`last_hop_rssi` erzeugen keine Observation: Ein Route Record ist kein Verkehr des Geräts; die Werte werden derzeit nicht ausgewertet. `frame_rx.rssi` ergibt `signal_strength` wie oben.

### Ereignisse ohne Observations

| Ereignis | Wirkung |
|---|---|
| `address_seen` (und `frame_rx` mit `ieee`) | Adresszeitleiste: `changed` → Ereignis `address_changed` (`devices = [ieee]`, `details = {from_nwk, to_nwk}`); `late` → `events_late_address`; `new`/`unchanged` → nichts |
| `capabilities` | je Name (sortiert) `CapabilitySet.update`; neu oder Zustand geändert → Ereignis `capability_changed` (`details = {capability, state, reason}`) |
| `coordinator_reset` | Ereignis `coordinator_reset` (`at = t`, `certainty = observed`, `details = {reason, reason_name, expected, transport_rev, product_id, major_rel, minor_rel, hw_rev}`; fehlende Angaben `null`); `coordinator_resets += 1`. `reason_name`: `0x00` `power_up`, `0x01` `external`, `0x02` `watchdog` (TI MT API), `0x70`–`0x7F` `watchdog` (ZeroStack), sonst `unknown`. Ein Neustart ist zusätzlich an einer neuen `collector.id` (`collector_restarted`) erkennbar, wenn Zigbee2MQTT neu startet. |
| `device_join` | zusätzlich zur Observation `join_parent`: Adresszeitleiste wie `address_seen` |
| `transport_errors` | `transport_fcs_errors += fcs`, `transport_length_errors += length` |
| `ash_errors` | `ash_error_counts[name] += n` je Zähler (höchstens 64 Namen); Fehler der seriellen Verbindung, nie einem Gerät zugerechnet |
| `ncp_error` | Ereignis `transport_failure` (`at = t`, `certainty = observed`, keine Geräte, `details = {source, status}`); `ncp_errors += 1` |
| `stack_status` | Ereignis `stack_status` (`details = {status, status_name}`; `status_name`: `network_up`, `network_down`, `not_joined`, `channel_changed`, `network_opened`, `network_closed`, sonst `unknown`) |
| `network_status` | `network_status_counts["zigbee_nwk:0x.."] += 1`; noch keine Zuordnung zu Geräten |

## Zähler (`IngestStats`)

Je Instanz, sichtbar in `system/status` unter `instances[].ingest`.

| Zähler | Bedeutung |
|---|---|
| `batches_accepted` | angenommene Batches |
| `batches_duplicate` | als Duplikat verworfene Batches |
| `batches_retained_ignored` | verworfene retained Nachrichten |
| `batches_rejected` | Batches mit ungültiger Hülle |
| `batches_lost` | aus `seq`-Lücken erschlossene fehlende Batches, abzüglich später eingetroffener |
| `batches_late` | verspätet eingetroffene Batches (`seq` kleiner als die zuletzt angenommene) |
| `collector_dropped_events` | Summe von `dropped` aus angenommenen Batches |
| `batches_bad_time` | wegen unplausiblem `sent_at` verworfene Batches |
| `events_accepted` | zeitlich plausible Ereignisse bekannter Typen, die abgebildet wurden (auch wenn das Gerät nicht auflösbar war) |
| `events_invalid` | ungültige Einzelereignisse |
| `events_unknown_type` | Ereignisse unbekannten Typs |
| `events_bad_time` | wegen unplausiblem `t` verworfene Ereignisse |
| `events_unresolved_device` | Ereignisse ohne auflösbares Gerät (auch nicht auflösbare `nwk` bei `route_record`) |
| `events_late_address` | Adressbeobachtungen älter als die aktuelle Zuordnung |
| `observations_created` | erzeugte Observations |
| `internal_errors` | Nachrichten, deren Verarbeitung mit einer unerwarteten Ausnahme abbrach |
| `coordinator_resets` | gemeldete Neustarts des Coordinators |
| `requests_coordinator_timeout` | gescheiterte Anfragen, deren Datenanfrage der Coordinator nicht quittiert hat (SRSP-Zeitüberschreitung) |
| `transport_fcs_errors`, `transport_length_errors` | vom Sammler verworfene UNPI-Rahmenkandidaten (Prüfsumme, Länge) |
| `report_frames_out_of_order` | Frames mit Report-Nummer, die älter als der letzte verglichene ihres Zählers sind |
| `send_status_counts` | Objekt `"zstack:0x.."` bzw. `"slstatus:0x...."` → Anzahl, netzweit seit Start des Cores |
| `ash_error_counts`, `ncp_errors`, `network_status_counts` | EmberZNet: Zuwachs der ASH-Fehlerzähler je Name, Ausfälle der seriellen Verbindung, Network-Status-Befehle je Code (`"zigbee_nwk:0x.."`). Die drei erscheinen in `system/status` erst, wenn einer von ihnen einen Wert hat (Z-Stack-Instanzen bleiben unverändert). |
| `last_batch_at` | `received_at` des letzten angenommenen Batches (UTC-ms) oder `null` |
| `last_rejection` | Grund der letzten Ablehnung oder `null` |

## Replay-Dateiformat

[`replay.py`](../core/src/azd_core/adapters/replay.py), Funktion `load_replay` (erkennt das Format selbst, gzip erlaubt). Neben JSON Lines liest das Replay das Testdatenformat (Export `azd.export` v1 mit Abschnitt `messages`, [TESTDATENFORMAT.de.md](TESTDATENFORMAT.de.md)). JSON Lines (`load_jsonl`): UTF-8, eine MQTT-Nachricht je Zeile, Zeiten absolut und unverändert.

| Feld | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `topic` | str | ja | MQTT-Topic |
| `received_at` | int (kein bool) | ja | Empfangszeit, UTC-ms |
| `retained` | bool | nein, `false` | Retain-Flag |
| `payload` | beliebiger JSON-Wert oder `{"base64": "<…>"}` | ja | JSON-Wert wird kompakt als UTF-8 kodiert; ein Objekt mit genau dem Schlüssel `base64` liefert Rohbytes |

- Leere Zeilen und Zeilen, die (nach Leerraum) mit `#` beginnen, werden übersprungen.
- Fehler → `ReplayFileError` mit `<pfad>:<zeile>`.
- `ReplayTransport` liefert die Nachrichten der Reihe nach an passende Abos (`+` und abschließendes `#` unterstützt), wahlweise sofort, in Echtzeit, mit Faktor oder schrittweise; die Uhr des Cores folgt dabei der Zeit der Nachrichten. `publish` löst immer `SafetyError` aus.
- Start ohne Home Assistant: `python -m azd_core [--replay DATEI] [--config DATEI] [--speed max|realtime|FAKTOR] [--start base|now|ZEIT] [--step] [--summary]`; Exit-Codes `0` Erfolg, `2` Konfiguration/Argumente, `3` Replay-Datei unlesbar ([`__main__.py`](../core/src/azd_core/__main__.py), Bedienung in [TESTDATENFORMAT.de.md](TESTDATENFORMAT.de.md#replay)).

Beispieldatei: [`sample_batches.jsonl`](../core/src/azd_core/examples/sample_batches.jsonl). Sie enthält einen normalen Batch, ein Duplikat, einen verlorenen Batch (`seq` 2), eine retained Nachricht, einen unbekannten Ereignistyp, einen unplausiblen Zeitstempel, einen Adresswechsel und einen Sammler-Neustart.
