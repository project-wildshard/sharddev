# 2026-12-06: return projections ship no ABI-1 witness

WASM-HOST H13 option B (coordinator, 12-06): shards port once, with no
witness. compileReturnProjectionV2 returns {script, candidate, binary,
program}; program is {script, bytes:"", v2} and its script names the v2
module. The ABI-1 compile still runs as the source check but never ships.
Needs an engine that admits a v2 program with no witness (v0.1.124), so
it lands after sdk 0.9.18 is cut and ships in 0.9.19. Parity tests lend
a test-only witness (src/sharddev/test/returnWitness.ts) to 0.1.123.

Later the same day: main's ci went red on the dep guard (SI4, SP11),
which reads src/sharddev/test/returnWitness.ts as sdk source importing
the engine. The helper moved to packages/sdk/test/fixtures, which the
guard does not scan.

The 0.9.19 pins: every package moves to shard-format 0.87.1 and engine
0.1.124, the first engine that admits a witness-free return program.
Format 0.87 admits project return rows on the view side (H13 view
rows), so the inventory test now refuses an unknown side instead.
