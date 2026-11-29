// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-binary-sensor.ts
//
// ha binary sensor as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen
// bundle). An input-only on/off entity; its on-start value goes out on the first connect, since it has no output of
// its own to start the flow from (SPEC §3).

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE } from "./ha-shared.js";

const TYPE = "thingstudio/ha_binary_sensor";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "sink",
  paletteId: "ha_binary_sensor",
  label: "ha binary sensor",
  priority: 21,
  icon: "◑",
  width: 140,
  description:
    "Shows msg.payload in Home Assistant as on (truthy) or off. None sends nothing. 'On start' picks the state at " +
    "flow start. Needs an ha device node in the flow.",
  ports: { inputs: [{ name: "msg", type: "any" }] },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Binary sensor" },
    {
      name: "deviceClass",
      label: "device class",
      kind: "select",
      default: "none",
      options: [
        { value: "none", label: "none" },
        { value: "door", label: "door" },
        { value: "window", label: "window" },
        { value: "motion", label: "motion" },
        { value: "occupancy", label: "occupancy" },
        { value: "presence", label: "presence" },
        { value: "opening", label: "opening" },
        { value: "moisture", label: "moisture" },
        { value: "light", label: "light" },
        { value: "power", label: "power" },
        { value: "problem", label: "problem" },
      ],
    },
    {
      name: "onStart",
      label: "on start",
      kind: "select",
      default: "unknown",
      options: [
        { value: "unknown", label: "unknown" },
        { value: "off", label: "off" },
        { value: "on", label: "on" },
      ],
      help: "What the sensor starts from: unknown (as before), off, or on.",
    },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = `import ts_ha

ts_ha.register(properties['nodeId'], properties['component'], properties.get('start'))


async def run(msg, properties):
    await ts_ha.publish_state(properties['nodeId'], msg.get('payload'))
`;
