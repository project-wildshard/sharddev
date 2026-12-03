# The SDK gaps the shard lint bumps found

> Written by: Claude (lane opus-dev-tools, meta DEV-TOOLS DT3c)

DT3b moved the shards onto the SDK's lint base, which turns
`no-hand-graph` on everywhere (D6). Two shards could not obey it, and two
more SDK faults showed up on the way. This fixes the SDK half; nalati
and open-plots convert after the release.

- `graph()`'s `post` stage took only `colour`, so nalati's grade pass,
  which hands the scene's alpha through, could not be written in TSL.
  It now takes `post: { colour, alpha }`; engine's GLSL reads
  `stages.post.alpha` as the pass's alpha, as it did from the hand graph.
- `meshMap` had no name, and open-plots' landmark and poster graphs
  bind `colourOrVertex` by name (the bake looks for that name to bind
  the mesh colour at runtime). `namedMeshMap(name)` writes
  `{ op: 'meshMap', name }`, one graph node per name. The poster also
  needs `effectState` (`fog: false, output: 'colour'`), as do two pool
  graphs, so `graph()` passes an `effectState` through as written.
- `wildshard check` ran oxlint without the repo's `oxlint-tsgolint`, so
  a config asking for type-aware lint failed with "Failed to find
  tsgolint executable". The lint plan now finds it the way repo-kit's
  `bin-tools.mjs` does (the env path, a normal install, or the
  `binDependencies` pin through `npr which tsgolint`) and runs
  `--type-aware` with `OXLINT_TSGOLINT_PATH` set. A repo's own
  `"typeAware": false` keeps it off; a config that asks with no helper
  installed is a skip that names `npr install --frozen`.
- `update` (and so `upgrade`) wrote `CLAUDE.md` back into repos that
  repo-kit had removed it from. repo-kit keeps `AGENTS.md` alone; an
  agent-sync repo now gets no `CLAUDE.md`, and one it still keeps is
  left alone. A default-layout repo from `wildshard new` is unchanged.

Proof by writing the hand graphs with `graph()` from this tree and
comparing to the hand JSON (after `validateGraph`): open-plots'
landmark, landmarkDusk, landmarkNoon and landmarkCrimson come out with
the same node ids and nodes (only key order differs), and poster is
byte-identical. nalati's grade graph is the same expression tree except
node `c3`, where the hand graph's `clamp(c2, 0, 1)` is `saturate(c2)`
from `graph()`, which reads every clamp to 0..1 as saturate.
