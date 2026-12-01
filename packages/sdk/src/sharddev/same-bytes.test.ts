import { afterEach, beforeAll, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-nodejs-modules -- The product fixture owns its generated directory.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve fixture files inside the owned output directory.
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { SphereGeometry, MeshStandardMaterial } from 'three';
import { emptyShardfile } from '@wildshard/sdk/author';
import { assetCost } from '@wildshard/format/shardfileAssets';
import { hashImmutableBytes } from './immutable';
import { writeOutputProduct } from './outputProduct';
import { staticGlb } from './bake/glb';
import { optimizeJpegHuffman } from './bake/jpegHuffman';
import { repackPng } from './bake/pngRepack';
import { assertNoRenamedBlobNames, sameBytesEncode, sameBytesProduct } from './sameBytes';

// Meta PLAY-IN-30S TP13 (D1): the shard build packs PNG, JPEG and plain GLB blobs in fewer bytes with the same pixels and
// meshes, names each by its new sha256 and renames every reference.
const directories: string[] = [];
function output(): string { mkdirSync('tmp', { recursive: true }); const path = mkdtempSync(resolve('tmp', 'same-bytes-')); directories.push(path); return path; }
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

const noise = (width: number, height: number, channels: number, seed: number): Buffer => {
  const out = Buffer.alloc(width * height * channels);
  let state = seed;
  for (let i = 0; i < out.length; i++) { state = (state * 1103515245 + 12345) >>> 0; out[i] = ((i % (width * channels)) + (state >>> 28)) & 255; }
  return out;
};
const pixels = (bytes: Uint8Array): Promise<Buffer> => sharp(bytes).raw().toBuffer();
let jpeg: Uint8Array, gray: Uint8Array, progressive: Uint8Array, png: Uint8Array, palette: Uint8Array, deep: Uint8Array, glb: Uint8Array;
beforeAll(async () => {
  const raw = (width: number, height: number, channels: 1 | 3 | 4, seed: number) => sharp(noise(width, height, channels, seed), { raw: { width, height, channels } });
  jpeg = new Uint8Array(await raw(67, 45, 3, 1).jpeg({ quality: 90, optimiseCoding: false, chromaSubsampling: '4:2:0' }).toBuffer());
  gray = new Uint8Array(await raw(40, 33, 1, 2).jpeg({ quality: 80, optimiseCoding: false }).toBuffer());
  progressive = new Uint8Array(await raw(40, 33, 3, 3).jpeg({ progressive: true }).toBuffer());
  png = new Uint8Array(await raw(61, 37, 4, 4).png({ compressionLevel: 1, adaptiveFiltering: false }).toBuffer());
  palette = new Uint8Array(await raw(32, 32, 3, 5).png({ palette: true, colours: 16, compressionLevel: 1 }).toBuffer());
  deep = new Uint8Array(await raw(24, 20, 3, 6).toColourspace('rgb16').png({ compressionLevel: 1 }).toBuffer());
  const geometry = new SphereGeometry(1, 96, 64), material = new MeshStandardMaterial();
  try { glb = staticGlb([{ geometry, material, name: 'ball' }], 'ball'); } finally { geometry.dispose(); material.dispose(); }
}, 60_000);

it('rebuilds a JPEG\'s Huffman tables with every pixel kept, and leaves a progressive JPEG alone', async () => {
  for (const input of [jpeg, gray]) {
    const out = optimizeJpegHuffman(input);
    expect(out).toBeDefined();
    if (out === undefined) continue;
    expect(out.length).toBeLessThan(input.length);
    expect(await pixels(out)).toEqual(await pixels(input));
    expect((await sharp(out).metadata()).width).toBe((await sharp(input).metadata()).width);
  }
  expect(optimizeJpegHuffman(progressive)).toBeUndefined();
});

it('packs a PNG\'s pixel data smaller with every pixel and chunk kept, at every colour type it reads', async () => {
  for (const input of [png, palette, deep]) {
    const out = repackPng(input);
    expect(out).toBeDefined();
    if (out === undefined) continue;
    expect(out.length).toBeLessThan(input.length);
    const [before, after] = await Promise.all([sharp(input).metadata(), sharp(out).metadata()]);
    expect([after.width, after.height, after.depth, after.channels, after.paletteBitDepth]).toEqual([before.width, before.height, before.depth, before.channels, before.paletteBitDepth]);
    expect(await sharp(out).raw({ depth: before.depth === 'ushort' ? 'ushort' : 'uchar' }).toBuffer()).toEqual(await sharp(input).raw({ depth: before.depth === 'ushort' ? 'ushort' : 'uchar' }).toBuffer());
  }
});

it('renames each re-encoded blob and every reference, so the written product resolves every name', async () => {
  const slug = 'same-bytes-test', shard = emptyShardfile({ slug, name: 'Same bytes', author: 'Test', revision: 1, seed: 3 });
  const hash = hashImmutableBytes, pngHash = hash(png), jpegHash = hash(jpeg), glbHash = hash(glb);
  const material = new TextEncoder().encode(JSON.stringify({ map: pngHash, detail: `/shardfiles/${slug}/blobs/image/${jpegHash}.jpg` }));
  const materialHash = hash(material);
  // a skin file names its GLB, then its textures sorted (OF27b): the tail stays sorted under the new names
  const skin = new TextEncoder().encode(JSON.stringify({ glb: glbHash, maps: [pngHash, jpegHash] })), skinHash = hash(skin);
  const row = (fileHash: string, kind: 'image' | 'glb' | 'json', bytes: Uint8Array, dependencies: string[] = []) => ({ hash: fileHash, kind, compressed: bytes.length, ...assetCost(kind, bytes), dependencies, critical: false });
  shard.files = [row(pngHash, 'image', png), row(jpegHash, 'image', jpeg), row(glbHash, 'glb', glb), row(materialHash, 'json', material, [pngHash]), row(skinHash, 'json', skin, [glbHash, ...[pngHash, jpegHash].sort()])].sort((a, b) => a.hash.localeCompare(b.hash));
  shard.library = shard.files.map(file => file.hash);
  shard.budgets.library = { resident: 100_000_000, compressed: 100_000_000 };
  const assets = new Map([[pngHash, png], [jpegHash, jpeg], [glbHash, glb], [materialHash, material], [skinHash, skin]]);
  // mounts: a loose JPEG, a content-named PNG, a JSON that names it, and the discovery, whose card art keeps its bytes (the
  // shard file write finds a captured hero by its hash)
  const loose = `/assets/${slug}/models/crate/textures/crate_diff.jpg`, baked = `/assets/${slug}/baked/${hash(palette)}.png`;
  const named = new TextEncoder().encode(JSON.stringify({ impostor: baked }));
  const cardHash = hash(deep), card = `/shardfiles/${slug}/blobs/image/${cardHash}.png`;
  const discovery = new TextEncoder().encode(JSON.stringify({ slug, art: { [card]: deep.length } }));
  const cook = { mounts: [{ url: loose, bytes: gray }, { url: baked, bytes: palette }, { url: `/assets/${slug}/baked/far.json`, bytes: named }, { url: card, bytes: deep }, { url: `/shardfiles/${slug}/discovery.json`, bytes: discovery }] };
  const same = await sameBytesProduct({ shard, assets, output: {}, cook }, { encode: bytes => sameBytesEncode(bytes) });
  expect([...same.renamed.keys()].sort()).toEqual([pngHash, jpegHash, glbHash, materialHash, skinHash, hash(palette)].sort());
  const renamedSkin = (same.shard.files as readonly { hash: string; dependencies: readonly string[] }[]).find(file => file.hash === same.renamed.get(skinHash));
  expect(renamedSkin?.dependencies).toEqual([same.renamed.get(glbHash), ...[same.renamed.get(pngHash), same.renamed.get(jpegHash)].sort()]);
  expect(same.stats.after).toBeLessThan(same.stats.before);
  const directory = output();
  // the writer admits the product and validates the written folder: every file's hash and size
  const index = writeOutputProduct(same.shard, same.assets, directory, { ...same.output, ...(same.cook === undefined ? {} : { cook: same.cook }) });
  assertNoRenamedBlobNames(directory, same.renamed);
  // every blob name (old or new) the product's text holds names a file it serves
  const names = new Set([...assets.keys(), ...same.assets.keys(), hash(palette), ...same.renamed.values()]);
  const served = new Set([...index.files.map(file => file.hash), ...index.sections.map(section => section.hash)]);
  const cookRows = JSON.parse(readFileSync(join(directory, 'cook.json'), 'utf8')) as { mounts: { url: string; hash: string }[] };
  for (const mount of cookRows.mounts) served.add(mount.hash);
  const text = (path: string): string => readFileSync(join(directory, path), 'utf8');
  for (const path of readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.json') && name !== 'validation.json')) {
    for (const [word] of text(path).matchAll(/(?<![a-f0-9])[a-f0-9]{64}(?![a-f0-9])/gu)) if (names.has(word) && !served.has(word)) expect.fail(`${path} names ${word}, which the product does not serve`);
  }
  // the same pixels under the new names, and the mounts that name a renamed mount follow it
  const newPng = same.assets.get(same.renamed.get(pngHash) ?? ''), newJpeg = same.assets.get(same.renamed.get(jpegHash) ?? '');
  if (newPng === undefined || newJpeg === undefined) throw new Error('renamed images missing');
  expect(await pixels(newPng)).toEqual(await pixels(png));
  expect(await pixels(newJpeg)).toEqual(await pixels(jpeg));
  const newBaked = `/assets/${slug}/baked/${same.renamed.get(hash(palette)) ?? ''}.png`;
  expect(cookRows.mounts.map(mount => mount.url)).toContain(newBaked);
  const far = same.cook?.mounts.find(mount => mount.url.endsWith('/far.json'));
  expect(new TextDecoder().decode(far?.bytes)).toContain(newBaked);
  expect(same.renamed.has(cardHash)).toBe(false);
  expect(same.cook?.mounts.find(mount => mount.url === card)?.bytes).toEqual(deep);
  // the meshopt GLB keeps its geometry, and its row declares the decoded bytes it measures (packed streams and plain buffer)
  const newGlb = same.assets.get(same.renamed.get(glbHash) ?? '');
  if (newGlb === undefined) throw new Error('renamed GLB missing');
  const [packedCost, plainCost] = [assetCost('glb', newGlb), assetCost('glb', glb)];
  expect([packedCost.gpu, packedCost.triangles, packedCost.draws]).toEqual([plainCost.gpu, plainCost.triangles, plainCost.draws]);
  expect(index.files.find(file => file.hash === same.renamed.get(glbHash))?.decoded).toBe(packedCost.decoded);
  // a written file that still names a retired name refuses
  writeFileSync(join(directory, 'stale.json'), JSON.stringify({ map: pngHash }));
  expect(() => { assertNoRenamedBlobNames(directory, same.renamed); }).toThrow(/stale\.json names/u);
}, 120_000);

// meta QA 12-01 row 2 (t24's zone reviews): Nalati's painted look names its atlas by file and declares its bytes; the atlas
// was packed smaller but the row kept the old size, so the page refused it and the zone never loaded under `wildshard dev`.
it('a row that names a packed blob by file and declares its bytes takes the new size', async () => {
  const pngHash = hashImmutableBytes(png), shard = emptyShardfile({ slug: 'same-bytes-sized', name: 'Sized', author: 'Test', revision: 1, seed: 3 });
  const look = new TextEncoder().encode(JSON.stringify({ source: { atlas: { file: `models/painted/atlas-${pngHash}.png`, bytes: png.length }, other: { file: 'x.bin', bytes: png.length } } }));
  const lookHash = hashImmutableBytes(look);
  shard.files = [{ hash: pngHash, kind: 'image', compressed: png.length, ...assetCost('image', png), dependencies: [], critical: false },
    { hash: lookHash, kind: 'json', compressed: look.length, ...assetCost('json', look), dependencies: [pngHash], critical: false }];
  const same = await sameBytesProduct({ shard, assets: new Map([[pngHash, png], [lookHash, look]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  const newPng = same.assets.get(same.renamed.get(pngHash) ?? ''), newLook = same.assets.get(same.renamed.get(lookHash) ?? '');
  if (newPng === undefined || newLook === undefined) throw new Error('renamed blobs missing');
  expect(newPng.length).toBeLessThan(png.length);
  const rows = JSON.parse(new TextDecoder().decode(newLook)) as { source: { atlas: { file: string; bytes: number }; other: { bytes: number } } };
  expect(rows.source.atlas).toEqual({ file: `models/painted/atlas-${same.renamed.get(pngHash) ?? ''}.png`, bytes: newPng.length });
  expect(rows.source.other.bytes, 'a row naming no packed blob keeps its size').toBe(png.length);
  expect(hashImmutableBytes(newLook)).toBe(same.renamed.get(lookHash));
});

it('leaves a GLB under a declared critical, tile, far or near cost as it is: meshopt declares more decoded bytes', async () => {
  const glbHash = hashImmutableBytes(glb), shard = emptyShardfile({ slug: 'same-bytes-budget', name: 'Budget', author: 'Test', revision: 1, seed: 3 });
  shard.files = [{ hash: glbHash, kind: 'glb', compressed: glb.length, ...assetCost('glb', glb), dependencies: [], critical: true }];
  shard.critical = [glbHash];
  const same = await sameBytesProduct({ shard, assets: new Map([[glbHash, glb]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  expect(same.renamed.size).toBe(0);
  const library = await sameBytesProduct({ shard: { ...shard, critical: [] }, assets: new Map([[glbHash, glb]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  expect(library.renamed.has(glbHash)).toBe(true);
});

it('leaves a name a binary holds, commons and an already packed GLB as they are', async () => {
  const pngHash = hashImmutableBytes(png), holder = new Uint8Array([0, 1, ...new TextEncoder().encode(pngHash), 2]);
  const shard = emptyShardfile({ slug: 'same-bytes-held', name: 'Held', author: 'Test', revision: 1, seed: 3 });
  shard.files = [{ hash: pngHash, kind: 'image', compressed: png.length, ...assetCost('image', png), dependencies: [], critical: false },
    { hash: hashImmutableBytes(holder), kind: 'binary', compressed: holder.length, decoded: holder.length, gpu: 0, triangles: 0, draws: 0, dependencies: [], critical: false }];
  const same = await sameBytesProduct({ shard, assets: new Map([[pngHash, png], [hashImmutableBytes(holder), holder]]), output: {} }, { encode: bytes => sameBytesEncode(bytes) });
  expect(same.renamed.size).toBe(0);
  const packed = await sameBytesEncode(glb);
  expect(packed).toBeDefined();
  expect(await sameBytesEncode(packed ?? glb)).toBeUndefined();
});
