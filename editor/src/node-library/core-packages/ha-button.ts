// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-button.ts
//
// ha button as a core package (2026-11-29, Home Assistant into core; copied from ThingStudioExtras' frozen bundle).
// An output-only entity: one message per press in Home Assistant, no state to publish (SPEC §3).

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import { entityHook, HA_STYLE } from "./ha-shared.js";

const TYPE = "thingstudio/ha_button";

export const descriptor: NodeDescriptor = {
  ...HA_STYLE,
  type: TYPE,
  kind: "source",
  eventSource: true,
  paletteId: "ha_button",
  label: "ha button",
  priority: 30,
  icon: "◉",
  width: 128,
  description: "A button in Home Assistant. Sends true each time it's pressed in HA. Needs an ha device node in the flow.",
  ports: { outputs: [{ name: "msg", type: "bool" }] },
  properties: [
    { name: "name", label: "name", kind: "text", default: "Button" },
    { name: "nodeId", label: "node id", kind: "nodeId", default: "" },
  ],
};

export const compileHook = entityHook(TYPE);

export const python = `import ts_ha

ts_ha.register(properties['nodeId'], properties['component'], properties.get('start'))


async def wait(properties):
    await ts_ha.command(properties['nodeId'])


async def emit(properties):
    return {'payload': True, 'topic': properties['name']}
`;
