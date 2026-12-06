/** WASM-HOST H13: an event decision row compiled for ABI v2. The author source and its generated bindings are the
 * ones ABI v1 compiles (Read, Do, State, Params, Clock, Event, List and the id namespaces); only the core under them
 * and the entry glue change. The engine runs the module one binding per entry (engine decisionModuleV2.ts).
 *
 * A read the frame does not answer is a miss: the core records it (bank 11) and returns zero, and the engine answers
 * every miss with the row's own validated read and steps the call again from its rewound image. Lists answered so
 * far sit in bank 12 (op, a, b, value) with their values in bank 13. Random draws stay in Wasm (bank 21, algorithm 2,
 * the same stream v1's host read draws). */
import { parseDecisionScripts, type DecisionScriptRow } from '@wildshard/format/decisionScripts';
import { layoutV2, type V2Layout } from '@wildshard/format/scriptWireV2';
import { SCRIPT_V1_EVENTS, SCRIPT_V1_LISTS } from '@wildshard/format/scriptAbiV1';
import { DECISION_HANDLERS, generateDecisionBindings } from './decisionScriptBindings';
import type { DecisionRegistries } from './decisionBindingMap';
import { v2CoreSource } from './as/wsV2';
import { compileScriptV2 } from './bake/compileScriptV2';
import { captureDecisionSources, type DecisionBuildOptions } from './decisionSourceCapture';
import { SCRIPT_V2_REVISIONS } from '@wildshard/format/scriptAdmissionV2';
import { hashImmutableBytes } from './immutable';

/** The decision lane's fixed bank capacities; engine `decisionModuleV2.ts` holds the same table. */
export const DECISION_V2_CAPACITIES: ReadonlyMap<number, number> = new Map([[1, 1], [2, 16], [3, 16], [4, 32], [9, 16], [10, 32], [11, 32], [12, 128], [13, 512], [21, 1], [22, 1]]);
/** List replies are keyed apart from reads, as the engine keys them. */
export const DECISION_V2_LIST_KEY = 1000;
/** The decision lane's IO base: zero, so `ws_io` is a constant and static data follows the frame. */
export const DECISION_V2_IO = 0;
/** WASM-HOST H8 (W28): an `inputs` row adds 8 seats (bank 7) and 32 input edges (bank 8), as shard-format's
 *  decision-frame-v2.ts and engine `decisionModuleV2.ts` do. */
export const DECISION_V2_INPUT_CAPACITIES: ReadonlyMap<number, number> = new Map([...DECISION_V2_CAPACITIES, [7, 8], [8, 32]]);
/** The frame a decision module of `pages` pages admits under; `inputs` adds the seat and edge banks. */
export function decisionLayoutV2(pages: number, inputs = false): V2Layout { return layoutV2(DECISION_V2_IO, pages, inputs ? DECISION_V2_INPUT_CAPACITIES : DECISION_V2_CAPACITIES); }
/** The input action ids an edge row carries: engine `scriptSeatsV2.ts` SCRIPT_INPUT_ACTIONS_V2, never renumbered. */
const INPUT_ACTIONS = { jump: 1, dodge: 2, hover: 3, lock: 4, sprint: 5, crouch: 6, heavy: 7, secondary: 8, attack: 9 } as const;
/** H8: an `inputs` row's `Input` namespace: its seats (the first is its target, the player handle) and their edges
 *  since its last call, each with its seat, action, phase (1 press, 2 release), absolute tick and x, y (an attack's aim). */
function inputBindings(): string {
  return ['export namespace Input {', ...Object.entries(INPUT_ACTIONS).map(([name, id]) => `  export const ${name}:i32=${id};`),
    '  @inline export function seats():i32{return core.seats();}', '  @inline export function seat(index:i32):i32{return core.seat(index);}',
    '  @inline export function seatX(index:i32):f64{return core.seatPose(index,0);}', '  @inline export function seatY(index:i32):f64{return core.seatPose(index,1);}',
    '  @inline export function seatZ(index:i32):f64{return core.seatPose(index,2);}', '  @inline export function seatYaw(index:i32):f64{return core.seatPose(index,3);}',
    '  @inline export function edges():i32{return core.edges();}', '  @inline export function edgeSeat(index:i32):i32{return core.edge(index,0);}',
    '  @inline export function edgeAction(index:i32):i32{return core.edge(index,1);}', '  @inline export function edgeTick(index:i32):f64{return core.absolute(core.edge(index,2));}',
    '  @inline export function edgePhase(index:i32):i32{return core.edge(index,3);}', '  @inline export function edgeX(index:i32):f64{return core.edgeAxis(index,0);}',
    '  @inline export function edgeY(index:i32):f64{return core.edgeAxis(index,1);}', '}'].join('\n');
}
/** How many zeros a missed list hands back, so the guest goes on and finds its other misses in the same round. */
const NOMINAL: Record<keyof typeof SCRIPT_V1_LISTS, number> = { actorsInZone: 0, playersWithin: 0, groundHeight: 1, nearestWalkable: 3, path: 0, radial: 2, declaredFloor: 1 };

/** The v1 core's exports (sdk/as/ws.ts), over a v2 frame. */
export function decisionCoreV2Source(): string {
  const nominal = Object.entries(NOMINAL).filter(([, count]) => count > 0).map(([name, count]) => `case ${SCRIPT_V1_LISTS[name as keyof typeof SCRIPT_V1_LISTS]}:return ${count};`).join('');
  return String.raw`
import * as v2 from './wsV2';
const IO:usize=${DECISION_V2_IO};
const EVENTS:usize=memory.data(64,8);
let eventCount:i32=0,current:i32=-1,listCount:i32=0,listBase:i32=0,listMissing:bool=false,stateBase:i32=0,stateCount:i32=0;
@inline export function init(s:i32,p:i32):void{assert(s>=0&&s<=16&&p>=0&&p<=32);}
@inline export function io():i32{return i32(IO);}
@inline export function begin():void{
  eventCount=0;current=-1;listCount=0;listMissing=false;const n=v2.count(9),h=v2.handle();
  // v1 reads back what it wrote in the same call: state reads come from the candidate bank the writes go to.
  for(let i=0;i<v2.count(1);i++){const at=v2.row(1,i);if(load<i32>(at)!=h)continue;stateBase=load<i32>(at+16);stateCount=load<i32>(at+20);}
  for(let i=0;i<n;i++){if(v2.eventWord(i,1)!=h)continue;assert(eventCount<16);store<i32>(EVENTS+usize(eventCount)*4,i);eventCount++;}
}
@inline export function finish():i32{return 0;}
@inline export function seats():i32{return v2.count(7);}
@inline export function seat(index:i32):i32{assert(index>=0&&index<v2.count(7));return v2.playerHandle(index);}
@inline export function seatPose(index:i32,component:i32):f64{assert(index>=0&&index<v2.count(7)&&component>=0&&component<4);return v2.playerValue(index,component);}
@inline export function edges():i32{return v2.count(8);}
@inline export function edge(index:i32,field:i32):i32{assert(index>=0&&index<v2.count(8));return v2.edgeWord(index,field);}
@inline export function edgeAxis(index:i32,axis:i32):f64{assert(index>=0&&index<v2.count(8));return v2.edgeValue(index,axis);}
@inline export function absolute(relative:i32):f64{return v2.absoluteTick(relative);}
@inline export function header(index:i32):f64{
  assert(index>=0&&index<5);
  if(index==0)return v2.absoluteTick(v2.currentTick());
  if(index==1)return f64(v2.currentTick()-v2.previousTick())/60;
  if(index==2)return f64(v2.handle());
  if(index==3)return f64(v2.self());
  return f64(eventCount);
}
@inline export function state(index:i32):f64{assert(index>=0&&index<stateCount);v2.state(index);return load<f64>(v2.row(3,stateBase+index));}
@inline export function setState(index:i32,value:f64):void{v2.setState(index,value);}
@inline export function parameter(index:i32):f64{return v2.parameter(index);}
@inline export function events():i32{return eventCount;}
@inline export function selectEvent(index:i32):void{assert(index>=0&&index<eventCount);current=load<i32>(EVENTS+usize(index)*4);}
@inline export function event(field:i32):f64{
  assert(field>=0&&field<6&&current>=0);
  if(field==0)return f64(v2.eventWord(current,0));
  if(field==1)return f64(u32(v2.eventWord(current,2)));
  return v2.eventValue(current,field-2);
}
/** Append one output row of bank kind (10 commands, 11 misses), keeping the header count beside it. */
function append(kind:i32,header:usize):usize{
  const d=IO+128+usize(kind-1)*24,n=load<u32>(d+16);assert(n<load<u32>(d+12));
  store<u32>(d+16,n+1);store<u32>(IO+header,n+1);return v2.row(kind,i32(n));
}
export function command(op:i32,target:i32,a:f64=0,b:f64=0,c:f64=0):void{
  const at=append(10,56);
  store<i32>(at,v2.handle());store<i32>(at+4,op);store<i32>(at+8,target);store<u32>(at+12,0);
  store<f64>(at+16,a);store<f64>(at+24,b);store<f64>(at+32,c);store<f64>(at+40,0);store<f64>(at+48,0);store<f64>(at+56,0);
}
function reply(op:f64,a:f64,b:f64):i32{
  const n=v2.count(12),h=v2.handle();
  for(let i=0;i<n;i++){const at=v2.row(12,i);if(load<i32>(at)==h&&load<f64>(at+24)==op&&load<f64>(at+32)==a&&load<f64>(at+40)==b)return i;}
  return -1;
}
function miss(op:i32,a:f64,b:f64):void{
  const n=v2.count(11),h=v2.handle();
  for(let i=0;i<n;i++){const at=v2.row(11,i);if(load<i32>(at)==h&&load<i32>(at+8)==op&&load<f64>(at+24)==a&&load<f64>(at+32)==b)return;}
  const at=append(11,60);
  store<i32>(at,h);store<u32>(at+4,0);store<i32>(at+8,op);store<u32>(at+12,0);store<i32>(at+16,load<i32>(IO+28));store<i32>(at+20,0);
  store<f64>(at+24,a);store<f64>(at+32,b);for(let w:usize=40;w<80;w+=8)store<f64>(at+w,0);
}
@inline function nominal(op:i32):i32{switch(op){${nominal}default:return 0;}}
export function read(op:i32,a:f64=0,b:f64=0):f64{
  if(op==12)return v2.random(1);
  const i=reply(f64(op),a,b);if(i<0){miss(op,a,b);return 0;}
  const at=v2.row(12,i);assert(load<u32>(at+8)==1);return load<f64>(at+48);
}
export function list(op:i32,a:f64=0,b:f64=0):i32{
  const key=${DECISION_V2_LIST_KEY}+op,i=reply(f64(key),a,b);
  if(i<0){miss(key,a,b);listMissing=true;listBase=0;listCount=nominal(op);return listCount;}
  const at=v2.row(12,i);assert(load<u32>(at+8)==1);
  listMissing=false;listCount=i32(load<u32>(at+12));listBase=i32(load<u32>(at+20));assert(listCount<=96);return listCount;
}
@inline export function listAt(index:i32):f64{
  assert(index>=0&&index<listCount);if(listMissing)return 0;return load<f64>(v2.row(13,listBase+index));
}
`;
}

/** Generated bindings plus the v2 entry: one `ws_step` that runs each due binding's inbox through the row's handlers. */
export function generateDecisionBindingsV2(input: unknown, registries: DecisionRegistries, options: { development?: boolean } = {}): {
  row: DecisionScriptRow; path: string; bindings: string; glue: string; layout: V2Layout; sources: Readonly<Record<string, string>>;
} {
  const row = parseDecisionScripts([input])[0]; if (row === undefined) throw new Error('Missing decision row');
  const unsupported = row.reads.filter(name => Object.hasOwn(NOMINAL, name) && NOMINAL[name as keyof typeof NOMINAL] === 0);
  if (unsupported.length > 0) throw new Error(`Decision v2 has no miss shape for lists ${unsupported.join(', ')}`);
  const v1 = generateDecisionBindings(row, registries, { ...options, core: '../../sdk/as/wsDecisionV2' });
  const handlers = row.on.map(name => DECISION_HANDLERS[name]);
  const glue = [`import {${handlers.map(handler => handler.name).join(',')}} from './${row.source.slice(0, -3)}';`,
    `import {__ws,Clock} from './${v1.path.slice(0, -3)}';`, "import * as v2 from './sdk/as/wsV2';",
    'export function ws_abi():i32{return 2;}', `export function ws_io():i32{return ${DECISION_V2_IO};}`,
    'export function ws_init(lo:i32,hi:i32,fuel:i32):i32{__ws.init();return 0;}',
    'export function ws_step(tick:i32,fuel:i32):i32{v2.beginState();for(let b:i32=0;b<v2.count(1);b++){if(!v2.beginBinding(b))continue;',
    '__ws.begin();for(let index:i32=0;index<__ws.count();index++){__ws.select(index);switch(i32(__ws.value(0))){',
    ...row.on.map(name => `case ${SCRIPT_V1_EVENTS[name]}:${DECISION_HANDLERS[name].name}(${DECISION_HANDLERS[name].args});break;`),
    'default:unreachable();}}__ws.end();v2.endBinding();}return 0;}'].join('\n');
  // H8: format 0.85 parses `inputs`; a row from an older format has none
  const inputs = (row as { readonly inputs?: true }).inputs === true;
  const bindings = inputs ? `${v1.bindings}\n${inputBindings()}\n` : v1.bindings;
  return { row, path: v1.path, bindings, glue, layout: decisionLayoutV2(row.pages, inputs),
    sources: { [v1.path]: bindings, 'sdk/as/wsDecisionV2.ts': decisionCoreV2Source(), 'sdk/as/wsV2.ts': v2CoreSource(DECISION_V2_IO) } };
}

/** One v2 module per row, from the same authored sources and the same budget, handler and import law as v1. */
export async function compileDecisionScriptsV2(input: unknown, registries: DecisionRegistries, authored: ReadonlyMap<string, string>, options: DecisionBuildOptions): Promise<{
  readonly rows: readonly { readonly row: DecisionScriptRow; readonly bytes: Uint8Array; readonly artifact: { readonly abi: 2; readonly minor: 0; readonly compilerRevision: number; readonly admissionRevision: number; readonly hash: string; readonly lane: 'sim'; readonly pages: number; readonly ioBytes: number } }[];
}> {
  const captured = await captureDecisionSources(authored, options), rows = [];
  for (const row of parseDecisionScripts(input)) {
    const built = generateDecisionBindingsV2(row, registries, options), sources = { ...built.sources, ...captured.entry(row, built.path) };
    const bytes = await compileScriptV2(built.glue, { maximumPages: row.pages, ioBytes: built.layout.bytes, lane: 'sim', sources, ...(options.compileMemo === undefined ? {} : { compileMemo: options.compileMemo }) });
    rows.push({ row, bytes, artifact: { abi: 2 as const, minor: 0 as const, compilerRevision: SCRIPT_V2_REVISIONS.compiler, admissionRevision: SCRIPT_V2_REVISIONS.admission,
      hash: hashImmutableBytes(bytes), lane: 'sim' as const, pages: row.pages, ioBytes: built.layout.bytes } });
  }
  return { rows };
}
