# New plans get one file name

> Written by: Claude

repo-kit's plan name check, folded in by hand: sharddev keeps its own
`.githooks/check-index.mjs` for the 5 MB blob cap, so the kit sync
leaves it alone. The same three hunks the kit's copy gained now sit
here: import `plan-name.mjs`, drop the old warn-only regex, and refuse
a new plan not named `[0review-]<date>-<model>-<slug>-PLAN.md` (escape
hatch ALLOW_PLAN_NAME=1). The cap is unchanged. The plan gate test is
the kit's, as stamped on the lean layout, and passes 25/25.
