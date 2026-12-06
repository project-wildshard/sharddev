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
