# Scene tiles: welded and meshopt

meta ZONE-SIZE-LIMITS ZL9. A fresh template's `check` printed 20 tile-download-bytes lines because every scene tile was a
raw float GLB with three vertices a triangle (tile 0/4/6 was 3.0 MB for ten meshes). A fine tile's merge is now welded
(one vertex per exactly equal set of channels) and every scene tile ships meshopt-encoded when that is smaller. Both are
lossless, so the look cannot change; a same-camera board showed none. Welding a coarse tile made it heavier, so coarse
tiles are only encoded. Bytes lines went 20 to 12 and resident 15 to 13; the 37 view-draws lines need a pick (ZL10).
