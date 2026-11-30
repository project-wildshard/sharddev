import { expect, test } from 'vitest';
import * as THREE from 'three';
import { WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { lowerShard } from '../src/sharddev/scene/lower';
import { foldedLook, sceneShardfile } from '../src/sharddev/scene/shardfile';

// meta ZONE-SIZE-LIMITS ZL30 (J551: the engine draws a material once): two plain lit materials that differ only in
// colour merge under one look, white, their colours in the vertex colours (exactly what a pbr look multiplied before)

test('two colours of one look share one entry and one primitive, each colour in its vertices', async () => {
  const red = new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.9 }), green = new THREE.MeshStandardMaterial({ color: '#27ae60', roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: '#88aacc', roughness: 0.9, transparent: true, opacity: 0.5 });
  const lowered = lowerShard({ slug: 'fold', name: 'fold' }, (world) => {
    world.part('posts', (part) => {
      const a = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), red); a.position.set(2, 1, 2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), green); b.position.set(5, 1, 2);
      const c = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), glass); c.position.set(8, 1, 2);
      part.add(a, b, c);
    });
  });
  const materials = Object.values(lowered.materials);
  const plain = materials.filter((m) => m.transparent === false && m.kind === 'standard' && m.key !== 'scene.ground');
  expect(new Set(plain.map(foldedLook)).size).toBe(1);
  expect(foldedLook(materials.find((m) => m.transparent) ?? plain[0]!)).toBeNull();
  const { shard, assets } = sceneShardfile(lowered);
  const looks = Object.entries(shard.look.materials).filter(([id]) => id !== 'scene.ground');
  // one white look for red and green, and the glass's own
  expect(looks).toHaveLength(2);
  const white = looks.map(([, entry]) => entry as { colour: number[]; blend?: string }).find((entry) => entry.blend === undefined);
  expect(white?.colour).toEqual([1, 1, 1]);
  await MeshoptDecoder.ready;
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const tile = shard.tiles.find((t) => t.lod === 0 && t.files.some((hash) => shard.files.find((f) => f.hash === hash)?.kind === 'glb'));
  const glb = tile?.files.map((hash) => assets.get(hash)).find((bytes) => bytes !== undefined && shard.files.find((f) => assets.get(f.hash) === bytes)?.kind === 'glb');
  if (glb === undefined) throw new Error('Missing the tile GLB');
  const primitives = (await io.readBinary(glb)).getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
  // the glass keeps its own material (its blend is its look's); red and green draw as one primitive of the look
  expect(primitives).toHaveLength(2);
  const opaque = primitives.filter((p) => p.getMaterial()?.getName().startsWith('look.') === true);
  expect(opaque).toHaveLength(1);
  const colours = opaque[0]?.getAttribute('COLOR_0'), seen = new Set<string>();
  for (let i = 0; i < (colours?.getCount() ?? 0); i++) seen.add((colours?.getElement(i, []) ?? []).map((c) => c.toFixed(4)).join(','));
  // three holds each hex as linear; the vertices carry exactly that
  const linear = (m: THREE.MeshStandardMaterial): string => m.color.toArray().map((c) => c.toFixed(4)).join(',');
  expect([...seen].sort()).toEqual([linear(red), linear(green)].sort());
});
