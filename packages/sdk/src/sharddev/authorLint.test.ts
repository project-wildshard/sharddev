// oxlint-disable-next-line import/no-nodejs-modules -- Lay out a scratch sdk and shard repo.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Lay out a scratch sdk and shard repo.
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authorLintPlan, tsgolintFrom, typeCoverage } from './authorLint';

// SS3 follow-up: `wildshard check` lints an npm-installed shard repo with the repo's own `.oxlintrc.author.json`.
describe('the author lint check runs (authorLintPlan)', () => {
  let scratch = '', sdk = '', repo = '';
  const oxlint = (root: string): string | undefined => (root === repo || root === sdk ? `${root}/oxlint` : undefined);
  const write = (path: string, text: string): void => { mkdirSync(resolve(path, '..'), { recursive: true }); writeFileSync(path, text); };
  beforeAll(() => {
    mkdirSync('tmp', { recursive: true });
    scratch = mkdtempSync(resolve('tmp', 'author-lint-'));
    sdk = resolve(scratch, 'sdk'); repo = resolve(scratch, 'shard-isle');
    write(resolve(sdk, '.oxlintrc.author.json'), '{}');
    // A checkout: engine (whose plugin the SDK's config loads from the working directory) under its own node_modules.
    write(resolve(sdk, 'node_modules/@wildshard/engine/lint/wildshard-plugin.js'), '');
    write(resolve(repo, '.oxlintrc.author.json'), '{}');
    write(resolve(repo, 'src/shard.config.ts'), 'export default {};\n');
  });
  afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

  it("runs a repo's own config from the repo root over src, with its oxlint and ratchet", () => {
    expect(authorLintPlan(resolve(repo, 'src'), sdk, oxlint)).toEqual({ kind: 'run', bin: `${repo}/oxlint`, cwd: repo,
      args: ['-c', resolve(repo, '.oxlintrc.author.json'), '--format', 'json', 'src'], env: {} });
    write(resolve(repo, 'lint/ratchet.json'), '{}');
    expect(authorLintPlan(resolve(repo, 'src'), sdk, oxlint)).toMatchObject({ env: { WILDSHARD_RATCHET_FILE: resolve(repo, 'lint/ratchet.json') } });
    expect(authorLintPlan(resolve(repo, 'src'), sdk, (root: string) => (root === sdk ? 'sdk-oxlint' : undefined))).toMatchObject({ bin: 'sdk-oxlint', cwd: repo });
  });

  it('finds a multi-shard repo\'s root from src/shards/<slug>', () => {
    write(resolve(repo, 'src/shards/dunes/shard.config.ts'), 'export default {};\n');
    expect(authorLintPlan(resolve(repo, 'src/shards/dunes'), sdk, oxlint)).toMatchObject({ cwd: repo,
      args: ['-c', resolve(repo, '.oxlintrc.author.json'), '--format', 'json', 'src/shards/dunes'] });
  });

  it("falls back to the SDK's config from the SDK root, else skips naming the missing config", () => {
    const loose = resolve(scratch, 'loose/isle');
    mkdirSync(loose, { recursive: true });
    writeFileSync(resolve(scratch, 'loose/package.json'), '{}');
    expect(authorLintPlan(loose, sdk, oxlint)).toEqual({ kind: 'run', bin: `${sdk}/oxlint`, cwd: sdk,
      args: ['-c', resolve(sdk, '.oxlintrc.author.json'), '--format', 'json', loose], env: {} });
    const plan = authorLintPlan(loose, resolve(scratch, 'npm-sdk'), oxlint);
    expect(plan.kind).toBe('skip');
    expect(plan.kind === 'skip' ? plan.note : '').toMatch(/has no \.oxlintrc\.author\.json/u);
    expect(authorLintPlan(resolve(repo, 'src'), sdk, () => undefined).kind).toBe('skip');
    // TC-NE4: an installed sdk ships its config for `new` to copy; with no engine beside it, it is not run from there.
    write(resolve(scratch, 'installed-sdk/.oxlintrc.author.json'), '{}');
    expect(authorLintPlan(loose, resolve(scratch, 'installed-sdk'), oxlint).kind).toBe('skip');
    expect(authorLintPlan(resolve(scratch, 'nowhere'), sdk, oxlint)).toEqual({ kind: 'skip', note: `no source at ${resolve(scratch, 'nowhere')} to lint` });
  });

  it('skips, naming the install, while the extended sdk base is missing (DT3a)', () => {
    const fresh = resolve(scratch, 'shard-fresh');
    write(resolve(fresh, '.oxlintrc.author.json'), '{ "extends": ["./node_modules/@wildshard/sdk/lint/author.json"], "overrides": [] }');
    write(resolve(fresh, 'src/shard.config.ts'), 'export default {};\n');
    const plan = authorLintPlan(resolve(fresh, 'src'), sdk, oxlint);
    expect(plan.kind === 'skip' ? plan.note : '').toMatch(/loads \.\/node_modules\/@wildshard\/sdk\/lint\/author\.json, .*run pnpm install/u);
    write(resolve(fresh, 'node_modules/@wildshard/sdk/lint/author.json'), '{}');
    expect(authorLintPlan(resolve(fresh, 'src'), sdk, (root: string) => (root === sdk ? 'sdk-oxlint' : undefined))).toMatchObject({ kind: 'run', cwd: fresh });
  });

  it("runs type-aware with the repo's own oxlint-tsgolint, unless its config turns it off (DT3c)", () => {
    const typed = resolve(scratch, 'shard-typed'), config = resolve(typed, '.oxlintrc.author.json');
    write(config, '{ "extends": [], "overrides": [] }');
    write(resolve(typed, 'src/shard.config.ts'), 'export default {};\n');
    write(resolve(typed, 'tsconfig.json'), '{ "include": ["src"] }');
    const tsgolint = (root: string): string | undefined => (root === typed ? `${typed}/tsgolint` : undefined);
    expect(authorLintPlan(resolve(typed, 'src'), sdk, () => 'oxlint', tsgolint)).toEqual({ kind: 'run', bin: 'oxlint', cwd: typed,
      args: ['-c', config, '--type-aware', '--format', 'json', 'src'], env: { OXLINT_TSGOLINT_PATH: `${typed}/tsgolint` } });
    // No helper and no ask: the plain lint, as before.
    expect(authorLintPlan(resolve(typed, 'src'), sdk, () => 'oxlint', () => undefined)).toMatchObject({ kind: 'run', args: ['-c', config, '--format', 'json', 'src'], env: {} });
    write(config, '{ "options": { "typeAware": false } }');
    expect(authorLintPlan(resolve(typed, 'src'), sdk, () => 'oxlint', tsgolint)).toMatchObject({ kind: 'run', args: ['-c', config, '--format', 'json', 'src'], env: {} });
    // A config that asks for it with no helper installed says how to install it, instead of oxlint's bare failure.
    write(config, '{ "options": { "typeAware": true } }');
    const plan = authorLintPlan(resolve(typed, 'src'), sdk, () => 'oxlint', () => undefined);
    expect(plan.kind === 'skip' ? plan.note : '').toMatch(/asks for type-aware lint, .*npr install --frozen/u);
    expect(authorLintPlan(resolve(typed, 'src'), sdk, () => 'oxlint', tsgolint)).toMatchObject({ kind: 'run', args: ['-c', config, '--type-aware', '--format', 'json', 'src'] });
  });

  it('lints type-aware only the files a tsconfig program includes; the rest get the plain rules (DT3c)', () => {
    const split = resolve(scratch, 'shard-split'), config = resolve(split, '.oxlintrc.author.json');
    write(config, '{ "extends": [], "overrides": [] }');
    write(resolve(split, 'package.json'), '{}');
    // The root tsconfig names a.ts, which imports c.ts; a nested one includes its own folder; b.ts and [slug].ts are in none.
    write(resolve(split, 'tsconfig.json'), '{ "compilerOptions": { "allowImportingTsExtensions": true, "noEmit": true }, "files": ["src/a.ts"] }');
    write(resolve(split, 'src/a.ts'), "import { c } from './c.ts';\nexport const a = c;\n");
    write(resolve(split, 'src/c.ts'), 'export const c = 1;\n');
    write(resolve(split, 'src/b.ts'), 'export const b = 2;\n');
    write(resolve(split, 'src/[slug].ts'), 'export const slug = 3;\n');
    write(resolve(split, 'src/notes.md'), 'not source\n');
    write(resolve(split, 'src/sub/tsconfig.json'), '{ "include": ["*.ts"] }');
    write(resolve(split, 'src/sub/d.ts'), 'export const d = 4;\n');
    write(resolve(split, 'src/node_modules/e/index.ts'), 'export const e = 5;\n');
    const coverage = typeCoverage(split, resolve(split, 'src'));
    expect(coverage).toEqual({ typed: ['src/a.ts', 'src/c.ts', 'src/sub/d.ts'].map(file => resolve(split, file)),
      untyped: ['src/[slug].ts', 'src/b.ts'].map(file => resolve(split, file)) });
    expect(typeCoverage(split, resolve(split, 'src/b.ts'))).toEqual({ typed: [], untyped: [resolve(split, 'src/b.ts')] });
    // The type-aware run leaves the untyped files out and the plain run lints only them; both walk src, so oxlint's ignores hold.
    const ignore = (files: readonly string[]): string[] => files.flatMap(file => ['--ignore-pattern', file]);
    expect(authorLintPlan(resolve(split, 'src'), sdk, () => 'oxlint', () => 'tsgolint')).toEqual({ kind: 'run', bin: 'oxlint', cwd: split,
      args: ['-c', config, '--type-aware', ...ignore(['src/\\[slug\\].ts', 'src/b.ts']), '--format', 'json', 'src'], env: { OXLINT_TSGOLINT_PATH: 'tsgolint' },
      untyped: ['-c', config, ...ignore(['src/a.ts', 'src/c.ts', 'src/sub/d.ts']), '--format', 'json', 'src'] });
    // No type-aware lint, no split.
    expect(authorLintPlan(resolve(split, 'src'), sdk, () => 'oxlint', () => undefined)).not.toHaveProperty('untyped');
  });

  it('finds oxlint-tsgolint from the environment or a normal install, and nothing in a repo without one (DT3c)', () => {
    const installed = resolve(scratch, 'shard-installed'), binary = resolve(installed, `node_modules/@oxlint-tsgolint/${process.platform}-${process.arch}/tsgolint`);
    write(resolve(installed, 'package.json'), '{ "name": "shard-installed" }');
    expect(tsgolintFrom(installed, {})).toBeUndefined();
    write(resolve(installed, 'node_modules/oxlint-tsgolint/package.json'), '{ "name": "oxlint-tsgolint", "version": "7.0.2004" }');
    write(binary, '');
    expect(tsgolintFrom(installed, {})).toBe(binary);
    expect(tsgolintFrom(installed, { OXLINT_TSGOLINT_PATH: resolve(installed, 'package.json') })).toBe(resolve(installed, 'package.json'));
    expect(tsgolintFrom(installed, { OXLINT_TSGOLINT_PATH: resolve(installed, 'missing') })).toBeUndefined();
    expect(tsgolintFrom(resolve(scratch, 'nowhere'), {})).toBeUndefined();
  });
});
