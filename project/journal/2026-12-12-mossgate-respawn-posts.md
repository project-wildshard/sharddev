# Mossgate 0.1.29: the fights' respawn posts (HOST-AUDIT HA29, lane zones-small/mossgate)

Meta W3-DELETES "BC and MG". Format 0.111 deletes `combat.encounter-respawn` only once no live zone still
writes an encounter's `respawn`. Mossgate's three fights (Greyback, Gritmaw, the Barrow Warden) each wrote one. Now
`fightPosts` writes each fight's `world/waypoints` respawn post with `world.waypoint('<fight>.respawn', ...,
{ kind: 'respawn', encounter })`, and the rows drop `respawn`. The posts have the same ids, poses and order the sdk
used to derive from `respawn`, so the built `world/waypoints` file is byte-identical to 0.1.28's. The only product
change is the three `respawn` fields leaving `combat/encounters.json`.

This needs sdk 0.10.10 (format 0.111's headless list carries `world/waypoints`), so it lands after that release.
Landing uploads Mossgate to staging (mossgate-slot.yml). Production follows at the next engine release's placed-zone
flip.

Proof, on engine 765c22ae9 (the v0.1.143 cut). Products: live = 0.1.28 built on sdk 0.10.9 (a8bb8231), 0.1.29 built on
the 0.10.10 candidate. Each journey runs a 1200-tick walk, then each fight: stand in it until it kills the player,
watch them stand up, come back and win. Every body, every player (place, yaw, health) and the flags are compared every
tick at full precision, with every blow, death and flag change:

- one player, 6881 ticks: equal. A lone player's death in a data cell is the room's (checkpoint false), so they stand
  up at the start post, as on 0.1.28.
- two players, 7662 ticks: equal. A second player in the room makes each death the fight's (checkpoint true), so the
  fallen stands up at its fight's post, 0.002 m off it after settling, in all three fights.
- old saves: eight ticks across the walk, the deaths and the fights. Each 0.1.28 save restores exactly into 0.1.29 and
  stays equal to the end.
- negative control: with the post moved 2 m, the two-player journey differs at each of the three deaths.

Also in this change:

- A fresh hero. The API refuses a new version with the last version's card (J306). It was captured on engine
  0.1.143 (npm next 66270a55, its dev client), because 0.1.138's dev world refuses the fights without `respawn`.
  The view is the same yard. hero.json records the look from a build.
- The Mossgate product fixture (`test/fixtures/mossgateSource.ts`) now writes the scene's `world/waypoints`, as the
  build does. Without it, format 0.111 refuses the fights, since they no longer name `respawn`.
- `wildshard check` passes. `wildshard prepare` in phone WebKit on engine 0.1.143 enters in 6 s. The Mossgate tests
  (20 files) and the cli build test pass.
