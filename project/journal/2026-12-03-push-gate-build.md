# Building the 3-minute push gate

> Written by: Claude (lane opus-push-gate, meta asks 2026-12-03 row 22)

Jake approved the push-gate plan at 17:27 Cancún with D1 to D6. D5 made
it sharddev only: the `check:push` switch goes in sharddev's own
`.githooks/run-checks.mjs` (already a repo-kit local variant), not in
the kit, and PG8 (the other repos) is dropped. The plan drops its
`0review-` prefix and builds, CI first: nothing leaves the local gate
before CI runs it green.
