import type { ProjectGenerationContext } from '@wildshard/sdk/projectGeneration';
import { hashImmutableBytes } from '@wildshard/sdk/immutable';
import { numericContract } from '@wildshard/format/numericFrameV2';
import type { ScriptV2ContractRows } from '@wildshard/format/scriptContract';

export type PastelBehaviour = Record<'door' | 'items' | 'idle', { hash: string; compressed: number }>;
export const PASTEL_BEHAVIOUR_INPUTS = ['behaviour/door.as', 'behaviour/items.as', 'behaviour/idle.as'] as const;

/** The pages each behaviour module runs in (ABI v2, the numeric frame; WASM-HOST H13). */
const PASTEL_PAGES = 1;
/** Compile the sources as ABI v2 numeric scripts (WASM-HOST H13): door on the server's script lane, items as the item
 *  hook, idle as the page's client script. Engine's script-numeric-ports test proves each makes its ABI v0 effects. */
export async function compilePastelBehaviour(compiler: Pick<ProjectGenerationContext, 'compileNumericScript'>, inputs: ReadonlyMap<string, Uint8Array>): Promise<ReadonlyMap<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  for (const name of ['door', 'items', 'idle'] as const) {
    const text = inputs.get(`behaviour/${name}.as`); if (text === undefined) throw new Error('Missing Pastel behaviour source');
    files.set(`${name}.wasm`, await compiler.compileNumericScript(name, { [`${name}.ts`]: new TextDecoder('utf-8', { fatal: true }).decode(text) }, { pages: PASTEL_PAGES }));
  }
  return files;
}
/** The `sim/modules` rows declaring each behaviour module's ABI v2 contract. */
export function pastelSimModules(metadata: PastelBehaviour): ({ id: string; module: string; side: 'sim' } & ScriptV2ContractRows)[] {
  const { abi, lane, pages, ioBytes, compilerRevision, admissionRevision } = numericContract(PASTEL_PAGES);
  return (['door', 'items', 'idle'] as const).map(name => ({ id: `pastel.${name}`, module: `blobs/wasm/${metadata[name].hash}.wasm`, side: 'sim' as const,
    abi, lane, pages, ioBytes, compilerRevision, admissionRevision }));
}
/** Metadata always describes the actual compiled bytes. */
export function pastelBehaviourMetadata(files: ReadonlyMap<string, Uint8Array>): PastelBehaviour {
  const read = (name: string) => {
    const bytes = files.get(`${name}.wasm`); if (bytes === undefined) throw new Error('Missing compiled Pastel behaviour');
    return { hash: hashImmutableBytes(bytes), compressed: bytes.length };
  };
  return { door: read('door'), items: read('items'), idle: read('idle') };
}
/** Source inputs are read on cache hits too, then only detached verified bytes are published. */
export async function pastelBehaviour(ctx: ProjectGenerationContext): Promise<PastelBehaviour> {
  const files = await ctx.cached({ id: 'behaviour', inputs: PASTEL_BEHAVIOUR_INPUTS }, inputs => compilePastelBehaviour(ctx, inputs));
  const metadata = pastelBehaviourMetadata(files);
  for (const [name, row] of Object.entries(metadata)) {
    const bytes = files.get(`${name}.wasm`);
    if (bytes === undefined || bytes.length !== row.compressed || ctx.asset(bytes) !== row.hash) throw new Error('Pastel behaviour byte identity differs');
  }
  return metadata;
}
