# lowerMaterialGraphs leaves a lowered entry inline (sdk-prep, for ha7-3)

Format 0.118 (ha7-3) lets a `look.materials` graph entry carry
`lowering`: a colour function lowered inline, read by the engine from
the entry itself. D74's `lowerMaterialGraphs` filed every inline graph
as a content-addressed file and rewrote the entry to `{ family, file }`,
which dropped `lowering`. Nalati's `parseLowered` held such entries out
of the pinned sdk's lowering to dodge that.

The skip is one test on the raw declaration (`'lowering' in entry`), so
it needs no 0.118 schema and passes on 0.116 too. The new test in
`materialGraphFiles.test.ts` was red first (the entry came back filed).
Once an sdk on 0.118 carries it, Nalati's `parseLowered` hold-out can go.
For the next sdk; f114 cuts it.
