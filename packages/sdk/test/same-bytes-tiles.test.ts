import { expect, test } from 'vitest';
import sharp from 'sharp';
import { assetCost } from '@wildshard/format/shardfileAssets';
import type { Shardfile } from '@wildshard/format/shardSchema';
import { emptyShardfile } from '@wildshard/sdk/author';
import { tileBakeCensus } from '@wildshard/engine/scripts/tile-bakes.mjs';
import { hashImmutableBytes } from '../src/sharddev/immutable';
import { sameBytesEncode, sameBytesProduct } from '../src/sharddev/sameBytes';

// Meta DEV-TOOLS DT3b: open plots' tile bake refused unchanged tiles on sdk 0.9.13 (ci 47053757801). The same-bytes pass
// packed each PNG smaller and gave its file row the new size, but the tile rows kept the old PNG's bytes in their declared
// ceilings and the image row its old decoded bytes, so the engine's tile census, which moves each tile by the cooked KTX2's
// cost against the file row, charged the old PNG's bytes beside the cooked ones: +0.48 MB download and +1.9 MB resident on
// a frostline tile. Each tile ceiling now drops by what its packed images shed, so the census charges the same with or
// without the pass.
function tiles(): Shardfile['tiles'] {
  return ([0, 1] as const).flatMap(lod => Array.from({ length: lod === 0 ? 64 : 16 }, (_, i): Shardfile['tiles'][number] => {
    const count = lod === 0 ? 8 : 4, size = 500 / count, x = i % count, z = Math.floor(i / count);
    return { lod, x, z, files: [], bounds: { min: [-250 + x * size, 0, -250 + z * size], max: [-250 + (x + 1) * size, 0, -250 + (z + 1) * size] },
      geometricError: 0, decoded: 0, gpu: 0, compressed: 0, triangles: 0, draws: 0 };
  }));
}
const noise = (width: number, height: number, seed: number): Buffer => {
  const out = Buffer.alloc(width * height * 4);
  let state = seed;
  for (let i = 0; i < out.length; i++) { state = (state * 1103515245 + 12345) >>> 0; out[i] = ((i % (width * 4)) + (state >>> 28)) & 255; }
  return out;
};
const png = async (seed: number): Promise<Uint8Array> => new Uint8Array(await sharp(noise(64, 48, seed), { raw: { width: 64, height: 48, channels: 4 } })
  .png({ compressionLevel: 1, adaptiveFiltering: false }).toBuffer());

test('a packed image drops each tile ceiling by what it sheds, so the tile census charges its cooked bytes once', async () => {
  const [own, held] = await Promise.all([png(1), png(2)]), ownHash = hashImmutableBytes(own), heldHash = hashImmutableBytes(held);
  const row = (hash: string, bytes: Uint8Array) => ({ hash, kind: 'image' as const, compressed: bytes.length, ...assetCost('image', bytes), dependencies: [], critical: false });
  const shard = emptyShardfile({ slug: 'same-bytes-tiles', name: 'Tiles', author: 'Test', revision: 1, seed: 3 });
  shard.files = [row(ownHash, own), row(heldHash, held)].sort((a, b) => a.hash.localeCompare(b.hash));
  shard.library = [heldHash];
  shard.budgets.library = { resident: 100_000_000, compressed: 100_000_000 };
  shard.tiles = tiles();
  const tile = shard.tiles.find(entry => entry.lod === 0 && entry.x === 2 && entry.z === 2);
  if (tile === undefined) throw new Error('Missing fixture tile');
  // the format's ceiling: the tile's closure outside the library
  const ownCost = assetCost('image', own);
  Object.assign(tile, { files: [ownHash, heldHash], decoded: ownCost.decoded, gpu: ownCost.gpu, compressed: own.length });
  const same = await sameBytesProduct({ shard, assets: new Map([[ownHash, own], [heldHash, held]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  const packedHash = same.renamed.get(ownHash) ?? '', packed = same.assets.get(packedHash);
  if (packed === undefined) throw new Error('the PNG was not packed');
  expect(packed.length).toBeLessThan(own.length);
  const packedCost = assetCost('image', packed), after = same.shard.tiles.find(entry => entry.lod === 0 && entry.x === 2 && entry.z === 2);
  expect(same.shard.files.find(file => file.hash === packedHash)).toMatchObject({ compressed: packed.length, decoded: packedCost.decoded, gpu: packedCost.gpu });
  expect(after).toMatchObject({ compressed: packed.length, decoded: packedCost.decoded, gpu: packedCost.gpu });
  // the cook makes one KTX2 of the same pixels whatever the PNG's bytes: the census charges the tile the same either way
  const cooked = (file: { kind?: string }) => file.kind === 'image' ? { decoded: 0, gpu: 16_384, compressed: 4_096 } : undefined;
  const charged = (source: Shardfile) => tileBakeCensus(source.tiles, source.files, cooked, source.library).windows.find(window => window.x === 2 && window.z === 2)?.declared;
  expect(charged(same.shard)).toEqual(charged(shard));
  expect(charged(shard)).toMatchObject({ resident: 16_384, compressed: 4_096 });
}, 60_000);
