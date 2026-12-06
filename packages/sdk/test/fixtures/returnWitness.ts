// Test-only: sdk 0.9.19 ships no ABI-1 witness (WASM-HOST H13), but the installed engine still runs every return
// program beside one. Parity tests compile the witness here and lend it, as a shard's loan would, with no inline bytes.
import { ReturnProgram } from '@wildshard/engine/game/population/returnProgram';
import type { Scope } from '@wildshard/engine/app/scope';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import { compileDecisionScripts } from '../../src/sharddev/buildDecisionScripts';
import type { ReturnProjectionV2Build } from '../../src/sharddev/returnProjectionV2';

type WitnessRow = Awaited<ReturnType<typeof compileDecisionScripts>>['rows'][number];

/** The v1 compile of a projection row: its admitted script row and module bytes. */
export async function returnWitness(row: unknown, registries: Parameters<typeof compileDecisionScripts>[1], authored: ReadonlyMap<string, string>, asLineCeiling = 5): Promise<{ readonly script: WitnessRow; readonly binary: Uint8Array }> {
  const old = await compileDecisionScripts([row], registries, authored, { asLineCeiling, singleSignal: true });
  const script = old.rows[0], blob = old.blobs[0];
  if (script === undefined || blob === undefined) throw new Error('Missing witness');
  return { script, binary: blob.bytes };
}

/** Lend the witness and, when given, the v2 module to `owner`: the two rows a shard's actors/return-scripts carried. */
export function lendWitness(owner: Scope, witness: { readonly script: WitnessRow; readonly binary: Uint8Array }, built?: ReturnProjectionV2Build): void {
  const assets = new Map([[witness.script.module.slice('blobs/wasm/'.length, -'.wasm'.length), witness.binary]]);
  const rows: Parameters<typeof ReturnProgram.lendModules>[2][number][] = [witness.script];
  if (built !== undefined) {
    const { hash, pages, ioBytes } = built.candidate.artifact;
    assets.set(hash, built.binary);
    rows.push({ id: `${witness.script.id}.projection`, module: `blobs/wasm/${hash}.wasm`, side: 'sim', abi: 2, lane: 'project', pages, ioBytes,
      compilerRevision: SCRIPT_V2_REVISIONS.compiler, admissionRevision: SCRIPT_V2_REVISIONS.admission });
  }
  ReturnProgram.lendModules(owner, assets, rows);
}
