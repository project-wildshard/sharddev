import sharp from 'sharp';
import { expect, test } from 'vitest';
import { bakeGlyphAtlas } from '@wildshard/sdk/bake/glyphAtlas';
import { icon } from '@wildshard/engine/ui/icons';
import { installKitIcons } from '@wildshard/engine/game/icons';

// HOST-AUDIT HA28 (Z-DRIFTWOOD, lane w2-generic): Driftwood's eleven item glyphs, baked from the glyphs the engine draws
// today, each cell the engine's own glyph rasterized alone at the same colour. The page proof (the GEAR tab at rest,
// pixel-equal) is the zone's.
const DRIFTWOOD = ['meat', 'claw', 'shell', 'coconut', 'hide', 'coin', 'tusk', 'sword', 'whetstone', 'chart', 'cape'] as const;
const SIZE = 64, COLOUR = '#e8f4ff';

test("the engine's own glyphs bake into one atlas, each cell the glyph drawn alone", async () => {
  installKitIcons();
  const glyphs = Object.fromEntries(DRIFTWOOD.map(name => [name, icon(name as never)]));
  for (const name of DRIFTWOOD) expect(glyphs[name]?.length ?? 0, name).toBeGreaterThan(120); // a drawn glyph, not the empty one
  const atlas = await bakeGlyphAtlas({ glyphs, size: SIZE, colour: COLOUR });
  expect(Object.keys(atlas.cells)).toEqual([...DRIFTWOOD]);
  const { data, info } = await sharp(atlas.png).raw().toBuffer({ resolveWithObject: true });
  for (const name of DRIFTWOOD) {
    const [column, row] = atlas.cells[name] ?? [0, 0];
    const alone = await sharp(Buffer.from((glyphs[name] ?? '').replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${String(SIZE)}" height="${String(SIZE)}"`).replaceAll('currentColor', COLOUR))).raw().toBuffer();
    let differ = 0;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE * 4; x++) if (data[((row * SIZE + y) * info.width + column * SIZE) * 4 + x] !== alone[y * SIZE * 4 + x]) differ++;
    expect(differ, name).toBe(0);
  }
});
