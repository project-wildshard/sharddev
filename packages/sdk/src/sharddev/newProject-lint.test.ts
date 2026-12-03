// oxlint-disable-next-line import/no-nodejs-modules -- Spawn the planned oxlint run over a scaffolded repo.
import { spawnSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- Scaffold new repos into a scratch folder and link their packages.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the scratch repos and this sdk checkout.
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AUTHOR_LINT_CONFIG, authorLintPlan } from './authorLint';
import { AUTHOR_LINT_BASE, writeShardRepo } from './newProject';

// TEMPLATE-E2E TC-NE4 (NEW-SHARD-E2E F4): `wildshard check .` on an untouched new repo ran no lint, because the repo had
// no `.oxlintrc.author.json`. Every shape `new` writes now carries one, and its own source passes it.
const SDK = resolve(import.meta.dirname, '../..');

describe('a new repo lints from its first check (TC-NE4)', () => {
  let scratch = '';
  beforeAll(() => { mkdirSync('tmp', { recursive: true }); scratch = mkdtempSync(resolve('tmp', 'new-lint-')); });
  afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

  it.each([['scene', {}], ['empty', { empty: true }]] as const)('%s: the config extends the installed sdk\'s base and the source passes it, with no engine installed', (name, options) => {
    const repo = resolve(scratch, name);
    writeShardRepo(repo, `lint-${name}`, options);
    let config = readFileSync(resolve(repo, AUTHOR_LINT_CONFIG), 'utf8');
    // DT3a (D5, D6): the config is the extend, its ignores and an empty overrides block; the rules are the sdk's.
    expect(config.split('\n').length).toBeLessThan(20);
    expect(config).toContain(`"extends": [${JSON.stringify(AUTHOR_LINT_BASE)}]`);
    expect(config).toContain('"overrides": []');
    expect(config).not.toMatch(/jsPlugins|engine|"rules"|src\/shards\/\*\/|\$schema/u);
    // A9: the bare scene passes the strictest gate too (shard-showcase's): nursery rules and unused disables are errors.
    // (Type-aware needs oxlint-tsgolint, which this suite does not install; A9's receipt has that run.)
    if (name === 'empty') {
      config = config.replace('"overrides": []', '"categories": { "nursery": "error" },\n  "options": { "denyWarnings": true, "reportUnusedDisableDirectives": "error" },\n  "overrides": []');
      writeFileSync(resolve(repo, AUTHOR_LINT_CONFIG), config);
    }
    // Before `pnpm install` the base is not there: lint skips and says to install, rather than oxlint stopping blind.
    const before = authorLintPlan(resolve(repo, 'src'), SDK);
    expect(before.kind === 'skip' ? before.note : '').toMatch(/node_modules\/@wildshard\/sdk\/lint\/author\.json.*run pnpm install/u);
    // The installed packages a repo resolves its base and imports through: this sdk checkout and its pins. No engine.
    mkdirSync(resolve(repo, 'node_modules/@wildshard'), { recursive: true });
    symlinkSync(SDK, resolve(repo, 'node_modules/@wildshard/sdk'));
    for (const pkg of ['@wildshard/format', 'three']) symlinkSync(resolve(SDK, 'node_modules', pkg), resolve(repo, 'node_modules', pkg));
    // oxlint skips paths a parent checkout ignores (scratch sits under tmp/); a new repo is its own git root.
    expect(spawnSync('git', ['init', '-q', '.'], { cwd: repo }).status).toBe(0);
    const plan = authorLintPlan(resolve(repo, 'src'), SDK);
    if (plan.kind !== 'run') throw new Error(plan.note);
    expect(plan.cwd).toBe(repo);
    expect(existsSync(plan.bin)).toBe(true);
    const lint = (): { status: number | null; rows: string[]; files: number } => {
      const run = spawnSync(plan.bin, plan.args, { cwd: plan.cwd, env: { ...process.env, ...plan.env }, encoding: 'utf8' });
      const report = JSON.parse(run.stdout) as { diagnostics: { message: string; filename: string }[]; number_of_files: number };
      return { status: run.status, rows: report.diagnostics.map(row => `${row.filename}: ${row.message}`), files: report.number_of_files };
    };
    const clean = lint();
    expect(clean.rows).toEqual([]);
    expect(clean.files).toBeGreaterThan(0);
    expect(clean.status).toBe(0);
    // The red control: a planted host (engine) import in shard source is refused by the sdk's own rules.
    writeFileSync(resolve(repo, 'src/generators/planted.ts'), "import { createRng } from '@wildshard/engine/rng';\n\nexport const planted: unknown = createRng;\n");
    const planted = lint();
    expect(planted.status).not.toBe(0);
    expect(planted.rows.join('\n')).toMatch(/src\/generators\/planted\.ts: .*@wildshard\/engine/u);
  }, 120_000);
});
