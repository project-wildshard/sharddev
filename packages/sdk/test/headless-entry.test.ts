// SHARD-COMPAT SI4: `@wildshard/sdk/headless/<path>` is `@wildshard/engine/<path>` for every harness path a shard's tests, scripts
// and ci read (the census's SI5 rows), and `@wildshard/sdk/headless` names the engine the shard pins.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { expect, test } from 'vitest';

const SDK = resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(SDK, 'package.json'), 'utf8')) as { exports: Record<string, string>; peerDependencies: Record<string, string>; peerDependenciesMeta: Record<string, { optional?: boolean }> };
const rows = Object.entries(pkg.exports).filter(([key]) => key.startsWith('./headless/'));
/** The Node simulation hooks and the bake loaders register on import: their files are checked, not run here. */
const SIDE_EFFECTS = new Set(['scripts/sim-node-loader.mjs', 'scripts/format-hook.mjs', 'scripts/bake-loader.mjs']);
/** SI7: the engine's ambient declarations for a shard tsconfig's `types` list; a `.d.ts`, so it is checked, not imported. */
const TYPES_ONLY = new Set(['game/types']);
/** CP20: an entry whose engine module imports engine .ts loads it after the sdk's format hook (J82), by `await import()`. */
const HOOKED = new Set(['scripts/zone-entry.mjs']);
const engineOf = (key: string): string => `@wildshard/engine/${key.slice('./headless/'.length)}`;

test('the engine is a peer of the sdk, so each re-export resolves the shard\'s own engine', () => {
  expect(pkg.peerDependencies['@wildshard/engine']).toBe('*');
  expect(pkg.peerDependenciesMeta['@wildshard/engine']).toEqual({ optional: true });
});

test('every harness path the shards read has its sdk row, and each file re-exports exactly that engine path', () => {
  expect(rows.map(([key]) => key.slice('./headless/'.length)).sort()).toEqual([
    'app/resources', 'app/scope', 'core/tier', 'game/shardCook', 'game/shardfile/outputDescriptor', 'game/shardfile/serverPack', 'game/systems/viewmodel/armRig', 'game/types',
    'host/headless', 'host/headlessFolder', 'host/headlessJourney', 'host/headlessRuntime', 'host/headlessSections', 'host/headlessTape',
    'host/tickProtocol', 'physics/rapier', 'scripts/authored-manifest.mjs', 'scripts/bake-input-hashes.mjs', 'scripts/bake-loader.mjs',
    'scripts/bake-output.mjs', 'scripts/built-folder.mjs', 'scripts/debug-settings.mjs', 'scripts/format-hook.mjs',
    'scripts/frame-floor-grid.mjs', 'scripts/frame-floor-navigation.mjs', 'scripts/frame-floor-settings.mjs',
    'scripts/native-recorder-cache.mjs', 'scripts/program-discovery.mjs', 'scripts/proof-state.mjs', 'scripts/shard-outputs.mjs', 'scripts/shardfile-inputs.mjs',
    'scripts/sim-node-loader.mjs', 'scripts/tile-bake-report.mjs', 'scripts/zone-entry.mjs', 'sim/snapshot', 'test/FakeGame', 'world/Heightfield',
    'world/terrainHeight',
  ]);
  const require = createRequire(resolve(SDK, 'package.json'));
  for (const [key, file] of rows) {
    const text = readFileSync(resolve(SDK, file), 'utf8');
    const from = [...text.matchAll(/from '([^']+)'/gu)].map(match => match[1]);
    if (HOOKED.has(key.slice('./headless/'.length))) {
      expect(text, key).toMatch(/^import '\.\/format-hook\.mjs';$/mu);
      expect([...text.matchAll(/await import\('([^']+)'\)/gu)].map(match => match[1]), key).toEqual([engineOf(key)]);
    } else expect(new Set(from), key).toEqual(new Set([engineOf(key)]));
    expect(() => require.resolve(engineOf(key)), key).not.toThrow();
  }
});

test('each module the sdk re-exports has the engine module\'s own exports', { timeout: 120_000 }, async () => {
  for (const [key] of rows) {
    if (SIDE_EFFECTS.has(key.slice('./headless/'.length)) || TYPES_ONLY.has(key.slice('./headless/'.length))) continue;
    const [ours, theirs] = await Promise.all([import(`@wildshard/sdk/${key.slice(2)}`), import(engineOf(key))]) as [Record<string, unknown>, Record<string, unknown>];
    expect(Object.keys(ours).sort(), key).toEqual(Object.keys(theirs).sort());
    // Vitest may load a plain `.mjs` engine script once per specifier, so the check is each binding's kind, not its identity.
    for (const name of Object.keys(theirs)) expect(typeof ours[name], `${key} ${name}`).toBe(typeof theirs[name]);
  }
});

test('`@wildshard/sdk/headless` names the engine the shard pins: its folder, version and a require from it', async () => {
  const { engineRoot, enginePin, enginePackagePath, enginePackageUrl, engineRequire } = await import('@wildshard/sdk/headless');
  const own = createRequire(resolve(SDK, 'package.json')).resolve('@wildshard/engine/package.json');
  expect(enginePackagePath).toBe(own);
  expect(engineRoot).toBe(dirname(own));
  expect(new URL(enginePackageUrl).pathname).toBe(own);
  expect(enginePin).toBe((JSON.parse(readFileSync(own, 'utf8')) as { version: string }).version);
  expect(engineRequire.resolve('@dimforge/rapier3d-simd/package.json')).toContain('rapier3d-simd');
});

// SI6: the engine internals a shard's tests read sit behind `@wildshard/sdk/internal/engine/<path>`, each with its removal note (SI8).
const internal = Object.entries(pkg.exports).filter(([key]) => key.startsWith('./internal/engine/'));
/** HOST-AUDIT HA5 (engine 0.1.130) dissolved `game/plugin/`: these sdk paths keep their names, which shard tests import,
 *  and re-export the engine module from where it moved. HA14 (engine 0.1.151) moved the bow out of the engine layer
 *  the same way (Pine and Nalati tests import these three). */
const HA5_MOVED: ReadonlyMap<string, string> = new Map([
  ['game/plugin/animation', 'game/animation/creaturePoses'],
  ['game/plugin/bakedGeometry', 'game/models/bakedGeometry'],
  ['game/plugin/bossPhase', 'game/boss/bossPhase'],
  ['game/plugin/channelPrograms', 'game/animation/channelPrograms'],
  ['game/plugin/channels', 'game/animation/channels'],
  ['game/plugin/creatureFrame', 'game/animation/creatureFrame'],
  ['game/plugin/director', 'game/shard/director'],
  ['game/plugin/geometry', 'game/models/geometry'],
  ['game/plugin/moduleHash', 'game/shard/moduleHash'],
  ['game/plugin/mover', 'game/movers/mover'],
  ['game/plugin/nativeItems', 'game/weapons/nativeItems'],
  ['game/plugin/quests', 'game/quest/questBridge'],
  ['game/plugin/scene', 'game/models/scene'],
  ['game/plugin/simulation', 'game/shard/simulation'],
  ['game/plugin/ui', 'game/ui/scriptViews'],
  ['world/steppeWind', 'world/worldWind'],
  ['combat/bowDraw', 'game/weapons/bowDraw'],
  ['combat/bowLaw', 'game/weapons/bowLaw'],
  ['player/firstPersonArms', 'game/weapons/bow/firstPersonArms'],
]);
test('every internal engine row re-exports exactly its engine path, resolves, and names SI8 as its removal', () => {
  expect(internal.length).toBeGreaterThan(200);
  const require = createRequire(resolve(SDK, 'package.json'));
  for (const [key, file] of internal) {
    const path = key.slice('./internal/engine/'.length), engine = `@wildshard/engine/${HA5_MOVED.get(path) ?? path}`, text = readFileSync(resolve(SDK, file), 'utf8');
    expect(new Set([...text.matchAll(/from '([^']+)'/gu)].map(match => match[1])), key).toEqual(new Set([engine]));
    expect(text, key).toContain('Removal: SI8');
    expect(() => require.resolve(engine), key).not.toThrow();
  }
});
