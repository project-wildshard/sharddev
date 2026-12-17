// Meta PLAY-IN-30S TP13 (D1): a PNG's pixel data deflated again with the row filters that pack it smallest, in plain
// TypeScript (fflate, pinned) so every build host writes the same bytes. The image's header, palette, transparency,
// colour chunks and every other chunk stay byte for byte; only IDAT changes, and the new IDAT unfilters to exactly the
// rows the old one did. Interlaced or malformed PNGs come back undefined and the caller keeps the file as it is.
import { unzlibSync, zlibSync } from 'fflate';

const SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  return table;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC[(c ^ byte) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Chunk { readonly type: string; readonly data: Uint8Array; readonly raw: Uint8Array }
function chunks(input: Uint8Array): Chunk[] | undefined {
  if (input.length < 8 || SIGNATURE.some((byte, i) => input[i] !== byte)) return undefined;
  const out: Chunk[] = [], view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  for (let at = 8; at < input.length;) {
    if (at + 12 > input.length) return undefined;
    const length = view.getUint32(at), end = at + 12 + length;
    if (end > input.length) return undefined;
    const type = String.fromCodePoint(...input.subarray(at + 4, at + 8));
    out.push({ type, data: input.subarray(at + 8, at + 8 + length), raw: input.subarray(at, end) });
    at = end;
    if (type === 'IEND') return at === input.length ? out : undefined;
  }
  return undefined;
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** The image's rows unfiltered (height rows of `stride` bytes), or undefined for a bad filter byte or a short stream. */
function unfilter(stream: Uint8Array, height: number, stride: number, bpp: number): { rows: Uint8Array; filters: Uint8Array } | undefined {
  if (stream.length !== height * (stride + 1)) return undefined;
  const rows = new Uint8Array(height * stride), filters = new Uint8Array(height);
  for (let y = 0; y < height; y++) {
    const type = stream[y * (stride + 1)] ?? 255, line = stream.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    if (type > 4) return undefined;
    filters[y] = type;
    const out = y * stride, up = out - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? rows[out + x - bpp] ?? 0 : 0, b = y > 0 ? rows[up + x] ?? 0 : 0, c = x >= bpp && y > 0 ? rows[up + x - bpp] ?? 0 : 0;
      const predictor = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
      rows[out + x] = ((line[x] ?? 0) + predictor) & 255;
    }
  }
  return { rows, filters };
}

function filterRow(rows: Uint8Array, y: number, stride: number, bpp: number, type: number, out: Uint8Array, at: number): void {
  const row = y * stride, up = row - stride;
  out[at] = type;
  for (let x = 0; x < stride; x++) {
    const a = x >= bpp ? rows[row + x - bpp] ?? 0 : 0, b = y > 0 ? rows[up + x] ?? 0 : 0, c = x >= bpp && y > 0 ? rows[up + x - bpp] ?? 0 : 0;
    const predictor = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
    out[at + 1 + x] = ((rows[row + x] ?? 0) - predictor) & 255;
  }
}

/** Filter every row by `choose` (a row's filter type); 'adaptive' picks each row's smallest sum of signed residuals. */
function filtered(rows: Uint8Array, height: number, stride: number, bpp: number, choose: number | 'adaptive' | Uint8Array): Uint8Array {
  const out = new Uint8Array(height * (stride + 1)), trial = new Uint8Array(stride + 1);
  for (let y = 0; y < height; y++) {
    const at = y * (stride + 1);
    if (choose !== 'adaptive') { filterRow(rows, y, stride, bpp, typeof choose === 'number' ? choose : choose[y] ?? 0, out, at); continue; }
    let best = 0, bestSum = Infinity;
    for (let type = 0; type <= 4; type++) {
      filterRow(rows, y, stride, bpp, type, trial, 0);
      let sum = 0; for (let x = 1; x <= stride; x++) { const v = trial[x] ?? 0; sum += v < 128 ? v : 256 - v; }
      if (sum < bestSum) { bestSum = sum; best = type; }
    }
    filterRow(rows, y, stride, bpp, best, out, at);
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.codePointAt(i) ?? 0;
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * The same PNG with its pixel data packed smaller, or undefined: not a PNG this handles, or nothing smaller. Tries no
 * filter, each fixed filter, the per-row adaptive choice and the file's own filters, ranked by a quick deflate, packs the best two at fflate's
 * level 9 and keeps the smaller; the result's rows are checked against the input's before it is returned.
 */
export function repackPng(input: Uint8Array): Uint8Array | undefined {
  const list = chunks(input);
  const header = list?.[0];
  if (list === undefined || header?.type !== 'IHDR' || header.data.length !== 13) return undefined;
  const view = new DataView(header.data.buffer, header.data.byteOffset, 13);
  const width = view.getUint32(0), height = view.getUint32(4), depth = header.data[8] ?? 0, colour = header.data[9] ?? 0, interlace = header.data[12] ?? 0;
  const channels = CHANNELS[colour];
  if (channels === undefined || interlace !== 0 || width === 0 || height === 0 || ![1, 2, 4, 8, 16].includes(depth)) return undefined;
  const idats = list.filter(row => row.type === 'IDAT'), first = list.findIndex(row => row.type === 'IDAT');
  // the IDATs must be one run: a chunk between them would move
  if (first === -1 || list.slice(first, first + idats.length).some(row => row.type !== 'IDAT')) return undefined;
  const stride = Math.ceil(width * channels * depth / 8), bpp = Math.max(1, Math.ceil(channels * depth / 8));
  let stream: Uint8Array;
  try {
    const joined = new Uint8Array(idats.reduce((sum, row) => sum + row.data.length, 0));
    let at = 0; for (const row of idats) { joined.set(row.data, at); at += row.data.length; }
    stream = unzlibSync(joined);
  } catch { return undefined; }
  const source = unfilter(stream, height, stride, bpp);
  if (source === undefined) return undefined;
  const oldBytes = idats.reduce((sum, row) => sum + row.raw.length, 0);
  // each filter choice ranked by a quick deflate, the best two packed at level 9 (all seven at level 9 took twice the time
  // on one shard's 79 PNGs and saved 28 bytes more)
  const trials = ([0, 1, 2, 3, 4, 'adaptive', source.filters] as const).map(choose => {
    const rows = filtered(source.rows, height, stride, bpp, choose);
    return { rows, quick: zlibSync(rows, { level: 2 }).length };
  }).sort((a, b) => a.quick - b.quick);
  let best: Uint8Array | undefined;
  for (const { rows } of trials.slice(0, 2)) {
    const packed = zlibSync(rows, { level: 9, mem: 12 });
    if (best === undefined || packed.length < best.length) best = packed;
  }
  if (best === undefined || best.length + 12 >= oldBytes) return undefined;
  const again = unfilter(unzlibSync(best), height, stride, bpp);
  if (again === undefined || again.rows.length !== source.rows.length || again.rows.some((byte, i) => byte !== source.rows[i])) return undefined;
  const parts = [SIGNATURE, ...list.slice(0, first).map(row => row.raw), chunk('IDAT', best), ...list.slice(first + idats.length).map(row => row.raw)];
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0; for (const part of parts) { output.set(part, at); at += part.length; }
  return output;
}
