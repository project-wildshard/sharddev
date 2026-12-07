import { expect, test } from 'vitest';
import sharp from 'sharp';
import { assetCost } from '@wildshard/format/shardfileAssets';
import { emptyShardfile } from '@wildshard/sdk/author';
import { hashImmutableBytes } from '../src/sharddev/immutable';
import { sameBytesEncode, sameBytesProduct } from '../src/sharddev/sameBytes';

// 2026-12-06: `wildshard prepare` of Nalati refused "Binary source byte count differs: models/painted/horse-wild.far.glb".
// Nalati declares its far models under plain names (no hash in them) and its rows name them so, with their bytes. The
// same-bytes pass re-encoded the blob smaller, but it resized only rows a hash rename reached, so those rows kept the old
// size and the page refused the new bytes. A row naming a re-encoded blob by its plain declared name now takes the new size.
// Nalati main (sdk 0.9.20) then refused the same way in CI: a build declares its files without names and names them in
// the output's `namedFiles`, so the plain name must come from there too.
const noise = (width: number, height: number): Buffer => {
  const out = Buffer.alloc(width * height * 4);
  let state = 7;
  for (let i = 0; i < out.length; i++) { state = (state * 1103515245 + 12345) >>> 0; out[i] = ((i % (width * 4)) + (state >>> 28)) & 255; }
  return out;
};

async function farImage(): Promise<Uint8Array> {
  return new Uint8Array(await sharp(noise(64, 48), { raw: { width: 64, height: 48, channels: 4 } })
    .png({ compressionLevel: 1, adaptiveFiltering: false }).toBuffer());
}

test('a row naming a re-encoded blob by the name its named output file gives takes the new size', async () => {
  const image = await farImage(), hash = hashImmutableBytes(image), name = 'models/painted/horse-wild.far.png';
  const shard = emptyShardfile({ slug: 'same-bytes-named-files', name: 'Names', author: 'Test', revision: 1, seed: 3 });
  // as a build hands it over: the declared row has no name; the named output file has it
  shard.files = [{ hash, kind: 'image', compressed: image.length, ...assetCost('image', image), dependencies: [], critical: false }];
  const namedFiles = [{ name, hash, kind: 'image' as const, path: `blobs/image/${hash}.png`, compressed: image.length, ...assetCost('image', image), dependencies: [], critical: false }];
  const rows = { far: { url: { file: name, bytes: image.length } } };
  const json = new TextEncoder().encode(JSON.stringify(rows)), jsonHash = hashImmutableBytes(json);
  const same = await sameBytesProduct({ shard, assets: new Map([[hash, image], [jsonHash, json]]), output: { namedFiles } }, { encode: bytes => sameBytesEncode(bytes) });
  const packed = same.assets.get(same.renamed.get(hash) ?? '');
  if (packed === undefined) throw new Error('the PNG was not packed');
  const texts = [...same.assets.values()].flatMap(bytes => { try { return [JSON.parse(new TextDecoder().decode(bytes)) as typeof rows]; } catch { return []; } });
  expect(texts.find(value => typeof value === 'object' && value !== null && 'far' in value)?.far.url).toEqual({ file: name, bytes: packed.length });
}, 60_000);

test('a row naming a re-encoded blob by its plain declared name takes the new size; a hash-named row still does', async () => {
  const image = new Uint8Array(await sharp(noise(64, 48), { raw: { width: 64, height: 48, channels: 4 } })
    .png({ compressionLevel: 1, adaptiveFiltering: false }).toBuffer());
  const hash = hashImmutableBytes(image), name = 'models/painted/far-horse.png';
  const shard = emptyShardfile({ slug: 'same-bytes-names', name: 'Names', author: 'Test', revision: 1, seed: 3 });
  shard.files = [{ hash, name, kind: 'image', compressed: image.length, ...assetCost('image', image), dependencies: [], critical: false }];
  const rows = { far: { url: { file: name, bytes: image.length } }, byHash: { url: { file: `blobs/image/${hash}.png`, bytes: image.length } },
    other: { url: { file: 'models/painted/other.png', bytes: image.length } } };
  const json = new TextEncoder().encode(JSON.stringify(rows)), jsonHash = hashImmutableBytes(json);
  const same = await sameBytesProduct({ shard, assets: new Map([[hash, image], [jsonHash, json]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  const packed = same.assets.get(same.renamed.get(hash) ?? '');
  if (packed === undefined) throw new Error('the PNG was not packed');
  expect(packed.length).toBeLessThan(image.length);
  const texts = [...same.assets.values()].flatMap(bytes => { try { return [JSON.parse(new TextDecoder().decode(bytes)) as typeof rows]; } catch { return []; } });
  const out = texts.find(value => typeof value === 'object' && value !== null && 'far' in value);
  expect(out?.far.url).toEqual({ file: name, bytes: packed.length });
  expect(out?.byHash.url.bytes).toBe(packed.length);
  expect(out?.other.url.bytes, 'a name no blob declares keeps its size').toBe(image.length);
}, 60_000);
