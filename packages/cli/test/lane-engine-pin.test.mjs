// Meta DEV-TOOLS DT1c: `wildshard lane` runs the engine @wildshard/dev pins. Under the browser broker
// (~/.config/wildshard/browser-admission.json) the engine's lane imports test/fixtures/native-browser-drain.mjs, which
// the engine package ships only from 0.1.119 (engine 76fcbeb37); on an older pin the lane crashes with
// ERR_MODULE_NOT_FOUND.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { inPackage } from '../bin/route.mjs';

const LANE_FLOOR = '0.1.119';
const DEV = resolve(import.meta.dirname, '../../dev/package.json');

/**
 * The release a version belongs to: `0.1.119-next.<sha8>` counts as 0.1.119 (J475 next pins are cut toward it).
 * @param {string} version an exact engine version
 * @returns {number[]} major, minor and patch
 */
function core(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/u.exec(version);
  assert.ok(match, `not an exact engine version: ${version}`);
  return match.slice(1, 4).map(Number);
}

/**
 * @param {string} pin the engine version @wildshard/dev pins
 * @returns {string | undefined} why the lane would crash on it, or undefined when it carries the lane's files
 */
function laneFloorRefusal(pin) {
  const [a, b] = [core(pin), core(LANE_FLOOR)];
  const order = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  if (order >= 0) return undefined;
  return `@wildshard/dev pins @wildshard/engine ${pin}, older than ${LANE_FLOOR}, the first engine whose package ships`
    + ' the lane\'s files (engine 76fcbeb37): under the browser broker `wildshard lane browser` crashes with'
    + ' ERR_MODULE_NOT_FOUND on test/fixtures/native-browser-drain.mjs (meta DEV-TOOLS DT1c). Pin engine'
    + ` ${LANE_FLOOR} or later.`;
}

test('DT1c: the floor refuses 0.1.117 and takes 0.1.119 and its next builds', () => {
  assert.match(laneFloorRefusal('0.1.117') ?? '', /DT1c/u); assert.match(laneFloorRefusal('0.1.117') ?? '', /76fcbeb37/u);
  assert.match(laneFloorRefusal('0.1.118') ?? '', /DT1c/u);
  assert.equal(laneFloorRefusal('0.1.119'), undefined);
  assert.equal(laneFloorRefusal('0.1.119-next.3611be61'), undefined);
  assert.equal(laneFloorRefusal('0.2.0'), undefined);
});

test('DT1c: @wildshard/dev pins an engine that ships the lane\'s files (0.1.119 or later, engine 76fcbeb37)', () => {
  const pin = JSON.parse(readFileSync(DEV, 'utf8')).dependencies['@wildshard/engine'];
  assert.equal(laneFloorRefusal(pin), undefined, laneFloorRefusal(pin));
});

test('DT1c: the installed engine ships the broker lane\'s drain fixture', () => {
  const engine = resolve(inPackage('@wildshard/dev', 'node_modules/@wildshard/engine'));
  const runner = join(engine, 'src/scripts/t1-runner.mjs');
  if (!existsSync(runner) || !readFileSync(runner, 'utf8').includes('native-browser-drain.mjs')) return;
  assert.ok(existsSync(join(engine, 'test/fixtures/native-browser-drain.mjs')),
    `the installed engine (${engine}) has no test/fixtures/native-browser-drain.mjs, which its lane imports under the`
    + ' browser broker (meta DEV-TOOLS DT1c, engine 76fcbeb37)');
});
