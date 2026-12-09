# HOST-AUDIT S step: a scene shard writes the generic rows

Lane ha-sdk. Format 0.90 and 0.91 took four generic features (HA6 `world/days`, HA8 `world/tags`, HA10 water swell,
driver and falls, HA29 `world/waypoints`), engine main reads all four, and raw-generator shards (the old zones) can
already write them as plain rows or platform sections. The scene API (`defineShard`'s `world`) could not. Now it can,
each as one generic call, no zone words:

- `world.days(row)`: the one clock and sky, into `rows.days`. Once.
- `world.waypoint(id, node, { kind, radius?, network?, unlock?, encounter?, label? })`: respawn, checkpoint and travel
  posts at a node's position and heading. When a scene declares any, the section is the build's start post (from the
  spawn, plus the encounters' respawn posts, the same as `@wildshard/sdk/places`) and then these; `start` is refused as
  an id (it is `world.spawn`'s). With none, the build writes the start post alone (previous commit).
- `world.tags({ id: meaning })`, `world.place`, `world.volume` (box turned with its node, sphere, cylinder) and
  `world.link`: the `world/tags` section; `world.part(name, build, { tags })` tags the part's collider row. A tag used
  with no `world.tags` is refused at its line; an undeclared one by the format at the shard file.
- `new Water(shape, { id?, swell?, driver? })` and `world.falls(id, lip, foot, { width, speed, feeds? })`: a body's
  own id (so a fall can feed it), its swell and its level driver, and the falls.

One wrinkle: the format reads row tags against `world/tags`, and `parseShardfile` without sections has none, so a
tagged collider was refused inside the scene back end. The back end now parses with the scene's own `world/tags` (only
when it declares tags, so an untagged scene parses exactly as before).

GUIDE.md's scene table has the four rows. The generated API pages were stale against the 0.91 pins; regenerated.
