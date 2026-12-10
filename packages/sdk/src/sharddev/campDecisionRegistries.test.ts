// HOST-AUDIT HA15 (w1-pine, Codex round 1 on engine's 0.109 pin): the sdk numbers a camp shard's decision handles as the
// room does (engine shardfile/decisions.ts, its camp-goals test): the shard's own rows, then the bodies its camps with
// points always stand (herd.1, herd.2, as actors), then the camp among the spawns. Pine's shelter row compiled the
// herd's handle against the authored roster alone and steered another body.
import { expect, test } from 'vitest';
import { buildDecisionRegistries } from '@wildshard/format/decisionBindings';
import { emptyShardfile } from '@wildshard/engine/host/author';
import { campDecisionRegistries } from './campDecisionRegistries';

const base = emptyShardfile({ slug: 'camps', name: 'Camps', author: 'Test', revision: 1, seed: 7 });
const camp = { id: 'herd', species: 'boar', count: { min: 2, max: 2 }, area: { kind: 'disc', at: [20, 20], radius: 3 }, brain: null, strike: null };
const shard = (camps: readonly object[]): typeof base => ({ ...base, creatures: { ...base.creatures, camps } }) as never;

test('a camp with points names its bodies as actors, and the camp comes after them', () => {
  const pointed = shard([{ ...camp, points: [{ at: [20, 0, 20] }, { at: [22, 0, 20] }] }]);
  const sdk = campDecisionRegistries(pointed, [], undefined, [], []);
  expect([...sdk.actors ?? []].filter(([id]) => id.startsWith('herd.'))).toEqual([['herd.1', 1], ['herd.2', 2]]);
  expect(sdk.spawns?.get('herd'), 'the room\'s handle for the camp').toBe(3);
  expect(buildDecisionRegistries(pointed, [], undefined, [], []).spawns?.get('herd'), 'the old sdk handle').toBe(1);
});

test('a shard with no point camps numbers as before', () => {
  const drawn = shard([camp]);
  expect(campDecisionRegistries(drawn, [], undefined, [], [])).toEqual(buildDecisionRegistries(drawn, [], undefined, [], []));
});
