import { expect, test } from 'vitest';
import { BoxGeometry } from 'three';
import { ScenarioWorld } from '@wildshard/dev/test/scriptScenario';
import { slabGeometryBytes } from '@wildshard/sdk/bake/slabChunks';
import { hashImmutableBytes } from '@wildshard/engine/host/immutable';
import { builtProduct } from '../../sdk/test/fixtures/builtProduct';
import { MOSSGATE_SOURCE, mossgateAssets } from '../../sdk/test/fixtures/mossgateSource';

// CI21.H5 proves the kit's public imports and actual product admission, rather
// than merely resolving paths. Invalid bytes must still reach the native check.
test('the public scenario/slab kit and fixture products retain their real boundaries', () => {
  expect(new ScenarioWorld().snapshot()).toMatchObject({ actors: [], players: [] });
  const geometry = new BoxGeometry();
  try { expect(slabGeometryBytes(geometry)).toBeGreaterThan(0); } finally { geometry.dispose(); }
  // HA22 (format 0.117) retired quests/finds.json, the named file this proved admission with; the sdk's
  // registered-JSON tests keep that proof for the files still registered
  expect(() => builtProduct('../foreign')).toThrow('Invalid built product name');
});

test('the Mossgate fixture admits the real producer and returns independent complete assets', () => {
  expect(MOSSGATE_SOURCE.identity.slug).toBe('mossgate');
  const files = MOSSGATE_SOURCE.files.filter(file => file.kind === 'wasm');
  expect(files.length).toBeGreaterThan(0);
  const hashes = new Set(files.map(file => file.hash));
  const first = mossgateAssets(hashes), second = mossgateAssets(hashes);
  for (const file of files) {
    expect(first.get(file.hash)?.length).toBe(file.compressed);
    expect(second.get(file.hash)).not.toBe(first.get(file.hash));
    const bytes = first.get(file.hash);
    if (bytes === undefined) throw new Error('Missing compiled bytes');
    expect(hashImmutableBytes(bytes)).toBe(file.hash);
    const original = second.get(file.hash)?.[0];
    bytes[0] = (bytes[0] ?? 0) ^ 255;
    expect(second.get(file.hash)?.[0]).toBe(original);
  }
});
