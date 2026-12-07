import type { CompileScriptOptions } from '@wildshard/sdk/compileScript';
/** Compile AssemblyScript 0.28.20 to an admitted ABI v2 module (ABI v0 and v1 were deleted, WASM-HOST H13). */
export function compileScript(source: string, options?: CompileScriptOptions): Promise<Uint8Array>;
