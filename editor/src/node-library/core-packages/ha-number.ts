// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-number.ts
//
// ha number as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// Two-faced: HA sets a number with a slider or a box and the value goes out; the input publishes the real value
// back. On start may be a value inside min..max, or restore (SPEC §3). The bounds are part of the discovery
// component, so HA enforces them too.

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE, HA_TWO_FACED_PYTHON } from "./ha-shared.js";

const TYPE = "thingstudio/ha_number";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "sink",
  eventSource: true,
  paletteId: "ha_number",
  label: "ha number",
  priority: 23,
  icon: "#",
  width: 128,
  description:
    "A number in Home Assistant, set with a slider or a box. Sends the value when it's changed in HA. Wire the " +
    "real value back to the input so HA shows it; left unwired, the node confirms each change itself. 'On start' " +
    "picks the value at flow start. Needs an ha device node in the flow.",
  allowUnwired: true,
  ports: {
    inputs: [{ name: "msg", type: "any" }],
    outputs: [{ name: "msg", type: "number" }],
  },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Number" },
    { name: "min", label: "min", kind: "number", default: 0 },
    { name: "max", label: "max", kind: "number", default: 100 },
    { name: "step", label: "step", kind: "number", default: 1 },
    { name: "unit", label: "unit", kind: "text", default: "" },
    {
      name: "mode",
      label: "mode",
      kind: "select",
      default: "slider",
      options: [
        { value: "slider", label: "slider" },
        { value: "box", label: "box" },
      ],
    },
    {
      name: "onStart",
      label: "on start",
      kind: "text",
      default: "unknown",
      help: "A start value inside min..max, or unknown, or restore (the last value it showed).",
    },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = HA_TWO_FACED_PYTHON;
