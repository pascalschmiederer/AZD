"""Measures of the infrastructure and self-diagnosis views.

Each has an entry in docs/DATENMODELL.md, section "Infrastruktur", table
"Infrastruktur-Kennzahlen"; a test keeps both equal and checks that every numeric value
the API gives out under ``self_diagnosis``, ``infrastructure/path`` and the host card
belongs to one of them.
"""

from __future__ import annotations

#: Measure -> where it appears (command and path in the answer).
INFRA_METRICS: dict[str, str] = {
    "segment_duration": "infrastructure/path segments[].p50, p95, n, window_ms",
    "z2m_processing": "infrastructure/path flag_values.z2m_processing.n, p50, p95, max",
    "loop_lag": "infrastructure/path flag_values.loop_lag.windows, p50, p99, max",
    "mqtt_transit": "infrastructure/path flag_values.mqtt_transit.n, p50, p95, max",
    "messages_per_min": "system/status self_diagnosis.messages_per_min.mqtt, "
    "collector_observations, window_min, covered_min",
    "processing_ms": "system/status self_diagnosis.processing_ms.n, p50, p95, window_min",
    "transport_queue": "system/status self_diagnosis.broker.queued, queue_limit",
    "transport_dropped": "system/status self_diagnosis.broker.dropped, gaps.transport_dropped",
    "data_gaps": "system/status self_diagnosis.gaps.batches_lost, collector_dropped_events",
    "internal_errors": "system/status self_diagnosis.errors.ingest_internal, "
    "infrastructure_failures, diagnosis_failures; self_diagnosis.evaluations, failures",
    "active_tasks": "system/status self_diagnosis.active_tasks",
    "write_rate": "system/status self_diagnosis.writes",
    "disk_life": "system/status self_diagnosis.disk_life",
    "host_uptime": "coordinator/info host_card.values[role=uptime]",
    "host_board_temperature": "coordinator/info host_card.values[role=board_temperature]",
}

#: Numeric keys of the answers and the measure they belong to (checked by a test).
NUMERIC_FIELDS: dict[str, str] = {
    "segments.n": "segment_duration",
    "segments.p50": "segment_duration",
    "segments.p95": "segment_duration",
    "segments.window_ms": "segment_duration",
    "window_ms": "segment_duration",
    "flag_values.z2m_processing": "z2m_processing",
    "flag_values.loop_lag": "loop_lag",
    "flag_values.mqtt_transit": "mqtt_transit",
    "messages_per_min": "messages_per_min",
    "processing_ms": "processing_ms",
    "broker.queued": "transport_queue",
    "broker.queue_limit": "transport_queue",
    "broker.dropped": "transport_dropped",
    "gaps.transport_dropped": "transport_dropped",
    "gaps.batches_lost": "data_gaps",
    "gaps.collector_dropped_events": "data_gaps",
    "errors": "internal_errors",
    "evaluations": "internal_errors",
    "failures": "internal_errors",
    "active_tasks": "active_tasks",
    "writes": "write_rate",
    "disk_life": "disk_life",
}

__all__ = ["INFRA_METRICS", "NUMERIC_FIELDS"]
