# Clean template CT2 and CT3 landed

- After ZONE-SIZE-LIMITS landed `plan/zsl` with engine 0.1.107, the
  installed run still printed one line in check and one in dev:
  same-bytes (PLAY-IN-30S TP13) keeping its library GLBs said
  "declared bundle cost exceeds budget". A scene declares its library at
  exactly its plain bytes, so a meshopt library GLB never fits; the
  line was respected, not crossed. `79b76d33` folds it into the
  same-bytes summary line. new-quiet then went 3 of 3 green.
- The first land was refused by the Mossgate Warden test's 2 s cap at
  machine load 30 (2141 ms; 360 ms alone). The retry passed.
- A local build writes a `look` stamp into Mossgate's `hero.json`, so the
  worktree turns dirty after the pre-push suite; reverse it before a
  rebase.
