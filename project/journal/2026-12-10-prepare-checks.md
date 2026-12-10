# prepare-checks: check now catches what the client's prepare refused (lane prepare-checks)

Two Wave 1 uploads passed every sim proof and `wildshard check`, then failed the client prepare: Pine's hare named
`skeleton: 'quadruped'` over a rig with no `neck1` ("Missing quadruped pose joint"), and Driftwood's fish stage drew a
geometry build name (`reef-fish`) that no fixed draw declares ("Undeclared fixed draw").

Both rules live in the engine's client code (`QuadrupedRigPose`, `fixedDraws().handle`), which is not importable
headless (three, the renderer), so the sdk writes each once, in `packages/sdk/src/sharddev/prepareChecks.ts`, over the
built product, reading the joint list from format's own `CREATURE_SKELETONS` contract rather than a second copy:

- `creature-rig-joints`: a body naming `quadruped` needs the contract's bones in its skin rig (every skin variant).
  Ears and belly stay optional: the client binds a `quadruped` body as `kit.quadruped` (`clientSkins.ts`), the
  engine's canonical-kit case. My first cut required them and flagged Pine's King and Stranger's fixtures, which prepare
  fine, so I read the call site before trusting the pose class alone.
- `undeclared-fixed-draw`: every slot a `world.assembly` stage reads (ambient-flock, drawn-models, rope-deck, site life,
  streamed-cover) must be a declared slot: a `models/*` draws row, or a JSON file of fixed-draw rows (Nalati declares its
  trophies in one; the first cut missed those).

Run over every shard's built `out/` here: only Pine's stale pre-fix hare flags; the rest are clean. Driftwood's `out/`
predates the sdk's format contract and would not load, so its stage path rests on the unit tests. Wired into the
validate step; refusal rules and GUIDE.md anchors added. Not covered: a view program naming draws (its rows carry no
slots; views move a stage's draw by stage id).
