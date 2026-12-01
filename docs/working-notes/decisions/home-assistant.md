# Decisions — Home Assistant

Status: decision, started 2026-11-29. Earlier history lives in ThingStudioExtras
(`home-assistant/docs/working-notes/`) and in `home-assistant-integration-scoping.md` (provisional, 2026-11-12).

- **2026-11-12 — HA entities become nodes (Mike).** Data flows both ways, so HA integration is a set of nodes, not
  a setting on the MQTT node. Frame and options: `home-assistant-integration-scoping.md`.
- **2026-11-25 — HA nodes start in ThingStudioExtras as optional custom nodes (Mike).** MQTT discovery first; the
  HA contract gets its own frozen spec with vectors. Superseded for the shipped nodes by 2026-11-29 below.
- **2026-11-29 — Home Assistant is part of core (Mike).** The seven HA nodes ship in the standard build as
  TypeScript core packages, and `ts_ha` becomes a built-in device library (option B). Not chosen: shipping the
  custom-node bundle in a built-in search folder (option A), which would have changed node-descriptor SPEC §3.1 and
  library-format SPEC §1. B needs no interface change outside the HA spec itself, and the nodes work in ThingStudio
  Web too. The plan: `home-assistant-into-core-briefing.md`.
- **2026-11-29 — The Extras HA bundle stays, frozen (Mike).** `ThingStudioExtras/home-assistant/` is kept as it is,
  not developed further and not removed: a reference copy in custom-node form, and a real bundle for the Web
  custom-nodes work (`web-custom-nodes-scoping.md`). New HA work happens in core.
- **2026-11-29 — D1 confirmed (Mike).** The HA contract is an interface like the others: its spec and vectors live in
  `interfaces/home-assistant/`, with a row in `interfaces/README.md`, and the read-before-you-implement /
  change-only-with-permission rules apply to it in the same way.
- **2026-11-29 — How it was cut, as built on `home-assistant-core`.** As the brief proposed: the type ids are
  `thingstudio/ha_*` with no alias for the bundle's `ha/*` (D4); the palette group is "home assistant", ordered after
  "network" in `DEFAULT_NODE_GROUPS` (D5); the runtime goes to 16.0.0, by the 10.0.0 precedent for new nodes with a
  vendored flow dependency (D3). Open: **D2** — discovery's
  `o.sw`/`dev.sw` are still the bundle's (`o.sw` = `ts_ha`'s `BUNDLE_VERSION` "0.1.0", `dev.sw` omitted); changing
  them is a SPEC §4 change needing Mike's wording. **D6** — the online demo's Examples menu is unchanged. The
  library-format and node-descriptor vectors that used a `home-assistant` bundle as their example now use a
  `garden`/`soil` one, since `ts_ha` is a built-in name and the bundle vectors would otherwise assert the opposite of
  library-format SPEC §4.
- **2026-11-29 — Merged to `main` (`02d11a41`), before the node parity close-out (D8 settled by the order of
  events).** The seven HA packages are TS core packages like the rest; P2 of `node-parity-close-out-scoping.md` moves
  them to files with every other core package, and its P1 hook library retires the `ts_ha.py` text splitter. Release
  gated on the 16.0.0 custom images (`outstanding-items.md`, P1). Still open: D2, D6, the hardware pass, Web. (D6
  settled 2026-11-30, below.)
- **2026-11-30 — D6 settled (Mike): the online demo offers a "Home Assistant starter".** `tutorials/starter-ha.flow.json`
  is in `editor/src/app/demo-examples.ts`, after "Blink from anywhere (MQTT)". It stays only if it compiles in
  `tools/demo_request_check.py` with no credentials saved; the demo shows the flow and its Python, not a working
  board.
- **2026-11-30 — Shipped flows name no credentials (Mike).** `starter-ha` and `starter-ha-pico-w` leave
  `credentialName` empty on both config nodes, like the other tutorials. Invented names (`home-wifi`,
  `home-assistant-mqtt`) read as if something already existed and confuse a newcomer. Board rigs in `test-flows/`
  keep Mike's own names.
