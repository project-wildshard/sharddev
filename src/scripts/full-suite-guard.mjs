// PUSH-GATE PG7 (engine SF74 W1, light; Jake D5: sharddev only): a lane never runs the whole suite here. `pnpm check`
// is 25 minutes under load (meta asks 2026-12-03 row 19), and hosted CI runs every member of it on each push; the
// pre-push runs what the change reaches (`pnpm check:push`, PG4). `pnpm check` calls this first.
//   CI=true             hosted CI: the suite runs
//   WS_FULL_SUITE=1     a release, or reproducing a red CI named (meta docs/flow/RULES.md section 2)
const run = process.env.CI === 'true' || process.env.WS_FULL_SUITE === '1';
if (!run) {
  console.error(`full suite: refused: lanes do not run the full suite (meta RULES section 1; PUSH-GATE PG7). Hosted CI
runs it on every push; run what your change reaches instead:
    pnpm check:push                                          the push gate by hand (origin/main...HEAD)
    pnpm --dir packages/<pkg> exec vitest related --run <changed file> ...
    node --test <test file> ...
For a release, or to reproduce a red CI named: WS_FULL_SUITE=1 pnpm check`);
  process.exit(1);
}
