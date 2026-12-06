# The sample shards' scripts move to ABI v2 (WASM-HOST H13)

opus-wasm-core's share of H13: every shard script outside Nalati, the
sample shards here included, moves to v2.

- The disk scenario harness (`diskScriptScenario.ts`) admitted every
  decision module as ABI 1. The engine's `DecisionHost` already runs an
  abi '2.0' row through `DecisionModuleV2`, so the harness now admits a
  '2.0' row by `decisionContract(row)` and runs it unchanged. Sky Reach's
  Roc scenario (phases, save, restore, fuel) passed through a local copy
  of the fixed harness before this landed; shard repos pick it up with
  the next sdk.
- Mossgate's Warden and Gritmaw rows are on '2.0'. The Warden's scenario
  test is the proof: the same beats, phases, save and death on v2.
- `script-abi-samples.test.ts` compiles each sample row from its own
  source under '1.0' and '2.0' and admits both (R2-09), with registries
  numbered from the row's own alias targets. The next samples join its
  list as they port.

## Later: the Mossgate hero went stale (main red, fixed forward)

- Moving the Warden and Gritmaw to 2.0 changed Mossgate's built content,
  so its hero stamp no longer matched and main's Mossgate builds
  (cooked-templates-contract, ci products) refused it as hero-stale.
  The performance report's REFUSED line (missing execution samples) is
  the same at 1.0 and is not what failed.
- Fix: the hero is captured again from `wildshard dev` (same view).
- Guard: `push-check.mjs` now builds every template that carries a hero
  when a push changes any package's src (8 s warm), so a stale hero is
  refused before main, not after.

## Later: the scene state module moves to ABI v2

- A scene's `sets` prompts compile to one generated server script bound
  to the player (`scene/state.ts`). It was an ABI v0 module (`on_tick`),
  so every scene shard carried one: the engine census lists Mossgate's,
  Mirror Salt's and Glowfen's `sim/sim` modules.
- It is now written on the numeric frame (`./sdk/as/wsNumeric`,
  `onTick`) and compiled by `ctx.compileNumericScript`, one page; its
  contract rides in `sim/modules` as `scene.state`, as pastel-plain's
  behaviour does. The engine's script lane takes it unchanged (server
  lane, engine f2373e9ad); the state test's server run is the proof.
- The sim budget still reserves the two pages the v0 module took, so
  no shard's budget moves.
- Guard: the state test asserts the module exports `ws_step` and never
  `on_tick`. Mossgate's hero is stamped again (its content moved).
- Mirror Salt and Glowfen pick this up with the next sdk.

## Later: view return rows project to v2

- Pine's `pine.ambient` is a view return row only `page.life` runs. H13
  leaves no 1.0 row in a shipped shard, so it needs a v2 form; its shape
  is a projection's (fields in, channels out), so it becomes a view
  projection rather than a v2 view module.
- `compileReturnProjectionV2` takes a `view` row as it takes a `sim`
  one; the format (shard-format d77fbca) admits a `view` project row in
  `actors/return-scripts`, which the engine's server already drops.
- `sideRefusalLines` mirrors the format: a page-only programme carrying
  `v2` answers to the project row naming its module, which must be
  `view`. Tests: `return-projection-v2-view.test.ts` (the candidate
  answers as its witness on the page) and `side-refusals.test.ts`.

## Later: ink-cel-valley's scripts on ABI v2

- ink-cel-valley shipped three committed ABI v0 modules: the door
  (server script lane), the item hook and the idle client script. Their
  sources were pastel-plain's before c7d23d57 ported those, so ink takes
  pastel's v2 sources and its build path: `generators/behaviour.ts`
  compiles them with `ctx.compileNumericScript` and declares each in
  `sim/modules`; the old blobs, `door.json` and the v0 hashes in
  `items.json` and `clientScripts.json` give way to the built ones.
- Engine `f2373e9ad` (script-hosts-v2) proves these three v2 sources
  against their v0 twins in each real host. Locally: the template
  builds, runtime-files and ink's template determinism pass.
- Guard: `script-abi-samples.test.ts` refuses any sample shard `.as`
  that exports `on_tick`.

## Later: the v0 mover kernels go

- H13 says the v0 mover kernels (`moverPrograms.ts`) port or go. Every
  shard's mover bake is `execution: 'native'` (Brasscap, Driftwood,
  Dunes, Pine, Sky Reach; the samples too): the row's module is the
  driver's fixed identity (`MOVER_DRIVER_MODULES`) and no product ships
  a kernel, which is why the engine census never listed one. So they go:
  `moverPrograms.ts`, `compileMovers.ts` (and its export), and the dead
  `commons/scripts/abi.as` and `bridge.as` (a copy of the hinge kernel
  nothing read).
- `scripts/bake/movers.mjs` refuses a guest (non-native) bake.
- `mover-lifecycle.test.ts` ran its hinge and bucket through the v0
  kernels; the same assertions pass on native movers.
- Left for the cutover format: `MoverBakeSchema` and `MoversSchema`
  still admit a guest mover row; the engine's guest mover path goes
  with the deletion.
