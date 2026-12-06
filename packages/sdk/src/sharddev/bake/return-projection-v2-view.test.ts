import {expect,test} from 'vitest';
import {ReturnProgram} from '@wildshard/engine/game/population/returnProgram';
import {Scope} from '@wildshard/engine/app/scope';
import {compileReturnProjectionV2} from '../returnProjectionV2';
import {returnWitness,lendWitness} from '../../../test/fixtures/returnWitness';

// WASM-HOST H13: a view return row (Pine's ambient rules, which only page.life runs) compiles to a v2 projection like a
// sim one, and its candidate answers as its v1 witness does. The format admits it as a `view` project row, which the
// server never installs; the row's rules (channels only) are still the witness's.

test('a view return row projects to v2 and answers as its witness',async()=>{
  const row={id:'viewFixture',abi:'1.0',side:'view',module:`blobs/wasm/${'0'.repeat(64)}.wasm`,
    source:'behaviour/view.as',binding:{shard:true},pages:1,onFail:'hold',on:['signal'],reads:['field'],commands:['channel'],
    fields:{night:'night',combat:'combat'},signals:{guide:'guide'},channels:{eligible:'eligible'},stateVersion:1,state:[],params:{}},registries={fields:new Map([['combat',1],['night',2]]),signals:new Map([['guide',1]]),channels:new Map([['eligible',1]])},authored=new Map([['behaviour/view.as',`import {Read,Do,Field,Channel,Signal} from './generated/viewFixture';
      export function onSignal(signal:i32,value:f64,source:i32):void{
        if(signal==Signal.guide)Do.channel(Channel.eligible,Read.field(0,Field.night)<.5&&Read.field(0,Field.combat)==0?1:0);}`]]);
  const built=await compileReturnProjectionV2(row,registries,authored,{asLineCeiling:5}),witness=await returnWitness(row,registries,authored);
  expect(witness.script.side).toBe('view');expect(built.script.module).toBe(`blobs/wasm/${built.candidate.artifact.hash}.wasm`);
  const owner=new Scope('view-projection');
  try {
    lendWitness(owner,witness,built);
    const legacy=ReturnProgram.page({script:witness.script,bytes:''},owner);
    const candidate=ReturnProgram.page({script:witness.script,bytes:'',v2:{...built.candidate,bytes:''}},owner);
    for(const [night,combat] of [[0,0],[1,0],[0,1],[.4,0]] as const){
      expect(candidate.project('guide',{night,combat})).toEqual(legacy.project('guide',{night,combat}));
    }
    expect(candidate.project('guide',{night:0,combat:0})).toEqual({eligible:1});
  } finally { owner.dispose(); }
});
