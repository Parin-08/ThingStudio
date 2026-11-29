// SPDX-License-Identifier: Apache-2.0
// editor/test/node-ha-python.test.ts
//
// Each ha package's board Python, run for real under CPython against the vendored ts_ha and pymock's ts_mqtt/ts_wifi/
// mqtt_as (the same harness node-mqtt-publish.test.ts uses), not merely compiled. Ported from ThingStudioExtras'
// mqtt_test.py's ha_device_node and entity_nodes_pass_start, which node-ha.test.ts's compile-only checks do not
// replace.
//
// Why they matter: entity_nodes_pass_start is the regression test for a bug the hardware pass found -- the binary
// sensor's node Python didn't hand its on-start value to ts_ha.register, so the value was never stored and the
// entity came up unknown. A compile check cannot see that: the code compiles and then does the wrong thing.

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { python as devicePython } from "../src/node-library/core-packages/ha-device.js";
import { python as sensorPython } from "../src/node-library/core-packages/ha-sensor.js";
import { python as binarySensorPython } from "../src/node-library/core-packages/ha-binary-sensor.js";
import { python as switchPython } from "../src/node-library/core-packages/ha-switch.js";
import { python as numberPython } from "../src/node-library/core-packages/ha-number.js";
import { python as selectPython } from "../src/node-library/core-packages/ha-select.js";
import { python as buttonPython } from "../src/node-library/core-packages/ha-button.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PYMOCK = join(__dirname, "fixtures", "pymock");
const VENDOR = join(__dirname, "..", "..", "device-runtime", "src", "vendor", "thingstudio_ha");
const CHIP = "c0ffee";
const BASE = `thingstudio/${CHIP}`;

/**
 * Runs one package's Python the way the flow does: its module-level setup executes with `properties` in scope, with
 * the real ts_ha on the path and pymock standing in for the board. `after` is appended to the script and prints a
 * `FACTS <json>` line the test reads back.
 */
function runPackage(python: string, properties: Record<string, unknown>, after: string): Record<string, unknown> {
  const script = `import asyncio, json
import network, mqtt_as, runtime, ts_ha, ts_wifi
ts_ha.chip_id = lambda: ${JSON.stringify(CHIP)}
network.hostname = lambda: "c3-kitchen"
properties = json.loads(${JSON.stringify(JSON.stringify(properties))})
_g = {"properties": properties, "__name__": "pkg"}
exec(${JSON.stringify(python)}, _g)
${after}
`;
  const dir = mkdtempSync(join(tmpdir(), "thingstudio-ha-"));
  const path = join(dir, "_ha.py");
  writeFileSync(path, script);
  const output = execFileSync("python3", [path], {
    // ts_ha keeps its record of announced entities in a relative ha_entities.json: run from the temp folder, so a
    // test run leaves it there and not in the repository.
    cwd: dir,
    env: { ...process.env, PYTHONPATH: `${PYMOCK}:${VENDOR}` },
    encoding: "utf8",
    cwd: dir,
    timeout: 20_000,
  });
  const line = output.split("\n").find((l) => l.startsWith("FACTS "));
  if (!line) throw new Error(`no FACTS line from the package; output:\n${output}`);
  return JSON.parse(line.slice("FACTS ".length)) as Record<string, unknown>;
}

describe("each entity package hands its on-start value to ts_ha", () => {
  // The hook's own result for each node, as node-ha.test.ts checks it; here it is only the input to the node Python.
  // `start` is what the hook resolved: a flow value, or null for unknown.
  const cases: [string, string, unknown, Record<string, unknown>][] = [
    ["ha_binary_sensor", binarySensorPython, false, { p: "binary_sensor", name: "Button" }],
    ["ha_switch", switchPython, true, { p: "switch", name: "LED" }],
    ["ha_number", numberPython, 32, { p: "number", name: "Brightness", min: 0, max: 255, step: 1, mode: "slider" }],
    ["ha_select", selectPython, "on", { p: "select", name: "Mode", ops: ["off", "on"] }],
    ["ha_button", buttonPython, null, { p: "button", name: "Hello" }],
    ["ha_sensor", sensorPython, null, { p: "sensor", name: "Knob" }],
  ];

  for (const [name, python, start, component] of cases) {
    it(`${name} stores ${JSON.stringify(start)} as its start value`, () => {
      const id = "n1";
      const facts = runPackage(
        python,
        { nodeId: id, component, start, echo: false, name: component.name },
        `print("FACTS " + json.dumps({"start": ts_ha.start_value(${JSON.stringify(id)}),
                                      "component": ts_ha._components[${JSON.stringify(id)}]}))`,
      );
      expect(facts.start).toEqual(start);
      expect(facts.component).toEqual(component);
    });
  }

  it("switch, number and select take echo from whether the input is wired", () => {
    for (const python of [switchPython, numberPython, selectPython]) {
      const facts = runPackage(
        python,
        { nodeId: "w1", component: { p: "switch", name: "Lamp" }, start: null, echo: true, name: "Lamp" },
        `print("FACTS " + json.dumps({"starts": dict(ts_ha._starts)}))`,
      );
      expect(facts.starts).toEqual({ w1: null });
    }
  });
});

describe("ha device's node Python", () => {
  const properties = {
    ssid: "home",
    wifiPassword: "pw",
    security: "password",
    deferToMqtt: true,
    broker: "broker.lan",
    port: 1883,
    username: "",
    brokerPassword: "",
    nodeId: "dev",
    deviceName: "",
    area: "Kitchen",
    prefix: "homeassistant",
    board: { boardName: "ESP32-C3 SuperMini" },
  };

  const factsFor = (props: Record<string, unknown>, deviceName = ""): Record<string, unknown> =>
    runPackage(
      devicePython,
      { ...props, deviceName },
      `client = _g["_client"]
asyncio.run(client.ensure_connected("dev"))
discovery = [p for p in mqtt_as.PUBLISHED if p["topic"].endswith("/config")][0]
online = [p for p in mqtt_as.PUBLISHED if p["topic"].endswith("/availability")][0]
print("FACTS " + json.dumps({"wifi": ts_wifi._settings,
                             "will": [client.will[0], client.will[1].decode(), client.will[2], client.will[3]],
                             "dev": json.loads(discovery["payload"])["dev"],
                             "prefix": ts_ha._device.prefix, "node_id": ts_ha._device.node_id,
                             "online": dict(online, payload=online["payload"].decode())}))`,
    );

  it("joins WiFi with the hook's four values, and the client's will says offline", () => {
    const facts = factsFor(properties);
    expect(facts.wifi).toEqual(["home", "pw", "password", true]);
    expect(facts.will).toEqual([`${BASE}/availability`, "offline", true, 1]);
    // ts_mqtt hands the will to mqtt_as as bytes; the client keeps what it set.
    expect(facts.prefix).toBe("homeassistant");
    expect(facts.node_id).toBe("dev");
  });

  it("names the device by the board's hostname when unnamed, with the model and no runtime version", () => {
    const facts = factsFor(properties);
    expect(facts.dev).toEqual({
      ids: [`ts_${CHIP}`],
      name: "c3-kitchen",
      mf: "ThingStudio",
      mdl: "ESP32-C3 SuperMini",
      sa: "Kitchen",
    });
  });

  it("uses the device name when one is given", () => {
    const facts = factsFor(properties, "Kitchen board");
    expect((facts.dev as Record<string, unknown>).name).toBe("Kitchen board");
  });

  it("announces itself online before the discovery message", () => {
    const facts = factsFor(properties);
    expect(facts.online).toMatchObject({ topic: `${BASE}/availability`, payload: "online", retain: true, qos: 1 });
  });
});
