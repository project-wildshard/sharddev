# A hand-written shard file's hero is in its pack

HOST-AUDIT, lane ha-sdk. shard-stranger is a hand-written shard file: `src/` is the pack, with no `shard.config.ts`.
The GUIDE says that shape still checks and uploads, and it does. But its 0.0.3 upload hit `hero-unchanged`, and every
pointer the sdk gave was wrong for it. The refusal said "run wildshard hero". `hero` then said `hero-no-source` ("has
neither a card nor a shard.config.ts; run it from the shard project root"), and `dev` refuses to serve the source at
all. Nothing was wrong with the repo. Its hero is three pack images plus the card that names them, and only the thing
that writes the pack can change them (the stranger's `fixtures.mjs compose ... "edition N"`).

So both lines now say that. `hero` on a hand-written source refuses (still `hero-no-source`) and names the pack's
`ui/images/hero-*` images. Upload's `hero-unchanged` for one says to write new hero images into the pack, not to run
hero. GUIDE's hero-unchanged entry says the same. Test: `upload-curated.test.ts`, a hand-written project.

I considered treating a hand-written hero as curated, so it could stay the same across versions. I didn't: that would
quietly drop the rule that a new version shows a new card. The stranger already has its edition stamp for this.

## Released

sdk 0.10.6 (tag f680fdc7, merged back as f62cb25c) carries only this. Engine and format pins are unchanged (engine
0.1.134, format 0.101.0). All six packages are on npm. No shard repo needs it to upload, so none moved. The next sdk
release is the one that pins v0.1.135.
