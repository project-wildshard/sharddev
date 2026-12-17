# The sdk drops the stealth law facade (sdk-prep, for ha20-2's delete)

`internal/engine/game/stealth/stealthLaw` re-exported the engine's old
stealth law for one reader: Nalati's old `stealth-journey`. ha20-2
re-pinned the journey onto the room's senses (Nalati d7e9c59), and the
engine deletes the law in ha20-2's delete cut (engine 5c1385671), once
Nalati runs with `stealth` on in production. The facade goes in that
same cut: kept, it would re-export a path the engine no longer has.

Held, not applied (branch `plan/sdk-prep-delete`). The delete gate
(`sdk-exports.mjs check`) refuses it until a usage census under a day
old shows no shard repo importing it: today `export-usage.json` names
shard-nalati. f114 refreshes the census after Nalati's d7e9c59 is on
its main, then cuts this with the engine delete.

Rebuilt 2026-12-17 by f114 on main fd063f0c (sdk 0.10.17): the old
commit 319512b4 conflicted where main added rows beside the
stealthLaw lines and bumped counts, so main's files were kept and the
three stealthLaw rows dropped by hand, then `pnpm docs` and
`scripts/export-tiers.mjs` re-ran. Nalati's main no longer imports the
facade (only an old journal names it). The census refresh is still
due at landing, after the round-2 uploads, so it reads the zones' final
mains.
