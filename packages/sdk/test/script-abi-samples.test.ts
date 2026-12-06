// WASM-HOST H13 (R2-09): the sample shards' decision rows ship on ABI v2, and each AssemblyScript source still compiles and
// admits under ABI v1 and v2 alike until v1 leaves, so a port changes the host under a script and never the script.
// oxlint-disable-next-line import/no-nodejs-modules -- The check reads the authored sources the build reads.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SCRIPT_V1_REFERENCE_KINDS } from '@wildshard/format/decisionScripts';
import { compileDecisionScripts } from '../src/sharddev/buildDecisionScripts';
import { DECISIONS as MOSSGATE } from '../src/shards/mossgate/generators/fights';

const SAMPLES: readonly { readonly project: string; readonly rows: readonly { readonly id: string; readonly abi: string; readonly source: string }[] }[] = [
  { project: 'src/shards/mossgate', rows: MOSSGATE },
];

/** Each row's own alias targets, numbered: the names it binds, standing in for the shard's catalogues. */
function ownRegistries(row: object): Record<string, ReadonlyMap<string, number>> {
  const fields = row as Readonly<Record<string, unknown>>;
  return Object.fromEntries(SCRIPT_V1_REFERENCE_KINDS.flatMap(kind => {
    const aliases = fields[kind];
    if (aliases === undefined || aliases === null || typeof aliases !== 'object') return [];
    return [[kind, new Map([...new Set(Object.values(aliases as Record<string, string>))].map((target, index) => [target, index + 1]))]];
  }));
}

test('every sample decision row ships on ABI v2', () => {
  const rows = SAMPLES.flatMap(sample => sample.rows);
  expect(rows.map(row => `${row.id} ${row.abi}`)).toEqual(rows.map(row => `${row.id} 2.0`));
});

for (const sample of SAMPLES) for (const row of sample.rows) for (const abi of ['1.0', '2.0'] as const) test(`${row.id} admits under ABI ${abi}`, async () => {
  const authored = new Map([[row.source, readFileSync(new URL(`../${sample.project}/${row.source}`, import.meta.url), 'utf8')]]);
  const built = await compileDecisionScripts([{ ...row, abi }], ownRegistries(row), authored, { asLineCeiling: 10_000 });
  expect(built.blobs.map(blob => blob.script?.abi)).toEqual([abi === '2.0' ? 2 : 1]);
}, 60_000);

/** Every AssemblyScript file under a sample shard's folder, relative to `src/shards`. */
function shardSources(): string[] {
  const root = new URL('../src/shards/', import.meta.url);
  return readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(path => path.endsWith('.as')).sort();
}

// WASM-HOST H13: a sample's script is an ABI v2 module (a numeric `onTick`, a decision or a projection), never an ABI v0
// guest exporting `on_tick`; ink-cel-valley's door, items and idle were the last.
test('no sample shard script is an ABI v0 guest', () => {
  const v0 = shardSources().filter(path => /export function on_tick\b/u.test(readFileSync(new URL(`../src/shards/${path}`, import.meta.url), 'utf8')));
  expect(v0).toEqual([]);
});
