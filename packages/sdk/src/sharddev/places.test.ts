// HOST-AUDIT HA29: every build writes the start post from the spawn, the same post the format's `ha29-spawn-posts`
// repair wrote, unless the shard writes its own `world/waypoints`. Format 0.113 deleted the encounter `respawn`.
// Format 0.122.0 emptied the migration chain, so the repair's output for this spawn is kept here as it wrote it.
import { expect, test } from 'vitest';
import { emitPlatformSections } from './platformSections';
import { outputPlatformPayloads } from './outputProduct';
import { startPost, startPosts, withStartPosts } from './places';

/** What format 0.121's `ha29-spawn-posts` repair wrote for SPAWN beside two encounters. */
const REPAIRED = { posts: [{ id: 'start', kind: 'respawn', at: [4, 2.5, -12], yaw: 0.7168146928204138, start: true }] };

const SPAWN = { x: 4, y: 2.5, z: -12, yaw: 7 };

test('the start post is the one the format repair writes', () => {
  const posts = startPosts({ spawn: SPAWN });
  expect(posts).toEqual(REPAIRED);
  expect(posts?.posts.map((row) => row.id)).toEqual(['start']);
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
