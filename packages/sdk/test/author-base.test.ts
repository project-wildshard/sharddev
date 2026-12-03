// Meta DEV-TOOLS DT3a (Jake D5, D6): `lint/author.json` is the author lint base a shard repo extends. It loads the SDK's
// own plugins (no engine installed), turns every author rule on, and names no rule either plugin lacks; the old
// `engine-plugin.mjs` path still loads every rule an unconverted config names.
// oxlint-disable-next-line import/no-nodejs-modules -- Read the shipped base config.
import { readFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the base beside this package's lint plugins.
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import author from '../lint/author-plugin.mjs';
import shim from '../lint/engine-plugin.mjs';
import sdk from '../lint/sdk-plugin.mjs';

const LINT = resolve(import.meta.dirname, '../lint');
/** JSON with comments and trailing commas, as oxlint reads it. */
const jsonc = (text: string): unknown => JSON.parse(text.replaceAll(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/gu, (_m, string: string | undefined) => string ?? '').replaceAll(/,(\s*[}\]])/gu, '$1'));
interface Config { jsPlugins: string[]; rules: Record<string, unknown>; overrides: { files: string[]; rules?: Record<string, unknown> }[] }
const base = jsonc(readFileSync(resolve(LINT, 'author.json'), 'utf8')) as Config;
const named = [base.rules, ...base.overrides.map(entry => entry.rules ?? {})].flatMap(rules => Object.keys(rules));
// Engine's own rules: none fires on shard source, so the base leaves them out and the shim makes them no-ops.
const ENGINE_ONLY = ['engine-words', 'engine-sides', 'shard-names', 'no-client-plan-reflection', 'no-inline-ui-string'];

test('the base loads only this package\'s plugins', () => {
  expect(base.jsPlugins).toEqual(['./author-plugin.mjs', './sdk-plugin.mjs']);
  expect(JSON.stringify(base)).not.toMatch(/@wildshard\/engine|wildshard-plugin/u);
});

test('every author rule is on in the base, and every rule it names exists', () => {
  const on = new Set(named);
  for (const rule of Object.keys(author.rules)) expect(on, rule).toContain(`wildshard/${rule}`);
  for (const name of named.filter(rule => rule.startsWith('wildshard/'))) expect(Object.keys(author.rules)).toContain(name.slice('wildshard/'.length));
  for (const name of named.filter(rule => rule.startsWith('wildshard-sdk/'))) expect(Object.keys(sdk.rules)).toContain(name.slice('wildshard-sdk/'.length));
  for (const rule of ENGINE_ONLY) expect(on, rule).not.toContain(`wildshard/${rule}`);
});

test('the old engine-plugin path loads every author rule and stubs engine\'s own', () => {
  expect(Object.keys(shim.rules).toSorted()).toEqual([...Object.keys(author.rules), ...ENGINE_ONLY].toSorted());
  for (const rule of Object.keys(author.rules)) expect(shim.rules[rule]).toBe(author.rules[rule]);
});
