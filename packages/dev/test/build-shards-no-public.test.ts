import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { buildShardfiles } from '../scripts/build-shardfiles.mjs';

const scratch = resolve(import.meta.dirname, '../tmp');
mkdirSync(scratch, { recursive: true });

/** The manifest-layout fixture (the deleted Pastel Plain's manifest and map settings) as a shard in `root`, with a stub
 * config: build-shards refuses before it runs one. Its map settings list only `extra`. */
function copyManifestLayout(root: string, extra: readonly string[] = []): string {
  const shard = join(root, 'src/shards/pastel-plain'), settings = join(shard, 'data/map.json');
  cpSync(resolve(import.meta.dirname, '../../sdk/test/fixtures/manifest-layout/src/shards/pastel-plain'), shard, { recursive: true });
  writeFileSync(join(shard, 'shard.config.ts'), 'export default {};\n');
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'no-public', private: true, type: 'module' })}\n`);
  writeFileSync(settings, `${JSON.stringify({ why: 'map input fixture', inputs: [...extra] }, null, 2)}\n`);
  return shard;
}

// sdk-migrate F3 (sdk 0.6.0): the map hash skips an absent input, so a map input naming no file (a typo, a moved path)
// once built a map that ignored it without a word. build-shards refuses it before building, naming the file.
// A7's case beside it (a generated-map shard built whole writes out/<slug> and no public/) went with Pastel Plain, the
// last such shard in the sdk, deleted 2026-12-17; the starter is scene source, which build-shards does not build.
test('build-shards refuses a map input that names no file, naming it', async () => {
  const other = mkdtempSync(join(scratch, 'build-shards-missing-input-'));
  try {
    copyManifestLayout(other, ['../../../public/assets/pastel-plain/well.glb']);
    await expect(buildShardfiles(other, { strict: false, copyRuntime: false, only: ['pastel-plain'], build: () => { throw new Error('built'); } }))
      .rejects.toThrow(/src\/shards\/pastel-plain\/data\/map\.json lists map input\(s\) that name no file: \.\.\/\.\.\/\.\.\/public\/assets\/pastel-plain\/well\.glb/u);
    expect(existsSync(join(other, 'out'))).toBe(false);
  } finally { rmSync(other, { recursive: true, force: true }); }
});
