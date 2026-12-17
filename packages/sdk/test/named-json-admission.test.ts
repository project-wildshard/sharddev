import { expect, test } from 'vitest';
import { isJsonData, isJsonDataWithFileSchemas } from '@wildshard/format/json';
import { nameBlob } from '../src/sharddev/blobs';
import {validateDefinedJson} from '../src/sharddev/sections';
import {encodeCanonicalJson} from '@wildshard/engine/host/immutable';
import {registeredJsonSchema} from '../src/sharddev/formatJsonSchema';
import { fixtureNativeJson } from './fixtures/productFile';
import { createShardFolder } from '@wildshard/engine/game/shardfile/shardFolder';
import { emptyShardfile } from '@wildshard/engine/host/author';

const jsonSchema = { $schema: 'http://json-schema.org/draft-07/schema#', type: 'array', maxItems: 20000,
  items: { type: 'array', minItems: 10, maxItems: 10, items: { type: 'number' } } };
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

test('named JSON retains its byte-bound contract above the custom-section node cap', async () => {
  const value = Array.from({ length: 12000 }, () => Array.from({ length: 10 }, () => 1));
  expect(isJsonData(value)).toBe(false);
  const schemaBytes=new TextEncoder().encode(encodeCanonicalJson(jsonSchema));
  expect(validateDefinedJson(schemaBytes,encode(value))).toEqual(value);
  expect(await fixtureNativeJson(jsonSchema,encode(value))).toEqual(value);
  // A producer can name a temporary document; final output admission, not
  // this in-memory byte helper, enforces its registered shipping identity.
  const transient=nameBlob('data/placements.json','json',encode(value),{jsonSchema});
  expect(transient.bytes).toEqual(encode(value));
  value[9000] = [1];
  expect(() => validateDefinedJson(schemaBytes,encode(value))).toThrow('refuses its schema');
  await expect(fixtureNativeJson(jsonSchema, encode(value))).rejects.toThrow('refuses its schema');
  await expect(fixtureNativeJson(jsonSchema, new TextEncoder().encode('[[-0]]'))).rejects.toThrow('canonical numbers');
});

test('a paced named read pauses between its steps and compiles each schema once', async () => {
  const schema = { ...jsonSchema, maxItems: 4321 }, value = [Array.from({ length: 10 }, (_, i) => i)];
  let pauses = 0;
  const pause = () => { pauses++; return Promise.resolve(); };
  expect(await fixtureNativeJson(schema, encode(value), pause)).toEqual(value);
  expect(pauses).toBe(4); // parse | setup | compile | validate
  pauses = 0;
  expect(await fixtureNativeJson({ ...schema }, encode(value), pause)).toEqual(value);
  expect(pauses).toBe(2); // the same schema text reuses its compiled validator
  pauses = 0;
  expect(await fixtureNativeJson(schema, encode(value), pause)).toEqual(value);
  expect(pauses).toBe(2); // a warm read still pauses after parse and before validation
  await expect(fixtureNativeJson(schema, encode([[1]]), pause)).rejects.toThrow('refuses its schema');
  await expect(fixtureNativeJson(schema, new TextEncoder().encode('[[-0]]'), pause)).rejects.toThrow('canonical numbers');
  await expect(fixtureNativeJson({ ...schema, $schema: 'x' }, encode(value), pause)).rejects.toThrow('bounded draft-07');
  await expect(fixtureNativeJson(schema, encode(value), () => Promise.reject(new Error('Owner disposed')))).rejects.toThrow('Owner disposed');
});

test('each inline schema keeps the existing independent plain-JSON cap', () => {
  const schema = { ...jsonSchema, description: Array.from({ length: 60000 }, () => 'schema') };
  const index = { files: [{ jsonSchema: schema }, { jsonSchema: schema }] };
  expect(isJsonData(index)).toBe(false);
  expect(isJsonDataWithFileSchemas(index)).toBe(true);
  expect(isJsonDataWithFileSchemas({ files: [{ jsonSchema: { ...schema, extra: schema } }] })).toBe(false);
  const accessor = { files: [{ get jsonSchema() { throw new Error('Getter must not run'); } }] };
  expect(isJsonDataWithFileSchemas(accessor)).toBe(false);
});

test("a first-party build's named JSON parses without its schema; an external product's validates", async () => {
  const schema=registeredJsonSchema('models/fixed-draws/shape.json'),good=[{slot:'shape',channels:[],file:'shape.glb'}],bad=[{slot:'shape'}];
  const identity = { slug: 'named-built', name: 'Named built', author: 'Wildshard', revision: 1, seed: 1 };
  const product = (value: unknown, builtJson: boolean) => createShardFolder({ slug: identity.slug, revision: 1, shardfile: emptyShardfile(identity),
    sections: new Map(), files: new Map([['models/fixed-draws/shape.json', { hash: 'a'.repeat(64), url: 'https://example.test/rows', jsonSchema: schema }]]),
    read: () => Promise.resolve(encode(value)), builtJson });
  // the build refuses malformed rows before they reach a product
  expect(() => nameBlob('models/fixed-draws/shape.json', 'json', encode(bad), { jsonSchema: schema })).toThrow('refuses its schema');
  expect(await product(good, true).json('models/fixed-draws/shape.json')).toEqual(good);
  expect(await product(good, false).json('models/fixed-draws/shape.json')).toEqual(good);
  await expect(product(bad, false).json('models/fixed-draws/shape.json')).rejects.toThrow('refuses its schema');
  // a built read still refuses bytes that are not canonical JSON
  await expect(createShardFolder({ slug: identity.slug, revision: 1, shardfile: emptyShardfile(identity), sections: new Map(),
    files: new Map([['models/fixed-draws/shape.json', { hash: 'a'.repeat(64), url: 'https://example.test/rows', jsonSchema: schema }]]),
    read: () => Promise.resolve(new TextEncoder().encode('[[-0]]')), builtJson: true }).json('models/fixed-draws/shape.json')).rejects.toThrow('canonical numbers');
});
