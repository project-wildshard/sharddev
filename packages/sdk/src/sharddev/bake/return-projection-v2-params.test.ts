import {expect,test} from 'vitest';
import {ReturnProgram} from '@wildshard/engine/game/population/returnProgram';
import {Scope} from '@wildshard/engine/app/scope';
import {compileReturnProjectionV2} from '../returnProjectionV2';
import {lendCandidate} from '../../../test/fixtures/returnCandidate';

// WASM-HOST H13: a return row's params (Nalati's kokpar round: its home, goals and table sizes) are constants of its
// declaration. The v2 candidate carries them as literals. Engine 0.1.129 runs no ABI 1 witness any more (H26), so the
// candidate answers against the rule its source states.

test('a projection with params answers its rule on the v2 candidate',async()=>{
  const params={home:-12.5,reach:4,count:3,neg:-2};
  const row={id:'paramsFixture',abi:'2.0',side:'sim',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,
    source:'behaviour/params.as',binding:{shard:true},pages:1,onFail:'hold',on:['signal'],reads:['field'],commands:['channel'],
    fields:{x:'x'},signals:{step:'step'},channels:{near:'near',off:'off',sign:'sign'},stateVersion:1,state:[],params},registries={fields:new Map([['x',1]]),signals:new Map([['step',1]]),channels:new Map([['near',1],['off',2],['sign',3]])},authored=new Map([['behaviour/params.as',`import {Read,Do,Field,Channel,Params} from './generated/paramsFixture';
      export function onSignal(signal:i32,value:f64,source:i32):void{
        const dx=Read.field(0,Field.x)-Params.home;let n:i32=0;for(let i:i32=0;i<i32(Params.count);i++)n++;
        Do.channel(Channel.near,Math.abs(dx)<Params.reach?f64(n):0);Do.channel(Channel.off,dx);Do.channel(Channel.sign,1/Params.neg);}`]]);
  const built=await compileReturnProjectionV2(row,registries,authored,{asLineCeiling:5});
  const owner=new Scope('params-projection');
  try {
    lendCandidate(owner,built);
    const candidate=ReturnProgram.page({script:built.script,bytes:'',v2:{...built.candidate,bytes:''}},owner);
    for(const x of [-12.5,-10,-8.4,0,100]){
      const dx=x-params.home;
      expect(candidate.project('step',{x})).toEqual({near:Math.abs(dx)<params.reach?params.count:0,off:dx,sign:1/params.neg});
    }
  } finally { owner.dispose(); }
});
