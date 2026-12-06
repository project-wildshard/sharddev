import { expect, test } from 'vitest';
import { builtSceneShardfile } from '@wildshard/sdk/scene/shardfile';
import { compileNumericScriptV2 } from '@wildshard/sdk/numericScriptV2';
import { mossgate } from '../src/shards/mossgate/generators/shard';
import { gameplay } from '../src/shards/mossgate/generators/gameplay';
import { budgetReport, partBudgets, TIER_CAPS } from '../src/sharddev/scene/budget';

// meta J544 (Jake, 2026-11-29: "Respect 40k: flatten the stones"; ZONE-SIZE-LIMITS ZL3): `wildshard new` copies Mossgate,
// so its fine tiles are an author's first `check`, and each fits the 40k phone line. Stone blocks and roof shingles are
// plain boxes, moss caps and path slabs keep few segments, tree crowns are detail 4 and the mushrooms and flowers are
// lighter: the busiest tile went from 357,762 (J537's board) to 35,958. A rounder kit sends the hut tile back over.
test('the new-repo template keeps every fine tile under the phone triangle line', { timeout: 180_000 }, async () => {
  const scene = mossgate.describe();
  const { shard, report } = await builtSceneShardfile(scene, compileNumericScriptV2, { extend: gameplay });
  const line = TIER_CAPS.phone.tileTriangles ?? 0;
  expect(line).toBe(40_000);
  const busiest = Math.max(...report.tiles.map((tile) => tile.triangles));
  expect(busiest).toBeGreaterThan(0);
  expect(busiest).toBeLessThanOrEqual(line);
  expect(budgetReport(partBudgets(scene), report.tiles).filter((l) => l.startsWith('over phone'))).toEqual([]);
  // ZL9: welded, meshopt-encoded fine tiles; the busiest was 3,040,340 B raw and is 1,455,577 B now
  expect(Math.max(...shard.tiles.filter((tile) => tile.lod === 0).map((tile) => tile.compressed))).toBeLessThan(1_600_000);
});
