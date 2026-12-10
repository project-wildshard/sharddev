# 2026-12-10: format 0.109 and the camp glue (sdk 0.10.7, HOST-AUDIT Wave 1)

> Written by: Claude (w1-engine, formerly ha-pin). State: held on plan/w1-sdk until engine v0.1.136 is cut.

Wave 1 cuts one sdk, 0.10.7, on engine v0.1.136 and format 0.109.0. Every package's format pin moves from 0.101.0 to
0.109.0. `@wildshard/build` bundles its format, and a 0.101 bundle refuses a 0.109 shard's registered JSON (w1-pine
hit this). Format 0.102 to 0.109 only add rows, so the sdk typechecks unchanged apart from the decision glue.

The glue tables are `Record`s over format's ids, so 0.106's three new ids had to be added:

- `Read.weatherChannel(channel)`: read 31. The channel is its index in format's `WEATHER_CHANNELS` (overcast, rain,
  wet, wind, fog), and the value is 0 to 1.
- `Do.campGoal(camp, x, z, r)`: command 29. Every body of the camp wanders to the goal; r 0 lets it go.
- `Do.campCentre(camp, x, z)`: command 30. It moves the camp's group centre.

The camp handle is its `Spawn` alias, which the binding map already appends (`campsAfter`, 0.101). These names are the
ones Pine's shelter port (`shelterRain.as`) already calls. The new test compiles a camp row on ABI 2 and admits its
contract.

The other new rows (keepAway, harvestTime, view sounds, draws and attributes, flock tints, day-row sky fields) are plain
data that ports author as rows; the schema admits them and no sdk writer reshapes them, so nothing else changes.

The engine pins (sdk and dev) move from 0.1.134 to 0.1.137, the release that carries engine's 0.109 pin and its camp
handle numbering (v0.1.136 was a fix-only cut). It is the final version, not its prerelease, as dev fetches engine's client
from the GitHub release at the pin.

## Camp bodies keep their handles

Codex, reviewing engine's pin, found that the room and the sdk number decision handles over different rosters. In
Driftwood's camps build 34 handles differed. Both sides now number the shard's own rows plus the bodies its camps with
points always stand (format `campBodyRows`, each point's id kept), passed as extra actors to `buildDecisionRegistries`
in `projectDecisions` and `compileDeclaredDecisionScripts`. A port that moves rows onto camps keeps the handles its old
build compiled. Engine's half is on plan/w1-engine (`decisions.ts`).

w1-pine's patch replaces the inline version with `campDecisionRegistries` (sdk export), used by projectDecisions,
compileDeclaredDecisionScripts and dev's diskScriptScenario. Its test pins the room's numbers (herd.1 and herd.2 are 1
and 2, the camp 3, where the old sdk gave the camp 1).
- `@wildshard/sdk/campDecisionRegistries` is a new public name (exports lock), for dev's disk scenario.
- Fix forward (main ci on 578b07ff): the new export needed its tier row (scripts) and the EXPORT-TIERS page, and
  pastel-plain's map lists the sdk files its generators reach, now campDecisionRegistries.ts too.

## Released

sdk 0.10.7 (tag 9440c27e, merged back as 3f3d0bf9) pins engine 0.1.137 and shard-format 0.109.0. It carries the camp
and weather glue and `campDecisionRegistries` (the room's camp handle numbering). The landing went red on main
(578b07ff: an export's tier row and pastel-plain's map), and d0aa572e fixed it forward, green. All six packages are on npm
latest at 0.10.7. `wildshard check` sends a walk tape to `proveWalkSimulation`, so a native shard's walk proof plays.
