// HOST-AUDIT S step: a scene shard writes the generic rows the format took in 0.90 and 0.91. world.days is the one clock
// and sky (HA6, `world/days`); world.waypoint the respawn, checkpoint and travel posts after the spawn's start post (HA29,
// `world/waypoints`); world.tags, place, volume, link and a part's `tags` the tagged places (HA8, `world/tags`); a Water's
// swell and driver and world.falls the moving water (HA10, `world/water`).
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { parsePlaceTags } from '@wildshard/format/placeTags';
import { WaypointsSchema } from '@wildshard/format/waypoints';
import { parse } from 'valibot';
import { solid, Water, type ShardWorld } from './author';
import { lowerShard } from './lower';
import { compileShardfile, sceneShardfile } from './shardfile';
import { hashImmutableBytes } from '../immutable';
import type { ProjectGenerationContext } from '../projectGeneration';

const ctx = { asset: hashImmutableBytes } as unknown as ProjectGenerationContext;
const node = (world: ShardWorld, x: number, y: number, z: number, yaw = 0): THREE.Object3D => {
  const at = new THREE.Object3D(); at.position.set(x, y, z); at.rotation.y = yaw; world.scene.add(at); return at;
};
const section = (output: Awaited<ReturnType<typeof compileShardfile>>['output'], name: string): unknown => {
  const bytes = output.platform?.files.get(`sections/${name}.json`);
  return bytes === undefined ? undefined : JSON.parse(new TextDecoder().decode(bytes)) as unknown;
};
const DAY = {
  id: 'scene.day', units: 'hour', start: 9, mode: 'running', rate: 2,
  schedule: [{ phase: 'night', from: 0, to: 6, minutes: 4 }, { phase: 'dawn', from: 6, to: 8, minutes: 2 }, { phase: 'day', from: 8, to: 17, minutes: 10 },
    { phase: 'golden', from: 17, to: 19, minutes: 2 }, { phase: 'dusk', from: 19, to: 20, minutes: 1 }, { phase: 'night', from: 20, to: 24, minutes: 3 }],
  sun: { maxElevation: 60, azimuthOffset: 0 }, fixed: { midday: 12, golden: 17.5, sunset: 19, night: 23 }, presets: { dawn: 6.5, noon: 12, dusk: 19.5, night: 23 },
} as const;

test('world.waypoint writes posts after the spawn\'s start post; a shard with none still gets the start from its build', async () => {
  const scene = lowerShard({ slug: 'posts', name: 'Posts' }, (world) => {
    world.spawn(0, 3, 10, Math.PI);
    world.waypoint('ridge', node(world, 40, 2, -20, Math.PI / 2), { kind: 'checkpoint', radius: 4 });
    world.waypoint('ferry', node(world, -60, 1, 30), { kind: 'travel', radius: 3, network: 'shore', label: 'posts.ferry' });
  });
  expect(scene.anchored.posts).toEqual([
    { id: 'ridge', kind: 'checkpoint', at: [40, 2, -20], yaw: 1.571, radius: 4 },
    { id: 'ferry', kind: 'travel', at: [-60, 1, 30], yaw: 0, radius: 3, network: 'shore', label: 'posts.ferry' },
  ]);
  const { shard, output } = await compileShardfile(scene, ctx);
  const posts = parse(WaypointsSchema, section(output, 'world/waypoints'));
  expect(posts.posts.map((row) => [row.id, row.kind, row.start ?? false])).toEqual([['start', 'respawn', true], ['ridge', 'checkpoint', false], ['ferry', 'travel', false]]);
  expect(posts.posts[0]?.at).toEqual([shard.spawn.x, shard.spawn.y, shard.spawn.z]);
  const bare = await compileShardfile(lowerShard({ slug: 'bare', name: 'Bare' }, (world) => { world.spawn(0, 0, 0); }), ctx);
  expect(section(bare.output, 'world/waypoints')).toBeUndefined();
  expect(() => lowerShard({ slug: 's', name: 's' }, (world) => { world.waypoint('start', node(world, 0, 0, 0), { kind: 'respawn' }); })).toThrow(/start post is world.spawn's/u);
});

test('world.tags declares, place, volume and link write world/tags, and a part\'s tags ride its collider', async () => {
  const scene = lowerShard({ slug: 'tags', name: 'Tags' }, (world) => {
    world.tags({ dock: 'a boat ties up here', rest: 'a creature rests here', 'safe': 'nothing hunts inside' });
    world.part('pier', (part) => { part.add(solid(new THREE.Mesh(new THREE.BoxGeometry(4, 1, 10), new THREE.MeshStandardMaterial()))); }, { tags: ['dock'] });
    world.place('pier.end', node(world, 0, 1, 5, Math.PI), { tags: ['dock'], radius: 2 });
    world.place('den', node(world, 30, 0, 30), { tags: ['rest'] });
    world.link('pier.end', 'den', { cost: 3 });
    world.volume('camp', node(world, -20, 0, -20), { tags: ['safe'], shape: { kind: 'cylinder', radius: 12 } });
  });
  const { shard, output } = await compileShardfile(scene, ctx);
  const tags = parsePlaceTags(section(output, 'world/tags'));
  expect(tags.tags.map((row) => row.id)).toEqual(['dock', 'rest', 'safe']);
  expect(tags.points).toEqual([{ id: 'pier.end', at: [0, 1, 5], yaw: 3.142, radius: 2, tags: ['dock'] }, { id: 'den', at: [30, 0, 30], yaw: 0, tags: ['rest'] }]);
  expect(tags.links).toEqual([{ from: 'pier.end', to: 'den', cost: 3 }]);
  expect(tags.volumes).toEqual([{ id: 'camp', shape: { kind: 'cylinder', at: [-20, 0, -20], radius: 12 }, tags: ['safe'] }]);
  expect(shard.props?.colliders.find((row) => row.id === 'scene.pier')?.tags).toEqual(['dock']);
  expect(() => lowerShard({ slug: 's', name: 's' }, (world) => { world.place('p', node(world, 0, 0, 0), { tags: ['dock'] }); })).toThrow(/world.tags declares none/u);
  const box = (part: THREE.Group): void => { part.add(solid(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))); };
  expect(() => sceneShardfile(lowerShard({ slug: 's', name: 's' }, (world) => { world.tags({ dock: 'd' }); world.part('pier', box, { tags: ['pier'] }); })))
    .toThrow(/names the tag pier, which world\/tags does not declare/u);
});

test('world.days is the one clock and sky; a Water carries its swell, driver and id; world.falls feeds it', () => {
  const scene = lowerShard({ slug: 'water', name: 'Water' }, (world) => {
    world.days(DAY);
    const shape = new THREE.Shape([new THREE.Vector2(-10, -10), new THREE.Vector2(10, -10), new THREE.Vector2(10, 10), new THREE.Vector2(-10, 10)]);
    world.part('pool', (part) => {
      const water = new Water(shape, { id: 'pool.basin', swell: { waves: [{ direction: [1, 0], amplitude: 0.1, wavelength: 6, speed: 2, steepness: 0.3 }] },
        driver: { kind: 'states', states: [{ id: 'full', level: 0 }, { id: 'drained', level: -1.5 }], start: 'full', ease: 8 } });
      part.add(water);
    });
    world.falls('pool.fall', node(world, 0, 6, -12), node(world, 0, 0, -9), { width: 3, speed: 2, feeds: 'pool.basin' });
  });
  const { shard } = sceneShardfile(scene);
  expect(shard.rows.days).toEqual([DAY]);
  const [pool] = shard.water;
  expect(pool?.id).toBe('pool.basin');
  expect(pool && 'driver' in pool ? pool.driver?.kind : undefined).toBe('states');
  expect(pool && 'swell' in pool ? pool.swell?.waves.length : undefined).toBe(1);
  expect(shard.falls).toEqual([{ id: 'pool.fall', kind: 'fall', from: [0, 6, -12], to: [0, 0, -9], width: 3, speed: 2, feeds: 'pool.basin' }]);
  expect(() => lowerShard({ slug: 's', name: 's' }, (world) => { world.days(DAY); world.days(DAY); })).toThrow(/world.days is called twice/u);
});
