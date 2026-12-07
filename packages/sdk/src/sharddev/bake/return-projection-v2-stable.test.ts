import {expect,test} from 'vitest';
import {compileReturnProjectionV2} from '../returnProjectionV2';

// WASM-HOST H13: a projection that opts into nothing new (no params, ground query or batch) compiles to the same bytes
// as before those options existed. An empty option slot on a line of its own once moved every later assert's line, so
// abort line numbers changed and Nalati's pinned held-weapons module drifted (sdk 0.9.17). Re-taken for WASM-HOST H26:
// the meter charges each block its path cost (v2PathCosts), not its whole instruction count (old: 89272d02).
const STABLE_HASH='47c81866a1669144bebe121cbc2238c43806f50d163ab4efcebba36125fb2380';
test('a plain projection keeps its bytes when no new option is used',async()=>{
  const built=await compileReturnProjectionV2({id:'stableFixture',abi:'1.0',side:'sim',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,
    source:'behaviour/stable.as',binding:{shard:true},pages:1,onFail:'hold',on:['signal'],reads:['field','radial'],commands:['channel'],
    fields:{x:'x'},signals:{step:'step'},channels:{near:'near'},stateVersion:1,state:[],params:{}},
    {fields:new Map([['x',1]]),signals:new Map([['step',1]]),channels:new Map([['near',1]])},
    new Map([['behaviour/stable.as',`import {Read,Do,Field,Channel,List} from './generated/stableFixture';
      export function onSignal(signal:i32,value:f64,source:i32):void{Read.radial(0.5,3);Do.channel(i32(Read.field(0,Field.x)),List.at(i32(value)));}`]]),{asLineCeiling:5});
  expect(built.candidate.artifact.hash).toBe(STABLE_HASH);
});

test('a source that imports Params from a row with none still compiles, as on v1',async()=>{
  const built=await compileReturnProjectionV2({id:'paramlessFixture',abi:'1.0',side:'sim',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,
    source:'behaviour/paramless.as',binding:{shard:true},pages:1,onFail:'hold',on:['signal'],reads:['field'],commands:['channel'],
    fields:{x:'x'},signals:{step:'step'},channels:{near:'near'},stateVersion:1,state:[],params:{}},
    {fields:new Map([['x',1]]),signals:new Map([['step',1]]),channels:new Map([['near',1]])},
    new Map([['behaviour/paramless.as',`import {Read,Do,Field,Channel,Params} from './generated/paramlessFixture';
      export function onSignal(signal:i32,value:f64,source:i32):void{Do.channel(Channel.near,Read.field(0,Field.x));}`]]),{asLineCeiling:5});
  expect(built.candidate.artifact.abi).toBe(2);
});
