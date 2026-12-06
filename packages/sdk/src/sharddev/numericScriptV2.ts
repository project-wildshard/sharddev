/** WASM-HOST H13: a numeric script (a script-lane binding, an item hook, a chapter director) compiled for ABI v2. Its
 * host keeps the numeric call ABI v0 had: an input row, events, effect records and queries. The author writes
 * `export function onTick(): void` against `./sdk/as/wsNumeric` instead of fixed addresses:
 *
 * - `input(i)`, `inputs()`: the host's input row (v0's IN[i]: tick, dt, command, self, actor token, role, ...).
 * - `events()`, `eventType(i)`, `eventTarget(i)`, `eventValue(i)`: this call's events.
 * - `effect(op, a, b, c, d)`: one effect record (v0's OUT record).
 * - `query(kind, a, b, c, d, e, f, g)`: a host query's answer count (the parameter query is 410); `reply(i)` its values.
 * - `state(i)`, `setState(i, value)`: 16 slots the host keeps between calls (a v0 module's memory between calls).
 *
 * A query the frame cannot answer yet is a miss: the core records it and answers zeros; the engine answers every miss
 * and steps the call again from its rewound image (engine numericModuleV2.ts). */
import { numericContract, numericLayoutV2, NUMERIC_V2_IO } from '@wildshard/format/numericFrameV2';
import { admitScriptContract } from '@wildshard/format/scriptContract';
import { v2CoreSource } from './as/wsV2';
import { compileScriptV2 } from './bake/compileScriptV2';
import type { AssemblyScriptMemo } from './bake/assemblyscriptMemoPort';

/** The numeric core over a v2 frame; it imports the shared v2 core as `./wsV2`. */
export function numericCoreV2Source(): string {
  return String.raw`
import * as v2 from './wsV2';
const IO:usize=${NUMERIC_V2_IO};
let lastBase:i32=0,lastCount:i32=0,lastMissing:bool=false;
export function begin():void{lastBase=0;lastCount=0;lastMissing=false;}
@inline export function inputs():i32{return i32(load<u32>(v2.row(1,0)+40));}
/** Input index; 0 past the host row, as the zeroed ABI v0 input page read. */
@inline export function input(index:i32):f64{if(index<0||index>=inputs())return 0;return v2.field(index);}
@inline export function events():i32{return v2.count(9);}
@inline export function eventType(index:i32):f64{return f64(u32(v2.eventWord(index,0)));}
@inline export function eventTarget(index:i32):f64{return f64(u32(v2.eventWord(index,2)));}
@inline export function eventValue(index:i32):f64{return v2.eventValue(index,0);}
@inline export function state(index:i32):f64{assert(index>=0&&index<16);return load<f64>(v2.row(3,index));}
@inline export function setState(index:i32,value:f64):void{assert(index>=0&&index<16);store<f64>(v2.row(3,index),value);}
/** Append one output row of kind (10 effects, 11 misses), keeping the header count beside it. */
function append(kind:i32,header:usize):usize{
  const d=IO+128+usize(kind-1)*24,n=load<u32>(d+16);assert(n<load<u32>(d+12));
  store<u32>(d+16,n+1);store<u32>(IO+header,n+1);return v2.row(kind,i32(n));
}
export function effect(op:f64,a:f64,b:f64,c:f64,d:f64):void{
  assert(op>=0&&op<=4294967295&&op==Math.floor(op));const at=append(10,56);
  store<u32>(at,1);store<u32>(at+4,u32(op));store<u32>(at+8,0);store<u32>(at+12,0);
  store<f64>(at+16,a);store<f64>(at+24,b);store<f64>(at+32,c);store<f64>(at+40,d);store<f64>(at+48,0);store<f64>(at+56,0);
}
function same(base:i32,kind:i32,a:f64,b:f64,c:f64,d:f64,e:f64,f:f64,g:f64):bool{
  const at=v2.row(13,base);
  return load<f64>(at)==f64(kind)&&load<f64>(at+8)==a&&load<f64>(at+16)==b&&load<f64>(at+24)==c&&load<f64>(at+32)==d&&load<f64>(at+40)==e&&load<f64>(at+48)==f&&load<f64>(at+56)==g;
}
/** A host query: its answer count, the values in reply(i). A refused query traps, as it did under ABI v0. */
export function query(kind:i32,a:f64=0,b:f64=0,c:f64=0,d:f64=0,e:f64=0,f:f64=0,g:f64=0):i32{
  const n=v2.count(12);
  for(let i=0;i<n;i++){
    const at=v2.row(12,i),base=i32(load<u32>(at+20));
    if(!same(base,kind,a,b,c,d,e,f,g))continue;
    assert(load<u32>(at+8)==1);lastBase=base+8;lastCount=i32(load<u32>(at+12))-8;lastMissing=false;return lastCount;
  }
  const m=v2.count(11);
  for(let i=0;i<m;i++){const at=v2.row(11,i);if(load<i32>(at+8)==kind&&load<f64>(at+24)==a&&load<f64>(at+32)==b&&load<f64>(at+40)==c&&load<f64>(at+48)==d&&load<f64>(at+56)==e&&load<f64>(at+64)==f&&load<f64>(at+72)==g){lastMissing=true;lastCount=96;return 0;}}
  const at=append(11,60);
  store<u32>(at,1);store<u32>(at+4,0);store<i32>(at+8,kind);store<u32>(at+12,0);store<i32>(at+16,load<i32>(IO+28));store<u32>(at+20,0);
  store<f64>(at+24,a);store<f64>(at+32,b);store<f64>(at+40,c);store<f64>(at+48,d);store<f64>(at+56,e);store<f64>(at+64,f);store<f64>(at+72,g);
  lastMissing=true;lastCount=96;return 0;
}
@inline export function reply(index:i32):f64{assert(index>=0&&index<lastCount);if(lastMissing)return 0;return load<f64>(v2.row(13,lastBase+index));}
`;
}

/** The v2 entry: one binding, one `onTick` per call. `entry` is the author file's path without `.ts`. */
export function numericGlueV2(entry: string): string {
  return [`import {onTick} from './${entry}';`, "import * as v2 from './sdk/as/wsV2';", "import * as numeric from './sdk/as/wsNumeric';",
    'export function ws_abi():i32{return 2;}', `export function ws_io():i32{return ${NUMERIC_V2_IO};}`,
    'export function ws_init(lo:i32,hi:i32,fuel:i32):i32{return 0;}',
    'export function ws_step(tick:i32,fuel:i32):i32{v2.beginState();if(v2.count(1)==1&&v2.beginBinding(0)){numeric.begin();onTick();v2.endBinding();}return 0;}'].join('\n');
}

/** Compile one numeric script for ABI v2 and admit it under the numeric contract. `sources` are the author's files
 *  (paths ending .ts, AssemblyScript), `entry` the one exporting `onTick`. */
export async function compileNumericScriptV2(entry: string, sources: Readonly<Record<string, string>>, options: { pages?: number; compileMemo?: AssemblyScriptMemo } = {}): Promise<Uint8Array> {
  const pages = options.pages ?? 1;
  if (!Object.hasOwn(sources, `${entry}.ts`)) throw new Error(`Missing numeric script entry ${entry}.ts`);
  const bytes = await compileScriptV2(numericGlueV2(entry), { maximumPages: pages, ioBytes: numericLayoutV2(pages).bytes, lane: 'sim',
    sources: { ...sources, 'sdk/as/wsNumeric.ts': numericCoreV2Source(), 'sdk/as/wsV2.ts': v2CoreSource(NUMERIC_V2_IO) },
    ...(options.compileMemo === undefined ? {} : { compileMemo: options.compileMemo }) });
  admitScriptContract(bytes, numericContract(pages));
  return bytes;
}
