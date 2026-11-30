# Mossgate fits the 40k phone line

> Written by: Claude (opus-zsl, 2026-11-29)

Meta ZONE-SIZE-LIMITS ZL3, J544 (Jake, 2026-11-29: *"Respect 40k: flatten the stones"*). After the J537 segments
(ZL1) the busiest fine tile, the hut's 0/3/3, was still 109,506 triangles against the format's 40k phone line, and the
whole template 418,181.

The cuts, largest first: stone blocks and roof shingles are plain boxes; moss caps keep 1 segment (radius 0.38) and
path slabs 2; tree crowns drop from icosahedron detail 6 to 4; mushroom caps, flower heads and their dots lose facets.
The busiest tile is now 35,958, the template 239,157, and no tile is over 40k. The hero, from the same camera, moves
by less than the eye can see: the roof's shingles read a little flatter (board: meta's ZL3 row).

Guard: `packages/sdk/test/template-phone-tiles.test.ts` builds the template and fails on any tile over 40,000 (red at
50,358 with moss caps at 3 segments). `check` still prints the draws line (204 over 150 in one view) and the tile
download lines; ZL8 lists them. Mossgate 0.1.25.
