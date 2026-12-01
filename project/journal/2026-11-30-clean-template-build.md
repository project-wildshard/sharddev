# Clean template build

- Jake approved CLEAN-TEMPLATE at 15:36 Cancún (meta onboarding grill
  Q53 to Q56). Lane opus-clean-template-build builds CT1 to CT4; the plan
  is now `docs/plans-jake/2026-11-30-opus-clean-template-PLAN.md`.
- Q53: Mossgate's lamp past the 16 brightest goes. Q54: CT1 lands now;
  CT2 and CT3 are written ahead against `plan/zsl` and land right after
  ZONE-SIZE-LIMITS lands it.
- CT1: Mossgate authored 17 point lights. `sceneLook` keeps the 16
  brightest; on a tie at intensity 3 the sort is stable, so brazier C's
  bowl lamp (last authored) was the one dropped. It goes. The built
  shardfile (with gameplay) hashes the same before and after,
  0b624c0c..., so nothing on screen changes; that hash is a stronger
  proof than a same-camera shot, since every lamp the engine draws comes
  from that file. `lamps.test.ts` pins at most 16; a throwaway 17th lamp
  turns it red and lists every lamp by part.
- The push gate asked for a fresh hero (play.ts is content). Captured
  from `wildshard dev` at the same camera: against the old landscape the
  mean pixel difference is 0.32 of 255, and 0.13% of pixels move by more
  than 32 (fireflies and flicker), so the shot shows nothing changed.
- Opus-onboarding's NOTE ON3: the parts table header said
  "(reported, J338)"; it now says "(reported)", and the decision-code
  guard allows no file any code.
- CT1 landed (6d29e9f8, hero 9c14cc06). CT2 and CT3 sit on
  `plan/clean-template` until ZONE-SIZE-LIMITS lands `plan/zsl`.
- Handoff: CT2 and CT3 are proven ahead on engine 0.1.107 and wait on
  the ZONE-SIZE-LIMITS land, more than 30 minutes away (0.1.107 was at
  staging), so the lane stops per the 30-minute rule.
