# HOST-AUDIT HA9: an emitter follows a climate channel's field

Lane w3-generic (Wave 3), branch `plan/w3-sdk`, a scratch clone.

- A shard moving its eased page field onto a plain weather row's
  climate (one linear channel with `field`) hit two sdk refusals, one
  after the other. `lowerShard` refused the emitter that follows the
  field ("no world.field declares"); past that, the build's first
  parse (before `extend`) refused the climate's `field` because a
  scene shard can only declare state in `extend`, which runs after.
- Fix: an emitter may follow a field a `world.weather` climate
  channel writes; the emitter row is the same (it names the field).
  The first parse reads each climate field as declared, then drops it,
  so `extend` sees the shard as before; `withPageFields` declares the
  field for real, as world.field's are (from the first scene field id,
  rest as default, range as min/max), unless `extend` declared it.
  An `extend` that drops the channel an emitter follows is refused
  after it runs. A world.field and a channel on one field stay
  allowed: the format admits it and the engine lets the climate win
  (Codex review).
- Proof on Glowfen (scratch copy, sdk linked): switch off is
  byte-equal to the shard repo's own build; switch on builds and
  validates; the emitter rows in both page plans and the whole
  `state/state.json` are byte-equal to off. Only the `weather.fields`
  feature goes and `world/weather` gains the climate row. Engine
  `ClimateModel` against the eased-field step on the two products'
  rows: 6000 ticks, six lanterns then the lit flag, worst difference 0.
