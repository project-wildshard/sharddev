# The generation cache keys on WS_HA_PORTS (ha17-7)

ha17-6 hit it: Nalati's off build after an on build reused the on
build's generated files (the admission module in `actors/sheep.json`)
and the room refused it. A step's key held the program, recipe,
compiler, inputs and node, but not the environment the generators read,
and every shard's `haPorts.ts` reads `WS_HA_PORTS` while it builds.

The key now carries `GENERATION_ENVIRONMENT` (just `WS_HA_PORTS` today;
a surveyed grep of every shard's generators found no other build-time
env read). Unset and empty are different keys: one extra miss, never a
wrong hit. I chose a named list over recording `process.env` reads: a
spread of the environment for a child process reads every variable,
so a recorder would key on PATH and PWD and no two worktrees would
share. Every existing entry misses once after this lands.

Test `generation-env-key.test.ts` was red first (the off build read
`mounts`). For the next sdk; f114 cuts it.
