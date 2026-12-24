"""Coordinator send status codes, kept apart by value range.

A status is always stored as ``"<range>:0x<hex>"``. Z-Stack codes from the ZNP byte
stream (``zstack``, e.g. APS_NO_ACK 0xB7) are never mixed with values of the Zigbee
specification (0xA7) or EmberZNet ``SLStatus``: a different range gets a different
prefix, and grouping only knows the ranges listed here.

Cause groups (REQUIREMENTS.md, send status): coordinator congestion, radio interference and a
device problem are told apart; every other failure is ``other``. Explanations in German
and English live in the ZeroStack catalog (``data/zerostack/``, Apache-2.0, see its
NOTICE); :func:`catalog_id` names the entry for a code.
"""

from __future__ import annotations

from collections.abc import Mapping
from enum import StrEnum

from .common import ModelError

ZSTACK = "zstack"
#: EmberZNet ``SLStatus`` of a messageSent callback, 32 bit.
SLSTATUS = "slstatus"


class SendStatusGroup(StrEnum):
    """Cause group of a send status."""

    SUCCESS = "success"
    COORDINATOR_CONGESTION = "coordinator_congestion"
    RADIO_INTERFERENCE = "radio_interference"
    DEVICE_PROBLEM = "device_problem"
    OTHER = "other"


#: Z-Stack status codes per cause group.
ZSTACK_GROUPS: Mapping[int, SendStatusGroup] = {
    0x00: SendStatusGroup.SUCCESS,
    0x10: SendStatusGroup.COORDINATOR_CONGESTION,  # MEM_ERROR
    0x11: SendStatusGroup.COORDINATOR_CONGESTION,  # BUFFER_FULL
    0xB2: SendStatusGroup.COORDINATOR_CONGESTION,  # APS_TABLE_FULL
    0xC7: SendStatusGroup.COORDINATOR_CONGESTION,  # NWK_TABLE_FULL
    0xF1: SendStatusGroup.COORDINATOR_CONGESTION,  # MAC_TRANSACTION_OVERFLOW
    0xE1: SendStatusGroup.RADIO_INTERFERENCE,  # MAC_CHANNEL_ACCESS_FAILURE
    0xE9: SendStatusGroup.DEVICE_PROBLEM,  # MAC_NO_ACK
    0xF0: SendStatusGroup.DEVICE_PROBLEM,  # MAC_TRANSACTION_EXPIRED
}

#: Z-Stack NWK_NO_ROUTE: a long confirm with it means a route search.
ZSTACK_NWK_NO_ROUTE = 0xCD


def zstack_label(code: int) -> str:
    """The stored label of a Z-Stack status byte, e.g. ``"zstack:0xcd"``."""
    if isinstance(code, bool) or not isinstance(code, int) or not 0 <= code <= 0xFF:
        raise ModelError(f"invalid Z-Stack status: {code!r}")
    return f"{ZSTACK}:0x{code:02x}"


#: EmberZNet SLStatus codes per cause group. ``ZIGBEE_DELIVERY_FAILED`` (0x0C02) only says
#: that no acknowledgement came back (device, route or radio): it stays ``other``.
SLSTATUS_GROUPS: Mapping[int, SendStatusGroup] = {
    0x0000: SendStatusGroup.SUCCESS,
}


def slstatus_label(code: int) -> str:
    """The stored label of an EmberZNet SLStatus, e.g. ``"slstatus:0x0c02"``."""
    if isinstance(code, bool) or not isinstance(code, int) or not 0 <= code <= 0xFFFF_FFFF:
        raise ModelError(f"invalid SLStatus: {code!r}")
    return f"{SLSTATUS}:0x{code:04x}"


def parse_label(label: str) -> tuple[str, int]:
    """Split a stored label into value range and code."""
    prefix, sep, rest = label.partition(":")
    if not sep or not prefix or not rest.startswith("0x"):
        raise ModelError(f"invalid send status label: {label!r}")
    try:
        code = int(rest[2:], 16)
    except ValueError as err:
        raise ModelError(f"invalid send status label: {label!r}") from err
    return prefix, code


def group_of(label: str) -> SendStatusGroup:
    """Cause group of a stored label; unknown ranges and codes are ``other``."""
    prefix, code = parse_label(label)
    if prefix == ZSTACK:
        return ZSTACK_GROUPS.get(code, SendStatusGroup.OTHER)
    if prefix == SLSTATUS:
        return SLSTATUS_GROUPS.get(code, SendStatusGroup.OTHER)
    return SendStatusGroup.OTHER


def summarize(counts: Mapping[str, int]) -> dict[str, int]:
    """Counts per cause group from counts per label (each group present, 0 if unseen)."""
    out = {group.value: 0 for group in SendStatusGroup}
    for label, count in counts.items():
        out[group_of(label).value] += count
    return out


def catalog_id(label: str) -> str | None:
    """Id a catalog entry (``data/zerostack/``) for a Z-Stack label would have.

    The catalog does not explain every code; callers check that the entry exists.
    Every code of :data:`ZSTACK_GROUPS` has one (tested).
    """
    prefix, code = parse_label(label)
    if prefix != ZSTACK:
        return None
    if code < 0x20:
        namespace = "zstack_general"
    elif 0xB0 <= code <= 0xBF:
        namespace = "zstack_aps"
    elif 0xC0 <= code <= 0xCF:
        namespace = "zstack_nwk"
    elif code >= 0xE0:
        namespace = "zstack_mac"
    else:
        return None
    return f"status.{namespace}.0x{code:02X}"
