"""ZHA as data source: inventory, parser and intake of what the host reads.

:mod:`.inventory` turns plain device data in the format of ZHA's ``zha_device_info``
(the answer of ``zha/devices``) into the inventory of the core, :mod:`.service` takes the
snapshots of the host adapter over. Nothing here imports Home Assistant or ZHA; the
access itself is in the integration (``custom_components/azd/zha.py``).
"""

from .inventory import ZHA_NETWORK_KEY, ZhaInventory, ZhaSnapshot
from .service import ZhaService

__all__ = ["ZHA_NETWORK_KEY", "ZhaInventory", "ZhaService", "ZhaSnapshot"]
