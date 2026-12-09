# HA27: the sdk speaks the format's version-neutral script ABI names

HOST-AUDIT HA27, lane ha-sdk. shard-format 0.91.0 renamed the script ABI ids: `scriptAbiV1` is `scriptAbiIds`, and
`SCRIPT_V1_*`, `ScriptV1*`, `scriptV1Identifier`, `SCRIPT_V1_REFERENCE_KINDS` and `SCRIPT_V1_VIEW_COMMANDS` lost their
`V1` (ABI v2 uses the same ids). The old names stay one release as deprecated aliases, and lint refuses a deprecated
name, so the sdk's bindings generators, its decision-script helpers and the dev package's scenario harness take the
new names now. Behaviour is the same: the aliases point at the same objects.

The sdk's own exported `scriptV1ReferenceKinds()` keeps its name: renaming a public export is a break, and 0.10.1 is a
patch. It can go with the next minor.

The commit lane's 8 s budget tripped on each try of the one combined commit (typecheck across packages on a busy
Mac), so the pin, the dev rename and the sdk rename went in as three commits; the push gate checks them together.

Follow-up: the sdk gains `scriptReferenceKinds()` and `scriptV1ReferenceKinds()` becomes its deprecated alias (gone at
the next minor), so a shard can drop the last v1 name it imports (Nalati's `returnProgramRows.ts`) when it upgrades.
