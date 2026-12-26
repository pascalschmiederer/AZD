"""Names of Zigbee clusters as Zigbee2MQTT writes them, by id.

ZHA names clusters by number. The profile assignment and the device page use the names of
Zigbee2MQTT, so both backends read alike; an id without an entry stays a number.
"""

from __future__ import annotations

CLUSTERS = {
    0x0000: "genBasic",
    0x0001: "genPowerCfg",
    0x0002: "genDeviceTempCfg",
    0x0003: "genIdentify",
    0x0004: "genGroups",
    0x0005: "genScenes",
    0x0006: "genOnOff",
    0x0007: "genOnOffSwitchCfg",
    0x0008: "genLevelCtrl",
    0x0009: "genAlarms",
    0x000A: "genTime",
    0x000C: "genAnalogInput",
    0x000D: "genAnalogOutput",
    0x000F: "genBinaryInput",
    0x0012: "genMultistateInput",
    0x0019: "genOta",
    0x0020: "genPollCtrl",
    0x0021: "greenPower",
    0x0101: "closuresDoorLock",
    0x0102: "closuresWindowCovering",
    0x0201: "hvacThermostat",
    0x0202: "hvacFanCtrl",
    0x0204: "hvacUserInterfaceCfg",
    0x0300: "lightingColorCtrl",
    0x0301: "lightingBallastCfg",
    0x0400: "msIlluminanceMeasurement",
    0x0402: "msTemperatureMeasurement",
    0x0403: "msPressureMeasurement",
    0x0405: "msRelativeHumidity",
    0x0406: "msOccupancySensing",
    0x0408: "msSoilMoisture",
    0x040D: "msCO2",
    0x042A: "pm25Measurement",
    0x0500: "ssIasZone",
    0x0501: "ssIasAce",
    0x0502: "ssIasWd",
    0x0702: "seMetering",
    0x0B04: "haElectricalMeasurement",
    0x0B05: "haDiagnostic",
    0x1000: "touchlink",
}


def cluster_name(cluster: int) -> str:
    """Name of a cluster, or its number as ``0x....``."""
    return CLUSTERS.get(cluster, f"0x{cluster:04x}")
