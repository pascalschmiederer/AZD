"""Advanced Zigbee Diagnostics core: platform-independent diagnostics engine.

The core has no dependency on Home Assistant. Platform specifics (Home Assistant,
replay, tests) plug in through the ports in :mod:`azd_core.ports`.
"""

from ._version import __version__

__all__ = ["__version__"]
