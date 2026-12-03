# Type-aware check only where a tsconfig gives types; kit ships three's

> Written by: Claude (lane opus-dev-tools, meta DEV-TOOLS DT3b and DT3c)

sdk 0.9.14's `wildshard check` lints type-aware with the repo's
`oxlint-tsgolint`. Moving the twelve shards onto it found two SDK
faults.

- `@wildshard/kit` listed `@types/three` as a dev dependency only. In a
  shard repo (pnpm's isolated graph) the kit's three imports then had no
  types, and type-aware lint read every value from them as `error`
  typed: hundreds of no-unsafe-* findings. shard-pine-hollow and
  shard-driftwood each added a pnpm `packageExtensions` line giving the
  kit `@types/three`. The kit now depends on `@types/three` itself, as
  sdk, build and dev already did, at three's one version (0.186.0). A
  test in `own-peers.test.mjs` holds it: every package that uses three
  depends on `@types/three`, and both pin one version.
- Type-aware lint gives a file no tsconfig includes an inferred program
  with default options, where the repo's imports don't resolve, so
  driftwood's 8 such files (keeperRows, physics, solidRows.test, ...)
  got 104 error- and any-typed findings its own type check never sees;
  its CI21 retention check forbids widening its tsconfig. oxlint and
  tsgolint have no switch for this (`--tsconfig` only overrides import
  resolution), so the lint plan now works out which source files a
  tsconfig.json program holds: the tsconfig.json files above each file
  up to the repo root, each program's files with what they import, and
  their references (TypeScript 6's API, file graph only, no lib). The
  type-aware run ignores the rest; a second, plain run lints only them.
  Both runs walk the folder, so `.gitignore` and the config's ignores
  hold in each (oxlint lints an explicitly named file even when it is
  git-ignored, so passing the files by name was out). The lint line
  says how many files type-aware lint skipped and why.

Proof on clean clones at origin/main with the working tree packed
(`release-workspace.mjs pack`): driftwood's `wildshard check src`
passes (lint notes 220 files skipped), and a planted floating promise
in `src/generators/lookout.ts`, which its src tsconfig names, is
refused by `typescript/no-floating-promises` and
`typescript/require-await`. pine-hollow with its kit `packageExtensions`
line removed fails 117 lint findings on npm 0.9.14 (handsPool,
creatureLofts, thrallExtras, all tsconfig roots) and passes on the
pack.

Driftwood's split is large: 220 of its source files are in no
tsconfig, so they lose type-aware lint until the shard widens its
tsconfig, which is the shard's call, not check's.
