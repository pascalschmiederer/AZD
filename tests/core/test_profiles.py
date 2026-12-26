"""Diagnostic profiles, thresholds, inheritance, exclusions, suggestions.

Everything runs in memory with test transports; nothing is sent anywhere.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest, CommandKind, Impact
from azd_core.bridge import _inventory_device
from azd_core.config import CONFIG_SCHEMA_VERSION, ConfigError, CoreConfig, parse_config
from azd_core.metrics.histogram import class_index, class_range
from azd_core.ports import InboundMessage, Permission
from azd_core.profiles import model
from azd_core.profiles.classify import classify, expose_tokens
from azd_core.profiles.fields import BUILTIN_PROFILES, FIELDS, WARNINGS
from azd_core.profiles.suggest import MIN_SAMPLES, suggest_device
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

SECOND_ID = "00000000-0000-4000-8000-000000000002"
REPO = Path(__file__).resolve().parents[2]
TRV = "0x00124b0000000101"
LAMP = "0x00124b0000000102"
LEAK = "0x00124b0000000103"
STANDARD = (
    "router",
    "light",
    "switched_light",
    "plug",
    "motion",
    "climate_sensor",
    "door_window",
    "remote",
    "thermostat",
)
FALLBACK = ("fallback_router", "fallback_mains", "fallback_battery")


def _device(
    ieee: str,
    name: str,
    kind: str,
    power: str,
    exposes: list[Any],
    inputs: tuple[str, ...] = (),
    outputs: tuple[str, ...] = (),
) -> dict[str, Any]:
    return {
        "ieee_address": ieee,
        "friendly_name": name,
        "type": kind,
        "power_source": power,
        "definition": {"model": "M", "vendor": "V", "exposes": exposes},
        "endpoints": {"1": {"clusters": {"input": list(inputs), "output": list(outputs)}}},
    }


TRV_ITEM = _device(
    TRV,
    "Heizung",
    "EndDevice",
    "Battery",
    [{"type": "climate", "features": [{"property": "local_temperature"}]}],
    ("hvacThermostat",),
)
LAMP_ITEM = _device(
    LAMP,
    "Lampe",
    "Router",
    "Mains (single phase)",
    [{"type": "light", "features": [{"property": "state"}]}],
    ("genOnOff", "lightingColorCtrl"),
)
LEAK_ITEM = _device(
    LEAK,
    "Wasser",
    "EndDevice",
    "Battery",
    [{"type": "binary", "property": "water_leak"}, {"type": "numeric", "property": "temperature"}],
)


def _config(*ids: str, diagnostics: Any = None) -> CoreConfig:
    data: dict[str, Any] = {
        "schema_version": CONFIG_SCHEMA_VERSION,
        "instances": [
            {"id": i, "name": f"N{n}", "base_topic": f"z2m{n}"} for n, i in enumerate(ids)
        ],
    }
    if diagnostics is not None:
        data["diagnostics"] = diagnostics
    return parse_config(data)


def _core(config: CoreConfig, store: Any = None) -> Core:
    services = CoreServices(
        clock=ManualClock(),
        storage=MemoryStorage(),
        config_store=store or MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, config, services)


def _inventory(core: Core, instance_id: str, *items: Mapping[str, Any]) -> None:
    base = core.config.instance(instance_id)
    assert base is not None
    topic = f"{base.base_topic}/bridge/devices"
    core.ingest_bridge(
        instance_id, InboundMessage(topic, json.dumps(list(items)).encode(), True, 0)
    )


async def _call(core: Core, command: str, user: Any = WRITER, **params: Any) -> Any:
    response = await core.api.handle(ApiRequest("1", command, params), user)
    return response.to_dict()


def _ok(answer: Mapping[str, Any]) -> Any:
    assert answer["ok"], answer
    return answer["result"]


def _effective(core: Core, ieee: str, instance_id: str = INSTANCE_ID) -> dict[str, Any]:
    result = _ok(
        asyncio.run(_call(core, "diagnostics/effective", instance_id=instance_id, ieee=ieee))
    )
    device: dict[str, Any] = result["devices"][0]
    return device


# -- standard profiles -----------------------------------------------------------------


def test_fresh_installation_has_standard_and_fallback_profiles(make_core: CoreFactory) -> None:
    core = make_core()
    view = _ok(asyncio.run(_call(core, "diagnostics/config", READER, instance_id=INSTANCE_ID)))
    ids = [p["id"] for p in view["profiles"]]
    assert ids == [*STANDARD, *FALLBACK]
    assert {p["kind"] for p in view["profiles"] if p["id"] in FALLBACK} == {"fallback"}
    # Nothing stored: the standard values live in code and are not frozen into the config.
    assert core.config.to_dict()["diagnostics"] == model.empty()
    for profile in view["profiles"]:
        assert set(profile["standard_settings"]) == set(profile["standard_origins"])
    # Every default names its origin; values without a source stay unset (None).
    for key, item in view["fields"].items():
        assert item["origin"] in {"former", "decision", "z2m", "new"}, key
        assert item["origin_note"], key


@pytest.mark.parametrize(
    ("file", "title"),
    [("DATENMODELL.md", "Diagnostic profiles"), ("DATENMODELL.de.md", "Diagnoseprofile")],
)
def test_documentation_lists_every_field_and_profile(file: str, title: str) -> None:
    text = (REPO / "docs" / file).read_text(encoding="utf-8")
    section = text.split(f"## {title}", 1)[1].split("\n## ", 1)[0]
    for key in (*FIELDS, *BUILTIN_PROFILES, *WARNINGS):
        assert f"`{key}`" in section, key


# -- automatic assignment ---------------------------------------------------------------


@pytest.mark.parametrize(
    ("item", "profile", "reason"),
    [
        (TRV_ITEM, "thermostat", "category_heating"),
        (LAMP_ITEM, "light", "category_lighting"),
        (
            _device(
                "0x1",
                "S",
                "Router",
                "Mains (single phase)",
                [{"type": "switch"}, {"property": "power"}],
                ("genOnOff", "seMetering"),
            ),
            "plug",
            "category_switched_metering",
        ),
        (
            _device("0x1", "B", "EndDevice", "Battery", [{"property": "occupancy"}]),
            "motion",
            "category_motion",
        ),
        (
            _device("0x1", "F", "EndDevice", "Battery", [{"property": "contact"}], ("ssIasZone",)),
            "door_window",
            "category_open_close",
        ),
        (
            _device("0x1", "R", "EndDevice", "Battery", [{"property": "action"}]),
            "remote",
            "category_buttons",
        ),
        (
            _device("0x1", "R", "EndDevice", "Battery", [], (), ("genOnOff", "genLevelCtrl")),
            "remote",
            "category_buttons",
        ),
        (
            _device(
                "0x1",
                "T",
                "EndDevice",
                "Battery",
                [{"property": "temperature"}],
                ("msTemperatureMeasurement",),
            ),
            "climate_sensor",
            "category_climate",
        ),
        (
            _device("0x1", "X", "Router", "Mains (single phase)", [{"property": "linkquality"}]),
            "router",
            "dedicated_router",
        ),
        # Unclear features: fallback, never a wrong specialist profile.
        (
            _device("0x1", "C", "Router", "Mains (single phase)", [{"type": "cover"}]),
            "fallback_router",
            "router_unclassified",
        ),
        (
            _device(
                "0x1", "S", "Router", "Mains (single phase)", [{"type": "switch"}], ("genOnOff",)
            ),
            "fallback_router",
            "router_unclassified",
        ),
        (
            _device("0x1", "E", "EndDevice", "Mains (single phase)", []),
            "fallback_mains",
            "end_device_mains",
        ),
        (LEAK_ITEM, "fallback_battery", "end_device_battery"),
        (
            _device("0x1", "U", "EndDevice", "Unknown", []),
            "fallback_battery",
            "power_source_unknown",
        ),
    ],
)
def test_profile_from_inventory_features(item: dict[str, Any], profile: str, reason: str) -> None:
    record = _inventory_device({**item, "ieee_address": "0x00124b00000000ff"})
    assignment = classify(record, expose_tokens(item))
    assert (assignment.profile, assignment.reason) == (profile, reason)


def test_device_without_inventory_gets_the_battery_fallback() -> None:
    assert classify(None).to_dict() == {
        "profile": "fallback_battery",
        "reason": "no_inventory",
        "evidence": [],
    }


def test_assignment_is_visible_and_changeable(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM, LAMP_ITEM)
    view = _effective(core, TRV)
    assert view["profile"]["id"] == "thermostat"
    assert view["profile"]["mode"] == "auto"
    assert view["profile"]["automatic"]["reason"] == "category_heating"
    assert "cluster:hvacThermostat" in view["profile"]["automatic"]["evidence"]
    changed = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile="fallback_battery",
            )
        )
    )
    assert changed["profile"]["id"] == "fallback_battery"
    assert changed["profile"]["mode"] == "manual"
    # The automatic choice stays visible next to the manual one.
    assert changed["profile"]["automatic"]["profile"] == "thermostat"
    back = _ok(
        asyncio.run(
            _call(
                core, "diagnostics/device/save", instance_id=INSTANCE_ID, ieee=TRV, profile="auto"
            )
        )
    )
    assert back["profile"]["mode"] == "auto"
    assert core.config.diagnostics["instances"][INSTANCE_ID]["devices"] == {}


# -- fields and validation -------------------------------------------------------------


def test_fields_cover_every_group_with_unit_and_range() -> None:
    groups = {f.group for f in FIELDS.values()}
    assert {
        "response_time",
        "loss",
        "retries",
        "signal",
        "hops",
        "report_interval",
        "rejoins",
        "routing",
        "availability",
    } <= groups
    for definition in FIELDS.values():
        if definition.kind.value != "boolean":
            assert definition.unit, definition.key
            assert definition.minimum is not None, definition.key
            assert definition.maximum is not None, definition.key


@pytest.mark.parametrize(
    ("settings", "message"),
    [
        ({"response_ms": 60_001}, "response_ms: number 0..60000"),
        ({"response_ms": -1}, "response_ms: number 0..60000"),
        ({"min_samples": 2.5}, "min_samples: whole number required"),
        ({"max_hops": 0}, "max_hops: whole number 1..32"),
        ({"min_lqi": True}, "min_lqi: whole number 0..255"),
        ({"retry_pct": float("nan")}, "retry_pct: number 0..100"),
        ({"background": 1}, "background: true or false"),
        ({"excluded_warnings": ["nope"]}, "excluded_warnings: unknown warning nope"),
        ({"bogus": 1}, "bogus: unknown setting"),
    ],
)
def test_invalid_values_are_refused_with_the_field_name(
    make_core: CoreFactory, settings: dict[str, Any], message: str
) -> None:
    core = make_core()
    answer = asyncio.run(
        _call(core, "diagnostics/instance/update", instance_id=INSTANCE_ID, settings=settings)
    )
    assert answer["error"]["code"] == "invalid_request"
    assert message in answer["error"]["message"]
    assert core.config.diagnostics == model.empty()


def test_whole_number_float_is_accepted_and_stored_as_integer(make_core: CoreFactory) -> None:
    core = make_core()
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/instance/update",
                instance_id=INSTANCE_ID,
                settings={"min_samples": 10.0, "response_ms": None},
            )
        )
    )
    stored = core.config.diagnostics["instances"][INSTANCE_ID]["settings"]
    assert stored == {"min_samples": 10}
    assert isinstance(stored["min_samples"], int)


def test_contradiction_refuses_the_whole_change_and_keeps_the_old_state(
    make_core: CoreFactory,
) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings={"retry_pct": 30},
            )
        )
    )
    before = core.config.to_dict()
    stored_before = asyncio.run(core.services.config_store.load())
    # watch above response on the device, and failed above failing.
    for settings in ({"watch_ms": 2000, "response_ms": 1000}, {"failed_pct": 60}):
        answer = asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings=settings,
            )
        )
        assert answer["error"]["code"] == "invalid_request", answer
        assert "must not exceed" in answer["error"]["message"]
    # A global value that contradicts a standard profile is refused as well.
    answer = asyncio.run(_call(core, "diagnostics/global/update", settings={"watch_ms": 1200}))
    assert "profiles.light" in answer["error"]["message"]
    assert core.config.to_dict() == before
    assert asyncio.run(core.services.config_store.load()) == stored_before


def test_limits_of_profiles_and_ids() -> None:
    raw = {
        "instances": {
            INSTANCE_ID: {"profiles": {"auto": {"name": "x"}, "a b": {"name": "y"}, "own": {}}}
        }
    }
    with pytest.raises(model.DiagnosticsError) as err:
        model.validate(raw)
    text = str(err.value)
    assert "profiles.auto: profile id" in text
    assert "profiles.a b: profile id" in text
    assert "profiles.own.name: a profile needs a name" in text
    too_many = {f"p{i}": {"name": "n"} for i in range(101)}
    with pytest.raises(model.DiagnosticsError, match="at most 100 own profiles"):
        model.validate({"instances": {INSTANCE_ID: {"profiles": too_many}}})
    with pytest.raises(model.DiagnosticsError, match="unknown profile 'gone'"):
        model.validate({"instances": {INSTANCE_ID: {"devices": {TRV: {"profile": "gone"}}}}})


# -- inheritance ---------------------------------------------------------------------


def test_inheritance_order_and_source_of_every_value() -> None:
    diag = model.validate(
        {
            "global": {"retry_pct": 25, "min_samples": 8, "max_hops": 6},
            "instances": {
                INSTANCE_ID: {
                    "settings": {"retry_pct": 30, "min_samples": 9},
                    "profiles": {"thermostat": {"settings": {"retry_pct": 35}}},
                    "devices": {TRV: {"profile": "thermostat", "settings": {"retry_pct": 40}}},
                }
            },
        }
    )
    device = diag["instances"][INSTANCE_ID]["devices"][TRV]["settings"]
    eff = model.resolve(diag, INSTANCE_ID, profile_id="thermostat", device=device)
    assert eff["retry_pct"] == {"value": 40, "source": "device"}
    assert eff["min_samples"] == {"value": 9, "source": "instance"}
    assert eff["max_hops"] == {"value": 6, "source": "global"}
    assert eff["response_ms"] == {"value": 1500, "source": "standard_profile"}
    assert eff["min_rssi"] == {"value": -85, "source": "default"}
    assert eff["report_interval_min"]["source"] == "standard_profile"
    without = model.resolve(diag, INSTANCE_ID, profile_id="thermostat")
    assert without["retry_pct"] == {"value": 35, "source": "profile"}
    # An unset field without a sourced default is not evaluated, never 0.
    assert model.resolve(diag, INSTANCE_ID)["report_interval_min"] == {
        "value": None,
        "source": "default",
    }


def test_profiles_are_separate_per_instance(make_core: CoreFactory) -> None:
    core = _core(_config(INSTANCE_ID, SECOND_ID))
    # Same device type (and even the same IEEE) in two networks.
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    _inventory(core, SECOND_ID, TRV_ITEM)
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                profile_id="thermostat",
                settings={"response_ms": 3000, "response_p95_ms": 30000},
            )
        )
    )
    own = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=SECOND_ID,
                name="Langsam",
                settings={"response_ms": 5000},
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core, "diagnostics/device/save", instance_id=SECOND_ID, ieee=TRV, profile=own["id"]
            )
        )
    )
    first = _effective(core, TRV, INSTANCE_ID)
    second = _effective(core, TRV, SECOND_ID)
    assert first["profile"]["id"] == "thermostat"
    assert first["effective"]["response_ms"]["value"] == 3000
    assert second["profile"]["id"] == own["id"]
    assert second["effective"]["response_ms"]["value"] == 5000
    # The own profile of the second network does not exist in the first one.
    answer = asyncio.run(
        _call(core, "diagnostics/device/save", instance_id=INSTANCE_ID, ieee=TRV, profile=own["id"])
    )
    assert answer["error"]["code"] == "not_found"


def test_nothing_inherited_is_frozen_on_save(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    # The device is saved with an own value; everything else stays inherited.
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings={"retry_pct": 30, "response_ms": None, "max_hops": ""},
            )
        )
    )
    assert core.config.diagnostics["instances"][INSTANCE_ID]["devices"][TRV]["settings"] == {
        "retry_pct": 30
    }
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                profile_id="thermostat",
                settings={"response_ms": 2000},
            )
        )
    )
    eff = _effective(core, TRV)["effective"]
    assert eff["response_ms"] == {"value": 2000, "source": "profile"}
    assert eff["retry_pct"] == {"value": 30, "source": "device"}


def test_renaming_in_zigbee2mqtt_keeps_the_assignment(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    own = _ok(
        asyncio.run(
            _call(
                core, "diagnostics/profile/save", instance_id=INSTANCE_ID, name="Eigen", settings={}
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile=own["id"],
                settings={"max_hops": 3},
            )
        )
    )
    _inventory(core, INSTANCE_ID, {**TRV_ITEM, "friendly_name": "Bad/Heizung neu"})
    view = _effective(core, TRV)
    assert view["name"] == "Bad/Heizung neu"
    assert view["profile"]["id"] == own["id"]
    assert view["effective"]["max_hops"]["value"] == 3


def test_deleting_a_profile_returns_its_devices_to_the_global_values(
    make_core: CoreFactory,
) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    _ok(asyncio.run(_call(core, "diagnostics/global/update", settings={"retry_pct": 22})))
    own = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                name="Eigen",
                settings={"retry_pct": 33},
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile=own["id"],
                settings={"max_hops": 3},
            )
        )
    )
    deleted = _ok(
        asyncio.run(
            _call(core, "diagnostics/profile/delete", instance_id=INSTANCE_ID, profile_id=own["id"])
        )
    )
    assert deleted["devices"] == [TRV]
    view = _effective(core, TRV)
    assert view["profile"] == {**view["profile"], "id": None, "mode": "none"}
    assert view["effective"]["retry_pct"] == {"value": 22, "source": "global"}
    assert view["effective"]["max_hops"]["value"] == 3  # own override stays
    # Standard profiles are reset, not deleted.
    answer = asyncio.run(
        _call(core, "diagnostics/profile/delete", instance_id=INSTANCE_ID, profile_id="thermostat")
    )
    assert answer["error"]["code"] == "invalid_request"


def test_reset_of_profile_and_device(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                profile_id="thermostat",
                name="Heizkörper",
                settings={"response_ms": 2000},
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile="thermostat",
                settings={"max_hops": 3},
            )
        )
    )
    device = _ok(
        asyncio.run(_call(core, "diagnostics/device/reset", instance_id=INSTANCE_ID, ieee=TRV))
    )
    assert device["settings"] == {}
    assert device["profile"]["mode"] == "manual"  # the assignment is kept
    profile = _ok(
        asyncio.run(
            _call(
                core, "diagnostics/profile/reset", instance_id=INSTANCE_ID, profile_id="thermostat"
            )
        )
    )
    assert profile["settings"] == {}
    assert profile["name"] is None
    assert profile["effective"]["response_ms"] == {"value": 1500, "source": "standard_profile"}
    assert profile["devices"] == [TRV]


# -- exclusions ----------------------------------------------------------------------


def test_exclusions_per_profile_and_device_with_inheritance(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    # Profile excludes "offline" only; "not_answering" is independent.
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                profile_id="thermostat",
                settings={"excluded_warnings": ["offline"]},
            )
        )
    )
    eff = _effective(core, TRV)["effective"]["excluded_warnings"]
    assert eff == {"value": ["offline"], "source": "profile", "inherited": True}
    # A device selection overrides; inheritance of the device is off.
    view = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings={"excluded_warnings": ["not_answering"]},
            )
        )
    )
    assert view["effective"]["excluded_warnings"] == {
        "value": ["not_answering"],
        "source": "device",
        "inherited": False,
    }
    # Inheritance back on: the inherited list returns, the own selection is kept.
    view = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings={
                    "excluded_warnings": ["not_answering"],
                    "excluded_warnings_inherit": True,
                },
            )
        )
    )
    assert view["effective"]["excluded_warnings"]["value"] == ["offline"]
    assert view["effective"]["excluded_warnings"]["inherited"] is True
    assert view["settings"]["excluded_warnings"] == ["not_answering"]
    # A profile change is visible at once in the device's effective exclusions.
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                profile_id="thermostat",
                settings={"excluded_warnings": ["offline", "silent"]},
            )
        )
    )
    eff = _effective(core, TRV)["effective"]["excluded_warnings"]
    assert eff["value"] == ["silent", "offline"]
    assert eff["source"] == "profile"


def test_empty_override_differs_from_inheritance() -> None:
    diag = model.validate(
        {
            "global": {"excluded_warnings": ["weak_signal"]},
            "instances": {INSTANCE_ID: {"devices": {TRV: {"settings": {"excluded_warnings": []}}}}},
        }
    )
    device = diag["instances"][INSTANCE_ID]["devices"][TRV]["settings"]
    eff = model.resolve(diag, INSTANCE_ID, profile_id="thermostat", device=device)
    assert eff["excluded_warnings"] == {"value": [], "source": "device", "inherited": False}
    eff = model.resolve(diag, INSTANCE_ID, profile_id="thermostat", device={})
    assert eff["excluded_warnings"] == {
        "value": ["weak_signal"],
        "source": "global",
        "inherited": True,
    }


def test_exclusion_removes_no_value(make_core: CoreFactory) -> None:
    """Exclusions only change the profile; measured values are untouched."""
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    before = _ok(asyncio.run(_call(core, "device/get", READER, instance_id=INSTANCE_ID, ieee=TRV)))
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                settings={"excluded_warnings": list(WARNINGS)},
            )
        )
    )
    after = _ok(asyncio.run(_call(core, "device/get", READER, instance_id=INSTANCE_ID, ieee=TRV)))
    assert before == after


# -- permissions and saving ------------------------------------------------------------


def test_commands_are_registered_with_kind_permission_and_impact(make_core: CoreFactory) -> None:
    core = make_core()
    # 11 profile commands, 4 of the diagnosis engine and the takeover
    # from the former project.
    specs = {s["name"]: s for s in core.api.commands() if s["name"].startswith("diagnostics/")}
    assert len(specs) == 16
    for name, spec in specs.items():
        assert spec["impact"] == Impact.NONE.value, name
        if spec["kind"] == CommandKind.QUERY.value:
            assert spec["permission"] == Permission.READ.value, name
        else:
            assert spec["permission"] == Permission.WRITE.value, name
    info = _ok(asyncio.run(_call(core, "system/info", READER)))
    assert set(specs) <= {c["name"] for c in info["commands"]}


def test_read_permission_cannot_change(make_core: CoreFactory) -> None:
    core = make_core()
    for name in ("diagnostics/config", "diagnostics/effective"):
        assert asyncio.run(_call(core, name, READER, instance_id=INSTANCE_ID))["ok"], name
    writes = [
        s["name"]
        for s in core.api.commands()
        if s["name"].startswith("diagnostics/") and s["kind"] == "action"
    ]
    for name in writes:
        answer = asyncio.run(
            _call(
                core,
                name,
                READER,
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile_id="thermostat",
                settings={"retry_pct": 1},
            )
        )
        assert answer["error"]["code"] == "forbidden", name
    assert core.config.diagnostics == model.empty()


def test_configuration_survives_a_restart(make_core: CoreFactory) -> None:
    store = MemoryConfigStore()
    core = _core(_config(INSTANCE_ID), store)
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    own = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                name="Eigen",
                settings={"retry_pct": 33},
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile=own["id"],
                settings={"excluded_warnings": ["offline"], "excluded_warnings_inherit": True},
            )
        )
    )
    _ok(asyncio.run(_call(core, "diagnostics/global/update", settings={"max_hops": 5})))
    stored = asyncio.run(store.load())
    assert stored is not None
    restarted = _core(parse_config(json.loads(json.dumps(stored))), store)
    assert restarted.config.diagnostics == core.config.diagnostics
    _inventory(restarted, INSTANCE_ID, TRV_ITEM)
    assert _effective(restarted, TRV) == _effective(core, TRV)


class _FailingStore(MemoryConfigStore):
    async def save(self, data: Mapping[str, Any]) -> None:
        raise OSError("disk full")


def test_a_failed_save_keeps_the_previous_configuration() -> None:
    core = _core(_config(INSTANCE_ID), _FailingStore())
    before = core.config.to_dict()
    answer = asyncio.run(_call(core, "diagnostics/global/update", settings={"max_hops": 5}))
    assert answer["error"]["code"] == "unavailable"
    assert "previous one stays in force" in answer["error"]["message"]
    assert core.config.to_dict() == before


def test_profiles_are_part_of_the_versioned_configuration() -> None:
    config = _config(
        INSTANCE_ID,
        diagnostics={"instances": {INSTANCE_ID: {"profiles": {"x": {"name": "X"}}}}},
    )
    data = config.to_dict()
    assert data["schema_version"] == CONFIG_SCHEMA_VERSION
    assert data["diagnostics"]["version"] == model.DIAGNOSTICS_VERSION
    # Profiles of an instance that is not configured (yet) stay (HA loads instances later).
    assert parse_config({**data, "instances": []}).diagnostics == config.diagnostics
    with pytest.raises(ConfigError, match=r"diagnostics\.global\.max_hops"):
        parse_config({**data, "diagnostics": {"global": {"max_hops": 99}}})


def test_change_is_pushed(make_core: CoreFactory) -> None:
    core = make_core()
    pushed: list[dict[str, Any]] = []
    core.subscribe_updates(lambda event: pushed.append(event.to_dict()))
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/instance/update",
                instance_id=INSTANCE_ID,
                settings={"max_hops": 5},
            )
        )
    )
    assert pushed[-1]["type"] == "diagnostics_changed"
    assert pushed[-1]["data"] == {"instance_id": INSTANCE_ID}


# -- coupling of the occasional-delay limits -------------------------------------------


def test_watch_follows_a_set_response_limit() -> None:
    diag = model.empty()
    eff = model.resolve(diag, INSTANCE_ID, profile_id="thermostat")
    assert eff["response_ms"]["value"] == 1500
    assert eff["watch_ms"] == {
        "value": 1500,
        "source": "standard_profile",
        "coupled_to": "response_ms",
    }
    assert eff["watch_p95_ms"]["value"] == 25000
    # So 600 ms is no "watch" for the thermostat (the rule is tested with the engine).
    assert not eff["watch_ms"]["value"] < 600
    # Without own response limits the built-in yellow limits stay.
    plain = model.resolve(diag, INSTANCE_ID, profile_id="plug")
    assert plain["watch_ms"] == {"value": 200, "source": "default"}
    # An explicit watch value is inherited on its own.
    diag = model.validate({"global": {"watch_ms": 300}})
    eff = model.resolve(diag, INSTANCE_ID, profile_id="thermostat")
    assert eff["watch_ms"] == {"value": 300, "source": "global"}


# -- suggestions -----------------------------------------------------------------------


def _metrics(n: int, p50: float, p95: float, share: float = 0.0) -> dict[str, Any]:
    def bounds(value: float) -> list[float | None]:
        low, high = class_range(class_index(value))
        return [low, high]

    return {
        "response_time": {
            "state": "ok" if n >= 5 else "insufficient_data",
            "n": n,
            "p50": p50,
            "p95": p95,
            "p50_class": bounds(p50),
            "p95_class": bounds(p95),
            "start": 1,
            "end": 2,
            "complete": True,
        },
        "unanswered_requests": {"share": share, "attempts": n},
        "availability": {"intervals_with_data": 1},
    }


def test_suggestion_needs_history_and_amount() -> None:
    eff = model.resolve(model.empty(), INSTANCE_ID, profile_id="thermostat")
    below = suggest_device(_metrics(MIN_SAMPLES - 1, 1800, 9000), eff, has_history=True)
    assert below["state"] == "insufficient_data"
    assert below["reason"] == f"too few answered requests (99 of {MIN_SAMPLES})"
    enough = suggest_device(_metrics(MIN_SAMPLES, 1800, 9000), eff, has_history=True)
    assert enough["state"] == "suggested"
    # Upper class bounds of the observed median and p95 (decided classes).
    assert enough["suggested"] == {"response_ms": 2000.0}
    assert enough["basis"]["n"] == MIN_SAMPLES
    assert enough["basis"]["p95"] == 9000
    short = suggest_device(_metrics(500, 1800, 9000), eff, has_history=False)
    assert short["state"] == "insufficient_history"
    unreliable = suggest_device(_metrics(500, 1800, 9000, share=12.5), eff, has_history=True)
    assert unreliable["state"] == "unreliable"
    fine = suggest_device(_metrics(500, 300, 900), eff, has_history=True)
    assert fine["state"] == "within_limits"
    assert fine["suggested"] is None


def _with_summary(core: Core, metrics: dict[str, Any]) -> list[dict[str, Any]]:
    calls: list[dict[str, Any]] = []

    async def summary(params: Mapping[str, Any]) -> dict[str, Any]:
        calls.append(dict(params))
        old = params["to"] < core.services.clock.now_ms()
        data = {"availability": {}} if old and not metrics.get("_history", True) else metrics
        return {"devices": [{"ieee": ieee, "metrics": data} for ieee in (TRV, LAMP)]}

    core.api.replace_handler("stats/summary", summary)
    return calls


def test_suggestion_changes_nothing_until_applied(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM, LAMP_ITEM)
    own = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                name="Manuell",
                settings={"response_ms": 500},
            )
        )
    )
    _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=LAMP,
                profile=own["id"],
            )
        )
    )
    calls = _with_summary(core, _metrics(400, 700, 2500))
    before = core.config.to_dict()
    found = _ok(
        asyncio.run(_call(core, "diagnostics/suggestions", READER, instance_id=INSTANCE_ID))
    )
    # Two summaries: the whole window and the older half (history of 7 days).
    assert [c["to"] - c["from"] for c in calls] == [14 * 86_400_000, 7 * 86_400_000]
    lamp = next(d for d in found["devices"] if d["ieee"] == LAMP)
    assert lamp["state"] == "suggested"
    assert lamp["suggested"] == {"response_ms": 750.0, "response_p95_ms": 3000.0}
    assert lamp["current"]["response_ms"] == {"value": 500, "source": "profile"}
    profile = next(p for p in found["profiles"] if p["profile_id"] == own["id"])
    assert profile["state"] == "suggested"
    assert profile["basis"]["devices"] == 1
    # Reading suggestions changes nothing: the manual profile keeps its value.
    assert core.config.to_dict() == before
    applied = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/suggestion/apply",
                instance_id=INSTANCE_ID,
                ieee=LAMP,
                fields=["response_p95_ms"],
            )
        )
    )
    assert applied["applied"] == {"response_p95_ms": 3000.0}
    # Applied to the device only; the manual profile stays unchanged.
    stored = core.config.diagnostics["instances"][INSTANCE_ID]
    assert stored["profiles"][own["id"]]["settings"] == {"response_ms": 500}
    assert stored["devices"][LAMP]["settings"] == {"response_p95_ms": 3000.0}
    applied = _ok(
        asyncio.run(
            _call(
                core, "diagnostics/suggestion/apply", instance_id=INSTANCE_ID, profile_id=own["id"]
            )
        )
    )
    assert applied["profile"]["settings"]["response_ms"] == 750.0


def test_no_suggestion_without_history(make_core: CoreFactory) -> None:
    core = make_core()
    _inventory(core, INSTANCE_ID, LAMP_ITEM)
    _with_summary(core, {**_metrics(400, 700, 2500), "_history": False})
    found = _ok(
        asyncio.run(
            _call(core, "diagnostics/suggestions", READER, instance_id=INSTANCE_ID, ieee=LAMP)
        )
    )
    assert found["devices"][0]["state"] == "insufficient_history"
    answer = asyncio.run(
        _call(core, "diagnostics/suggestion/apply", instance_id=INSTANCE_ID, ieee=LAMP)
    )
    assert answer["error"]["code"] == "invalid_request"


def test_answers_carry_no_sensor_names(make_core: CoreFactory) -> None:
    """Profile ids, reasons and evidence avoid sensor field names."""
    core = make_core()
    _inventory(
        core,
        INSTANCE_ID,
        TRV_ITEM,
        LAMP_ITEM,
        LEAK_ITEM,
        _device(
            "0x00124b0000000104",
            "B",
            "EndDevice",
            "Battery",
            [{"property": "occupancy"}, {"property": "illuminance"}],
        ),
        _device("0x00124b0000000105", "F", "EndDevice", "Battery", [{"property": "contact"}]),
    )
    text = json.dumps(
        [
            _ok(asyncio.run(_call(core, "diagnostics/config", READER, instance_id=INSTANCE_ID))),
            _ok(asyncio.run(_call(core, "diagnostics/effective", READER, instance_id=INSTANCE_ID))),
        ]
    )
    for name in ("temperature", "humidity", "occupancy", "illuminance", "contact"):
        assert name not in text, name


# -- review findings -------------------------------------------------------------------------


def test_global_values_are_checked_against_standard_profiles_without_instance_layers() -> None:
    # The thermostat profile sets response_ms 1500; a global watch of 1800 contradicts it.
    with pytest.raises(model.DiagnosticsError, match="profile thermostat"):
        model.validate({"global": {"watch_ms": 1800, "response_ms": 2000}})


def test_concurrent_changes_are_all_kept() -> None:
    class SlowStore(MemoryConfigStore):
        async def save(self, data: Mapping[str, Any]) -> None:
            await asyncio.sleep(0.01)
            await super().save(data)

    core = _core(_config(INSTANCE_ID), SlowStore())

    async def both() -> None:
        answers = await asyncio.gather(
            *(
                _call(
                    core,
                    "diagnostics/profile/save",
                    instance_id=INSTANCE_ID,
                    profile_id=pid,
                    settings={"retry_pct": 30},
                )
                for pid in ("light", "plug")
            )
        )
        assert all(a["ok"] for a in answers), answers

    asyncio.run(both())
    assert set(core.config.diagnostics["instances"][INSTANCE_ID]["profiles"]) == {"light", "plug"}


def test_invalid_parameters_are_refused_without_internal_errors(make_core: CoreFactory) -> None:
    core = make_core()
    _with_summary(core, _metrics(400, 700, 2500))
    for command, params in (
        ("diagnostics/suggestion/apply", {"profile_id": "remote"}),
        ("diagnostics/profile/save", {"profile_id": ["x"], "name": "x"}),
        ("diagnostics/global/update", {}),
        ("diagnostics/instance/update", {}),
    ):
        answer = asyncio.run(_call(core, command, instance_id=INSTANCE_ID, **params))
        assert answer["error"]["code"] == "invalid_request", (command, answer)
    assert core.config.diagnostics == model.empty()


def test_assignment_change_shows_new_exclusions_at_once(make_core: CoreFactory) -> None:
    """Changing the profile of a device shows its exclusions and source at once."""
    core = make_core()
    _inventory(core, INSTANCE_ID, TRV_ITEM)
    own = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/profile/save",
                instance_id=INSTANCE_ID,
                name="Leise",
                settings={"excluded_warnings": ["silent"]},
            )
        )
    )
    assert _effective(core, TRV)["effective"]["excluded_warnings"]["value"] == []
    view = _ok(
        asyncio.run(
            _call(
                core,
                "diagnostics/device/save",
                instance_id=INSTANCE_ID,
                ieee=TRV,
                profile=own["id"],
            )
        )
    )
    assert view["effective"]["excluded_warnings"] == {
        "value": ["silent"],
        "source": "profile",
        "inherited": True,
    }


def test_router_without_definition_gets_the_fallback() -> None:
    item = {
        "ieee_address": "0x00124b00000000ff",
        "friendly_name": "R",
        "type": "Router",
        "power_source": "Mains (single phase)",
    }
    assert classify(_inventory_device(item), expose_tokens(item)).profile == "fallback_router"
    # Sub-features of neutral exposes (firmware update) do not make a repeater functional.
    repeater = {
        **item,
        "definition": {
            "exposes": [
                {"type": "composite", "name": "update", "features": [{"property": "state"}]},
                {"property": "linkquality"},
            ]
        },
    }
    assert classify(_inventory_device(repeater), expose_tokens(repeater)).profile == "router"
    mains: dict[str, Any] = {**item, "type": None, "definition": {"exposes": []}}
    assert classify(_inventory_device(mains), expose_tokens(mains)).to_dict()["reason"] == (
        "mains_type_unknown"
    )


def test_p95_above_the_largest_class_still_gives_the_median_suggestion() -> None:
    eff = model.resolve(model.empty(), INSTANCE_ID, profile_id="thermostat")
    result = suggest_device(_metrics(500, 1800, 30000), eff, has_history=True)
    assert result["state"] == "suggested"
    assert result["suggested"] == {"response_ms": 2000.0}
    assert result["out_of_range"] == ["response_p95_ms"]
    only = suggest_device(_metrics(500, 1200, 30000), eff, has_history=True)
    assert only["state"] == "out_of_range"
