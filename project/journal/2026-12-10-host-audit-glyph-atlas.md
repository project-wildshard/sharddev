# HOST-AUDIT HA28: a glyph atlas bake (lane w2-generic)

Branch `plan/w2-sdk-atlas`. Driftwood's item icons name eleven
glyphs the engine draws (meat, claw, shell, coconut, hide, coin, tusk,
sword, whetstone, chart, cape), deprecated as `items.icon-names`; the
target is an `icons` atlas row and each icon renamed `<atlas>:<cell>`.
The generic piece is `@wildshard/sdk/bake/glyphAtlas`: give it glyph
SVGs in the engine's `currentColor` style (`icon(id)` from
`@wildshard/engine/ui/icons`), a cell size and the HUD colour at rest;
it paints, rasterizes (sharp) and lays the cells row by row, and gives
the PNG and the row's `size` and `cells`.

The first cut composited cells and lost a few edge bytes to
premultiplied alpha (38 in the meat cell). Each cell is now its glyph
rasterized alone, copied in byte for byte. Dev's test bakes the eleven
engine glyphs and finds every cell equal to the glyph drawn alone.
Still the zone's: shipping the image as an admitted file, renaming the
icons, and the page proof (the GEAR tab at rest, pixel-equal; a tinted
state is not, through an image).
