/** Dual compile stateless AS numeric rules. The candidate uses
 * ws_project and the defining v2 SDK, while the public v1 artifact is retained.
 * With `groups`, the same programme also serves group steps (ReturnProgram.prepareGroup): the selected project entry
 * exports groupStep() beside onSignal, and a call that lends group state runs it.
 * `binary` is the exact selected module for file producers; `witness` retains the original ABI1 bytes for binary sidecars.
 * WASM-HOST H13: a `view` row (a page-only programme, a shard's ambient rules) projects as a `sim` one does; the format admits
 * it as a `view` project row, which the server never installs. */
import { parseDecisionScripts,scriptIdentifier } from '@wildshard/format/decisionScripts';
import { parseReturnProjectionV2,returnProjectionV2Layout,type ReturnProjectionV2Batch,type ReturnProjectionV2Rows } from '@wildshard/format/returnProjectionV2';
import type { GroupStepRowsV2 } from '@wildshard/format/scriptGroupStepV2';
import { captureDecisionSources,type DecisionBuildOptions } from './decisionSourceCapture';
import type { DecisionRegistries } from './decisionBindingMap';
import { compileScriptV2 } from './bake/compileScriptV2';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import { v2CoreSource } from './as/wsV2';
import { hashImmutableBytes } from './immutable';
import { decisionBindingsPath } from './decisionScriptBindings';

/** A ground height from the frame's replies (kind 12, keyed in kind 13 by query kind 3 and x, z), or a recorded miss (kind
 * 11) answered as 0: the host answers every miss and runs the request again from the rewound image. */
const GROUND_QUERY=`
  function groundKey(base:i32,x:f64,z:f64):bool{const at=core.row(13,base);return load<f64>(at)==3&&load<f64>(at+8)==x&&load<f64>(at+16)==z
    &&load<f64>(at+24)==0&&load<f64>(at+32)==0&&load<f64>(at+40)==0&&load<f64>(at+48)==0&&load<f64>(at+56)==0;}
  function ground(x:f64,z:f64):f64{
    const n=core.count(12);
    for(let i=0;i<n;i++){const at=core.row(12,i),base=i32(load<u32>(at+20));if(groundKey(base,x,z)){assert(load<u32>(at+8)==1);return load<f64>(core.row(13,base+8));}}
    const m=core.count(11);
    for(let i=0;i<m;i++){const at=core.row(11,i);if(load<i32>(at+8)==3&&load<f64>(at+24)==x&&load<f64>(at+32)==z)return 0;}
    const d:usize=128+10*24,k=load<u32>(d+16);assert(k<load<u32>(d+12));store<u32>(d+16,k+1);store<u32>(60,k+1);
    const at=core.row(11,i32(k));
    store<u32>(at,1);store<u32>(at+4,0);store<i32>(at+8,3);store<u32>(at+12,0);store<i32>(at+16,load<i32>(28));store<u32>(at+20,0);
    store<f64>(at+24,x);store<f64>(at+32,z);for(let j:usize=0;j<5;j++)store<f64>(at+40+j*8,0);
    return 0;
  }`;
/** A batch call's requests: each one's three parameters (kind 4: signal, first field row, row count) and sparse field rows
 * (kind 6: actor * fields + field + 1, present, value) fill a dense scratch the request's reads see; its outputs carry
 * its index. */
function batchSource(fields:number):string{return `
  let batching:bool=false,request:i32=0;const SCRATCH:usize=memory.data(${fields*9*16},8);
  @inline function batchField(index:i32):f64{const at=SCRATCH+usize(index)*16;assert(load<u32>(at)==1);return load<f64>(at+8);}
  export function batchRequests():i32{const n=core.count(4);assert(n%3==0);return n/3;}
  export function batchSelect(r:i32):i32{
    const first=i32(load<f64>(core.row(4,r*3+1))),count=i32(load<f64>(core.row(4,r*3+2)));
    memory.fill(SCRATCH,0,${fields*9*16});
    for(let i:i32=first;i<first+count;i++){const at=core.row(6,i),id=load<u32>(at);assert(id>=1&&id<=${fields*9});if(load<u32>(at+4)==1){store<u32>(SCRATCH+usize(id-1)*16,1);store<f64>(SCRATCH+usize(id-1)*16+8,load<f64>(at+8));}}
    request=r;batching=true;return i32(load<f64>(core.row(4,r*3)));
  }
  export function batchDone():void{batching=false;}`;}
/** A return projection as a shard ships it: the program document (names-only script, no bytes, its v2 candidate), the
 *  candidate with its bytes and the v2 module. There is no ABI-1 witness (WASM-HOST H13, sdk 0.9.19). */
export interface ReturnProjectionV2Build {
  readonly script:ReturnType<typeof parseDecisionScripts>[number];
  readonly candidate:ReturnProjectionV2Rows;
  readonly binary:Uint8Array;
  readonly program:{readonly script:ReturnType<typeof parseDecisionScripts>[number];readonly bytes:'';readonly v2:ReturnProjectionV2Rows&{readonly bytes:''}};
}
export async function compileReturnProjectionV2(input:unknown,_registries:DecisionRegistries,authored:ReadonlyMap<string,string>,options:DecisionBuildOptions & {readonly projectSource?:string;readonly outputCapacity?:number;readonly worldActions?:boolean;readonly additional?:{readonly fields:readonly string[];readonly signals:readonly string[];readonly channels:readonly string[]};readonly capture?:{readonly fields:readonly string[];readonly channels:readonly string[]};readonly groups?:{readonly rows:GroupStepRowsV2;readonly helpers:Readonly<Record<string,string>>};readonly batch?:ReturnProjectionV2Batch & {readonly pages?:number}}):Promise<ReturnProjectionV2Build> {
  const row=parseDecisionScripts([input])[0];
  if(row===undefined||(row.side!=='sim'&&row.side!=='view')||row.state.length>0||row.tick!==null||row.timers.length>0||row.on.length!==1||row.on[0]!=='signal'
    ||row.reads.some(read=>read!=='field'&&read!=='random'&&read!=='radial'&&read!=='groundHeight')||row.commands.some(command=>command!=='channel'))throw new Error('Not a numeric return projection');
  // WASM-HOST H26: the row is the program's names-only descriptor (its module is set to the v2 module below); no ABI-1
  // module is compiled, since H13 deleted ABI 1. The source budget and captured imports are checked by the capture below.
  const authoredSource=authored.get(row.source);
  if(authoredSource===undefined)throw new Error(`Missing decision source: ${row.source}`);
  const script={...row,module:`blobs/wasm/${'0'.repeat(64)}.wasm`,sourceHash:hashImmutableBytes(new TextEncoder().encode(authoredSource))};
  const selected=options.projectSource??row.source;
  const captured=await captureDecisionSources(authored,options);
  const additional=options.additional;
  const projectionNames=(kind:'fields'|'signals'|'channels'):string[]=>{
    const base=Object.values(row[kind]).sort(),extra=[...(additional?.[kind]??[])];
    if(extra.some((name,index)=>name<=(base.at(-1)??'')||index>0&&(extra[index-1]??'')>=name)
      ||new Set([...Object.keys(row[kind]),...extra].map(scriptIdentifier)).size!==Object.keys(row[kind]).length+extra.length)throw new Error('Invalid additional projection names');
    return [...base,...extra];
  };
  const fields=projectionNames('fields'),signals=projectionNames('signals'),channels=projectionNames('channels');
  // H13: a row that reads groundHeight asks its owner host through the frame's miss and reply banks
  const queries=row.reads.includes('groundHeight')?['groundHeight'] as ['groundHeight']:undefined;
  // H13 (R1-17): a batch candidate answers many independent requests in one call; it may take more pages than its witness
  const batch=options.batch===undefined?undefined:{requests:options.batch.requests,rows:options.batch.rows},pages=options.batch?.pages??row.pages;
  if(batch!==undefined&&(options.groups!==undefined||options.capture!==undefined))throw new Error('A batch projection has no groups or capture');
  const groups=options.groups,layout=returnProjectionV2Layout(fields.length,pages,options.outputCapacity,groups?.rows,queries,batch),path=decisionBindingsPath(row);
  const lines=["import * as core from '../../sdk/as/wsV2';"];
  for(const [kind,namespace,names]of [['fields','Field',fields],['signals','Signal',signals],['channels','Channel',channels]] as const){
    lines.push(`export namespace ${namespace}{`,...[...Object.entries(row[kind]),...(additional?.[kind]??[]).map(name=>[name,name])].map(([alias='',name=''])=>`export const ${scriptIdentifier(alias)}:i32=${names.indexOf(name)+1};`),'}');
  }
  // A row's params are constants of its declaration (the v1 host passes them as parameters); the candidate carries them
  // as literals, so the project frame needs no parameter bank beyond the signal.
  const params=Object.entries(row.params).sort(([a],[b])=>a<b?-1:a>b?1:0);
  if(params.some(([,value])=>!Number.isFinite(value)))throw new Error('Invalid projection parameter');
  if(params.length>0)lines.push('export class Params{',...params.map(([name,value])=>`  @inline static get ${scriptIdentifier(name)}():f64{return ${Object.is(value,-0)?'-0.0':String(value)};}`),'}');
  const capture=options.capture;
  const capturedIds=(kind:'fields'|'channels'):number[]=>{const names=capture?.[kind]??[];if(new Set(names).size!==names.length||names.some(name=>!Object.hasOwn(row[kind],name)))throw new Error('Undeclared projection capture');return names.map(name=>(kind==='fields'?fields:channels).indexOf(row[kind][name]??'')+1);};
  const cf=capturedIds('fields'),co=capturedIds('channels');
  if(capture!==undefined)lines.push(`let capturing:bool=false;const CF:usize=memory.data(${cf.length*16},8),CO:usize=memory.data(${co.length*16},8);`);
  lines.push(`export class Read{
    static field(actor:i32,id:i32):f64{assert(actor>=0&&actor<=8&&id>0&&id<=${fields.length});${batch===undefined?'':`if(batching)return batchField(actor*${fields.length}+id-1);`}${capture===undefined?'':`if(actor==0)switch(id){${cf.map((id,i)=>`case ${id}:if(load<u32>(CF+${i*16}))return load<f64>(CF+${i*16+8});break;`).join('')}}`}return core.field(actor*${fields.length}+id-1);}static present(actor:i32,id:i32):bool{assert(actor>=0&&actor<=8&&id>0&&id<=${fields.length});${batch===undefined?'':'if(batching)return true;'}${capture===undefined?'':`if(actor==0)switch(id){${cf.map((id,i)=>`case ${id}:if(load<u32>(CF+${i*16}))return true;break;`).join('')}}`}return core.fieldPresent(actor*${fields.length}+id-1);}
    static random():f64{return core.random(1);}
    static radial(yaw:f64,radius:f64):i32{assert(radius>=0&&radius<=10000);radialX=core.radialX(yaw,radius);radialZ=core.radialZ(yaw,radius);return 2;}${queries===undefined?'':'static groundHeight(x:f64,z:f64):i32{assert(Math.abs(x)<=250&&Math.abs(z)<=250);radialX=ground(x,z);radialZ=0;return 1;}'}
    ${capture===undefined?'':`static captureField(id:i32,value:f64):void{switch(id){${cf.map((id,i)=>`case ${id}:store<f64>(CF+${i*16+8},value);store<u32>(CF+${i*16},1);return;`).join('')}default:unreachable();}}`}
  }
  let radialX:f64=0,radialZ:f64=0;${queries===undefined?'':GROUND_QUERY}${batch===undefined?'':batchSource(fields.length)}
  export class List{static at(index:i32):f64{assert(index==0||index==1);return index==0?radialX:radialZ;}}
  export class Do{
    static channel(id:i32,value:f64):void{assert(id>0&&id<=${channels.length});${capture===undefined?'':`if(capturing){switch(id){${co.map((id,i)=>`case ${id}:store<f64>(CO+${i*16+8},value);store<u32>(CO+${i*16},1);return;`).join('')}default:unreachable();}}`}core.pageOutput(id,value);${batch===undefined?'':'if(batching)store<u32>(core.row(10,core.count(10)-1)+12,u32(request));'}}
    ${capture===undefined?'':`static capture():void{capturing=true;for(let i:i32=0;i<${cf.length};i++)store<u32>(CF+usize(i)*16,0);for(let i:i32=0;i<${co.length};i++)store<u32>(CO+usize(i)*16,0);}
      static captured(id:i32,fallback:f64):f64{switch(id){${co.map((id,i)=>`case ${id}:return load<u32>(CO+${i*16})?load<f64>(CO+${i*16+8}):fallback;`).join('')}default:unreachable();}return fallback;}
      static release():void{capturing=false;}`}
    ${options.worldActions===true?`static ignite(target:i32,x:f64,z:f64):void{core.ignite(target,x,z);}
    static dismount(target:i32,thrown:bool):void{core.dismount(target,thrown);}
    static taming(op:i32,target:i32,a:f64=0,b:f64=0,c:f64=0,d:f64=0,e:f64=0,f:f64=0):void{core.taming(op,target,a,b,c,d,e,f);}`:''}
  }`);
  // A row with no params still exports an empty Params, as its v1 bindings do, so a source that imports it compiles;
  // it goes last, after every assert, so a plain projection's lines and bytes stay as they were.
  if(params.length===0)lines.push('export class Params{}');
  // The legacy compiler has already checked the entire source budget and the
  // selected entry's captured import closure. Supply only admitted author texts.
  const sources:Record<string,string>={[path]:lines.join('\n'),'sdk/as/wsV2.ts':v2CoreSource(0)};
  if(groups!==undefined)for(const [name,text]of Object.entries(groups.helpers)){
    if(!/^sdk\/as\/group(?:Bank|Step)V2\.[a-z][a-z0-9-]*\.ts$/u.test(name)||Object.hasOwn(sources,name))throw new Error('Invalid group helper source');sources[name]=text;
  }
  // a group program's sources may import its helpers and the v2 core the module already carries
  Object.assign(sources,captured.entry({...row,source:selected},path,groups===undefined?undefined:new Set([...Object.keys(groups.helpers),'sdk/as/wsV2.ts'])));
  const source=`import {onSignal${groups===undefined?'':',groupStep'}} from './${selected.slice(0,-3)}';${batch===undefined?'':`
    import {batchRequests,batchSelect,batchDone} from './${path.slice(0,-3)}';`}
    import * as core from './sdk/as/wsV2';
    export function ws_abi():i32{return 2;}
    export function ws_io():i32{return 0;}
    export function ws_init(lo:i32,hi:i32,fuel:i32):i32{return fuel;}
    export function ws_project(fuel:i32):i32{core.beginState();assert(core.beginBinding(0));${groups===undefined?'':'if(core.count(2)>0)groupStep();else '}${batch===undefined?'':'if(core.count(4)>1){const n=batchRequests();for(let r:i32=0;r<n;r++)onSignal(batchSelect(r),0,0);batchDone();}else '}onSignal(i32(core.parameter(0)),0,0);core.endBinding();return fuel;}`;
  const bytes=await compileScriptV2(source,{maximumPages:pages,ioBytes:layout.bytes,lane:'project',sources,...(options.compileMemo===undefined?{}:{compileMemo:options.compileMemo})});
  const candidate=parseReturnProjectionV2({artifact:{abi:2,minor:0,compilerRevision:SCRIPT_V2_REVISIONS.compiler,admissionRevision:SCRIPT_V2_REVISIONS.admission,
    hash:hashImmutableBytes(bytes),lane:'project',pages,ioBytes:layout.bytes},fields,signals,channels,...(queries===undefined?{}:{queries}),...(batch===undefined?{}:{batch}),...(additional===undefined?{}:{additional}),...(options.outputCapacity===undefined?{}:{outputCapacity:options.outputCapacity}),bytes:btoa(Array.from(bytes,byte=>String.fromCodePoint(byte)).join('')),...(groups===undefined?{}:{groups:groups.rows})});
  // WASM-HOST H13 (sdk 0.9.19): no ABI-1 witness ships. The script row keeps only the names and params; its module is the v2
  // module, the one bytes the program runs.
  const named={...script,module:`blobs/wasm/${candidate.artifact.hash}.wasm`};
  return {script:named,candidate,binary:bytes,program:{script:named,bytes:'',v2:{...candidate,bytes:''}}};
}
