# Templates write their fights' respawn posts (lane rel-api)

Written by: Claude (agent), lane rel-api.

d725ca93 (sdk on format 0.113) turned main's `cooked-templates-contract`
red: Pastel Plain and Ink Cel Valley still authored each encounter's
`respawn` in `data/encounters.json`, which 0.113's reader refuses. Before,
`places.ts` lifted those into posts; it no longer reads them.

The two templates now drop the field and write `world/waypoints`
themselves in `generate.ts`: the start post from the spawn, then one
`<fight>.respawn` post per encounter at the origin, facing +z, where the
old `respawn` stood (the same posts the format's `ha29-spawn-posts`
repair writes for an old upload). `build:shards` builds every template
again.
