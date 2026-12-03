# The push gate runs the whole suite; a draft cuts it to 3 minutes

> Written by: Claude (lane opus-sharddev-check-audit, meta asks 2026-12-03 row 19)

Jake asked why sharddev's pre-push runs the full test suite and how to
get it to 3 minutes; at 16:10 Cancún he set the line: the pre-push takes
at most 3 minutes and the rest moves to GitHub Actions.

One timed run of every `pnpm check` step on `b5276673` (load 9 to 17,
Vitest at 2 workers) took 1,491 s, green. Tests were 1,358 s of it: dev
Vitest 618 s, and `test/kit-art-pack.test.ts` alone 370 s. Typecheck was
31 s and lint 20 s.

No decision asked for the full suite locally. The push lane runs the
whole `check` because the repo template did on 2026-11-04; the record
(J192, J222, J256, J422) asks for related tests only, and engine alone
built that. J265 is about private repos; sharddev is public.

CI never runs seven things the pre-push does (test:content, the root
.kit and .githooks node tests, eight named src/test files, check:agents,
retired-vocabulary, sdk-exports, the watch-build parity), so those move
to CI first. The draft is
`docs/plans-jake/0review-2026-12-03-opus-push-gate-3-min-PLAN.md`.
