// HOST-AUDIT S step: a scene shard writes the rows the format took in 0.92 and 0.93, each as the format's own row.
// world.weather is a plain weather row with its climate (HA9, `world/weather`); world.style the one look style (HA7,
// `look.style`); world.widget a widget the engine draws (HA28, `ui/ui` `widgets`); world.model a model library row (HA11,
// `models/library`); world.held an item's held document (HA14, `items/held/<class>/<id>.json`).
import { expect, test } from 'vitest';
import { parse } from 'valibot';
import { ModelLibrarySchema } from '@wildshard/format/modelLibrary';
import { lowerShard } from './lower';
import { compileShardfile } from './shardfile';
import { hashImmutableBytes } from '../immutable';
import { heldDocumentName } from '../hostRows';
import { pngFromPixels } from '../bake/imageBlob';
import type { ProjectGenerationContext } from '../projectGeneration';

const POSTER = { 'ui/poster.png': pngFromPixels({ width: 1, height: 1, pixels: new Uint8ClampedArray([200, 40, 40, 255]) }) };
const ctx = { asset: hashImmutableBytes } as unknown as ProjectGenerationContext;
const CALM = { overcast: 0, rain: 0, wet: 0, wind: 0.1, fog: 0 };
const WEATHER = {
  id: 'sky', states: [{ id: 'clear', next: 'clear', length: [60, 120] as [number, number], numbers: CALM }], initial: CALM, soak: 0.1, dry: 0.1, modes: [],
  climate: { channels: [{ id: 'dust', rest: 0 }] },
};

test('world.weather, style, widget and model write the format\'s rows where it reads them', async () => {
  const scene = lowerShard({ slug: 'host', name: 'Host' }, (world) => {
    world.spawn(0, 0, 0);
    world.weather(WEATHER);
    world.style({ lighting: { preset: 'toon' }, masks: ['ink'] });
    world.widget({ kind: 'theme', id: 'theme', palette: { accent: '#c08040' }, frame: 'paper' });
    world.model({ id: 'poster', card: { image: 'ui/poster.png', size: [1, 1], facing: 'camera' } }, POSTER);
  });
  const { shard, output } = await compileShardfile(scene, ctx);
  expect(shard.rows.weather.map((row) => 'climate' in row ? row.climate : null)).toEqual([{ channels: [{ id: 'dust', rest: 0 }] }]);
  expect(shard.look.style).toEqual({ lighting: { preset: 'toon' }, masks: ['ink'] });
  expect(shard.widgets?.map((row) => [row.kind, row.id])).toEqual([['theme', 'theme']]);
  const bytes = output.platform?.files.get('sections/models/library.json');
  expect(bytes).toBeDefined();
  expect(parse(ModelLibrarySchema, JSON.parse(new TextDecoder().decode(bytes))).models.map((row) => row.id)).toEqual(['poster']);
  const bare = await compileShardfile(lowerShard({ slug: 'bare', name: 'Bare' }, (world) => { world.spawn(0, 0, 0); }), ctx);
  expect(bare.shard.look.style).toBeUndefined();
  expect(bare.output.platform?.files.has('sections/models/library.json') ?? false).toBe(false);
});

test('one look style, held documents checked as their class, and a section written once', async () => {
  expect(() => lowerShard({ slug: 's', name: 's' }, (world) => {
    world.style({ lighting: { preset: 'pbr' } }); world.style({ lighting: { preset: 'toon' } });
  })).toThrow(/world.style is called twice/u);
  expect(heldDocumentName('blade', 'sabre')).toBe('items/held/blade/sabre.json');
  expect(() => lowerShard({ slug: 's', name: 's' }, (world) => { world.held('blade', 'sabre', { nope: true }); })).toThrow(/not a blade/u);
  const scene = lowerShard({ slug: 'twice', name: 'Twice' }, (world) => {
    world.spawn(0, 0, 0); world.model({ id: 'poster', card: { image: 'ui/poster.png', size: [1, 1], facing: 'camera' } }, POSTER);
  });
  await expect(compileShardfile(scene, ctx, { sections: new Map([['models/library', { models: [] }]]) })).rejects.toThrow(/models\/library is written twice/u);
});

const LEVELS = {
  version: 1, top: 5, xp: [100, 250, 500, 900],
  bands: [{ id: 'novice', from: 1, label: 'Novice' }, { id: 'veteran', from: 4, label: 'Veteran', colour: 16_755_200 }],
  con: [{ diff: -3, colour: 8_421_504, label: 'trivial' }, { diff: 0, colour: 16_777_215, label: 'even' }, { diff: 3, colour: 16_711_680, label: 'deadly' }],
  sources: [{ kind: 'kill', xp: 10, scale: 'level' }, { kind: 'quest', xp: 100 }],
} as const;
const CAMP = { id: 'ridge-wolves', species: 'wolf', count: { min: 3, max: 5 }, area: { kind: 'ring', at: [10, -20], inner: 4, outer: 18 } } as const;

test('world.levels writes player/levels; world.camp, population, pages and levels are each the format\'s row', async () => {
  const scene = lowerShard({ slug: 'levels', name: 'Levels' }, (world) => { world.spawn(0, 0, 0); world.levels(structuredClone(LEVELS) as never); });
  const { output } = await compileShardfile(scene, ctx);
  const bytes = output.platform?.files.get('sections/player/levels.json');
  expect(JSON.parse(new TextDecoder().decode(bytes)) as unknown).toEqual(LEVELS);
  const camps = lowerShard({ slug: 'camps', name: 'Camps' }, (world) => {
    world.camp(CAMP as never); world.camp({ ...CAMP, id: 'den-wolves' } as never); world.population({ seed: 3, slots: 12 } as never);
  });
  expect(camps.host?.camps?.map((row) => row.id)).toEqual(['ridge-wolves', 'den-wolves']);
  expect(camps.host?.population).toEqual({ seed: 3, slots: 12 });
  // HA15 (format 0.100): limbPoses rows, in the order declared
  const posed = lowerShard({ slug: 'posed', name: 'Posed' }, (world) => { world.limbPoses({ id: 'a' } as never); world.limbPoses({ id: 'b' } as never); });
  expect(posed.host?.limbPoses?.map((row) => row.id)).toEqual(['a', 'b']);
  for (const name of ['population', 'pages', 'levels', 'senses'] as const) {
    expect(() => lowerShard({ slug: 's', name: 's' }, (world) => { world[name]({} as never); world[name]({} as never); })).toThrow(new RegExp(`world.${name} is called twice`, 'u'));
  }
});

// HA9: a climate channel's `field` is a host f64 field; a scene shard gets it declared (as world.field's are) unless its
// extend declares it, and the build parses the climate before extend runs
test('a climate channel\'s field is declared for the scene, or taken from extend', async () => {
  const fielded = { ...WEATHER, climate: { channels: [{ id: 'glow', rest: 0.25, range: [0, 1] as [number, number], ease: 0.2, easing: 'linear' as const, field: 'host.glow' }] } };
  const scene = lowerShard({ slug: 'host', name: 'Host' }, (world) => { world.spawn(0, 0, 0); world.weather(fielded); });
  const host = (shard: { state: { shared: readonly { id: number; name: string }[] } }): unknown[] => shard.state.shared.filter((f) => f.id >= 6501);
  expect(host((await compileShardfile(scene, ctx)).shard)).toEqual([{ id: 6501, name: 'host.glow', type: 'f64', privacy: 'host', default: 0.25, min: 0, max: 1 }]);
  const own = { id: 6501, name: 'host.glow', type: 'f64', privacy: 'host', default: 0.25, min: 0, max: 1 } as const;
  const { shard } = await compileShardfile(scene, ctx, { extend: (data) => {
    expect(data.state.shared.some((f) => f.name === 'host.glow')).toBe(false);
    return { ...data, state: { ...data.state, shared: [own, ...data.state.shared] } };
  } });
  expect(shard.state.shared.filter((f) => f.name === 'host.glow')).toEqual([own]);
});
