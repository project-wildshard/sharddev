import { describe, expect, test } from 'vitest';
import type { Shardfile } from '@wildshard/format';
import { shareTileTextures } from '../src/sharddev/scene/shardfile';

// meta ZONE-SIZE-LIMITS ZL27 (J551): a texture two or more tiles draw loads once, with the library, so each tile's totals
// leave it out; a fine tile keeps naming it, a coarse tile reaches it only through its GLB
type Tile = Shardfile['tiles'][number];
type File = Shardfile['files'][number];
const file = (hash: string, kind: File['kind'], bytes: number): File =>
  ({ hash, kind, compressed: bytes, decoded: bytes * 2, gpu: bytes * 4, triangles: 0, draws: 0, dependencies: [], critical: false });
const tile = (lod: 0 | 1, x: number, files: string[], bytes: number): Tile =>
  ({ lod, x, z: 0, files, compressed: bytes, decoded: bytes * 2, gpu: bytes * 4 } as unknown as Tile);

describe('shareTileTextures', () => {
  test('a texture in two tiles leaves both tiles and joins the library; a texture in one tile stays', () => {
    const files = [file('a'.repeat(64), 'ktx2', 100), file('b'.repeat(64), 'ktx2', 30), file('c'.repeat(64), 'glb', 50), file('d'.repeat(64), 'glb', 40)];
    const [shared, own, glbFine, glbCoarse] = files.map((f) => f.hash) as [string, string, string, string];
    const tiles = [tile(0, 0, [glbFine, shared, own], 180), tile(1, 0, [glbCoarse, shared], 140)];
    expect(shareTileTextures(tiles, files)).toEqual([shared]);
    const [fine, coarse] = tiles as [Tile, Tile];
    expect([fine.compressed, fine.decoded, fine.gpu]).toEqual([80, 160, 320]);
    expect([coarse.compressed, coarse.decoded, coarse.gpu]).toEqual([40, 80, 160]);
    // the fine tile still names it (format admission leaves the library out of a tile's cost); the coarse tile does not
    expect(fine.files).toEqual([glbFine, shared, own]);
    expect(coarse.files).toEqual([glbCoarse]);
  });

  test('a GLB two tiles name is not a shared texture', () => {
    const files = [file('e'.repeat(64), 'glb', 10)];
    const tiles = [tile(0, 0, [files[0]!.hash], 10), tile(0, 1, [files[0]!.hash], 10)];
    expect(shareTileTextures(tiles, files)).toEqual([]);
    expect(tiles.map((t) => t.compressed)).toEqual([10, 10]);
  });
});
