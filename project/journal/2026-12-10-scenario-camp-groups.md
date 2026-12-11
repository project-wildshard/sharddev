# A camp lends a scenario no group member (lane w2-tail-pd)

Since HA15's camps went on, `diskScriptScenario` refuses every shard with point camps: format's `buildDecisionRegistries`
puts each camp in the `spawns` catalogue (`campsAfter`), but `decisionSpawnGroups` knows only groups and spawn-group
scripts, so the scenario looked the camp's name up as an actor and threw `Missing scenario group member`. Driftwood
r20's Captain case and Pine r25's King case (both ci21 retained originals) are red on it.

The room does not resolve a camp to bodies either: engine `decisions.ts` op 18 counts `spawnGroups.get(name) ?? [name]`
by entity name, and no body is named for a camp. So the scenario now lends a camp no member (`scenarioSpawnGroups`,
exported, with a unit test); any other unknown member still refuses. Driftwood's Captain case passes unchanged on it
(its built r20 product, engine 0.1.138).

It reaches the shards' CI only with the next sdk release: ci21-source installs the released sdk, and its source proof
takes no sharddev candidate. Separate engine question, not changed: a guest that counts a camp's living bodies gets 0.
