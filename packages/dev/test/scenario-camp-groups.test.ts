import { expect, test } from 'vitest';
import { scenarioSpawnGroups } from '@wildshard/dev/test/diskScriptScenario';

type Shard = Parameters<typeof scenarioSpawnGroups>[0];

// HOST-AUDIT HA15: a camp is a spawn handle with no group; Driftwood r20's Captain scenario refused on it.
test('a camp lends a scenario no group member, as the room names no body for it', () => {
  const shard = { creatures: { spawns: [], groups: [{ id: 'herd', members: ['boar:1'] }],
    camps: [{ id: 'camp.boars' }] } } as unknown as Shard;
  const registries = { actors: new Map([['boar:1', 1], ['captain', 2]]),
    spawns: new Map([['captain', 1], ['herd', 2], ['camp.boars', 3]]) };
  expect(scenarioSpawnGroups(shard, [], registries)).toEqual([
    { id: 1, members: [2] }, { id: 2, members: [1] }, { id: 3, members: [] }]);
  const missing = { ...registries, spawns: new Map([['ghost', 1]]) };
  expect(() => scenarioSpawnGroups(shard, [], missing)).toThrow('Missing scenario group member');
});
