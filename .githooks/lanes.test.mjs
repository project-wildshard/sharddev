import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENV, ok, roots, sandbox } from './test-helpers.mjs';

describe('check lanes', () => {
  const MSG = ok('feat: add code');
  const toolchain = (box, scripts) => {
    // Committed: the push lane gates the pushed commit in a clean copy (M1).
    mkdirSync(join(box.root, 'node_modules'), { recursive: true });
    box.commit({ 'package.json': JSON.stringify({ name: 'sandbox', private: true, scripts }) }, MSG, { env: { SKIP_CHECK: '1' } });
  };
  // `true` ignores the file arguments the commit lane appends.
  const pass = { typecheck: 'true', lint: 'true', 'format:check': 'true', check: 'true' };
  // A script that records the file arguments pnpm passed it.
  const record = (file) => `node -e "require('fs').writeFileSync('${file}', process.argv.slice(1).join(' '))" --`;

  test('no package.json scripts: lanes stay dormant', () => {
    const result = sandbox().commit({ 'src/a.ts': 'export {};\n' }, MSG);
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stderr, /lane/);
  });
  test('runs lint, format:check and typecheck on commit', () => {
    const box = sandbox();
    toolchain(box, pass);
    const result = box.commit({ 'src/a.ts': 'export {};\n' }, MSG);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /commit lane: pnpm lint, format:check, typecheck[\s\S]*green/);
  });
  test('lint and format see only the staged code files under src/ and kit/', () => {
    const box = sandbox();
    toolchain(box, { ...pass, lint: record(join(box.root, 'lint.args')), 'format:check': record(join(box.root, 'format.args')) });
    box.write('unstaged.ts', 'export {};\n');
    const result = box.commit({ 'src/a.ts': 'export {};\n', 'src/b.json': '{}\n', 'c.md': '# c\n', 'docs/d.json': '{}\n' }, MSG);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(join(box.root, 'lint.args'), 'utf8'), 'src/a.ts');
    assert.equal(readFileSync(join(box.root, 'format.args'), 'utf8'), '--no-error-on-unmatched-pattern src/a.ts src/b.json');
  });
  test('a failing script blocks the commit and shows its output', () => {
    const box = sandbox();
    toolchain(box, { ...pass, lint: 'node -e "console.error(\'no-any: a.ts:1\');process.exit(1)"' });
    const result = box.commit({ 'src/a.ts': 'export {};\n' }, MSG);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /pnpm lint failed:[\s\S]*no-any: a\.ts:1[\s\S]*pnpm lint:fix/);
  });
  test('commits with no code or JSON skip the lane', () => {
    const box = sandbox();
    toolchain(box, { ...pass, lint: 'node -e "process.exit(1)"', typecheck: 'node -e "process.exit(1)"' });
    const result = box.commit({ 'docs/x.md': '# x\n', 'run.sh': 'echo hi\n' }, MSG);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /no code staged/);
  });
  test('over the hard budget blocks, unless SKIP_BUDGET=1', () => {
    const box = sandbox();
    toolchain(box, { ...pass, typecheck: 'node -e "setTimeout(()=>{},300)"' });
    // an idle machine: a loaded one only warns (commit-budget.mjs)
    const slow = { PRECOMMIT_SOFT_S: '0', PRECOMMIT_HARD_S: '0.1', PRECOMMIT_LOAD: '0' };
    const blocked = box.commit({ 'src/a.ts': 'export {};\n' }, MSG, { env: slow });
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /over the 0\.1 s budget/);
    assert.equal(box.commit({ 'src/a.ts': 'export {};\n' }, MSG, { env: { ...slow, SKIP_BUDGET: '1' } }).status, 0);
    const loaded = box.commit({ 'src/a.ts': 'export const a = 1;\n' }, MSG, { env: { ...slow, PRECOMMIT_LOAD: '1000' } });
    assert.equal(loaded.status, 0);
    assert.match(loaded.stderr, /on a loaded machine/);
  });
  test('missing node_modules blocks with a fix', () => {
    const box = sandbox();
    toolchain(box, pass);
    rmSync(join(box.root, 'node_modules'), { recursive: true });
    const result = box.commit({ 'src/a.ts': 'export {};\n' }, MSG);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /node_modules is missing/);
  });
  test('a red pnpm check blocks the push', () => {
    const box = sandbox();
    toolchain(box, { ...pass, check: 'node -e "console.error(\'knip: unused export\');process.exit(1)"' });
    const remote = mkdtempSync(join(tmpdir(), 'repo-remote-'));
    roots.push(remote);
    spawnSync('git', ['init', '-q', '--bare', remote], { env: ENV });
    box.git(['remote', 'add', 'origin', remote]);
    const result = box.git(['push', '-q', 'origin', 'main']);
    assert.notEqual(result.status, 0, 'push should have been blocked');
    // no check:push in the tree: the push lane runs the whole check, as before PUSH-GATE PG3
    assert.match(result.stderr, /push lane: pnpm check(?!:)[\s\S]*knip: unused export/);
  });

  // PUSH-GATE PG3 (meta asks 2026-12-03 row 22; D1, D2, D5, D6): sharddev's own push switch.
  const origin = (box) => {
    const remote = mkdtempSync(join(tmpdir(), 'repo-remote-'));
    roots.push(remote);
    spawnSync('git', ['init', '-q', '--bare', remote], { env: ENV });
    box.git(['remote', 'add', 'origin', remote]);
  };
  // A check:push that records the mode and the changed files the gate handed it.
  const seen = (file) => `node -e "require('fs').writeFileSync('${file}', JSON.stringify([process.env.WS_PUSH_MODE, process.env.WS_PUSH_FILES]))"`;
  const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
  test('with check:push the push lane runs it and never check', () => {
    const box = sandbox(), file = join(box.root, 'push.seen');
    toolchain(box, { ...pass, check: 'node -e "process.exit(1)"', 'check:push': seen(file) });
    origin(box);
    const result = box.git(['push', '-q', 'origin', 'main']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /push lane: pnpm check:push\b/);
    // a first push has no main to compare with: static checks here, the suite on hosted CI (D6)
    assert.equal(read(file)[0], 'ci-only');
  });
  test('the gate hands check:push the changed files and a mode: docs, related, ci-only', () => {
    const box = sandbox(), file = join(box.root, 'push.seen');
    toolchain(box, { ...pass, 'check:push': seen(file) });
    origin(box);
    assert.equal(box.git(['push', '-q', 'origin', 'main'], { SKIP_CHECK: '1' }).status, 0);
    box.commit({ 'docs/x.md': '# x\n' }, MSG);
    assert.equal(box.git(['push', '-q', 'origin', 'main']).status, 0);
    assert.deepEqual(read(file), ['docs', 'docs/x.md\nproject/journal/2026-11-04.md']);
    box.commit({ 'src/a.ts': 'export const a = 1;\n' }, MSG);
    assert.equal(box.git(['push', '-q', 'origin', 'main']).status, 0);
    assert.deepEqual(read(file), ['related', 'project/journal/2026-11-04.md\nsrc/a.ts']);
    box.commit({ 'src/b.ts': 'export const b = 1;\n', 'tsconfig.json': '{}\n' }, MSG);
    assert.equal(box.git(['push', '-q', 'origin', 'main']).status, 0);
    assert.equal(read(file)[0], 'ci-only');
  });
  test('a push gate over the line warns, writes an AMBER receipt and still pushes (D2)', () => {
    const box = sandbox(), receipts = join(box.root, 'receipts.log');
    toolchain(box, { ...pass, 'check:push': 'node -e "setTimeout(()=>{},300)"' });
    origin(box);
    const result = box.git(['push', '-q', 'origin', 'main'], { WS_PUSH_LIMIT_S: '0.1', WS_LANE_RECEIPTS: receipts, WS_LANE_NAME: 'lane-test' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /!! AMBER sharddev push gate took [\d.]+ s, over the 0\.1 s line/);
    assert.match(readFileSync(receipts, 'utf8'), /lane-test AMBER sharddev push gate/);
  });
});
