// HOST-AUDIT HA15: an old zone's spawn groups move onto camps, a point per body, and the format admits the result.
import { expect, test } from 'vitest';
import * as v from 'valibot';
import { CampSchema } from '@wildshard/format/population';
import { CreaturesSchema } from '@wildshard/format/creatures';
import { spawnGroupCamps } from './hostRows';

/** A spawn row; a `more` key set to undefined is left out (the format refuses an explicit undefined). */
const row = (id: string, x: number, more: Record<string, unknown> = {}): Record<string, unknown> => Object.fromEntries(Object.entries({
  id, species: 'boar', variant: 'brown', brain: null, strike: null, seed: x * 7, scale: 1 + x / 100, at: [x, 2, -x], yaw: x / 10,
  respawn: 300, respawnWhen: { spread: 120, away: 60 }, group: 'herd.0', ...more,
}).filter(([, value]) => value !== undefined));

test('a group of one kind becomes one camp with a point per body, keeping place, yaw, variant, scale, seed and id', () => {
  const spawns = [row('a', 0), row('b', 4), row('lone', 9, { group: undefined }), row('monkey', 2, { group: 'troop', home: { x: 0, y: 0, z: 0, r: 4 } })];
  const { camps, spawns: left, moved } = spawnGroupCamps(spawns as never);
  expect(camps).toHaveLength(1);
  const [camp] = camps;
  expect(camp?.id).toBe('herd.0');
  expect(camp?.count).toEqual({ min: 2, max: 2 });
  expect(camp?.group).toBe('herd');
  expect(camp?.respawn).toEqual({ after: 300, scope: 'body', spread: 120, away: 60 });
  expect(camp?.points).toEqual([
    { at: [0, 2, -0], yaw: 0, variant: 'brown', scale: 1, seed: 0, id: 'a' },
    { at: [4, 2, -4], yaw: 0.4, variant: 'brown', scale: 1.04, seed: 28, id: 'b' },
  ]);
  expect([...moved]).toEqual(['a', 'b']);
  // a row with no group and a group carrying a home stay rows, in their order
  expect(left.map((spawn) => spawn.id)).toEqual(['lone', 'monkey']);
});

test('a row\'s return fade goes onto its camp\'s respawn when the format admits it, and never past what it admits', () => {
  const { camps } = spawnGroupCamps([row('crab', 0, { respawn: 45, respawnWhen: { away: 30, fade: 1.5 } })] as never);
  const admits = v.safeParse(CampSchema, { ...camps[0], species: 'crab', respawn: { after: 45, scope: 'body', fade: 1.5 } }).success;
  expect(camps[0]?.respawn).toEqual({ after: 45, scope: 'body', away: 30, ...(admits ? { fade: 1.5 } : {}) });
  expect(v.safeParse(CampSchema, camps[0]).success).toBe(true);
});

test('a group whose rows disagree, or that a fight owns, stays rows', () => {
  const mixed = [row('a', 0), row('b', 4, { species: 'bear' })];
  expect(spawnGroupCamps(mixed as never).camps).toEqual([]);
  expect(spawnGroupCamps([row('a', 0), row('b', 4)] as never, { owned: new Set(['herd.0']) }).camps).toEqual([]);
});

test('a spawn script\'s other bodies of the main\'s kind join its camp as points of their own', () => {
  const scripts = [{ step: 'herd.0', species: [{ id: 'main', kind: 'boar', variant: 'brown' }, { id: 'rival1', kind: 'boar', variant: 'black' }, { id: 'bird', kind: 'crow', variant: 'grey' }] }];
  const { camps } = spawnGroupCamps([row('a', 0)] as never, { scripts });
  expect(camps[0]?.points?.map((point) => point.id)).toEqual(['a', 'herd.0.rival1']);
  expect(camps[0]?.count).toEqual({ min: 2, max: 2 });
});

test('the format admits the camps and the rows left beside them', () => {
  const { camps, spawns } = spawnGroupCamps([row('a', 0), row('b', 4), row('lone', 9, { group: undefined })] as never);
  const creatures = v.parse(CreaturesSchema, { brains: [], spawns, camps, population: { seed: 0, windup: { min: 0.05 } } });
  expect(creatures.camps?.[0]?.points).toHaveLength(2);
});
