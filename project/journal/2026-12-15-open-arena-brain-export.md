# sdk on format 0.115 and engine 0.1.148, and the brain arena's owner (lane f114)

Written by: Claude (agent), lane f114 (HOST-AUDIT).

The sdk pins shard-format 0.115.0 and engine 0.1.148 (the 0.115 train: Pine's boss brain, Nalati's timed and elite
fights, a brain sharing a batched module), so Pine and Nalati can upload on 0.115 with no pnpm patch.

`@wildshard/sdk/internal/engine/game/boss/openArenaBrain` is new, an internal tier export beside `openArenaNative`
(SHARD-COMPAT SI6; SI8 removes both). With `titan` on, Nalati's Storm Titan is an encounter brain and the old fight's
owner (`openArenaOf`) is gone from the build; its pilots and CI21 fixtures read the brain's owner
(`openArenaBrainOf`). Engine 0.1.148 exports `./game/boss/openArenaBrain` (8520769dd) so the sdk can re-export it.
