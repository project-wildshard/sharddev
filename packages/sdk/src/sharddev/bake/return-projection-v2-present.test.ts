import {expect,test} from 'vitest';
import {ReturnProgram} from '@wildshard/engine/game/population/returnProgram';
import {Scope} from '@wildshard/engine/app/scope';
import {compileReturnProjectionV2} from '../returnProjectionV2';
import {lendCandidate} from '../../../test/fixtures/returnCandidate';

// HOST-AUDIT HA18: one module may answer two callers whose frames differ (Nalati's admission projection and the Golden
// King's brain share a module and a `begin` signal). Reading an absent field traps, so the generated `Read.present`
// asks first. A module that never calls it compiles to the same bytes as before.

const row=(source:string)=>({id:'presentFixture',abi:'2.0',side:'sim',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,source,binding:{shard:true},pages:1,
  onFail:'hold',on:['signal'],reads:['field'],commands:['channel'],fields:{x:'x',y:'y'},signals:{begin:'begin'},channels:{out:'out'},stateVersion:1,state:[],params:{}});
// the pin: this source's artifact before Read.present existed (sdk 0.10.11)
const PLAIN_HASH='c258d986ad1519d73239ac9dfc6dc1deb11f9dd698299d3c62e67025f70f2b3e';
const registries={fields:new Map([['x',1],['y',2]]),signals:new Map([['begin',1]]),channels:new Map([['out',1]])};

test('Read.present tells a caller with a field from one without it',async()=>{
  const authored=new Map([['behaviour/present.as',`import {Read,Do,Field,Channel} from './generated/presentFixture';
    export function onSignal(signal:i32,value:f64,source:i32):void{
      Do.channel(Channel.out,Read.present(0,Field.y)?Read.field(0,Field.y)*10:-1);}`]]);
  const built=await compileReturnProjectionV2(row('behaviour/present.as'),registries,authored,{asLineCeiling:5});
  const owner=new Scope('present-projection');
  try {
    lendCandidate(owner,built);
    const program=ReturnProgram.page({script:built.script,bytes:'',v2:{...built.candidate,bytes:''}},owner);
    expect(program.project('begin',{y:3})).toEqual({out:30});
    expect(program.project('begin',{})).toEqual({out:-1});
    expect(program.project('begin',{x:1})).toEqual({out:-1});
  } finally { owner.dispose(); }
});

test('a module that never asks compiles to the bytes it did without Read.present',async()=>{
  const plain=`import {Read,Do,Field,Channel} from './generated/presentFixture';
    export function onSignal(signal:i32,value:f64,source:i32):void{Do.channel(Channel.out,Read.field(0,Field.x));}`;
  const built=await compileReturnProjectionV2(row('behaviour/plain.as'),registries,new Map([['behaviour/plain.as',plain]]),{asLineCeiling:5});
  expect(built.candidate.artifact.hash).toBe(PLAIN_HASH);
});
