// oxlint-disable-next-line import/no-nodejs-modules -- Only resolve the actual author module for its one-chunk boundary proof.
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { build } from 'vite';
import { assertConfigBoundary } from '../src/sharddev/configBoundary';

// The Pastel Plain pixel case went with that shard (deleted 2026-12-17); the starter paints its map from its scene.
test('the pure ground map baker fits the unchanged author config import boundary', async () => {
  const result = await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false,
    lib: { entry: resolve('src/sharddev/bake/groundMap.ts'), formats: ['es'], fileName: 'map' }, rolldownOptions: { external: [/^node:/u], output: { codeSplitting: false } } } });
  const built = Array.isArray(result) ? result[0] : result;
  if (built === undefined || !('output' in built)) throw new Error('Missing ground map bundle');
  const chunks = built.output.filter(row => row.type === 'chunk'); expect(chunks).toHaveLength(1);
  const chunk = chunks[0]; if (chunk === undefined) throw new Error('Missing ground map chunk');
  expect(() => assertConfigBoundary([...chunk.imports, ...chunk.dynamicImports])).not.toThrow();
});
