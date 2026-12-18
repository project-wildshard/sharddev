# @wildshard/sdk changelog

Every release has a section here: one to five bullets in plain
language, for shard authors and Jake, never commit subjects, each at
most 142 characters. Write them in a notes file, never here on main:
repo-kit's `release.sh vX.Y.Z --prepare --notes <file>` writes the
section on the release branch (and refuses a version whose section is
already here), and `--merge-back` brings it to main.

**Versions (Jake, 2026-11-24: *"0.4.$PATCH is non breaking, and 0.5.0
is for breaking, we bump the minor on every break"*).** A patch never
breaks a shard repo. Every break bumps the minor and ships its
migration in the same release (`packages/sdk/codemods/<v>.mjs`). A
minor's section opens with a **Breaking:** line saying what an author
does, for example "nothing: `wildshard upgrade` runs the migration",
or the manual step it prints. The procedure is the
`sdk-breaking-release` skill.

**The engine pin moves with the format's lines.** A release whose
format pin moves a budget line (a tile, far, library or view line)
also pins an engine on a format with the same lines, and its notes say
so: check's report reads the engine's format copy, and a stale one
prints old lines on every new zone. `formatLines.test.ts` (dev) fails
until the two copies match.

## v0.13.1 (2026-12-18)

- A shard repo declares the offline warn policy in its own package.json (`"wildshard": { "offlinePerformance": "warn" }`).
- The seed `wildshard new` copies gives its two skin rows neutral ids, so their blob hashes change.

## v0.13.0 (2026-12-18)

- **Breaking:** format 0.123.0 drops the timed and elite plan kinds; no shard repo writes them.
- Builds and runs shards on shard-format 0.123.0 and engine 0.1.157.

## v0.12.0 (2026-12-18)

- **Breaking:** run `wildshard migrate`: it names any generator that ran format steps by id.
- Builds and runs shards on shard-format 0.122.3, whose chain keeps one repair, and engine 0.1.155.
- 28 export subpaths no shard repo imports are gone, with Ink Cel Valley's and Pastel Plain's sources.
- The codemods for sdk 0.2.5 to 0.8.0 are gone; every shard repo is past them.

## v0.11.0 (2026-12-17)

- **Breaking:** nothing to do: no shard repo imports the removed stealthLaw export, and every live zone already left the deleted names.
- Builds and runs shards on shard-format 0.121.0, the delete cut, and engine 0.1.154.
- The internal stealthLaw facade (`@wildshard/sdk/internal/engine/game/stealth/stealthLaw`) is gone.

## v0.10.17 (2026-12-17)

- Format 0.120.0: encounter rows can stand their fight host (`encounters`), quest page entries stand their rows (`entries`).
- Engine 0.1.152.

## v0.10.16 (2026-12-16)

- Builds and runs shards on shard-format 0.119.1 and engine 0.1.151.
- Builds after a `WS_HA_PORTS` change no longer reuse another switch's generated files.
- A material graph with a colour-function `lowering` stays inline in the built shard.
- Shard tests can read held slots (`readHeldSlots`) and a room's senses (`hostWorldSenses`) through the sdk.

## v0.10.15 (2026-12-15)

- Builds and runs shards on shard-format 0.116.0 and engine 0.1.149.
- A rider who falls in an open arena fight stands again mounted, with a full quiver.
- Elite fights (the herd stallion, the wind elite) can run on an encounter brain.
- The engine's old ground boss host is gone; the sdk keeps its roaming boss row types for shards that name them.

## v0.10.14 (2026-12-15)

- Builds and runs shards on shard-format 0.115.0 and engine 0.1.148.
- Ground fights can run on an encounter brain, with timed and elite fights.
- Internal: the open arena's brain owner is exported for a shard's tests (openArenaBrain).

## v0.10.13 (2026-12-13)

- Builds and runs shards on shard-format 0.114.0 and engine 0.1.147.
- Encounter brains can run a whole open-arena fight, like the Storm Titan.
- A forest page draws no floor cover of its own (HA12).
- Internal: the nativeArenaSand engine shim is gone; no shard imports it.

## v0.10.12 (2026-12-13)

- Builds on format 0.113.0 and engine 0.1.146: the King's fight rows and winch doors.
- A fight's respawn place is a world/waypoints post, no longer an encounter key; old uploads are lifted by the format's own repair.
- A hand-written project (`wildshard new`) starts from a seed on format 0.113, its fight's respawn a post.

## v0.10.11 (2026-12-12)

- Builds on format 0.112.0 and engine 0.1.144 (HOST-AUDIT second round): baked floors and solids, packed day skies.
- A new project (`wildshard new`) writes each fight's respawn post again, so its first build passes the respawn rule.

## v0.10.10 (2026-12-12)

- Builds on format 0.111.0 and engine 0.1.143 (HOST-AUDIT Wave 3).
- A world emitter follows the field that a world.weather climate channel writes, so rain and snow follow the weather.
- The platform file check no longer expects engine readers that Wave 3 deleted (the herd shelter host).

## v0.10.9 (2026-12-10)

- A shard whose camps reach a disk scenario (a King or Captain case) no longer throws "Missing scenario group member".
- spawnGroupCamps carries a spawn row's return fade onto its camp once the shard format admits camps[].respawn.fade.

## v0.10.8 (2026-12-10)

- Engine 0.1.138 and shard format 0.110.0: HOST-AUDIT Wave 2, one release for the sdk, engine and format.
- A shard can carry scenes/<id>.json and directors/<id>.json, so a zone names a scene or director by any id.
- A world/tags section emitted by an output (a mount's roads tag) now builds; admission still checks it.
- New @wildshard/sdk/bake/glyphAtlas bakes glyph SVGs into one atlas PNG with its size and cells.
- check refuses what the client's prepare refuses: a quadruped rig missing joints, and an undeclared fixed draw.

## v0.10.7 (2026-12-10)

- Engine 0.1.137 and shard format 0.109.0.
- Behaviour scripts can steer a camp (camp.goal, camp.centre) and read a weather channel.
- A camp's bodies keep the decision handles the room gives them, so a camp row steers the right herd.

## v0.10.6 (2026-12-10)

- A hand-written shard file's hero lives in its pack: `hero` and upload's `hero-unchanged` now say so, not "run wildshard hero".

## v0.10.5 (2026-12-09)

- Pins engine 0.1.134 and shard-format 0.101.0: camps with points, ranks and scales, limbPoses, field cover, items.arms.
- New writers: `world.limbPoses`, `spawnGroupCamps` (an old zone's spawn groups as camps, a point per body) and `bakeWorldField`.
- `modelLibraryFiles` names a variant's own far image; decision rows hear weather (`onWeatherState`, `onWeatherStrike`).

## v0.10.4 (2026-12-09)

- Pins engine 0.1.133 and shard-format 0.96.0: boss-fight fields, the quest table, senses with shot and landing noise, camps' shelter.
- A spawn that stands clear settles where it stood again; decision rows read world light, water level, weather and night.
- Decision rows hear senses.noticed, seen and lost: `onSensesNoticed` and the rest get the player; the actor stays the subject.

## v0.10.3 (2026-12-09)

- Pins engine 0.1.131, the first engine that reads camps and population in `actors/creatures`; shard-format stays 0.95.0.

## v0.10.2 (2026-12-09)

- Pins shard-format 0.95.0 and engine 0.1.130; every build writes the start post in `world/waypoints`.
- Scene shards write posts, the day clock, tags, water, weather with a climate, the look style, widgets and held items.
- Scene shards write camps, the population, pages, levels, senses, and models with their files under the names their rows use.
- `wildshard check` proves a walk tape (a `proof.json` with no `requiredFacts`) on any shard, native ones too; a tape never stales the hero.
- `@wildshard/sdk/places` and `@wildshard/sdk/hostRows` hold the writers; `withHostRows` adds them to a project.

## v0.10.1 (2026-12-09)

- Pins shard-format 0.91.0: world/field is gone; world/tags, one day clock and sky, one water and world/waypoints arrive.
- Bindings and helpers use the format's version-neutral script ABI names (scriptAbiIds); generated code is unchanged.
- The guide says a curated hero may stay on a new version: upload and the API never refuse it as hero-unchanged.

## v0.10.0 (2026-12-08)

- **Breaking:** pins shard-format 0.88.3 and engine 0.1.129; ABI 0 and v1 scripts are retired. Run `wildshard upgrade 0.10.0`.
- `wildshard check` refuses an abi '1.0' decision row and a Wasm module with no v2 contract (script-abi-retired, GUIDE.md).
- Five exports go: decisionModule, as/prelude, directorAbi, test/compileDualScriptV2, commons/practiceCourse (no shard uses them).
- `Do.despawn(actor, next)` names the form that replaces a despawned actor; one argument keeps its bytes.

## v0.9.22 (2026-12-07)

- compileScript builds ABI v2 only; an abi option or an abi '1.0' decision row refuses (WASM-HOST H26).
- The v2 meter charges each block its path cost, so v2 module bytes change; admission is unchanged.
- as/prelude, directorAbi, test/compileDualScriptV2 and commons/practiceCourse are aliases for one release.

## v0.9.21 (2026-12-07)

- Runs on engine 0.1.125: a saved quest clock from an older script restarts instead of refusing the save.
- Prepare resizes every row that names a re-encoded blob by its plain name, read from the output's named files.

## v0.9.20 (2026-12-06)

- Prepare no longer refuses a blob a row names by its plain name: same-bytes resizes those rows too.

## v0.9.19 (2026-12-06)

- Return projections ship witness-free: the build's program names its v2 module and carries no ABI-1 bytes (WASM-HOST H13).
- Pins shard-format 0.87.1 and engine 0.1.124, the first engine that admits a witness-free return program.
- The v0 mover kernels are retired; movers compile only on the ABI v2 host.
- Ink-cel-valley's behaviour scripts compile on ABI v2, and the guide shows behaviour scripts written for v2.

## v0.9.18 (2026-12-06)

- A return projection that uses no new option compiles to the same bytes as in 0.9.16 again, so pinned modules hold.
- Disk script scenarios admit decision modules by their decision contract; Mossgate's warden and gritmaw build on ABI 2.0.
- A projection whose row has no params still exports an empty Params, as v1 bindings do, so such sources compile.
- The shared practice course projects on ABI v2: courseProjectionOptions gives every shard the same v2 module.
- View return rows and the scene state script compile to ABI v2 (WASM-HOST H13).

## v0.9.17 (2026-12-06)

- Decision rows declared abi 2.0 now compile as ABI v2 sim modules, with frame inputs and an onWake handler.
- Return projections take params as literals, can read groundHeight and can declare a batch of requests.
- Numeric scripts compile on ABI v2 through compileNumericScript; pastel-plain's door, idle and items moved first.
- Every package pins @wildshard/engine 0.1.123 and shard-format 0.86.0, so authors get one format.

## v0.9.16 (2026-12-03)

- dev: the lane browser broker now pins engine 0.1.119, so new-shard lanes get the fixture files 0.1.117 lacked.

## v0.9.15 (2026-12-03)

- open-plots: packed images lower their tile rows (tile sizes).
- kit: depends on `@types/three`; type-aware lint skips files no tsconfig includes.

## v0.9.14 (2026-12-03)

- `wildshard check` now runs type-aware lint in every shard, so type errors the old lint missed can now fail it.
- `graph()` takes a post pass (colour, alpha) and effectState, and `namedMeshMap(name)` writes the mesh map node.
- Shards can move to the shared lint base, and `update` and `upgrade` write no CLAUDE.md in an agent-sync repo.

## v0.9.13 (2026-12-03)

- New `wildshard lane` verb runs the engine's lanes from the cli, and `export` reads the lane it was given.
- The SDK now ships the shard author lint rules and base, so a shard repo takes them from `@wildshard/sdk`.
- `wildshard upgrade` keeps a new repo's oxlint pin instead of dropping it.

## v0.9.12 (2026-12-02)

- A live zone now boots under `wildshard dev` and keeps its catalogue frame, so the player spawns and moves instead of freezing.
- `wildshard dev` no longer asks for the cooked packs book, and its watch and leave routes answer instead of 404.
- A packed atlas whose bytes are unchanged keeps its declared size true, so a re-pack no longer leaves a stale size.

## v0.9.11 (2026-11-30)

- A zone that keeps library models no longer counts them as a budget line, so check and build report only what the zone adds.
- A new zone prints no budget line, so a fresh template stays clean.

## v0.9.10 (2026-11-30)

- A fresh template from npm create now passes wildshard check with no output, so a new zone starts clean.
- Zones share textures and report merge counts, so a zone's size is easier to read and keep under its limits.
- The sdk is built on engine 0.1.107, the version now live in production.

## v0.9.9 (2026-11-30)

- wildshard upload from a zone folder a repo ignores now uploads with that zone's own repo, not the outer repo's commit.
- Scene tiles are welded and meshopt-compressed, and props of one look share a material, so zones load lighter.
- Card art keeps its pixels in fewer bytes, so zone cards download faster.

## v0.9.8 (2026-11-29)

- wildshard upload raises the patch version itself when you upload an edited zone again, and commits it.
- Uploading a zone again with nothing changed keeps its version.
- wildshard delete asks api.wildshard.io by default, as upload and whoami do, so --server is no longer needed.

## v0.9.7 (2026-11-29)

- npx @wildshard/cli new gives each builder a slug of their own and names the zone from what was typed.
- A zone named only by its slug shows Coming soon to players, so upload now warns about it.
- wildshard upload installs the headless browsers it needs the first time.
- The engine pin is the final 0.1.100, so this release is the one npx gives everyone.

## v0.9.6 (2026-11-29)

- wildshard upload with no file named builds the shard file first: the hero when it needs one, check, a commit, prepare, build.
- npx @wildshard/cli new installs the new zone; dev, check and watch take the zone they run in, so the site's steps work.
- wildshard whoami asks api.wildshard.io by default, as upload does.

## v0.9.5 (2026-11-29)

- wildshard upload signs you in by email link when nothing is saved; wildshard login does it alone (J540).
- Upload defaults to --channel prod, api.wildshard.io and the one shard file in out/, so it needs no flags.
- New refusals say how to sign in, and upload-zone-cap explains the three-zone cap.

## v0.9.4 (2026-11-29)

- Uploads open to invited founding builders on staging; an uninvited upload prints how to join the waitlist (`upload-not-invited`).
- The guide's founding-builder sections say how to get invited and where the live share links are.
- Re-uploading a deleted shard prints its staging link beside its preview link.

## v0.9.3 (2026-11-27)

- Use shard-format 0.82.8 to match offline memory estimates to cooked textures and raw images.

## v0.9.2 (2026-11-27)

- Let preparation finish reading responses that arrive near the end of capture.
- Read watch-test process priority relative to its parent shell.
- Give new Mossgate-based projects their own scoped piano recordings.
- Serve built shard mounts in dev and watch, including their scoped music catalogue.

## v0.9.1 (2026-11-27)

- Pin the author tools to engine 0.1.100-next.922b9d45 and shard-format 0.82.4 for Dunes, the plots, Pine, Nine and Nalati.
- Bake GLBs from a shard with its own Three.js copy and report only set texture maps under J525.
- Carry a zone’s platform navmesh when it is present in static assets and omitted from mounts.json.
- Use the generated minimap for a composed shard output.
- Support world.music({ own: true }) so Mossgate and other shards can carry their own piano slots.

## v0.9.0 (2026-11-27)

- **Breaking:** Run `wildshard migrate` to add `shardVersion` and resolve any mismatch with `package.json`.
- Keep texture sources as images. The cook produces desktop KTX2 and phone ASTC, and new packs refuse carried KTX2.
- Preserve the authored version in both the draft and prepared `cook.json` so the cooked header keeps its hash.
- Let boot recipes name a zone’s glTF model folder by URL and prepare with the matching engine staging client.
- Pin the author tools to engine 0.1.99-next.6385c3d0 and shard-format 0.82.3.

## v0.8.1 (2026-11-26)

- Resolve shared kit art from the bundled CLI, including sky and ground mounts (ab504755).
- Read each zone’s own navmesh, audio and sky paths (04094314).
- List rebased and day-old worktrees in the kit (a2a963e6).

## v0.8.0 (2026-11-26)

- **Breaking:** kit's MeleeProfile drops legacySlot and its Slot type parameter; `wildshard upgrade` runs the 0.8.0 migration.
- A weapon plays as its declared item id: write MeleeProfile<Icon, Touch>, and drop legacySlot from weapon rows (GUIDE migrate-0-8-0).
- Every package pins @wildshard/engine 0.1.96 (npm latest, no prerelease) and shard-format 0.80.0.
- @wildshard/sdk/headless/scripts/zone-entry.mjs reaches engine's enterZone from a shard repo's headless tests.

## v0.7.0 (2026-11-25)

- **Breaking:** Node 26: engines.node is now <27 and --experimental-transform-types is gone; `wildshard upgrade` runs the 0.7.0 migration.
- **Breaking:** the species book re-export is removed; a shard repo test that imported it reads its own fixture instead.
- Every package pins @wildshard/engine 0.1.93-next.4daadc70 (strip-only engine) and shard-format 0.79.3.

## v0.6.2 (2026-11-25)

- A shard's hero no longer goes stale when the kit re-stamps tooling: a top-level `src/scripts/` or `test/` is not hero content.

## v0.6.1 (2026-11-25)

- Shards build on shard-format 0.79.2: grass card clumps may be left out, all of them or none.
- `wildshard new --template blender` works on the new format, from a seed the sdk now ships itself.
- `prepare` names the engine's longest boot operations when an entry is slow or refused.

## v0.6.0 (2026-11-25)

- **Breaking:** `build-shards` refuses a map input that names no file; `wildshard upgrade 0.6.0` drops such inputs.
- `wildshard update` runs the repo's own `agents:sync`, so a kit repo's check passes straight after an upgrade.
- `wildshard check` refuses @wildshard packages pinned at different versions, and names the pin to move.
- The 0.5.0 migration now lists the old `public/` paths left in code, tests and map inputs under `src/`.

## v0.5.1 (2026-11-25)

- `wildshard upgrade` keeps a repo's `engines.node` upper bound (`>=24.18.0 <25`); 0.5.0 wrote `>=24.18.0`, which let CI pick Node 26.

## v0.5.0 (2026-11-25)

- **Breaking:** a shard repo's `public/` moves into `src/static/`, builds go to `out/<slug>`; `wildshard upgrade 0.5.0` moves it.
- Every command says when an sdk migration has not run in a repo, and `wildshard migrate` runs it.
- `wildshard upgrade` moves a repo to a new sdk in one step; `update --pins` still works as its old name.
- `wildshard status` shows the installed sdk and any pending migration, and new repos show it at session start.
- `wildshard new --empty` starts from a blue sky over flat green ground instead of a gray void.

## v0.4.34 (2026-11-25)

- A shard publish that stalls while the zone loads now says what the page was waiting on, and stops at once on an engine error.

## v0.4.33 (2026-11-24)

- Hero shots refuse a mostly black capture instead of uploading it.
- SDK releases reach npm faster: a release reuses the main checks it already passed.

## v0.4.32 (2026-11-24)

- Far views keep each zone's landmarks in sight and no longer show a flat grey wall in their place.

## v0.4.31 (2026-11-24)

- Shards build on shard format 0.78.0 and name the oldest engine that can draw them (0.1.84), so none lands on a grid too old to show it.
- Far views keep their impostors when a zone runs over the 1.6 MB far memory target; the build warns instead of dropping them.
- Wildshard's own zones ship their own far view from the shard repo.
- Scenes can place world fields and emitters.
- Uploads judge memory by the catalogue's armed word, and re-uploading bytes the server already holds carries on.

## v0.4.30 (2026-11-24)

- Shards build on shard format 0.74.1, including the new quest primitives.
- Publishing from GitHub Actions no longer rewrites the hero stamp.
- New shards seed from a whole Brasscap export.

## Unreleased

- Shards build on shard format 0.74.1, including the new quest primitives.
- Publishing from GitHub Actions no longer rewrites the hero stamp.
- New shards seed from a whole Brasscap export.

## v0.4.29 (2026-11-23)

- Shard builds produce the same assets on Intel and Arm.
- Uploads keep the recorded hero look when untracked files are present.
- Shard authors can load skin playback through the SDK.

## v0.4.28 (2026-11-23)

- SDK builds record the observations that each zone edge declares.
- Rig baking and game types have headless SDK entry points.
- Builds write both platform plans when the shard format supports them.

## v0.4.27 (2026-11-23)

- Shard writers use the new save revision field.
- A creature trail can name the creatures that belong to it.
- Shard tests can import the headless scripts with type information.
- Shard updates keep the SDK’s exact engine version pinned.

## v0.4.26 (2026-11-23)

- Shard authors can build the new shard format and prepare it locally for the current game.
- The hero capture follows the built shard, so the upload keeps the image for the world it ships.
- The example quest uses the shard's declared currency.

## v0.4.25 (2026-11-21)

- New shards typecheck out of the box: three's types come pinned, and the starter template passes its own typecheck.
- Painted board text squeezes to fit its width, as a browser canvas does.

## v0.4.24 (2026-11-21)

- One update moves the SDK, shard format and engine together; check refuses any other format or engine version.
- New shards typecheck out of the box, and painted board text squeezes to fit its width.
- New test helpers let shard tests run a proof or a quest without importing the engine.

## v0.4.23 (2026-11-21)

- Mirror Salt keeps personal finds and parked vehicles when its world is built and played online.
- Local shard previews show the cooked map alongside their authored world.
- Mossgate plays its score and carries quest beats into the zone.

## v0.4.22 (2026-11-20)

- Use engine v0.1.59 for default shard preparation, with the native AAC fix for phone WebKit.
- Refresh the stamp on unchanged curated hero art when a shard's content changes.

## Unreleased

- A curated hero no longer blocks a build after a content change: when its images are unchanged the build re-stamps
  `hero.json` itself.

## v0.4.21 (2026-11-20)

- Bake separate phone skins and maps for creature variants while preserving desktop looks.

## v0.4.20 (2026-11-20)

- Preserve exact npm next engine pins when uploading to staging.

## v0.4.19 (2026-11-20)

- Passive creatures flee when provoked after conversion to declared rows.
- Shard builds write the authored level look into the look section.
- Builds include required hull maps before the assets that depend on them.

## v0.4.18 (2026-11-19)

- Use engine 0.1.53 and shard format 0.55.0.
- Convert a hunting species with only some of its motion numbers to rows.
- Give a hull look rigid parts, such as a thrall's extras and their glow.
- Place vehicles and docks in a scene with world.vehicle and world.dock.
- A scene's Water draws its surface.

## v0.4.17 (2026-11-19)

- Use engine 0.1.50 and shard format 0.48.0.
- Run `wildshard dev` and `wildshard watch` worlds in Node on loopback.
- Name each creature decision strike once, so declared decisions pack cleanly.
- Leave creatures out of a hand-written seed.
- Print the preparation recorder's last output when it fails.

## v0.4.16 (2026-11-19)

- Define scene moves and spots directly in `defineShard`.
- Include the Template creature decisions used by Mossgate.

## v0.4.15 (2026-11-19)

- Use engine 0.1.47 and its released preparation client.
- Bake scene creatures as one skinned mesh per skin.
- Keep the upload deadline and read-only resume command from 0.4.14.

## v0.4.14 (2026-11-19)

- A slow upload prints its resume command and finishes waiting before the publish job runs out of time.
- Read an upload verdict on another machine with only its upload ID.

## v0.4.13 (2026-11-18)

- Fresh starter shards prepare with the released engine v0.1.46 client, which loads the boar skin.

## v0.4.12 (2026-11-18)

- Built on shard-format 0.43.0: grapple mode profiles, a strike row's overshoot and fur strands are admitted.
- The format's JSON schemas export again with the grapple rows' read-only lists.

## v0.4.11 (2026-11-18)

- `world.creature` makes a serpent from a `trail` row, and a `clipMap` says which clip plays each state or ability.
- Rigged hulls keep the hull book's look: maps, fur sheen and rim or a painterly surface, a pressed flap, a skin per variant.
- Species programs turn into plain layered creature rows (`@wildshard/sdk/species/toRows`).
- Built on shard-format 0.41.0: legless flyers and camelCase species ids in spawns are admitted.

## v0.4.10 (2026-11-18)

- Prepare and preview tiered shard products with the exact engine v0.1.44 author clients.

## v0.4.9 (2026-11-18)

- Nine Dragon Stack scenery takes less graphics memory with compact slabs.

## v0.4.8 (2026-11-18)

- A `world.part` vehicle (the land-sail) has a hull now: its solid meshes stop players on foot and ride with it, never blocking its rider.
- The hull needs an engine with `3165a100` (v0.1.43 or later); an older engine leaves it off, so nothing changes there.

## v0.4.7 (2026-11-18)

- `@wildshard/kit` really is on shard-format 0.26.0 now (0.4.6 still pinned 0.28.0), so builds stop failing on "Named JSON provenance".
- Drop any `pnpm.overrides` that forced kit's shard-format; one format version is now enforced across all six packages.
- Kit's breath, shoot, throw and spit templates wait until every package moves to a newer shard format together.

## v0.4.6 (2026-11-18)

- Cut from main before the kit fix landed: `@wildshard/kit` 0.4.6 still pins shard-format 0.28.0. Use 0.4.7.
- `wildshard build` folds browser-only fallback imports out of a generator's Node bundle instead of refusing it.

## v0.4.5 (2026-11-18)

- `wildshard update --pins` renames more of engine 0.1.35's headless names in a shard's tests, imports inside a function included.
- `wildshard prepare` and `wildshard dev` fetch the clients of the engine actually installed, so an engine override is respected.
- `wildshard check` refuses a creature over 64 bones or 16 hit volumes and warns past its size class's triangle and texture marks.
- `world.creature` builds a skinned creature from a group of named bones; the bake kit can shrink a creature's mesh for the phone.

## v0.4.4 (2026-11-17)

- wildshard dev builds shards whose generators read /assets/ inputs, and serves the shard's public assets.
- wildshard build-shards prepares Basis again when installed from npm (the sdk no longer looks for the engine).
- update --pins keeps a newer shard-format pin and moves the CI tests and lint config to the split packages.

## v0.4.3 (2026-11-17)

- `wildshard new` pins the sdk and `@wildshard/cli` at a release npm has, so a new starter always installs.
- `wildshard check` accepts a shard's imports from `@wildshard/dev` (the map rest, the native raster), where `update --pins` moved them.

## v0.4.2 (2026-11-17)

- A scene part can be a vehicle a player boards and steers: `world.part(..., { panel, vehicle })`, with an optional wind push for a sail.

## v0.4.1 (2026-11-17)

- `wildshard update --pins` moves a shard onto the split packages: it pins `@wildshard/cli` and fixes moved imports.
- A shard whose tests import the engine keeps it as a dev pin that moves with each release.

## v0.4.0 (2026-11-17)

- The `wildshard` command now comes from `@wildshard/cli`: one install brings build, upload and the local game.
- `wildshard build` runs the engine-free `@wildshard/build`, so building a shard never loads the engine.
- New shards pin `@wildshard/cli` instead of the engine; kit, upload, build and dev publish with the sdk.
- Race shards name their resets, and sockets leave shared colliders (Mirror Salt, Glowfen and raft fixes).

## v0.3.9 (2026-11-16)

- Async uploads show cooking and activation progress, with full refusal reports.
- Inspect an async upload with its status command, or use --no-wait to return with its ID.
- Uploads warn when the API holds a shard back from placement.
- New Mossgate templates have flatter entrances and chests that pay on interaction.

## v0.3.8 (2026-11-16)

- `wildshard prepare` and `dev` use engine 0.1.32, so a shard with its own runtime prepares and publishes.

## v0.3.7 (2026-11-16)

- `wildshard prove` and `check` play a stand-still proof tape on the Template again instead of refusing its Wasm imports.
- A shard's baked map rebuilds when the sdk code that bakes it changes, not only when its own files change.
- The sdk's species and engine types match engine 0.1.31 and shard format 0.12.0 again.

## v0.3.6 (2026-11-16)

- A scene shard's lanterns can hang and swing (`hang`), and a touchable part is a body players push, like Mossgate's crate by the gate.
- A proof tape can talk to an NPC, pick a choice and check what the player carries (`requiredItems`); the GUIDE shows how.
- A shard config that imports the sdk's boot inventory builds again (it split into two modules on 0.3.4 and 0.3.5).
- Built on engine 0.1.31 and shard format 0.12.0.

## v0.3.5 (2026-11-16)

- GUIDE section 2b shows how to write a scene shard, and the GUIDE explains uploading from a shard repo's Actions.
- `wildshard grid` prints which grid cells are taken and which are free on a channel.
- A scene shard's player starts with the iron sword; the scene template's grass and ferns are detail layers.
- `prove --help`, the GUIDE and the proof-tape refusal show a tape's shape.
- `new` prints its next command, `check` prints no Node warning, and the road, synth and manifest refusals say what to change.

## v0.3.4 (2026-11-16)

- Upload with the account credential saved by wildshard account, without a creator private key (MU2).
- Bound prepare's headless WebKit startup and explain the installer fallback before fetching its client (MU3).
- Capture a scene shard's hero without requiring a manifest (MU1).
- Return to the shard after a dev save, and allow the same tab to re-enter without a missing packs book (MU4).
- Boot the watch page and show part edits without reloading, including with a capped frame rate (MU5).

## v0.3.3 (2026-11-16)

- `wildshard hero` works on a scene shard with no manifest.json; the next build's card wears the capture.
- Every `wildshard hero` refusal is one `[hero-<rule>]` line with its fix, never a stack trace.
- A creature can be written in three.js: `creatureGlb` turns bones, meshes and clips into a skinned rig.
- `world.trigger` and `world.interact` place quest triggers and interactions at a scene node.
- A two-sided three.js material (grass, ivy and fern cards) is two-sided in the built shard too.

## Unreleased

- A creature can be written in three.js: `creatureGlb` turns a Group of named bone nodes, meshes and
  AnimationClips into a skinned GLB rig, `creatureSkin` writes its skin rows, and a PointLight under a
  bone becomes a look lamp that follows the creature (`creatureLampRows`, shard-format v0.5.9).
- `world.trigger` and `world.interact` place quest triggers and interactions at a scene node.
- A two-sided three.js material (grass, ivy and fern cards) is two-sided
  in the built shard too: `wildshard build` used to drop the back faces
  that `wildshard watch` and three.js draw.

## v0.3.2 (2026-11-15)

- A panel part's material is one draw, even where it crosses a tile
  edge; a panel past 18 MB is refused by part name at build, with
  the fix, instead of failing at upload.
- Fixed: a source shard with several outputs (Open Plots) builds each
  output's shard file again: the hero check no longer looks for the
  source's own card in an output that wears its own.

## v0.3.1 (2026-11-15)

- New: a three.js scene shard now carries alpha cards and decals,
  sprites and points as one draw each, declared motion (flicker,
  pulse, sway, uvScroll), TSL materials and a painted sky
  (`world.sky`). A still `InstancedMesh` stays instanced.
- New: `world.part(name, build, { panel: 'my.gate' })` makes a part a
  panel: its meshes and solids hide together when a `targets.panels`
  row says so, as a gate that opens.
- `wildshard watch` takes look edits live in under 0.1 s, ground edits
  in about 0.12 s, and restarts the simulation for a quest edit, keeping
  the player where they stand. On engine 0.1.21 it draws parts with
  lamps or water (they were refused as a duplicate frame observer).
- Fixed: scene colours leave in sRGB and the ground is a lit PBR
  surface, so scene shards are no longer too dark and saturated. The
  sdk moves to engine 0.1.21 and shard-format 0.5.7.
- New: behaviour scripts import `./wildshard`, a prelude that reads
  state and events and writes commands by name, so a script holds no
  memory addresses. The Template's door is written on it.

## v0.3.0 (2026-11-14)

- Breaking: the sdk moves to shard-format 0.5.3 and engine 0.1.19.
  shard-format 0.5 renamed its modules: `@wildshard/format/product`
  is now `shardfileAssets`, `productValidation` is
  `shardfileValidation`, `productAudio` is `shardfileAudio` and
  `directorProduct` is `directorDocument`. A shard source that
  imports one of those changes the path; `wildshard update --pins`
  moves the pins.
- New: write a shard as a three.js scene (`@wildshard/sdk/scene/shard`)
  and run `wildshard watch <source>`: each edited part swaps into the
  running page in about a second, without a reload.
- Retired: `wildshard new --template blender`. A shard is TypeScript
  three.js scene source, and Blender makes the `.glb` models it
  loads. Repos made with it still check and upload.
- New: `three` is a peer of `@wildshard/sdk`, pinned exact. Every
  `wildshard` and `sharddev` command checks the installed `three`
  first and refuses, naming the version it wants and the one it
  found, so a wrong `three` fails before anything is built.

## v0.2.13 (2026-11-13)

- Fix: `wildshard prepare` with no `--base` timed out. Its preview
  served the candidate's mounted files (its `discovery.json` under
  `mounts/shardfiles/<slug>/`, and the public files it owns) from
  the wrong place, so the page's boot stopped at "Discovery of
  <slug> answered 404". The preview now serves each mount at its
  URL from where the product's `cook.json` says it is kept.

## v0.2.12 (2026-11-13)

- New: a hand-picked hero card can be marked `"curated": true` in
  `hero.json`. After a content change, `wildshard hero
  --stamp-existing` re-stamps the art already there, and a
  `--base` capture refuses instead of shooting the spawn view over
  it.

## v0.2.11 (2026-11-13)

- Fix: `wildshard prepare <folder>` with no `--base` now finds
  engine's preparation client on its own release, so an author
  needs no `WILDSHARD_PREPARATION_CLIENT_URL` and no engine checkout.
- Engine moves from 0.1.17 to 0.1.18.

## v0.2.10 (2026-11-13)

- Fix: a recording the build re-encodes now gets a new name, the
  hash of the bytes it serves (`island-calm-05125ed8.m4a` becomes
  `island-calm-3d097258.m4a`), so a returning player never keeps
  the old file from a year-long cache. The shard's own sfx.json and
  music.json follow the new names, and the build refuses a product
  that still names an old one.

## v0.2.9 (2026-11-13)

- Change: the sdk installs engine 0.1.17 and the shard format 0.4.9
  from npm, not from GitHub, so `npm install @wildshard/sdk` works
  with npm alone and needs no git. A new shard repo pins both from
  npm too.
- Engine moves from 0.1.16 to 0.1.17.

## v0.2.8 (2026-11-13)

- Fix: a shard kept at a repo's `src/` (one shard per repo) builds
  again when its `mounts.json` names files under `public/`. The
  build, `wildshard hero` and the map baker now find the repo root
  from either layout, not only from `src/shards/<slug>/`.
- Fix: the `generator-imports` lint rule now checks a shard at `src/`
  as well as one at `src/shards/<slug>/`.

## v0.2.7 (2026-11-13)

- New: `wildshard dev .` works from an npm install. Its first run
  fetches engine's dev client once (about 300 MB) into
  `~/.cache/wildshard/dev-client/`; the page reloads when you save.
  Ctrl-C stops it and frees the port.
- New: `wildshard hero . --base <url>` captures your hero from the URL
  `wildshard dev` prints, so you need no engine checkout for it. A new
  shard's generated card becomes `card/thumb.jpg`, `card/portrait.jpg`
  and `card/landscape.jpg`.
- Fix: the `dev` page no longer logs a 404 for `programs/<slug>.json`.
- `check` now checks each output a shard declares.

## v0.2.6 (2026-11-13)

- Fix: `wildshard update --pins` now works on the shard repos that
  list the sdk as `@wildshard/sharddev`, by a GitHub commit or tag pin
  or an `npm:@wildshard/sdk@<version>` alias. It keeps the repo's sdk
  name and pin style: a commit pin moves to the commit the release's
  `v<version>` tag names, a tag pin moves to the new tag. If that
  release has no tag on GitHub, it refuses and tells you to pin
  `npm:@wildshard/sdk@<version>` instead. `wildshard update` takes
  those repos too.
- Fix: `update --pins` now also moves the `pnpm.overrides` entries
  for the packages it moves (such as `@wildshard/format`), so the old
  version no longer stays installed.
- Fix: the long `wildshard cache counters` line no longer ends every
  `wildshard` command; set `WILDSHARD_CACHE_REPORT=1` to see it.
- To upgrade from sdk 0.2.4 or later, commit your work, then run the
  newest CLI once (older CLIs cannot do this move themselves):
  `pnpm --package=@wildshard/sdk@latest dlx wildshard update --pins`.
  GUIDE.md and the `wildshard-upgrade` skill now start there.

## v0.2.5 (2026-11-13)

- New: `wildshard update --pins` moves your shard repo to a newer sdk
  in one step: npm's latest, or the one you name with
  `--pins=<version>`. It moves the sdk, engine, format, three.js and
  Node versions in `package.json`, installs them, applies the new
  sdk's fixes to your code, then runs `update` and `check`. Commit
  your work first: it refuses a repo with uncommitted or untracked
  changes (`update-pins-dirty`) or whose `package.json` is not
  committed in git (`update-pins-no-git`), so `git diff` afterwards
  shows only what the upgrade changed. If anything fails before the
  code fixes are done, `package.json` and the lock file go back as
  they were; if `update` or `check` fails after that, you stay on the
  new versions: fix what it reports, then run `wildshard check .`.
- Removed from the sdk, because no shard used them: `phasedBossFight`
  (`@wildshard/sdk/phasedBoss`), `speciesBrains`
  (`@wildshard/sdk/speciesBrains`), `ClipCtx`, `playClips` and
  `clipAnimate` (`@wildshard/sdk/species/clips`), `appendGeometry`
  (`@wildshard/sdk/kit/bakedGeometry`), and the types `PhasedBossPorts`,
  `PhasedBossFight`, `PhasedBossBody`, `PhasedBossState`,
  `RoamingBossFight` and `SpeciesBrains`. The sdk's `MeleeProfile`
  no longer has the engine's runtime `pickup` field. The data row
  types you write a shard with are all still there. If your shard
  imported one of the removed names, it no longer builds.
- GUIDE.md and the refusal messages now say to export audio as AAC
  at 48 kHz in an `.m4a` file. The old advice offered WAV, which the
  audio check marks amber.
- Fixes to the `generator-imports` lint. It now accepts an exported
  sdk path with a suffix such as `?raw`, so an override that turned
  the rule off for such an import can be dropped after upgrading; an
  engine path with a suffix, such as `@wildshard/engine?raw`, is now
  refused. It also refuses an import path with a percent-escape such
  as `%2e%2e` or `%2f`, a backslash, a tab or a newline, which could
  reach another shard's files unnoticed: write the path plainly.

## v0.2.4 (2026-11-13)

- New: `wildshard update`. After you move to a newer sdk, run it in
  your shard repo to rewrite GUIDE.md and the four `wildshard` skills
  from the sdk you now have installed. Edits you made to those files
  are lost, so keep your own notes in AGENTS.md.
- `wildshard new` also writes files for coding agents: AGENTS.md,
  CLAUDE.md (which points Claude Code at AGENTS.md) and
  `.agents/skills/` links, so Codex sees the same skills. `update`
  adds any that are missing to an older repo and leaves the ones you
  changed alone.
- Each refusal now points at the right rule, picked from the error's
  own code, and GUIDE.md has a heading for every rule, 17 of them new
  (for example a broken `shard.json` is now `shardfile-index`).
- Audio checks are stricter, and a shard that uploaded before may now
  be refused. An audio file saved as FLAC, AIFF, Ogg, MP3 or another
  format the game cannot play is now red, and every audio file counts
  toward the shard's audio size limit (amber over 6 MB, red over
  10 MB). Export such files again as AAC at 48 kHz in an `.m4a` file.
  `build` prints each audio finding with the rule that explains it.

## v0.2.3 (2026-11-13)

- The toolkit is now called `@wildshard/sdk`, and this is its first
  real version on npm: `npm install @wildshard/sdk` instead of a
  GitHub link. The command is still `wildshard`.
- `wildshard new <dir>` now writes a whole shard project, ready to
  install, with a README and the wildshard agent skills;
  `--template blender` starts a hand-written shard that needs no sdk
  at runtime.
- `wildshard build` now writes the `.shardfile` itself (there is no
  separate pack step) and re-encodes music and sound effects to
  smaller AAC files (sound effects go mono unless marked stereo).
  `wildshard check` runs every check in one go and gives one verdict.
- Uploading changed: `upload` needs `--channel staging|prod`, a build
  that went through `wildshard prepare`, and your account key (make
  one with `wildshard account <email>`). `wildshard whoami` shows the
  key's account, `wildshard delete <slug>` deletes a shard you own,
  and `upload --no-place` uploads without putting it on the grid.
- `wildshard help` and `wildshard <command> --help` explain every
  command, refusals name the rule that failed and how to fix it, and
  GUIDE.md is the full author's manual.
