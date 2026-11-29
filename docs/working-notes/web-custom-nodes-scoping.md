# ThingStudio Web: your own custom nodes (scoping)

**Status: provisional, 2026-11-29.** Nothing decided beyond what's cited; Mike decides the questions in §9. Asked by
Mike: "what does it take to have the web version use custom nodes?", then "do so and add it to backlog".

Goal: in ThingStudio Web (web.thingstudio.net), a user points the page at their ThingStudio folder once, and their
custom nodes, bundles and libraries load as they do in the App: same palette, same console lines, same refusals,
deployable over Web Serial.

Not in scope: credentials and presets in that folder (decided session-only for Web, Mike 2026-11-18,
`online-editor-webserial-briefing.md` §B), writing packages from the browser, user board definitions (the same
folder could carry them later; §8).

## 1. What already works in the browser

Checked against the code, 2026-11-29.

- **Compile hooks** run in the MicroPython WASI sandbox in a worker (`node-library/compile-hooks.ts`), in Web as in
  the App. A package's `.compile.py` needs nothing new.
- **The loader takes any source.** `app/custom-node-loader.ts` `loadAllCustomNodes(source)` with
  `CustomNodeSource = { list(), read(name) }` does validation, type clashes, bundles all-or-nothing and the console
  lines. The App passes `admin-api-client.ts`'s functions; the CLI passes `folderSource()`
  (`cli/thingstudio-compile.ts`). Web skips loading altogether (`main.ts` `loadCustomNodes()`, `if (!__DEMO__)`).
- **Library deploy is in the browser.** `main.ts` `installFlowDependencies()` takes a `DependencyInfo[]` (name,
  requires, files with source), compiles each file with `mpy-cross-wasm` and sends `DEP_PUT`s. Web reads that list
  from `virtual:flow-dependencies` (the built-ins, read at build time by the backend's `dependencies.py`); the App
  fetches `/api/dependencies`, which merges user libraries (`user_libraries.py`). Web needs only the merged list.
- **Package code never runs in the editor** (Decision 5, `decisions/node-authoring.md`): Python runs on the board or
  in the hook sandbox, so a local folder adds no new code source to the page. The CSP and the demo build's "sends
  nothing" check are unaffected: the files are local and nothing is fetched.

## 2. What it takes

1. **A folder source** (option B4 in `online-editor-webserial-briefing.md`). The user picks a folder with File
   System Access (`showDirectoryPicker`, read-only); the handle is kept in IndexedDB beside the recent-files
   handles, and permission is re-checked on each visit. The folder has the `~/.thingstudio` layout, so the App and
   Web can share one: `custom-nodes/` and `libraries/` are read. Chrome and Edge only, the same browsers as Web
   Serial.
2. **One implementation of the folder rules.** Today the bundle scan exists twice: `persisted_store.py`
   `scan_custom_nodes()` (backend) and `folderSource()` (CLI, TS, which skips `lib/`). The library catalog rules
   exist once, in `user_libraries.py` (about 210 lines: names, reserved names, two sources offering one name, import
   scanning, `requires`, cycles). Web needs both. Writing a third copy is the "format implemented in more than one
   place" problem AGENTS.md says to fix in the change that names it. Shape: one pure TS module,
   `node-library/custom-node-folder.ts`, over a small reader interface (`listDir(path)`, `readText(path)`), holding
   the scan (node-descriptor SPEC §3.1) and the library merge (library-format SPEC §1–§4). Readers: File System
   Access (Web) and `node:fs` (CLI, replacing `folderSource()`'s own scan, and gaining `lib/` checks). The backend
   (App) is decision Q1.
3. **Conformance.** The spec vectors already exist: `interfaces/node-descriptor/vectors/bundles.json` and
   `interfaces/library-format/vectors/libraries.json`. Run them against the TS module (new vitest) as they already
   run against the backend (`backend/test/test_user_libraries.py`). While the backend keeps its Python copy, those
   vectors are what keep the two from drifting.
4. **Wiring in `main.ts`.** In the Web build: a "Choose your ThingStudio folder…" action (palette footer, where the
   disabled "Reload custom nodes" row is now), then `loadCustomNodes()` with the folder source, on start (if
   permission is still granted) and on Reload. `installFlowDependencies()`'s Web branch merges the user libraries
   from the same scan into the built-in list. A folder that's gone or no longer permitted is one console line and
   the built-ins only, never a blocked editor.
5. **Docs.** `in-your-browser.md` (what Web has: your own nodes after choosing the folder; Chrome/Edge),
   `custom-nodes.md` (drop "the browser version has no custom nodes"), `thingstudio-folder.md` (Web can read it).
   FAQ: the picker hides dot-folders on macOS (Cmd+Shift+. shows them, to verify); the permission prompt.

Interface specs: none change. Web becomes another reader of formats the node-descriptor and library-format specs
already define; if the TS module finds a case a spec doesn't say, stop and raise it.

## 3. Fault handling

- Same messages in both editors: the console lines come from the shared module, so a refusal reads the same in Web
  and the App (once Q1 is done) and the CLI.
- No partial folders: a read error on one file is that package's or bundle's problem, as today; a lost permission
  is one line naming the folder and what to click.
- No retries or recovery chains: a revoked handle asks once on the user's click; the page never re-prompts on its
  own.

## 4. Size

S–M. Most of it is the shared TS module and its tests (2, 3); the picker and wiring (1, 4) are small. The App
switch-over (Q1, option b) is a further S.

## 5. Test fixtures

- Happy path: `backend/src/thingstudio_backend/example_nodes/` (single packages), `test-flows/will-test-bundle/`
  (a bundle with a compile hook), plus a bundle with `lib/` built for the tests.
- **The Extras Home Assistant bundle** stays in ThingStudioExtras, frozen, as a real-world bundle for this work
  (Mike, 2026-11-29). Once HA is in core (`home-assistant-into-core-briefing.md`), that bundle's `lib/ts_ha.py`
  shadows the built-in `ts_ha` and is refused, so the bundle is skipped whole (library-format SPEC §4). It then
  tests the refusal path, not the happy path: the right message, the rest of the folder still loading. To use it as
  a happy-path fixture it would need its library renamed, which a frozen bundle doesn't get.

## 6. Relation to other docs

- `claude/web-curated-custom-nodes-scoping.md` *(project)*, 2026-11-28: curated bundles built into the Web build,
  HA first. HA is now going into core, so that doc lost its first use; parked. Its bundled `CustomNodeSource` idea
  remains the route if we ever want a curated set in Web without a user folder.
- `online-editor-webserial-briefing.md` §A/§B: where custom nodes online were deferred, and B4.

## 7. Order of work

1. The shared TS module and its vector tests; the CLI moved onto it (one fewer copy straight away).
2. The File System Access reader, the folder choice and its persistence.
3. `main.ts` wiring for Web: load, reload, merged library list on deploy.
4. Docs and FAQ. Then a hardware check: a bundle with a library deployed from Web to a C3 and a Pico.
5. Q1 if Mike picks (b).

## 8. Later, not now

- User board definitions and processors from the same folder (`boards/`, `processors/`): the same reader, the
  board-descriptor spec's rules.
- Credentials and presets from the folder (B4 in full): only if Mike revisits the session-only decision.
- Editing packages in the browser (read-write permission).

## 9. Questions for Mike

| | Question | Proposal |
|---|---|---|
| Q1 | The App's copy of the rules (`persisted_store.py` scan, `user_libraries.py`) | (a) keep the Python, gated by the shared vectors; or (b) the backend serves the folder's files and the editor applies the TS rules everywhere, deleting the Python copy. (b) is the clean shape; do it right after Web lands. |
| Q2 | Where the folder choice lives in the UI | the palette footer row that says custom nodes need the App today |
| Q3 | Folder layout | the whole `~/.thingstudio` folder (so App and Web share it), not `custom-nodes/` alone |
| Q4 | Firefox and Safari (no File System Access) | nothing in this work: Web already needs Web Serial, which they lack |

A second one would need: another folder kind (boards, say) is another section of the same reader-based module and
its spec's vectors; another reader (a zip file, say) is one more implementation of `listDir`/`readText`.
