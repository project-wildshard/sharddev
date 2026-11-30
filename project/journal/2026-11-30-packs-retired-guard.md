# 2026-11-30 A guard for the retiring packs bucket

Meta RETIRE-PACKS-BUCKET RP1 (J555). `wildshard-packs` retires: every reader and writer moves to `wildshard-cooked`
(`cooked.wildshard.io`) and the bucket is deleted. sharddev names none of it today, so its list starts empty.
`src/test/packs-retired.test.mjs` (in `test:kit`) greps every tracked file (not `project/` history, not the ask records)
for the bucket name, `packs.wildshard.io`, `R2_PACKS` and `R2_BUCKET_PACKS`, and holds each hit to
`src/test/packs-retired.allow.json` at its line count. The same guard is in engine, api-server and shard-format.
