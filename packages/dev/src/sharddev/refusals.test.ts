// SHARD-AUTHORING SA21 (J317): every refusal names a rule id, a one-line fix and a GUIDE.md section. The table must be
// whole, and a seeded set of bad shards, run through the real `check`, must print all three for every refusal.
// oxlint-disable-next-line import/no-nodejs-modules -- Seed bad projects under the repository's tmp.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve only owned fixture paths.
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { issueCodeRows, issueError } from '@wildshard/format/issue-codes';
import { readTar } from '@wildshard/format/tar';
import { GUIDE_FILE, LINT_OTHER, LINT_RULES, REFUSAL_ANCHORS, REFUSAL_RULES, lintRuleId, refusalCode, refusalNote, type RefusalStep } from '@wildshard/upload/sharddev/refusals';
import { checkLines, lintOutcome, runCheck, type CheckResult, type StepOutcome } from './check';
import { checkProject } from './checkProject';
import { newProject } from '@wildshard/build/project';
import { handwrittenTemplate } from '@wildshard/sdk/internal/handwritten';
import { runCli } from './cli';
import { draftMessage } from '@wildshard/upload/sharddev/draft';

const ALL = [...REFUSAL_RULES, ...LINT_RULES, LINT_OTHER];
const STEPS: readonly RefusalStep[] = ['lint', 'build', 'validate', 'prove', 'report', 'new', 'update', 'shardfile', 'pack', 'upload', 'account', 'delete'];

describe('the refusal table (SA21)', () => {
  it('gives every rule id a one-line fix and a GUIDE.md anchor, each unique', () => {
    for (const rule of ALL) {
      expect(rule.id, rule.id).toMatch(/^[a-z][a-z0-9-]*(?:\/[a-z0-9-]+)?$/u);
      expect(rule.anchor, rule.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
      expect(rule.fix, rule.id).toMatch(/^\S[^\n]{10,150}\.$/u);
    }
    expect(new Set(ALL.map(rule => rule.id)).size).toBe(ALL.length);
    expect(new Set(REFUSAL_ANCHORS).size).toBe(REFUSAL_ANCHORS.length);
  });

  it('gives every step one catch-all, so no refusal goes without a rule', () => {
    for (const step of STEPS) {
      expect(REFUSAL_RULES.filter(row => row.match === undefined && row.codes === undefined && row.steps !== 'any' && row.steps.includes(step)), step).toHaveLength(1);
      const rule = refusalNote(step, 'something nobody has seen yet').rule;
      expect(REFUSAL_RULES.find(row => row.id === rule)?.match, `${step}: ${rule}`).toBeUndefined();
    }
  });

  it('has a row for every wildshard lint rule the author config turns on', () => {
    const config = readFileSync(resolve(import.meta.dirname, '../../.oxlintrc.author.json'), 'utf8');
    const enabled = new Set([...config.matchAll(/"(wildshard(?:-sdk)?\/[a-z0-9-]+)"/gu)].map(match => match[1]));
    expect(enabled.size).toBeGreaterThan(40);
    const rows = new Set(LINT_RULES.map(rule => rule.id));
    expect([...enabled].filter(id => !rows.has(id ?? ''))).toEqual([]);
    expect([...rows].filter(id => !enabled.has(id))).toEqual([]);
  });

  it('reads lint diagnostics: wildshard rules by row, other rules with oxlint\'s help', async () => {
    expect(lintRuleId('wildshard-sdk(generator-imports)')).toBe('wildshard-sdk/generator-imports');
    const report = JSON.stringify({ number_of_files: 1, diagnostics: [
      { message: 'generator-imports: this import reaches into another shard\'s source', code: 'wildshard-sdk(generator-imports)', filename: 'src/shards/a/generators/x.ts' },
      { message: "Variable 'b' is unused.", code: 'eslint(no-unused-vars)', help: 'Consider removing this declaration.', filename: 'a.ts' },
      { message: 'parse error' }] });
    const outcome = lintOutcome(report, 1), pass = async (): Promise<StepOutcome> => await Promise.resolve({ status: 'pass' });
    const result = await runCheck('/p', () => null, { lint: async () => await Promise.resolve(outcome), build: pass, validate: pass, prove: pass, report: pass });
    expect(result.refusals.map(row => [row.rule, row.guide])).toEqual([
      ['wildshard-sdk/generator-imports', `${GUIDE_FILE}#lint-generator-imports`],
      ['eslint/no-unused-vars', `${GUIDE_FILE}#lint-rules`],
      ['lint-refused', `${GUIDE_FILE}#lint-refused`]]);
    expect(result.refusals[1]?.fix).toBe('Consider removing this declaration.');
  });

  it('names each report-card metric shard-format refuses, by its code', () => {
    const metrics: Readonly<Record<string, string>> = {
      'perf-critical-download': 'budget-download', 'perf-library-download-budget': 'budget-download', 'perf-far-draws': 'budget-draws',
      'perf-tile-triangles': 'budget-triangles', 'perf-playing-memory': 'budget-memory', 'perf-script-cpu': 'budget-script-cpu',
      'perf-script-fuel': 'budget-script-fuel', 'perf-script-samples-missing': 'budget-unmeasured', 'perf-native-resident-unmeasured': 'budget-unmeasured',
      'perf-script-sample-invalid': 'budget-unmeasured',
      'check-execution': 'check-execution', 'check-infrastructure': 'check-infrastructure',
    };
    // The code names the rule; the metric's words do not (`far draws` words a draws row, the code a download one here).
    for (const [code, rule] of Object.entries(metrics)) expect(refusalNote('report', 'far draws: 9 over 1', { code }).rule, code).toBe(rule);
    // Words with no code are the report step's catch-all: no row reads shard-format's metric words any more.
    expect(refusalNote('report', 'script CPU p95 us/tick: 9 over 1').rule).toBe('budget-over');
    // TC-NE6: report's warnings are the report-only caps, each named with its own fix.
    expect(refusalNote('report', 'tile 0/3/3 download bytes: 2567280 over 300000 (a report-only cap: upload still takes it)').rule).toBe('budget-report-only');
    // `build` and `validate` refuse the whole card in one line, in sharddev's own words (no code).
    for (const step of ['build', 'validate'] as const) expect(refusalNote(step, 'Performance report refused this shard').rule).toBe('budget-refused');
  });

  // SA41: shard-format gives every issue a stable code; each one must name a rule, so a code added upstream with no row
  // here fails this test (and GUIDE.md's anchor test covers the row's heading).
  it('names every format, engine-check and author warning code by exactly one row', () => {
    const codes: readonly string[] = [...issueCodeRows().map(row => row.code), 'check-execution', 'check-infrastructure', 'spawn-aware-radius',
      // ONE-FORMAT CC47: the creature caps (sdk creatureCaps.ts).
      'creature-bone-cap', 'creature-volume-cap', 'creature-triangles', 'creature-textures',
      // MEMORY-STRUCTURE STR13 and STR17: the triangle budget and the vertex layout ratchet.
      'triangle-budget', 'vertex-layout-copy',
      // The prepare checks (sdk prepareChecks.ts): what the client's prepare refuses.
      'creature-rig-joints', 'undeclared-fixed-draw'];
    expect(codes.length).toBeGreaterThanOrEqual(53);
    expect(codes).toContain('audio-container');
    const named = REFUSAL_RULES.flatMap(row => (row.codes ?? []).map(code => [code, row.id] as const));
    const unmapped = codes.filter(code => !named.some(([listed]) => listed === code));
    expect(unmapped, 'shard-format codes no row in refusals.ts names').toEqual([]);
    expect(named.map(([code]) => code).filter(code => !codes.includes(code)), 'rows naming an unknown format, engine-check or author warning code').toEqual([]);
    expect(new Set(named.map(([code]) => code)).size, 'a code named by two rows').toBe(named.length);
    for (const code of codes) {
      const rule = named.find(([listed]) => listed === code)?.[1];
      for (const step of STEPS) expect(refusalNote(step, 'words no row matches', { code }).rule, `${step} ${code}`).toBe(rule);
      expect(REFUSAL_ANCHORS, code).toContain(REFUSAL_RULES.find(row => row.id === rule)?.anchor);
    }
  });

  it('reads the code off shard-format\'s real refusals, through a cause sharddev wrapped them in', () => {
    let refused: unknown;
    try { readTar(new Uint8Array(100)); } catch (error) { refused = error; }
    expect(refusalCode(refused)).toBe('archive-invalid');
    expect(refusalCode(new Error('shard file step failed', { cause: refused }))).toBe('archive-invalid');
    expect(refusalNote('upload', 'tar: whatever words', { code: refusalCode(refused) }).rule).toBe('shardfile-invalid');
    // A host's code (Node's ENOENT) is not shard-format's: the words still name the rule.
    expect(refusalCode(Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }))).toBeUndefined();
    expect(refusalCode('not an error')).toBeUndefined();
  });

  // src/cli's tests run pack and upload's refusals through the real CLI (main.test.ts, hero.test.ts, upload.test.ts).
  it('names the refusals whose words come from elsewhere', () => {
    expect(refusalNote('upload', 'upload needs --channel staging or --channel prod, not --channel live').rule).toBe('upload-channel');
    // shard-format's audio rules (AU5) refuse with a code; shardfile-audio.test.ts holds the real refusal.
    const audio = issueError('audio-refused', 'Audio rules (AU5) refuse loud-test: loud-test holds 11.00 MB of its own audio');
    expect(refusalNote('upload', audio.message, { code: refusalCode(audio) }).rule).toBe('audio-refused');
    expect(refusalNote('validate', 'Build failed with 1 error: Cannot resolve entry module x/shard.config.ts.').rule).toBe('source-file-missing');
    // J540, OPEN-UPLOADS OU1: api-server's upload gate, word for word.
    const unproven = "/api/shardfiles/uploads answered 403: this account's email is not proven yet, so it may not upload (J540): sign in with your email: run wildshard login, or wildshard upload and enter your email when it asks";
    expect(refusalNote('upload', unproven).rule).toBe('upload-not-signed-in');
    expect(refusalNote('upload', 'commit answered 403: zone cap: an email may have 3 zones and this one has 3 (J540); upload a new version of one of them, or delete one with wildshard delete <slug>').rule).toBe('upload-zone-cap');
    expect(refusalNote('upload', 'commit answered 401: your sign-in has ended: sign in with your email: run wildshard login, or wildshard upload and enter your email when it asks').rule).toBe('upload-not-signed-in');
    expect(refusalNote('upload', 'not signed in: run wildshard login <email>, or set WILDSHARD_API_KEY').rule).toBe('account-key-missing');
  });
});

describe('a seeded set of bad shards through the real check (SA21)', () => {
  let scratch = '';
  const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  beforeAll(() => { mkdirSync('tmp', { recursive: true }); scratch = mkdtempSync(resolve('tmp', 'refusal-shards-')); });
  afterAll(() => { log.mockRestore(); rmSync(scratch, { recursive: true, force: true }); });

  /** A fresh empty project named `slug` under its own case folder, with `edit` applied. */
  function seeded(name: string, edit: (project: string) => void): string {
    const project = resolve(scratch, name, 'isle');
    mkdirSync(resolve(scratch, name));
    newProject(project, 'isle');
    edit(project);
    return project;
  }
  function expectNamed(result: CheckResult, rules: readonly string[]): void {
    expect(result.verdict).toBe('fail');
    expect(result.refusals.map(row => row.rule)).toEqual(rules);
    const lines = checkLines(result);
    for (const refusal of result.refusals) {
      const rule = ALL.find(row => row.id === refusal.rule);
      expect(rule, refusal.rule).toBeDefined();
      expect(refusal.fix).toBe(rule?.fix);
      expect(refusal.guide).toBe(`${GUIDE_FILE}#${rule?.anchor ?? ''}`);
      expect(lines).toContain(`    [${refusal.rule}] fix: ${refusal.fix} (${refusal.guide})`);
    }
  }
  const check = async (project: string): Promise<CheckResult> => await checkProject(project, resolve(project, '../out'));

  it('a missing project, a config with no default export, a syntax error and a broken JSON row', async () => {
    expectNamed(await check(resolve(scratch, 'nowhere', 'isle')), ['source-file-missing']);
    expectNamed(await check(seeded('no-default', project => { writeFileSync(resolve(project, 'shard.config.ts'), 'export const product = 1;\n'); })), ['config-default-export']);
    expectNamed(await check(seeded('syntax', project => { writeFileSync(resolve(project, 'shard.config.ts'), 'export const = ;\n'); })), ['source-syntax']);
    expectNamed(await check(seeded('json', project => {
      writeFileSync(resolve(project, 'data/extra.json'), '{ "rows": [');
      writeFileSync(resolve(project, 'generators/card.ts'), `import extra from '../data/extra.json' with { type: 'json' };\nexport const EXTRA = extra;\n${readFileSync(resolve(project, 'generators/card.ts'), 'utf8')}`);
    })), ['json-syntax']);
  });

  it('a field the schema refuses and a broken proof tape', async () => {
    expectNamed(await check(seeded('slug', project => {
      const card = resolve(project, 'generators/card.ts');
      writeFileSync(card, readFileSync(card, 'utf8').replaceAll('"isle"', '"Bad Slug!"'));
    })), ['source-schema']);
    expectNamed(await check(seeded('proof', project => { writeFileSync(resolve(project, 'proof.json'), '{ "steps": 3 }'); })), ['proof-tape-invalid']);
  });

  // HOST-AUDIT HA25: ABI 0 and v1 are retired (WASM-HOST H26), so check refuses both, as the api and engine do. A
  // hand-written shard file's src/ (shard-stranger's shape) packs its own sim/scripts rows and Wasm, so the format refuses.
  function handwritten(name: string, edit: (source: string) => void): string {
    const source = resolve(scratch, name, 'src');
    mkdirSync(resolve(scratch, name));
    cpSync(handwrittenTemplate(), source, { recursive: true });
    edit(source);
    return source;
  }
  const scripts = (source: string): string => resolve(source, 'sections/sim/scripts.json');

  it('an abi \'1.0\' decision row in a hand-written shard file', async () => {
    const result = await check(handwritten('abi-one', source => {
      const text = readFileSync(scripts(source), 'utf8');
      expect(text).toContain('"abi":"2.0"');
      writeFileSync(scripts(source), text.replaceAll('"abi":"2.0"', '"abi":"1.0"'));
    }));
    expectNamed(result, ['script-abi-retired']);
    expect(result.refusals[0]?.message).toMatch(/Decision script \S+ is abi '1\.0'/u);
  });

  it('an ABI 0 module: a hand-written Wasm file no v2 row names', async () => {
    const result = await check(handwritten('abi-zero-file', source => { writeFileSync(scripts(source), '[]\n'); }));
    expectNamed(result, ['script-abi-retired']);
    expect(result.refusals[0]?.message).toMatch(/Wasm module [0-9a-f]{64} has no ABI v2 contract/u);
  });

  it('an ABI 0 module: an authored Wasm blob with no v2 contract', async () => {
    // A module exporting ABI 0's on_tick, the shape every pre-v2 script had.
    const abiZero = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 7, 11, 1, 7,
      ...new TextEncoder().encode('on_tick'), 0, 0, 10, 4, 1, 2, 0, 11]);
    expect(WebAssembly.Module.exports(new WebAssembly.Module(abiZero)).map(row => row.name)).toEqual(['on_tick']);
    expectNamed(await check(seeded('abi-zero-blob', project => {
      writeFileSync(resolve(project, 'behaviour/old.wasm'), abiZero);
      writeFileSync(resolve(project, 'generators/output.ts'), "import type { ProjectOutput } from '@wildshard/sdk/projectOutput';\n\n"
        + "export const output = { blobs: [{ name: 'behaviour/old.wasm', kind: 'wasm', source: 'behaviour/old.wasm' }] } satisfies ProjectOutput;\n");
    })), ['script-abi-retired']);
  });

  it('passes a fresh project with one warning: its shard file is an unprepared draft (J198)', async () => {
    const result = await check(seeded('draft', () => undefined));
    expect(result.refusals.filter(row => row.step !== 'lint')).toEqual([]);
    expect(result.steps.find(step => step.name === 'build')?.status).toBe('pass');
    expect(result.warnings).toEqual([{ step: 'build', rule: 'shardfile-draft', message: draftMessage('isle'), fix: REFUSAL_RULES.find(row => row.id === 'shardfile-draft')?.fix, guide: `${GUIDE_FILE}#shardfile-draft` }]);
    expect(checkLines(result)).toEqual(expect.arrayContaining([`  build: warning: ${draftMessage('isle')}`, expect.stringMatching(/^ {4}\[shardfile-draft\] fix: /u)]));
  });

  it('prints the rule, fix and guide under the refusal of every other author verb', async () => {
    const taken = seeded('taken', () => undefined);
    await expect(runCli(['new', taken])).rejects.toThrow(`[new-target] fix: ${REFUSAL_RULES.find(row => row.id === 'new-target')?.fix ?? ''} (${GUIDE_FILE}#new-target)`);
    await expect(runCli(['validate', resolve(scratch, 'nowhere', 'other.json')])).rejects.toThrow(`(${GUIDE_FILE}#usage)`);
    await expect(runCli(['build', taken, resolve(scratch, 'taken-out'), '--unknown-flag'])).rejects.toThrow('[usage] fix:');
    // TS21: check takes one non-empty --output=<slug>.
    await expect(runCli(['check', taken, '--output='])).rejects.toThrow('[usage] fix:');
    await expect(runCli(['check', taken, '--output=a', '--output=b'])).rejects.toThrow('[usage] fix:');
    const product = resolve(scratch, 'not-a-product');
    mkdirSync(product);
    writeFileSync(resolve(product, 'shard.json'), '{}');
    // shard-format refuses `{}` as an index with its code (SA41), which names the rule.
    await expect(runCli(['validate', product])).rejects.toThrow(`(${GUIDE_FILE}#shardfile-index)`);
    await expect(runCli(['prove', taken, resolve(scratch, 'absent-proof.json')])).rejects.toThrow(/^absent-proof\.json: ENOENT[^\n]*\n {2}\[source-file-missing\] fix: /u);
  });
});

describe('the shard file build writes (SA3)', () => {
  it('names the hero, link and format refusals of the shard file step, as pack did', () => {
    const stale = 'the hero of dunes is older than its content (captured 2026-11-12T00:00:00.000Z); serve this candidate';
    expect(refusalNote('shardfile', stale).rule).toBe('hero-stale');
    expect(refusalNote('pack', stale).rule).toBe('hero-stale');
    expect(refusalNote('shardfile', 'the shard file folder out/dunes does not carry the captured hero (thumb)').rule).toBe('hero-not-in-product');
    expect(refusalNote('shardfile', 'not a regular file: out/dunes/link.json').rule).toBe('shardfile-link');
    expect(refusalNote('shardfile', "ENOENT: no such file or directory, scandir 'out/dunes'").rule).toBe('shardfile-folder-missing');
    expect(refusalNote('shardfile', 'no shard.json in the shardfile', { code: 'index-invalid' }).rule).toBe('shardfile-index');
    expect(refusalNote('shardfile', 'Invalid shardfile: bad index', { code: 'shard-schema' }).rule).toBe('shardfile-section');
    expect(refusalNote('pack', 'pack needs a shard file folder').rule).toBe('shardfile-folder-missing');
  });

  // QA 11-13 row 2 (J198, J259): one rule for a draft, a warning from build and check, a refusal from upload.
  it('names an unprepared draft shardfile-draft, in build\'s warning and upload\'s refusal', () => {
    const message = draftMessage('dunes');
    expect(message).toMatch(/^dunes is an unprepared draft \(no preparation\): /u);
    for (const step of ['shardfile', 'upload'] as const) expect(refusalNote(step, message)).toEqual({ rule: 'shardfile-draft', guide: `${GUIDE_FILE}#shardfile-draft`, fix: REFUSAL_RULES.find(row => row.id === 'shardfile-draft')?.fix });
    expect(REFUSAL_RULES.find(row => row.id === 'shardfile-draft')?.fix).toMatch(/wildshard prepare .*wildshard build <folder>.*WILDSHARD_PREPARATION_URL/u);
  });

});
