# HA27 in sharddev: the v1 names that were ours

HOST-AUDIT HA27, lane ha-sdk. Engine 0.1.129 deleted `decisionModule.ts`, so `mossgate-warden.test.ts`'s receipt
fingerprint hashed a file that is gone; it now hashes `decisionModuleV2.ts`, as engine's own `scenarioHostHash` does.
The `src/format/scriptAbiV1.ts` entry stays: it is the format's file name and engine's hash still names it, so the
rename is ha-engine's (with `SCRIPT_V1_*`).

`commons/courseProgram.ts` labelled the practice course `abi '1.0'` although it is compiled as v2; it is `'2.0'` now
and its projection test still passes. The same label goes on three test rows (binding map, params, stable). Three more
(groups-compile, view, radial) still build their v1 witness from the `'1.0'` label: relabelled they fail with "A 2.0
return script must name its v2 module and carry no witness". They need the witness path rewritten, not a label, so
they stay for now.
