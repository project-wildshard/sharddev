# A fresh template prints no budget line

meta ZONE-SIZE-LIMITS ZL27, ZL32 and ZL11 (Jake, 2026-11-26: "we dont want check to print shit, if theres a limit it
should either be raised or respected"; J551, J556, J558).

- ZL27: a texture used by more than one fine tile moves into the library (`shareTileTextures`), so a tile's download
  counts it once instead of in every tile that draws it.
- ZL32: a tile's `merged` row names each key's vertices, so the format counts a small merge once a 500 m cell, as
  the engine draws it (engine e3bb34eeb), and a large one once a 250 m block.
- ZL11: `template-check-quiet.test.ts` builds Mossgate, which `wildshard new` copies, and expects no performance
  issue, no memory warning and no budget row over its line. A line printed there is a limit to raise or respect.
