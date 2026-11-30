# Count boards reached from the server log — briefing

Date: 2026-11-30. From a ThingStudioMarketing session. Outstanding item: "Count boards reached, from the server
log" in `outstanding-items.md` (Launch MVP section).

## Why

The web counts stop before anything reaches a board. `mpy-cross.wasm` loads as soon as the editor starts
(`mpyReadyPromise` in `editor/src/app/main.ts`), so it means "editor started". `micropython-wasi.wasm` is the
compile-hook interpreter, loaded only when the canvas holds a node with a compile hook (MQTT, HTTP in, WiFi
status, change, ADC, BLE, display and others). There is no simulator; the GoatCounter site was labelled wrongly.
Marketing wants a count of boards that got firmware or the runtime, to tell whether the first ten minutes work.

Rule (Mike, 2026-11-30): a request the page needs is fine to count; a request made only so it can be counted is
telemetry and is not allowed. Both parts below are requests the page needs anyway.

## Part 1 — firmware installs (ops only, no code)

- The Set up a board page (`/setup`, `editor/src/install/main.ts` `fetchImage`) fetches every image, stock
  MicroPython and ThingStudio's own, from `/firmware/<sha256>.bin` or `.uf2` with `cache: "no-cache"`. Images
  are emitted by the firmware plugin in `editor/vite.config.ts` (~line 137).
- Caddy (`packaging/demo-server/Caddyfile`) sends `Cache-Control: no-cache` for everything outside `/assets/`,
  so a repeat download from the same browser is a 304.
- The `goatcounter-import` systemd unit on the web container counts three paths today: `/`,
  `/vendor/mpy-cross/mpy-cross.wasm`, `/vendor/micropython-wasi/micropython-wasi.wasm`, GETs only, no redirects
  or errors. Its config is on the server, not in this repo. Add `/firmware/*` (if the filter takes globs;
  otherwise one entry per image, regenerated per release). Decide whether 304s count, and apply the same answer
  to the existing paths.
- Done when: a firmware install from web.thingstudio.net/setup shows in demo-stats.minus1.com under its
  `/firmware/...` path.

## Part 2 — runtime installs (code)

- Today both browser installs read the runtime from `virtual:runtime-sources`, built into the bundle by the
  `runtimeSources()` plugin in `editor/vite.config.ts` (~line 150). Call sites: `editor/src/install/runtime.ts`
  (lines ~48 and ~122), used by the install page and by `installRuntimeInBrowser()` in `main.ts` (~line 3099).
  The server never sees an install.
- The installed editor already fetches the same data from the backend: `/api/runtime-sources`
  (`backend/src/thingstudio_backend/app.py` ~line 96).
- Change, online build only: emit the same JSON as a static file outside `/assets/` (suggested
  `/runtime/runtime-sources.json`, or a sha-named file like the firmware images), and have `runtime.ts` fetch it
  with `cache: "no-cache"` when an install starts. Keep the error path plain: a failed fetch names itself and
  the install stops, as `fetchImage` does.
- Keep `virtual:runtime-sources` only if something else still needs it at build time; otherwise remove it and
  its declaration in `editor/src/vite-env.d.ts`.
- Check the page's CSP (`packaging/demo-server/add_meta_csp.py`) allows the fetch (same origin, so it should).
- Then add the runtime path to the import (Part 1).
- Interfaces: read `interfaces/AGENTS.md` and `interfaces/runtime-api/` first. This change moves where the
  editor gets the runtime files, not their content or the protocol; if anything in a spec would change, stop and
  ask Mike.
- Tests: `editor/test/runtime-precompile.test.ts` and `runtime-api-conformance.test.ts` touch this area.
- Done when: an Install runtime from the online editor or /setup makes one GET for the runtime file, the
  install still works on a real board (Pico W and an ESP32-C3 at least), and the path shows in GoatCounter.

## Afterwards

- ThingStudioMarketing: update `marketing-plan.md` section 11 (the firmware and runtime counts) and
  `tools/create-config.sh`, whose site description still says "simulator loaded".

## Environment

- Commands for Mike run in zsh on his Mac: no comments in command blocks.
- From the agent sandbox: no `npm ci`/`npm install`, `vite build`, `vite dev`, `vitest`/`npm test` or `make`
  against the live mount (Linux binaries break Mike's `node_modules`). Hand Mike the commands, or copy the
  project without `node_modules` into the cloud workspace and run `npm ci` there.
- No `git add`/`git commit` from the sandbox; hand Mike the commands, starting with `rm -f .git/index.lock`.
- The server-side import config is not in the repo: Part 1 needs Mike or a session with access to the web
  container.
