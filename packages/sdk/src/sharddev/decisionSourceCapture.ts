/** Decision source intake shared by the v1 and v2 builders: the authored line budget, and each entry's checked
 * relative import closure. Kept apart from buildDecisionScripts so the v2 bindings import it without a cycle. */
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve only project-owned AssemblyScript input paths.
import { posix } from 'node:path';
import type { DecisionScriptRow } from '@wildshard/format/decisionScripts';
import { inspectDecisionSource, checkDecisionHandlers } from './decisionSource';

import type { AssemblyScriptMemo } from './bake/assemblyscriptMemoPort';

/** Root adapters supply the sealed legacy count; standalone authors declare their explicit ceiling. */
export interface DecisionBuildOptions { compileMemo?: AssemblyScriptMemo; decisionLegacyLines?: number; asLineCeiling?: number; development?: boolean; singleSignal?: boolean }
/** No SDK import reaches repo policy. An explicit legacy denominator overrides a standalone declaration. */
export function decisionLineCeiling(options: DecisionBuildOptions): number {
  const count = options.decisionLegacyLines ?? options.asLineCeiling;
  if (count === undefined) throw new Error('Decision scripts require buildOptions.asLineCeiling for standalone projects');
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid authored AssemblyScript line budget');
  return options.decisionLegacyLines === undefined ? count : Math.floor(count / 10);
}
/** Inspect every authored source once; entries capture only their checked relative
 * closure. ABI2 uses the same budget/handler/import law without executing ABI1. */
export async function captureDecisionSources(authored:ReadonlyMap<string,string>,options:DecisionBuildOptions):Promise<{
  lines:number;ceiling:number;entry:(row:DecisionScriptRow,bindingPath:string,helpers?:ReadonlySet<string>)=>Record<string,string>;
}>{
  const ceiling=decisionLineCeiling(options),virtual:Record<string,string>={},inspected=new Map<string,Awaited<ReturnType<typeof inspectDecisionSource>>>();
  let lines = 0;
  if (authored.size > 60) throw new Error('Too many authored AssemblyScript sources');
  for (const [path, text] of authored) {
    if (!/^behaviour\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.as$/u.test(path) || path.startsWith('behaviour/generated/')) throw new Error('Invalid authored AssemblyScript path');
    const info = await inspectDecisionSource(text, path); inspected.set(path, info); lines += info.lines;
    virtual[`${path.slice(0, -3)}.ts`] = text;
  }
  if (lines > ceiling) throw new Error(`Authored AssemblyScript budget exceeded: ${lines} > ${ceiling}`);
  return {lines,ceiling,entry:(row,bindingPath,helpers)=>{
    const source=inspected.get(row.source);if(source===undefined)throw new Error(`Missing decision source: ${row.source}`);checkDecisionHandlers(row,source.handlers);
    const sources:Record<string,string>={};
    const pending = [row.source], seen = new Set<string>();
    // Only the entry's transitive AS imports reach this module; other authored AS still counts above.
    while (pending.length > 0) {
      const path = pending.pop(); if (path === undefined || seen.has(path)) continue;
      seen.add(path);
      const info = inspected.get(path), text = authored.get(path);
      if (info === undefined || text === undefined) throw new Error(`Missing decision source: ${path}`);
      const virtualPath = `${path.slice(0, -3)}.ts`; sources[virtualPath] = text;
      for (const specifier of info.imports) {
        if (!specifier.startsWith('.')) throw new Error('Decision source imports must be relative');
        const target = `${posix.normalize(posix.join(posix.dirname(path), specifier)).replace(/\.(?:as|ts)$/u, '')}.ts`;
        // the generated bindings, and SDK helper sources the caller declares (a projection's group helpers)
        if (target === bindingPath || helpers?.has(target) === true) continue;
        if (!Object.hasOwn(virtual, target)) throw new Error(`Undeclared decision source import: ${specifier}`);
        pending.push(`${target.slice(0, -3)}.as`);
      }
    }
    return sources;
  }};
}
