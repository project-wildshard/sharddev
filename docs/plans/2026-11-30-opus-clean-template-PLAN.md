# A new zone's dev and check print no budget line

> Written by: Claude

Handoff opus-clean-template-build 16:30 Cancún: done CT1 `6d29e9f8` (hero `9c14cc06`, CI green); branch
sharddev:plan/clean-template@1fa3056a (worktree `.worktrees/clean-template`, clean, unpushed) holds CT2 and CT3, proven
ahead: at `plan/zsl` with engine 0.1.107 (cut `7c534d5264`, built locally) the installed `new`, `check` and `dev` print
zero budget lines and CT3 is green; on engine 0.1.100 both are red; waits CT2 and CT3 on ZONE-SIZE-LIMITS landing
`plan/zsl` with dev and sdk pinned to engine 0.1.107 (that release is at staging); next CT2: `cd
.worktrees/clean-template && git fetch origin main && git rebase origin/main && WS_LANE_NAME=<lane> node
src/scripts/.kit/land.mjs`, then a Sonnet release lane for CT4 (Q55).

> **State:** in progress, approved by Jake on 2026-11-30 at 15:36 Cancún (meta onboarding grill Q53 to Q56); lane
> opus-clean-template-build builds CT1 to CT4. CT1 is on main. CT2 and CT3 are built on `plan/clean-template` and red
> at `plan/zsl` on engine 0.1.100, as they should be; they land right after ZONE-SIZE-LIMITS lands `plan/zsl` with its
> engine pin. Then a Sonnet release lane publishes the CLI (CT4).
>
> **Progress:** 1 of 4

## Why

- Jake, onboarding grill Q51 (meta `project/grill/2026-11-29-cofounder-onboarding.md`), on a new zone printing 57 to 73
  "Output budget report-only" warnings: *"the only fix is 2 i think another agent already did a lot of this. but
  basically either the sharddev checking tool needs to be clean or the template needs to be clean, like we need a mini
  plan for this"*. The grill records the goal as **zero** warnings on a new zone, by fixing the template or the check,
  never by hiding them.
- Jake, 2026-11-30 ~14:58 Cancún (meta asks 11-30 row 33): *"lets also make that "fix sharddev check + mossgate
  template" mini plan now in a new subagent planner"*. ONBOARDING ON3 (e) points here.
- Jake, 11-26 grill (meta `project/grill/2026-11-26-saga-close-out.md`): *"we dont want check to print shit, if theres a
  limit it should either be raised or respected"*.
- J439 as amended by J444: a soft line is a recorded baseline plus 10%, and new content re-records it. Jake raised
  Mossgate's lines himself with meta ZONE-SIZE-LIMITS D3, D4 and D5 (ZL10).

## Context a fresh executor needs

Surveyed 2026-11-30 ~14:50 to 15:10 Cancún: sharddev main `5e96f5e1` (v0.9.9), `plan/zsl` at `a820bac0`, shard-format
`ef5dc5f` (v0.82.12), engine main pinning format 0.82.12.

**What the published CLI prints.** `npx @wildshard/cli@0.9.9 new my-zone` in a clean HOME, then `dev` and `check .`.
The zone gets sdk 0.9.9, format 0.82.8 and, through dev, engine 0.1.100. Jake's 57 and 73 were from before ZL9's
lossless tile cuts.

| Kind of line                 | dev | check | Old line   |
|------------------------------|----:|------:|------------|
| View draws (G453 + report)   |  36 |  36+36| 150        |
| Fine tile bytes              |   7 |   7+7 | 300 kB     |
| Coarse tile bytes            |   4 |   4+4 | 200 kB     |
| Fine tile resident (report)  |   0 |     6 | 4 MB       |
| Coarse tile resident (report)|   0 |     7 | 2 MB       |
| Far resident (report + warn) |   0 |   1+1 | 1.6 MB     |
| Parts table "(all parts)"    |   1 |     1 | 150 draws  |
| same-bytes "exceeds budget"  |   1 |     1 | library    |
| AP28 lamp past 16 brightest  |   1 |     1 | 16 lamps   |

So dev prints 47 `Output budget report-only (G453)` lines; check prints the same 47 and then 61
`report: warning ... (a report-only cap)` lines, each with a `[budget-report-only]` fix line. Worst readings: view
draws 397 at the hollow, fine tile 0/3/3 1,435,169 bytes, coarse tile 1/1/1 989,603 bytes, far 1,783,300 bytes.
check also prints the unprepared-draft warning every `new` zone gets; that is not a budget line and stays.

**The verdict per kind.**

- *View draws*: the check was wrong. It counted one draw per material per tile, and the engine merges them. Jake also
  set the phone line to 320 (meta ZONE-SIZE-LIMITS D4, D5). ZL28 to ZL32 fix the count.
- *Tile download bytes and tile resident*: both. The check counted a texture shared by many tiles once in every tile
  (ZL27), the lines moved to 720 kB and 240 kB (meta ZONE-SIZE-LIMITS D5), and ZL9 trimmed the template.
- *Far resident and the library*: the lines were raised (meta ZONE-SIZE-LIMITS D3: far 2 MB, library 28 MB, ZL26). The template's library
  then reads 25.9 MB of 28.
- *Parts table*: the check was wrong. Its 150 was hard-coded; sharddev `27a86923` reads the format's 320.
- *AP28*: the template is wrong. Mossgate authors one more point light than the shardfile carries, so the extra lamp
  is already dropped and never drawn. This plan owns it (CT1).

**Before this plan: ZONE-SIZE-LIMITS, built but not landed.** sharddev `27a86923` (pin format 0.82.12) and `a820bac0`
("a fresh template prints no budget line": ZL27, ZL32 and ZL11's `template-check-quiet.test.ts`) sit on `plan/zsl`.
They land after an engine release that pins format 0.82.12 (receipts at ~14:51 Cancún: `sonnet-zsl` cutting engine
v0.1.107). Run from a scratch clone at `a820bac0`, the sdk side is quiet. `template-check-quiet` passes, and the build
prints no G453 line, no far line and no same-bytes line; the parts table reads 320.

**The gap that test does not see.** check's report step does not read the sdk's lines. It calls
`@wildshard/engine/host/checkShardfile` (`packages/dev/src/sharddev/checkProject.ts:16`, `:88`), which reads the
format copy the *engine* depends on. dev pins engine 0.1.100 (`packages/dev/package.json:72`). At `a820bac0` with that
engine, check printed 44 report-only lines on the old lines: 36 views over 150, 5 fine tiles, 1 coarse, far and
library 25,919,810 over 25,000,000. The report also failed with `Invalid key: Expected never but received "merged"`,
and `dev` refused to start (42 `[source-schema]` `merged` errors). The in-process test passed throughout. So:

- `plan/zsl` must land together with a dev pin on an engine whose format knows `merged`. This is ZONE-SIZE-LIMITS
  work, logged to it as a NOTE.
- No test runs the installed CLI's `new`, `dev` and `check` on the real template. `installed-author.test.mjs` uses its
  own small `outside-isle` fixture, and `template-check-quiet` and `template-warnings` call sdk functions in process.
  CT2 adds that test, and CT3 stops the two format copies from disagreeing again.

Code: the G453 line is `packages/sdk/src/sharddev/outputProduct.ts:91`; the report line is
`packages/dev/src/sharddev/checkProject.ts:166`; the triangle line is `packages/sdk/src/sharddev/triangleBudget.ts`
(271 k of 600 k, not hit); the far line is `packages/sdk/src/sharddev/bake/placeholders.ts:163`; the same-bytes line is
`packages/build/src/sharddev/project.ts:374`; AP28 is `packages/sdk/src/sharddev/scene/shardfile.ts:612`.

## Rows

Order: CT1, then CT2 and CT3 after ZONE-SIZE-LIMITS lands `plan/zsl` with its engine pin, then CT4.

| Row | Title                                          | Waits on        |
|-----|------------------------------------------------|-----------------|
| CT1 | Mossgate authors no lamp past the 16 brightest | done 6d29e9f8   |
| CT2 | The installed CLI's new, dev and check: quiet  | ZSL land        |
| CT3 | check and the sdk read one set of lines        | ZSL land        |
| CT4 | **Ship and verify end to end**                 | a release       |

### CT1: Mossgate authors no lamp past the 16 brightest

done 6d29e9f8 (hero 9c14cc06)

### CT2: The installed CLI's new, dev and check are quiet on the template

- **Work.** In the ring that runs the packed CLI outside the checkout, add a test. Use `installed-author.test.mjs` on
  CI, or `src/scripts/verify-packed-install.mjs` if only that one reaches the published shape. The test runs
  `wildshard new` from the real template, `wildshard check`, and the build `wildshard dev` serves, with no browser (use
  an existing build-only hook, or stop `dev` once it prints its URL). It fails on any line matching a budget pattern
  (`Output budget`, `report-only`, `over:` in the parts table, `exceeds budget`, `over the resident target`, `AP28`)
  and prints each line it saw. check must pass. The unprepared-draft warning is allowed by name.
- **Done when.** The test is on sharddev main and green on CI. A throwaway change that lowers one format line, or pins
  dev to engine 0.1.100, turns it red and names the lines. Lands after ZONE-SIZE-LIMITS lands `plan/zsl` with its
  engine pin, and after CT1.

### CT3: check and the sdk read one set of lines

- **Work.** dev's check report reads limits from the format copy the engine depends on. The sdk's build warnings read
  them from the sdk's own pin. When the two drift, one prints old lines; on `a820bac0` the report refused the new
  `merged` key. Add a dev test, run in the normal test ring, that compares the budget lines both copies export: the
  view, tile, far and library lines and the merged-draw schema. It fails, naming both versions, when they differ.
  `pinCheck.ts` and `check:bin-pins` are where pin checks live today; extend them if that fits better.
- **Done when.** The test is on main and green, and goes red when the engine's format copy is an older line set
  (proved with a stubbed copy). sharddev's release notes say an engine pin bump is needed when the format's lines move.

### CT4: Ship and verify end to end

- **Done when.** After the sharddev release that carries `plan/zsl`, its engine pin and CT1 to CT3, a clean HOME runs
  `npx @wildshard/cli@<that version> new my-zone`, then `npx @wildshard/cli dev` and `npx @wildshard/cli check .`.
  Both print zero budget lines by CT2's patterns, and check passes. The counts go in the commit body and a receipt.
  ONBOARDING ON2's rerun shows no snag (e). This can share the run with ZONE-SIZE-LIMITS ZL13, which checks the same
  fresh template from the published sdk.

## Seams

- **ZONE-SIZE-LIMITS** (meta `docs/plans-jake/2026-11-29-opus-zone-size-limits-PLAN.md`, lanes opus-zsl and
  sonnet-zsl) owns the lines, the counting, the shared textures, the `plan/zsl` land and the engine pin: ZL10, ZL11,
  ZL26, ZL27, ZL29, ZL32 and ZL13. This plan touches none of their files except Mossgate's lamps (CT1). CT2 extends
  ZL11's in-process guard to the installed CLI and does not replace it.
- **ONBOARDING** (meta, lane opus-onboarding) owns the GUIDE copy, the upload messages and the draft warning's wording.
  It was told not to touch the budget or check code or the template, so it has no overlap with this plan.
- sharddev main is shared. CT1 owns `packages/sdk/src/shards/mossgate/` for its edit and should rebase before landing,
  because ZONE-SIZE-LIMITS also edits Mossgate. CT2 owns its new test. CT3 owns its test and any `pinCheck.ts` change.

## Verification

- CT1: the sdk test and one same-camera shot.
- CT2: the installed-CLI test. It is the one that goes red if a new zone prints a budget line again.
- CT3: the line-parity test.
- CT4: the published CLI, run by hand in a clean HOME.

## Sync

- meta `MULTI-REPO-PLAN.md`: none. This is template and check work in one repo.
- meta `STATE.md`: none by hand. `state.mjs` lists this plan from its State line.
- meta `docs/README.md`: none. No new theme folder.
- meta `AGENTS.md`: none. No new rule.
- meta asks 11-30 row 33 links here, and ONBOARDING ON3 (e) names this plan.
- `docs/architecture/`: none. No hosting change.

## Not in this plan

- check prints each G453 finding twice: once from the build and once as a report warning. Once there are zero
  findings this does not matter, and merging the two is a separate change to how findings print.
- The unprepared-draft warning: it is true for every new zone (upload refuses a draft), and ONBOARDING owns its wording.

## Open decisions for Jake

- **AP28's extra lamp: remove it from the template or carry 17 lamps?** Answered (Q53, Jake, 2026-11-30): remove it.
