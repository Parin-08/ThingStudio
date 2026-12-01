// SPDX-License-Identifier: Apache-2.0
// editor/test/node-ha.test.ts
//
// The seven Home Assistant core packages (2026-11-29, Home Assistant into core): their compile hooks through the
// real WASI interpreter and the real compiler, and the descriptor rules that go with them. Ported from
// ThingStudioExtras' compile_test.py, which drove the frozen bundle through the installed CLI; the board-side
// behaviour (SPEC §3-§7) is device-runtime/test/test_ts_ha.py's, and the three example flows compile here once they
// are converted (the type ids were `ha/*` in the bundle).
//
// One thing is new in the port: ha device's hook no longer carries its own copy of ts_ha.build_discovery. It takes
// the vendored library as text (ha-shared.ts) and runs the board's own builder, so the 4 KB check cannot drift from
// what the board sends -- test_discovery_size_matches_the_board below is what keeps that honest.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CompileError } from "../src/compiler/errors.js";
import type { GraphConfigNode, GraphData, GraphLink, GraphNode } from "../src/compiler/graph.js";
import { runHookOnce } from "../src/compile-hook/run-hook.js";
import { runCompileHooks } from "../src/node-library/compile-hooks.js";
import { buildDefinitionSet } from "../src/definitions/definitions.js";
import { BUILTIN_DEFINITION_FILES } from "../src/definitions/builtin.js";
import { resolveTarget, type Target } from "../src/definitions/target.js";
import { checkFlowText } from "../src/cli/check-flow.js";
import { buildRegistry } from "../src/node-library/registry.js";
import { HA_COMMON, TS_HA_DISCOVERY } from "../src/node-library/core-packages/ha-shared.js";
import { compileWithHooks, testHookRunner } from "./compile-with-hooks.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const wasmBytes = new Uint8Array(readFileSync(join(__dirname, "../../micropython-wasi/micropython-wasi.wasm")));
const defs = buildDefinitionSet(BUILTIN_DEFINITION_FILES, []);

function targetFor(choice: string): Target {
  const r = resolveTarget(defs, choice, null);
  if (!r.target) throw new Error(`no target for ${choice}`);
  return r.target;
}

/** The board the bundle's own suite compiled against, so the size numbers in the cases below stay comparable. */
const BOARD = targetFor("board:kitchen-sink-c3");

const WIFI: GraphConfigNode = {
  id: "wifi1",
  type: "thingstudio/config/wifi",
  properties: { credentialName: "test", ssid: "MyNet", password: "hunter2", security: "password" },
};
const BROKER: GraphConfigNode = {
  id: "broker1",
  type: "thingstudio/config/mqtt-broker",
  properties: { credentialName: "test", broker: "test.broker.local", port: 1883 },
};

function node(id: string, type: string, props: Record<string, unknown>): GraphNode {
  return { id, type, properties: props };
}

function device(id = "dev"): GraphNode {
  return node(id, "thingstudio/ha_device", {
    deviceName: "",
    area: "",
    prefix: "homeassistant",
    brokerConfigId: BROKER.id,
    wifiConfigId: WIFI.id,
  });
}

function tick(id = "tick"): GraphNode {
  return node(id, "thingstudio/timer", { intervalMs: 10000 });
}

function fn(id: string, code = "return msg"): GraphNode {
  return node(id, "thingstudio/function", { code, outputCount: 1, label: id });
}

function buttonInput(id = "btn"): GraphNode {
  return node(id, "thingstudio/ebutton", {
    pin: 3, suppress: false, senseMode: "auto", debounceMs: 50, longPressMs: 1000, doubleClickMs: 400, pull: "up",
  });
}

function sensor(id = "temp", kw: Record<string, unknown> = {}): GraphNode {
  return node(id, "thingstudio/ha_sensor", { name: "Temperature", deviceClass: "none", unit: "", stateClass: "none", icon: "", ...kw });
}

function entityTypes(): GraphNode[] {
  return [
    sensor("s1"),
    node("b1", "thingstudio/ha_binary_sensor", { name: "Door", deviceClass: "none" }),
    node("w1", "thingstudio/ha_switch", { name: "Lamp", deviceClass: "none" }),
    node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 100, step: 1, unit: "", mode: "slider" }),
    node("l1", "thingstudio/ha_select", { name: "Mode", options: "off\non" }),
    node("p1", "thingstudio/ha_button", { name: "Go" }),
  ];
}

function manySensors(count: number): GraphNode[] {
  const longName = "A sensor with a deliberately long name to fill the discovery message";
  return Array.from({ length: count }, (_v, i) =>
    sensor(`s${String(i).padStart(2, "0")}`, {
      name: `${longName} ${i}`, unit: "°C", deviceClass: "temperature", stateClass: "measurement", icon: "mdi:thermometer",
    }),
  );
}

/** GraphLink is [link id, origin, origin slot, target, target slot, socket type] -- the id and type are throwaway
 * for a compile, so a case gives four fields as a flow file does. */
function graph(nodes: GraphNode[], links: [string, number, string, number][] = [], configs: GraphConfigNode[] = [WIFI, BROKER]): GraphData {
  return {
    nodes,
    links: links.map(([from, fromSlot, to, toSlot], i): GraphLink => [i + 1, from, fromSlot, to, toSlot, "any"]),
    configs,
  };
}

interface Outcome {
  ok: boolean;
  error: string;
  warnings: string[];
}

/** The CLI's shape, which compile_test.py checked: ok/error/warnings for one flow. */
async function checkFlow(g: GraphData): Promise<Outcome> {
  try {
    const result = await compileWithHooks(g, buildRegistry(), { target: BOARD });
    return { ok: true, error: "", warnings: result.warnings };
  } catch (err) {
    if (err instanceof CompileError) return { ok: false, error: err.message, warnings: [] };
    throw err;
  }
}

describe("the ha packages compile", () => {
  it("every entity type, inputs wired", async () => {
    const g = graph(
      [device(), tick(), fn("f"), buttonInput(), ...entityTypes()],
      [
        ["tick", 0, "f", 0], ["f", 0, "s1", 0], ["f", 0, "b1", 0], ["f", 0, "w1", 0],
        ["tick", 0, "n1", 0], ["btn", 0, "l1", 0],
      ],
    );
    const r = await checkFlow(g);
    expect(r.error).toBe("");
    expect(r.warnings).toEqual([]);
  });

  it("unwired two-faced inputs are allowed: the node confirms its own commands (v1.2)", async () => {
    const twoFaced = entityTypes().filter((n) => ["thingstudio/ha_switch", "thingstudio/ha_number", "thingstudio/ha_select", "thingstudio/ha_button"].includes(n.type));
    const r = await checkFlow(graph([device(), ...twoFaced]));
    expect(r.error).toBe("");
    expect(r.warnings).toEqual([]);
  });

  it("on start: off, on, restore, a value in range, an option", async () => {
    const g = graph(
      [
        device(), tick(), fn("f"),
        node("w1", "thingstudio/ha_switch", { name: "Lamp", deviceClass: "none", onStart: "off" }),
        node("w2", "thingstudio/ha_switch", { name: "Lamp2", deviceClass: "none", onStart: "on" }),
        node("w3", "thingstudio/ha_switch", { name: "Lamp3", deviceClass: "none", onStart: "restore" }),
        node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 100, step: 1, unit: "", mode: "slider", onStart: "32" }),
        node("n2", "thingstudio/ha_number", { name: "Level2", min: 0, max: 1, step: 0.05, unit: "", mode: "slider", onStart: "0.5" }),
        node("l1", "thingstudio/ha_select", { name: "Mode", options: "off\non", onStart: "on" }),
        node("b1", "thingstudio/ha_binary_sensor", { name: "Door", deviceClass: "none", onStart: "on" }),
      ],
      [["tick", 0, "f", 0], ["f", 0, "w1", 0], ["f", 0, "n1", 0], ["f", 0, "l1", 0], ["f", 0, "b1", 0]],
    );
    const r = await checkFlow(g);
    expect(r.error).toBe("");
    expect(r.warnings).toEqual([]);
  });

  it("a function's value wired back into ha number and ha select", async () => {
    const g = graph(
      [device(), tick(), fn("f"), node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 100, step: 1, unit: "", mode: "slider" }),
        node("l1", "thingstudio/ha_select", { name: "Mode", options: "off\non" })],
      [["tick", 0, "f", 0], ["f", 0, "n1", 0], ["f", 0, "l1", 0]],
    );
    const r = await checkFlow(g);
    expect(r.error).toBe("");
    expect(r.warnings).toEqual([]);
  });

  it("a device with no entities warns, and still compiles", async () => {
    const r = await checkFlow(graph([device()]));
    expect(r.ok).toBe(true);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain("ha device has no entities");
  });
});

describe("the ha hooks refuse what the SPEC refuses", () => {
  const cases: [string, GraphNode[], string][] = [
    ["two ha device nodes", [device("dev"), device("dev2"), sensor()], "only one ha device node (this one has 2)"],
    ["a node id that can't go in a topic", [device(), sensor("temp sensor")], "node id 'temp sensor' can't be used in MQTT topics"],
    ["a node id over 32 characters", [device(), sensor("t".repeat(33))], "can't be used in MQTT topics"],
    ["a sensor with no name", [device(), sensor("temp", { name: "  " })], "ha sensor needs a name"],
    ["a temperature sensor in %", [device(), sensor("temp", { deviceClass: "temperature", unit: "%" })], "a temperature sensor's unit must be one of °C, °F, K"],
    ["a number with min not below max", [device(), node("n1", "thingstudio/ha_number", { name: "Level", min: 5, max: 5, step: 1, unit: "", mode: "slider" })], "ha number 'Level': min must be below max"],
    ["a number with step 0", [device(), node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 10, step: 0, unit: "", mode: "slider" })], "ha number 'Level': step must be above 0"],
    ["a select with no options", [device(), node("l1", "thingstudio/ha_select", { name: "Mode", options: "\n \n" })], "ha select 'Mode' needs at least one option"],
    ["a select listing an option twice", [device(), node("l1", "thingstudio/ha_select", { name: "Mode", options: "on\noff\non" })], "ha select 'Mode' lists 'on' twice"],
    ["a number on start outside min..max", [device(), node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 100, step: 1, unit: "", mode: "slider", onStart: "150" })], "ha number 'Level': on start '150' is outside min..max (0..100)"],
    ["a number on start that is not a number", [device(), node("n1", "thingstudio/ha_number", { name: "Level", min: 0, max: 100, step: 1, unit: "", mode: "slider", onStart: "high" })], "ha number 'Level': on start 'high' must be a number in min..max, or unknown or restore"],
    ["a select on start that is not one of the options", [device(), node("l1", "thingstudio/ha_select", { name: "Mode", options: "off\non", onStart: "maybe" })], "ha select 'Mode': on start 'maybe' is not one of the options ['off', 'on']"],
  ];

  for (const [name, nodes, message] of cases) {
    it(name, async () => {
      const r = await checkFlow(graph(nodes));
      expect(r.ok).toBe(false);
      expect(r.error).toContain(message);
    });
  }

  it("two nodes with the same id", async () => {
    await expect(compileWithHooks(graph([device(), sensor("temp"), sensor("temp", { name: "Other" })]), buildRegistry(), { target: BOARD }))
      .rejects.toThrow("duplicate node id temp");
  });

  it("every entity type needs an ha device in the flow", async () => {
    for (const entity of entityTypes()) {
      const r = await checkFlow(graph([entity]));
      expect(r.ok, entity.id).toBe(false);
      const name = entity.type.split("/")[1]!.replace(/_/g, " ");
      expect(r.error, entity.id).toContain(`${name} needs an ha device node in the flow`);
    }
  });
});

describe("credentials come from core's shared WiFi/MQTT derivation", () => {
  // ha device's hook used its own copy of this in ThingStudioExtras (written from the user guide, since a bundle
  // could not read core). In core the shared rule wins: one WiFi and one broker config, the port range checked, and
  // mqtt_usage.ts deciding deferToMqtt. The wording below is core's, not the bundle's.
  const noBroker = WIFI;

  it("needs the flow's WiFi config", async () => {
    const r = await checkFlow(graph([device()], [], [BROKER]));
    expect(r.error).toContain("needs a WiFi network");
  });

  it("refuses two WiFi configs", async () => {
    const other = { ...WIFI, id: "wifi2" };
    const r = await checkFlow(graph([device()], [], [WIFI, other, BROKER]));
    expect(r.error).toContain("this flow has 2 WiFi configs");
  });

  it("needs the flow's MQTT broker config", async () => {
    const r = await checkFlow(graph([device()], [], [noBroker]));
    expect(r.error).toContain("ha device needs an MQTT broker");
  });

  it("checks the broker's port", async () => {
    const broker = { ...BROKER, properties: { ...BROKER.properties, port: 70000 } };
    const r = await checkFlow(graph([device()], [], [WIFI, broker]));
    expect(r.error).toContain("invalid port");
  });

  it("refuses an unmanaged WiFi network: MQTT owns the connection", async () => {
    const wifi = { ...WIFI, properties: { ...WIFI.properties, security: "unmanaged" } };
    const r = await checkFlow(graph([device()], [], [wifi, BROKER]));
    expect(r.error).toContain("mqtt_as manages its own WiFi connection");
  });

  it("leaves WiFi to mqtt_as, because ha device holds the broker config", async () => {
    const hooks = await runCompileHooks(graph([device()]), buildRegistry(), testHookRunner, { target: BOARD });
    expect(hooks.results.get("dev")?.properties).toMatchObject({ deferToMqtt: true, broker: "test.broker.local", port: 1883 });
  });
});

describe("the discovery message's 4 KB limit (SPEC §8)", () => {
  it("40 long-named sensors are over it", async () => {
    const r = await checkFlow(graph([device(), ...manySensors(40)]));
    expect(r.ok).toBe(false);
    expect(r.error).toContain("over the 4 KB (4096 bytes) the board can build and send");
  });

  it("13 compile", async () => {
    const sensors = manySensors(13);
    const g = graph(
      [device(), tick(), fn("f"), ...sensors],
      [["tick", 0, "f", 0], ...sensors.map((s): [string, number, string, number] => ["f", 0, s.id, 0])],
    );
    const r = await checkFlow(g);
    expect(r.error).toBe("");
    expect(r.warnings).toEqual([]);
  });

  it("14 are refused, by count", async () => {
    const sensors = manySensors(14);
    const g = graph(
      [device(), tick(), fn("f"), ...sensors],
      [["tick", 0, "f", 0], ...sensors.map((s): [string, number, string, number] => ["f", 0, s.id, 0])],
    );
    const r = await checkFlow(g);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("bytes for 14 entities, over the 4 KB");
  });

  it("an entity with its own error is left out of the size check, and reports that error", async () => {
    const sensors = manySensors(13);
    const g = graph(
      [device(), tick(), fn("f"), ...sensors, sensor("bad", { name: "" })],
      [["tick", 0, "f", 0], ...sensors.map((s): [string, number, string, number] => ["f", 0, s.id, 0])],
    );
    const r = await checkFlow(g);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("ha sensor needs a name");
    expect(r.error).not.toContain("4 KB");
  });
});

describe("the hook runs the board's own discovery builder", () => {
  it("takes build_discovery and its constants out of the vendored ts_ha.py", () => {
    expect(TS_HA_DISCOVERY).toContain("def build_discovery(");
    expect(TS_HA_DISCOVERY).toContain("COMMANDABLE = ");
    expect(TS_HA_DISCOVERY).toContain("BUNDLE_VERSION = ");
    // The hook sandbox has no filesystem and no runtime module: what gets spliced in must not import either.
    expect(HA_COMMON.split("\n").filter((l) => l.startsWith("import "))).toEqual([]);
    expect(TS_HA_DISCOVERY.split("\n").filter((l) => l.startsWith("import "))).toEqual([]);
  });

  it("sizes a payload exactly as the board's json.dumps writes it", async () => {
    const source = `${HA_COMMON}
${TS_HA_DISCOVERY}

def compile(ctx, properties):
    import json
    payload = {'dev': {'ids': ['ts_00ff'], 'name': 'Température « salon » — 🌡', 'sw': '16.0.0'},
               'o': {'name': 'ThingStudio', 'sw': '0.1.0'}, 'esc': 'a"b\\\\c\\n\\t\\x01',
               'n': [0, -3, 2.5, 1e-07], 'flags': [True, False, None], 'nested': {'empty': {}, 'list': []}}
    return {'properties': {'sized': json_size(payload),
                           'written': len(json.dumps(payload, separators=(',', ':')).encode('utf-8'))}}
`;
    const result = (await runHookOnce({ wasmBytes, hookSource: source, context: { version: 1 }, properties: {} })) as {
      properties: { sized: number; written: number };
    };
    expect(result.properties.sized).toBe(result.properties.written);
  });
});

describe("the generated code", () => {
  it("compiles to bytecode with the editor's own mpy-cross", async () => {
    const g = graph(
      [device(), tick(), fn("f"), buttonInput(), ...entityTypes()],
      [
        ["tick", 0, "f", 0], ["f", 0, "s1", 0], ["f", 0, "b1", 0], ["f", 0, "w1", 0], ["f", 0, "n1", 0],
        ["btn", 0, "l1", 0],
      ],
    );
    const result = await compileWithHooks(g, buildRegistry(), { target: BOARD });
    // @ts-expect-error -- plain JS module from the vendored WASM build
    const mod = await import("../public/vendor/mpy-cross/mpy-cross.mjs");
    const wasmBinary = readFileSync(join(__dirname, "..", "public", "vendor", "mpy-cross", "mpy-cross.wasm"));
    const errors: string[] = [];
    const m = await mod.default({ wasmBinary, print: () => {}, printErr: (t: string) => errors.push(t) }) as {
      FS: { writeFile(path: string, data: string): void };
      callMain(args: string[]): number;
    };
    m.FS.writeFile("/in.py", result.source);
    expect(m.callMain(["-march=xtensawin", "-o", "/out.mpy", "/in.py"]), errors.join(" ")).toBe(0);
  }, 60_000);
});

describe("the example flows", () => {
  // Both board rigs and the starter, converted from the bundle's `ha/*` ids. checkFlowText is the CLI's own check
  // (parse, build, wire, compile, layout), so these also prove the files a user copies still compile.
  const flow = (rel: string): string => readFileSync(join(__dirname, "..", "..", rel), "utf8");
  const cases: [string, string, string][] = [
    ["test-flows/kitchen-sink-ha.flow.json", "board:kitchen-sink-c3", "the kitchen-sink rig"],
    ["test-flows/freenove-s3-ha.flow.json", "board:freenove-s3-4in", "the Freenove S3 rig"],
    ["tutorials/starter-ha.flow.json", "board:lolin-s2-mini", "the starter, on a LOLIN S2 Mini (its LED is GPIO 15)"],
    ["tutorials/starter-ha-pico-w.flow.json", "board:pico-w", "the Pico W starter"],
  ];

  for (const [rel, board, name] of cases) {
    it(`${name} compiles and lays out clean`, () => {
      const r = checkFlowText(flow(rel), { board, layout: true });
      expect(r.errors).toEqual([]);
      expect(r.warnings).toEqual([]);
    });
  }
});
