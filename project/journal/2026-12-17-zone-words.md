# Zone names out of the sdk

2026-12-17, lane zone-zero-2. Jake wants every zone name out of the platform repos, not only engine. sharddev had
3,656 of them (engine's `zoneWordCount`, tests, fixtures and project/ left out) in 293 files, and 317 zone-named paths.

What went:
- One-off zone dev scripts and their data: the sdk's `scripts/music/gen`, `img2mesh`, `horizon-matte`,
  `decide/calibration`, `creature-color.mjs`, `ktx2-ab-board.py`, `test_golden_compare.py`, `bake-hybrid-tiles.mjs`,
  `build-shard-process-pdfs.py`, `bake-ktx2.cache.json`, dev's `ktx2-ab.mjs`, and three baselines nothing read
  (`shard-line-baseline`, `wave-line-baselines`, `nine-tiling-baseline`). Git history keeps them.
- Baselines keyed by monolith shard folders sharddev no longer holds (generated-import, base64, tile-bake,
  runtime-performance, legacy-line basis, runtime-files ceilings) lost those rows. `shard-words.pin.json` keeps only
  the shared asset folders; the author lint's slug deny-list and `isNalati`-style names went with it, since this
  repo's own guard now covers what they caught.
- The export census counts users instead of naming repos; the census run prints the names. Kit art counts the zones
  that place a set.

What moved:
- The starter template's folder is `src/shards/starter`, its look targets `art/targets/starter`, and the hand-written
  seed `seed/handwritten`. The template's bytes are untouched: every file is a pure rename, so its staging slot does
  not republish. `template-slot.mjs drift` now reads a pure move as no change (git's R100), and the slot workflow,
  slot script and pre-push gate lost the zone from their names (`template-slot`, `template-gate`,
  `ALLOW_TEMPLATE_UNSHIPPED`). `new` reads the template's slug from its own asset folder.
- Test and fixture paths named for a zone were renamed for what they hold.
- Comments and docs that cited an incident by zone now say "a shard" or "the starter template".

`src/scripts/zone-words-guard.mjs` runs in `pnpm check` with a shrink-only baseline and path list, folder entries
allowed. The coordinator sent the first draft's nine entries back ("Jake wants zero"), so four more went:

- The kit biped clip drops its provenance block, which nothing read; it is in git history.
- The hand-written seed and its pin take neutral names. The seed's own re-slug (`writeHandwrittenSource`'s
  steps plus format's pack) renames the slug to `seed-mesa`, along with its ids and its mount.
- The product Basis registry is deleted. No shard repo's generator asks for the Basis encoder any more,
  so it was dead.

Six entries stay, each with its reason:

- `docs/api/FORMAT.md`, generated from format 0.121.0's JSDoc. 0.121.1 is clean, but the push gate
  refuses a format above the API's, so the sdk moves to it after the API does.
- Two frozen skin blobs inside the seed (content-addressed; format's pack will not re-settle a blob).
- The legacy six's performance policy: moving it into each repo waits on Nalati's open lane.
- The `'pine'` music slot, an id inside published score sets.
- The starter's proof tape and the starter itself, the live Mossgate Hollow zone. Jake decides whether it
  moves to its own repo.

After: 383 names in those 6 entries, 9 paths, all inside the starter folder.

Follow-ups for Jake: the Mossgate zone could leave the sdk for its own shard repo, leaving a neutral starter; the
legacy six could declare their policy in their own repos. CI's real-shard typecheck now reads the repo variable
`WS_REAL_SHARD`.

Where a note had named a zone of ours, it now says "one of our shards": "first-party" is retired vocabulary here.

Fix forward: Ring 2's template-determinism test copied the starter from `src/shards/<slug>`. Since the rename it copies from its folder, `starter`, into a folder named by its slug, `mossgate`. Main had gone red at 23176ae1.
