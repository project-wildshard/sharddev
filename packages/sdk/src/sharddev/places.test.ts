// HOST-AUDIT HA29: every build writes the start post from the spawn (and each encounter's respawn post), the same posts
// the format's `ha29-spawn-posts` repair writes, unless the shard writes its own `world/waypoints`.
import { expect, test } from 'vitest';
import { FORMAT_MIGRATIONS } from '@wildshard/format/formatMigrations';
import { emitPlatformSections } from './platformSections';
import { outputPlatformPayloads } from './outputProduct';
import { startPost, startPosts, withStartPosts } from './places';

/** What the format's repair writes for the same spawn and encounters. */
function repaired(spawn: object, encounters: readonly object[]): unknown {
  const step = FORMAT_MIGRATIONS.find((row) => row.id === 'ha29-spawn-posts');
  if (step === undefined) throw new Error('the format has no ha29-spawn-posts');
  const sections = new Map<string, unknown>([['world/spawn', { spawn }], ['combat/encounters', { encounters }]]);
  step.apply({ index: { sections: [] }, sections, mounts: new Map() });
  return sections.get('world/waypoints');
}

const SPAWN = { x: 4, y: 2.5, z: -12, yaw: 7 };
const ENCOUNTERS = [{ id: 'arena.king', respawn: { at: [1, 2, 3], yaw: -0.5 } }, { id: 'arena.quiet' }, { id: `long.${'x'.repeat(140)}`, respawn: { at: [0, 0, 0], yaw: 0 } }];

test('the start post and encounter posts are the ones the format repair writes', () => {
  const posts = startPosts({ spawn: SPAWN, encounters: ENCOUNTERS });
  expect(posts).toEqual(repaired(SPAWN, ENCOUNTERS));
  expect(posts?.posts.map((row) => row.id)).toEqual(['start', 'arena.king.respawn']);
  expect(posts?.posts[0]?.yaw).toBeCloseTo(7 - 2 * Math.PI, 12);
});

test('a spawn facing a whole turn writes yaw 0, never -0', () => {
  expect(Object.is(startPost({ x: 0, y: 0, z: 0, yaw: -2 * Math.PI }).yaw, 0)).toBe(true);
});

test('a build with no posts gains world/waypoints; a shard that writes its own keeps them', () => {
  const tags = emitPlatformSections(new Map([['world/tags', { tags: [{ id: 'dock', meaning: 'a boat ties up here' }] }]]));
  const built = withStartPosts(tags, { spawn: SPAWN });
  expect(built?.sections.map((row) => row.name)).toEqual(['world/tags', 'world/waypoints']);
  expect(outputPlatformPayloads(built, ['world/waypoints']).get('world/waypoints')).toEqual(startPosts({ spawn: SPAWN }));
  expect(withStartPosts(undefined, { spawn: SPAWN })?.sections.map((row) => row.name)).toEqual(['world/waypoints']);
  const own = emitPlatformSections(new Map([['world/waypoints', { posts: [{ id: 'gate', kind: 'respawn', at: [0, 1, 0], start: true }] }]]));
  expect(withStartPosts(own, { spawn: SPAWN })).toBe(own);
});
