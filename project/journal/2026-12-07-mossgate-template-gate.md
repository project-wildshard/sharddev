# Mossgate template gate (2026-12-07)

Three sharddev main reds in a row came from mossgate-slot: 3694f475
re-stamped the template's hero with no version bump, e18b84b3 bumped
to 0.1.27 without a new capture (the API refuses a hero unchanged
since the last version, J306), and 697a3606's capture left the look
unrecorded, so the next local build dirtied hero.json again.

`src/scripts/mossgate-template-gate.mjs` now runs in the pre-push: a
main push that changes `packages/sdk/src/shards/mossgate/` must bump
its version, carry new card images and record the look, or it is
refused with the step it lacks. Escape hatch:
ALLOW_MOSSGATE_UNSHIPPED=1.
