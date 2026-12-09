// Test-only: sdk 0.9.19 ships no ABI-1 witness (WASM-HOST H13), but the installed engine still runs every return
// program beside one. Parity tests lend the witness, as a shard's loan would, with no inline bytes. WASM-HOST H26: the
// ABI 1 compiler is gone, so each witness is the module it built, frozen under fixtures/witness/<row id>.wasm.
// oxlint-disable-next-line import/no-nodejs-modules -- The frozen witness modules are fixture files.
import { readFileSync } from 'node:fs';
import { ReturnProgram } from '@wildshard/engine/game/population/returnProgram';
import type { Scope } from '@wildshard/engine/app/scope';
import { parseDecisionScripts, type DecisionScriptRow } from '@wildshard/format/decisionScripts';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import { hashAssetBytes } from '../../src/sharddev/assetHandle';
import { hashImmutableBytes } from '../../src/sharddev/immutable';
import type { ReturnProjectionV2Build } from '../../src/sharddev/returnProjectionV2';

type WitnessRow = DecisionScriptRow;

/** A projection row's frozen v1 witness: its admitted script row, named by the frozen module, and that module. */
export function frozenWitness(row: unknown, authored: ReadonlyMap<string, string>): { readonly script: WitnessRow; readonly binary: Uint8Array } {
  const parsed = parseDecisionScripts([row])[0];
  if (parsed === undefined) throw new Error('Missing witness row');
  const text = authored.get(parsed.source);
  if (text === undefined) throw new Error(`Missing witness source: ${parsed.source}`);
  const binary = new Uint8Array(readFileSync(new URL(`witness/${parsed.id}.wasm`, import.meta.url)));
  return { script: { ...parsed, module: `blobs/wasm/${hashAssetBytes(binary)}.wasm`, sourceHash: hashImmutableBytes(new TextEncoder().encode(text)) }, binary };
}

/** The v1 compile of a projection row, frozen: its admitted script row and module bytes. */
export function returnWitness(row: unknown, _registries: unknown, authored: ReadonlyMap<string, string>, _asLineCeiling?: number): Promise<{ readonly script: WitnessRow; readonly binary: Uint8Array }> {
  return Promise.resolve(frozenWitness(row, authored));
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

/** HA25: lend only the v2 module, as a witness-free shard's actors/return-scripts row does (engine 0.1.129 runs no ABI 1). */
export function lendCandidate(owner: Scope, built: ReturnProjectionV2Build): void {
  const { hash, pages, ioBytes } = built.candidate.artifact;
  ReturnProgram.lendModules(owner, new Map([[hash, built.binary]]), [{ id: `${built.script.id}.projection`, module: `blobs/wasm/${hash}.wasm`, side: 'sim',
    abi: 2, lane: 'project', pages, ioBytes, compilerRevision: SCRIPT_V2_REVISIONS.compiler, admissionRevision: SCRIPT_V2_REVISIONS.admission }]);
}
