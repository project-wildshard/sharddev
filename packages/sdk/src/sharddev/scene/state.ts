import type { Shardfile } from '@wildshard/format/shardSchema';
import type { compileNumericScriptV2 } from '../numericScriptV2';
import { numericContract } from '@wildshard/format/numericFrameV2';
import type { ScriptV2ContractRows } from '@wildshard/format/scriptContract';
import { hashImmutableBytes } from '../immutable';
import type { ScenePickup, SceneStateWrite, ShardScene } from './description';
import { countMax } from './lower';
import { SceneRefusalError } from './refusal';

/**
 * SHARD-SOURCE SS-GF0: scene state with no script of the author's. A use prompt's `sets` writes a state field and a panel
 * part's `shownWhen` reads one (`world.interact`, `world.part`); this back end writes what a mesa shard's author types by
 * hand for its gate:
 *
 * - **state**: each field once, a flag (`bool`) or a count (`i32`, 0 to its largest `max` or set value), public when
 *   shared and the owner's when a player's, ids from 6001 past any `extend` declares;
 * - **hooks**: a `hooks.scenes` row per use (its id is the prompt's, its event type its own, from 6001); a shared use that
 *   gives no `unless` is spent while its field already holds what it would write (a `<use>.spent` condition), so a lit
 *   shrine's prompt goes; a player use opts in by naming its own spent condition;
 * - **targets**: a `targets.panels` row per shown panel, shown and solid while the field holds `equals`;
 * - **sim**: one generated server module (`stateModuleSource`, a mesa shard's `src/sources/gate.as` shape: read the use
 *   events, write the fields) compiled with the sdk's pinned AssemblyScript as an ABI v2 numeric script (WASM-HOST H13:
 *   the numeric frame, `./sdk/as/wsNumeric`) and bound to the player, so it runs once per player on their own body and a
 *   player write is theirs.
 *
 * SS-GF1a1b: a pickup (`world.pickup`) adds its tool (`items.rows`, a `kit.lantern` the loadout does not carry, so the
 * engine starts it on its stand), a `hooks.scenes` row and an `itemActions` take (action 3, with its `setsFlag`), and the
 * tool's `fuel` and `lit` as the owner's player fields projected by `itemFields`, which is how a page shows a lantern the
 * server burns; those projections need a state lane, so a scene with pickups always has the module.
 *
 * No format change: these are the sections a shard declares today.
 */

/** The first state field id and event type the sdk takes (clear of a mesa shard's 101 to 302 and the item hooks' 102). */
export const SCENE_STATE_BASE = 6001;
/** The host's player actor and its script handle (`fnv1a32('actor.player') & 0x7fffffff`, engine `numericScriptEntityId`). */
export const PLAYER_ACTOR = 'actor.player', PLAYER_HANDLE = 1106943697;
/** The generated module's pages (ABI v2's numeric frame); the budget still reserves what the ABI v0 module took. */
const PAGES = 1, RESERVED_PAGES = 2;
/** The `sim/modules` row declaring the generated module's ABI v2 numeric contract (as pastel-plain's behaviour does). */
export function sceneStateModuleRow(hash: string): { id: string; module: string; side: 'sim' } & ScriptV2ContractRows {
  const { abi, lane, pages, ioBytes, compilerRevision, admissionRevision } = numericContract(PAGES);
  return { id: 'scene.state', module: `blobs/wasm/${hash}.wasm`, side: 'sim', abi, lane, pages, ioBytes, compilerRevision, admissionRevision };
}
/** A script reads at most this many numeric fields (format `stateRules`, engine `DeclaredScriptWorld`). */
const NUMERIC_FIELDS = 24;

type Field = Shardfile['state']['shared'][number];
/** One declared field the generated module writes: its id, scope, and its slot in the ABI input. */
interface Written { readonly name: string; readonly id: number; readonly scope: 'player' | 'shared'; readonly slot: number }
/** One use the module answers: its event type, its field, and what it writes. */
interface Use { readonly type: number; readonly field: Written; readonly write: SceneStateWrite }

/**
 * `shard` with the scene's state lane, compiled by `compile` (the build's injected `ctx.compileScript`: an author bundle
 * never imports the compiler); `null` when the scene sets nothing (and shows nothing).
 */
export async function withSceneState(shard: Shardfile, scene: ShardScene, compile: typeof compileNumericScriptV2): Promise<{ shard: Shardfile; module: { hash: string; bytes: Uint8Array } } | null> {
  const plan = sceneStatePlan(shard, scene);
  if (plan === null) return null;
  const bytes = await compile('state', { 'state.ts': plan.source }, { pages: PAGES });
  const hash = hashImmutableBytes(bytes);
  return { shard: plan.apply(hash, bytes), module: { hash, bytes } };
}

/**
 * The pure half: the declared rows and the module's AssemblyScript source; `apply` binds the compiled module. Runs after
 * `extend` and the anchored rows (`withAnchored`), so it numbers past them and refuses a name declared twice.
 */
export function sceneStatePlan(shard: Shardfile, scene: ShardScene): { source: string; apply: (hash: string, bytes: Uint8Array) => Shardfile } | null {
  const writes = scene.anchored.writes ?? [], pickups = scene.anchored.pickups ?? [];
  if (writes.length === 0 && pickups.length === 0) return null;
  // state: each field once, numbered past what extend declares
  const takenIds = new Set([...shard.state.shared, ...shard.state.player].map((f) => f.id));
  const names = new Set([...shard.state.shared, ...shard.state.player].map((f) => f.name));
  const nextFree = (taken: Set<number>): number => { let id = SCENE_STATE_BASE; while (taken.has(id)) id++; taken.add(id); return id; };
  const declared = new Map<string, { row: Field; scope: 'player' | 'shared' }>();
  for (const write of writes) {
    if (declared.has(write.field)) continue;
    if (names.has(write.field)) throw new SceneRefusalError(write.use, `extend declares state field ${write.field} too`, 'Declare it once: drop the field from extend, or name the scene\'s another');
    const uses = writes.filter((w) => w.field === write.field), id = nextFree(takenIds);
    const privacy = write.scope === 'shared' ? 'public' as const : 'owner' as const;
    declared.set(write.field, { scope: write.scope, row: write.kind === 'bool' ? { id, name: write.field, type: 'bool', privacy, default: false }
      : { id, name: write.field, type: 'i32', privacy, default: 0, min: 0, max: countMax(uses) } });
  }
  const field = (scope: 'player' | 'shared'): Field[] => [...declared.values()].filter((f) => f.scope === scope).map((f) => f.row);
  // SS-GF1a1b: each pickup tool's fuel and light, the owner's, numbered after the written fields
  const tools = toolRows(shard, pickups), held: Field[] = [], itemFields: { item: string; fieldId: number; property: 'fuel' | 'lit' }[] = [];
  for (const tool of tools) {
    const base = tool.id.slice('tool.'.length);
    for (const [property, name] of [['fuel', `${base}.fuel`], ['lit', `${base}.lit`]] as const) {
      if (names.has(name) || declared.has(name)) throw new SceneRefusalError(pickups.find((p) => p.tool.id === tool.id)?.use ?? tool.id, `state field ${name} is declared twice`, 'Rename the tool or the field');
      const id = nextFree(takenIds);
      held.push(property === 'fuel' ? { id, name, type: 'f64', privacy: 'owner', default: 1, min: 0, max: 1 } : { id, name, type: 'bool', privacy: 'owner', default: false });
      itemFields.push({ item: tool.id, fieldId: id, property });
    }
  }
  const state = { ...shard.state, shared: [...shard.state.shared, ...field('shared')], player: [...shard.state.player, ...field('player'), ...held] };
  const numeric = (list: readonly Field[]): Field[] => list.filter((f) => f.type !== 'string').sort((a, b) => a.id - b.id);
  const shared = numeric(state.shared), player = numeric(state.player);
  if (shared.length + player.length > NUMERIC_FIELDS) throw new SceneRefusalError(writes[0]?.use ?? pickups[0]?.use ?? 'scene', `the shard declares ${shared.length + player.length} number fields, over the ${NUMERIC_FIELDS} a script reads`, 'Set fewer fields, or share one count between uses');
  // the ABI input: tick, dt, command, entity, token, role, the two counts, then shared and player values by id
  const written = new Map([...declared.values()].map(({ row, scope }) => {
    const slot = scope === 'shared' ? 8 + shared.findIndex((s) => s.id === row.id) : 8 + shared.length + player.findIndex((p) => p.id === row.id);
    return [row.name, { name: row.name, id: row.id, scope, slot }] as const;
  }));
  // hooks: a scene per use, its event type past extend's scenes and item hooks
  const types = new Set([...shard.hooks.scenes.map((s) => s.type), ...shard.items.rows.flatMap((row) => row.hook === null ? [] : [row.hook.event])]);
  const sceneIds = new Set(shard.hooks.scenes.map((s) => s.id)), conditionIds = new Set(shard.hooks.conditions.map((c) => c.id));
  const uses: Use[] = writes.map((write) => {
    if (sceneIds.has(write.use)) throw new SceneRefusalError(write.use, `extend declares scene ${write.use} too`, 'Declare it once: drop the scene from extend, or rename the prompt');
    const target = written.get(write.field); if (target === undefined) throw new Error(`scene: no field ${write.field}`);
    return { type: nextFree(types), field: target, write };
  });
  const scenes = uses.map((use) => ({ id: use.write.use, type: use.type, value: 1 }));
  // SS-GF1a1b: a pickup's scene is the server kit's take (action 3), never the module's
  for (const pickup of pickups) {
    if (sceneIds.has(pickup.use)) throw new SceneRefusalError(pickup.use, `extend declares scene ${pickup.use} too`, 'Declare it once: drop the scene from extend, or rename the pickup');
    scenes.push({ id: pickup.use, type: nextFree(types), value: 3 });
  }
  const itemActions = pickups.map((p) => ({ scene: p.use, item: p.tool.id, action: 3 as const, ...(p.flag === undefined ? {} : { setsFlag: p.flag }) }));
  // a shared use with no `unless` of the author's is spent while its field holds what it would write
  const interactions = shard.targets.interactions.map((row) => {
    const use = uses.find((u) => u.write.use === row.id);
    if (use === undefined || use.field.scope !== 'shared' || row.unless !== undefined) return row;
    return { ...row, unless: `${row.id}.spent` };
  });
  const conditions = uses.flatMap((use) => {
    if (interactions.find((row) => row.id === use.write.use)?.unless !== `${use.write.use}.spent`) return [];
    const id = `${use.write.use}.spent`;
    if (conditionIds.has(id)) throw new SceneRefusalError(use.write.use, `extend declares condition ${id} too`, 'Rename the condition in extend');
    return [{ id, scope: use.field.scope, fieldId: use.field.id, equals: 'value' in use.write ? use.write.value : use.write.add > 0 ? use.write.max : 0 }];
  });
  // targets: a panel row per shown part, its static collider (if it has one) shown with it
  const takenPanels = new Set(shard.targets.panels.map((p) => p.panel));
  const panels = scene.parts.flatMap((part) => {
    if (part.shownWhen === undefined || part.panel === undefined) return [];
    if (takenPanels.has(part.panel)) throw new SceneRefusalError(part.name, `extend shows panel ${part.panel} too`, 'Show it once: drop the row from extend, or the part\'s shownWhen');
    const target = written.get(part.shownWhen.field); if (target === undefined) throw new Error(`scene: no field ${part.shownWhen.field}`);
    // SS-GF1a2: one collider stands for every player, so a part a player's own field shows (their socket) is never solid
    const solid = target.scope === 'shared' && part.colliders.length > 0 && part.touch === undefined && part.move === undefined;
    return [{ panel: part.panel, scope: target.scope, fieldId: target.id, equals: part.shownWhen.equals, visibleWhenMatched: true, colliders: solid ? [part.panel] : [], activeWhenMatched: true }];
  });
  const source = stateModuleSource(uses, written.size);
  return { source, apply: (hash, bytes) => {
    const resident = bytes.length + RESERVED_PAGES * 65536 * 3;
    const file = { hash, kind: 'wasm' as const, compressed: bytes.length, decoded: bytes.length, gpu: 0, triangles: 0, draws: 0, dependencies: [], critical: true };
    return {
      ...shard, state,
      hooks: { conditions: [...shard.hooks.conditions, ...conditions], scenes: [...shard.hooks.scenes, ...scenes] },
      targets: { ...shard.targets, interactions, panels: [...shard.targets.panels, ...panels],
        ...(pickups.length === 0 ? {} : { itemActions: [...shard.targets.itemActions ?? [], ...itemActions], itemFields: [...shard.targets.itemFields ?? [], ...itemFields] }) },
      ...(tools.length === 0 ? {} : { items: { ...shard.items, rows: [...shard.items.rows, ...tools] } }),
      sim: { ...shard.sim, scripts: [...shard.sim.scripts, hash], bindings: [...shard.sim.bindings ?? [], { module: hash, entity: PLAYER_HANDLE, actorId: PLAYER_ACTOR, kind: 'server' as const }] },
      files: [...shard.files, file].sort((a, b) => a.hash.localeCompare(b.hash)), critical: [...new Set([...shard.critical, hash])],
      budgets: { ...shard.budgets, sim: { resident: shard.budgets.sim.resident + resident, compressed: shard.budgets.sim.compressed + bytes.length } },
      serverBudget: { ...shard.serverBudget, memory: shard.serverBudget.memory + resident },
    };
  } };
}

type ToolRow = Extract<Shardfile['items']['rows'][number], { kind: 'tool' }>;
/** SS-GF1a1b: each pickup's tool once, as the Template's lantern row (no script hook: the server kit burns it). */
function toolRows(shard: Shardfile, pickups: readonly ScenePickup[]): ToolRow[] {
  const rows = new Map<string, ToolRow>();
  for (const { use, tool } of pickups) {
    if (rows.has(tool.id)) continue;
    if (shard.items.rows.some((row) => row.id === tool.id)) throw new SceneRefusalError(use, `extend declares item ${tool.id} too`, 'Declare it once: drop the row from extend, or rename the pickup\'s tool');
    rows.set(tool.id, { id: tool.id, kind: 'tool', family: 'kit.lantern', ui: { name: tool.name, icon: 'glyph', swapIcon: '', blurb: tool.blurb },
      view: { recipe: 'kit.lantern', colour: tool.colour, position: [-0.3, -0.3, -0.55], rotation: [0, 0, 0] }, hook: null,
      // a declared lantern keeps its numeric toggle path; no key binds it, so the stand's take is the only way it lights
      action: `${tool.id.slice('tool.'.length)}.light`, fuelSeconds: tool.fuelSeconds, intensity: tool.intensity });
  }
  return [...rows.values()];
}

/**
 * The generated module: an ABI v2 numeric server script (WASM-HOST H13; engine `server/engine/script/lane.ts` runs it as
 * it ran the ABI v0 one). Each call it reads its queued use events (`n.events()`, `n.eventType(i)`), keeps each touched
 * field's value from its input slot as it changes, and writes each changed field once: op 5 a shared field, op 6 the
 * caller's own.
 */
export function stateModuleSource(uses: readonly Use[], fields: number): string {
  const touched = [...new Map(uses.map((u) => [u.field.name, u.field])).values()];
  const local = (f: Written): number => touched.indexOf(f);
  const num = (n: number): string => `${String(n)}.0`;
  const lines = [
    '// Generated by @wildshard/sdk (SHARD-SOURCE SS-GF0): the scene\'s `sets` prompts as a server script on ABI v2\'s',
    `// numeric frame (WASM-HOST H13): the host's input row, this call's use events, one write per field (${String(Math.max(1, fields))} at most).`,
    "import * as n from './sdk/as/wsNumeric';",
    'export function onTick(): void {',
    '  const events = n.events();',
    '  if (events <= 0) return;',
    ...touched.flatMap((f) => [`  let v${String(local(f))} = n.input(${String(f.slot)});`, `  let w${String(local(f))} = false;`]),
    '  for (let i = 0; i < events; i++) {',
    '    const kind = n.eventType(i);',
    ...uses.map((u, i) => {
      const k = String(local(u.field)), head = `    ${i === 0 ? '' : 'else '}if (kind == ${num(u.type)}) {`;
      if ('value' in u.write) return `${head} v${k} = ${num(u.write.value)}; w${k} = true; }`;
      // a count climbs by `add` up to this use's max (never lowering a higher count), or falls by it to 0
      const top = num(u.write.max), add = num(u.write.add);
      return u.write.add > 0 ? `${head} if (v${k} < ${top}) { let next = v${k} + ${add}; if (next > ${top}) next = ${top}; v${k} = next; w${k} = true; } }`
        : `${head} if (v${k} > 0.0) { let next = v${k} + ${add}; if (next < 0.0) next = 0.0; v${k} = next; w${k} = true; } }`;
    }),
    '  }',
    ...touched.map((f) => `  if (w${String(local(f))}) n.effect(${f.scope === 'shared' ? '5.0' : '6.0'}, ${num(f.id)}, v${String(local(f))}, 0, 0);`),
    '}',
    '',
  ];
  return lines.join('\n');
}
