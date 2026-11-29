// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-select.ts
//
// ha select as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// Two-faced: HA offers the node's options and the chosen one goes out; the input publishes the current option back.
// On start may be one of the options, or restore (SPEC §3).

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE, HA_TWO_FACED_PYTHON } from "./ha-shared.js";

const TYPE = "thingstudio/ha_select";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "sink",
  eventSource: true,
  paletteId: "ha_select",
  label: "ha select",
  priority: 24,
  icon: "☰",
  width: 128,
  description:
    "A list of options in Home Assistant. Sends the option chosen in HA. Wire the current option back to the input " +
    "so HA shows it; left unwired, the node confirms each choice itself. 'On start' picks the value at flow start. " +
    "Needs an ha device node in the flow.",
  allowUnwired: true,
  ports: {
    inputs: [{ name: "msg", type: "any" }],
    outputs: [{ name: "msg", type: "string" }],
  },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Select" },
    { name: "options", label: "options", kind: "textarea", default: "off\non", help: "One option per line." },
    {
      name: "onStart",
      label: "on start",
      kind: "text",
      default: "unknown",
      help: "A start value, one of the options, or unknown, or restore (the last value it showed).",
    },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = HA_TWO_FACED_PYTHON;
