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
