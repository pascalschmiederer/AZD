"""API commands of the export and the full recording (docs/API.md).

Every command except ``recording/status`` needs write permission. ``export/create``
changes nothing, but a file that leaves the system is handed out only to users who may
change things: the export bundles the history of a whole network
in one file. The full recording changes what the storage keeps (``recording/start``,
``stop``, ``discard`` and ``export``, which hands the data back to the retention).
Exports run one after another so that a large one cannot be started many times in
parallel.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
from collections.abc import Mapping
from dataclasses import replace
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from ..model import ModelError, Resolution, normalize_ieee
from ..params import bool_param, period_range, text_param
from ..storage.schema import StorageError
from .builder import (
    DATA_KINDS,
    ExportError,
    ExportOptions,
    ExportSource,
    build_export,
    encode_gzip,
    encode_json,
    offered_kinds,
)
from .recording import FullRecording

if TYPE_CHECKING:
    from ..runtime import Core

MAX_SELECTED_DEVICES = 5_000
#: Suggested file name; deliberately without date or network name.
FILE_NAME = "azd-export.json.gz"


def register_export_commands(core: Core) -> FullRecording:
    """Register ``export/create`` and the full recording commands on ``core``."""
    lock = asyncio.Lock()
    recording = FullRecording(core)

    async def run_export(
        options: ExportOptions, encoding: str, origin: str = "live"
    ) -> dict[str, Any]:
        if core.config.instance(options.instance_id) is None:
            raise ApiNotFoundError(f"unknown instance {options.instance_id!r}")
        if not core.storage_is_ready:
            raise ApiUnavailableError("storage is not ready yet")
        async with lock:
            source = ExportSource(
                instance_id=options.instance_id,
                mirror=core.inventory(options.instance_id),
                identities=core.identities,
                storage=core.services.storage,
                origin=origin,
            )
            try:
                document = await build_export(source, options)
                if encoding == "json":
                    await asyncio.to_thread(encode_json, document)  # enforces the size bound
                    return document
                data = await asyncio.to_thread(encode_gzip, document)
            except ExportError as err:
                raise ApiInputError(str(err)) from err
            except ModelError as err:
                raise ApiInputError(str(err)) from err
            except StorageError as err:
                raise ApiUnavailableError(str(err)) from err
        return {
            "file_name": FILE_NAME,
            "media_type": "application/gzip",
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "data": base64.b64encode(data).decode(),
        }

    async def create(params: Mapping[str, Any]) -> dict[str, Any]:
        options, encoding = parse_params(params, core.services.clock.now_ms())
        return await run_export(options, encoding)

    async def export_recording(params: Mapping[str, Any]) -> dict[str, Any]:
        options, encoding, complete = _recording_options(
            recording, params, core.services.clock.now_ms(), core
        )
        token = recording.state.started_at
        # The data come from the protected recording, not from the live mirror alone.
        result = await run_export(options, encoding, "recording")
        if params.get("release", True) and complete and token is not None:
            await recording.mark_exported(token, options.instance_id)
        return result

    async def status(params: Mapping[str, Any]) -> dict[str, Any]:
        return await recording.status()

    async def stop(params: Mapping[str, Any]) -> dict[str, Any]:
        return await recording.stop()

    async def discard(params: Mapping[str, Any]) -> dict[str, Any]:
        return await recording.release("discarded")

    core.api.register_all(
        command("export/create", "protected", "Pseudonymized diagnostic export.", create),
        command("recording/status", "read", "State and space of the full recording.", status),
        command(
            "recording/start", "write", "Start a full recording (raw data kept).", recording.start
        ),
        command(
            "recording/stop", "write", "Stop the full recording; its data stay protected.", stop
        ),
        command(
            "recording/discard",
            "write",
            "Hand the recorded raw data back to the normal retention.",
            discard,
        ),
        command(
            "recording/export",
            "write",
            "Export the stopped full recording; released once all instances are exported.",
            export_recording,
        ),
    )
    return recording


def _recording_options(
    recording: FullRecording, params: Mapping[str, Any], now: int, core: Core
) -> tuple[ExportOptions, str, bool]:
    """Options of ``recording/export`` and whether the export covers the whole recording.

    A part of the recording (time range or devices) is allowed, e.g. when the whole
    recording exceeds the export limits; only a complete export counts for the release.
    """
    if not isinstance(params.get("release", True), bool):
        raise ApiInputError("release must be true or false")
    if "period" in params:
        raise ApiInputError("period cannot be given; use from/to inside the recording")
    if recording.state.state == "recording":
        raise ApiInputError("stop the recording before exporting it")
    start, end, per_instance = recording.range()
    instance_id = params.get("instance_id")
    if not isinstance(instance_id, str) or instance_id not in recording.instances():
        raise ApiInputError("the recording holds no device of this instance")
    selected: dict[str, Any] = {k: v for k, v in params.items() if k != "release"}
    selected.update({"from": params.get("from", start), "to": params.get("to", end)})
    options, encoding = parse_params(selected, now)
    if options.start < start or options.end > end:
        raise ApiInputError("from/to must lie inside the recording")
    recorded = frozenset(per_instance[instance_id]) if per_instance is not None else None
    if recorded is not None:
        if options.devices is None:
            options = replace(options, devices=recorded)
        elif not options.devices <= recorded:
            raise ApiInputError("devices must be part of the recording")
    # What the network does not offer cannot be missing.
    complete = not {"from", "to", "devices"} & params.keys() and options.data >= offered_kinds(
        core.inventory(instance_id)
    )
    return options, encoding, complete


def parse_params(params: Mapping[str, Any], now: int) -> tuple[ExportOptions, str]:
    """Validate the parameters of ``export/create``; returns options and encoding."""
    instance_id = text_param(params, "instance_id")
    start, end, _ = period_range(params, now)
    devices: frozenset[str] | None = None
    raw_devices = params.get("devices")
    if raw_devices is not None:
        if not isinstance(raw_devices, list) or not 0 < len(raw_devices) <= MAX_SELECTED_DEVICES:
            raise ApiInputError(
                f"devices must be a list of 1..{MAX_SELECTED_DEVICES} IEEE addresses"
            )
        try:
            devices = frozenset(normalize_ieee(d) for d in raw_devices)
        except ModelError as err:
            raise ApiInputError(str(err)) from err
    raw_data = params.get("data", list(DATA_KINDS))
    if not isinstance(raw_data, list) or not all(isinstance(k, str) for k in raw_data):
        raise ApiInputError(f"data must be a list of: {', '.join(DATA_KINDS)}")
    include_presence = bool_param(params, "include_presence", default=False)
    include_switching = bool_param(params, "include_switching", default=False)
    time_mode = params.get("time", "relative")
    if time_mode not in ("relative", "absolute"):
        raise ApiInputError("time must be relative or absolute")
    resolution = params.get("statistics_resolution", "auto")
    if resolution not in ("auto", "5m", "1h"):
        raise ApiInputError("statistics_resolution must be auto, 5m or 1h")
    encoding = params.get("format", "json")
    if encoding not in ("json", "gzip_base64"):
        raise ApiInputError("format must be json or gzip_base64")
    try:
        options = ExportOptions(
            instance_id=instance_id,
            start=start,
            end=end,
            devices=devices,
            data=frozenset(raw_data),
            include_presence=include_presence,
            include_switching=include_switching,
            relative_time=time_mode == "relative",
            statistics_resolution=None if resolution == "auto" else Resolution(resolution),
        )
    except ExportError as err:
        raise ApiInputError(str(err)) from err
    return options, str(encoding)
