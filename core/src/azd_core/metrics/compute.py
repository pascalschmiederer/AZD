"""Key metrics per device and per instance from summarized statistics.

Pure functions without I/O: input is a ``summary_only`` result of
:meth:`Storage.query_stats`, output is the ``stats/summary`` layout
(docs/API.md). Definitions: docs/DATENMODELL.md, section "Kennzahlen".

Rules shared by every metric:

* Every metric names its period (``start``, ``end``), unit, input provenance and
  whether the period was fully recorded (``complete``).
* Without enough values there is no number but a ``state`` with ``reason`` and, where a
  minimum amount applies, ``n`` and ``min_samples``.
* Data gaps are no losses and no outages: they are only reported.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from typing import Any, NamedTuple

from ..config import MetricsSettings
from .catalog import CATALOG, MetricState
from .histogram import class_index, class_range, percentile

#: ``request_outcome`` values that are their own metric and not an error class.
_OK, _TIMEOUT = "ok", "timeout"
#: Error classes always listed, also with zero (values of the collector contract and
#: ``coordinator_timeout`` of the normalizer); other values are added as they appear.
ERROR_CLASSES = ("no_route", "no_ack", "expired", "busy", "other", "coordinator_timeout")
#: Counters of ``IngestStats`` that count messages AZD could not evaluate.
NOT_EVALUABLE_COUNTERS = (
    "batches_rejected",
    "batches_bad_time",
    "events_invalid",
    "events_unknown_type",
    "events_bad_time",
    "events_unresolved_device",
    "internal_errors",
)
#: Capability (collector ``capabilities`` event) behind a metric, for "not supported".
METRIC_CAPABILITY = {
    "response_time": "round_trips",
    "requests": "round_trips",
    "unanswered_requests": "round_trips",
    "timeouts": "round_trips",
    "error_classes": "round_trips",
    "retries": "retries",
    "signal_strength": "rssi",
    "hop_count": "hops",
    "report_gaps": "sequence",
}

type Aggregate = Mapping[str, Any]
type Metric = dict[str, Any]


def _r1(value: float | None) -> float | None:
    return None if value is None else round(value, 1)


def _pct(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


class _Context:
    """Period, completeness and settings shared by all metrics of one result."""

    def __init__(
        self,
        result: Mapping[str, Any],
        settings: MetricsSettings,
        capabilities: Mapping[str, str],
    ) -> None:
        self.start: int = result["start"]
        self.end: int = result["end"]
        self.complete: bool = bool(result["complete"])
        reasons = sorted({str(g.get("reason")) for g in result.get("gaps") or []})
        #: Why the period is incomplete (gap reasons), ``None`` when complete.
        self.incomplete_reason: str | None = ", ".join(reasons) if reasons else None
        self.settings = settings
        self.capabilities = capabilities

    def metric(self, key: str, state: MetricState, reason: str | None, **fields: Any) -> Metric:
        """One metric in the common layout; fields of a missing value stay ``None``."""
        definition = CATALOG[key]
        return {
            "state": state.value,
            "reason": reason,
            "unit": definition.unit,
            "provenance": list(definition.provenance),
            "start": self.start,
            "end": self.end,
            "complete": self.complete,
            "incomplete_reason": self.incomplete_reason,
            **fields,
        }

    def unsupported(self, key: str) -> str | None:
        """Reason why the collector cannot deliver the input of ``key``, else ``None``."""
        name = METRIC_CAPABILITY.get(key)
        if name is not None and self.capabilities.get(name) == "unsupported":
            return f"capability {name} is not supported by this collector or adapter"
        return None


# -- device metrics -----------------------------------------------------------------------


def response_time(ctx: _Context, rtt: Aggregate | None, attempts: int) -> Metric:
    """Median, p95 and maximum of the answered requests."""
    empty = {
        "n": 0,
        "min_samples": ctx.settings.min_samples,
        "p50": None,
        "p95": None,
        "max": None,
        "p50_class": None,
        "p95_class": None,
        "histogram_count": 0,
    }
    reason = ctx.unsupported("response_time")
    n = int(rtt["numeric_count"]) if rtt else 0
    if reason is not None and not n:
        return ctx.metric("response_time", MetricState.NOT_SUPPORTED, reason, **empty)
    if not n:
        why = "no answered request in the period" if attempts else "no request observed"
        return ctx.metric("response_time", MetricState.NO_DATA, why, **empty)
    assert rtt is not None
    hist = {int(k): int(v) for k, v in (rtt.get("histogram") or {}).items()}
    hist_n = sum(hist.values())
    fields: dict[str, Any] = {**empty, "n": n, "histogram_count": hist_n}
    if n < ctx.settings.min_samples:
        return ctx.metric(
            "response_time",
            MetricState.INSUFFICIENT_DATA,
            f"too few values ({n} of {ctx.settings.min_samples})",
            **fields,
        )
    if hist_n < ctx.settings.min_samples:
        # Only intervals written before the histograms existed (schema 4).
        return ctx.metric(
            "response_time",
            MetricState.INSUFFICIENT_DATA,
            f"too few values with duration classes ({hist_n} of {ctx.settings.min_samples})",
            **fields,
        )
    maximum = rtt.get("max")
    p50 = percentile(hist, 0.5, maximum)
    p95 = percentile(hist, 0.95, maximum)
    fields.update(
        p50=_r1(p50),
        p95=_r1(p95),
        max=_r1(maximum),
        p50_class=_class_of(p50),
        p95_class=_class_of(p95),
    )
    metric = ctx.metric("response_time", MetricState.OK, None, **fields)
    if hist_n < n:
        metric["complete"] = False
        metric["incomplete_reason"] = ", ".join(
            filter(None, [ctx.incomplete_reason, f"percentiles from {hist_n} of {n} values"])
        )
    return metric


def _class_of(value: float | None) -> list[float | None] | None:
    """Bounds of the duration class holding ``value`` (the documented accuracy)."""
    if value is None:
        return None
    low, high = class_range(class_index(value))
    return [low, high]


def request_metrics(ctx: _Context, outcome: Aggregate | None) -> dict[str, Metric]:
    """Attempts and success rate, unanswered requests, timeouts and error classes.

    Each is its own metric with the observed requests as reference.
    No sum of them is called "packet loss".
    """
    values: dict[str, int] = dict(outcome["values"]) if outcome else {}
    attempts = sum(values.values())
    ok = values.get(_OK, 0)
    unanswered = attempts - ok
    timeouts = values.get(_TIMEOUT, 0)
    classes = {name: values.get(name, 0) for name in ERROR_CLASSES}
    for name, count in sorted(values.items()):
        if name not in (_OK, _TIMEOUT):
            classes[name] = count
    m = ctx.settings.min_samples
    out: dict[str, Metric] = {}
    reason = ctx.unsupported("requests")
    if not attempts:
        state = MetricState.NOT_SUPPORTED if reason else MetricState.NO_DATA
        why = reason or "no request observed"
        rate_state, rate_reason = state, why
    elif attempts < m:
        state, why = MetricState.OK, None
        rate_state = MetricState.INSUFFICIENT_DATA
        rate_reason = f"too few requests ({attempts} of {m})"
    else:
        state, why = MetricState.OK, None
        rate_state, rate_reason = MetricState.OK, None
    rated = rate_state is MetricState.OK
    common = {"attempts": attempts, "min_samples": m}
    out["requests"] = ctx.metric(
        "requests",
        rate_state,
        rate_reason,
        **common,
        ok=ok if attempts else None,
        success_rate=_pct(ok, attempts) if rated else None,
    )
    out["unanswered_requests"] = ctx.metric(
        "unanswered_requests",
        rate_state,
        rate_reason,
        **common,
        count=unanswered if attempts else None,
        share=_pct(unanswered, attempts) if rated else None,
    )
    out["timeouts"] = ctx.metric(
        "timeouts",
        rate_state,
        rate_reason,
        **common,
        count=timeouts if attempts else None,
        share=_pct(timeouts, attempts) if rated else None,
    )
    out["error_classes"] = ctx.metric(
        "error_classes",
        state,
        why,
        attempts=attempts,
        counts=classes if attempts else None,
    )
    return out


def unconfirmed_requests(ctx: _Context) -> Metric:
    """Requests without an expected answer: not reported by collector contract v1."""
    return ctx.metric(
        "unconfirmed_requests",
        MetricState.NOT_SUPPORTED,
        "collector contract v1 does not report requests without an expected answer",
        count=None,
    )


def retries(ctx: _Context, agg: Aggregate | None) -> Metric:
    """Adapter retries per request (Z-Stack only)."""
    n = int(agg["numeric_count"]) if agg else 0
    m = ctx.settings.min_samples
    fields: dict[str, Any] = {"requests": n, "min_samples": m, "total": None, "rate": None}
    fields["max"] = None
    reason = ctx.unsupported("retries")
    if not n:
        if reason:
            return ctx.metric("retries", MetricState.NOT_SUPPORTED, reason, **fields)
        return ctx.metric("retries", MetricState.NO_DATA, "no retry count observed", **fields)
    assert agg is not None
    total = int(agg["sum"] or 0)
    if n < m:
        fields["total"] = total
        return ctx.metric(
            "retries", MetricState.INSUFFICIENT_DATA, f"too few requests ({n} of {m})", **fields
        )
    fields.update(total=total, rate=round(total / n, 3), max=agg.get("max"))
    return ctx.metric("retries", MetricState.OK, None, **fields)


def signal(ctx: _Context, key: str, agg: Aggregate | None) -> Metric:
    """Mean, minimum and maximum of LQI or RSSI as reported by the coordinator."""
    n = int(agg["numeric_count"]) if agg else 0
    m = ctx.settings.min_samples
    fields: dict[str, Any] = {"n": n, "min_samples": m, "mean": None, "min": None, "max": None}
    reason = ctx.unsupported(key)
    if not n:
        if reason:
            return ctx.metric(key, MetricState.NOT_SUPPORTED, reason, **fields)
        return ctx.metric(key, MetricState.NO_DATA, "no frame with this value", **fields)
    assert agg is not None
    if n < m:
        return ctx.metric(
            key, MetricState.INSUFFICIENT_DATA, f"too few values ({n} of {m})", **fields
        )
    fields.update(mean=_r1(agg["mean"]), min=agg["min"], max=agg["max"])
    return ctx.metric(key, MetricState.OK, None, **fields)


def hop_count(ctx: _Context, agg: Aggregate | None) -> Metric:
    """Hops to the coordinator: heard directly (derived, 1) or estimated from the radius.

    The normalizer writes direct frames with quality ``good`` and estimates with
    ``limited`` (docs/SAMMLER_VERTRAG.md), so ``degraded`` counts the estimates. With
    any estimate the provenance includes ``estimated``; nothing is ``measured``.
    """
    n = int(agg["numeric_count"]) if agg else 0
    m = ctx.settings.min_samples
    fields: dict[str, Any] = {
        "n": n,
        "min_samples": m,
        "direct": None,
        "estimated": None,
        "mean": None,
        "max": None,
    }
    reason = ctx.unsupported("hop_count")
    if not n:
        if reason:
            return ctx.metric("hop_count", MetricState.NOT_SUPPORTED, reason, **fields)
        return ctx.metric("hop_count", MetricState.NO_DATA, "no frame with hop data", **fields)
    assert agg is not None
    estimated = min(int(agg["degraded"]), n)
    fields.update(direct=n - estimated, estimated=estimated)
    if n < m:
        metric = ctx.metric(
            "hop_count", MetricState.INSUFFICIENT_DATA, f"too few values ({n} of {m})", **fields
        )
    else:
        fields.update(mean=_r1(agg["mean"]), max=agg["max"])
        metric = ctx.metric("hop_count", MetricState.OK, None, **fields)
    metric["provenance"] = ["derived", "estimated"] if estimated else ["derived"]
    return metric


def report_gaps(ctx: _Context, seq: Aggregate | None, missed: Aggregate | None) -> Metric:
    """Lost reports from the ZCL sequence numbers.

    Trusted only with at least ``reports_min_counted`` counted frames of which at least
    ``reports_min_ok_pct`` percent followed on; otherwise "not countable" without a
    figure. ``missed_pct = missed / (counted + missed)``. Not a general packet loss.
    """
    values: dict[str, int] = dict(seq["values"]) if seq else {}
    ok, repeat, gap = (values.get(k, 0) for k in ("ok", "repeat", "gap"))
    counted = sum(values.values())
    other = counted - ok - repeat - gap
    missed_total = int(missed.get("sum") or 0) if missed else 0
    s = ctx.settings
    fields: dict[str, Any] = {
        "counted": counted,
        "ok": ok,
        "repeat": repeat,
        "gap": gap,
        "other": other,
        "missed": None,
        "missed_pct": None,
        "reliable": False,
        "min_counted": s.reports_min_counted,
        "min_ok_pct": s.reports_min_ok_pct,
    }
    reason = ctx.unsupported("report_gaps")
    if not counted:
        if reason:
            return ctx.metric("report_gaps", MetricState.NOT_SUPPORTED, reason, **fields)
        return ctx.metric("report_gaps", MetricState.NO_DATA, "no numbered report frame", **fields)
    if counted < s.reports_min_counted:
        return ctx.metric(
            "report_gaps",
            MetricState.INSUFFICIENT_DATA,
            f"too few counted frames ({counted} of {s.reports_min_counted})",
            **fields,
        )
    if ok * 100 < s.reports_min_ok_pct * counted:
        return ctx.metric(
            "report_gaps",
            MetricState.NOT_COUNTABLE,
            f"only {_pct(ok, counted)} % of the frames followed on "
            f"(at least {s.reports_min_ok_pct} % needed)",
            **fields,
        )
    fields.update(
        missed=missed_total,
        missed_pct=_pct(missed_total, counted + missed_total),
        reliable=True,
    )
    return ctx.metric("report_gaps", MetricState.OK, None, **fields)


def missing_reports(ctx: _Context, report: Mapping[str, Any] | None = None) -> Metric:
    """Expected reports that did not come since the last sign of life.

    ``report`` is ``{"interval_min", "last_seen", "now"}`` from the effective profile
    and the diagnosis engine; only for periods ending now. ``count`` is the number of
    whole report intervals passed since the last sign of life (0 while within one).
    """
    fields: dict[str, Any] = {
        "count": None,
        "interval_min": None,
        "last_seen": None,
        "overdue_ms": None,
    }
    if report is None:
        return ctx.metric(
            "missing_reports",
            MetricState.UNAVAILABLE,
            "only for periods ending now (the last sign of life is kept in memory)",
            **fields,
        )
    interval = report.get("interval_min")
    fields["interval_min"] = interval
    if not interval:
        return ctx.metric(
            "missing_reports",
            MetricState.UNAVAILABLE,
            "the diagnostic profile expects no report interval",
            **fields,
        )
    last = report.get("last_seen")
    if last is None:
        return ctx.metric("missing_reports", MetricState.NO_DATA, "no sign of life known", **fields)
    silent = max(0, int(report["now"]) - int(last))
    step = int(interval) * 60_000
    fields.update(count=silent // step, last_seen=last, overdue_ms=max(0, silent - step))
    return ctx.metric("missing_reports", MetricState.OK, None, **fields)


def availability(ctx: _Context, with_data: int, covered: int) -> Metric:
    """Share of recorded intervals with at least one observation of the device."""
    fields: dict[str, Any] = {
        "intervals_with_data": with_data,
        "intervals_recorded": covered,
        "share": None,
    }
    if not covered:
        return ctx.metric(
            "availability", MetricState.NO_DATA, "no recorded interval in the period", **fields
        )
    if not with_data:
        return ctx.metric(
            "availability", MetricState.NO_DATA, "no observation in the period", **fields
        )
    fields["share"] = _pct(min(with_data, covered), covered)
    return ctx.metric("availability", MetricState.OK, None, **fields)


# -- intervals and gaps -----------------------------------------------------------------


def gap_ranges(result: Mapping[str, Any], retention: bool = True) -> list[tuple[int, int]]:
    """Periods without recording (retention, collector, storage buffer) inside the range.

    A gap event without ``from``/``to`` (lost collector batches, only ``at`` known) has
    no known extent and covers no interval; it still makes the period incomplete.
    """
    start, end = int(result["start"]), int(result["end"])
    ranges = []
    for gap in result.get("gaps") or []:
        if not retention and gap.get("reason") == "retention":
            continue
        at = gap.get("at")
        low = gap.get("from")
        high = gap.get("to")
        low = low if isinstance(low, int) else at if isinstance(at, int) else start
        high = high if isinstance(high, int) else at if isinstance(at, int) else end
        low, high = max(low, start), min(high, end)
        if high > low:
            ranges.append((low, high))
    return ranges


# -- network metrics ----------------------------------------------------------------------


def data_gaps(ctx: _Context, result: Mapping[str, Any], ingest: Mapping[str, Any] | None) -> Metric:
    """MQTT and storage gaps (``data_gap`` events) in the period; never a loss.

    ``since_core_start`` adds the collector counters of lost batches and of events the
    collector dropped; they are not stored per interval.
    """
    since_start = (
        {k: int(ingest.get(k) or 0) for k in ("batches_lost", "collector_dropped_events")}
        if ingest is not None
        else None
    )
    if not result.get("recorded_intervals"):
        return ctx.metric(
            "data_gaps",
            MetricState.NO_DATA,
            "nothing recorded in the period",
            count=None,
            reasons=None,
            unrecorded_ms=None,
            since_core_start=since_start,
        )
    reasons: dict[str, int] = {}
    for gap in result.get("gaps") or []:
        if gap.get("reason") == "retention":
            continue
        reasons[gap["reason"]] = reasons.get(gap["reason"], 0) + 1
    total = sum(reasons.values())
    duration = sum(high - low for low, high in gap_ranges(result, retention=False))
    return ctx.metric(
        "data_gaps",
        MetricState.OK,
        None,
        count=total,
        reasons=dict(sorted(reasons.items())),
        unrecorded_ms=duration,
        since_core_start=since_start,
    )


def not_evaluable_messages(ctx: _Context, ingest: Mapping[str, Any] | None) -> Metric:
    """Messages AZD could not evaluate, by cause; counted since the core started.

    The counters are not stored per interval, so this metric deliberately names its
    own period (``scope: since_core_start``) instead of the requested one.
    """
    metric = ctx.metric(
        "not_evaluable_messages",
        MetricState.OK if ingest is not None else MetricState.NO_DATA,
        None if ingest is not None else "instance not connected",
        scope="since_core_start",
        counts=(
            {k: int(ingest.get(k) or 0) for k in NOT_EVALUABLE_COUNTERS}
            if ingest is not None
            else None
        ),
    )
    metric["start"] = metric["end"] = None
    metric["complete"] = metric["incomplete_reason"] = None
    if ingest is not None:
        metric["total"] = sum(metric["counts"].values())
    else:
        metric["total"] = None
    return metric


class Disturbance(NamedTuple):
    """One period in which the network counted as disturbed (``stable_since``).

    ``device`` and ``level`` name a device rated warning or critical, ``kind`` an
    infrastructure incident (``infra.kind``); both empty: source unknown.
    """

    start: int
    end: int | None
    device: str | None = None
    level: str | None = None
    kind: str | None = None


#: Device levels that count as disturbance, in display order.
_DISTURBED_LEVELS = ("warning", "critical")


def open_disturbances(items: Iterable[Disturbance]) -> list[dict[str, Any]]:
    """Open disturbances grouped for display: device ratings, then infrastructure kinds.

    ``device_rating``: devices per level (sorted) with their count and the oldest start;
    ``infrastructure``: one entry per ``kind`` with its oldest start. Disturbances
    without a known source are not listed (they still count as disturbed).
    """
    devices: dict[str, dict[str, int]] = {level: {} for level in _DISTURBED_LEVELS}
    kinds: dict[str, int] = {}
    for item in items:
        if item.device is not None and item.level in devices:
            seen = devices[item.level]
            seen[item.device] = min(item.start, seen.get(item.device, item.start))
        elif item.kind is not None:
            kinds[item.kind] = min(item.start, kinds.get(item.kind, item.start))
    out: list[dict[str, Any]] = []
    starts = [at for seen in devices.values() for at in seen.values()]
    if starts:
        out.append(
            {
                "type": "device_rating",
                "since": min(starts),
                "counts": {level: len(seen) for level, seen in devices.items()},
                "devices": {level: sorted(seen) for level, seen in devices.items()},
            }
        )
    out.extend(
        {"type": "infrastructure", "kind": kind, "since": at}
        for kind, at in sorted(kinds.items(), key=lambda pair: (pair[1], pair[0]))
    )
    return out


def stable_since(
    *,
    now: int,
    history_start: int | None,
    disturbances: Iterable[Disturbance | tuple[int, int | None]],
    gaps: Iterable[tuple[int | None, int | None]],
    min_history_ms: int,
) -> dict[str, Any]:
    """Time since the instance runs without disturbance.

    ``disturbances`` are periods in which a device was rated warning or critical or an
    infrastructure event was open (``end`` ``None``: still open); plain ``(start, end)``
    pairs have no known source. ``gaps`` are periods without recording. Never more
    stability than recorded:

    * still disturbed: ``stable`` false, ``since`` ``None``; ``open`` names what is open
      (:func:`open_disturbances`), ``disturbed_since`` the oldest open start;
    * history shorter than ``min_history_ms``: ``insufficient_data``;
    * a gap after the last disturbance: "at least since" the end of the gap;
    * an open gap or one without known end: ``unknown`` (``state`` ``no_data``);
    * no disturbance recorded at all: "at least since" the start of the history.
    """
    base: dict[str, Any] = {
        "since": None,
        "qualifier": None,
        "stable": None,
        "open": [],
        "disturbed_since": None,
    }
    if history_start is None or now - history_start < min_history_ms:
        return {
            **base,
            "state": MetricState.INSUFFICIENT_DATA.value,
            "reason": f"less than {min_history_ms // 60_000} min of history",
        }
    last_end = history_start
    qualifier = "at_least"
    still_open: list[Disturbance] = []
    for raw in disturbances:
        item = raw if isinstance(raw, Disturbance) else Disturbance(*raw)
        if item.end is None or item.end > now:
            still_open.append(item)
        elif item.end >= last_end:
            last_end, qualifier = item.end, "exact"
    if still_open:
        return {
            **base,
            "state": MetricState.OK.value,
            "reason": None,
            "stable": False,
            "open": open_disturbances(still_open),
            "disturbed_since": min(item.start for item in still_open),
        }
    for _low, high in gaps:
        if high is None or high > now:
            return {
                **base,
                "state": MetricState.NO_DATA.value,
                "reason": "recording gap without known end: unknown",
            }
        if high > last_end:
            last_end, qualifier = high, "at_least"
    return {
        **base,
        "state": MetricState.OK.value,
        "reason": None,
        "since": last_end,
        "qualifier": qualifier,
        "stable": True,
    }


def stable_since_metric(ctx: _Context, stable: Mapping[str, Any] | None = None) -> Metric:
    """Network ``stable_since`` from the rating change events of the diagnosis engine.

    ``stable`` is the result of :func:`stable_since`; without it (period not
    ending now, single device) no value is given, because ignoring device problems would
    show more stability than recorded.
    """
    if stable is None:
        return ctx.metric(
            "stable_since",
            MetricState.UNAVAILABLE,
            "only for the whole instance and periods ending now",
            since=None,
            qualifier=None,
            stable=None,
            open=[],
            disturbed_since=None,
            rating_period=None,
        )
    return ctx.metric(
        "stable_since",
        MetricState(stable["state"]),
        stable.get("reason"),
        since=stable.get("since"),
        qualifier=stable.get("qualifier"),
        stable=stable.get("stable"),
        open=list(stable.get("open") or []),
        disturbed_since=stable.get("disturbed_since"),
        rating_period=stable.get("rating_period"),
    )


# -- assembly -----------------------------------------------------------------------------


def device_metrics(
    ctx: _Context,
    series: Mapping[str, Aggregate],
    intervals: int,
    recorded: int,
    report: Mapping[str, Any] | None = None,
) -> dict[str, Metric]:
    """All device metrics from the summaries of one device (``kind`` -> aggregate)."""
    outcome = series.get("request_outcome")
    attempts = sum(dict(outcome["values"]).values()) if outcome else 0
    metrics: dict[str, Metric] = {
        "response_time": response_time(ctx, series.get("round_trip_time"), attempts)
    }
    metrics.update(request_metrics(ctx, outcome))
    metrics["unconfirmed_requests"] = unconfirmed_requests(ctx)
    metrics["retries"] = retries(ctx, series.get("retries"))
    metrics["link_quality"] = signal(ctx, "link_quality", series.get("link_quality"))
    metrics["signal_strength"] = signal(ctx, "signal_strength", series.get("signal_strength"))
    metrics["hop_count"] = hop_count(ctx, series.get("hop_count"))
    metrics["report_gaps"] = report_gaps(
        ctx, series.get("report_sequence"), series.get("reports_missed")
    )
    metrics["missing_reports"] = missing_reports(ctx, report)
    metrics["availability"] = availability(ctx, intervals, recorded)
    return metrics


def merge_aggregates(aggregates: Iterable[Aggregate]) -> dict[str, Any] | None:
    """Sum aggregates of several devices (same kind) into one; ``None`` without any.

    Counts, sums, value counts and duration classes add up exactly, so instance
    percentiles follow the same method as those of one device.
    """
    merged: dict[str, Any] | None = None
    for agg in aggregates:
        if merged is None:
            merged = {
                "count": 0,
                "degraded": 0,
                "numeric_count": 0,
                "sum": None,
                "min": None,
                "max": None,
                "values": {},
                "histogram": {},
            }
        merged["count"] += int(agg.get("count") or 0)
        merged["degraded"] += int(agg.get("degraded") or 0)
        merged["numeric_count"] += int(agg.get("numeric_count") or 0)
        if agg.get("sum") is not None:
            merged["sum"] = (merged["sum"] or 0) + agg["sum"]
        for key, pick in (("min", min), ("max", max)):
            if agg.get(key) is not None:
                merged[key] = agg[key] if merged[key] is None else pick(merged[key], agg[key])
        for field in ("values", "histogram"):
            for value, number in (agg.get(field) or {}).items():
                merged[field][value] = merged[field].get(value, 0) + int(number)
    if merged is not None:
        n = merged["numeric_count"]
        merged["mean"] = merged["sum"] / n if n and merged["sum"] is not None else None
    return merged


def network_metrics(
    ctx: _Context, by_device: Mapping[str, Mapping[str, Aggregate]]
) -> dict[str, Metric]:
    """Response time, requests, losses by kind and retries over all queried devices."""

    def merged(kind: str) -> dict[str, Any] | None:
        return merge_aggregates(s[kind] for s in by_device.values() if kind in s)

    outcome = merged("request_outcome")
    attempts = sum(outcome["values"].values()) if outcome else 0
    metrics = {"response_time": response_time(ctx, merged("round_trip_time"), attempts)}
    metrics.update(request_metrics(ctx, outcome))
    metrics["retries"] = retries(ctx, merged("retries"))
    for metric in metrics.values():
        metric["devices"] = len(by_device)
    return metrics


def summarize(
    result: Mapping[str, Any],
    *,
    settings: MetricsSettings,
    capabilities: Mapping[str, str],
    ingest: Mapping[str, Any] | None,
    devices: Sequence[str] = (),
    with_devices: bool = True,
    report_status: Mapping[str, Mapping[str, Any]] | None = None,
    stable: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """The ``stats/summary`` result for a ``summary_only`` statistics result.

    ``devices`` adds known devices without any data in the period (all metrics then
    say ``no_data``); ``capabilities`` maps capability names to their state.
    ``with_devices`` false leaves out the device list (``devices`` ``null``), the compact
    form for views that only show instance values. ``report_status`` (per
    IEEE) and ``stable`` come from the diagnosis engine (``missing_reports`` and
    ``stable_since``).
    """
    ctx = _Context(result, settings, capabilities)
    by_device: dict[str, dict[str, Aggregate]] = {}
    for item in result["series"]:
        by_device.setdefault(item["ieee"], {})[item["kind"]] = item["summary"]
    for ieee in devices:
        by_device.setdefault(ieee, {})
    recorded = int(result.get("recorded_intervals") or 0)
    counts: Mapping[str, int] = result.get("device_intervals") or {}
    return {
        "instance_id": result["instance_id"],
        "ieee": result["ieee"],
        "requested_start": result["requested_start"],
        "requested_end": result["requested_end"],
        "start": result["start"],
        "end": result["end"],
        "resolution": result["resolution"],
        "bucket_ms": result["bucket_ms"],
        "complete": result["complete"],
        "gaps": result["gaps"],
        "settings": {
            "min_samples": settings.min_samples,
            "reports_min_counted": settings.reports_min_counted,
            "reports_min_ok_pct": settings.reports_min_ok_pct,
            "stable_min_history_min": settings.stable_min_history_min,
        },
        "network": {
            **network_metrics(ctx, by_device),
            "data_gaps": data_gaps(ctx, result, ingest),
            "not_evaluable_messages": not_evaluable_messages(ctx, ingest),
            "stable_since": stable_since_metric(ctx, stable),
        },
        "devices": [
            {
                "ieee": ieee,
                "metrics": device_metrics(
                    ctx,
                    series,
                    int(counts.get(ieee, 0)),
                    recorded,
                    (report_status or {}).get(ieee),
                ),
            }
            for ieee, series in sorted(by_device.items())
        ]
        if with_devices
        else None,
    }
