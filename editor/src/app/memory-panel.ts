// SPDX-License-Identifier: Apache-2.0
// editor/src/app/memory-panel.ts
//
// The sidebar's Board memory panel (Mike, 2026-11-29: free memory and largest block "are so important that the
// right pane should have a dedicated readout for them so they don't get lost in console chatter"). main.ts owns
// the DOM; this decides the rows. Only what the board reports is shown: every port has the two MicroPython rows
// (largest block from runtime 15.3.0), ESP32-family boards add the ESP-IDF pair, and nothing is invented for a
// board that doesn't send a figure.
//
// Colour only where there is evidence for a line: the MicroPython largest block (a 5 KB deploy or library piece
// arrives as a line of about 7 KB, and a CYD refused one with 47 KB free, 2026-11-29) and ESP-IDF free (WiFi
// fails to start below LOW_IDF_HEAP_BYTES, memory-advice.ts). Total free has no threshold: what's enough depends
// on the flow.

import { LOW_IDF_HEAP_BYTES } from "./memory-advice.js";
import type { MemoryFigures } from "./memory-report.js";

/** Below this the board can't take a deploy or library piece in one block (a 5 KB piece is a ~7 KB line). */
export const LOW_RAM_BLOCK_BYTES = 12_288;
/** The board stops measuring the largest block here (SPEC §5): a value at the cap means "at least". */
export const RAM_BLOCK_CAP_BYTES = 262_144;

export interface MemoryRow {
  readonly label: string;
  readonly value: string;
  readonly low: boolean;
  /** Tooltip: what the figure is and, when low, what it means. */
  readonly title: string;
}

function kb(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`;
}

export function memoryRows(m: MemoryFigures): MemoryRow[] {
  const rows: MemoryRow[] = [
    {
      label: "RAM free",
      value: kb(m.freeRamBytes),
      low: false,
      title: "MicroPython heap, total free. Split into pieces, it can be plenty and still not fit a flow: see largest block.",
    },
  ];
  if (m.largestRamBlockBytes !== null) {
    const capped = m.largestRamBlockBytes >= RAM_BLOCK_CAP_BYTES;
    const low = m.largestRamBlockBytes < LOW_RAM_BLOCK_BYTES;
    rows.push({
      label: "RAM largest block",
      value: capped ? `≥ ${kb(RAM_BLOCK_CAP_BYTES)}` : kb(m.largestRamBlockBytes),
      low,
      title: low
        ? "Too small for a deploy or library piece (about 7 KB in one block). Remove the flow or power cycle the board, then deploy."
        : "The biggest single allocation the MicroPython heap can make: what decides whether a flow, a library or a framebuffer fits.",
    });
  }
  if (m.freeIdfHeapBytes !== null) {
    const low = m.freeIdfHeapBytes < LOW_IDF_HEAP_BYTES;
    rows.push({
      label: "ESP-IDF free",
      value: kb(m.freeIdfHeapBytes),
      low,
      title: low
        ? "Low: WiFi may not start. A power cycle frees it."
        : "ESP-IDF's own heap, outside MicroPython's: WiFi, Bluetooth and TLS allocate here.",
    });
    if (m.largestIdfHeapBlockBytes !== null) {
      rows.push({
        label: "ESP-IDF largest block",
        value: kb(m.largestIdfHeapBlockBytes),
        low: false,
        title: "The biggest single allocation ESP-IDF's heap can make: a WiFi join needs contiguous buffers.",
      });
    }
  }
  return rows;
}

/** "after deploy, 11:21:52": what the figures were last read for, and when. */
export function memoryStamp(source: "connect" | "deploy" | "refresh", at: Date): string {
  const when = at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const what = source === "deploy" ? "after deploy" : source === "refresh" ? "refreshed" : "board status";
  return `${what}, ${when}`;
}
