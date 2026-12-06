import {expect,test} from 'vitest';
import {ReturnProgram} from '@wildshard/engine/game/population/returnProgram';
import {Scope} from '@wildshard/engine/app/scope';
import {compileReturnProjectionV2} from '../returnProjectionV2';
import {SCRIPT_V2_REVISIONS} from '@wildshard/format/scriptAdmissionV2';

// WASM-HOST H13: a return row's params (Nalati's kokpar round: its home, goals and table sizes) are constants of its
// declaration. The v1 host passes them as parameters; the v2 candidate carries them as literals, so both answer alike.
test('a projection with params answers the same on its v1 witness and its v2 candidate',async()=>{
  const params={home:-12.5,reach:4,count:3,neg:-2};
  const built=await compileReturnProjectionV2({id:'paramsFixture',abi:'1.0',side:'sim',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,
    source:'behaviour/params.as',binding:{shard:true},pages:1,onFail:'hold',on:['signal'],reads:['field'],commands:['channel'],
    fields:{x:'x'},signals:{step:'step'},channels:{near:'near',off:'off',sign:'sign'},stateVersion:1,state:[],params},
    {fields:new Map([['x',1]]),signals:new Map([['step',1]]),channels:new Map([['near',1],['off',2],['sign',3]])},
    new Map([['behaviour/params.as',`import {Read,Do,Field,Channel,Params} from './generated/paramsFixture';
      export function onSignal(signal:i32,value:f64,source:i32):void{
        const dx=Read.field(0,Field.x)-Params.home;let n:i32=0;for(let i:i32=0;i<i32(Params.count);i++)n++;
        Do.channel(Channel.near,Math.abs(dx)<Params.reach?f64(n):0);Do.channel(Channel.off,dx);Do.channel(Channel.sign,1/Params.neg);}`]]),{asLineCeiling:5});
  const owner=new Scope('params-projection'),hash=built.candidate.artifact.hash;
  try {
    const legacy=ReturnProgram.page({script:built.legacy.script,bytes:built.legacy.bytes});
    ReturnProgram.lendModules(owner,new Map([[hash,built.binary]]),[{id:'params.projection',module:`blobs/wasm/${hash}.wasm`,side:'sim',abi:2,
      lane:'project',pages:1,ioBytes:built.candidate.artifact.ioBytes,compilerRevision:SCRIPT_V2_REVISIONS.compiler,admissionRevision:SCRIPT_V2_REVISIONS.admission}]);
    const candidate=ReturnProgram.page({script:built.legacy.script,bytes:built.legacy.bytes,v2:{...built.candidate,bytes:''}},owner);
    for(const x of [-12.5,-10,-8.4,0,100]){
      const v1=legacy.project('step',{x}),v2=candidate.project('step',{x});
      expect(v2).toEqual(v1);
      expect(v1['sign']).toBe(-0.5);
    }
  } finally { owner.dispose(); }
});
