// Meta PLAY-IN-30S TP13 (J553): a JPEG with its Huffman tables rebuilt for its own symbols, as `jpegtran -optimize` does,
// in plain TypeScript so every build host writes the same bytes. Every DCT coefficient stays: the scans are decoded to
// their Huffman symbols and extra bits and written again with optimal tables, so the decoded pixels are the file's own.
// Baseline and extended sequential 8-bit Huffman JPEGs only; anything else (progressive, arithmetic, 12-bit, a table
// redefined between scans, a malformed stream) comes back undefined and the caller keeps the file as it is.

interface Table { readonly bits: Uint8Array; readonly values: Uint8Array }
interface Decoder { readonly maxcode: Int32Array; readonly valptr: Int32Array; readonly mincode: Int32Array; readonly values: Uint8Array }
interface Component { readonly id: number; readonly h: number; readonly v: number }
interface Frame { readonly width: number; readonly height: number; readonly components: readonly Component[] }
interface ScanComponent { readonly component: Component; readonly dc: number; readonly ac: number }
/** One scan's symbols: per symbol its table (`0..3` DC, `4..7` AC), the symbol and its extra bits (count, value). */
interface Tokens { table: Uint8Array; symbol: Uint8Array; bits: Uint8Array; extra: Uint16Array; length: number; /** symbol index where each restart interval ends */ readonly restarts: number[] }

const SOF_BASELINE = 0xc0, SOF_EXTENDED = 0xc1, DHT = 0xc4, SOS = 0xda, DRI = 0xdd, EOI = 0xd9, SOI = 0xd8;

function decoderOf(table: Table): Decoder {
  const maxcode = new Int32Array(18).fill(-1), valptr = new Int32Array(17), mincode = new Int32Array(17);
  let code = 0, k = 0;
  for (let length = 1; length <= 16; length++) {
    const count = table.bits[length - 1] ?? 0;
    valptr[length] = k; mincode[length] = code;
    code += count; k += count;
    maxcode[length] = count === 0 ? -1 : code - 1;
    code <<= 1;
  }
  maxcode[17] = 0x7fffffff;
  if (k > table.values.length) throw new Error('JPEG Huffman table is short');
  return { maxcode, valptr, mincode, values: table.values };
}

/** Reads one scan's entropy-coded bytes (stuffed zeros removed, restart markers counted by the caller). */
class BitReader {
  private bit = 0; private byte = 0; private readonly data: Uint8Array; at: number; marker = -1;
  constructor(data: Uint8Array, start: number) { this.data = data; this.at = start; }
  private next(): number {
    if (this.marker !== -1) return 0; // past a marker: zero bits, as a decoder pads
    const value = this.data[this.at];
    if (value === undefined) throw new Error('JPEG scan runs past the file');
    if (value === 0xff) {
      const following = this.data[this.at + 1];
      if (following === 0) { this.at += 2; return 0xff; }
      this.marker = following ?? -2;
      return 0;
    }
    this.at++;
    return value;
  }
  read(): number {
    if (this.bit === 0) { this.byte = this.next(); this.bit = 8; }
    this.bit--;
    return (this.byte >> this.bit) & 1;
  }
  bitsN(count: number): number { let value = 0; for (let i = 0; i < count; i++) value = (value << 1) | this.read(); return value; }
  decode(table: Decoder): number {
    let code = this.read(), length = 1;
    while (code > (table.maxcode[length] ?? -1)) {
      code = (code << 1) | this.read(); length++;
      if (length > 16) throw new Error('JPEG Huffman code is invalid');
    }
    const value = table.values[(table.valptr[length] ?? 0) + code - (table.mincode[length] ?? 0)];
    if (value === undefined) throw new Error('JPEG Huffman code has no value');
    return value;
  }
  /** Drop the partial byte and step over the restart marker that must follow. */
  restart(expected: number): void {
    this.bit = 0;
    if (this.marker === -1) { const value = this.data[this.at], following = this.data[this.at + 1]; if (value === 0xff && following !== undefined && following !== 0) this.marker = following; }
    if (this.marker !== 0xd0 + expected) throw new Error('JPEG restart marker out of order');
    this.at += 2; this.marker = -1;
  }
  /** Where the entropy-coded data ends: the next marker. */
  end(): number {
    let at = this.at;
    for (;;) {
      const value = this.data[at];
      if (value === undefined) throw new Error('JPEG scan has no end');
      if (value === 0xff && (this.data[at + 1] ?? 0) !== 0 && !((this.data[at + 1] ?? 0) >= 0xd0 && (this.data[at + 1] ?? 0) <= 0xd7)) return at;
      at++;
    }
  }
}

class Growing {
  table = new Uint8Array(1 << 16); symbol = new Uint8Array(1 << 16); bits = new Uint8Array(1 << 16); extra = new Uint16Array(1 << 16); length = 0;
  push(table: number, symbol: number, bits: number, extra: number): void {
    if (this.length === this.table.length) {
      const grow = <T extends Uint8Array | Uint16Array>(from: T, make: (n: number) => T): T => { const out = make(from.length * 2); out.set(from); return out; };
      this.table = grow(this.table, n => new Uint8Array(n)); this.symbol = grow(this.symbol, n => new Uint8Array(n));
      this.bits = grow(this.bits, n => new Uint8Array(n)); this.extra = grow(this.extra, n => new Uint16Array(n));
    }
    this.table[this.length] = table; this.symbol[this.length] = symbol; this.bits[this.length] = bits; this.extra[this.length] = extra; this.length++;
  }
}

/** The blocks of one MCU, in scan order: per component its own H×V blocks when interleaved, else one. */
function scanShape(frame: Frame, scan: readonly ScanComponent[]): { mcus: number; blocks: readonly number[] } {
  const hmax = Math.max(...frame.components.map(c => c.h)), vmax = Math.max(...frame.components.map(c => c.v));
  const only = scan.length === 1 ? scan[0] : undefined;
  if (only !== undefined) {
    const width = Math.ceil(Math.ceil(frame.width * only.component.h / hmax) / 8), height = Math.ceil(Math.ceil(frame.height * only.component.v / vmax) / 8);
    return { mcus: width * height, blocks: [0] };
  }
  const mcus = Math.ceil(frame.width / (8 * hmax)) * Math.ceil(frame.height / (8 * vmax));
  return { mcus, blocks: scan.flatMap((row, index) => Array.from({ length: row.component.h * row.component.v }, () => index)) };
}

function decodeScan(data: Uint8Array, start: number, frame: Frame, scan: readonly ScanComponent[], tables: ReadonlyMap<number, Decoder>, interval: number): { tokens: Tokens; end: number } {
  const reader = new BitReader(data, start), out = new Growing(), restarts: number[] = [], { mcus, blocks } = scanShape(frame, scan);
  const dcs = scan.map(row => tables.get(row.dc)), acs = scan.map(row => tables.get(0x10 | row.ac));
  if (dcs.some(table => table === undefined) || acs.some(table => table === undefined)) throw new Error('JPEG scan names a missing table');
  for (let mcu = 0; mcu < mcus; mcu++) {
    if (interval > 0 && mcu > 0 && mcu % interval === 0) { restarts.push(out.length); reader.restart(((mcu / interval) - 1) % 8); }
    for (const index of blocks) {
      const dc = dcs[index] as Decoder, ac = acs[index] as Decoder, row = scan[index] as ScanComponent;
      const size = reader.decode(dc);
      if (size > 11) throw new Error('JPEG DC difference too large');
      out.push(row.dc, size, size, reader.bitsN(size));
      for (let k = 1; k < 64;) {
        const rs = reader.decode(ac), run = rs >> 4, bits = rs & 15;
        out.push(4 + row.ac, rs, bits, reader.bitsN(bits));
        if (bits === 0) { if (run === 15) { k += 16; continue; } break; }
        k += run + 1;
      }
    }
  }
  restarts.push(out.length);
  return { tokens: { table: out.table, symbol: out.symbol, bits: out.bits, extra: out.extra, length: out.length, restarts }, end: reader.end() };
}

/** JPEG Annex K.2 (libjpeg's jpeg_gen_optimal_table): code lengths of at most 16 bits, no code of all ones. */
export function optimalTable(frequencies: Uint32Array): Table {
  const freq = new Float64Array(257); for (let i = 0; i < 256; i++) freq[i] = frequencies[i] ?? 0;
  freq[256] = 1; // the reserved code point: no real symbol gets all ones
  const codesize = new Int32Array(257), others = new Int32Array(257).fill(-1);
  for (;;) {
    let c1 = -1, v = 1e18;
    for (let i = 0; i <= 256; i++) if ((freq[i] ?? 0) !== 0 && (freq[i] ?? 0) <= v) { v = freq[i] ?? 0; c1 = i; }
    let c2 = -1; v = 1e18;
    for (let i = 0; i <= 256; i++) if ((freq[i] ?? 0) !== 0 && (freq[i] ?? 0) <= v && i !== c1) { v = freq[i] ?? 0; c2 = i; }
    if (c2 < 0) break;
    freq[c1] = (freq[c1] ?? 0) + (freq[c2] ?? 0); freq[c2] = 0;
    for (codesize[c1] = (codesize[c1] ?? 0) + 1; (others[c1] ?? -1) >= 0;) { c1 = others[c1] ?? -1; codesize[c1] = (codesize[c1] ?? 0) + 1; }
    others[c1] = c2;
    for (codesize[c2] = (codesize[c2] ?? 0) + 1; (others[c2] ?? -1) >= 0;) { c2 = others[c2] ?? -1; codesize[c2] = (codesize[c2] ?? 0) + 1; }
  }
  const bits = new Int32Array(33);
  for (let i = 0; i <= 256; i++) if ((codesize[i] ?? 0) > 0) { if ((codesize[i] ?? 0) > 32) throw new Error('JPEG Huffman code too long'); bits[codesize[i] ?? 0] = (bits[codesize[i] ?? 0] ?? 0) + 1; }
  for (let i = 32; i > 16; i--) {
    while ((bits[i] ?? 0) > 0) {
      let j = i - 2; while ((bits[j] ?? 0) === 0) j--;
      bits[i] = (bits[i] ?? 0) - 2; bits[i - 1] = (bits[i - 1] ?? 0) + 1; bits[j + 1] = (bits[j + 1] ?? 0) + 2; bits[j] = (bits[j] ?? 0) - 1;
    }
  }
  let longest = 16; while ((bits[longest] ?? 0) === 0) longest--;
  bits[longest] = (bits[longest] ?? 0) - 1; // drop the reserved code point
  const values: number[] = [];
  for (let size = 1; size <= 32; size++) for (let symbol = 0; symbol <= 255; symbol++) if (codesize[symbol] === size) values.push(symbol);
  return { bits: Uint8Array.from(bits.subarray(1, 17)), values: Uint8Array.from(values) };
}

function codesOf(table: Table): { code: Uint32Array; size: Uint8Array } {
  const code = new Uint32Array(256), size = new Uint8Array(256);
  let next = 0, k = 0;
  for (let length = 1; length <= 16; length++) {
    for (let i = 0; i < (table.bits[length - 1] ?? 0); i++) { const symbol = table.values[k++] ?? 0; code[symbol] = next++; size[symbol] = length; }
    next <<= 1;
  }
  return { code, size };
}

class BitWriter {
  private bytes = new Uint8Array(1 << 16); length = 0; private acc = 0; private count = 0;
  private put(byte: number): void {
    if (this.length + 2 > this.bytes.length) { const grown = new Uint8Array(this.bytes.length * 2); grown.set(this.bytes); this.bytes = grown; }
    this.bytes[this.length++] = byte;
    if (byte === 0xff) this.bytes[this.length++] = 0;
  }
  write(value: number, size: number): void {
    for (let i = size - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((value >> i) & 1); this.count++;
      if (this.count === 8) { this.put(this.acc); this.acc = 0; this.count = 0; }
    }
  }
  /** Pad the last byte with ones (T.81 F.1.2.3). */
  flush(): void { if (this.count > 0) this.write((1 << (8 - this.count)) - 1, 8 - this.count); }
  marker(code: number): void {
    if (this.length + 2 > this.bytes.length) { const grown = new Uint8Array(this.bytes.length * 2); grown.set(this.bytes); this.bytes = grown; }
    this.bytes[this.length++] = 0xff; this.bytes[this.length++] = code;
  }
  done(): Uint8Array { return this.bytes.slice(0, this.length); }
}

function encodeScan(tokens: Tokens, tables: ReadonlyMap<number, { code: Uint32Array; size: Uint8Array }>): Uint8Array {
  const writer = new BitWriter();
  let interval = 0;
  for (let i = 0, restart = 0; i < tokens.length; i++) {
    while (i === tokens.restarts[restart] && restart < tokens.restarts.length - 1) { writer.flush(); writer.marker(0xd0 + (interval++ % 8)); restart++; }
    const id = tokens.table[i] ?? 0, table = tables.get(id < 4 ? id : 0x10 | (id - 4));
    if (table === undefined) throw new Error('JPEG token has no table');
    const symbol = tokens.symbol[i] ?? 0, size = table.size[symbol] ?? 0;
    if (size === 0) throw new Error('JPEG symbol has no code');
    writer.write(table.code[symbol] ?? 0, size);
    const bits = tokens.bits[i] ?? 0; if (bits > 0) writer.write(tokens.extra[i] ?? 0, bits);
  }
  writer.flush();
  return writer.done();
}

interface Segment { readonly marker: number; readonly bytes: Uint8Array }
interface Parsed { readonly head: Segment[]; readonly scans: { header: Segment; tokens: Tokens; before: Segment[] }[]; readonly tail: Uint8Array; readonly tables: Map<number, Table> }

function parse(input: Uint8Array): Parsed | undefined {
  if (input[0] !== 0xff || input[1] !== SOI) return undefined;
  const head: Segment[] = [], scans: Parsed['scans'] = [], tables = new Map<number, Table>(), decoders = new Map<number, Decoder>();
  const used = new Set<number>();
  let frame: Frame | undefined, interval = 0, at = 2, pending: Segment[] = head;
  for (;;) {
    if (input[at] !== 0xff) return undefined;
    while (input[at + 1] === 0xff) at++; // fill bytes
    const marker = input[at + 1];
    if (marker === undefined) return undefined;
    if (marker === EOI) return frame === undefined || scans.length === 0 ? undefined : { head, scans, tail: input.subarray(at), tables };
    if (marker === SOI || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) return undefined;
    const length = ((input[at + 2] ?? 0) << 8) | (input[at + 3] ?? 0), segment = input.subarray(at, at + 2 + length);
    if (length < 2 || at + 2 + length > input.length) return undefined;
    const body = segment.subarray(4);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== DHT && marker !== 0xc8 && marker !== 0xcc) {
      if ((marker !== SOF_BASELINE && marker !== SOF_EXTENDED) || frame !== undefined || body[0] !== 8) return undefined;
      const height = ((body[1] ?? 0) << 8) | (body[2] ?? 0), width = ((body[3] ?? 0) << 8) | (body[4] ?? 0), count = body[5] ?? 0;
      if (width === 0 || height === 0 || count === 0) return undefined;
      const components = Array.from({ length: count }, (_, i) => ({ id: body[6 + i * 3] ?? 0, h: (body[7 + i * 3] ?? 0) >> 4, v: (body[7 + i * 3] ?? 0) & 15 }));
      if (components.some(c => c.h < 1 || c.h > 4 || c.v < 1 || c.v > 4)) return undefined;
      frame = { width, height, components };
      pending.push({ marker, bytes: segment });
    } else if (marker === 0xc8 || marker === 0xcc) return undefined; // JPEG extensions, arithmetic conditioning
    else if (marker === DHT) {
      for (let p = 0; p < body.length;) {
        const tc = (body[p] ?? 0) >> 4, th = (body[p] ?? 0) & 15;
        if (tc > 1 || th > 3) return undefined;
        const bits = body.subarray(p + 1, p + 17), total = bits.reduce((sum, n) => sum + n, 0), key = (tc << 4) | th;
        if (bits.length !== 16 || p + 17 + total > body.length) return undefined;
        if (used.has(key)) return undefined; // a table redefined after a scan read it: keep the file
        const table = { bits: Uint8Array.from(bits), values: Uint8Array.from(body.subarray(p + 17, p + 17 + total)) };
        tables.set(key, table); decoders.set(key, decoderOf(table));
        p += 17 + total;
      }
    } else if (marker === DRI) {
      interval = ((body[0] ?? 0) << 8) | (body[1] ?? 0);
      pending.push({ marker, bytes: segment });
    } else if (marker === SOS) {
      if (frame === undefined) return undefined;
      const count = body[0] ?? 0, scan: ScanComponent[] = [];
      for (let i = 0; i < count; i++) {
        const id = body[1 + i * 2] ?? 0, selectors = body[2 + i * 2] ?? 0, component = frame.components.find(c => c.id === id);
        if (component === undefined) return undefined;
        scan.push({ component, dc: selectors >> 4, ac: selectors & 15 });
        used.add(selectors >> 4); used.add(0x10 | (selectors & 15));
      }
      const ss = body[1 + count * 2], se = body[2 + count * 2], a = body[3 + count * 2];
      if (ss !== 0 || se !== 63 || a !== 0 || count < 1 || count > 4) return undefined;
      const { tokens, end } = decodeScan(input, at + 2 + length, frame, scan, decoders, interval);
      scans.push({ header: { marker, bytes: segment }, tokens, before: pending === head ? [] : pending });
      pending = [];
      at = end;
      continue;
    } else pending.push({ marker, bytes: segment });
    at += 2 + length;
  }
}

function sameTokens(a: Tokens, b: Tokens): boolean {
  if (a.length !== b.length || a.restarts.length !== b.restarts.length || a.restarts.some((n, i) => n !== b.restarts[i])) return false;
  for (let i = 0; i < a.length; i++) if (a.symbol[i] !== b.symbol[i] || a.bits[i] !== b.bits[i] || a.extra[i] !== b.extra[i]) return false;
  return true;
}

/**
 * The same JPEG with optimal Huffman tables, or undefined: not a JPEG this handles, or not smaller. Every segment but the
 * Huffman tables stays byte for byte (metadata, quantisation, frame, scans' headers); one table segment goes before the
 * first scan. The result is decoded again and its symbols checked against the input's before it is returned.
 */
export function optimizeJpegHuffman(input: Uint8Array): Uint8Array | undefined {
  let parsed: Parsed | undefined;
  try { parsed = parse(input); } catch { return undefined; }
  if (parsed === undefined) return undefined;
  const frequencies = new Map<number, Uint32Array>();
  for (const { tokens } of parsed.scans) for (let i = 0; i < tokens.length; i++) {
    const id = tokens.table[i] ?? 0, key = id < 4 ? id : 0x10 | (id - 4);
    let counts = frequencies.get(key); if (counts === undefined) { counts = new Uint32Array(256); frequencies.set(key, counts); }
    counts[tokens.symbol[i] ?? 0] = (counts[tokens.symbol[i] ?? 0] ?? 0) + 1;
  }
  const optimal = new Map([...frequencies].map(([key, counts]) => [key, optimalTable(counts)] as const));
  const dht: number[] = [];
  for (const [key, table] of [...optimal].sort((a, b) => a[0] - b[0])) dht.push(key, ...table.bits, ...table.values);
  const codes = new Map([...optimal].map(([key, table]) => [key, codesOf(table)] as const));
  const parts: Uint8Array[] = [Uint8Array.of(0xff, SOI), ...parsed.head.map(segment => segment.bytes), Uint8Array.of(0xff, DHT, (dht.length + 2) >> 8, (dht.length + 2) & 255, ...dht)];
  for (const scan of parsed.scans) parts.push(...scan.before.map(segment => segment.bytes), scan.header.bytes, encodeScan(scan.tokens, codes));
  parts.push(parsed.tail);
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0; for (const part of parts) { output.set(part, at); at += part.length; }
  if (output.length >= input.length) return undefined;
  let again: Parsed | undefined;
  try { again = parse(output); } catch { return undefined; }
  if (again === undefined || again.scans.length !== parsed.scans.length || again.scans.some((scan, i) => !sameTokens(scan.tokens, parsed.scans[i]?.tokens as Tokens))) return undefined;
  return output;
}
