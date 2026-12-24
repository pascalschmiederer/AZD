"""Catalog of the key metrics.

Every metric ``stats/summary`` returns is listed here with its scope, its input data,
its unit and the provenance of its inputs. The full definition (source, method,
reference quantity, period, unit, minimum amount, meaning) is in
docs/DATENMODELL.md, section "Kennzahlen"; a test keeps both lists equal.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


class MetricScope(StrEnum):
    """Whether a metric describes one device or the whole instance."""

    DEVICE = "device"
    NETWORK = "network"


class MetricState(StrEnum):
    """Whether a metric has a value; everything but ``ok`` carries a ``reason``."""

    OK = "ok"
    #: Fewer values than the minimum amount (shown as "n of m").
    INSUFFICIENT_DATA = "insufficient_data"
    #: Nothing observed in the period.
    NO_DATA = "no_data"
    #: The collector or adapter cannot deliver the input (capability).
    NOT_SUPPORTED = "not_supported"
    #: Report numbering does not behave like a counter; no loss figure.
    NOT_COUNTABLE = "not_countable"
    #: The input exists in principle but is not available yet (e.g. needs a profile).
    UNAVAILABLE = "unavailable"


@dataclass(frozen=True, slots=True)
class MetricDefinition:
    """Short machine-readable part of a catalog entry."""

    key: str
    #: Where the metric appears: per device, for the instance (``network``) or both.
    scopes: tuple[MetricScope, ...]
    #: Observation kinds, events or counters the metric is computed from.
    sources: tuple[str, ...]
    unit: str | None
    #: Provenance of the inputs (``measured``, ``coordinator``, ``derived``, ``estimated``).
    provenance: tuple[str, ...]


_D, _N = (MetricScope.DEVICE,), (MetricScope.NETWORK,)
_B = (MetricScope.DEVICE, MetricScope.NETWORK)

CATALOG: dict[str, MetricDefinition] = {
    d.key: d
    for d in (
        MetricDefinition("response_time", _B, ("round_trip_time",), "ms", ("measured",)),
        MetricDefinition("requests", _B, ("request_outcome",), "%", ("measured",)),
        MetricDefinition("unanswered_requests", _B, ("request_outcome",), "%", ("measured",)),
        MetricDefinition("timeouts", _B, ("request_outcome",), "%", ("measured",)),
        MetricDefinition("error_classes", _B, ("request_outcome",), "count", ("measured",)),
        MetricDefinition("unconfirmed_requests", _D, (), "count", ("measured",)),
        MetricDefinition("retries", _B, ("retries",), "count", ("measured",)),
        MetricDefinition("link_quality", _D, ("link_quality",), "lqi", ("coordinator",)),
        MetricDefinition("signal_strength", _D, ("signal_strength",), "dBm", ("coordinator",)),
        MetricDefinition("hop_count", _D, ("hop_count",), "hops", ("derived", "estimated")),
        MetricDefinition(
            "report_gaps", _D, ("report_sequence", "reports_missed"), "%", ("derived",)
        ),
        MetricDefinition("missing_reports", _D, (), "count", ("derived",)),
        MetricDefinition("availability", _D, ("*",), "%", ("derived",)),
        MetricDefinition("data_gaps", _N, ("data_gap",), "count", ("measured",)),
        MetricDefinition(
            "not_evaluable_messages", _N, ("ingest_counters",), "count", ("measured",)
        ),
        MetricDefinition("stable_since", _N, ("device_ratings", "data_gap"), None, ("derived",)),
    )
}
