# Packed images take their tile rows down with them

> Written by: Claude (lane opus-dev-tools, meta DEV-TOOLS DT3b)

Open plots went red on the 0.9.13 bump (ci 47053757801): the tile
bake refused frostline-peaks and others on tiles nobody had touched,
some against a limit of 0. Coming from 0.9.1, the new thing in the path
was the same-bytes pass (0.9.9), which packs each PNG smaller.

The pass gave the packed image's file row its new size, but left two
numbers on the old bytes: the image row's decoded bytes (the format
charges an image four times its file size) and every tile row's
declared ceiling, which is the sum of its closure's rows. The engine's
tile census moves a tile's ceiling by each closure file's cooked KTX2
cost against that file's row, so it charged the old PNG's bytes on top
of the cooked ones: +477 KB download and +1.9 MB resident on a tile
holding frostline's 1.78 MB ice PNG, enough to cross the L0 cap.

Now an image the pass packs declares what its new bytes measure, and
every tile and far row whose closure (outside the library) holds it
drops by the same amount. The ceilings stay above their closures, as
the format requires. Frostline's census on the fixed build matches the
0.9.1 build to the byte; all 18 open plots build with no refusal.

Guard: test/same-bytes-tiles.test.ts builds a tile around a PNG, packs
it, and checks the census charges the tile the same as before.
