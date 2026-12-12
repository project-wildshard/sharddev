# A new project's scene writes the fights' respawn posts (main red from 64ea1d76)

64ea1d76 (HOST-AUDIT HA29, Mossgate 0.1.29) moved each fight's respawn from the encounter's `respawn` to a
`world/waypoints` respawn post. `fights.ts` dropped `respawn` from the rows and gained `fightPosts(world)`, and
Mossgate's own `generators/shard.ts` calls it. A new project (`wildshard new`, `writeReferenceProject`) copies those
generators but writes its own `generators/shard.ts`, and that copy kept the old scene. So every new project built
encounters with no `respawn` and no post, and the shardfile's respawn rule (format `wholeProductRespawnRules`, since
0.110) refused them: "encounter mossgate.greyback names no respawn: a world/waypoints respawn post names it".
ring-2-author went red on main (run 49005636996: new-reference, outside-browser), and so did `dev-signal` in the full
suite.

The fix leaves the rule as it is: the new project's scene calls `fightPosts(world)` after the beats, as Mossgate's does.
`newProject-shardfile.test.ts` now checks that the new project's scene calls the same builders as Mossgate's scene.
It went red (missing `fightPosts`), then green with the fix. That means a later builder added to Mossgate's scene
can't silently miss new projects again.
