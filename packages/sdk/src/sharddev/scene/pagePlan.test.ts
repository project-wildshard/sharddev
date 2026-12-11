// FORMAT-PRUNE FP49: world.field and world.emitter lower to a scene shard's page plan (format `client/plan`): one
// `weather.fields` row over a quest's flags and one `light.emitters` row of lights the page owns, never look lamps.
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { parseClientPlan } from '@wildshard/format/clientPlan';
import { flicker, animate } from './author';
import { lowerShard } from './lower';
import { EMITTER_CLOCK, SCENE_FIELD_BASE, scenePagePlan, withPageFields } from './shardfile';

const lanterns = ['fen.lantern.1', 'fen.lantern.2'];
const build = (field?: string) => (world: Parameters<Parameters<typeof lowerShard>[1]>[0]): void => {
  world.field('fen.glow', { quest: 'fen.lit', else: 0.25, rate: 0.2, steps: [{ when: { all: ['fen.lit'] }, value: 1 }, { when: { count: { of: lanterns, atLeast: 1 } }, value: 0.6 }] });
  world.part('shrine', (part) => {
    const light = new THREE.PointLight(new THREE.Color('#7fe8ff'), 18, 22, 2); light.position.set(0, 4.6, -70);
    part.add(animate(light, flicker({ rate: 0.4, amount: 0.15 })));
    world.emitter('fen.shrine', light, field === undefined ? {} : { field });
    part.add(new THREE.PointLight(new THREE.Color('#ffb347'), 8, 12, 2));
  });
};

test('a field and an emitter lower to anchored rows; the emitter light leaves the look lamps', () => {
  const scene = lowerShard({ slug: 'fen', name: 'Fen' }, build('fen.glow'));
  expect(scene.anchored.fields).toEqual([{ id: 'fen.glow', quest: 'fen.lit', min: 0, max: 1, else: 0.25, rate: 0.2,
    steps: [{ when: { all: ['fen.lit'] }, value: 1 }, { when: { count: { of: lanterns, atLeast: 1 } }, value: 0.6 }] }]);
  const [emitter] = scene.anchored.emitters ?? [];
  expect(emitter).toMatchObject({ id: 'fen.shrine', at: [0, 4.6, -70], colour: 0x7f_e8_ff, distance: 22, decay: 2, initially: true, field: 'fen.glow' });
  // the look lamp's flicker curve, as two waves over a lowered base
  expect(emitter?.gain).toBeCloseTo(18 * (1 - 0.075), 3);
  expect(emitter?.waves).toHaveLength(2);
  const lamps = scene.parts.flatMap((part) => part.lights.filter((light) => light.kind === 'point'));
  expect(lamps.map((lamp) => lamp.intensity)).toEqual([8]);
});

test('the page plan carries both rows; without a field the format admits it today', () => {
  const plain = scenePagePlan(lowerShard({ slug: 'fen', name: 'Fen' }, build()).anchored);
  const plan = parseClientPlan(plain);
  expect(plan.features.map((feature) => feature.kind)).toEqual(['weather.fields', 'light.emitters']);
  const emitters = plan.features.find((feature) => feature.kind === 'light.emitters');
  expect(emitters?.kind === 'light.emitters' ? emitters.rows.clock : null).toBe(EMITTER_CLOCK);
  const followed = scenePagePlan(lowerShard({ slug: 'fen', name: 'Fen' }, build('fen.glow')).anchored) as { features: { kind: string; rows: { rows?: { field?: string }[] } }[] };
  expect(followed.features[1]?.rows.rows?.[0]?.field).toBe('fen.glow');
  expect(scenePagePlan({ triggers: [], interactions: [] })).toBeNull();
});

test('an emitter must follow a declared field, and a field keeps every value in its range', () => {
  expect(() => lowerShard({ slug: 'fen', name: 'Fen' }, (world) => {
    const light = new THREE.PointLight(); world.scene.add(light); world.emitter('fen.lamp', light, { field: 'fen.none' });
  })).toThrow(/no world.field or world.weather climate channel declares/u);
  expect(() => lowerShard({ slug: 'fen', name: 'Fen' }, (world) => {
    world.field('fen.glow', { quest: 'q', else: 2, rate: 1, steps: [] });
  })).toThrow(/outside 0 to 1/u);
});

test('the fields and the emitter clock are host f64 state past the scene lane ids', () => {
  const scene = lowerShard({ slug: 'fen', name: 'Fen' }, build('fen.glow'));
  const shard = withPageFields({ state: { shared: [{ id: 6001, name: 'fen.lights' }], player: [{ id: 6501, name: 'fen.fuel' }] } }, scene.anchored);
  expect(shard.state.shared.slice(1)).toEqual([
    { id: 6502, name: 'fen.glow', type: 'f64', privacy: 'host', default: 0.25, min: 0, max: 1 },
    { id: 6503, name: EMITTER_CLOCK, type: 'f64', privacy: 'host', default: 0, min: 0 },
  ]);
  expect(SCENE_FIELD_BASE).toBe(6501);
  const none = { state: { shared: [], player: [] } };
  expect(withPageFields(none, { triggers: [], interactions: [] })).toBe(none);
  expect(() => withPageFields({ state: { shared: [{ id: 1, name: 'fen.glow' }], player: [] } }, scene.anchored)).toThrow(/declared twice/u);
});

// HA9: a field a world.weather climate channel writes is a field an emitter follows, lowering to the same emitter row
test('an emitter may follow the field a weather climate channel writes, as it follows a world.field', () => {
  const calm = { overcast: 0, rain: 0, wet: 0, wind: 0, fog: 0 };
  const climate = (field: string) => (world: Parameters<Parameters<typeof lowerShard>[1]>[0]): void => {
    world.weather({ id: 'sky', states: [{ id: 'calm', next: 'calm', length: [60, 60], numbers: calm }], initial: calm, soak: 0, dry: 0, modes: [],
      climate: { channels: [{ id: 'fen-glow', rest: 0.25, range: [0, 1], ease: 0.2, easing: 'linear', field }],
        holds: [{ id: 'fen-glow.lit', while: { all: ['fen.lit'] }, quest: 'fen.lit', values: { 'fen-glow': 1 }, priority: 1 }] } });
    world.part('shrine', (part) => {
      const light = new THREE.PointLight(new THREE.Color('#7fe8ff'), 18, 22, 2); light.position.set(0, 4.6, -70);
      part.add(animate(light, flicker({ rate: 0.4, amount: 0.15 })));
      world.emitter('fen.shrine', light, { field: 'fen.glow' });
    });
  };
  const weathered = lowerShard({ slug: 'fen', name: 'Fen' }, climate('fen.glow')), fielded = lowerShard({ slug: 'fen', name: 'Fen' }, build('fen.glow'));
  expect(weathered.anchored.fields).toBeUndefined();
  expect(weathered.anchored.emitters).toEqual(fielded.anchored.emitters);
  const plan = scenePagePlan(weathered.anchored) as { features: { kind: string }[] }, full = scenePagePlan(fielded.anchored) as { features: { kind: string }[] };
  expect(plan.features).toEqual(full.features.filter((feature) => feature.kind === 'light.emitters'));
  // the channel's host field takes the first scene id (declared here, or by the shard itself), the emitter clock the next
  const rows = { weather: [{ climate: { channels: [{ id: 'fen-glow', rest: 0.25, field: 'fen.glow' }] } }] };
  const declared = withPageFields({ state: { shared: [], player: [] }, rows }, weathered.anchored);
  expect(declared.state.shared).toEqual([{ id: 6501, name: 'fen.glow', type: 'f64', privacy: 'host', default: 0.25, min: 0, max: 1 },
    { id: 6502, name: EMITTER_CLOCK, type: 'f64', privacy: 'host', default: 0, min: 0 }]);
  const own = withPageFields({ state: { shared: [{ id: SCENE_FIELD_BASE, name: 'fen.glow' }], player: [] }, rows }, weathered.anchored);
  expect(own.state.shared.map((f) => [f.id, f.name])).toEqual([[6501, 'fen.glow'], [6502, EMITTER_CLOCK]]);
  // an extend that drops the channel leaves the emitter following nothing
  expect(() => withPageFields({ state: { shared: [], player: [] }, rows: { weather: [] } }, weathered.anchored)).toThrow(/which the built shard does not declare/u);
  // a channel that writes another field does not declare this one
  expect(() => lowerShard({ slug: 'fen', name: 'Fen' }, climate('fen.other'))).toThrow(/follows field fen.glow, which no world.field or world.weather climate channel declares/u);
});
