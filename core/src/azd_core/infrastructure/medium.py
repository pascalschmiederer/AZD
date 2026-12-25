"""Storage medium of the history database.

Read only from ``/sys`` (Linux): the block device holding the database file, its kind
(SD card, eMMC, NVMe, SATA SSD or HDD; USB sticks and USB SSDs cannot be told apart
safely) and the sectors written to it. Nothing is changed automatically: on an SD card or
an uncertain detection the self-diagnosis only suggests a shorter raw data retention.
On btrfs (and other file systems with anonymous device numbers) ``/sys/dev/block``
does not know the device of the file: the mount source in ``/proc/self/mountinfo`` names
the partition instead. Tests pass a ``sys_root`` with a rebuilt ``/sys`` tree below
``tmp/``, the device numbers or a rebuilt ``mountinfo`` explicitly.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..config import STORAGE_PROFILES

#: Media on which AZD suggests a shorter raw retention.
HINT_MEDIA = frozenset({"sd_card", "usb", "unknown"})
#: Writes per day are extrapolated only after this long (ms).
MIN_WRITE_SPAN_MS = 10 * 60_000
SECTOR_BYTES = 512


@dataclass(frozen=True, slots=True)
class Medium:
    """Detected medium of one file."""

    medium: str
    certain: bool
    disk: str | None
    reason: str | None
    stat_path: str | None

    def to_dict(self) -> dict[str, Any]:
        """Plain data for ``system/status`` (no paths)."""
        return {
            "medium": self.medium,
            "certain": self.certain,
            "disk": self.disk,
            "reason": self.reason,
        }


def _read(path: Path) -> str | None:
    try:
        return path.read_text(encoding="ascii", errors="replace").strip()
    except OSError:
        return None


def _mount_source(path: Path, mountinfo: str | os.PathLike[str]) -> str | None:
    """Device name (``nvme0n1p2``) of the mount holding ``path``, from ``mountinfo``.

    The longest mount point that contains ``path`` wins; only sources below ``/dev/``
    count (overlay, tmpfs and network file systems have no block device).
    """
    try:
        lines = Path(mountinfo).read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return None
    target = str(path)
    best: tuple[int, str] | None = None
    for line in lines:
        head, sep, tail = line.partition(" - ")
        fields, rest = head.split(), tail.split()
        if not sep or len(fields) < 5 or len(rest) < 2:
            continue
        point = fields[4].replace("\\040", " ")
        inside = target == point or target.startswith(point.rstrip("/") + "/")
        if inside and rest[1].startswith("/dev/") and (best is None or len(point) > best[0]):
            best = (len(point), rest[1])
    if best is None:
        return None
    # /dev/mapper/name and /dev/disk/by-*/ are links to the kernel name (dm-0, sda1).
    return Path(os.path.realpath(best[1])).name


def detect(
    file: str | os.PathLike[str] | None,
    *,
    sys_root: str | os.PathLike[str] = "/sys",
    dev: tuple[int, int] | None = None,
    mountinfo: str | os.PathLike[str] = "/proc/self/mountinfo",
) -> Medium:
    """Medium of the block device holding ``file`` (``dev`` overrides its numbers)."""
    target: Path | None = None
    if dev is None:
        if file is None:
            return Medium("unknown", False, None, "no_database_file", None)
        # Before the first start neither the file nor its folder exist yet: the nearest
        # existing parent lies on the same device as long as nothing is mounted between.
        target = Path(file)
        while not target.exists() and target.parent != target:
            target = target.parent
        try:
            st = os.stat(target)
        except OSError:
            return Medium("unknown", False, None, "not_readable", None)
        dev = (os.major(st.st_dev), os.minor(st.st_dev))
    root = Path(sys_root)
    link = root / "dev" / "block" / f"{dev[0]}:{dev[1]}"
    try:
        real = link.resolve(strict=True)
    except OSError:
        # btrfs: anonymous device numbers; the mount source names the partition.
        source = _mount_source(target.resolve(), mountinfo) if target is not None else None
        try:
            if source is None:
                raise OSError(source)
            real = (root / "class" / "block" / source).resolve(strict=True)
        except OSError:
            # Overlay, network or virtual file system (containers): no block device.
            return Medium("unknown", False, None, "no_block_device", None)
    disk = real.parent if (real / "partition").exists() else real
    name = disk.name
    stat = str(disk / "stat") if (disk / "stat").exists() else None
    text = str(real)
    if name.startswith("mmcblk"):
        kind = _read(disk / "device" / "type")
        if kind == "SD":
            return Medium("sd_card", True, name, None, stat)
        if kind == "MMC":
            return Medium("emmc", True, name, None, stat)
        return Medium("unknown", False, name, "mmc_type_unknown", stat)
    if name.startswith("nvme"):
        return Medium("nvme", True, name, None, stat)
    if "/usb" in text:
        return Medium("usb", False, name, "usb_not_distinguishable", stat)
    if name.startswith(("sd", "hd")):
        rotational = _read(disk / "queue" / "rotational")
        if rotational == "1":
            return Medium("hdd", True, name, None, stat)
        if rotational == "0":
            return Medium("ssd", True, name, None, stat)
        return Medium("unknown", False, name, "rotational_unknown", stat)
    if name.startswith(("vd", "xvd")) or "/virtio" in text:
        return Medium("virtual", False, name, "virtual_disk", stat)
    return Medium("unknown", False, name, "unknown_device", stat)


def sectors_written(stat_path: str | None) -> int | None:
    """Sectors written to the whole device so far (field 7 of ``stat``)."""
    if stat_path is None:
        return None
    text = _read(Path(stat_path))
    if text is None:
        return None
    fields = text.split()
    if len(fields) < 7 or not fields[6].isdigit():
        return None
    return int(fields[6])


def write_rate(first: tuple[int, int] | None, last: tuple[int, int] | None) -> dict[str, Any]:
    """Bytes written to the device per day from two ``(at_ms, sectors)`` readings."""
    if first is None or last is None:
        return {"bytes_per_day": None, "reason": "not_readable", "scope": "device"}
    span = last[0] - first[0]
    if span < MIN_WRITE_SPAN_MS:
        return {"bytes_per_day": None, "reason": "too_little_data", "scope": "device"}
    delta = max(0, last[1] - first[1]) * SECTOR_BYTES
    return {
        "bytes_per_day": round(delta * 86_400_000 / span),
        "reason": None,
        "scope": "device",
        "span_ms": span,
    }


#: Raw retentions offered at the first setup on an SD card or an uncertain medium.
SETUP_RETENTION_CHOICES = (6, 12, 24, 48)
#: Preselected there: the raw retention of the profile "sd_card" (half the default of 48 h).
SETUP_RETENTION_SUGGESTED = STORAGE_PROFILES["sd_card"]["raw_retention_hours"]
#: Write interval the first setup offers there (profile "sd_card").
SETUP_FLUSH_SUGGESTED = STORAGE_PROFILES["sd_card"]["flush_interval_s"]


def setup_retention(medium: Medium) -> dict[str, Any] | None:
    """Question for the first setup: only on an SD card or an uncertain medium.

    Returns the offered hours and the preselected value, or ``None`` when the setup
    asks nothing (a certain SSD, NVMe, eMMC, HDD or a virtual disk).
    """
    if hint(medium, SETUP_RETENTION_SUGGESTED) is None:
        return None
    return {
        "medium": medium.medium,
        "choices": list(SETUP_RETENTION_CHOICES),
        "suggested": SETUP_RETENTION_SUGGESTED,
        "flush_interval_s": SETUP_FLUSH_SUGGESTED,
    }


def hint(
    medium: Medium, raw_retention_hours: int, profile: str | None = None
) -> dict[str, Any] | None:
    """Suggestion of the profile "sd_card" for an SD card or an uncertain detection; never
    applied by itself. ``profile`` is the profile in use (``standard``, ``sd_card`` or
    ``custom``); with ``sd_card`` the hint only says that it is active."""
    if medium.medium not in HINT_MEDIA and medium.certain:
        return None
    if medium.medium == "virtual":
        return None
    return {
        "code": "sd_card_profile",
        "medium": medium.medium,
        "raw_retention_hours": raw_retention_hours,
        "profile": profile,
        "suggested": dict(STORAGE_PROFILES["sd_card"]),
    }
