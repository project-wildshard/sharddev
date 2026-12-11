# spawnGroupCamps keeps a row's return fade (lane w2-tail-pd)

HA15's camps port (`spawnGroupCamps`) wrote a spawn row's `respawn` and its `spread` and `away` onto the camp, but
dropped `respawnWhen.fade`: a camp couldn't say it. Driftwood's practice crab (45 s, 30 m away, 1.5 s fade) has stood
90 ticks early on its camp since r18. Format main now has `camps[].respawn.fade` (shard-format 7690984f, unreleased)
and engine main reads it, so the writer passes it on.

Checked on the real rows: `spawnGroupCamps` over Driftwood r16's spawn rows makes r20's eight camps and leaves r20's
thirteen rows, equal but for `fade: 1.5` on the practice camp. Driftwood takes it with the Wave 3 sdk, whose format
admits the field.

Before sdk 0.10.9 (still format 0.110): a camp with a fade fails 0.110's strict respawn ("Invalid key: Expected never
but received \"fade\""), so Driftwood would stop building on the patch. So the writer now asks the installed format
first: it probes `CampSchema` with a fade, once, and writes the fade only if the format takes it. On 0.110 the fade
stays behind, as on 0.10.8, so Driftwood's camps are r20's. On a format with 7690984f it comes along with no sdk edit.

Not changed: a row with `respawnWhen.night` still camps and loses its night return (a camp has no `night`). No
shipped group has one; a camp should refuse it or the format say it.
