// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-device.ts
//
// ha device as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// One per flow: it joins the flow's WiFi and MQTT broker, announces the board and its entities to Home Assistant
// through ts_ha, and sends HA's own online/offline status. The hook checks the flow's HA nodes as a set (one device,
// node ids usable in MQTT topics) and the discovery message's size (SPEC §8) by running the board's own
// build_discovery; the credentials come from core's shared WiFi/MQTT derivation, not a copy of it.

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { HA_DEVICE_HOOK, HA_STYLE } from "./ha-shared.js";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: "thingstudio/ha_device",
  kind: "source",
  eventSource: true,
  paletteId: "ha_device",
  label: "ha device",
  priority: 10,
  icon: "⌂",
  width: 150,
  description:
    "Makes this board a Home Assistant device over MQTT: its ha nodes appear under it, it shows offline in HA " +
    "when the board drops off. Sends HA's own status (online/offline) when it changes. One per flow.",
  ports: { outputs: [{ name: "msg", type: "string" }] },
  properties: [
    { name: "deviceName", label: "device name", kind: "text", default: "", help: "The name HA shows. Empty: the board's hostname." },
    { name: "area", label: "area", kind: "text", default: "", help: "Suggested HA area, e.g. Kitchen. Optional." },
    { name: "prefix", label: "discovery prefix", kind: "text", default: "homeassistant" },
    { name: "brokerConfigId", label: "MQTT Broker", kind: "configRef", configType: "thingstudio/config/mqtt-broker", singleton: true, default: "", help: "One MQTT broker per flow: every MQTT node shares this setting." },
    { name: "wifiConfigId", label: "WiFi", kind: "configRef", configType: "thingstudio/config/wifi", singleton: true, default: "", help: "One WiFi network per flow: every WiFi node shares this setting." },
    { name: "board", label: "board", kind: "target", default: "" },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = HA_DEVICE_HOOK;

export const python = `import network
import ts_ha
import ts_mqtt
import ts_wifi

ts_wifi.ensure_station(properties['ssid'], properties['wifiPassword'], properties['security'], properties['deferToMqtt'])
_client = ts_mqtt.ensure_client(
    properties['broker'], properties['port'], properties['ssid'], properties['wifiPassword'],
    properties['security'], properties['username'], properties['brokerPassword'])


def _hostname():
    try:
        return network.hostname()
    except Exception:
        return 'thingstudio'


_board = properties.get('board') or {}
# No runtime version (HA's dev.sw): there's no documented way for a node to read it yet (ThingStudio #25).
ts_ha.configure_device(
    _client, properties['nodeId'], properties['deviceName'] or _hostname(),
    model=_board.get('boardName') or _board.get('label') or '',
    area=properties['area'], prefix=properties['prefix'])
_last = {'status': None}


async def wait(properties):
    _last['status'] = await ts_ha.ha_status(properties['nodeId'])


async def emit(properties):
    return {'payload': _last['status'], 'topic': properties['prefix'] + '/status'}
`;
