// WASM-HOST H13 (R2-09): the sample shards' decision rows ship on ABI v2, and each AssemblyScript source still compiles and
// admits under ABI v1 and v2 alike until v1 leaves, so a port changes the host under a script and never the script.
// oxlint-disable-next-line import/no-nodejs-modules -- The check reads the authored sources the build reads.
import { readFileSync } from 'node:fs';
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
