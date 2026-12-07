import { expect,test } from 'vitest';
import { Rng } from '@wildshard/format/seededRng';
import { prepareV2Rng,type V2RngInput } from '@wildshard/format/scriptRngV2';
import { layoutV2,writeV2Frame,validateV2Frame } from '@wildshard/format/scriptWireV2';
import { prepareV2Observations } from '@wildshard/engine/script/observationsV2';
import { ScriptModuleV2 } from '@wildshard/engine/script/moduleV2';
import { compileSimV2 } from '../test/compileSimV2';

const layout = layoutV2(1024,1,new Map([[1,1],[2,2],[3,2],[5,1],[21,2],[22,2]]));
function at(kind: number): number { const region = layout.regions[kind-1];if (region === undefined) throw new Error('Missing RNG fixture bank');return layout.io+region.offset; }
const inputs: readonly V2RngInput[] = [
  { binding: 1,stream: 1,algorithm: 1,state: [0xffffffff,42,1,0,0,0] },
  { binding: 1,stream: 2,algorithm: 2,state: [123,456,2**32-1,2**40+3,2**41+7,0] },
];
let bytes: Promise<Uint8Array> | undefined;
async function fixture() {
  bytes ??= compileSimV2(`import * as ws from './sdk/as/wsV2';export function onBinding():void{for(let i=0;i<20;i++){ws.setState(0,ws.random(1));ws.setState(1,ws.random(2));}}`,{ io: 1024,ioBytes: layout.bytes });
  const module = new ScriptModuleV2(await bytes,{ seed: [1,2],initFuel: 10000,ioBytes: layout.bytes,output: [{ offset: at(3),count: 2,width: 8 }] });
  const observations = prepareV2Observations(layout,0,{ bindings: [{ identity: 'a',handle: 1,self: 0,player: 0,observed: new Set(),enabled: true,due: true,divisor: 6,fuel: 400000,previousTick: 0,currentTick: 0,state: [0,0],parameters: [],fields: [],sample: { atTick: 0,target: 0 } }],players: [],edges: [],events: [],actions: new Set(),eventKinds: new Set() });
  const rng = prepareV2Rng(layout,inputs), counts = new Map(observations.counts);counts.set(21,rng.count);
  function run() {
    const frame: { authority: ReturnType<typeof writeV2Frame> | undefined } = { authority: undefined };
    return module.step(0,400000,view => {
      frame.authority = writeV2Frame(view,layout,{ lane: 1,module: 1,sequence: 1,tick: 0,due: 1 },counts);observations.write(view);new Uint8Array(view.buffer,at(21),rng.bytes.length).set(rng.bytes);
    },view => {
      if (frame.authority === undefined) throw new Error('Missing RNG fixture authority');
      const outputCounts = validateV2Frame(view,layout,frame.authority);
      return { values: [view.getFloat64(at(3),true),view.getFloat64(at(3)+8,true)],rng: rng.readCandidate(view,outputCounts[21] ?? 0,new Set([1])) };
    });
  }
  return { module,rng,run };
}

test('guest Mulberry32 reproduces the native continuation and repeated calls rewind the borrowed bank', async () => {
  const f = await fixture(), native = new Rng(42);native.restore({ version: 1,state: 0xffffffff,initial: 42,scrambledFork: true });
  let last = 0;for (let i = 0; i < 20; i++) last = native.next();
  const a = f.run().value, b = f.run().value;
  expect(a).toEqual(b);expect(a.values[0]).toBe(last);expect(a.rng[0]).toEqual({ ...inputs[0],draws: 20,state: [native.snapshot().state,42,1,0,0,0] });
  expect(inputs[0]?.state[0]).toBe(0xffffffff);
});


test('candidate RNG refuses forged seeds, counters, owners and inactive draws atomically', async () => {
  const f = await fixture();f.run();const view = new DataView(f.module.memory.buffer), original = new Uint8Array(view.buffer).slice();
  for (const [offset,value] of [[0,2],[4,99],[8,2],[16,12],[24,99],[32,0]]) {
    new Uint8Array(view.buffer).set(original);
    if (offset === undefined || value === undefined) throw new Error('Invalid fixture mutation');
    if (offset < 16) view.setUint32(at(22)+offset,value,true);else view.setFloat64(at(22)+offset,value,true);
    expect(() => f.rng.readCandidate(view,2,new Set([1]))).toThrow();
  }
  new Uint8Array(view.buffer).set(original);expect(() => f.rng.readCandidate(view,1,new Set([1]))).toThrow();expect(() => f.rng.readCandidate(view,2,new Set())).toThrow();
  expect(() => prepareV2Rng(layout,[...inputs,inputs[0] ?? inputs[1] ?? { binding: 0,stream: 0,algorithm: 1,state: [0,0,0,0,0,0] }])).toThrow();
  expect(() => prepareV2Rng(layout,[{ binding: 1,stream: 1,algorithm: 2,state: [0,0,Number.MAX_SAFE_INTEGER+1,1,0,0] }])).toThrow();
});

test('zero and single-stream banks stay detached through later preparation and exact no-draw replay',()=>{
  const state:[number,number,number,number,number,number]=[17,23,-0,0,0,0];
  const input={binding:1,stream:1,algorithm:1 as const,state};
  const first=prepareV2Rng(layout,[input]),saved=first.bytes.slice();
  input.binding=2;state[0]=99;state[2]=1;
  const second=prepareV2Rng(layout,[input]);
  expect(first.bytes).toEqual(saved);expect(second.bytes).not.toEqual(saved);
  const view=new DataView(new ArrayBuffer(65536));
  new Uint8Array(view.buffer,at(22),first.bytes.length).set(first.bytes);
  expect(first.readCandidate(view,1,new Set([1]))).toEqual([{binding:1,stream:1,algorithm:1,state:[17,23,-0,0,0,0],draws:0}]);
  view.setFloat64(at(22)+32,0,true);
  expect(()=>first.readCandidate(view,1,new Set([1]))).toThrow('advance');
  const empty=prepareV2Rng(layout,[]),otherEmpty=prepareV2Rng(layout,[]);
  expect(empty.bytes).not.toBe(otherEmpty.bytes);expect(empty.bytes.buffer).not.toBe(otherEmpty.bytes.buffer);
  expect(empty.readCandidate(view,0,new Set())).toEqual([]);
  expect(()=>empty.readCandidate(view,1,new Set())).toThrow('Incomplete');
  for(const flag of [2,Number.NaN,Infinity]){
    expect(()=>prepareV2Rng(layout,[{...input,state:[17,23,flag,0,0,0]}])).toThrow('continuation');
  }
});
