#!/usr/bin/env python3
"""Lesender Rauchtest gegen den MQTT-Broker des Nutzers.

Was: Meldet sich am Broker an, abonniert nur die Erkennungs-Topics
``+/bridge/info`` (bis drei Ebenen) und ``<base>/bridge/azd/events`` jeder gefundenen
Instanz, wartet eine Weile und fasst zusammen: gefundene Instanzen (Basistopic,
Version, Coordinator-Typ) und eingegangene Sammler-Batches.
Warum: Prüft Erkennung und Empfang am echten System, ohne es zu verändern.

Sicherheit:
- sendet nichts (kein publish), nutzt eine saubere Sitzung ohne gespeicherte Abos;
- liest die Zugangsdaten aus einer nie versionierten Datei unter tmp/;
- gibt weder Zugangsdaten noch Inhalte von bridge/info aus (die enthalten u. a. die
  Coordinator-Adresse), nur Basistopic, Version und Coordinator-Typ.

Aufruf: bash scripts/im-tmp.sh ../tmp/venv/bin/python -B ../scripts/rauchtest.py \\
            [--env ../tmp/rauchtest.env] [--seconds 60]
Datei (KEY=VALUE je Zeile): AZD_MQTT_HOST, AZD_MQTT_PORT (1883), AZD_MQTT_USERNAME,
AZD_MQTT_PASSWORD, AZD_MQTT_TLS (0/1).
"""

from __future__ import annotations

import argparse
import json
import sys
import threading
import time
from pathlib import Path
from typing import Any

import paho.mqtt.client as paho
from paho.mqtt.enums import CallbackAPIVersion

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "core" / "src"))

from azd_core.discovery import DISCOVERY_TOPICS, parse_bridge_info  # noqa: E402
from azd_core.ingest.contract import ContractError, parse_batch  # noqa: E402


def read_env(path: Path) -> dict[str, str]:
    """KEY=VALUE lines; comments and blank lines are skipped."""
    values: dict[str, str] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


class Listener:
    """Collects bridge info and collector batches; never publishes."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.found: dict[str, Any] = {}
        self.batches: dict[str, list[dict[str, Any]]] = {}
        self.connected = threading.Event()
        self.problem: list[str] = []
        self.errors: list[str] = []

    def on_connect(self, client: paho.Client, _u: Any, _f: Any, reason: Any, _p: Any) -> None:
        if reason.is_failure:
            self.problem.append(f"Anmeldung abgelehnt: {reason}")
        else:
            for topic in DISCOVERY_TOPICS:
                client.subscribe(topic, qos=0)
        self.connected.set()

    def on_message(self, client: paho.Client, _u: Any, msg: paho.MQTTMessage) -> None:
        # paho stops its loop on an exception in a callback, silently for this script:
        # record the type only (never the payload, it may hold installation details).
        try:
            self._handle(client, msg)
        except Exception as err:  # reported below; the loop must go on
            with self.lock:
                self.errors.append(f"{type(err).__name__} bei {msg.topic.split('/', 1)[0]}/…")

    def _handle(self, client: paho.Client, msg: paho.MQTTMessage) -> None:
        if msg.topic.endswith("/bridge/azd/events"):
            self._batch(msg)
            return
        info = parse_bridge_info(msg.topic, msg.payload)
        if info is None or not msg.payload:
            return
        with self.lock:
            new = info.base_topic not in self.found
            self.found[info.base_topic] = info
        if new:
            client.subscribe(f"{info.base_topic}/bridge/azd/events", qos=0)

    def _batch(self, msg: paho.MQTTMessage) -> None:
        base = msg.topic.removesuffix("/bridge/azd/events")
        entry: dict[str, Any] = {"retained": msg.retain, "bytes": len(msg.payload)}
        try:
            batch = parse_batch(msg.payload)
            entry.update(seq=batch.seq, events=len(batch.events), collector=batch.collector_version)
        except ContractError as err:
            entry["invalid"] = str(err)[:120]
        with self.lock:
            self.batches.setdefault(base, []).append(entry)

    def report(self) -> dict[str, Any]:
        with self.lock:
            return {
                "instanzen": [
                    {"basistopic": i.base_topic, "version": i.version, "coordinator": i.coordinator}
                    for i in sorted(self.found.values(), key=lambda i: i.base_topic)
                ],
                "sammler_batches": self.batches,
                "auswertungsfehler": self.errors[:10],
            }


def main() -> int:
    parser = argparse.ArgumentParser(description="Lesender Rauchtest (sendet nichts).")
    parser.add_argument("--env", default=str(ROOT / "tmp" / "rauchtest.env"))
    parser.add_argument("--seconds", type=float, default=60.0)
    args = parser.parse_args()
    env = read_env(Path(args.env))
    host = env.get("AZD_MQTT_HOST", "")
    if not host:
        print(f"Fehler: AZD_MQTT_HOST fehlt in {args.env}", file=sys.stderr)
        return 2
    listener = Listener()
    client = paho.Client(
        CallbackAPIVersion.VERSION2,
        client_id=f"azd-rauchtest-{int(time.time())}",
        clean_session=True,
    )
    if env.get("AZD_MQTT_USERNAME"):
        client.username_pw_set(env["AZD_MQTT_USERNAME"], env.get("AZD_MQTT_PASSWORD") or None)
    if env.get("AZD_MQTT_TLS") == "1":
        client.tls_set()
    client.on_connect = listener.on_connect
    client.on_message = listener.on_message
    try:
        client.connect(host, int(env.get("AZD_MQTT_PORT") or 1883), keepalive=30)
    except OSError as err:
        print(f"Fehler: Broker nicht erreichbar ({type(err).__name__})", file=sys.stderr)
        return 1
    client.loop_start()
    try:
        if not listener.connected.wait(10) or listener.problem:
            reason = listener.problem[0] if listener.problem else "keine Antwort des Brokers"
            print(f"Fehler: {reason}", file=sys.stderr)
            return 1
        print(f"Verbunden; lausche {args.seconds:.0f} s, sende nichts ...")
        time.sleep(args.seconds)
    finally:
        client.loop_stop()
        client.disconnect()
    report = listener.report()
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if report["instanzen"] and not report["auswertungsfehler"] else 1


if __name__ == "__main__":
    sys.exit(main())
