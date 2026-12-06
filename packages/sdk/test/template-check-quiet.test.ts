import { expect, test } from 'vitest';
import { memoryTargetWarnings } from '@wildshard/format/budget';
import { builtSceneShardfile } from '@wildshard/sdk/scene/shardfile';
import { compileNumericScriptV2 } from '@wildshard/sdk/numericScriptV2';
import { mossgate } from '../src/shards/mossgate/generators/shard';
import { gameplay } from '../src/shards/mossgate/generators/gameplay';
import { performanceTargetIssues } from '../src/sharddev/reportCard';
import { budgetReport, partBudgets } from '../src/sharddev/scene/budget';

// meta ZONE-SIZE-LIMITS ZL11 (Jake, 2026-11-26: "we dont want check to print shit, if theres a limit it should either be
// raised or respected"; J551, J556, J557): `wildshard new` copies Mossgate, so its built shard is an author's first
// `check`. It prints no view, tile, far or library line: shared textures count once (ZL27), a view counts the engine's
// merges (ZL29, ZL32), and the lines are Mossgate's worst plus 10%. A line printed here is a limit to raise or respect.
test('the new-repo template\'s check prints no budget line', { timeout: 180_000 }, async () => {
  const scene = mossgate.describe();
  const { shard, report } = await builtSceneShardfile(scene, compileNumericScriptV2, { extend: gameplay });
  const lines = [
    ...performanceTargetIssues(shard, 'warn').map((issue) => `${issue.metric}: ${String(issue.actual)} exceeds ${String(issue.limit)}`),
    ...memoryTargetWarnings(shard).map((warning) => `${warning.category}: ${String(warning.bytes)} over ${String(warning.target)}`),
    ...budgetReport(partBudgets(scene), report.tiles).filter((line) => line.includes('over')),
  ];
  expect(lines).toEqual([]);
  // the view counts read the merges the SDK writes (ZL29, ZL32)
  expect(shard.tiles.some((tile) => tile.merged?.vertices !== undefined)).toBe(true);
});
