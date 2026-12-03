# AGENTS.md

> Human-written section (Jake). Empty until Jake writes it; until then the agent section below holds the working rules.

<!-- agents-below: everything under this line is agent-written (Claude, Codex); agents never edit above it (J241) -->

## Agent-written

> Written by: Claude and Codex (agents). Jake gardens this; it may be purged or promoted above the line.

 - AGENTS.md: agents edit only below the marker, never above it (Jake, 2026-11-10); README.md stays humans-only unless Jake says otherwise
 - Every request for work from Jake -> src/scripts/.kit/ask-new.sh "<his words>", rules in docs/tasks/asks/README.md
 - Follow-up work is a row in a live plan, never a new ask.
 - Layout (meta SDK-SPLIT SP2b): the root is a private tooling workspace; the six published packages are `packages/{cli,sdk,kit,build,upload,dev}` at one version (SDK-SPLIT SP15; README.md says what each holds); only `dev` depends on the engine. The sdk's own `src/`, `test/` and `scripts/` are in `packages/sdk`. Root `pnpm` scripts forward to it; run a direct `node` command from `packages/sdk`. docs/dev.md has the commands.

Git hygiene

 - Small Commit early & often.
 - Shared-checkout work commits on main. Plan work may instead use a plan worktree and `land` (Jake, 2026-11-10): `node src/scripts/.kit/worktree.mjs new <slug>` makes `.worktrees/<slug>` on `plan/<slug>`; commit there by pathspec. Never push `plan/<slug>` by hand: only `land` pushes it (a hand push spends a CI run and can cancel the one land waits on). `WS_LANE_NAME=<lane> node src/scripts/.kit/land.mjs` pushes the branch, waits for its exact-SHA `ci` (land.config.json), rebases and fast-forwards main. Never hand-push a plan branch to main, never `--no-verify` or `SKIP_*`, never force main; only `land` force-pushes your `plan/*` branch, under its own lease. No other branches or worktrees.
 - Use pre-commit & pre-push git hooks for keeping checks/quality/lints etc.
 - The pre-push is `pnpm check:push`, at most 3 minutes (meta PUSH-GATE D1): the change and the tests it reaches. Hosted CI runs the whole `pnpm check`; a lane never does (`WS_FULL_SUITE=1` for a release or a named red).
 - On main: push after every commit. In a plan worktree: commit often; `land` does the pushing.
 - Every meaningful commit writes a journal into project/journal, the why & informal.
 - Releases (meta FAST-RELEASE): `release/vX.Y.Z` ci reuses main's green run when its one commit only stamps versions and adds notes (`src/scripts/release-reuse.mjs`); only `packed-install` reruns. Release-only pushes (that branch, its tag, merge-back) skip the push lane. A new ci job says whether a release reuses it (`test/tooling/release-reuse.test.mjs`).

Shared checkout

 - Many agents work here, git add only for new files, use git commit -- <filespec>
 - Never git add -A / . / -u, never git commit -a, never bare git commit.
 - Never stash, checkout, restore or delete what you didn't author.

Githooks

 - pnpm install will install the hooks.

Docs / Repo shape

 - docs/ is living: edit in place, keep it true. See docs/plans-jake for all the plans.
 - project/ is for history. See project/archive for the archives.
 - Code in ./src/ etc.
 - Top level directory is thin & lean.
 - Dev commands, layout, code rules in docs/dev.md
 - Scratch goes in ./tmp/<task>; delete it when done.

Code rules

 - In the test suite, No LLM, no claude, no herdr.
 - Every Chromium launch passes `--use-mock-keychain` and `--password-store=basic` (else a macOS keychain dialog opens).

Agent tooling

 - Claude Code and Codex load the same tooling from one source (meta MULTI-AGENT-TOOLING): skills in `.agents/skills/`, hook scripts in `.agents/hooks/`, hooks declared once in `.agents/hooks.json` (this repo's own in `.agents/hooks.local.json`). `pnpm agents:sync` writes the rest; never edit `.claude/settings.json` hooks, `.codex/hooks.json` or `.claude/skills` by hand. repo-kit stamps it: `node ../repo-kit/scripts/agent-sync.mjs --from ../repo-kit`.
 - SDK breaks (D29: a patch never breaks; every break is the next minor with its migration): the `sdk-breaking-release` skill.
