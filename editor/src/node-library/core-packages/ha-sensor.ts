// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-sensor.ts
//
// ha sensor as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// An input-only entity: each message's payload becomes the state in Home Assistant (SPEC §3). The hook builds the
// discovery component; ts_ha publishes it.

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE } from "./ha-shared.js";

const TYPE = "thingstudio/ha_sensor";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "sink",
  paletteId: "ha_sensor",
  label: "ha sensor",
  priority: 20,
  icon: "◔",
  width: 132,
  description:
    "Shows msg.payload in Home Assistant as a sensor: a number or text. None sends nothing. Needs an ha device " +
    "node in the flow.",
  ports: { inputs: [{ name: "msg", type: "any" }] },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Sensor" },
    {
      name: "deviceClass",
      label: "device class",
      kind: "select",
      default: "none",
      options: [
        { value: "none", label: "none" },
        { value: "temperature", label: "temperature" },
        { value: "humidity", label: "humidity" },
        { value: "pressure", label: "pressure" },
        { value: "illuminance", label: "illuminance" },
        { value: "voltage", label: "voltage" },
        { value: "current", label: "current" },
        { value: "power", label: "power" },
        { value: "energy", label: "energy" },
        { value: "battery", label: "battery" },
        { value: "signal_strength", label: "signal strength" },
        { value: "duration", label: "duration" },
      ],
    },
    { name: "unit", label: "unit", kind: "text", default: "", help: "e.g. °C, %, V. Must suit the device class." },
    {
      name: "stateClass",
      label: "state class",
      kind: "select",
      default: "none",
      options: [
        { value: "none", label: "none" },
        { value: "measurement", label: "measurement" },
        { value: "total", label: "total" },
        { value: "total_increasing", label: "total increasing" },
      ],
    },
    { name: "icon", label: "icon", kind: "text", default: "", help: "An mdi: icon, e.g. mdi:knob. Optional." },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = `import ts_ha

ts_ha.register(properties['nodeId'], properties['component'])


async def run(msg, properties):
    await ts_ha.publish_state(properties['nodeId'], msg.get('payload'))
`;
