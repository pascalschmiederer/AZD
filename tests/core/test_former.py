"""Taking over the diagnostic configuration of the former project.

The example ``tests/ha/daten_migration/altprojekt/z2m.latency`` is a store file of the
former project with artificial devices; it passes the former project's own validation
(``diagnostic_policy.validate``) unchanged.
"""

from __future__ import annotations

import asyncio
import copy
import json
from pathlib import Path
from typing import Any

from azd_core.profiles.former import convert_former

from .conftest import INSTANCE_ID, READER
from .test_profiles import _call, _config, _core, _effective, _ok

EXAMPLE = Path(__file__).resolve().parents[1] / "ha" / "daten_migration" / "altprojekt"
TRV, CELLAR, PLAIN, HALL, UNTOUCHED = (f"0x00124b0000a1000{n}" for n in range(1, 6))


def _example() -> dict[str, Any]:
    data: dict[str, Any] = json.loads((EXAMPLE / "z2m.latency").read_text(encoding="utf-8"))
    return data


def test_example_is_converted_as_documented() -> None:
    result = convert_former(_example())
    layers = result.layers
    # Former defaults become the values of the instance.
    assert layers["settings"] == {
        "min_rssi": -88,
        "route_changes": 30,
        "excluded_warnings": ["dup_repeats"],
    }
    # Untouched built-in profiles leave no entry; changed ones land on the standard
    # profile, a renamed one keeps its name; own profiles keep id and name.
    assert layers["profiles"] == {
        "plug": {"name": "Zwischenstecker", "settings": {}},
        "climate_sensor": {"settings": {"min_samples": 3}},
        "thermostat": {"settings": {"response_ms": 1500, "response_p95_ms": 25000}},
        "keller": {
            "name": "Keller (weit weg)",
            "settings": {"max_hops": 6, "min_lqi": 40, "excluded_warnings": ["far"]},
        },
        "former_router": {"name": "Router im Flur", "settings": {"retry_pct": 25}},
    }
    assert result.renamed == {"router": "former_router"}
    assert layers["devices"] == {
        TRV: {"profile": "thermostat", "settings": {}},
        CELLAR: {"profile": "keller", "settings": {"failed_pct": 15}},
        # No profile chosen in the former project: automatic assignment in AZD.
        PLAIN: {"profile": "auto", "settings": {"excluded_warnings": []}},
        HALL: {"profile": "former_router", "settings": {"background": False}},
    }
    assert result.taken == {"settings": 13, "profiles": 5, "devices": 4}
    # History is never read; the global background switch is named as not taken over.
    assert result.skipped == [
        "config.background: global switch of background checks not taken over"
    ]


def test_import_applies_inheritance_like_the_former_project() -> None:
    core = _core(_config(INSTANCE_ID))
    before = copy.deepcopy(core.config.diagnostics)
    preview = _ok(
        asyncio.run(
            _call(core, "diagnostics/former/import", instance_id=INSTANCE_ID, former=_example())
        )
    )
    assert preview["applied"] is False
    assert core.config.diagnostics == before  # a preview changes nothing
    answer = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/former/import",
                instance_id=INSTANCE_ID,
                former=_example(),
                apply=True,
            )
        )
    )
    assert answer["applied"] is True
    assert answer["taken"] == preview["taken"]
    cellar = _effective(core, CELLAR)["effective"]
    assert cellar["max_hops"] == {"value": 6, "source": "profile"}
    assert cellar["min_lqi"]["value"] == 40
    assert cellar["failed_pct"] == {"value": 15, "source": "device"}
    assert cellar["min_rssi"] == {"value": -88, "source": "instance"}
    assert cellar["excluded_warnings"]["value"] == ["far"]
    trv = _effective(core, TRV)
    assert trv["profile"]["id"] == "thermostat"
    assert trv["effective"]["response_ms"]["value"] == 1500
    # The occasional-delay limit follows the response limit, as in the former project.
    assert trv["effective"]["watch_ms"]["value"] == 1500
    plain = _effective(core, PLAIN)["effective"]
    assert plain["excluded_warnings"]["value"] == []


def test_import_keeps_azd_values_and_values_win() -> None:
    own = {
        "instances": {
            INSTANCE_ID: {
                "settings": {"min_rssi": -80, "max_hops": 5},
                "profiles": {"garten": {"name": "Garten", "settings": {"min_lqi": 30}}},
                "devices": {},
            }
        }
    }
    core = _core(_config(INSTANCE_ID, diagnostics=own))
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/former/import",
                instance_id=INSTANCE_ID,
                former=_example()["data"]["diagnostics"],
                apply=True,
            )
        )
    )
    inst = core.config.diagnostics["instances"][INSTANCE_ID]
    assert inst["settings"]["min_rssi"] == -88  # imported value wins
    assert inst["settings"]["max_hops"] == 5  # only set in AZD: stays
    assert "garten" in inst["profiles"]


def test_contradiction_refuses_the_whole_import() -> None:
    core = _core(_config(INSTANCE_ID))
    before = copy.deepcopy(core.config.diagnostics)
    former = _example()
    former["data"]["diagnostics"]["defaults"]["watch_ms"] = 900  # above response 400
    for apply in (False, True):
        answer = asyncio.run(
            _call(
                core,
                "diagnostics/former/import",
                instance_id=INSTANCE_ID,
                former=former,
                apply=apply,
            )
        )
        assert answer["error"]["code"] == "invalid_request"
        assert "watch_ms" in answer["error"]["message"]
    assert core.config.diagnostics == before


def test_bad_values_are_left_out_and_named() -> None:
    result = convert_former(
        {
            "defaults": {"min_lqi": 300, "max_hops": 3, "unknown_limit": 1},
            "profiles": {"bad id!": {"name": "x"}, "own": {"settings": {}}},
            "devices": {
                "kitchen": {"profile": None, "settings": {}},
                "0x00124B0000A10007": {"profile": "missing", "settings": {"min_lqi": 20}},
            },
        }
    )
    assert result.layers["settings"] == {"max_hops": 3}
    assert result.layers["profiles"] == {"own": {"name": "own", "settings": {}}}
    assert result.layers["devices"] == {
        "0x00124b0000a10007": {"profile": "auto", "settings": {"min_lqi": 20}}
    }
    text = "\n".join(result.skipped)
    for part in ("min_lqi", "unknown_limit", "bad id!", "kitchen", "'missing'"):
        assert part in text


def test_wrong_input_and_read_only_user_are_refused() -> None:
    core = _core(_config(INSTANCE_ID))
    wrong = asyncio.run(
        _call(core, "diagnostics/former/import", instance_id=INSTANCE_ID, former={"x": 1})
    )
    assert wrong["error"]["code"] == "invalid_request"
    denied = asyncio.run(
        _call(
            core,
            "diagnostics/former/import",
            READER,
            instance_id=INSTANCE_ID,
            former=_example(),
            apply=True,
        )
    )
    assert denied["error"]["code"] == "forbidden"


def test_background_switched_off_globally_switches_nothing_on() -> None:
    former = _example()
    former["data"]["config"]["background"] = False
    diag = former["data"]["diagnostics"]
    diag["profiles"]["keller"]["settings"]["background"] = True
    diag["devices"][CELLAR]["settings"]["background"] = True
    result = convert_former(former)
    assert "background" not in result.layers["profiles"]["keller"]["settings"]
    assert "background" not in result.layers["devices"][CELLAR]["settings"]
    # Switching off stays possible: the former project never ran checks for it.
    assert result.layers["devices"][HALL]["settings"] == {"background": False}
    assert result.taken["settings"] == 13
    text = "\n".join(result.skipped)
    assert "profiles.keller.background" in text
    assert f"devices.{CELLAR}.background" in text


def test_renamed_profile_does_not_overwrite_another() -> None:
    result = convert_former(
        {
            "profiles": {
                "router": {"name": "A", "settings": {"max_hops": 5}},
                "former_router": {"name": "B", "settings": {"max_hops": 7}},
            },
            "devices": {"0x00124b0000a10008": {"profile": "former_router", "settings": {}}},
        }
    )
    assert result.layers["profiles"] == {
        "former_router": {"name": "A", "settings": {"max_hops": 5}}
    }
    assert result.taken["profiles"] == 1
    assert "already used" in "\n".join(result.skipped)
