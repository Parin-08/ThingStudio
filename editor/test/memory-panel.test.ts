// SPDX-License-Identifier: Apache-2.0
// editor/test/memory-panel.test.ts
//
// The Board memory panel's rows (memory-panel.ts): only what the board reports, coloured only where there is
// evidence for a threshold, and boards other than ESP32 get just the MicroPython rows.

import { describe, expect, it } from "vitest";
import { LOW_RAM_BLOCK_BYTES, RAM_BLOCK_CAP_BYTES, memoryRows } from "../src/app/memory-panel.js";

const none = { freeIdfHeapBytes: null, largestIdfHeapBlockBytes: null, largestRamBlockBytes: null };

describe("memoryRows", () => {
  it("shows only MicroPython's free total for an older runtime off ESP32", () => {
    expect(memoryRows({ freeRamBytes: 120_000, ...none }).map((r) => r.label)).toEqual(["RAM free"]);
  });

  it("gives an RP2040 or STM32 board the two MicroPython rows and no ESP-IDF rows", () => {
    const rows = memoryRows({ freeRamBytes: 150_000, ...none, largestRamBlockBytes: 90_112 });
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ["RAM free", "146 KB"],
      ["RAM largest block", "88 KB"],
    ]);
  });

  it("adds the ESP-IDF pair on ESP32-family boards", () => {
    const rows = memoryRows({ freeRamBytes: 81_296, freeIdfHeapBytes: 70_928, largestIdfHeapBlockBytes: 53_248, largestRamBlockBytes: 30_720 });
    expect(rows.map((r) => r.label)).toEqual(["RAM free", "RAM largest block", "ESP-IDF free", "ESP-IDF largest block"]);
    expect(rows.every((r) => !r.low)).toBe(true);
  });

  it("marks a largest block too small for a deploy piece, and low ESP-IDF memory", () => {
    const rows = memoryRows({ freeRamBytes: 47_560, freeIdfHeapBytes: 29_000, largestIdfHeapBlockBytes: 20_000, largestRamBlockBytes: LOW_RAM_BLOCK_BYTES - 16 });
    expect(rows.filter((r) => r.low).map((r) => r.label)).toEqual(["RAM largest block", "ESP-IDF free"]);
    expect(rows.find((r) => r.label === "RAM free")!.low).toBe(false); // no threshold for the total
  });

  it("shows a block at the board's measuring cap as at least the cap", () => {
    const rows = memoryRows({ freeRamBytes: 8_000_000, ...none, largestRamBlockBytes: RAM_BLOCK_CAP_BYTES });
    expect(rows[1]!.value).toBe("≥ 256 KB");
  });
});
