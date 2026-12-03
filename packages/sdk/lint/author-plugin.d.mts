declare const plugin: { readonly meta: { readonly name: string }; readonly rules: Readonly<Record<string, object>> };
/** A public-index report that names a real SDK export (a bundler `?query` aside). */
export declare function sdkExportReport(message: string | undefined): boolean;
/** `export const NAME = '…'` read from a relative or exported SDK module, or null. */
export declare function importedConst(fromFile: string, source: string, name: string): string | null;
export default plugin;
