# Same pixels, fewer bytes

meta PLAY-IN-30S TP13 (D1, Jake: "Build it"; "we download fucking first, just download smarter/harder/faster with no
waste"). The shard build now packs each product's PNG, JPEG and plain GLB files smaller with the same pixels and meshes,
in `sameBytes.ts`, between the discovery and the product write.

- PNG: the pixel data is deflated again with the row filters that pack it smallest (`pngRepack.ts`, fflate). Every other
  chunk stays byte for byte, and the new IDAT unfilters to exactly the old rows before it is used.
- JPEG: Huffman tables built for the file's own symbols, as `jpegtran -optimize` does (`jpegHuffman.ts`). The scans are
  decoded to symbols and written again, and the output is re-decoded and compared token for token.
- GLB: lossless meshopt (`compressGlb`) when it gzips no larger, for a GLB with no image that is not compressed yet.
  A meshopt GLB declares more decoded bytes (its packed streams beside the plain buffer), so a GLB blob under a tile,
  far, near-placeholder or critical cost is left alone, and a product whose library budget cannot take the rest keeps
  its GLB blobs. GLB mounts carry no declared cost and always may.

Pure TypeScript and pinned Wasm, so every build host writes the same bytes; native jpegtran and oxipng were not on the
build hosts. A blob's name is its sha256, so each re-encoded blob takes its new name and every reference follows: the
source, the named files, the sections, server JSON, the cook mounts and any JSON that names it, which then takes its own
new name, to a fixed point. A content-named mount (its URL holds its hash) is renamed too. `assertNoRenamedBlobNames`
refuses a written product that still names a retired name, as AU21 does for audio. Results are memoised in the gen
cache under `same-bytes/1`; `WILDSHARD_SAME_BYTES=off` builds without the pass, to measure it.

On Pine the shard file drops 228.1 to 219.7 MB, but a phone's download only 0.06 MB and a desktop's 0.28 MB: the engine
cook already serves its own KTX2 in place of nearly every image, so the savings sit in the upload and the few files a
reader fetches as they are. Numbers are in the commit body. The zones need a re-upload to carry it: a release step for a
Sonnet lane (meta USAGE-WAVE-2 D1).
