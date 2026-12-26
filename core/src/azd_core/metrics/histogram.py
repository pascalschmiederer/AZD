"""Fixed duration classes and percentiles from sparse histograms.

The class bounds are those of the former project (``BOUNDS`` in its ``latency.py`` and
``z2m_ha_timing.js``): 18 roughly logarithmic upper bounds from 5 to 10 000 ms. Class
``i`` holds values in ``(BOUNDS[i-1], BOUNDS[i]]`` (class 0 from 0 up to and including
5 ms), class ``len(BOUNDS)`` everything above 10 000 ms. Keeping the same bounds lets a
reference histogram of the former project give the same percentiles here.

Percentiles are interpolated linearly inside the class the rank falls in; the exact
maximum caps the highest non-empty class. The error is therefore at most one class
width (docs/DATENMODELL.md, "Kennzahlen"). Pure functions without I/O.
"""

from __future__ import annotations

import math
from bisect import bisect_left
from collections.abc import Mapping

#: Upper class bounds in milliseconds (inclusive).
BOUNDS: tuple[int, ...] = (
    5,
    10,
    20,
    35,
    50,
    75,
    100,
    150,
    200,
    300,
    500,
    750,
    1000,
    1500,
    2000,
    3000,
    5000,
    10000,
)
#: Index of the overflow class (above the last bound).
OVERFLOW = len(BOUNDS)
#: Units whose numeric values are counted in duration classes.
HISTOGRAM_UNITS = frozenset({"ms"})


def class_index(value: float) -> int:
    """Class of a duration in ms; negative values fall into class 0."""
    return bisect_left(BOUNDS, value)


def class_range(index: int) -> tuple[float, float | None]:
    """``(lower, upper)`` bound of a class; ``upper`` is ``None`` for the overflow class."""
    low = 0.0 if index == 0 else float(BOUNDS[index - 1])
    high = float(BOUNDS[index]) if index < OVERFLOW else None
    return low, high


def percentile(hist: Mapping[int, int], q: float, maximum: float | None) -> float | None:
    """The ``q`` quantile (0..1) of a sparse histogram ``{class: count}``.

    ``maximum`` is the exact largest value (or ``None`` if unknown); it caps the top
    non-empty class, which makes p100 and a histogram of one value exact. An empty
    histogram has no percentile (``None``, never 0). Same method as the former project.
    """
    counts = {int(k): int(v) for k, v in hist.items() if int(v) > 0}
    total = sum(counts.values())
    if not total:
        return None
    top = max(counts)
    if q >= 1 or total == 1:
        if maximum is not None:
            return float(maximum)
        return float(BOUNDS[top]) if top < OVERFLOW else float(BOUNDS[-1])
    rank = q * total
    seen = 0
    for index in sorted(counts):
        count = counts[index]
        if seen + count >= rank:
            low, high = class_range(index)
            if high is not None:
                if maximum is not None:
                    high = min(high, float(maximum))
            else:
                # Above the last bound only the exact maximum is an upper end.
                high = float(maximum) if maximum is not None else low
            return low + (max(high, low) - low) * ((rank - seen) / count)
        seen += count
    return float(maximum) if maximum is not None else None


#: Width of a fine duration class: each upper bound is 5 % above the one before. Used where
#: medians are compared with each other, which the classes above are too wide for.
FINE_STEP = 1.05
_FINE_LOG = math.log(FINE_STEP)


def fine_class(value: float) -> int:
    """Fine class of a duration in ms: class 0 up to 1 ms, class ``i`` up to 1.05^i ms."""
    return 0 if value <= 1 else math.ceil(math.log(value) / _FINE_LOG)


def fine_quantile(hist: Mapping[int, int], q: float) -> float:
    """The ``q`` quantile of a histogram of fine classes, at most 5 % off the exact one.

    Linear between two neighbours like the exact quantile: with few values a p95 can lie
    between two that are far apart.
    """
    total = sum(hist.values())
    if not total:
        raise ValueError("empty histogram")
    pos = (total - 1) * q
    low = int(pos)
    below = _fine_value(hist, low)
    return below + (_fine_value(hist, min(low + 1, total - 1)) - below) * (pos - low)


def _fine_value(hist: Mapping[int, int], rank: int) -> float:
    """The value of rank ``rank`` (from 0), the values of a class spread evenly over it."""
    seen = 0
    for index in sorted(hist):
        count = hist[index]
        if rank < seen + count:
            low, high = (0.0, 1.0) if index == 0 else (FINE_STEP ** (index - 1), FINE_STEP**index)
            return low + (high - low) * (rank - seen + 0.5) / count
        seen += count
    raise ValueError("rank beyond the histogram")
