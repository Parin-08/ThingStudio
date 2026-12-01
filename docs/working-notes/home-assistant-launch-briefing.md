# Home Assistant launch — briefing

**Status: written 2026-11-30, after ThingStudio v0.16.0 was tagged and published.** Home Assistant (HA) is in core and
released; what is left is checking it on more hardware, making it easy to find, and telling people. This page is the
checklist for that, and the decisions that are Mike's. It does not re-describe the build: that is in
`home-assistant-into-core-briefing.md` and `decisions/home-assistant.md`.

## Where things stand

- **Built and released.** Seven core nodes (`ha device`, sensor, binary sensor, switch, number, select, button) in
  the palette's **home assistant** group; `ts_ha` is a built-in library; the spec and its vectors are in
  `interfaces/home-assistant/` (SPEC v1.2, frozen: changes need Mike's permission). Runtime 16.0.0. In v0.16.0
  (tag 2026-11-30), with custom firmware images for the classic ESP32, C3 and C5 benched and recorded at 16.0.0.
- **Hardware so far.** Only the kitchen-sink C3. Before the merge, on the Extras bundle: every entity both ways,
  unplugging shows unavailable, heap figures recorded. On 2026-11-29 a 16.0.0 C3 image built from `main` ran
  `kitchen-sink-ha` with the built-in nodes: Mike, "it all seems to work". Nothing else is checked: not the classic
  ESP32, the C5 or the S3 with HA.
- **Docs, in the repo.** `docs/user-guide/home-assistant.md` (what you need, MQTT setup, the starter flow, building
  your own, showing a value from the start, removal, limits, upgrading from the bundle), a page per node under
  `docs/user-guide/nodes/ha-*.md`, three FAQ entries, `tutorials/README.md`, and the nav entries in `mkdocs.yml`.
- **Not yet true on the public side.** (a) The v0.16.0 release notes do not mention HA: they are GitHub's
  auto-generated list of pull requests, and HA came in by a local merge. (b) web.thingstudio.net shows no HA nodes
  until `tools/deploy_demo.sh v0.16.0` is run on the web server. (c) Whether docs.thingstudio.net already serves the
  HA page: not checked from the session.

## The example flows

| Flow | Where | For | State |
|---|---|---|---|
| `starter-ha.flow.json` | `tutorials/` (ships with installs) | any board with WiFi, nothing wired: uptime, free memory, a test switch with its state wired back, a button | converted to `thingstudio/ha_*` in the merge; compiles; **not run on a board from the core build** |
| `kitchen-sink-ha.flow.json` | `test-flows/` | the kitchen-sink C3: all six entity types, LED, brightness, button | **run on the C3, 2026-11-29**; the start/restore checks are still to do |
| `freenove-s3-ha.flow.json` | `test-flows/` | the Freenove S3 | not run since the merge |

The examples were reworked on 2026-11-28 (Extras SPEC v1.2): they run left to right with nothing wired back, using
each entity's **on start** setting (`unknown`, `off`, `on`, a value, or `restore`) instead of startup nodes. They
name credentials `home-wifi` and `home-assistant-mqtt` (starter) or Mike's own (`mihome`, `lan-mqtt-broker`) on the
two board examples, so a newcomer sees the "credential isn't saved here yet" prompt and fills it in; the guide walks
through it.

## What a launch needs, in order

1. **Fix the release notes.** Edit the published v0.16.0 release on GitHub and add a Highlights section above
   the generated list (draft agreed in the session on 2026-11-30). Leave the `## Custom firmware images` heading that
   `firmware/publish.sh` writes. Mike does this in the GitHub UI.
2. **Deploy the Web build.** `tools/deploy_demo.sh --list`, then `tools/deploy_demo.sh v0.16.0`, on the web server,
   then a hard refresh. Then the HA-in-Web check from the HA brief §6: does a WiFi + MQTT flow compile and deploy from
   Web (WebSerial), and is the user page right about it? Outstanding as **P4** in `outstanding-items.md`.
3. **Finish the hardware pass** (the `[P2] HA hardware pass` item): start and restore values after a redeploy and a
   reboot; `starter-ha` on a fresh board with a clean `.thingstudio`; the Freenove S3 flow; HA restart and broker
   restart (entities come back with no action on the board); renaming the board; deleting a node and redeploying;
   the Phase 2 newcomer walk (`home-assistant/phase-2-first-install.md`). The classic ESP32 and C5 have custom images
   with HA now, so one run of `starter-ha` on each is the cheapest way to back a "works on" claim.
4. **Settle D2 and D6** (below), then put the answers in `decisions/home-assistant.md`.
5. **Make it findable in the docs** (below).
6. **Record the showpiece**, then announce (below).

## Docs: the gap is discoverability

The HA page exists, but nothing leads to it except the nav. A grep on 2026-11-30 found no mention of Home Assistant
in `docs/user-guide/index.md`, `getting-started.md`, `tutorial-flows.md` or `in-your-browser.md`, or in the
repository `README.md`. To do, under the docs style guide (`docs-style-guide.md`) and `python3 tools/docs_lint.py`:

- `tutorial-flows.md`: a row for `starter-ha` next to the other tutorial flows.
- `getting-started.md` or the guide's index: one line for people who arrive wanting Home Assistant.
- A `coming-from/` page for Home Assistant and ESPHome users (the plan's optional page; the folder has `arduino.md`,
  `micropython.md`, `node-red.md`). It should say plainly what ThingStudio does that ESPHome does not (flows on the
  device, no YAML, no firmware to build for the common case) and what it does not do yet (below).
- The README and the landing page: a line, once the claims below are checked. Mike's own voice for the intro of
  `home-assistant.md` is still open (the HA brief's "Places for Mike's own voice").
- The hostname question from Phase 2: **ha device** uses the board's hostname as the device name; check what Board
  settings calls it, and make the guide say the same.

## Claims that must be true on the day

Every public claim gets checked against the code first (marketing plan, constraints). Say, and no more:

- A board shows up in Home Assistant as one device over MQTT discovery, with sensors, binary sensors, switches,
  numbers, selects and a button. Controls from HA come out of the node as flow messages.
- It needs a WiFi board, an MQTT broker (the Mosquitto add-on is the usual one) and the HA MQTT integration.
- Limits: one **ha device** per flow, the discovery message must be at most 4 KB (compile says so), entities show
  unknown after a deploy until the flow reports.
- A runtime 16.0.0 board is needed; boards on 15.x are refused until their runtime is updated.
- "Works on" names only boards someone has run: the kitchen-sink C3 today. The marketing plan forbids calling untested
  boards supported.
- **Not built, so do not imply it:** a HA add-on (Phase 3), reading a HA entity into a flow (`ha_entity_in`, Phase 4),
  the entity picker, a wall panel (Phase 5). Native API (ESPHome-style) was a spike (Phase S) with no result on file.

## Announcing it: Mike's call

The marketing plan (`claude/marketing-plan.md` in the Project) keeps the main launch (Show HN, Hackaday) as a later
phase and says a launch only lands once. HA is a separate, smaller audience, and an announcement does not have to
wait for the big one. Options, not agreed:

- **HA community forum** (Share your Projects) and **r/homeassistant**: the audience that already runs MQTT and will
  ask the right questions. Needs the clip and a tested starter.
- **A blog or dev-log post** (and the Hackaday.io project page) linking the HA page.
- **Hold it for the main launch** as one of its stories ("no cloud, no account, shows up in Home Assistant").

The showpiece is a 60-second clip: blank board, the starter flow, Deploy, the device appearing in HA, a switch
toggled from HA moving a real LED. The kitchen-sink C3 is the board for it. Mike films; the session can write the
shot list and the post.

## Decisions for Mike

| | Question | Proposal |
|---|---|---|
| D2 | `o.sw` and `dev.sw` in discovery: it still advertises the bundle version ("0.1.0") and omits `dev.sw`. A SPEC §4 change, answers Extras core request #25 | `o.sw` = the ThingStudio release, `dev.sw` = the device runtime version; needs Mike's wording |
| D6 | Does the online demo's Examples menu get a "Home Assistant starter" (`app/demo-examples.ts`)? | Only if it compiles in `tools/demo_request_check.py` with no credentials; the demo is code-only, so it shows the flow, not a working board |
| D9 | Announce now on the HA channels, or hold for the main launch | Now, after items 1 to 3 above |
| D10 | Extras `docs/core-requests/` HA rows: mark superseded | Mike's call; the bundle there is frozen and now only tests the refusal path |

## Environment, for the next session

- The session sandbox is Linux; Mike's Mac is darwin and shares the repo by live mount. Never run `npm`, `vite`,
  `vitest` or `make` against the mounted repo; hand Mike the commands. Scratch builds go in the session's own
  workspace. Git writes are Mike's: every commit block starts with `rm -f .git/index.lock`, and has no `#` comments
  (zsh).
- Commands Mike runs on the web server (`tools/deploy_demo.sh`) are separate from his Mac.
- `firmware/bench.py`: on the C5-340X, after a good flash the board stays in the bootloader and needs an unplug and
  replug (not RESET, not BOOT). Without `--images-from` it fetches CI's image for HEAD. A patch to make the bench say
  so is in the outstanding items, unconfirmed.

## First moves

1. Ask Mike whether the release notes and the web deploy are done (items 1 and 2).
2. Write the docs changes above in the repo, run `docs_lint.py`, and hand Mike the commit.
3. Draft the clip's shot list and the announcement post for the channels Mike picks, once D9 is answered.
4. Keep `outstanding-items.md` and `BACKLOG.md` in step as each item closes.
