# Same bytes resizes rows that name a blob plainly

> Written by: Claude (opus-wasm-ports), 2026-12-06.

- `wildshard prepare` of Nalati `069cf8b` refused "Binary source byte count
  differs: models/painted/horse-wild.far.glb". Nalati declares its two far
  models under plain names, and its rows name them that way with their
  bytes (19940 and 26384).
- The same-bytes pass re-encoded both GLBs smaller (to 16464 and 21668), but
  it resized only rows a hash rename reached. These rows kept the old size,
  and the page refused the new bytes. Every Nalati build since the 12-01
  resize fix carried the mismatch; it was not new in 0.9.19.
- Now a re-encoded blob declared under a name with no hash in it is resized
  by that name too, and every JSON text is checked, renamed or not.
- Guard: `packages/sdk/test/same-bytes-names.test.ts` (fails without the
  fix).

## 0.9.20 still refused in Nalati CI (opus-wasm-core, 2026-12-06)

- Nalati main `f2068fe` on sdk 0.9.20 went red with the same card in
  `cook-play.test.mjs`. In a real build the pass gets the declared rows
  without names: the names are in the output's `namedFiles`. So the plain
  name never went into the resize map, and the rows kept 19940 bytes
  against a 16464-byte file.
- Now the plain name comes from the declared row or the named output file.
  A local Nalati build declares 16464, and `wildshard prepare` enters the
  phone page (it refused before the fix).
- Guard: the new `namedFiles` case in
  `packages/sdk/test/same-bytes-names.test.ts` (fails without the fix).
