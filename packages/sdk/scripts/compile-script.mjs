/** Repository compatibility wrapper for the SDK's pinned portable compiler. */
import { compileScript as compile } from '@wildshard/sdk/compileScript';

/** Compile ABI v2 source with the same SDK implementation used by outside authors (ABI v0 and v1 were deleted, H13).
 * @param {string} source @param {import('@wildshard/sdk/compileScript').CompileScriptOptions} [options] */
export function compileScript(source, options = {}) { return compile(source, options); }
