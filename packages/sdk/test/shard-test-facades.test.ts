// SHARD-COMPAT SI6, lane sdk-prep: two engine modules Nalati's tests read, behind the sdk. readHeldSlots (ha14, ha14-2): the
// four headless fixtures read the held slots arms first, in place of `held/slots.json` by name. hostWorldSenses (ha20-2):
// `stealth-journey` asks the room's senses, in place of importing worldSenses.ts by the engine package's path. Both need an
// engine that exports `game/shardfile/armsSlots` and `game/shardfile/worldSenses` (engine plan/sdk-prep).
import { expect, test } from 'vitest';

test('the sdk re-exports readHeldSlots, the held slots arms first', async () => {
  const { armsSlots, readHeldSlots } = await import('@wildshard/sdk/internal/engine/game/shardfile/armsSlots');
  expect(typeof readHeldSlots).toBe('function');
  expect(armsSlots({} as Parameters<typeof armsSlots>[0])).toBeUndefined();
});

test('the sdk re-exports the room\'s senses view, hostWorldSenses', async () => {
  const { hostWorldSenses } = await import('@wildshard/sdk/internal/engine/game/shardfile/worldSenses');
  expect(hostWorldSenses({} as Parameters<typeof hostWorldSenses>[0])).toBeUndefined();
});
