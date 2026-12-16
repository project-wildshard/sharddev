// HOST-AUDIT S step: a project shard adds the newer rows to its output with withHostRows: the model library (HA11) and any
// other platform section through its defining parser, held documents (HA14) as named files checked by their class.
import { expect, test } from 'vitest';
import { pngFromPixels } from './bake/imageBlob';
import { HELD_DOCUMENT_CLASSES, heldDocument, heldDocumentName, modelFile, modelLibraryFiles, withHostRows } from './hostRows';
import { emitPlatformSections } from './platformSections';

const LIBRARY = { models: [{ id: 'poster', card: { image: 'ui/poster.png', size: [1, 1], facing: 'camera' } }] };
const POSTER = modelFile('ui/poster.png', pngFromPixels({ width: 1, height: 1, pixels: new Uint8ClampedArray([200, 40, 40, 255]) }));

test('withHostRows adds models/library beside the sections a project writes, and refuses one written twice', () => {
  const own = { platform: emitPlatformSections(new Map([['world/tags', { tags: [{ id: 'dock', meaning: 'a boat ties up here' }] }]])) };
  const output = withHostRows(own, { models: LIBRARY as never, files: [POSTER] });
  expect(output.platform?.sections.map((row) => row.name)).toEqual(['models/library', 'world/tags']);
  expect(output.namedFiles?.map((file) => file.name)).toEqual(['ui/poster.png']);
  expect([...output.platform?.files.keys() ?? []]).toEqual(['sections/models/library.json', 'sections/world/tags.json']);
  expect(withHostRows(own, {})).toBe(own);
  expect(() => withHostRows(output, { models: LIBRARY as never })).toThrow(/models\/library is written twice/u);
  expect(() => withHostRows({}, { models: LIBRARY as never, sections: new Map([['models/library', LIBRARY]]) })).toThrow(/written twice/u);
});

test('every file a library row names is held under that exact name, or the build refuses as engine 0.1.130 does', () => {
  expect(modelLibraryFiles(LIBRARY as never)).toEqual([{ file: 'ui/poster.png', at: 'models/library poster card image' }]);
  // HA11 (format 0.101): a variant's own far image is a file the row names too
  const far = { models: [{ id: 'pine', file: 'm/pine.glb', far: { kind: 'card', file: 'm/pine-far.png' }, variants: [{ id: 'snow', far: { file: 'm/pine-snow-far.png' } }] }] };
  expect(modelLibraryFiles(far as never).map((row) => row.at)).toEqual(['models/library pine file', 'models/library pine far', 'models/library pine variant snow far']);
  expect(() => withHostRows({}, { models: LIBRARY as never })).toThrow(/models\/library poster card image names ui\/poster.png, which the build does not hold/u);
  expect(() => modelFile('ui/poster.txt', new Uint8Array([1]))).toThrow(/a .glb, .ktx2 or image/u);
});

test('a held document is named by its class and checked by that class\'s contract', () => {
  expect(HELD_DOCUMENT_CLASSES).toEqual(['bow', 'firearm', 'launcher', 'blade', 'polearm', 'grapple']); // format 0.118 adds the launcher
  expect(heldDocumentName('bow', 'longbow')).toBe('items/held/bow/longbow.json');
  expect(() => heldDocumentName('crossbow' as never, 'x')).toThrow(/Unknown held class/u);
  expect(() => heldDocument('bow', 'longbow', { nope: true })).toThrow();
});
