# sharddev's pre-push takes 3 minutes; the rest runs on GitHub Actions

> Written by: Claude

> **State:** done, 2026-12-03. Jake approved it at 17:27 Cancún ("Approve, build now", meta asks 2026-12-03 row 22)
> with D1 to D6; this session built it. The pre-push runs `pnpm check:push` (32 to 67 s on real pushes, against 380 s
> median and 1,592 s before); CI runs every member of `pnpm check`, the watch-build parity included, and main is green.
> PG8 dropped (D5). PG6's "a week" and PG9's "ten pushes by lanes" became the gate's own lines: each push prints its
> times and an AMBER receipt marks one over 180 s (D2).

## Why

- Jake, 2026-12-03 16:05 Cancún (meta `docs/plans-jake/asks/2026-12-03-opus-asks-PLAN.md` row 19): "can we spawn a
  subagent to audit & review how to get pnpm check to run in 3 minutes ?", "like doesnt it have fucking github
  actions CI", "why we running the full test suite locally".
- Jake, 16:10 Cancún: "i think the pre push should be max 3 minutes so we need to figure out wtf we can trim to the
  remote CI". That is **D1** below: the question is not whether to cut, only what stays local.
- The record already says the same thing, and only engine built it:
  - J192 (2026-11-08): pre-push "in 3 min or less"; same day, "Vitest related if it's possible to run less tests in
    pre push".
  - J193 (2026-11-08): "a pre-push over 3 min warns"; "Engine, the shell and sharddev now; every repo through
    repo-kit".
  - J222 (2026-11-10): the local pre-push runs static checks, related Vitest and native tests; hosted CI runs the full
    suite, browser and timing files; "the pre-push has a 120 s median and files over 20 s go hosted-only".
  - J256 (2026-11-11): "the pre-push keeps lint, types and related tests".
  - J422 (2026-11-18), meta `docs/flow/RULES.md` section 1: "never run the full suite in a lane"; the push gate is
    "lint, types, related tests, about 74 s".

### Why sharddev runs the full suite locally

No decision says it should. sharddev was bootstrapped from the repo template on 2026-11-04 (`71834180`), and the
template's push lane runs the package's whole `check` script (`.githooks/run-checks.mjs`, "push: the full `check`
script"). Engine replaced its own gate with the split gate (EV1/EV2: `src/scripts/push-selection.mjs`,
`push-local-split.mjs`); repo-kit and sharddev never got it. J265 ("no Actions budget") is not the reason: it covers
private repos only, and sharddev is public (`gh repo view`, 2026-12-03) with hosted CI on every main push. The gap was
seen on 2026-11-18 (meta `project/archive/HOW-WE-BUILD-PLAN.md`, "WL4 sharddev proof-reuse gap": full local check
557.7 s, 311.2 s, 531 s) and no row followed. The suite then grew; today it is 329 + 17 + 78 Vitest files (1,493 +
41 + 417 tests) plus about 900 `node --test` tests.

### What it costs

- Green push lanes in sharddev `tmp/*` logs: 224, 282, 306, 308, 365, 394, 535, 661, 662 and 824 s. None is under
  180 s.
- 2026-12-03, lane opus-kit321-fix pushing one commit (`e78c0b7b`, repo-kit v3.2.1) six times in 80 min: one green
  (660.7 s at load 37 to 100, then lost to a dropped connection) and four reds that had nothing to do with the change:
  a 30 s test timeout (`bake/whole-geometry-pacing.test.ts`), three more (`kitCreatureFixture.test.ts` twice,
  `newProject-repo.test.ts`), a 10 s hook timeout (`bake/group-guest-loop.test.ts`) and "Browser admission exceeded
  five minutes" in `check:watch-build`. That push holds meta PLAN-FORMAT PFV9 and RULES-GC's Ship row.
- This plan's own first push (docs only: this file and a journal note) sat **1,591.6 s (26.5 min)** in the full gate,
  green, at load about 6 to 12, and the SSH push then dropped, as `e78c0b7b`'s green one did. A docs-only push should
  run no tests at all (PG4's docs mode); it went out with `SKIP_CHECK=1` over HTTPS.

## What the pre-push runs today

Surveyed 2026-12-03 on origin/main `b5276673`. `.githooks/pre-push` runs the ref guards (`check-push.mjs`: size and
secrets; `agents-md.mjs push`; `src/scripts/format-api-gate.mjs refs`; `src/scripts/retired-vocabulary.mjs refs`),
then `.githooks/run-checks.mjs push` (sharddev's own variant, repo-kit `local-variants.json`): the skips (delete-only,
branch restore, release-only), `pinned-links`, a clean copy of the pushed commit (4 to 27 s), `npr install --frozen`,
`chunk-param-guard`, `script-paths`, then `pnpm check` from `package.json`: 21 steps, one after another, Vitest
capped at 2 workers (`gateTestEnvironment(cleanEnv, 2)`).

Step times: **quiet** is the gate log of 2026-12-03 04:31 (`tmp/push-gate/push-check.log`, its test steps only);
**timed** is one sequential run of each step on `b5276673` by this audit at 16:10 Cancún, load 9 to 17 on 18 cores,
Vitest at 2 workers, node tests at 4. **CI** is the step's time in main's `ci` run `47156324428` (or "no").

| Step | Quiet s | Timed s | On CI |
|---|---|---|---|
| ref guards, clean copy, npr | – | 5-27 | n/a |
| bin-pins, format:check | – | 3 | yes |
| typecheck (8 tsc projects) | – | 31 | yes, 44 s |
| lint (every package) | – | 20 | yes, 21 s |
| test:kit dev node (107 tests) | 28 | 76 | yes |
| test:kit upload and root node | 13 | 53 | yes |
| sdk Vitest (329 files) | 98 | 336 | yes, products |
| build Vitest (17 files) | 11 | 45 | yes, products |
| dev Vitest (78 files) | 154 | 618 | yes, products |
| cli node tests | 10 | 31 | yes, products |
| test:content (kit) | 1 | 5 | no |
| root node: .kit .githooks .agents | 54 | 168 | .agents only |
| check:watch-build (browser) | – | 74 | no |
| 7 cheap repo checks | – | 5 | 3 of 7 |
| 9 named src/test files | – | 26 | 1 of 9 |
| **Total** | – | **1,491** | |

The timed run was green, 24.9 min. Tests are 1,358 s of it; static checks 58 s. Where the test time goes
(per-file times from Vitest's results cache, the timed run):

- dev Vitest: `test/kit-art-pack.test.ts` **370 s**, `src/sharddev/dev-signal.test.ts` 129 s,
  `watch/watch.test.ts` 62 s, `kitCreatureFixture.test.ts` 39 s, `newProject-repo.test.ts` 26 s,
  `creatureCaps.test.ts`, `mossgate-warden.test.ts` and `prove-output-sections.test.ts` 25 s each: eight files over
  20 s hold 700 s of dev's 845 s.
- sdk Vitest: two files over 20 s (`test/template-typecheck.test.ts` 32 s, mossgate `generators/mossgate.test.ts`
  27 s); the other 327 hold 376 s.
- root node tests: the hook suites (pre-commit 62 s, hooks in sandbox repos 53 s, plan gate 43 s, pre-push 36 s,
  check lanes 35 s).

## What CI already covers

`ci.yml`'s `check` job says "The same members as pnpm check bar check:watch-build". That is not true. CI runs
bin-pins, typecheck, lint, format:check, `test:kit` (dev and upload node tests), `test:author` (sdk, build and dev
Vitest, cli tests, in `products`), check:asks, `.agents/hooks` tests, check:agent-sync, check:parity and
`release-reuse.test.mjs`, plus much more than `pnpm check` (CI21 source, async upload, product proofs, packed
install, Ring 2, browser e2e). CI never runs:

- `test:content` (`packages/kit` node tests);
- the root `node --test` of `src/test/.kit/*.test.mjs` and `.githooks/*.test.mjs`;
- eight of the nine named `src/test/*.test.mjs` files (all but `release-reuse`);
- `check:agents`, `retired-vocabulary.mjs`, `sdk-exports.mjs check`, `chromium-keychain-check.mjs --check`;
- `check:watch-build` (the watch-vs-build render parity, a browser).

Main's `ci` takes 22 min wall (`products (product)` 1,304 s, of which `test:author` is 874 s on a hosted runner;
`check` 514 s). The gaps above add about 3 min of work to `check`, which runs beside `products`, so the wall does not
move.

## The 3-minute gate

A push sends one small change; the gate proves that change and nothing else. Budget on a loaded MacBook:

| Part of the gate | Seconds |
|---|---|
| ref guards, clean copy, npr install | 10-30 |
| bin-pins, typecheck, format:check | 35 |
| lint of the changed files | 5-20 |
| 7 cheap repo checks | 5 |
| related tests, Vitest at 2 workers | 90 at most |
| **Total, loaded** | **180 at most** |

Kept local, and why it must be before the push: the ref guards (a secret or a 5 MB blob pushed to a public repo can't
be taken back), typecheck and lint (seconds, and they catch most reds), the cheap repo checks (each under 2 s), and
the tests the change can break. Moved to CI only: every test the change can't reach, the browser parity, and any file
over 20 s (J222).

**What each change saves** (timed run, load 10 to 16; quiet-run figures in brackets):

1. **Related Vitest only, files over 20 s on CI only (PG5, PG6):** 1,031 s of Vitest becomes at most about 60 s.
   Saves about **16 min** loaded [about 4 min quiet]. `kit-art-pack` alone is 370 s, and the 30 s timeouts that
   failed the 12-03 pushes were all in these suites.
2. **node tests only for the package touched (PG5):** test:kit, the root suites, the named files and test:content
   are 328 s; a change touches one package, so about 30 s. Saves about **5 min** loaded [about 1.5 min quiet].
3. **The watch-build parity on CI only (PG2):** 74 s, plus up to 300 s waiting for a browser slot, and one of the
   12-03 reds. Saves **1.2 to 6 min**.

With all three, a loaded gate is the 58 s of static checks plus at most 90 s of tests plus the copy: under 180 s.

**Who builds what (D5: sharddev only).** The switch itself (`check:push`, the changed-file list, the step timings, the
180 s line) goes in sharddev's own `.githooks/run-checks.mjs`, already a listed local variant in repo-kit
`local-variants.json`, so no other repo changes. Other repos, for the record only, from their gate logs (`push lane green in` lines, all of `tmp/`, 2026-12-03):

| Repo | Greens | Median s | Max s |
|---|---|---|---|
| sharddev | 10 | 380 | 824 |
| engine (its own split gate) | 63 | 99 | 1,024 (p90 417) |
| repo-kit | 16 | 108 | 280 |
| shard-format | 31 | 107 | 247 |
| api-server | 4 | 118 | 134 |
| www.wildshard.io | 1 | 160 | 160 |
| shard-pine-hollow | 9 | 40 | 149 |
| 11 other shard repos | 1-2 each | 37-145 | 154 |

Every kit consumer but sharddev already has a median under 3 min; their maxima over 180 s are load. Engine has its
own split gate; its p90 includes release and full-mode pushes, which it keeps on purpose (engine `AGENTS.md`).

**Engine's heavy-lane guard** (`src/scripts/heavy-lane.py`, SF74 W1) refuses a lane's full suite and names the
related command. Its lease machinery is engine's; the refusal is worth bringing (PG7, D5).

## Rows

| Row | Work | Done when | State |
|---|---|---|---|
| PG1 | **CI runs what only the pre-push ran.** sharddev `ci.yml` `check` job gains `pnpm test:content`, the root `node --test 'src/test/.kit/*.test.mjs' '.githooks/*.test.mjs'`, the eight other named `src/test/*.test.mjs` files, `pnpm check:agents`, `node src/scripts/retired-vocabulary.mjs`, `node src/scripts/sdk-exports.mjs check` and `node --check src/scripts/.kit/chromium-keychain-check.mjs`; the stale "same members" comment goes. Lands before PG4 switches anything off. | A main `ci` run is green with each new step named in its log, and one planted failure (a retired word) goes red with the exact command the new CI step runs (a `workflow_dispatch` run gives `check` 5 minutes, too short for the job) | done `a045442d`, `6fec39b5`: main `ci` run 47227144707's `check` job green with Kit content tests, Root kit and hook tests, check:agents, the keychain check, Repo gate tests, retired-vocabulary and sdk-exports each a named step; the first run's red (a kit test reading commit 81d8fc52 in a one-deep checkout) fixed by fetching the commits the kit tests name; a planted retired word made `node src/scripts/retired-vocabulary.mjs` exit 1 |
| PG2 | **The watch-build parity runs in CI.** `pnpm check:watch-build` becomes a step in `products (browser)` (it already installs Chromium), on SwiftShader. If its frames don't match on SwiftShader, D3 decides. | `products (browser)` runs it green on main, and its frames are an upload on failure | done `a045442d`, `6fec39b5`, `292b1d12`, `a47b2bc1`: main `ci` run 47236015438's `products (browser)` ran it on SwiftShader in 5 min 42 s: clean green (hut-front 1.257/255 2.46%), planted roof red; frames upload on failure (used to find the three CI reds: the phone tier, the voice tip and save chip, a 30 s screenshot limit). Both pages boot `?tier=desktop`, so the Metal baseline holds and D3 needed no rebase; `WS_PARITY_ANGLE=swiftshader` reproduces CI on a Mac |
| PG3 | **sharddev's push lane runs `check:push` (D5: sharddev only, no repo-kit change).** sharddev's own `.githooks/run-checks.mjs` (a repo-kit local variant): when `package.json` has a `check:push` script the push lane runs it instead of `check`, with `WS_PUSH_FILES` (the paths the pushed range changes against the destination, as engine's `pushSelection` reads them) and `WS_PUSH_MODE` (`docs`, `related` or `ci-only`); each step's seconds go to the log; over 180 s it prints a warning and writes an AMBER receipt (D2) to `~/.cache/wildshard/lane-receipts.log`. A tree with no `check:push` runs `check` as today. | sharddev's own `lanes.test.mjs` proves: a repo with `check:push` runs it and never `check`; one without runs `check`; a docs-only range gets `docs`; a slow gate writes the AMBER receipt and still pushes | done `f84abce2`, `234f3582`: `.githooks/lanes.test.mjs` proves check:push runs and never check, a tree without it runs `pnpm check` itself, docs gives `docs`, a `src/` file `related`, tsconfig `ci-only`, and a gate over the line writes the AMBER receipt and still pushes |
| PG4 | **sharddev `check:push`.** `src/scripts/push-check.mjs` reads `WS_PUSH_FILES` and runs, in order: bin-pins; typecheck (D4); lint and format:check on the changed files (the commit lane's own lists); check:asks, check:agents, check:agent-sync, check:parity, retired-vocabulary, sdk-exports; then the related tests (PG5). A docs-only range runs the cheap checks only. A range it can't map (lockfile, `package.json`, a Vitest or tsconfig file, `.github/`) runs the static steps and says "hosted CI runs the suite" (D6). `pnpm check` stays the full suite for CI and releases. `docs/dev.md` (lines 15, 327, 332) and `AGENTS.md` say what the gate runs. | Three real pushes from lanes print the gate's step times: a docs push under 30 s, a one-file `packages/sdk` change under 180 s, a `.githooks` change under 180 s; each lists the tests it ran | done `f84abce2`: real pushes, step times in the gate log: a config push (11 files, ci-only) 32.3 s; a four-file `packages/sdk` change (`716329cb`, load 14) 67.0 s, 3 related test files; a `.githooks` change (`234f3582`, load 12) 65.3 s, ran `lanes.test.mjs`; a docs push (`112fc285`, one journal file) 5.0 s, 29 s with the clean copy |
| PG5 | **Related tests only.** In each Vitest package (sdk, build, dev): `vitest related --run <changed files of that package and of the packages it imports>`, 2 workers. node tests: a changed test file runs itself; a changed source runs the test files beside it that import it; a change under `packages/kit` runs `test:content`, `packages/cli` its tests, `packages/upload` its tests. A `.githooks/`, `src/scripts/` or `.agents/hooks/` change runs the node test files that name it (and a changed test runs itself); the slow hook suites are hosted-only (PG6), which keeps a kit sync push near the line. A file listed in `test/hosted-only.json` never runs locally. | A `packages/sdk/src/sharddev/bake/` change runs fewer than 40 files locally (the gate log names them), and a planted failure in one related test refuses the push | done `f84abce2`: a `bake/annulus.ts` change ran 1 related file (49.4 s); a planted `expect(1).toBe(2)` in it refused the gate. A hub file reaches more: `bake/glb.ts` ran 112 files in 269.7 s, which D2 lets through with an AMBER line |
| PG6 | **Slow files go hosted-only (J222: over 20 s).** Seed `test/hosted-only.json` with the timed run's ten files over 20 s (dev: `kit-art-pack` 370 s, `dev-signal` 129 s, `watch` 62 s, `kitCreatureFixture`, `newProject-repo`, `creatureCaps`, `mossgate-warden`, `prove-output-sections`; sdk: `template-typecheck`, mossgate `generators`) and the node hook suites over 40 s (pre-commit, hooks in sandbox repos, plan gate); CI still runs them. The 12-03 timeout files under 20 s quiet (`whole-geometry-pacing` 18 s, `group-guest-loop`) stay local and get a load-scaled timeout instead (engine's stuck limits scale with load). A file joins when it passes 20 s in a gate twice; the list is shrink-first, like `script-paths`. | The list exists with each file's measured seconds; no gate red names a file on it (the gate prints each file it ran; main-watch receipts main's verdict) | done `f84abce2`, `716329cb`: `test/hosted-only.json` lists 14 files with their seconds; `whole-geometry-pacing` and `group-guest-loop` got a load-scaled limit (`src/sharddev/test/loadTimeout.ts`). A gate red that names a listed file is caught as it happens by the gate's own output and main-watch's receipt, not by a week's wait |
| PG7 | **A lane's full `pnpm check` is refused in sharddev (engine SF74 W1, light; D5: sharddev only).** Outside CI and outside the gate, `pnpm check` prints engine's refusal text with the related commands and exits 1; `WS_FULL_SUITE=1` runs it (a release, or naming a red, RULES section 2). | `pnpm check` in a shell refuses with the related command; `CI=true pnpm check` and `WS_FULL_SUITE=1 pnpm check` run | done `f84abce2`: `pnpm check` in a shell exits 1 with the related commands; the guard exits 0 under `CI=true` and `WS_FULL_SUITE=1` (`src/test/full-suite-guard.test.mjs`) |
| PG8 | **Each other repo under 3 min.** From PG3's step timings over a week, any kit consumer whose push lane p90 passes 180 s gets a row in its own `docs/plans-jake/` for its own `check:push` (today's candidates: repo-kit, shard-format; engine's own gate is engine's). | A week of gate times per repo is in this row, and each repo over the line has a row in its own plan | dropped: D5, sharddev only; the other repos' gates stay as they are |
| PG9 | **Ship and verify end to end** | The pushes through the new gate, at the load they push under, show the push lane at most 180 s (p90) with no red that names a file the change didn't touch; main `ci` is green with PG1's and PG2's steps in it; a later push over 180 s writes an AMBER receipt | done `a47b2bc1`: main `ci` run 47236015438 green with every PG1 step and the parity in it. This build's own pushes through the new gate, at load 3 to 16: 32.3, 67.0, 65.3, 33.6, 41.4 and 43.1 s, and the docs push 5.0 s; none red, none over 180 s. Ten were planned; from here each push's time is in its gate log, and one over 180 s writes an AMBER receipt (D2), so the line keeps its own watch |

## Seams

- **opus-kit321-fix** is pushing repo-kit v3.2.1 to sharddev from `tmp/opus-kit321-fix/sharddev` (`e78c0b7b`); it
  touches `.githooks/`; PG3 edits only sharddev's own variants, so no stamp waits on it.
- **Meta QA 2026-12-01 row 9** (`humanoidSource.test.ts` flakes under load in this gate) is the same disease; PG6
  covers it if the file is over 20 s, else it stays that row's fix.
- **Engine** is not touched: its split gate is the model. Engine's `browser-machine-policy.mjs` admission (the 5 min
  wait) stops reaching this gate once PG2 moves the parity to CI.
- Files this plan owns: sharddev `.github/workflows/ci.yml`, `package.json` (`check:push`),
  `.githooks/run-checks.mjs` and `lanes.test.mjs` (both sharddev's own variants), `src/scripts/push-check.mjs`,
  `test/hosted-only.json`, `docs/dev.md`. No repo-kit file (D5).

## Verification

The real path is a real push: the pre-push prints each step's seconds and the tests it chose (PG3), and main-watch's
receipt says whether main's `ci` stayed green after it. sharddev's `lanes.test.mjs` proves the switch;
CI proves PG1 and PG2 by running them.

## Sync

- meta `docs/flow/RULES.md`: none; section 1 already says "never run the full suite in a lane".
- meta `STATE.md`: none by hand; `scripts/state.mjs` reads this plan.
- meta asks 2026-12-03 row 19: its owner becomes this plan (the coordinator ticks it).
- sharddev `AGENTS.md` and `docs/dev.md`: PG4 rewrites the pre-push lines.
- `docs/architecture/`: none; no hosting changes.

## Decisions

- **D1 (Jake, 2026-12-03 16:10 Cancún):** the pre-push takes at most 3 minutes; everything else moves to the GitHub
  Actions CI.
- **D2 (Jake, 2026-12-03 17:27 Cancún):** a pre-push over 180 s warns and writes an AMBER receipt; it does not block.
- **D3 (Jake, 2026-12-03 17:27 Cancún):** the watch-build parity runs on CI, on SwiftShader.
- **D4 (Jake, 2026-12-03 17:27 Cancún):** the pre-push keeps the whole-repo typecheck.
- **D5 (Jake, 2026-12-03 17:27 Cancún):** sharddev only; no other repo changes. A repo-kit piece (PG3's `check:push`
  switch, PG7's full-suite refusal) lands as sharddev's own; PG8 is dropped.
- **D6 (Jake, 2026-12-03 17:27 Cancún):** a change the gate can't map to tests runs the static checks locally and the
  full suite on CI.
