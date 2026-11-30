import { expect, test } from 'vitest';
import { BoxGeometry, BufferAttribute, MeshStandardMaterial } from 'three';
import { prepareAssetDecoders, visitGlbTriangles } from '@wildshard/format/shardfileAssets';
import { staticGlb } from '../src/sharddev/bake/glb';
import { emptyMerge, tileGlb, weld, type Merge } from '../src/sharddev/scene/shardfile';

// meta ZONE-SIZE-LIMITS ZL9: Mossgate's tiles were raw float GLBs with three vertices a triangle, so 20 of its `check` lines
// were tile download bytes. A fine tile's merge is welded (one vertex per exactly equal set of channels) and every scene
// tile ships meshopt-encoded: both keep each triangle's numbers exactly, so the look cannot change.

const triangles = (merge: Merge): string[] => {
  const out: string[] = [];
  for (let at = 0; at < merge.index.length; at += 3) {
    out.push([0, 1, 2].map((k) => {
      const i = merge.index[at + k]!;
      return [merge.position.slice(i * 3, i * 3 + 3), merge.normal.slice(i * 3, i * 3 + 3), merge.uv.slice(i * 2, i * 2 + 2), merge.colour.slice(i * 3, i * 3 + 3), merge.sway.slice(i, i + 1)].join('|');
    }).join(' '));
  }
  return out;
};
const boxMerge = (): Merge => {
  const box = new BoxGeometry(2, 1, 3).toNonIndexed(), merge = emptyMerge(), count = box.getAttribute('position').count;
  merge.position.push(...box.getAttribute('position').array); merge.normal.push(...box.getAttribute('normal').array);
  merge.uv.push(...box.getAttribute('uv').array);
  for (let i = 0; i < count; i++) { merge.colour.push(0.2, 0.5, 0.1); merge.sway.push(i % 2); merge.index.push(i); }
  return merge;
};

test('welding keeps every triangle and drops the repeated vertices', () => {
  const merge = boxMerge(), welded = weld(merge);
  expect(triangles(welded)).toEqual(triangles(merge));
  expect(welded.position.length).toBeLessThan(merge.position.length);
  expect(welded.sway.length).toBe(welded.position.length / 3);
});

test('a scene tile ships meshopt-encoded, smaller, with the same triangles', async () => {
  await prepareAssetDecoders();
  const geometry = new BoxGeometry(2, 1, 3, 8, 8, 8).toNonIndexed();
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(0.4), 3));
  const raw = staticGlb([{ geometry, material: new MeshStandardMaterial({ vertexColors: true }) }], 'scene.0.0'), packed = tileGlb(raw);
  const read = (bytes: Uint8Array): string[] => { const out: string[] = []; visitGlbTriangles(bytes, (t) => { out.push(JSON.stringify(t)); }); return out; };
  expect(packed.length).toBeLessThan(raw.length);
  expect(new TextDecoder().decode(packed.subarray(20, 20 + new DataView(packed.buffer, packed.byteOffset).getUint32(12, true)))).toContain('EXT_meshopt_compression');
  expect(read(packed)).toEqual(read(raw));
});
