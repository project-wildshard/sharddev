# Clean template guards (CT2, CT3)

- CT2 `packages/dev/test/ci/new-quiet.test.mjs`: the installed CLI runs
  `new` on the real template, then `check` and `dev`, and fails on any
  budget line. On main (sdk 0.9.9 lines) check printed 173 and dev 50.
  At `plan/zsl` a820bac0 with dev on engine 0.1.100, check printed 88
  (44 warnings, each with its fix line) and dev refused the `merged`
  tile key. That is the red with dev pinned to engine 0.1.100. It runs in
  about 35 s, so it joins the installed-author CI step.
- CT3 `packages/dev/src/sharddev/formatLines.test.ts`: the sdk's format
  and the engine's (the one check's report reads) must agree on the tile,
  far, library and view lines and the merged tile key. Green on main
  (0.82.8 and 0.82.4 have one line set); at `plan/zsl` it names six lines,
  0.82.12 against 0.82.4. A stubbed older copy pins the message.
- The CHANGELOG header and docs/dev.md now say a format pin that moves
  a line needs an engine pin on the same lines.
