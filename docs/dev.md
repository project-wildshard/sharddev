# Developing sharddev

Living doc: commands, layout, code rules and git hooks. AGENTS.md links
here; what the repo does is `docs/prd.md`, how it is built `docs/design.md`.

## Commands

Layout (SDK-SPLIT SP2b, 2026-11-17): the repo root is a private workspace of tooling; the sdk is `packages/sdk`,
beside `packages/kit` and `packages/upload`. The `pnpm` scripts below run from the repo root (they forward to the
sdk); every `src/`, `test/`, `src/scripts/` and `bin/` path below is under `packages/sdk/`, so run a direct `node ...`
command from `packages/sdk`.

- `pnpm install`: installs deps and points `core.hooksPath` at `.githooks/`,
  through `pnpm:devPreinstall`. Never use `prepare` here (`../leftover/docs/repo-kit.md`).
- `pnpm check`: the whole suite (typecheck, lint, format, every test, the watch parity). Hosted CI runs it;
  a lane runs it only with `WS_FULL_SUITE=1` (a release, a named red; PUSH-GATE PG7).
- `pnpm check:push`: the pre-push, at most 3 minutes (PUSH-GATE D1): typecheck, lint and format of the change,
  the cheap repo checks, then only the tests the change reaches (`src/scripts/push-check.mjs`).
- `pnpm test`: `node:test` on `src/**/*.test.ts` outside `src/ci`, run as .ts by Node's type stripping.
- `pnpm test` (it runs the `.githooks/` suite): the `.githooks/` suite (CI, and pre-commit when hooks change).
- `pnpm dev`: esbuild watch + the server on http://127.0.0.1:4403.
- `pnpm build`: builds the web app into `src/dist/web`.
- `pnpm test:ci`: `src/ci`, outer-edge tests: `wildshard` as an install lays it out, on a real product. CI only, never a hook (Jake, 2026-11-07).
- `pnpm test:e2e`: Playwright against a built app. CI only.
- `node --test test/ci/navigation-author.test.mjs`: a packed SDK in an
  outside author builds and packs navigation, queries the emitted mesh,
  proves wet/trail/water rules and refuses an invalid policy. CI only;
  A shard repo owns the authored wet-field/product counterpart.
- `pnpm fix` / `pnpm format`: the hooks only check; these fix.
- `node src/cli/main.ts --help`: the CLI without installing it. `serve [--port n]` starts the server (default 4403); `build <folder> [file]` writes a built folder's shard file (author builds write it themselves, SA3) and `upload <shard file>` sends one to api-server (`docs/design.md`).
- `pnpm md:wrap`: rewraps Markdown prose to ~72 columns.
- `src/scripts/.kit/ask-new.sh "<Jake's words>"`: opens an ask (`docs/tasks/asks/README.md`).

## Authored script-port proofs

The explicit CI-only numeric output proof is
`node --import @wildshard/engine/scripts/sim-node-loader.mjs --test test/ci/channel-values.test.mjs`.
Six public consumer cases preserve signed zero, clocks, private
recurrence, mutable source values and atomic refusal/recovery. The
actual crab/thrall generators have their 300-frame equivalence proofs
in two shard repos. These tests keep 9.5-second full-body elapsed
and timeout guards, outside hooks. They edit no runtime or pose source.

The explicit CI-only observation proof is
`node --import @wildshard/engine/scripts/sim-node-loader.mjs --test test/ci/headless-observation.test.mjs`.
It uses public installed engine APIs, real workers, all offline ticks,
an independent control and restored continuation, plus protocol fault
and stream-ownership refusals. Every case keeps a 9.5-second limit.
It does not run in commit or push hooks. It replaced the inherited
observation file, which is deleted (ENGINE-MOVE-CLEANUP PG3).

`@wildshard/sdk/test/compileDualScriptV2` exposes the existing
test-only dual compiler to installed author repositories. It captures
the same actual AS closure for both wrappers, requires every authored
source to be reachable, and admits both compiled artifacts through the
public format contracts. Owners execute their own input and continuation
laws against those artifacts. It does not select an ABI2 product, change
the wire or replace the shipping compiler. The content repo owns the
fixture and its explicit CI-only, sub-ten-second runner.

## wildshard check

`wildshard check <project> [output] [--json]` is the author loop's third
step (meta SHARD-AUTHORING SA4, J317: new, dev, check, hero, upload). It
runs, in order: `lint` (the SDK's `.oxlintrc.author.json`; skipped when
oxlint is not installed with the sdk), `build` (product only, to `output`
or `out/<slug>`), `validate` (the built product's
format checks), `prove` (only when the project has a `proof.json` author
tape) and `report` (the report card, measured during the build). A failed
build skips the three steps after it; any failed step fails the verdict
and exits 1. `--json` prints only this document on stdout (logs go to
stderr):

```json
{ "version": 1, "verdict": "pass", "project": "/abs/isle", "output": "/abs/out", "ms": 2400,
  "steps": [{ "name": "lint", "status": "skip", "ms": 199, "note": "why it skipped" }],
  "refusals": [{ "step": "lint", "rule": "eslint/no-unused-vars", "message": "...", "fix": "...",
    "guide": "GUIDE.md#lint-rules", "file": "a.ts:2:7" }] }
```

`status` is `pass`, `fail` or `skip`. Every refusal has a `rule` id, a
one-line `fix` and a `guide` link (`GUIDE.md#<anchor>`); `file` is present
when the refusing tool names one. The code is `src/sharddev/check.ts`
(shape, verdict) and `checkProject.ts` (the real steps).

## Refusals: rule, fix, guide

Every refusal an author can hit (`check`'s five steps, `build`,
`validate`, `prove`, `new`, the shard file `build` writes (and `pack`, its
deprecated alias), and `upload` before a byte is sent)
prints the refusing code's own words, then one line:
`[<rule>] fix: <fix> (GUIDE.md#<anchor>)` (meta SHARD-AUTHORING SA21,
J317). The one table is `src/sharddev/refusals.ts`: each row has a stable
id, its `GUIDE.md` anchor, the fix, the steps it applies to, the
shard-format codes it names and the message pattern it names.
Shard-format's refusals carry a stable code (meta SA41: a validator's
`error.code`, `PerformanceIssue.code`, `AudioFinding.code`; shard-format
`docs/VALIDATION-CODES.md`); a coded refusal takes the row that lists its
code, from any step, and `refusalCode` reads it through a wrapping
`cause`. Words are the fallback for refusals with no code: a message
takes the first row whose pattern matches, else its step's one catch-all
row (no pattern, no codes), so nothing goes unnamed. `refusals.test.ts`
fails when shard-format has a code no row names. Wildshard's lint rules are rows by their config name
(`wildshard/no-raw-save`, anchor `lint-no-raw-save`); any other lint rule
keeps oxlint's code and help, under the `lint-rules` anchor.
`REFUSAL_ANCHORS` lists every anchor `GUIDE.md` (SA13) needs a heading
for. `refusals.test.ts` fails a row with no fix or anchor, a wildshard
rule in `.oxlintrc.author.json` with no row, and a seeded bad shard whose
refusal does not print all three. Messages stay as written (shard-format's
too): a row matches a message, it never rewrites it. A new refusal adds a
row, most specific first. `wildshard --version` prints the
sdk, engine, shard-format and `three` versions, one per line.

## Hero freshness

A shard's hero (its SHARD SELECT card: thumb 640x360, portrait 804x1626,
landscape 1600x900) is a picture of its world. `src/shards/<name>/hero.json`
records the hash of the shard's content when the hero was captured, and
`wildshard build` (as it writes the shard file) refuses a product whose
source now hashes differently, or
whose card names image files with no stamp. A generated `data:` card and a
product with no `src/shards/<name>` source pass with a note.

Rendering needs a real GPU and a served build of the exact candidate, so it
is a separate command, not a build step. Serve the candidate in an engine
build (`scripts/serve-build.sh --shard <slug>`), then, from the shard
project root, run
`pnpm exec wildshard hero src/shards/<name> --base <served-build-url>`.
It enters the shard through SHARD SELECT in headless Chromium (Metal),
shoots the view `hero.json`'s `camera` declares (engine
`scripts/hero-shots.mjs`'s view shape) or else the spawn view, writes the
three files the manifest's card names, and re-stamps `hero.json`. Hero
files, the stamp, tests and generated files are not content.

`pnpm exec wildshard hero src/shards/<name> --stamp-existing` captures
nothing: it stamps the hero files already there as current, keeping a
declared `camera`. It is for a shard repo that gains this check with
curated heroes and no stamp. **Use it only when you have looked at those
images and they show the current content**: a wrong stamp hides a stale
hero until the next content change.

## J198 preparation

`prepare` checks its pinned Playwright headless WebKit before downloading
the preparation client. Both the preflight and recorder launches have a
20-second limit, plus up to 30 seconds for Playwright's process cleanup;
WebKit keeps its own default arguments. A failed launch
prints one refusal with the exact pinned browser installation command.
If reinstalling does not help, prepare the same product on another
macOS/Linux machine with working WebKit. `--base` changes the preview,
and still needs local WebKit. No failed preflight modifies the draft or
downloads a client. The download's HTTP size is printed before its body
is read when the server supplies Content-Length.
Set `WILDSHARD_PREPARATION_DEBUG=1` for full recorder stderr and error
causes; Playwright's `DEBUG=pw:browser*` recorder logs also pass through.

Run the explicit browser proof outside hooks:
`node --test test/ci/preparation-launch.test.mjs`. It tests a missing
browser, an unresponsive real child and its process cleanup, and an
installed headless phone page.

Build, prepare, upload, in that order. `wildshard build` (and `check`)
writes a **draft**: its `shard.json` says `sdk: "0.2"` with a mounts-only
cook, by design. Only `wildshard prepare <folder> --base <url>` turns it
into `sdk: "0.3"` with a version 3 cook; then `wildshard build <folder>`
writes the prepared shard file. api-server refuses a draft at commit (422,
"no author preparation (sdk 0.2)", J259), so build and check print a
`shardfile-draft` warning (`check --json` lists it under `warnings`) and
`wildshard upload` refuses a draft before anything is sent. A repo's
`pack:shards` does prepare and build in one go when
`WILDSHARD_PREPARATION_URL` is set.

After building a candidate, serve that exact product in an engine preview.
Run `wildshard prepare <product-dir> --base <exact-preview-url>` through
`wildshard lane browser`. The command owns a fresh, muted iPhone
WebKit context and closes it on success or failure. It uses the served save
epoch for fixtures, verifies the candidate header or compiled admission
receipt, and refuses a document/build change during capture. Grid-only
products use the existing one-shot travel arrival in a fresh document;
there is no invented picker card or new game URL switch.

The producer computes a dependency fence plus the recorded manifest reads,
chooses the existing whole/fence pack policy, and records actual linked GLSL
pairs. It emits required cook version 3 and a `sdk: "0.3"` header, validates
all resulting bytes, then updates an existing receipt index digest without
inventing a new validator or cost. Writing the shard file
(`wildshard build <folder>`) remains the final tar validation boundary. A failed capture leaves the candidate draft untouched.

This source pins format `82bfee4748873b03a8f9be5dafab34f745cb265b` (v0.4.3).
Preparation binds the product, complete mounts and engine renderer digest.
The served document stamp must agree with its version metadata throughout
capture. A page build ID remains provenance, separate from this renderer
fingerprint. Only a preparation-only engine preview can admit a stale
candidate for recapture; the production gate refuses such an artifact.
Final engine cook rejects a different renderer before writing any parts.

For a new publication, `pack:shards` refuses an unprepared draft. Set
`WILDSHARD_PREPARATION_URL` to the exact preparation preview and run
`pnpm exec wildshard lane browser -- pnpm pack:shards` from the author repo.
The recipe prepares each draft before packing. An already prepared product
can be packed again without a browser. Generic legacy archive readers and
exact-byte repair remain compatible; they do not bless a new draft.

Meta DOWNLOAD-THEN-C D5 owns the remaining publication recipes and the
replacement of the 28 legacy heads. Existing sdk 0.2 archives retain their
explicit compatibility reader; preparing one emits the strict sdk 0.3 form.

The explicit CI-only installed-product proof is
`node --test src/ci/cook-preparation.test.ts`. For an unpublished format,
`WILDSHARD_FORMAT_PROOF` can point at its packed package; it changes only
the disposable installed fixture, never the live checkout or workspace.

The explicit CI-only route proof runs after a real build:

```sh
node --test test/ci/owned-journey.test.mjs
```

It drives 1,800 actual input ticks, checks waypoint progress and grounded
settling, disposes the real runtime and refuses a later tick. Routes live
in this repo; no quest flags, poses or host state are forced. Each case
keeps a 9.5 s limit and stays outside commit/push hooks.

## Layout

The root stays thin: README.md and AGENTS.md (humans only), CLAUDE.md
(`@AGENTS.md`), package.json, pnpm-lock.yaml, .npmrc, .gitignore,
.editorconfig, `docs/`, `project/`, `src/` and the dot dirs. Scratch
goes in `tmp/<task>/` and is deleted when done.

- `src/cli/`: the CLI (`--version`, `--help`, `serve`, `build <folder>`, `upload`, and `pack`, `build`'s deprecated alias). `bin.mjs` is the installed entry: Node won't strip types under `node_modules`, so it installs format's hook first.
- `src/cli/shardfile/`: the shard file `wildshard build` writes: read the folder, check the hero, tar, validate, print the audio rules, write.
- `src/cli/upload/`: `sharddev upload`: check, compress, sign, ticket, PUT, commit.
- `src/test/helpers/`: shared test helpers; `git.ts` makes real git repos in temp dirs.
- `src/server/`: the Hono app (`GET /api/health`) and `serve.ts`.
- `src/shared/`: valibot schemas used on both sides of the wire.
- `src/web/`: the Preact web app, with its own `tsconfig.json` (DOM lib).
- `src/tools/build-web.ts`: esbuild into `src/dist/web` (`--dev` watches and serves).
- `src/e2e/`: Playwright smoke test (CI).
- `src/scripts/.kit/`: repo tooling (asks, md-wrap, lint), plain JS (Jake, 2026-11-13).
- `docs/`: living docs. `docs/plans-jake/` is the queue, `docs/tasks/asks/`
  the receipts.
- `project/`: history. `journal/`, `origins/` (the meta-repo plans this
  repo came from), `archive/`.

## Generation cache

The author loader keys each bundled cached callback on its lexical recipe,
declared input bytes, compiler and host. An opaque higher-order callback
keeps the conservative program key. Cache indexes are in
`~/.cache/wildshard/gen/v3/keys`; content lives once in `gen/blobs`.
`WILDSHARD_GEN_CACHE` selects an isolated cache for a proof.

Generation schedules a low-priority collector on Mac and Linux. G430 keeps
up to three recent keys per job, expires one-day history, then evicts LRU
keys toward a 20 GB cache cap. A background allocation census reserves
space for legacy indexes and codec memos outside the shared pool. Live
leases, current successful receipts and
legacy hardlinks survive even when their bytes exceed the cap. Removed
checkouts release their receipts. Legacy key directories and codec memos
are outside the new collector until their readers adopt its lock protocol.
The storage mutex uses a native SQLite transaction, released by the OS on
process death; no stale owner-file repair is needed.

The quick outer-edge proof is explicit, outside the hook test set:
`pnpm exec vitest run --config test/ci/generation-cache.vitest.mjs`.
The separate native CLI boundary proof avoids paying for a second test
loader: `node --test test/ci/generation-cli.test.mjs`.

## Releases and breaking changes

Releases go out on repo-kit's train (`../repo-kit/release.sh`;
CHANGELOG.md's header says how its notes are written). On 0.x a patch
never breaks a shard repo, and every break bumps the minor (D29). A
break is anything a shard repo must change for: a removed or renamed
export, bin or verb, a moved source layout, a stricter default.

A format pin that moves a budget line needs an engine pin on a format
with the same lines, in the same release: the sdk's build warns against
its own format, check's report against the engine's.
`packages/dev/src/sharddev/formatLines.test.ts` compares the two and
names each line that differs (CLEAN-TEMPLATE CT3), and
`packages/dev/test/ci/new-quiet.test.mjs` (CI) fails on any budget line
the installed CLI's `new`, `check` and `dev` print (CT2).

For a release pinned to an exact engine prerelease, the publish workflow
publishes the six packages to npm `next`. After that workflow succeeds,
run `node src/scripts/release-next.mjs vX.Y.Z` before announcing the
release. It waits until every package resolves to that version on
`next`. An installable exact version can appear ahead of its dist-tag.

- A minor ships its migration: `packages/sdk/codemods/<x.Y.0>.mjs`,
  exporting `title`, `pending({ project })`, `guide` (its `GUIDE.md`
  `migrate-<x-Y-0>` heading, section 7) and the default function, which
  returns `{ lines, manual }`. Or `codemods/<x.Y.0>.none.json`
  (`{ "reason": "..." }`) when no repo needs one. `wildshard migrate`
  and `upgrade` run it (`src/sharddev/migrations.ts`); every verb
  refuses with `migration-pending` until it has.
- The gate: `packages/sdk/test/codemod-gate.test.ts` (in `pnpm test`).
  It refuses a codemod named for a patch, a minor's codemod missing an
  export or its guide heading, an sdk at `x.Y.0` without its migration,
  and a public name gone since the last release tag unless the next
  release is that minor.
- The procedure (classify, migration, guide, changelog, release, roll
  the org's shard repos) is the `sdk-breaking-release` skill.

## Code rules

- TypeScript only, imports with explicit `.ts`/`.tsx` extensions.
- Every function has an explicit return type. `.oxlintrc.kit.json` denies
  every category (D28); disable a rule only with a one-line reason beside it.
- Pin dependencies exactly (`.npmrc` has `save-exact=true`).
- Public Wildshard packages come from npm (meta J315). Use pnpm to
  update this repo's `package.json` and `pnpm-lock.yaml`.
- In a new author project, the npm command is
  `npm install @wildshard/sdk`.
  Until NPM-PUBLISH NP7 removes the SDK's git dependencies, npm
  refuses with `EUNSUPPORTEDPROTOCOL`; use `pnpm add @wildshard/sdk`
  and `pnpm exec wildshard` during that transition.
- Tests use real things (git in temp dirs, real files and processes); never
  mock git. No LLM, `claude`, herdr or network in tests.

## Git hooks

| Hook | Checks | Bypass |
| --- | --- | --- |
| commit-msg | Conventional Commits subject ≤ 50, body ≤ 72, one `Assisted-by: AGENT:MODEL` trailer, no AI `Co-Authored-By` | `SKIP_ATTRIB=1` (human-only commit) |
| pre-commit | `main` in the main checkout (D27), staged set echo, whitespace, 5 MB cap (Jake, 2026-11-16), credentials, sh / mjs syntax, new-plan Status line, journal (D25) | `ALLOW_BRANCH=1`, `ALLOW_BIG=1`, `ALLOW_SECRET=1`, `SKIP_JOURNAL=1` |
| pre-commit | lint + format:check on staged code, typecheck; 8 s budget | `SKIP_BUDGET=1` (time only), `SKIP_CHECK=1` |
| pre-push | outgoing commits: size, credentials, syntax; then `pnpm check:push` (over 180 s warns, AMBER receipt) | `ALLOW_BIG=1`, `ALLOW_SECRET=1`, `SKIP_CHECK=1` |

Bypasses are for the case they name, never for a red gate: fix the code,
not the gate.

pre-push runs `pnpm check:push` in a clean copy of the pushed commit, with the
pushed range in `WS_PUSH_FILES` and `WS_PUSH_MODE`: `docs` (prose only: no
tests), `ci-only` (a lockfile, `package.json`, a tsconfig, Vitest config or
`.github/`: static checks, the suite on hosted CI) or `related` (the tests the
change reaches). `test/hosted-only.json` lists the files over 20 s that only
hosted CI runs (J222). When it
is red and a local run is green, run the step the gate's way:
`node .githooks/push-gate-copy.mjs -- pnpm check:watch-build` (any
command; a commit before `--`). The watch parity keeps its frames in
`tmp/push-gate/watch-parity/` (meta QA 11-25 row 149).

## Installed map author proof

Run `node --test test/ci/map-author.test.mjs` explicitly, outside hooks.
Five quick cases exercise a packed SDK from a real outside author: real
nonempty map geometry, every legacy RGBA byte, lossless product intake,
repeatable packed output, undeclared-input refusal and selected/placed
baked geometry. Each case is capped at 20 s and each CLI call at 15 s.
Hosted builds take 6.2-7.4 s, and one slow runner took every build to
about 8.0 s, which the old 8 s spawn kill failed. Temporary products
are removed at the end. The reviewed SDK waiting ceiling is now 47.

## Installed keyed sky codec

After the frozen install, run
`node --import @wildshard/engine/scripts/sim-node-loader.mjs --test test/ci/keyed-sky-codec.test.mjs`.
CI runs this explicitly outside hooks. Its 9.5-second timeout and elapsed
assertion include actual package installation, all calculations and
cleanup. The installed public author export packs every colour/gain byte
against an independent numerical half-float reference, retains the
historical worker checksum and unrounded horizon, and preserves gzip
bytes and selected typed-array views. Engine owns the companion clock,
weather-number and admission cases. This does not claim rendered pixels;
the original waiting SDK file remains for its owner to retire.

## Installed interaction placements

Run the explicit CI-only case with
`node --import @wildshard/engine/scripts/sim-node-loader.mjs --test test/ci/interaction-placement.test.mjs`.
It resolves the public binding/reader from the actual packed SDK install,
keeps original table law and order, checks immutable source rows, and
retains every missing, duplicate, foreign, mismatched and nonfinite
placement refusal. Its 9.5 s bound includes packing and own cleanup.
Engine owns the real greeting-progress and native floor/frame companion;
the original waiting SDK file remains for its owner to retire.
