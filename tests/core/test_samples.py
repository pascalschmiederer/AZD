"""Sample window of the path segments under load."""

from __future__ import annotations

from azd_core.infrastructure.rules import percentile
from azd_core.infrastructure.samples import MAX_SAMPLES, PER_MINUTE, SampleWindow


def test_low_load_keeps_every_sample_for_the_hour() -> None:
    window = SampleWindow()
    for i in range(60 * 60):  # one per second for an hour = 60 per minute
        window.append((i * 1000, float(i)))
    assert len(window) == 3600
    assert [at for at, _ in window] == [i * 1000 for i in range(3600)]


def test_high_load_still_covers_the_flag_window() -> None:
    window = SampleWindow()
    rate = 200  # messages per second (load target)
    minutes = 30
    for i in range(minutes * 60 * rate):
        at = i * 1000 // rate
        window.append((at, float(i % 100)))
    assert len(window) <= MAX_SAMPLES
    first = next(iter(window))[0]
    last = max(at for at, _ in window)
    assert last - first >= 15 * 60_000
    per_minute: dict[int, int] = {}
    for at, _ in window:
        per_minute[at // 60_000] = per_minute.get(at // 60_000, 0) + 1
    assert max(per_minute.values()) == PER_MINUTE
    # Reservoir sampling keeps the distribution: values 0..99 evenly.
    values = [v for _, v in window]
    p50 = percentile(values, 0.5)
    p95 = percentile(values, 0.95)
    assert p50 is not None
    assert p95 is not None
    assert 40 <= p50 <= 60
    assert 90 <= p95 <= 99


def test_prune_and_order() -> None:
    window = SampleWindow(per_minute=3, total=100)
    for at in (5_000, 61_000, 62_000, 125_000):
        window.append((at, 1.0))
    window.prune(61_500)
    assert [at for at, _ in window] == [62_000, 125_000]
    assert len(window) == 2
    window.prune(200_000)
    assert not window


def test_same_input_gives_the_same_samples() -> None:
    def run() -> list[tuple[int, float]]:
        window = SampleWindow(per_minute=10, total=50)
        for i in range(5_000):
            window.append((i * 10, float(i)))
        return list(window)

    assert run() == run()


def test_a_peak_under_load_always_reaches_the_maximum() -> None:
    """A single load peak in the window raises exactly the maximum, also thinned."""
    window = SampleWindow()
    rate = 200
    for i in range(20 * 60 * rate):
        at = i * 1000 // rate
        value = 10.0 + (i % 7)
        if i == 7 * 60 * rate + 123:
            value = 900.0  # the peak
        if i == 3 * 60 * rate + 5:
            value = 1.0  # the smallest value (MQTT transit offset, loop lag)
        window.append((at, value))
    values = [v for _, v in window]
    assert max(values) == 900.0
    assert min(values) == 1.0
    assert values.count(900.0) == 1
    assert len(window) <= MAX_SAMPLES


def test_extremes_and_size_stay_consistent() -> None:
    window = SampleWindow(per_minute=4, total=9)
    for i, value in enumerate([5.0, 5.0, 3.0, 8.0, 1.0, 9.0, 4.0, 6.0, 2.0, 7.0]):
        window.append((i, value))
    kept = list(window)
    assert len(kept) == len(window) == 4
    assert {1.0, 9.0} <= {v for _, v in kept}
    for minute in range(1, 4):
        for i in range(10):
            window.append((minute * 60_000 + i, float(i)))
    assert len(list(window)) == len(window) <= 9
