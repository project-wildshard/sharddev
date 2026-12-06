// oxlint-disable-next-line import/no-nodejs-modules -- Build-only author source intake is confined to the project.
import { existsSync, readdirSync, realpathSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve only project-owned AssemblyScript input paths.
import { resolve, sep } from 'node:path';
import { parseDecisionScripts, type DecisionScriptRow } from '@wildshard/format/decisionScripts';
import { admitScriptContract } from '@wildshard/format/scriptContract';
import { buildDecisionRegistries, type DecisionRegistries } from '@wildshard/format/decisionBindings';
import { parseActorMoves } from '@wildshard/format/actorMoves';
import { CreaturesSchema } from '@wildshard/format/creatures';
import { parseRows } from '@wildshard/format/rows';
import * as v from 'valibot';
import { compileScript } from './bake/compileScript';
import { generateDecisionBindings } from './decisionScriptBindings';
import { generateDecisionBindingsV2 } from './decisionScriptBindingsV2';
import { compileScriptV2 } from './bake/compileScriptV2';
import { decisionContract } from '@wildshard/format/decisionFrameV2';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import { nameBlob, type NamedBlob } from './blobs';
import { readBoundedFile } from './sourceReader';
import { hashImmutableBytes } from './immutable';
import { hashAssetBytes } from './assetHandle';
import { WS_CORE } from './as/ws';
import { viewGameplayLine } from './productOutput';

import { captureDecisionSources, type DecisionBuildOptions } from './decisionSourceCapture';


/** Compile actual author sources through generated capabilities and the defining v1 admission contract.
 * Bindings and glue stay virtual compiler inputs, so guest i32 globals never pollute host TypeScript. */
export async function compileDecisionScripts(input: unknown, registries: DecisionRegistries, authored: ReadonlyMap<string, string>, options: DecisionBuildOptions): Promise<{
  rows: readonly DecisionScriptRow[]; blobs: readonly NamedBlob[]; generated: ReadonlyMap<string, string>; lines: number; ceiling: number;
}> {
  // SERVER-PARITY SS8: a view row that writes gameplay names itself here, ahead of the schema's unnamed row rule.
  const viewWrites = (Array.isArray(input) ? input : []).flatMap((row: unknown) => viewGameplayLine(row));
  if (viewWrites.length > 0) throw new Error(viewWrites.join('\n'));
  const rows=parseDecisionScripts(input),captured=await captureDecisionSources(authored,options),{lines,ceiling}=captured;
  const generated=new Map<string,string>(),compiled:DecisionScriptRow[]=[],blobs=new Map<string,NamedBlob>();
  for(const row of rows){
    // WASM-HOST H13: an abi '2.0' row compiles as a v2 sim module over its fixed decision frame (H8: with its inputs)
    if (row.abi === '2.0') {
      const built = generateDecisionBindingsV2(row, registries, options), sources = { ...built.sources, ...captured.entry(row, built.path) };
      const bytes = await compileScriptV2(built.glue, { maximumPages: row.pages, ioBytes: built.layout.bytes, lane: 'sim', sources, ...(options.compileMemo === undefined ? {} : { compileMemo: options.compileMemo }) });
      admitScriptContract(bytes, decisionContract(row));
      const hash = hashAssetBytes(bytes), text = authored.get(row.source);
      if (text === undefined) throw new Error(`Missing decision source: ${row.source}`);
      compiled.push({ ...row, module: `blobs/wasm/${hash}.wasm`, sourceHash: hashImmutableBytes(new TextEncoder().encode(text)) });
      if (!blobs.has(hash)) blobs.set(hash, nameBlob(`behaviour/${row.id}.wasm`, 'wasm', bytes, { critical: true, script: { abi: 2, lane: 'sim', pages: row.pages, ioBytes: built.layout.bytes,
        compilerRevision: SCRIPT_V2_REVISIONS.compiler, admissionRevision: SCRIPT_V2_REVISIONS.admission } }));
      generated.set(built.path, built.bindings); generated.set(`${built.path.slice(0, -3)}.glue.ts`, built.glue);
      for (const [path, source] of Object.entries(built.sources)) if (path.startsWith('sdk/')) generated.set(path, source);
      continue;
    }
    const binding=generateDecisionBindings(row,registries,options),sources={...binding.sources,...captured.entry(row,binding.path)};
    const bytes = await compileScript(binding.glue, { abi: 1, maximumPages: row.pages, sources, ...(options.compileMemo === undefined ? {} : { compileMemo: options.compileMemo }) });
    admitScriptContract(bytes, { abi: 1, pages: row.pages });
    const hash = hashAssetBytes(bytes), module = `blobs/wasm/${hash}.wasm`;
    const text = authored.get(row.source);
    if (text === undefined) throw new Error(`Missing decision source: ${row.source}`);
    compiled.push({ ...row, module, sourceHash: hashImmutableBytes(new TextEncoder().encode(text)) });
    if (!blobs.has(hash)) blobs.set(hash, nameBlob(`behaviour/${row.id}.wasm`, 'wasm', bytes, { critical: true, script: { abi: 1, pages: row.pages } }));
    generated.set(binding.path, binding.bindings); generated.set(`${binding.path.slice(0, -3)}.glue.ts`, binding.glue);
  }
  generated.set('sdk/as/ws.ts', WS_CORE);
  return { rows: compiled, blobs: [...blobs.values()], generated, lines, ceiling };
}
/** Compile from validated author registry rows and actual move data; no format/compiler import enters a build program. */
export function compileDeclaredDecisionScripts(input: unknown, source: Omit<Parameters<typeof buildDecisionRegistries>[0], 'creatures' | 'rows'> & { creatures: unknown; rows: unknown }, moves: unknown, authored: ReadonlyMap<string, string>, options: DecisionBuildOptions): ReturnType<typeof compileDecisionScripts> {
  return compileDecisionScripts(input, buildDecisionRegistries({ ...source, creatures: v.parse(CreaturesSchema, source.creatures), rows: parseRows(source.rows) }, parseActorMoves(moves)), authored, options);
}
/** Read every authored .as (including unreferenced files) for the budget, refusing symlinks and escapes. */
export function readDecisionSources(project: string): ReadonlyMap<string, string> {
  const root = realpathSync(project), files = new Map<string, string>(), behaviour = resolve(root, 'behaviour');
  if (!existsSync(behaviour)) return files;
  let entries = 0, bytes = 0;
  const visit = (directory: string): void => {
    if (realpathSync(directory) !== directory || !directory.startsWith(root + sep)) throw new Error('Decision source symlinks are not allowed');
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (++entries > 4096 || entry.isSymbolicLink()) throw new Error('Decision source tree exceeds bounds or contains symlinks');
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile() && entry.name.endsWith('.as')) {
        const value = readBoundedFile(path, 1_000_000); bytes += value.length;
        if (bytes > 4_000_000) throw new Error('Decision sources exceed byte cap');
        files.set(path.slice(root.length + 1).split(sep).join('/'), new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(value));
      }
    }
  };
  visit(behaviour); return files;
}
/** Project entry for the same virtual compiler, with no generated file writes or hidden policy reads. */
export function buildDecisionScripts(project: string, input: unknown, registries: DecisionRegistries, options: DecisionBuildOptions): ReturnType<typeof compileDecisionScripts> {
  return compileDecisionScripts(input, registries, readDecisionSources(project), options);
}
