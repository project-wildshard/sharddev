import sharp from 'sharp';
import { expect, test } from 'vitest';
import { bakeGlyphAtlas } from '../src/sharddev/bake/glyphAtlas';

// HOST-AUDIT HA28 (lane w2-generic): glyphs in the engine's `currentColor` style baked into one atlas at one colour
const SQUARE = '<svg viewBox="0 0 64 64" fill="currentColor" stroke="none"><rect x="16" y="16" width="32" height="32"/></svg>';
const RING = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="20" stroke-width="6"/></svg>';

async function pixel(png: Uint8Array, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return [...data.subarray(at, at + info.channels)];
}

test('glyphs bake row by row at one colour, transparent around them', async () => {
  const atlas = await bakeGlyphAtlas({ glyphs: { square: SQUARE, ring: RING, dot: SQUARE }, size: 32, colour: '#8fe3ff' });
  expect(atlas.cells).toEqual({ square: [0, 0], ring: [1, 0], dot: [0, 1] });
  expect([atlas.width, atlas.height, atlas.size]).toEqual([64, 64, 32]);
  expect(await pixel(atlas.png, 16, 16)).toEqual([0x8f, 0xe3, 0xff, 255]); // the square's middle
  expect(await pixel(atlas.png, 1, 1)).toEqual([0, 0, 0, 0]); // outside it
  expect(await pixel(atlas.png, 32 + 16, 16)).toEqual([0, 0, 0, 0]); // the ring's hole
  expect((await pixel(atlas.png, 32 + 16, 6))[3]).toBeGreaterThan(200); // on the ring's stroke
  expect(await pixel(atlas.png, 16, 32 + 16)).toEqual([0x8f, 0xe3, 0xff, 255]);
});

test('a bake is byte-stable and its cells are the glyph rasterized alone', async () => {
  const one = await bakeGlyphAtlas({ glyphs: { ring: RING }, size: 48, colour: '#ffffff', columns: 4 });
  const two = await bakeGlyphAtlas({ glyphs: { ring: RING }, size: 48, colour: '#ffffff', columns: 4 });
  expect(one.png).toEqual(two.png);
  const alone = await sharp(Buffer.from(RING.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"').replaceAll('currentColor', '#ffffff'))).raw().toBuffer();
  expect(new Uint8Array(await sharp(one.png).raw().toBuffer())).toEqual(new Uint8Array(alone));
});

test('a bake refuses what no atlas row admits', async () => {
  await expect(bakeGlyphAtlas({ glyphs: {}, size: 32, colour: '#ffffff' })).rejects.toThrow('1 to 1024');
  await expect(bakeGlyphAtlas({ glyphs: { Bad: SQUARE }, size: 32, colour: '#ffffff' })).rejects.toThrow('Invalid glyph atlas cell');
  await expect(bakeGlyphAtlas({ glyphs: { a: SQUARE }, size: 600, colour: '#ffffff' })).rejects.toThrow('512');
  await expect(bakeGlyphAtlas({ glyphs: { a: SQUARE }, size: 32, colour: 'red' })).rejects.toThrow('#rrggbb');
});
