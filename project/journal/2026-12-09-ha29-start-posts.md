# HA29 S step: every build writes the start post

HOST-AUDIT HA29 (G26 with G21), lane ha-sdk. Format 0.91.0 gave `world/waypoints` (respawn, checkpoint and travel
posts) and a repair, `ha29-spawn-posts`, that writes them from `world/spawn` and the encounters' `respawn`. The format
says `world/spawn` cannot be deprecated "until the SDK writes the start post instead". This is that.

- `@wildshard/sdk/places` (rows tier): `startPost`, `startPosts` and `withStartPosts`, plus the author types for the
  new sections (`AuthorWaypoints`, `AuthorPlaceTags`, the water swell, driver and fall).
- `buildProject` adds `world/waypoints` to the product's platform sections from the final shard's spawn and encounters,
  unless the shard already wrote its own. The posts are exactly the repair's (the test runs the format's own step on the
  same input and compares): id `start`, the yaw folded into one turn, `<encounter>.respawn` for each encounter, an
  encounter post the format refuses left behind alone.
- `world/spawn` and the encounter `respawn` stay until HA29's D step, so engine 0.1.129 (which reads neither posts nor
  the section) and 0.1.130 (posts first, spawn as fallback) put players in the same place.

So every shard that rebuilds on this sdk carries posts with no code change of its own; a shard with checkpoints or
travel posts writes the whole section itself (start included), and the build leaves it alone.
