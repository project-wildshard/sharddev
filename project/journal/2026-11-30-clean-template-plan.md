# Clean template plan (draft)

- Planner lane opus-clean-template wrote
  `docs/plans/0review-2026-11-30-opus-clean-template-PLAN.md` for Jake's
  review (grill Q51, asks 11-30 row 33): a new zone prints zero budget
  lines in `dev` and `check`.
- Published 0.9.9: dev prints 47 G453 lines; check prints the same 47 plus
  61 report-only warnings. ZONE-SIZE-LIMITS' unlanded `plan/zsl` quiets
  the sdk side. check's report, though, reads the engine's format copy
  (dev pins engine 0.1.100). At a820bac0, check still printed 44 old lines
  and failed on the new `merged` key, and dev refused to start. The plan
  adds an installed-CLI guard and a line-parity test, and drops
  Mossgate's 17th lamp (AP28).
