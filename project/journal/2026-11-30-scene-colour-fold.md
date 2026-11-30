# Props that differ only in colour share one material

meta ZONE-SIZE-LIMITS ZL30 and ZL29 (J551: the engine draws a material once). Mossgate's near view had 80 distinct
materials, most of them the same opaque standard look in a different colour, so the engine's per-material merge (AP8)
still issued one call per colour. `foldedLook` keys an opaque, untextured standard material without its colour; the draw
loop multiplies the colour into the vertex colours (look entries already carry `vertexColours: true`) and registers one
`look.<hash>` entry. Alpha-tested and transparent materials keep their own entry.

Each fine tile also writes `merged` (format `mergedWithinTile`): the merge keys it draws, their draws, and their shadow
casts, so a view counts a merged key once a 250 m block. It writes the row only when the installed format knows it.
Measured with the engine's shadow fold: Mossgate's hollow centre went from 789 to 548 calls on desktop, 424 to 277 on a
phone, same frame.
