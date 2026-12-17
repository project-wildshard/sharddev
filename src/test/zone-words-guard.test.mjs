import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fold,judge,listedPath,zonePathOffenders,zoneWordCount,zoneWordOffenders} from '../scripts/zone-words-guard.mjs';

test('counts zone names across camelCase, kebab and snake, never inside a word', () => {
  assert.equal(zoneWordCount('fooPineBar nine-dragon sky_reach Driftwood'), 4);
  assert.equal(zoneWordCount('spine pineapple dragon reach'), 0);
});

test('skips history, tests, fixtures and the guard itself', () => {
  const read = () => 'pine';
  const found = zoneWordOffenders({paths: ['a.mjs', 'project/x.md', 'CHANGELOG.md', 'x.test.ts', 'test/fixtures/y.json', 'lib/zone-words-guard.mjs'], read});
  assert.deepEqual(found, {'a.mjs': 1});
  assert.deepEqual(zonePathOffenders(['project/pine.md', 'src/nalati.ts', 'src/ok.ts']), ['src/nalati.ts']);
});

test('the baseline only shrinks, and an entry without a why is debt', () => {
  const baseline = {'a.json': {count: 2, why: 'product data'}, 'b.mjs': 1};
  assert.deepEqual(judge({'a.json': 2, 'b.mjs': 1}, baseline), {added: [], shrunk: [], debt: ['b.mjs']});
  assert.equal(judge({'a.json': 3}, baseline).added.length, 1);
  assert.equal(judge({'c.mjs': 1}, baseline).added.length, 1);
  assert.deepEqual(judge({}, baseline).shrunk, ['a.json', 'b.mjs']);
});

test('a folder key counts its files together and lists every path under it', () => {
  assert.deepEqual(fold({'a/b.json': 2, 'a/c/d.ts': 1, 'e.ts': 1}, ['a/']), {'a/': 3, 'e.ts': 1});
  assert.equal(listedPath(['a/'], 'a/pine/x.json'), true);
  assert.equal(listedPath(['a/'], 'b/pine.json'), false);
});
