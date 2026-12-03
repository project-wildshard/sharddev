import { describe, expect, it } from 'vitest';
import { checkLines, lintedFiles, lintOutcome, runCheck, splitLintOutcome, type CheckSteps, type StepOutcome } from './check';

const pass = async (): Promise<StepOutcome> => await Promise.resolve({ status: 'pass' });
const steps = (overrides: Partial<CheckSteps> = {}): CheckSteps => ({ lint: pass, build: pass, validate: pass, prove: pass, report: pass, ...overrides });
function clock(): () => number { let tick = 0; return (): number => (tick += 10); }

describe('wildshard check (SA4)', () => {
  it('passes when every step passes or skips, timing each step in order', async () => {
    const result = await runCheck('/p', () => '/p/out', steps({ prove: async () => await Promise.resolve({ status: 'skip', note: 'no proof.json' }) }), clock());
    expect(result.verdict).toBe('pass');
    expect(result.steps.map(step => [step.name, step.status])).toEqual([['lint', 'pass'], ['build', 'pass'], ['validate', 'pass'], ['prove', 'skip'], ['report', 'pass']]);
    expect(result.steps.every(step => step.ms === 10)).toBe(true);
    expect(result).toMatchObject({ version: 1, project: '/p', output: '/p/out', refusals: [], warnings: [] });
  });

  it('turns a thrown step into a fail with its words, and skips what needs the build', async () => {
    const result = await runCheck('/p', () => '/p/out', steps({ build: async () => await Promise.reject(new Error('no generators/product.ts')) }), clock());
    expect(result.verdict).toBe('fail');
    expect(result.steps.map(step => step.status)).toEqual(['pass', 'fail', 'skip', 'skip', 'skip']);
    expect(result.steps[2]?.note).toBe('build failed');
    expect(result.refusals).toEqual([{ step: 'build', rule: 'build-refused', message: 'no generators/product.ts', fix: expect.stringMatching(/\.$/u), guide: 'GUIDE.md#build-refused' }]);
    expect(result.output).toBeNull();
  });

  it('keeps going after a lint failure so the author sees every refusal', async () => {
    const lint = async (): Promise<StepOutcome> => await Promise.resolve({ status: 'fail', refusals: [{ message: 'b is unused', lint: { code: 'eslint(no-unused-vars)', help: 'Remove it.' } }] });
    const result = await runCheck('/p', () => '/o', steps({ lint }), clock());
    expect(result.verdict).toBe('fail');
    expect(result.steps.map(step => step.status)).toEqual(['fail', 'pass', 'pass', 'pass', 'pass']);
    expect(checkLines(result)).toEqual(expect.arrayContaining(['  lint: b is unused', '    [eslint/no-unused-vars] fix: Remove it. (GUIDE.md#lint-rules)']));
    expect(checkLines(result).at(-1)).toMatch(/^check fail in /u);
  });

  it('carries a step\'s warnings, named like refusals, without failing the verdict (J198)', async () => {
    const message = 'isle is an unprepared draft (no preparation): api-server refuses a draft at commit, so prepare its folder and build it again before upload';
    const build = async (): Promise<StepOutcome> => await Promise.resolve({ status: 'pass', warnings: [{ message, as: 'shardfile' }] });
    const result = await runCheck('/p', () => '/o', steps({ build }), clock());
    expect(result.verdict).toBe('pass');
    expect(result.refusals).toEqual([]);
    expect(result.warnings).toEqual([{ step: 'build', rule: 'shardfile-draft', message, fix: expect.stringMatching(/^Run `wildshard prepare /u), guide: 'GUIDE.md#shardfile-draft' }]);
    expect(checkLines(result)).toEqual(expect.arrayContaining([`  build: warning: ${message}`, expect.stringMatching(/^ {4}\[shardfile-draft\] fix: .*\(GUIDE\.md#shardfile-draft\)$/u)]));
    expect(checkLines(result).at(-1)).toMatch(/^check pass in /u);
  });

  it('reads oxlint JSON into refusals with code, help and place', () => {
    const report = JSON.stringify({ number_of_files: 1, diagnostics: [{ message: "Variable 'b' is unused.", code: 'eslint(no-unused-vars)', help: 'Consider removing this declaration.', filename: 'x/a.ts', labels: [{ span: { line: 2, column: 7 } }] }, { message: 'Primary shard runtime source is forbidden', code: 'wildshard(no-shard-runtime)', filename: 'x/b.ts' }] });
    expect(lintOutcome(report, 1)).toEqual({ status: 'fail', refusals: [
      { message: "Variable 'b' is unused.", lint: { code: 'eslint(no-unused-vars)', help: 'Consider removing this declaration.' }, file: 'x/a.ts:2:7' },
      { message: 'Primary shard runtime source is forbidden', lint: { code: 'wildshard(no-shard-runtime)', help: null }, file: 'x/b.ts' },
    ] });
    expect(lintOutcome(JSON.stringify({ number_of_files: 3, diagnostics: [] }), 0)).toEqual({ status: 'pass' });
    expect(lintOutcome('No files found to lint. Please check your paths and ignore patterns.', 1).status).toBe('skip');
    expect(lintOutcome('Failed to parse oxlint configuration file.', 1).status).toBe('fail');
  });

  it('joins the type-aware run and the plain run over files no tsconfig includes, noting how many were skipped (DT3c)', () => {
    const clean = JSON.stringify({ number_of_files: 2, diagnostics: [] });
    const found = JSON.stringify({ number_of_files: 1, diagnostics: [{ message: 'Unsafe call of an `any` typed value.', code: 'typescript-eslint(no-unsafe-call)', filename: 'src/a.ts' }] });
    const none = 'No files found to lint. Please check your paths and ignore patterns.';
    expect(lintedFiles(clean)).toBe(2);
    expect(lintedFiles(none)).toBe(0);
    const note = 'type-aware lint skipped 2 files no tsconfig.json includes (without one their imports have no types); they had the other rules';
    expect(splitLintOutcome(lintOutcome(clean, 0), lintOutcome(clean, 0), lintedFiles(clean))).toEqual({ status: 'pass', note });
    // A finding in either run fails the step; a run that found no files (every file on one side) is no verdict.
    expect(splitLintOutcome(lintOutcome(found, 1), lintOutcome(clean, 0), 2)).toMatchObject({ status: 'fail', note, refusals: [{ file: 'src/a.ts' }] });
    expect(splitLintOutcome(lintOutcome(none, 1), lintOutcome(found, 1), 1)).toMatchObject({ status: 'fail', note: expect.stringMatching(/^type-aware lint skipped 1 file no /u) });
    expect(splitLintOutcome(lintOutcome(clean, 0), lintOutcome(none, 1), 0)).toEqual({ status: 'pass' });
    expect(splitLintOutcome(lintOutcome(none, 1), lintOutcome(none, 1), 0).status).toBe('skip');
  });
});
