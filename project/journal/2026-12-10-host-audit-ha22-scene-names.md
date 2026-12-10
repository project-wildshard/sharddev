# HOST-AUDIT HA22: a scene under any id (lane w2-generic)

Branch `plan/w2-sdk-generic`, held for format 0.110 (format
`plan/w2-format-generic`). Format's registered file family gains
`scenes/<id>.json` (a world scene) and `directors/<id>.json` (a
director) beside the fixed names, so a zone can name a scene or a
director by its own id. Three sdk tests held that two scene names stay
unregistered: `scenes/new-private.json` and the withdrawn 62 weld
`scenes/cabins-phone-shadow-false.json`. Under the pattern both are
world scenes, never welds; no product carries either. The tests now
say so, and still hold the nested living envelopes unregistered.
Proved with the format branch linked: the three files, 66 tests, and
dev's platform-file-families test (5). On the 0.109 pin the new
assertions fail, as they should: the pin bump to 0.110 brings them.

The first cut asserted the world-scene contract and the push gate,
on the 0.109 pin, refused it. The sdk tests now only drop the two
names from their "unregistered" lists (format's own test asserts the
pattern), so the branch passes on the pin and on the format branch
alike (65 tests each way) and can land before 0.110.
