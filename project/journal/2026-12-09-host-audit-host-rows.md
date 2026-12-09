# 2026-12-09: writers for format 0.92 to 0.95's rows

> Written by: Claude (ha-sdk, HOST-AUDIT). State: built, lands with the engine 0.1.130 pin (sdk 0.10.2).

The coordinator asked for the S step's second half: writers so a shard can emit the rows shard-format took in 0.92.0
(HA14 item templates, HA28 widgets) and 0.93.0 (HA7 look style, HA11 model library, HA9 weather climate). Generic, as
the first half was: each row is the format's own type, written where the format reads it, checked by its parser.

- `@wildshard/sdk/hostRows` (tier rows): author types for every row, `heldDocument(class, id, doc)` (a named file
  `items/held/<class>/<id>.json`, checked by the contract its class names), and `withHostRows(output, { models, held,
  sections })`, which adds them to a project's output and refuses a section or named file written twice.
- Scene shards: `world.weather(row)`, `world.style(style, fields?)` (once), `world.widget(row)`, `world.model(row)`,
  `world.held(class, id, doc)`; and `compileShardfile`'s `sections` option, any other platform section by name.
- The item rows' own HA14 fields (`slots`, `equip`, `ammo.kind`, `verbs`, `upgrades`) need no writer: `extend` writes
  `items` already, typed by the pinned format.

Why it waits: these types exist only from format 0.92 on, and sharddev can't pin a format the engine it installs
doesn't. With the newer format and engine 0.1.129 the typecheck has exactly three errors, all the two formats' creature
types meeting (`kitCreatures.ts`, two guide examples); none is in this work. So it rides sdk 0.10.2 with engine 0.1.130.
Tests: `hostRows.test.ts`, `scene/host-rows.test.ts`. A valid held document is a few kilobytes of a real weapon
(Nalati's sabre is 17 kB), so the tests check the name and the refusal; the contract itself is the format's.

## Formats 0.94 and 0.95: camps, pages, levels, senses

0.94.0 adds HA15 camps and the population (`actors/creatures`), HA12/13 `world/pages` and HA30 `player/levels`; 0.95.0
HA20 `actors/senses` and a species' senses and mount fields (HA17). Same way: `world.camp`, `world.population`,
`world.pages`, `world.levels` and `world.senses` in a scene (each once but `camp`), `pages`, `levels` and `senses` on
`withHostRows`; a species' fields ride its row. Engine main moved to 0.95.0 before cutting 0.1.130, so sdk 0.10.2 pins
0.95.0 and carries all of it (a 0.93-only split was ready in case it had not).

The old zones' one-zone population and page files (Pine's roster, elites, shelter and pages, Driftwood's enemy placement
and scene pages) stay on the engine fallbacks for the Z uploads: a shard that declares camps leaves the fallback, so a
partial port would change how the zone plays. Each is its own HA15/HA12/HA13 port once the engine reads camps and
`world/pages`, proven by the zone's walk tape. Nalati's herds, foals, trample, mountables and pasture are HA17's (the
engine's mount primitive and Nalati's rules as v2 WASM), never camps (coordinator, 2026-12-09).

Leftover for HA9's D step: Signal Dunes (shard-dunes) has no `world/weather` row, so the HA9 repair has nowhere to put
its client plan's `weather.fields` and they stay where they are. A plain row means weather states, and a shard with no
weather would start playing differently, so it gets none (HD2, migrate the minimum; coordinator, 2026-12-09). The
fields move only if the shard gets real weather; HA9's D step must not delete `weather.fields` while Dunes still uses it.
