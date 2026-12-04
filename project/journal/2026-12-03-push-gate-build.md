# Building the 3-minute push gate

> Written by: Claude (lane opus-push-gate, meta asks 2026-12-03 row 22)

Jake approved the push-gate plan at 17:27 Cancún with D1 to D6. D5 made
it sharddev only: the `check:push` switch goes in sharddev's own
`.githooks/run-checks.mjs` (already a repo-kit local variant), not in
the kit, and PG8 (the other repos) is dropped. The plan drops its
`0review-` prefix and builds, CI first: nothing leaves the local gate
before CI runs it green.

Built by meta-59 itself (Jake's /goal: "no subagents do it yourself"),
CI first. PG1 adds every member of `pnpm check` that only the pre-push
ran to ci.yml's `check` job (kit content tests, the root `.kit` and hook
tests, eight named gate tests, check:agents, retired vocabulary, sdk
exports); each ran green locally first, one at a time (the hook tests
310 s at load 14). PG2 moves the watch parity into `products (browser)`
on SwiftShader (D3): off a Mac `parity.mjs` launches
`--use-angle=swiftshader`, and `WS_PARITY_REQUIRED=1` makes a skipped
comparison red there, so CI can't pass by not comparing. PG3 to PG7:
`run-checks.mjs` runs `check:push` with the pushed range's files and a
mode (docs, related, ci-only), prints step times and writes an AMBER
receipt over 180 s without blocking (D2); `src/scripts/push-check.mjs`
is the gate (full typecheck per D4, lint and format of the change, the
cheap checks, then `vitest related` and the node tests that name the
changed file); `test/hosted-only.json` holds the files over 20 s
(J222), the hook suites over 40 s included; `pnpm check` now refuses a
lane unless `CI=true` or `WS_FULL_SUITE=1` (PG7).

The gate measured by hand before it went live, load 11 to 12: a one-file
change to `bake/annulus.ts` ran typecheck 25.7 s and one related test,
49.4 s in all; `bake/glb.ts`, which half the sdk imports, reached 112
test files and took 269.7 s, which D2 lets through with an AMBER line.
A planted `expect(1).toBe(2)` in the related test turned the gate red.

PG6 gives the two 12-03 timeout files that are under 20 s quiet
(`bake/whole-geometry-pacing`, `bake/group-guest-loop`) a load-scaled
limit, `src/sharddev/test/loadTimeout.ts`: the base on a quiet machine
or CI, up to 4x when the load is four times the cores. They stay local.

The lanes test for a tree with no `check:push` now asserts the push lane
ran `pnpm check` itself, not `check:push` (PG3 done-when).

The first CI run with PG1 and PG2 (a045442d) went red twice, and both
are fixed: the kit test that reads an original asset by commit needed
that commit in a one-deep checkout (CI now fetches the commits the kit
tests name), and on SwiftShader the parity page booted the phone tier
and drew no late frame in 2.5 s. Both pages now boot `?tier=desktop`,
the parity waits for three late frames per camera, and the voice tip
is hidden with the other overlays. SwiftShader and Metal both pass the
old baseline (clean green, planted roof red), so D3 needs no rebase.

The next CI run (6fec39b5) had `check` green; the parity then caught
the online "Saving, last saved" chip up in one shot of the slow runner
and not the other, so every online link notice is hidden as an overlay.

Then a screenshot passed Playwright's 30 s on the hosted runner (run
47232918416); the parity page now waits up to 120 s for a frame.

Main `ci` run 47236015438 on a47b2bc1 is green: every PG1 step in
`check`, and the parity on SwiftShader in 5 min 42 s, clean green and
the planted roof red. This note goes out alone as the docs-mode push.

The docs push timed the docs mode at 5.0 s (29 s with the clean copy).
Every row is closed, so the plan moves to `project/archive/`.
