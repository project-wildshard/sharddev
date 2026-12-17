// Meta PLAY-IN-30S TP13 (D1, Jake 2026-11-30: "Build it"; "we download fucking first, just download smarter/harder/faster
// with no waste"): the same pixels and the same meshes in fewer bytes, in the shard build where blobs get their names. Each
// PNG is deflated again with the row filters that pack it smallest (`pngRepack.ts`), each JPEG gets Huffman tables built for
// its own symbols (`jpegHuffman.ts`), and each GLB not yet compressed that holds no image gets lossless meshopt when it
// gzips no larger (`compressGlb`, `meshoptNoLarger`). Every encoder is plain TypeScript or Wasm pinned in the lockfile, so
// every build host writes the same bytes. A blob's name is the sha256 of its bytes, so a re-encoded blob takes its new name
// and every reference follows: the source, the named files, the platform sections, the server's JSON, the cook mounts
// and every JSON blob or mount that names it (which then takes its own new name, and so on to a fixed point).
//
// Left alone: commons (another product's names), a blob whose hash a binary file holds (no text to rewrite), a GLB with an
// image (the engine cook rebuilds its buffer), and any re-encode whose measured costs would exceed what the source
// declares. `assertNoRenamedBlobNames` proves the written product names no retired hash.
// oxlint-disable-next-line import/no-nodejs-modules -- The memo keys and names content by sha256.
import { createHash, randomBytes } from 'node:crypto';
// oxlint-disable-next-line import/no-nodejs-modules -- The memo lives in the gen cache, and the guard reads the product.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- The default memo root is the user's cache folder.
import { homedir } from 'node:os';
// oxlint-disable-next-line import/no-nodejs-modules -- Memo and product paths are joined, never read from input.
import { join, resolve } from 'node:path';
import { assetCost } from '@wildshard/format/shardfileAssets';
import { compressGlb } from './bake/glbCompression';
import { optimizeJpegHuffman } from './bake/jpegHuffman';
import { repackPng } from './bake/pngRepack';
import { meshoptNoLarger, type ServerBlob } from './blobs';
import type { CookInput } from './cookInput';
import type { EmittedSections } from './sections';
import type { OutputFile } from '@wildshard/format/outputIndex';

/** Bump when an encoder's output for the same input changes: the gen-cache memo keys on it. */
export const SAME_BYTES_REVISION = 1;

const sha = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex');
const HASH = /(?<![a-f0-9])[a-f0-9]{64}(?![a-f0-9])/gu;
const HASH_ONLY = /^[a-f0-9]{64}$/u, HAS_HASH = /(?<![a-f0-9])[a-f0-9]{64}(?![a-f0-9])/u;
const isJpeg = (bytes: Uint8Array): boolean => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
const isPng = (bytes: Uint8Array): boolean => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
const isGlb = (bytes: Uint8Array): boolean => bytes.length >= 20 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;

/** A GLB this pass may meshopt: not yet compressed, and no image (the engine cook rebuilds an image GLB's buffer). */
function plainGlb(bytes: Uint8Array): boolean {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), length = view.getUint32(12, true);
    if (view.getUint32(16, true) !== 0x4e4f534a || 20 + length > bytes.length) return false;
    const document = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) as { extensionsUsed?: unknown; images?: unknown };
    const used = Array.isArray(document.extensionsUsed) ? document.extensionsUsed : [];
    return !used.includes('EXT_meshopt_compression') && !used.includes('KHR_meshopt_compression') && !used.includes('KHR_draco_mesh_compression')
      && !(Array.isArray(document.images) && document.images.length > 0);
  } catch { return false; }
}

/** The same content in fewer bytes, or undefined (not a PNG, JPEG or plain GLB, or nothing smaller). */
export async function sameBytesEncode(bytes: Uint8Array, noLarger: typeof meshoptNoLarger = meshoptNoLarger): Promise<Uint8Array | undefined> {
  if (isPng(bytes)) return repackPng(bytes);
  if (isJpeg(bytes)) return optimizeJpegHuffman(bytes);
  if (isGlb(bytes) && plainGlb(bytes)) {
    let packed: Uint8Array;
    try { packed = compressGlb(bytes); } catch { return undefined; }
    if (packed.length >= bytes.length || packed.every((byte, i) => byte === bytes[i])) return undefined;
    return await noLarger(packed, bytes) ? packed : undefined;
  }
  return undefined;
}

/** `sameBytesEncode` with an exact memo in the gen cache (one shard's 167 images take ~40 s): an entry names its output's sha256,
 *  which a read checks; a missing, damaged or unwritable memo encodes again. */
export async function sameBytesEncodeMemo(bytes: Uint8Array): Promise<Uint8Array | undefined> {
  const root = process.env['WILDSHARD_SAME_BYTES_CACHE'] ?? resolve(process.env['WILDSHARD_GEN_CACHE'] ?? resolve(homedir(), '.cache/wildshard/gen'), 'same-bytes', String(SAME_BYTES_REVISION));
  const key = sha(`same-bytes/${String(SAME_BYTES_REVISION)}\0${sha(bytes)}`), entry = resolve(root, `${key}.json`);
  try {
    const saved = JSON.parse(readFileSync(entry, 'utf8')) as { key?: unknown; out?: unknown };
    if (saved.key === key && saved.out === null) return undefined;
    if (saved.key === key && typeof saved.out === 'string') {
      const out = new Uint8Array(readFileSync(resolve(root, `${saved.out}.bin`)));
      if (sha(out) === saved.out) return out;
    }
  } catch { /* no memo yet, or a damaged one: encode */ }
  const out = await sameBytesEncode(bytes), name = out === undefined ? null : sha(out);
  const write = (path: string, data: Uint8Array | string): void => {
    const temporary = `${path}.${String(process.pid)}.${randomBytes(8).toString('hex')}.tmp`;
    try { writeFileSync(temporary, data, { flag: 'wx' }); renameSync(temporary, path); } finally { rmSync(temporary, { force: true }); }
  };
  try {
    mkdirSync(root, { recursive: true });
    if (out !== undefined && name !== null) write(resolve(root, `${name}.bin`), out);
    write(entry, JSON.stringify({ key, out: name }));
  } catch { /* the memo is optional: storage never changes the build */ }
  return out;
}

/** The build's product inputs this pass rewrites (`buildProject` passes them on to `writeOutputProduct`). */
export interface SameBytesOutput { readonly namedFiles?: readonly OutputFile[]; readonly platform?: EmittedSections; readonly server?: readonly ServerBlob[]; readonly discovery?: unknown }
export interface SameBytesProduct<Shard, Output extends SameBytesOutput = SameBytesOutput> {
  readonly shard: Shard;
  readonly assets: ReadonlyMap<string, Uint8Array>;
  readonly output: Output;
  readonly cook?: CookInput;
}
export interface SameBytesStats { readonly files: number; readonly before: number; readonly after: number }
export interface SameBytesResult<Shard, Output extends SameBytesOutput = SameBytesOutput> extends SameBytesProduct<Shard, Output> {
  /** each retired blob name (sha256) and the name its bytes now have */
  readonly renamed: ReadonlyMap<string, string>;
  readonly stats: SameBytesStats;
}

const COST_KEYS = ['decoded', 'gpu', 'triangles', 'draws'] as const;
/** The declared-cost roots a source charges against fixed budgets. */
interface Budgeted {
  readonly critical?: readonly string[];
  readonly tiles?: readonly { readonly files?: readonly string[] }[];
  readonly far?: { readonly files?: readonly string[] } | null;
  readonly near?: { readonly terrain?: readonly { readonly file?: string }[]; readonly content?: readonly string[] } | null;
}
function budgetRoots(source: Budgeted): string[] {
  return [...source.critical ?? [], ...(source.tiles ?? []).flatMap(tile => tile.files ?? []), ...source.far?.files ?? [],
    ...(source.near?.terrain ?? []).flatMap(tile => tile.file === undefined ? [] : [tile.file]), ...source.near?.content ?? []];
}
function closure(roots: readonly string[], declarations: ReadonlyMap<string, { readonly dependencies?: readonly string[] }>): Set<string> {
  const seen = new Set<string>(), pending = [...roots];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...declarations.get(next)?.dependencies ?? []);
  }
  return seen;
}
type Costs = Readonly<Record<(typeof COST_KEYS)[number], number>>;
interface Declaration { readonly hash: string; readonly kind: string; readonly compressed?: number; readonly decoded: number; readonly gpu: number; readonly triangles: number; readonly draws: number; readonly dependencies?: readonly string[]; readonly name?: string }
/** What a re-encoded image takes off its declared row: its old declared bytes less its new ones. */
type Shrink = Readonly<Record<'decoded' | 'gpu' | 'compressed', number>>;
const SHRINK_KEYS = ['decoded', 'gpu', 'compressed'] as const;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) && !ArrayBuffer.isView(value);
const plainObject = (value: unknown): value is Record<string, unknown> => isRecord(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const textOf = (bytes: Uint8Array): string | undefined => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return undefined; } };
const jsonText = (bytes: Uint8Array): string | undefined => {
  const text = textOf(bytes);
  if (text === undefined) return undefined;
  try { JSON.parse(text); return text; } catch { return undefined; }
};

/** Every 64-hex word a binary file holds: such a name is never retired, since no text rewrite reaches it. */
function binaryNames(bytes: Uint8Array, into: Set<string>): void {
  for (const [word] of Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1').matchAll(HASH)) into.add(word);
}

/** A copy of `value` with every 64-hex word (in strings and keys) renamed, and each `compressed` / `bytes` beside a renamed
 *  `hash` set to the new size. Plain objects and arrays only; anything else is kept as it is. */
function renameDeep(value: unknown, rename: (text: string) => string, sizes: ReadonlyMap<string, number>, costs: ReadonlyMap<string, Costs>, measured: ReadonlyMap<string, Costs> = new Map()): unknown {
  if (typeof value === 'string') return rename(value);
  if (Array.isArray(value)) return value.map(item => renameDeep(item, rename, sizes, costs, measured));
  if (!plainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) out[rename(key)] = renameDeep(item, rename, sizes, costs, measured);
  // a dependency list whose tail was sorted stays so (a skin file names its GLB, then its textures sorted: OF27b)
  const before = value['dependencies'], after = out['dependencies'];
  if (Array.isArray(before) && Array.isArray(after) && before.length > 2 && before.every(item => typeof item === 'string')
    && before.slice(2).every((item: string, i) => item > (before[i + 1] as string))) out['dependencies'] = [after[0], ...(after.slice(1) as string[]).sort()];
  const hash = typeof out['hash'] === 'string' ? out['hash'] : undefined, size = hash === undefined ? undefined : sizes.get(hash), cost = hash === undefined ? undefined : costs.get(hash);
  if (size !== undefined) for (const field of ['compressed', 'bytes'] as const) if (typeof out[field] === 'number') out[field] = size;
  // a meshopt GLB holds its packed streams beside the plain buffer, so its declared decoded bytes rise to what it measures
  if (cost !== undefined) for (const field of COST_KEYS) if (typeof out[field] === 'number') out[field] = Math.max(out[field], cost[field]);
  // a re-encoded image declares what its new bytes measure (the format charges an image four times its file bytes decoded)
  const exact = hash === undefined ? undefined : measured.get(hash);
  if (exact !== undefined) for (const field of COST_KEYS) if (typeof out[field] === 'number') out[field] = exact[field];
  return out;
}

/** A tile or far row declares a ceiling over its closure's costs outside the library (the format's `assetAdmission`), and
 *  the engine's tile census moves that ceiling by each closure file's cooked cost against the file's own row. A re-encoded
 *  image's row takes its new size and measured decoded bytes, so every tile and far row whose closure holds it drops by
 *  the same amount: else the census charged the old PNG's bytes beside the cooked KTX2's, and open plots' tile bake
 *  refused unchanged tiles on sdk 0.9.13 (meta DEV-TOOLS DT3b). `shrunk` is keyed by each image's old name. */
function shrinkRows<Shard>(shard: Shard, shrunk: ReadonlyMap<string, Shrink>, declarations: ReadonlyMap<string, Declaration>): Shard {
  if (shrunk.size === 0 || !isRecord(shard)) return shard;
  const library = closure(Array.isArray(shard['library']) ? shard['library'].filter((ref): ref is string => typeof ref === 'string') : [], declarations);
  const row = (value: unknown): unknown => {
    if (!isRecord(value) || !Array.isArray(value['files'])) return value;
    const out: Record<string, unknown> = { ...value };
    for (const ref of closure(value['files'].filter((file): file is string => typeof file === 'string'), declarations)) {
      const by = library.has(ref) ? undefined : shrunk.get(ref);
      if (by !== undefined) for (const field of SHRINK_KEYS) if (typeof out[field] === 'number') out[field] = Math.max(0, out[field] - by[field]);
    }
    return out;
  };
  const { tiles, far } = shard;
  return { ...shard, ...(Array.isArray(tiles) ? { tiles: tiles.map(row) } : {}), ...(isRecord(far) ? { far: row(far) } : {}) } as Shard;
}

/** meta QA 12-01 row 2 (t24's zone reviews): a JSON row that names a re-encoded blob by file and declares its `bytes` (a
 *  painted look's atlas: `{ file: 'models/painted/atlas-<hash>.png', bytes }`) kept the old size, so the page refused the
 *  new bytes ("Binary source byte count differs") and one shard never loaded. Each such `bytes`, still the old size, takes the
 *  new one. `resized` maps a re-encoded blob's new name to its old and new sizes, and a blob declared under a plain name
 *  (its `models/painted/horse-wild.far.glb`, no hash in it) by that name too: no rename reaches such a row, and on
 *  sdk 0.9.19 its old size failed that shard's prepare (2026-12-06). */
function resizeRows(value: unknown, resized: ReadonlyMap<string, { readonly from: number; readonly to: number }>): boolean {
  if (Array.isArray(value)) { let changed = false; for (const item of value) changed = resizeRows(item, resized) || changed; return changed; }
  if (!isRecord(value)) return false;
  let changed = false;
  if (typeof value['bytes'] === 'number') for (const field of Object.values(value)) {
    if (typeof field !== 'string') continue;
    const size = resized.get(field) ?? [...field.matchAll(HASH)].map(([word]) => resized.get(word)).find(entry => entry !== undefined);
    if (size !== undefined && value['bytes'] === size.from) { value['bytes'] = size.to; changed = true; break; }
  }
  for (const item of Object.values(value)) changed = resizeRows(item, resized) || changed;
  return changed;
}
/** A renamed JSON text whose rows declare a re-encoded blob's old size, with each such size the new one. */
function resizeText(text: string, resized: ReadonlyMap<string, { readonly from: number; readonly to: number }>): string {
  if (resized.size === 0 || (![...text.matchAll(HASH)].some(([word]) => resized.has(word)) && ![...resized.keys()].some(name => !HASH_ONLY.test(name) && text.includes(JSON.stringify(name))))) return text;
  const value: unknown = JSON.parse(text);
  return resizeRows(value, resized) ? JSON.stringify(value) : text;
}

const MOUNT_ENCODED = /\.(?:png|jpe?g|glb)$/iu;

export interface SameBytesOptions {
  /** the re-encoder: the gen-cache memo in a build */
  readonly encode?: (bytes: Uint8Array) => Promise<Uint8Array | undefined>;
  /** meshopt GLB blobs too (default; GLB mounts carry no declared cost and always may); a product whose budgets cannot
   *  take a meshopt GLB's measured costs builds without */
  readonly glbBlobs?: boolean;
}

/** The product with its PNG, JPEG and plain GLB blobs and mounts in fewer bytes, every reference renamed. */
export async function sameBytesProduct<Shard, Output extends SameBytesOutput>(input: SameBytesProduct<Shard, Output>, options: SameBytesOptions = {}): Promise<SameBytesResult<Shard, Output>> {
  const encode = options.encode ?? sameBytesEncodeMemo, glbBlobs = options.glbBlobs !== false;
  const shard = input.shard as unknown as Budgeted & { files?: readonly Declaration[]; requires?: { commons?: readonly string[] } };
  const declarations = new Map((shard.files ?? []).map(row => [row.hash, row]));
  // a meshopt GLB declares more decoded bytes (its packed streams beside the plain buffer), so a GLB under a declared
  // tile, far, near-placeholder or critical cost stays as it is
  const budgeted = closure(budgetRoots(shard), declarations);
  const commons = new Set([...shard.requires?.commons ?? [], ...[...input.assets.keys()].filter(key => key.startsWith('commons:')).map(key => key.slice(8))]);
  // names a binary holds stay: no rewrite reaches them
  const pinned = new Set<string>();
  // the discovery's card art keeps its bytes: the shard file write finds a captured hero in the product by its hash
  // (upload's hero.ts), and Zone Select draws it in an <img>, never on a phone's download
  for (const mount of input.cook?.mounts ?? []) {
    if (!/^\/shardfiles\/[^/]+\/discovery\.json$/u.test(mount.url)) continue;
    let art: unknown;
    try { art = (JSON.parse(new TextDecoder().decode(mount.bytes)) as { art?: unknown }).art; } catch { art = undefined; }
    if (isRecord(art)) for (const url of Object.keys(art)) for (const [word] of url.matchAll(HASH)) pinned.add(word);
  }
  const mounts = input.cook?.mounts ?? [];
  for (const [reference, bytes] of input.assets) if (!reference.startsWith('commons:') && jsonText(bytes) === undefined) binaryNames(bytes, pinned);
  for (const mount of mounts) if (jsonText(mount.bytes) === undefined && !MOUNT_ENCODED.test(mount.url)) binaryNames(mount.bytes, pinned);
  for (const blob of input.output.server ?? []) if (jsonText(blob.bytes) === undefined) binaryNames(blob.bytes, pinned);
  let files = 0, before = 0, after = 0;
  const encoded = new Map<string, Uint8Array | undefined>();
  const encodeOnce = async (bytes: Uint8Array): Promise<Uint8Array | undefined> => {
    const key = sha(bytes);
    if (!encoded.has(key)) encoded.set(key, await encode(bytes));
    return encoded.get(key);
  };
  // 1. the binary blobs: each re-encode that keeps every declared cost
  const binary = new Map<string, string>(), newBytes = new Map<string, Uint8Array>(), costs = new Map<string, Costs>();
  const resized = new Map<string, { from: number; to: number }>();
  // a blob's plain name: its declared row's, or its named output file's (a build declares its files without names and
  // names them in `namedFiles`)
  const plainNames = new Map<string, string>();
  for (const row of [...shard.files ?? [], ...input.output.namedFiles ?? []]) if (row.name !== undefined && !HAS_HASH.test(row.name)) plainNames.set(row.hash, row.name);
  const shrunk = new Map<string, Shrink>(), measured = new Map<string, Costs>();
  const assets = new Map<string, Uint8Array>();
  for (const [reference, bytes] of input.assets) {
    const declaration = declarations.get(reference);
    const candidate = !reference.startsWith('commons:') && !commons.has(reference) && !pinned.has(reference) && declaration !== undefined
      && (declaration.kind === 'image' || (glbBlobs && !budgeted.has(reference) && (declaration.kind === 'glb' || (declaration.kind === 'binary' && isGlb(bytes)))));
    const out = candidate ? await encodeOnce(bytes) : undefined;
    if (out === undefined || declaration === undefined) { assets.set(reference, bytes); continue; }
    // an image measures the same; a GLB's triangles and draws must too
    let actual: Costs | undefined;
    try { actual = assetCost(declaration.kind, out); } catch { actual = undefined; }
    const image = declaration.kind === 'image';
    if (actual === undefined || (image ? COST_KEYS.some(key => actual[key] > declaration[key]) : actual.triangles > declaration.triangles || actual.draws > declaration.draws)) { assets.set(reference, bytes); continue; }
    const hash = sha(out);
    binary.set(reference, hash); newBytes.set(hash, out); assets.set(hash, out); resized.set(hash, { from: bytes.length, to: out.length });
    const plain = plainNames.get(reference);
    if (plain !== undefined) resized.set(plain, { from: bytes.length, to: out.length });
    if (!image) costs.set(hash, actual);
    else {
      measured.set(hash, actual);
      shrunk.set(reference, { decoded: declaration.decoded - actual.decoded, gpu: declaration.gpu - actual.gpu, compressed: (declaration.compressed ?? bytes.length) - out.length });
    }
    files++; before += bytes.length; after += out.length;
  }
  // 2. the binary mounts: same bytes as a blob name that blob (`cookRow`), so the same encode keeps them matched; a mount
  //    whose URL names its own sha256 is content-named and takes its new name too
  const mountBytes: { url: string; bytes: Uint8Array; text?: string }[] = [];
  for (const mount of mounts) {
    const text = jsonText(mount.bytes);
    if (text !== undefined || !MOUNT_ENCODED.test(mount.url)) { mountBytes.push({ url: mount.url, bytes: mount.bytes, ...(text === undefined ? {} : { text }) }); continue; }
    const old = sha(mount.bytes), named = mount.url.includes(old);
    const out = commons.has(old) || pinned.has(old) ? undefined : await encodeOnce(mount.bytes);
    if (out === undefined) { mountBytes.push({ url: mount.url, bytes: mount.bytes }); continue; }
    if (!declarations.has(old)) { files++; before += mount.bytes.length; after += out.length; }
    const hash = sha(out);
    if (named) { binary.set(old, hash); newBytes.set(hash, out); resized.set(hash, { from: mount.bytes.length, to: out.length }); }
    mountBytes.push({ url: mount.url, bytes: out });
  }
  // 3. the JSON blobs, server JSON and JSON mounts take their new names to a fixed point
  const jsonAssets = [...assets].flatMap(([reference, bytes]) => {
    const text = reference.startsWith('commons:') || commons.has(reference) || pinned.has(reference) ? undefined : jsonText(bytes);
    return text === undefined ? [] : [{ reference, text }];
  });
  const serverJson = (input.output.server ?? []).map(blob => ({ blob, text: jsonText(blob.bytes) }));
  let names = new Map(binary);
  const renameText = (text: string, map: ReadonlyMap<string, string>): string => text.replaceAll(HASH, word => map.get(word) ?? word);
  // a row naming a re-encoded blob by its plain name takes no rename, so every JSON text is resized, renamed or not
  const renameJson = (text: string, map: ReadonlyMap<string, string>): string => resizeText(renameText(text, map), resized);
  for (let round = 0; ; round++) {
    const next = new Map(binary);
    for (const { reference, text } of jsonAssets) { const out = renameJson(text, names); if (out !== text) next.set(reference, sha(new TextEncoder().encode(out))); }
    for (const { blob, text } of serverJson) { if (text === undefined || pinned.has(blob.file.hash)) continue; const out = renameJson(text, names); if (out !== text) next.set(blob.file.hash, sha(new TextEncoder().encode(out))); }
    for (const mount of mountBytes) {
      if (mount.text === undefined) continue;
      const old = sha(mount.bytes), out = renameJson(mount.text, names);
      if (out !== mount.text && mount.url.includes(old) && !pinned.has(old)) next.set(old, sha(new TextEncoder().encode(out)));
    }
    if (next.size === names.size && [...next].every(([key, value]) => names.get(key) === value)) break;
    if (round > jsonAssets.length + mountBytes.length + 2) throw new Error('same-bytes: JSON renames did not settle');
    names = next;
  }
  const rename = (text: string): string => renameText(text, names), renameJsonText = (text: string): string => renameJson(text, names);
  const sizes = new Map<string, number>([...newBytes].map(([hash, bytes]) => [hash, bytes.length] as const));
  for (const { reference, text } of jsonAssets) {
    const out = renameJsonText(text);
    if (out === text) continue;
    const bytes = new TextEncoder().encode(out), hash = sha(bytes);
    assets.delete(reference); assets.set(hash, bytes); sizes.set(hash, bytes.length);
  }
  const server = (input.output.server ?? []).map(blob => {
    const text = serverJson.find(row => row.blob === blob)?.text;
    const out = text === undefined || pinned.has(blob.file.hash) ? undefined : renameJsonText(text);
    if (out === undefined || out === text) return blob;
    const bytes = new TextEncoder().encode(out), hash = sha(bytes);
    sizes.set(hash, bytes.length);
    return { file: { ...blob.file, hash, path: blob.file.path.replaceAll(blob.file.hash, hash), compressed: bytes.length }, bytes };
  });
  const cookMounts = mountBytes.map(mount => {
    if (mount.text === undefined) return { url: rename(mount.url), bytes: mount.bytes };
    const out = renameJsonText(mount.text);
    return { url: rename(mount.url), bytes: out === mount.text ? mount.bytes : new TextEncoder().encode(out) };
  });
  const platform = input.output.platform === undefined ? undefined : (() => {
    const { sections, files: sectionFiles } = input.output.platform;
    const filesOut = new Map([...sectionFiles].map(([path, bytes]) => {
      const text = jsonText(bytes), out = text === undefined ? undefined : renameJsonText(text);
      return [rename(path), out === undefined || out === text ? bytes : new TextEncoder().encode(out)] as const;
    }));
    return { sections: sections.map(row => {
      const path = rename(row.path), bytes = filesOut.get(path);
      const same = bytes === undefined || bytes === sectionFiles.get(row.path);
      return { name: row.name, path, schema: row.schema, hash: same ? row.hash : sha(bytes), bytes: same ? row.bytes : bytes.length };
    }), files: filesOut };
  })();
  const renamed = new Map([...names].filter(([from, to]) => from !== to));
  // each field keeps its own type: names and sizes change, never a shape
  const output = {
    ...input.output,
    ...(input.output.namedFiles === undefined ? {} : { namedFiles: renameDeep(input.output.namedFiles, rename, sizes, costs, measured) as readonly OutputFile[] }),
    ...(platform === undefined ? {} : { platform }),
    ...(input.output.server === undefined ? {} : { server }),
    ...(input.output.discovery === undefined ? {} : { discovery: renameDeep(input.output.discovery, rename, sizes, costs, measured) }),
  };
  return {
    shard: renameDeep(shrinkRows(input.shard, shrunk, declarations), rename, sizes, costs, measured) as Shard, assets, output: output as Output,
    ...(input.cook === undefined ? {} : { cook: { ...input.cook, mounts: cookMounts } }),
    renamed, stats: { files, before, after },
  };
}

/** TP13: the written product names no retired blob name, in any file (its sections, JSON, mounts, runtime code), so
 *  nothing reads a URL the product no longer serves. */
export function assertNoRenamedBlobNames(destination: string, renamed: ReadonlyMap<string, string>): void {
  if (renamed.size === 0) return;
  for (const entry of readdirSync(destination, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name), bytes = readFileSync(file);
    for (const [word] of bytes.toString('latin1').matchAll(HASH)) {
      const to = renamed.get(word);
      if (to !== undefined) throw new Error(`same-bytes: ${file.slice(destination.length + 1)} names ${word}, which the build serves as ${to} (TP13)`);
    }
  }
}

/** One plain line for the build log: how many files and bytes the pass took. */
export function sameBytesLine(slug: string, stats: SameBytesStats, renamed: number): string {
  const mb = (bytes: number): string => (bytes / 1_000_000).toFixed(2);
  return `same-bytes: ${slug} ${String(stats.files)} files ${mb(stats.before)} -> ${mb(stats.after)} MB, ${String(renamed)} names follow their bytes`;
}
