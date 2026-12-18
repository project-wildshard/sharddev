# nuke-tail-pastel: Pastel Plain out of the sdk

Lane nuke-tail (sub-lane pastel), 2026-12-17. Jake approved deleting the
Pastel Plain sample shard, the job nuke-rest left open: ten tests read it
as the one sdk shard in the manifest.json layout, which eight shard repos
still use.

What moved: the four files those tests read went to one fixture,
`packages/sdk/test/fixtures/manifest-layout/src/shards/pastel-plain/`:
`manifest.json`, `data/items.json`, `data/budgets.json` (the manifest's
budgets binding) and `data/map.json` (its inputs emptied: they named sdk
files relative to the old folder). It keeps the `src/shards/<slug>/`
shape because `authoredManifestSource` and `shardSource` take a repo root.
Combat source, new-shard friction, manifest images, client-runtime
declaration, the discovery and composition producers, build-shards' map
input refusal and the ci21 source-layout case read it now.

What runs on the starter alone: Ring 2's determinism bake, the cooked
template play proof (its family is now `['mossgate']`), the owned walk
(which no longer needs a build:shards product; `out` may be absent) and
the CI21 grid re-entry, whose owner row is now the starter's build. In
ci.yml that step moved after "Build the starter". It passes both cases
locally, the generic data-module one too.

Retired, with why:
- build-shards-no-public's whole-build case (a generated-map shard
  writes out/<slug> and no public/). It needed a complete manifest-layout
  shard with a painter map; Pastel Plain was the last one, and the
  starter is scene source that build-shards skips.
- ci21 map-source-inputs' "%s map names exactly the SDK files its
  generators reach": no sdk shard's map names inputs any more. The
  ci21-source lint learned `retiredOriginalTests` (title plus reason) so
  the manifest records it instead of losing it.
- generation-ground-map's Pastel pixel case (that file is lift-pending,
  so it did not run anyway).

Debt and config: Pastel's rows left the closed-shard and no-hand-graph
lint options, generated-import and tile-bake debt, the sdk's `files`
list and .gitignore. The GUIDE sentence that named its door script as the
numeric-script example went: no other sdk shard writes one.

## Fix forward: the products job (main red at 3697f0ee)

The products job's package and template-play proofs read `out/`, which
only Pastel Plain filled, and package-products asserted the checkout
declares a product. Both now take the starter from `WS_STARTER_OUT`
(the job builds it already) and treat a missing `out/` as no declared
product. Ran both locally against a fresh starter build: green.
