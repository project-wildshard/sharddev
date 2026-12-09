// Test-only: a shard's return projection ships witness-free (sdk 0.9.19, WASM-HOST H13) and engine 0.1.129 runs no ABI 1
// (H26), so a parity test lends only the v2 module, as a shard's loan would, with no inline bytes (HOST-AUDIT HA27).
import { ReturnProgram } from '@wildshard/engine/game/population/returnProgram';
import type { Scope } from '@wildshard/engine/app/scope';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import type { ReturnProjectionV2Build } from '../../src/sharddev/returnProjectionV2';

/** Lend only the v2 module to `owner`, as a witness-free shard's actors/return-scripts row does. */
export function lendCandidate(owner: Scope, built: ReturnProjectionV2Build): void {
  const { hash, pages, ioBytes } = built.candidate.artifact;
  ReturnProgram.lendModules(owner, new Map([[hash, built.binary]]), [{ id: `${built.script.id}.projection`, module: `blobs/wasm/${hash}.wasm`, side: 'sim',
    abi: 2, lane: 'project', pages, ioBytes, compilerRevision: SCRIPT_V2_REVISIONS.compiler, admissionRevision: SCRIPT_V2_REVISIONS.admission }]);
}
