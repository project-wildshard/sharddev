// oxlint-disable-next-line import/no-nodejs-modules -- Fixtures own an isolated cache and project directory.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Fixture paths stay under the package tmp.
import { resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { createProjectGeneration, GENERATION_ENVIRONMENT } from '../src/sharddev/projectGeneration';

const owned: string[] = [];
afterEach(() => { vi.unstubAllEnvs(); for (const root of owned.splice(0)) rmSync(root, { recursive: true, force: true }); });

// ha17-6's build trap: an off build after an on build reused the on build's generated files.
test('two builds differing only in WS_HA_PORTS do not share generation entries', async () => {
  mkdirSync('tmp', { recursive: true });
  const root = mkdtempSync(resolve('tmp/generation-env-key-')), project = resolve(root, 'nalati'), cache = resolve(root, 'cache');
  owned.push(root); mkdirSync(project);
  const step = { id: 'admission-module' };
  // The generator reads the switch the way a shard's haPorts does.
  const generate = vi.fn(() => new Map([['module', new TextEncoder().encode(process.env['WS_HA_PORTS'] ?? '')]]));
  const build = async (): Promise<string> => new TextDecoder().decode((await createProjectGeneration(project, 'a'.repeat(64), new Map(), cache).cached(step, generate)).get('module'));
  vi.stubEnv('WS_HA_PORTS', 'mounts');
  expect(await build()).toBe('mounts');
  vi.stubEnv('WS_HA_PORTS', '');
  expect(await build()).toBe('');
  vi.stubEnv('WS_HA_PORTS', undefined);
  expect(await build()).toBe('');
  expect(generate).toHaveBeenCalledTimes(3);
  // Same switch again: a hit, no new generation.
  vi.stubEnv('WS_HA_PORTS', 'mounts');
  expect(await build()).toBe('mounts');
  expect(generate).toHaveBeenCalledTimes(3);
  expect(GENERATION_ENVIRONMENT).toContain('WS_HA_PORTS');
});
