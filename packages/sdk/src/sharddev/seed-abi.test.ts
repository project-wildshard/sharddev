// WASM-HOST H13: after the cutover the engine runs ABI v2 only, so a seed the SDK ships (and the hand-written source
// `new` writes from one) carries no ABI 0 or ABI 1 module and no witness: every decision row is abi '2.0', every return
// module abi 2, every program runs its v2 candidate with no inline witness, no Wasm blob exports ABI 0's on_tick, and
// every blob is a module some v2 declaration names (the engine census's rules, engine test/script-abi-census.test.ts).
// The Brasscap seed shipped ABI 0's gate and sand ring and an ABI 1 Dust Wyrm until 2026-12-06 (seed/brasscap-mesa.pin.json).
// oxlint-disable-next-line import/no-nodejs-modules -- The seeds are folders the package ships.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the seeds beside this package.
import { dirname, join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { handwrittenTemplate, writeHandwrittenSource } from './handwritten';
import { closeFixtures, fixtureRoot } from './test/ownedScratch';

afterAll(closeFixtures);
const SEEDS = resolve(handwrittenTemplate(), '..');
const WASM = /^([0-9a-f]{64})\.wasm$/u;
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const files = (directory: string): string[] => readdirSync(directory).flatMap(name => {
  const path = join(directory, name); return statSync(path).isDirectory() ? files(path) : [path];
});
const hashOf = (module: unknown): string | undefined => typeof module === 'string' ? /([0-9a-f]{64})(?:\.wasm)?$/u.exec(module)?.[1] : undefined;

/** What in a shard file folder is ABI 0, ABI 1 or a witness: empty when the engine's census would pass it. */
function oldScripts(folder: string): string[] {
  const old: string[] = [], declared = new Set<string>(), root = join(folder, 'sections');
  for (const path of files(root).filter(name => name.endsWith('.json'))) {
    const section = path.slice(root.length + 1, -'.json'.length);
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) { for (const item of value) walk(item); return; }
      if (!record(value)) return;
      const script = value['script'], v2 = value['v2'];
      if (record(script) && typeof script['module'] === 'string' && 'bytes' in value) {
        const v2Hash = record(v2) && record(v2['artifact']) ? hashOf(v2['artifact']['hash']) : undefined;
        if (v2Hash === undefined && script['abi'] !== '2.0') old.push(`program ${String(script['id'])} has no v2 (${section})`);
        else if (v2Hash !== undefined) {
          declared.add(v2Hash);
          if (value['bytes'] !== '' || hashOf(script['module']) !== v2Hash) old.push(`program ${String(script['id'])} carries a witness (${section})`);
        }
      }
      if (typeof value['module'] === 'string' && typeof value['id'] === 'string') {
        const hash = hashOf(value['module']);
        if (section === 'sim/scripts') { if (value['abi'] === '2.0') declared.add(hash ?? ''); else old.push(`decision ${value['id']} is abi ${String(value['abi'])}`); }
        if (section === 'actors/return-scripts') { if (value['abi'] === 2) declared.add(hash ?? ''); else old.push(`return module ${value['id']} is abi ${String(value['abi'])}`); }
        if (section === 'sim/modules' && value['abi'] === 2) declared.add(hash ?? '');
      }
      for (const child of Object.values(value)) walk(child);
    };
    walk(JSON.parse(readFileSync(path, 'utf8')));
  }
  const wasm = join(folder, 'blobs', 'wasm');
  for (const name of existsSync(wasm) ? readdirSync(wasm) : []) {
    const hash = WASM.exec(name)?.[1]; if (hash === undefined) continue;
    const exported = WebAssembly.Module.exports(new WebAssembly.Module(readFileSync(join(wasm, name)))).map(row => row.name);
    if (exported.includes('on_tick')) old.push(`ABI 0 module ${hash.slice(0, 12)}`);
    else if (!declared.has(hash)) old.push(`module ${hash.slice(0, 12)} has no v2 declaration`);
  }
  for (const path of files(folder)) if (/witness/iu.test(path.slice(folder.length))) old.push(`witness file ${path.slice(folder.length + 1)}`);
  return old;
}

const seeds = readdirSync(SEEDS).filter(name => existsSync(join(SEEDS, name, 'shard.json')));
test('the SDK ships at least the Brasscap seed', () => { expect(seeds).toContain('brasscap-mesa'); });
for (const seed of seeds) {
  test(`seed ${seed} carries no ABI 0 or ABI 1 module and no witness`, () => { expect(oldScripts(join(SEEDS, seed))).toEqual([]); });
}

test('the hand-written source `new` writes from the seed passes the census rules', () => {
  const source = join(fixtureRoot('seed-abi-'), 'fresh');
  writeHandwrittenSource(source, 'fresh');
  expect(oldScripts(source)).toEqual([]);
});

test('the guard names an ABI 0 module, an abi 1.0 decision and a witness', () => {
  const ABI0 = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 7, 11, 1, 7, 111, 110, 95, 116, 105, 99, 107, 0, 0, 10, 4, 1, 2, 0, 11]);
  expect(WebAssembly.Module.exports(new WebAssembly.Module(ABI0)).map(row => row.name)).toEqual(['on_tick']);
  const folder = fixtureRoot('seed-abi-bad-');
  const write = (path: string, bytes: string | Uint8Array): void => {
    const target = join(folder, path); mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, bytes);
  };
  write(`blobs/wasm/${'a'.repeat(64)}.wasm`, ABI0);
  write('sections/sim/scripts.json', JSON.stringify([{ id: 'old.decision', abi: '1.0', module: `blobs/wasm/${'b'.repeat(64)}.wasm` }]));
  write('sections/actors/held.json', JSON.stringify({ program: { script: { id: 'held', abi: '1.0', module: `blobs/wasm/${'c'.repeat(64)}.wasm` }, bytes: 'AA==',
    v2: { artifact: { hash: 'd'.repeat(64) } } } }));
  write('behaviour/riding-witness.bin', '');
  expect(oldScripts(folder).toSorted()).toEqual([`ABI 0 module ${'a'.repeat(12)}`, 'decision old.decision is abi 1.0',
    'program held carries a witness (actors/held)', 'witness file behaviour/riding-witness.bin']);
});
