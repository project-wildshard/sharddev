# The sdk re-exports readHeldSlots and the senses view (sdk-prep)

Two lanes left the sdk an export each. ha14/ha14-2: Nalati's four
headless fixtures (`nalati-{chapter-one,mounted-lance,polearm-contact,
qara}-run.ts`) read `held/slots.json` by name; with `arms` on the slots
come from `items.arms`, so they should read through the engine's
`readHeldSlots` (arms first, the file as fallback). ha20-2: Nalati's
`stealth-journey` imports `worldSenses.ts` by the engine package's path
because the sdk exports no senses view.

Two SHARD-COMPAT SI6 facades beside nativeAssembly's:
`internal/engine/game/shardfile/armsSlots` and `.../worldSenses`. Each
needs an engine that exports the module, which engine `plan/sdk-prep`
adds. So they land in the commit that moves the sdk's engine pin to a
release carrying it, as openArenaBrain did in da4a1c99: on engine
0.1.149 the commit lane's gate copy refuses them (public-index, and
typecheck cannot resolve the path). Lane sdk-prep left them as a patch
for that commit, not a commit of their own.

`shard-test-facades.test.ts` was red first (no export), then green with
the sdk's engine linked to engine plan/sdk-prep. SHARDDEV.md got its
twelve rows by hand: a full `pnpm docs` against a newer engine pulls in
that engine's unrelated drift, which the pin bump's own regen covers.
