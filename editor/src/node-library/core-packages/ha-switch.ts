// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-switch.ts
//
// ha switch as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// Two-faced: the input publishes the state, the output carries HA's commands (and the on-start value once). An
// unwired input means the node confirms each command itself (SPEC §3).

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE, HA_TWO_FACED_PYTHON } from "./ha-shared.js";

const TYPE = "thingstudio/ha_switch";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "sink",
  eventSource: true,
  paletteId: "ha_switch",
  label: "ha switch",
  priority: 22,
  icon: "⏻",
  width: 128,
  description:
    "A switch in Home Assistant. Sends true/false when it's switched in HA. Wire the real state back to the input " +
    "so HA shows it; left unwired, the node confirms each command itself. 'On start' picks the value at flow " +
    "start. Needs an ha device node in the flow.",
  allowUnwired: true,
  ports: {
    inputs: [{ name: "msg", type: "any" }],
    outputs: [{ name: "msg", type: "bool" }],
  },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Switch" },
    {
      name: "deviceClass",
      label: "device class",
      kind: "select",
      default: "none",
      options: [
        { value: "none", label: "none" },
        { value: "switch", label: "switch" },
        { value: "outlet", label: "outlet" },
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
        { value: "restore", label: "restore" },
      ],
      help: "What the switch starts from: unknown (as before), off, on, or restore (the last value it showed).",
    },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = HA_TWO_FACED_PYTHON;
