# Home Assistant into core — briefing

**Status: decided, brief for the work, 2026-11-29. Nothing built yet.** Decision recorded in
`decisions/home-assistant.md`. **Sequencing open:** `node-parity-close-out-scoping.md` (2026-11-29) proposes
making core packages files with a shared hook library first; HA would then go in as a folder and parts of §1, §3
and §4 change shape (its §5). Mike decides the order (its Q1). Mike, 2026-11-29: "HomeAssistant integration should
be part of core for the moment, so include the nodes in the standard build and fold in the docs and anything else
that needs to be done." He picked **option B**: the seven HA nodes become TypeScript **core packages** and `ts_ha`
becomes a built-in device library, rather than shipping the custom-node bundle in a built-in search folder
(option A, which would have changed node-descriptor SPEC §3.1 and library-format SPEC §1; not chosen).

This supersedes the 2026-11-25 decision that HA nodes live in ThingStudioExtras as optional custom nodes. **The
Extras bundle stays where it is, frozen** (Mike, 2026-11-29): not developed further and not removed, kept as the
custom-node version for when it's needed and for the Web custom-nodes work (`web-custom-nodes-scoping.md`). So
"move" in this brief means **copy**: the core work takes copies of the Extras files and leaves Extras alone. The
AGENTS.md section "ThingStudioExtras is a user of ThingStudio" stays in force for Extras.

Read first: `AGENTS.md` (in particular "Interface specs", "Device-runtime version bump discipline", "Node format
parity", "Authored flows read left to right", the docs rules), `CLAUDE.md` (the sandbox's npm and git rules), then
this page. The HA work's own history is in Extras at `home-assistant/docs/working-notes/` (start with
`continuation-briefing.md`, 2026-11-27/28); it moves into this repo as part of the work (§9).

## 1. Why B is smaller than it looks

Core packages already carry their compile hooks as **Python source in a TS string**, run in the same MicroPython
WASI sandbox as a custom node's `.compile.py` (`node-library/core-packages/mqtt-publish.ts`: `descriptor`,
`compileHook`, `python`). So the port is mostly moving text:

- `<name>.node.json` → the `descriptor` object (the custom schema is a strict subset of `NodeDescriptor`).
- `hooks/<name>.py` (+ `hooks/common.py`) → the `compileHook` string, composed from shared constants the way
  `core-packages/compile-hooks.ts` composes `WIFI_DERIVATION`/`MQTT_DERIVATION`. This replaces
  `tools/build-hooks.py` and its generated `*.compile.py` files.
- `<name>.node.py` → the `python` string.
- `lib/ts_ha.py` → a vendored library in `device-runtime/src/vendor/`, listed in `runtime_manifest.py`
  `DEPENDENCIES`, installed by Deploy like `ts_mqtt`.

Registering a core package touches four places (checked against `ntp`): its `core-packages/<name>.ts`,
`node-library/registry.ts`, `app/rete/nodes.ts`, and its test.

## 2. Where the HA work stands (from Extras, 2026-11-28)

- Seven nodes: `ha device`, `ha sensor`, `ha binary sensor`, `ha switch`, `ha number`, `ha select`, `ha button`.
  SPEC v1.2 (frozen; changes need Mike's permission): HA MQTT device-based discovery, availability, on start
  (`unknown`/value/`restore`), `msg.topic` = entity name, 4 KB discovery limit checked at compile time.
- Tests at ThingStudio v0.14.0 (`416f886f`): compile 33 cases, vectors 48 checks, mqtt 48 checks, the last two under
  both MicroPython (unix port) and CPython. `docs/check-docs.py` clean.
- Hardware pass (plan 1.9) partly done on the kitchen-sink C3 with the v0.14.0 custom image: all entities working
  both ways, unplug gives unavailable, heap figures recorded. Still to do: start/restore values after redeploy and
  reboot; the Freenove S3 example; `starter-ha` on a fresh board; HA and broker restarts; rename; delete a node;
  the Phase 2 newcomer checks. These now happen against the core build (§11, step 9).
- Open core requests from Extras that this work answers or changes: #25 (runtime version for nodes: `dev.sw` is left
  out of discovery), #26 (`--describe` ignores custom nodes: moot for HA once they're core), "HA bundle pointer"
  (obsolete), "function into typed inputs" (still Mike's to file; unrelated to the move).

## 3. What moves where

Copied, not moved (Extras keeps its frozen bundle). Paths on the left are under
`ThingStudioExtras/home-assistant/`.

| From | To | Notes |
|---|---|---|
| `home-assistant/ha_*.node.json` + `.node.py` | `editor/src/node-library/core-packages/ha-*.ts` | one file per node; `descriptor`, `compileHook`, `python` |
| `hooks/common.py`, `hooks/ha_device.py` | `core-packages/ha-shared.ts` (constants) | shared hook Python, like `compile-hooks.ts` |
| `home-assistant/*.compile.py`, `tools/build-hooks.py` | deleted | generated; replaced by TS string composition |
| `home-assistant/lib/ts_ha.py` | `device-runtime/src/vendor/thingstudio_ha/ts_ha.py` | + `DEPENDENCIES` entry |
| `docs/SPEC.md`, `docs/vectors/` | `interfaces/home-assistant/` (proposed; decision D1) | + row in `interfaces/README.md` |
| `test/compile_test.py` | `editor/test/node-ha.test.ts` (vitest) | real compiler + real WASI runner, as `node-ntp.test.ts` |
| `test/vectors_test.py`, `test/mqtt_test.py`, `test/doubles/` | `device-runtime/test/test_ts_ha.py` (+ doubles) | MicroPython unix suite, as `test_ts_ble.py` |
| `test/setup.sh`, `THINGSTUDIO_VERSION`, `test/MICROPYTHON_VERSION` | deleted | core tests run against the repo itself |
| `tools/ha-probe.py`, `tools/ha-cleanup.py`, `tools/requirements.txt` | `tools/home-assistant/` | paho-mqtt hash-pinned: add to `docs/third-party-licenses.md` |
| `home-assistant/README.md` | `docs/user-guide/home-assistant.md` | rewritten for core (§7) |
| `home-assistant/docs/ha-*.md` | `docs/user-guide/nodes/ha-*.md` | names already match `describe.ts`'s `nodes/<kind>.md` rule |
| `docs/how-it-works.md` | `docs/working-notes/home-assistant/` (history) | it explains a custom bundle, which this no longer is (§7) |
| `home-assistant/examples/starter-ha.flow.json` | `tutorials/` | the flow users copy; index it in `tutorials/README.md` |
| `examples/kitchen-sink-ha`, `freenove-s3-ha` | `test-flows/` | board rigs for the hardware pass |
| `docs/working-notes/*` | `docs/working-notes/home-assistant/` | history, unchanged |

Extras keeps `home-assistant/` unchanged. Its READMEs say it's frozen and point to core; its HA rows in
`docs/core-requests/` are marked superseded by the move into core.

## 4. Node design

**Type ids.** Built-in namespace: `thingstudio/ha_device`, `thingstudio/ha_sensor`, `thingstudio/ha_binary_sensor`,
`thingstudio/ha_switch`, `thingstudio/ha_number`, `thingstudio/ha_select`, `thingstudio/ha_button`. `paletteId` and
`kind` = the part after the slash. `label`s stay as today (`ha device` …). House rule: no compatibility shim for the
old `ha/*` ids; convert the three example flows (and Mike's own saved flows, by hand or a one-off sed he runs).

**HA continuity.** Nothing on the wire carries a node type: the device id is the chip id, entity unique ids are
chip id + node id (SPEC §1). A converted flow that keeps its node ids keeps its HA entities, and the board's
`ha_entities.json` record still matches. Say so in the user page's upgrade note.

**Palette group.** `group: "home assistant"`. `palette.ts` has `DEFAULT_NODE_GROUPS = ["general", "network",
"hardware", "GUI"]`; check where a built-in group outside that list sorts (custom nodes used this group, so it
renders). Decision D5 if it should be added to the list and where. Keep the bundle's colours and icons.

**Compile hooks.**

- Entity hooks: `HA_COMMON` (today's `hooks/common.py`) + a two-line `compile()` calling `entity_compile`. The hook
  checks `ctx['flow']['nodes']` for `ha/device`; update every type string in `common.py` (`ha/device`,
  `COMMAND_TYPES`, `label()`'s `node_type[3:]` slicing) to the new ids. Search `common.py` and `ha_device.py` for
  `'ha/'` and `[3:]`; there are several.
- `ha device`'s WiFi/broker derivation: replace its own copy (written from the user guide because Extras couldn't
  read core) with core's `MQTT_DERIVATION`/`_ts_mqtt(ctx, properties, 'ha_device')`. Differences to reconcile, not
  paper over: core validates the port range and uses `_ts_uses_mqtt` (`mqtt-usage.ts`) for `deferToMqtt`; the HA
  hook allowed exactly one config and has its own error wording. Core's rules win; adjust the compile tests'
  expected messages in the same change.
- `#@include-lib ts_ha.py BUNDLE_VERSION COMMANDABLE build_discovery`: the size check runs the board's own
  `build_discovery`. Keep one source of truth. Options: (a) import the vendored `ts_ha.py` with `?raw` and splice the
  named definitions in at module load (vite builds both the editor and `dist-cli` with `?raw` support; check
  `editor/test/module-boundaries.test.ts`, which constrains `?raw` imports today, and widen it only with a reason);
  (b) a small generator writing a TS module from `ts_ha.py`, with a test that fails when it's stale (the
  `tools/build_fonts.py` pattern). Prefer (a) if the boundary test can name the one allowed path cleanly.
- `mqtt-usage.ts`'s comment cites "a Home Assistant node" as a custom node with a broker configRef. The rule itself
  doesn't change (`ha device` holds the broker configRef); fix the comment.

**Python.** The node files port as they are, apart from the type ids. `ha_device.node.py` imports `network`,
`ts_ha`, `ts_mqtt`, `ts_wifi`; entities import only `ts_ha`.

**`ts_ha` as a built-in library.** `DEPENDENCIES` entry `{"name": "ts_ha", "files": [("thingstudio_ha/ts_ha.py",
"ts_ha.py")], "requires": [...]}`. `ts_ha` imports `json` and `runtime` and is handed the `ts_mqtt` client by
`configure_device`; decide whether `requires` names `ts_mqtt` (it never imports it today, so probably not). A
user library or bundle offering `ts_ha` is then refused as shadowing a built-in (library-format SPEC §4): which is
what Mike's own `~/.thingstudio/custom-nodes/home-assistant/` copy will hit (§10).

**Versions in discovery (decision D2, a SPEC change).** `o.sw` is `BUNDLE_VERSION` ("0.1.0"), "the HA bundle's
version". There's no bundle any more. Proposal: `o.sw` = the ThingStudio release, `dev.sw` = the device runtime
version (SPEC §4 already allows it; it was left out only for want of #25). In core, `ha_device` can read the
runtime version in a way core owns: either the codegen passes `_RUNTIME_VERSION`'s value as a property, or a
`runtime.version` in the runtime API (an interface change: Mike's permission). Both SPEC §4 lines change: ask
Mike before writing them, with the wording.

## 5. Runtime version and firmware images

- **Bump.** AGENTS.md's rule: could an editor with this change produce a flow an old board fails to run? Deploy
  pushes `ts_ha` like any library, so an old runtime may well run it; but the precedent is 10.0.0 ("new
  adc/encoder/neopixel nodes (vendored flow deps) -- codegen-visible, so major"). Evaluate honestly in the change;
  expect `major` → 16.0.0, `_RUNTIME_VERSION` and `EDITOR_TARGET_VERSION` together, in one commit, with the
  history comment.
- **Custom images.** `firmware/stage.py` freezes every `DEPENDENCIES` entry into every target's image, so `ts_ha`
  is frozen on the next image build: the memory win the C3 needs (the HA README tells C3/C5/classic users to pick
  the custom image). A runtime bump means new images anyway: rebuild, `record-tested.sh`, re-sign `builds.json`,
  publish (`firmware/README.md`). That's Mike's hardware and keys; the session prepares and hands him the commands.

## 6. ThingStudio Web

As core packages, the HA nodes are in Web's palette too, and their hooks run in the browser's WASI sandbox. Check
that a WiFi + MQTT flow compiles and deploys from Web (WebSerial), then drop the README's "ThingStudio Web won't
do". If Web can't deploy MQTT flows for some other reason, say that in the user page instead. Whether the online
demo's Examples menu gets the starter (`app/demo-examples.ts`) is Mike's call (D6).

## 7. Docs

All under the docs style guide (`docs/working-notes/docs-style-guide.md`), `python3 tools/docs_lint.py` before
committing, and AGENTS.md's "Read the user manual before the code".

- **`docs/user-guide/home-assistant.md`** (new), from the bundle README: what it does, what you need, setting up
  MQTT in Home Assistant, the starter walkthrough, showing a value from the start (on start, restore), wiring back,
  removing a board from HA, limits (4 KB discovery, one `ha device` per flow, node ids in topics). Delete the
  install section (copying into `custom-nodes/`, Reload custom nodes) and the "App v0.14.0 or later" / "Web won't
  do" lines (§6). Add an upgrade note for anyone who ran the Extras bundle: delete
  `~/.thingstudio/custom-nodes/home-assistant/`, convert old flows' `ha/*` types; entities survive (§4).
- **Node pages** `docs/user-guide/nodes/ha-*.md`, matched to the core node-page template (compare
  `nodes/mqtt-publish.md`, `docs/node-conventions.md`). Links to the bundle README become links to
  `home-assistant.md`.
- **`mkdocs.yml`**: the HA page under the user guide, and a "Home Assistant" group in the Node reference.
- **`nodes/index.md`**: a Home Assistant section. **`nodes-catalog.md`** is generated: regenerate with
  `--describe-all --markdown` (a test fails on hand edits).
- **`custom-nodes.md`**: its "Bundles" example uses a `home-assistant/` layout. Rename the example to something
  that isn't a core feature, so readers don't go looking for a bundle that doesn't exist.
- **FAQ/debugging** (AGENTS.md "Watch for troubleshooting"): "Entities show unknown after a deploy" (by design until
  the flow reports); "Compile error: discovery message over 4 KB"; "ha device refused / ts_ha refused as a built-in
  name" (an old bundle copy left in `custom-nodes/`); the C3's power cycle between deploys if it still applies.
- **`docs-llms.test.ts`** and the AI-authoring guide (`docs/user-guide/ai-authoring.md`): check whether the node
  list or examples table needs the HA nodes and the starter.
- `how-it-works.md` (authoring a node set, HA as the example) is no longer true of HA. Keep it as history under
  `docs/working-notes/home-assistant/`; if Mike wants a worked custom-node example in the guide, that's a separate
  piece built on a node set that is still custom.
- Places for Mike's own voice: the intro to `home-assistant.md` is a candidate. Write it neutral, list it in the
  style guide, flag it in the summary.

## 8. Tests

- **Compile** (`editor/test/node-ha.test.ts`): port all 33 cases of `compile_test.py`, through the real compiler
  and the real WASI hook runner (`compile-with-hooks.ts`, `runCompileHooksSync`, as `node-ntp.test.ts` does). The
  cases' expected messages change where §4's derivation swap changes wording. Include the three converted
  example flows compiling clean.
- **Vectors and MQTT side** (`device-runtime/test/test_ts_ha.py`): `vectors_test.py`'s 48 checks against
  `interfaces/home-assistant/vectors/`, `mqtt_test.py`'s 48 against the node files' Python and `ts_ha`. Decide per
  double: the real `ts_wifi`/`ts_mqtt` with `device-runtime/test`'s existing mocks where they exist, the Extras
  doubles where the real client needs a network. The `ha device` hook's JSON-size check against the board's own
  `json.dumps` (SPEC §8) needs the hook source: extract it from the TS module in the test, or keep that check in
  vitest with MicroPython WASI running both sides.
- **Registry-driven tests** that iterate over every node (descriptor schema, layout, describe, every node has a
  page) will pick up the seven new ones: expect failures to fix, not to suppress.
- `editor/test/flow-layout.test.ts` walks `tutorials/` and `test-flows/`: the converted examples must pass.
- `test/hil/` if any rig covers MQTT: consider an HA smoke case later; not part of this change.
- `definitions.test.ts` and similar fixed lists: check none name every package explicitly.

## 9. Working notes and project rules

- `docs/working-notes/home-assistant/`: Extras' scoping, plan, phase briefings, continuation briefing, unchanged,
  with a one-line header on each: "Copied from ThingStudioExtras 2026-11-29; paths in it are Extras paths."
- `decisions/home-assistant.md` and its `decisions.md` line exist (2026-11-29: the frame, Extras, core option B,
  Extras frozen). Add D1–D6 to it as Mike settles them.
- AGENTS.md "ThingStudioExtras is a user of ThingStudio": drop "Home Assistant first" from its description.
- `outstanding-items.md`: the HA hardware pass (§2) as open work; #25's resolution if D2 settles it; close #26's HA
  angle.
- `docs/third-party-licenses.md`: paho-mqtt 2.2.0 (tools only), with its licence from the package metadata.
- Memory/Project docs: the Project's `claude/home-assistant-*` briefings stay as history.

## 10. Mike's machine

- His installed copy, `~/.thingstudio/custom-nodes/home-assistant/`, should come out of `custom-nodes/` once he
  runs a build with the core nodes (the frozen original stays in Extras): its `lib/ts_ha` is then refused as a
  built-in name, which skips the bundle with a console line (correct, but noisy).
- His saved HA flows: types `ha/*` → `thingstudio/ha_*`. Paste-ready command for him once the ids are final, for
  example over `~/.thingstudio/flows/` (no comments in the block; he runs zsh).
- His C3 and Freenove need the new runtime (16.0.0 if bumped) or the rebuilt custom image.

## 11. Order of work

Major feature: branch `home-assistant-core` (AGENTS.md "Commits"). A cloud session builds it in its own clone and
pushes; Mike tests in a `git worktree`; his Mac checkout stays on `main`.

1. Branch. Copy the Extras files into place per §3 (`ts_ha.py`, SPEC + vectors, tools, docs, examples, working
   notes) with no behaviour change yet.
2. `ts_ha` into `DEPENDENCIES`; device-runtime suite (`test_ts_ha.py`: vectors + mqtt) green under MicroPython.
3. The seven core packages, shared hook constants, registry + `nodes.ts`; `node-ha.test.ts` green. Then the
   derivation swap (§4) as its own commit, with the changed expectations.
4. Examples converted and relaid out (`thingstudio-compile --relayout`, then `--layout --strict`).
5. Docs (§7), `docs_lint.py`, catalog regenerated, mkdocs builds.
6. Runtime bump evaluated (§5) and done if due; `decideDeploy` tests.
7. Full test runs (§12). Decisions note, AGENTS.md line, outstanding items.
8. Hand Mike: merge, his `custom-nodes` cleanup and flow conversion, custom image rebuild.
9. The rest of the hardware pass (§2) on the C3, the Freenove and a fresh board, from a build of the branch.

## 12. Environment facts

- The sandbox shares Mike's live repo. **Never** `npm ci`, `vite`, `vitest` or `make` against the mount (Linux
  native binaries break his Mac). For a test signal: copy the repo minus `node_modules` into the session's own
  workspace and `npm ci --ignore-scripts` there (`editor/`), then `npx --no vitest run …`.
- Git from the sandbox, even `git status`, can leave `.git/index.lock`. Commits are handed to Mike, starting with
  `rm -f .git/index.lock`, no comments in command blocks. The same in Extras.
- device-runtime suite: needs `micropython` and `mpy-cross` built per `device-runtime/test/README.md`, in a scratch
  location, never the mount. Extras' `setup.sh` built MicroPython v1.29.0 at `0fd6c573` in about 35 s; it's a usable
  recipe for the scratch build (run in the foreground with `timeout_ms` 180000; a background job dies with the call).
- Hook tests need `micropython-wasi/micropython-wasi.wasm` (in the repo).
- The sandbox can't delete files it created in a connected folder; scratch work goes in the session's own space.

## 13. Decisions for Mike

| | Question | Proposal |
|---|---|---|
| D1 | Where the HA SPEC lives | `interfaces/home-assistant/`, a row in `interfaces/README.md`; same permission rule |
| D2 | `o.sw` and `dev.sw` in discovery (SPEC §4 change) | `o.sw` = ThingStudio release, `dev.sw` = runtime version, read the way core owns |
| D3 | Runtime bump | major (16.0.0), by the 10.0.0 precedent, unless the evaluation says no codegen-visible effect |
| D4 | Type ids | `thingstudio/ha_*`, no alias for `ha/*` |
| D5 | Palette group | `home assistant`, after `network`; add to `DEFAULT_NODE_GROUPS` if needed for order |
| D6 | Online demo | add "Home Assistant starter" to `demo-examples.ts`, or leave the demo as it is |
| D7 | Extras | **decided (Mike, 2026-11-29):** the Extras bundle stays, frozen; core copies it |
| D8 | Order | after the node parity close-out's P1–P2, so HA lands as a folder (`node-parity-close-out-scoping.md` Q1) |

A second one would need (AGENTS.md "Scope is not shape"): another integration of this kind (ESPHome native API,
Matter) is its own set of core packages, its own vendored library and its own `interfaces/<name>/` spec. Nothing
in the shared tooling names Home Assistant.
