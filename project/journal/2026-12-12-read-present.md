# Read.present: ask before reading a field (HA18, king-full-5)

The Golden King's brain folds into Nalati's admission projection (the
eight-module cap guards the per-level instance budget, so a ninth module
is out). Both callers send `begin`: admission with no fields, the King
with his frame, and reading an absent field traps. The core already had
`fieldPresent`; the generated `Read` now has `present(actor, id)` so a
shared module can tell its callers apart.

It rides on the end of the `Read.field` line on purpose. A first try
put it on its own line, and every `assert` after it moved down a line,
which moved the abort line numbers baked into the module: the stable
bytes test caught it. On one line nothing after it moves, and a module
that never calls it compiles to the same bytes (tested). Held for the
next sdk release, bundled; not published.
