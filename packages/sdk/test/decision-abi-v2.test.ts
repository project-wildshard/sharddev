import { expect, test } from 'vitest';
import { compileDecisionScripts } from '../src/sharddev/buildDecisionScripts';
import { decisionContract } from '@wildshard/format/decisionFrameV2';
import { admitScriptContract } from '@wildshard/format/scriptContract';

// WASM-HOST H13: a decision row ported to abi '2.0' ships an ABI v2 sim module from the same authored source and
// bindings; only abi '1.0' rows still build the v1 module, until v1 leaves (R2-09). Engine's decision-v2-parity test
// proves the two behave the same.
const row = { id: 'test.pack', abi: '2.0', side: 'sim', module: `blobs/wasm/${'0'.repeat(64)}.wasm`, source: 'behaviour/pack.as',
  binding: { shard: true }, onFail: 'hold', on: ['start', 'tick'], tick: 10, reads: ['random', 'nearestPlayer'], commands: ['field'],
  actors: { a: 'actor.a' }, fields: { phase: 'phase' }, stateVersion: 1, state: [{ name: 'step', type: 'i32', default: 0, scope: 'binding' }], params: { wake: 3 } };
const registries = { actors: new Map([['actor.a', 1]]), fields: new Map([['phase', 4]]) };
const source = `import {Actor,Field,Read,Do,State,Params} from './generated/testPack';
export function onStart():void{State.step=i32(Read.random()*4);}
export function onTick(dt:f64):void{if(Read.nearestPlayer(Actor.a)!=0&&State.step<Params.wake)Do.field(Actor.a,Field.phase,f64(State.step));}`;

test('an abi 2.0 decision row ships an ABI v2 sim module that imports only its memory', async () => {
  const built = await compileDecisionScripts([row], registries, new Map([['behaviour/pack.as', source]]), { asLineCeiling: 10 });
  const script = built.rows[0], blob = built.blobs[0];
  if (script === undefined || blob === undefined) throw new Error('Missing pack program');
  expect(script.abi).toBe('2.0');
  expect(blob.script).toEqual(decisionContract(script));
  expect(() => admitScriptContract(blob.bytes, decisionContract(script))).not.toThrow();
  const module = new WebAssembly.Module(Uint8Array.from(blob.bytes));
  expect(WebAssembly.Module.imports(module).map(entry => `${entry.module}.${entry.name}`)).toEqual(['env.memory']);
  expect(WebAssembly.Module.exports(module).map(entry => entry.name)).toEqual(expect.arrayContaining(['ws_abi', 'ws_init', 'ws_io', 'ws_step']));
});

test('a source with an undeclared handler fails the abi 2.0 build', async () => {
  const broken = `${source}\nexport function onStop():void{Do.field(Actor.a,Field.phase,1);}`;
  await expect(compileDecisionScripts([row], registries, new Map([['behaviour/pack.as', broken]]), { asLineCeiling: 10 })).rejects.toThrow();
});

// HA26: `despawn` names the owned form that takes its place (engine AC6), the shifter's man-to-beast; omitted, it is 0.
test('a despawn names the form that takes its place, and one form alone compiles as before', async () => {
  const shift = { ...row, id: 'test.shift', source: 'behaviour/shift.as', reads: [], commands: ['despawn'], actors: { a: 'actor.a', b: 'actor.b' }, fields: {} };
  const both = `import {Actor,Do} from './generated/testShift';
export function onStart():void{Do.despawn(Actor.b);}
export function onTick(dt:f64):void{Do.despawn(Actor.a,Actor.b);}`;
  const built = await compileDecisionScripts([shift], { actors: new Map([['actor.a', 1], ['actor.b', 2]]) }, new Map([['behaviour/shift.as', both]]), { asLineCeiling: 10 });
  expect(built.generated.get('behaviour/generated/testShift.ts')).toContain('static despawn(actor:i32,next:i32=0):void{core.command(6,actor,f64(next));}');
  expect(built.blobs).toHaveLength(1);
});

// HOST-AUDIT HA15 (format 0.106): a camp's herd wanders to a goal (camp.goal 29, r 0 lets go), its group centre moves
// (camp.centre 30), and a row reads a weather channel now (weatherChannel 31): the forest's rain shelter, ported.
test('camp.goal, camp.centre and weatherChannel bind for an abi 2.0 row', async () => {
  const shelter = { ...row, id: 'test.shelter', source: 'behaviour/shelter.as', reads: ['weatherChannel'], commands: ['camp.goal', 'camp.centre'],
    actors: {}, fields: {}, spawns: { deer: 'camp.deer' } };
  const text = `import {Spawn,Read,Do} from './generated/testShelter';
export function onStart():void{Do.campCentre(Spawn.deer,1,2);}
export function onTick(dt:f64):void{if(Read.weatherChannel(1)>0.3)Do.campGoal(Spawn.deer,30,40,3.5);else Do.campGoal(Spawn.deer,0,0,0);}`;
  const built = await compileDecisionScripts([shelter], { spawns: new Map([['camp.deer', 3]]) }, new Map([['behaviour/shelter.as', text]]), { asLineCeiling: 10 });
  const generated = built.generated.get('behaviour/generated/testShelter.ts') ?? '';
  expect(generated).toContain('static campGoal(camp:i32,x:f64,z:f64,r:f64):void{core.command(29,camp,x,z,r);}');
  expect(generated).toContain('static campCentre(camp:i32,x:f64,z:f64):void{core.command(30,camp,x,z);}');
  expect(generated).toContain('static weatherChannel(channel:i32):f64{return core.read(31,f64(channel));}');
  const script = built.rows[0], blob = built.blobs[0];
  if (script === undefined || blob === undefined) throw new Error('Missing shelter program');
  expect(() => admitScriptContract(blob.bytes, decisionContract(script))).not.toThrow();
});
