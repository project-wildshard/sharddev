// HOST-AUDIT prepare-checks: Driftwood's fish stage named a geometry's build name, not a declared draw slot, and passed
// check before the client's prepare refused it ("Undeclared fixed draw: reef-fish").
import { expect, test } from 'vitest';
import { declaredDrawSlots, requiredPoseJoints, stageSlotRefusals, stageSlots } from '../../../sdk/src/sharddev/prepareChecks';

const library = { id: 'x.island', draws: [{ slot: 'gull', file: 'a.glb', channels: [] }, { slot: 'fish', file: 'b.glb', channels: [] }] };
const plan = (...stages: unknown[]) => ({ features: [{ kind: 'strings.register' }, { kind: 'world.assembly', library: 'x.island', rows: { stages } }] });
const sections = (stages: unknown[]): Map<string, unknown> => new Map<string, unknown>([['models/island-library', library], ['client/plan', plan(...stages)]]);

test('declared slots are the draws of every models section', () => {
  expect([...declaredDrawSlots(sections([]))]).toEqual(['gull', 'fish']);
});

test('a stage drawing a declared slot passes, in each stage kind', () => {
  expect(stageSlotRefusals(sections([
    { kind: 'ambient-flock', id: 'a.gulls', draw: { slot: 'gull', look: 'l', castShadow: true } },
    { kind: 'drawn-models', id: 'a.signs', models: [{ id: 'one', draw: 'fish' }] },
    { kind: 'rope-deck', id: 'a.bridge', site: { draws: { specimen: 'gull', world: 'fish' } } },
    { kind: 'streamed-cover', id: 'a.cover', draws: { rock: 'gull' } },
    { kind: 'site', id: 'a.hut', life: { cloud: { draw: 'fish' } } },
  ]))).toEqual([]);
});

test('a stage naming an undeclared slot refuses, naming the stage and the slot', () => {
  const refused = stageSlotRefusals(sections([{ kind: 'ambient-flock', id: 'driftwood.fish', draw: { slot: 'reef-fish', look: 'l', castShadow: false } }]));
  expect(refused).toEqual([{ code: 'undeclared-fixed-draw', message: expect.stringMatching(/^stage driftwood\.fish draws slot 'reef-fish', which no fixed draw declares/u) }]);
  expect(stageSlotRefusals(sections([{ kind: 'drawn-models', id: 'a.signs', models: [{ id: 'one', draw: 'fish' }, { id: 'two', draw: 'sign:south' }] }]))
    .map(row => row.message)).toEqual([expect.stringContaining("'sign:south'")]);
  expect(stageSlots({ kind: 'water-surface', id: 'w' })).toEqual([]);
});

test('a shard with no client plan or no world assembly has nothing to refuse', () => {
  expect(stageSlotRefusals(new Map())).toEqual([]);
  expect(stageSlotRefusals(new Map<string, unknown>([['client/plan', { features: [{ kind: 'world.scenes' }] }]]))).toEqual([]);
});

test('a slot declared in a JSON file of fixed-draw rows counts, a JSON file of anything else does not', () => {
  const rows = new TextEncoder().encode(JSON.stringify([{ slot: 'trophy:a', channels: [], file: 'x.glb' }]));
  const other = new TextEncoder().encode(JSON.stringify([{ slot: 'not-a-draw' }]));
  const files = [{ hash: 'h1', kind: 'json' }, { hash: 'h2', kind: 'json' }, { hash: 'h3', kind: 'glb' }];
  const assets = new Map([['h1', rows], ['h2', other], ['h3', rows]]);
  expect([...declaredDrawSlots(new Map(), files, assets)]).toEqual(['trophy:a']);
  const models = new Map<string, unknown>([['client/plan', plan({ kind: 'drawn-models', id: 't', models: [{ id: 'a', draw: 'trophy:a' }] })]]);
  expect(stageSlotRefusals(models, files, assets)).toEqual([]);
  expect(stageSlotRefusals(models)).toHaveLength(1);
});

test('only the quadruped names joints the pose needs', () => {
  expect(requiredPoseJoints('biped')).toEqual([]);
  expect(requiredPoseJoints('quadruped')).toEqual(expect.arrayContaining(['neck1', 'tail', 'BR_hock']));
  expect(requiredPoseJoints('quadruped')).not.toContain('earL');
});
