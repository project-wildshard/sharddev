import sharp from 'sharp';

/**
 * HOST-AUDIT HA28 (Z-OTHERS, lane w2-generic): bake glyphs into one icon atlas image, for a shard whose item icons name
 * place-specific glyphs (a cape, a coconut, sea glass) the engine draws today. Each glyph is an SVG in the engine's
 * `currentColor` style (`@wildshard/engine/ui/icons`' `icon(id)`); the bake paints it at one colour (the HUD's at rest),
 * rasterizes it into a square cell and lays the cells out row by row. The result is the image bytes (PNG) and the
 * `icons` atlas row's `size` and `cells`; the shard ships the image as an admitted file and names its hash as the row's
 * `image`, and each icon becomes `<atlas>:<cell>`. A tinted state (dim, selected) is not pixel-equal through an image:
 * the bake is the glyph at rest.
 */

/** What to bake: cell name to glyph SVG, the cell's pixel size, the paint colour and how many cells a row holds. */
export interface GlyphAtlasInput {
  readonly glyphs: Readonly<Record<string, string>>;
  readonly size: number;
  readonly colour: string;
  readonly columns?: number;
}

/** The baked atlas: its PNG bytes, pixel size, and each cell's column and row (the `icons` row's `cells`). */
export interface GlyphAtlas {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly size: number;
  readonly cells: Readonly<Record<string, readonly [number, number]>>;
}

const CELL = /^[a-z][a-z0-9-]*$/u;
const COLOUR = /^#[0-9a-f]{6}$/iu;

/** A glyph at one colour: every `currentColor` paint becomes `colour`, and the root draws at the cell's pixel size. */
function painted(svg: string, colour: string, size: number): string {
  const head = svg.slice(0, svg.indexOf('>'));
  if (/\s(?:width|height)=/u.test(head)) throw new Error('A glyph names no size of its own');
  const ns = /\sxmlns=/u.test(head) ? '' : ' xmlns="http://www.w3.org/2000/svg"';
  return svg.replace(/^<svg\b/u, `<svg${ns} width="${String(size)}" height="${String(size)}"`).replaceAll('currentColor', colour);
}

/** Bake `glyphs` into one atlas, cells in the order given. */
export async function bakeGlyphAtlas(input: GlyphAtlasInput): Promise<GlyphAtlas> {
  const names = Object.keys(input.glyphs), { size, colour } = input;
  if (names.length === 0 || names.length > 1024) throw new Error('A glyph atlas bakes 1 to 1024 glyphs');
  if (!Number.isInteger(size) || size < 1 || size > 512) throw new Error('A glyph atlas cell is 1 to 512 pixels');
  if (!COLOUR.test(colour)) throw new Error('A glyph atlas colour is #rrggbb');
  for (const name of names) if (!CELL.test(name)) throw new Error(`Invalid glyph atlas cell: ${name}`);
  const columns = Math.min(input.columns ?? Math.ceil(Math.sqrt(names.length)), names.length, 64);
  const rows = Math.ceil(names.length / columns);
  if (rows > 64) throw new Error('A glyph atlas holds at most 64 rows');
  const cells: Record<string, readonly [number, number]> = {};
  const width = columns * size, height = rows * size, pixels = new Uint8Array(width * height * 4);
  // each cell is its glyph rasterized alone, copied in byte for byte (no compositing, so no edge is resampled)
  await Promise.all(names.map(async (name, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    cells[name] = [column, row];
    const svg = input.glyphs[name] ?? '';
    if (!svg.startsWith('<svg')) throw new Error(`Glyph ${name} is no SVG`);
    const cell = await sharp(Buffer.from(painted(svg, colour, size))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (cell.info.width !== size || cell.info.height !== size || cell.info.channels !== 4) throw new Error(`Glyph ${name} did not draw at ${String(size)} pixels`);
    for (let y = 0; y < size; y++) pixels.set(cell.data.subarray(y * size * 4, (y + 1) * size * 4), ((row * size + y) * width + column * size) * 4);
  }));
  const png = await sharp(pixels, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  return { png: new Uint8Array(png), width, height, size, cells };
}
