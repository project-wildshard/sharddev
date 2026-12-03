// PUSH-GATE PG7: `pnpm check` refuses a lane's full suite and names the related commands; CI and WS_FULL_SUITE=1 run it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = join(import.meta.dirname, '../..');
const GUARD = join(ROOT, 'src/scripts/full-suite-guard.mjs');
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'CI' && key !== 'WS_FULL_SUITE'));
const guard = (extra) => spawnSync(process.execPath, [GUARD], { env: { ...env, ...extra }, encoding: 'utf8' });

test('a lane running the full suite is refused with the related commands', () => {
  const result = guard({});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /full suite: refused[\s\S]*pnpm check:push[\s\S]*vitest related --run[\s\S]*WS_FULL_SUITE=1 pnpm check/u);
});

test('hosted CI and WS_FULL_SUITE=1 run it', () => {
  assert.equal(guard({ CI: 'true' }).status, 0);
  assert.equal(guard({ WS_FULL_SUITE: '1' }).status, 0);
});

test('pnpm check calls the guard first', () => {
  const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
  assert.match(scripts.check, /^node src\/scripts\/full-suite-guard\.mjs && /u);
});
