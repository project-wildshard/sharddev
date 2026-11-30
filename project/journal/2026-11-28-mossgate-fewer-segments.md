# Mossgate keeps its look with fewer segments

> Written by: Claude (opus-moss, landed by opus-zsl on 11-29)

Meta J537, QA 11-25 row 30, landed as meta ZONE-SIZE-LIMITS ZL1. A fresh `wildshard new` printed five "over phone"
tile lines, the hut tile at 357,762 triangles against 40k. The weight was the kit's rounded boxes: a stone block at 3
segments is 588 triangles, a moss cap at 7 is 2,700, a roof shingle at 2 is 300. Jake picked board version B: block 1,
cap 3, shingle 1, which looks the same from the hut camera (under 1% of pixels move past 8 levels, the roof close-up
under 3%). Segments 0 would make the shingles slabs.

The busiest fine tile is now 109,506 triangles. The first cut also raised the phone line to 120k; J544 (11-29) keeps it
at 40k instead ("Respect 40k: flatten the stones"), so that part is dropped here, and the tile test
(`template-phone-tiles.test.ts`) lands with ZL3, once the flat stones and further cuts fit 40k.

Mossgate is the template, so it moves to 0.1.24 with a fresh hero, and the mossgate-slot workflow publishes it to staging.
