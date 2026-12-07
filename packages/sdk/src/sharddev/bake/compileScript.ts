/** The sdk's script compiler: AssemblyScript to an admitted ABI v2 module, pinned by SDK dependencies.
 *  WASM-HOST H26: ABI v0 and v1 are gone (the engine deleted their hosts at H13), so there is no v0 default, no
 *  `abi: 1` and no v0 prelude; a source that exports no v2 entries refuses. */
import type { V2Lane } from '@wildshard/format/scriptFuelV2';
import type { AssemblyScriptMemo } from './assemblyscriptMemoPort';
import { compileScriptV2 } from './compileScriptV2';

/** What `compileScript` takes: a v2 module's fixed pages (1..4), its IO bytes and lane, the author's other files. */
export interface CompileScriptOptions {
  readonly maximumPages?: number;
  readonly ioBytes?: number;
  readonly lane?: V2Lane;
  readonly sources?: Readonly<Record<string, string>>;
  readonly compileMemo?: AssemblyScriptMemo;
}

/** Build source in-memory; no native compiler or Rust toolchain. The compiler version is pinned in package.json. */
export function compileScript(source: string, options: CompileScriptOptions = {}): Promise<Uint8Array> {
  if ('abi' in options) return Promise.reject(new Error('compileScript builds ABI v2 only: ABI v0 and v1 were deleted (WASM-HOST H13)'));
  return compileScriptV2(source, options);
}
