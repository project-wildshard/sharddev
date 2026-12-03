// Compat shim (meta DEV-TOOLS DT3a, Jake D5 2026-12-02). A shard's `.oxlintrc.author.json` written before
// `@wildshard/sdk/lint/author.json` loads this file; it used to bridge to the installed engine's
// lint/wildshard-plugin.js. The author rules now live in this package (`author-plugin.mjs`), so this exports that
// plugin, with no engine installed. Convert the config to the extend (the `wildshard-upgrade` skill) and this file
// is no longer read.
import author, { sdkExportReport } from './author-plugin.mjs';

// Engine's own rules, which an old config still names: each fires only on engine source (engine-words, engine-sides,
// no-inline-ui-string: src/<side>/engine; shard-names: the game layer; no-client-plan-reflection: one game file), never
// on shard or SDK source, so here each checks nothing. `author.json` does not list them.
const ENGINE_ONLY = ['engine-words', 'engine-sides', 'shard-names', 'no-client-plan-reflection', 'no-inline-ui-string'];
const retired = name => ({
  meta: { type: 'problem', docs: { description: `Engine's own rule (${name}): never fires on shard source; drop it from this config` }, schema: [] },
  create() { return {}; },
});

const plugin = { ...author, rules: { ...Object.fromEntries(ENGINE_ONLY.map(name => [name, retired(name)])), ...author.rules } };
export { sdkExportReport };
export default plugin; // oxlint loads a JS plugin from its default export
