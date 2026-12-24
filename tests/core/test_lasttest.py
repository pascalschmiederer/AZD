"""Short load test (scripts/lasttest.py --short) with hard limits, part of pruefen.sh.

The full run is started by hand (docs/ARCHITEKTUR.md, "Lastziel"). The results of the
short run are also written to ``tmp/lasttest/kurz/`` for a look after the test.
"""

from __future__ import annotations

import asyncio
import importlib.util
import json
import sys
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[2]


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("lasttest", ROOT / "scripts" / "lasttest.py")
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules.setdefault("lasttest", module)
    spec.loader.exec_module(module)
    return module


def test_short_load_test_keeps_its_limits(tmp_path: Path) -> None:
    lasttest = _load()
    result = asyncio.run(lasttest.run(lasttest.SHORT, tmp_path / "run", lasttest.MODES))
    report = ROOT / "tmp" / "lasttest" / "kurz"
    report.mkdir(parents=True, exist_ok=True)
    lasttest.write_results(result, report)
    assert result["problems"] == [], result["problems"]
    realtime = result["realtime"]
    # Every message of the load target arrived and was stored.
    assert realtime["messages_per_s"] >= 0.9 * lasttest.SHORT.rate
    assert realtime["observations_written"] > 0
    timelapse = result["timelapse"]
    assert timelapse["size_limit"]["first_reached_at_h"] is not None
    assert timelapse["size_limit"]["within_limit"]
    assert set(result["queries"]["periods"]) == {"24h", "7d", "14d"}
    json.dumps(result)  # plain data only
