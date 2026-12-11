import { HELD_CLASSES, type HeldClass } from '@wildshard/format/itemTemplate';
import type { LookStyle, WorldField } from '@wildshard/format/lookStyle';
import type { ModelLibrary, ModelRow } from '@wildshard/format/modelLibrary';
import type { ShardRows } from '@wildshard/format/rows';
import type { UiWidget, UiWidgetInput } from '@wildshard/format/uiWidgets';
import type { WeatherClimate } from '@wildshard/format/weatherClimate';
import type { ShardCreatures } from '@wildshard/format/creatures';
import { ENCODING_BYTES, worldFieldByteLength, type FieldBytes, type WorldFieldEncoding } from '@wildshard/format/worldFieldBytes';
import { CampSchema, type Camp, type Population } from '@wildshard/format/population';
import * as v from 'valibot';
import type { PlayerLevels } from '@wildshard/format/playerLevels';
import type { ScenePage, ScenePages } from '@wildshard/format/scenePages';
import type { Senses } from '@wildshard/format/senses';
import { emitNamedBlobs, nameBlob, type NamedBlob, type NamedBlobKind } from './blobs';
import { registeredJsonSchema } from './formatJsonSchema';
import { encodeCanonicalJson } from './immutable';
import { emitPlatformSections, type PlatformSectionName } from './platformSections';
import type { ProjectOutput } from './projectOutput';
import type { EmittedSections } from './sections';


/**
 * HOST-AUDIT's newer rows, the sdk's writers. Each row is the format's own: these write it where the format reads it and
 * check it with the format's parser, nothing more, so a shard emits a row the day the format admits it.
 *
 * - **look style** (HA7, `look/look`'s `look.style` and `look.fields`): a Shardfile field; a scene shard writes it with
 *   `world.style`, a project shard in its Shardfile.
 * - **model library** (HA11, `models/library`): a platform section; `withHostRows(output, { models })`.
 * - **weather climate** (HA9, a `world/weather` row's `climate`): a Shardfile row; `world.weather` in a scene.
 * - **held documents** (HA14, `items/held/<class>/<id>.json`): named files checked by their class's contract;
 *   `heldDocument`, then `withHostRows(output, { held })`. The item row names it by `held`; its `slots`, `equip`,
 *   `ammo.kind` and `verbs` are fields of the `combat/items` row itself.
 * - **widgets and panels** (HA28, `ui/ui`'s `widgets`): a Shardfile field; `world.widget` in a scene.
 * - **camps and the population** (HA15, `actors/creatures`' `camps` and `population`): a roster, wildlife ring or herd is
 *   a camp; `world.camp` and `world.population` in a scene, the Shardfile's `creatures` in a project. A camp may stand
 *   fixed `points` (one body each, keeping place, yaw, variant, scale, seed and id), so an old zone's spawn groups move
 *   onto camps with `spawnGroupCamps`; a species' standing limb pose is a `limbPoses` row (`world.limbPoses`).
 * - **baked world fields** (HA7, a `look.fields` row's `bake` file): `bakeWorldField` writes the format's byte layout.
 * - **pages** (HA12/13, `world/pages`): stacked layers and the forest, meadow, cave, interior and mover pages; a platform
 *   section, `world.pages` in a scene, `withHostRows(output, { pages })` in a project.
 * - **levels** (HA30, `player/levels`): level bands and the XP rules; `world.levels`, or `withHostRows(output, { levels })`.
 * - **senses** (HA20, `actors/senses`): cover the player hides in, stance, noise, ambush, safe volumes and talk grace;
 *   `world.senses`, or `withHostRows(output, { senses })`. A species' own `senses` and `mount` are fields of its row.
 */

/** HA7: the one look style and the world fields it reads. */
export type AuthorLookStyle = LookStyle;
export type AuthorWorldField = WorldField;
/** HA11: the model library section and one of its models. */
export type AuthorModelLibrary = ModelLibrary;
export type AuthorModelRow = ModelRow;
/** HA9: a plain weather row and its climate. */
export type AuthorWeatherRow = ShardRows['weather'][number];
export type AuthorWeatherClimate = WeatherClimate;
/** HA28: a widget (a panel among them), as authored and as admitted. */
export type AuthorWidget = UiWidgetInput;
export type AuthorWidgetRow = UiWidget;
/** HA15: a camp (a seeded spawn area: roster, wildlife, herd) and the population rules over every camp. */
export type AuthorCamp = Camp;
export type AuthorPopulation = Population;
/** HA15: a `limbPoses` row (`actors/creatures`): the standing limb pose its species' bodies take. */
export type AuthorLimbPose = NonNullable<ShardCreatures['limbPoses']>[number];
/** HA12/13: the `world/pages` section and one of its pages. */
export type AuthorScenePages = ScenePages;
export type AuthorScenePage = ScenePage;
/** HA30: the `player/levels` section. */
export type AuthorPlayerLevels = PlayerLevels;
/** HA20: the `actors/senses` section. */
export type AuthorSenses = Senses;
/** HA14: a held presentation class. */
export type AuthorHeldClass = HeldClass;

/** HA14: the held classes, each a document schema. */
export const HELD_DOCUMENT_CLASSES: readonly HeldClass[] = HELD_CLASSES;

/** HA14: the named file an item's held document is, by its class and id. */
export function heldDocumentName(heldClass: HeldClass, id: string): string {
  if (!HELD_CLASSES.includes(heldClass)) throw new Error(`Unknown held class: ${String(heldClass)}`);
  return `items/held/${heldClass}/${id}.json`;
}

/** HA14: an item's held document as a named file, checked by its class's contract. */
export function heldDocument(heldClass: HeldClass, id: string, document: unknown): NamedBlob {
  const name = heldDocumentName(heldClass, id), schema = registeredJsonSchema(name);
  if (schema === undefined) throw new Error(`No held contract for ${name}`);
  return nameBlob(name, 'json', new TextEncoder().encode(encodeCanonicalJson(document)), { jsonSchema: schema });
}

/** HA11: every product file a `models/library` row names (its GLB, lod levels, far form, shadow proxy, mesh colliders
 *  and card image), with where it is named: engine 0.1.130's own list, which refuses a build that holds none of one. */
export function modelLibraryFiles(library: Pick<ModelLibrary, 'models'>): { readonly file: string; readonly at: string }[] {
  return library.models.flatMap((row) => {
    const at = (part: string): string => `models/library ${row.id} ${part}`;
    const shadow = row.shadow?.cast === 'proxy' ? row.shadow.file : undefined;
    return [
      ...(row.file === undefined ? [] : [{ file: row.file, at: at('file') }]),
      ...(row.card?.image === undefined ? [] : [{ file: row.card.image, at: at('card image') }]),
      ...(row.lods ?? []).flatMap((lod, index) => lod.file === undefined ? [] : [{ file: lod.file, at: at(`lod ${String(index)}`) }]),
      ...(row.far === undefined ? [] : [{ file: row.far.file, at: at('far') }]),
      // HA11 (format 0.101): a variant may carry its own far image
      ...(row.variants ?? []).flatMap((variant) => variant.far === undefined ? [] : [{ file: variant.far.file, at: at(`variant ${variant.id} far`) }]),
      ...(shadow === undefined ? [] : [{ file: shadow, at: at('shadow proxy') }]),
      ...(row.colliders ?? []).flatMap((collider, index) => collider.kind === 'mesh' ? [{ file: collider.file, at: at(`collider ${String(index)}`) }] : []),
    ];
  });
}

const MODEL_FILE_KINDS: ReadonlyMap<string, NamedBlobKind> = new Map([['glb', 'glb'], ['ktx2', 'ktx2'], ['png', 'image'], ['jpg', 'image'], ['jpeg', 'image'], ['webp', 'image']]);

/** HA11: a file a library row names, as a named file under exactly that name (a GLB, KTX2 or image, by its extension). */
export function modelFile(name: string, bytes: Uint8Array): NamedBlob {
  const kind = MODEL_FILE_KINDS.get(name.slice(name.lastIndexOf('.') + 1).toLowerCase());
  if (kind === undefined) throw new Error(`A model file is a .glb, .ktx2 or image: ${name}`);
  return nameBlob(name, kind, bytes);
}

/** The newer rows a project's output carries beside the ones it writes itself. */
export interface HostRows {
  /** HA11: the model library (`models/library`) */
  readonly models?: ModelLibrary;
  /** HA12/13: the pages (`world/pages`) */
  readonly pages?: ScenePages;
  /** HA30: the levels (`player/levels`) */
  readonly levels?: PlayerLevels;
  /** HA20: the senses (`actors/senses`) */
  readonly senses?: Senses;
  /** HA14: held documents (`heldDocument`) */
  readonly held?: readonly NamedBlob[];
  /** HA11: the files the library's rows name (`modelFile`), unless the output already holds them by those names */
  readonly files?: readonly NamedBlob[];
  /** any other platform section the pinned format names, by name */
  readonly sections?: ReadonlyMap<PlatformSectionName, unknown>;
}

function mergedSections(own: EmittedSections | undefined, added: EmittedSections): EmittedSections {
  const names = new Set((own?.sections ?? []).map((row) => row.name));
  const clash = added.sections.find((row) => names.has(row.name));
  if (clash !== undefined) throw new Error(`Section ${clash.name} is written twice`);
  const sections = [...own?.sections ?? [], ...added.sections].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const files = [...own?.files ?? [], ...added.files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return { sections, files: new Map(files) };
}

/** A project's output with the newer rows added: the platform sections through their defining parsers, the held
 *  documents as named files. A section the output already writes is refused, not replaced. */
export function withHostRows<Output extends Pick<ProjectOutput, 'platform' | 'namedFiles' | 'assets'>>(output: Output, rows: HostRows): Output {
  const values = rows.sections === undefined ? new Map<PlatformSectionName, unknown>() : new Map<PlatformSectionName, unknown>(rows.sections);
  const typed: readonly (readonly [PlatformSectionName, unknown])[] = [['models/library', rows.models], ['world/pages', rows.pages], ['player/levels', rows.levels], ['actors/senses', rows.senses]];
  for (const [name, value] of typed) {
    if (value === undefined) continue;
    if (values.has(name)) throw new Error(`Section ${name} is written twice`);
    values.set(name, value);
  }
  let next: Output = output;
  if (values.size > 0) next = { ...next, platform: mergedSections(next.platform, emitPlatformSections(values)) };
  const blobs = [...rows.held ?? [], ...rows.files ?? []];
  if (blobs.length > 0) {
    const emitted = emitNamedBlobs(blobs), names = new Set((next.namedFiles ?? []).map((file) => file.name));
    const clash = emitted.files.find((file) => names.has(file.name));
    if (clash !== undefined) throw new Error(`Named file ${String(clash.name)} is written twice`);
    next = { ...next, namedFiles: [...next.namedFiles ?? [], ...emitted.files], assets: new Map([...next.assets ?? [], ...emitted.assets]) };
  }
  if (rows.models !== undefined) {
    const held = new Set((next.namedFiles ?? []).map((file) => file.name));
    const missing = modelLibraryFiles(rows.models).find(({ file }) => !held.has(file));
    if (missing !== undefined) throw new Error(`${missing.at} names ${missing.file}, which the build does not hold: add it under that name (modelFile)`);
  }
  return next;
}

/**
 * HOST-AUDIT HA15 (G8), the port writer: an old zone's spawn groups moved onto `actors/creatures` camps, one camp per
 * group with a point per body (its place, yaw, variant, scale, seed and id), so no body moves or is renamed and a save
 * keyed on a body's id still finds it. Engine's camp-port tests (`camp-port-pine`, `camp-port-driftwood`) prove this
 * exact move plays as the rows played.
 *
 * A group moves only when every row in it agrees on species, brain, strike, returns, rank, leash and tags, and none
 * carries what a camp can't say (a `when`, a `count`, a `home`, a perch body, a `hold`, a `place`, a phase offset).
 * A group a fight or a script owns stays rows (`owned`). Everything else stays as it was.
 */

type SpawnRow = ShardCreatures['spawns'][number];

/** A spawn script's step and the bodies it stands (`actors/spawn-scripts`): a rival it stood on call stands as its
 *  camp's own point, out of the world until the script stands it, as its main is. */
export interface SpawnScriptBodies {
  readonly step: string;
  readonly species: readonly { readonly id: string; readonly kind: string; readonly variant: string }[];
}

export interface SpawnCampsOptions {
  /** spawn groups a fight or a script owns: they stay rows */
  readonly owned?: ReadonlySet<string>;
  /** the shard's spawn scripts, whose extra bodies of the main's kind join its camp */
  readonly scripts?: readonly SpawnScriptBodies[];
  /** the camps' own group word (`herd` by default: herd-mates hear each other's alarm, as a spawn group's did) */
  readonly group?: NonNullable<Camp['group']>;
}

/** What `spawnGroupCamps` made: the camps, and the rows left (every row not moved, in its order). */
export interface SpawnCamps {
  readonly camps: Camp[];
  readonly spawns: SpawnRow[];
  /** the ids of the rows that became camp points */
  readonly moved: ReadonlySet<string>;
}

const same = (rows: readonly SpawnRow[], pick: (row: SpawnRow) => unknown): boolean => {
  const first = JSON.stringify(pick(rows[0] as SpawnRow));
  return rows.every((row) => JSON.stringify(pick(row)) === first);
};
const PICKS: readonly ((row: SpawnRow) => unknown)[] = [
  (row) => row.species, (row) => row.brain, (row) => row.strike, (row) => row.respawn, (row) => row.respawnWhen,
  (row) => row.rank, (row) => row.leash, (row) => row.tags,
];
const unsayable = (row: SpawnRow): boolean => row.when !== undefined || row.count !== undefined || row.home !== undefined
  || row.perchBody !== undefined || row.hold !== undefined || row.place !== undefined || row.phaseOffset !== undefined;

// format `camps[].respawn.fade` (shard-format 7690984f, past 0.110): only a format that admits it gets it. 0.110's strict
// respawn refuses the key, so on it a row's fade stays behind, as before, and the shard still builds
const PROBE = { id: 'probe', species: 'probe', count: { min: 1, max: 1 }, area: { kind: 'disc', at: [0, 0], radius: 1 }, brain: null, strike: null };
let fadeAdmitted: boolean | undefined;
function campFades(): boolean {
  fadeAdmitted ??= v.safeParse(CampSchema, { ...PROBE, respawn: { after: 1, scope: 'body', fade: 1 } }).success;
  return fadeAdmitted;
}

function campOf(id: string, rows: readonly SpawnRow[], group: NonNullable<Camp['group']>): Camp {
  const first = rows[0]; if (first === undefined) throw new Error(`Empty spawn group ${id}`);
  const cx = rows.reduce((sum, row) => sum + row.at[0], 0) / rows.length, cz = rows.reduce((sum, row) => sum + row.at[2], 0) / rows.length;
  const radius = Math.max(...rows.map((row) => Math.hypot(row.at[0] - cx, row.at[2] - cz))) + 0.5;
  const after = first.respawn, when = first.respawnWhen;
  return {
    id, species: first.species, count: { min: rows.length, max: rows.length }, area: { kind: 'disc', at: [cx, cz], radius },
    brain: first.brain, strike: first.strike, group,
    ...(first.rank === undefined ? {} : { rank: first.rank }),
    ...(first.leash === undefined ? {} : { leash: first.leash }),
    ...(first.tags === undefined ? {} : { tags: first.tags }),
    ...(after === undefined ? {} : { respawn: { after, scope: 'body' as const,
      ...(when?.spread === undefined ? {} : { spread: when.spread }), ...(when?.away === undefined ? {} : { away: when.away }),
      // format `camps[].respawn.fade` (past 0.110): the row's fade comes along, so its body stands as late
      ...(when?.fade === undefined || !campFades() ? {} : { fade: when.fade }) } }),
    points: rows.map((row) => ({ at: [...row.at], yaw: row.yaw, variant: row.variant, scale: row.scale, seed: row.seed, id: row.id })),
  } as Camp;
}

/** An old zone's spawn groups as camps, with a point per body (HA15's port). */
export function spawnGroupCamps(spawns: readonly SpawnRow[], options: SpawnCampsOptions = {}): SpawnCamps {
  const owned = options.owned ?? new Set<string>(), scripts = options.scripts ?? [], word = options.group ?? 'herd';
  const groups = new Map<string, SpawnRow[]>();
  for (const row of spawns) if (row.group !== undefined) groups.set(row.group, [...groups.get(row.group) ?? [], row]);
  const moved = new Set<string>(), camps: Camp[] = [];
  for (const [id, rows] of groups) {
    if (owned.has(id) || !PICKS.every((pick) => same(rows, pick)) || rows.some(unsayable)) continue;
    const camp = campOf(id, rows, word), main = rows[0] as SpawnRow, script = scripts.find((row) => row.step === id);
    const mainKind = script?.species.find((row) => row.variant === main.variant)?.kind;
    const points = [...camp.points ?? []];
    for (const row of script?.species ?? []) {
      if (row.kind !== mainKind || points.some((point) => point.variant === row.variant)) continue;
      points.push({ at: [...main.at], yaw: main.yaw, variant: row.variant, scale: 1, seed: main.seed, id: `${id}.${row.id}` } as (typeof points)[number]);
    }
    camps.push({ ...camp, points, count: { min: points.length, max: points.length } });
    for (const row of rows) moved.add(row.id);
  }
  return { camps, spawns: spawns.filter((row) => !moved.has(row.id)), moved };
}

/**
 * HOST-AUDIT HA7 (G30), the baked world field writer: a `look.fields` row's `bake` file in the format's byte layout
 * (`@wildshard/format/worldFieldBytes`, 0.101): no header, `width = ceil((max.x - min.x) / cell)` cells along +x and
 * `depth` along +z, row by row from `min.z` up, each row from `min.x` up; a cell's channels together, little-endian,
 * in the row's `encoding` (`u8` 0 to 255 and `u16` 0 to 65535 for 0 to 1; `f16` and `f32` the value itself).
 *
 * `sample(x, z)` is read at each cell's centre (`min + (i + 0.5, j + 0.5) * cell`) and answers one value per channel.
 * An integer encoding clamps to 0..1 and rounds; a value that is not finite is refused (the engine refuses a NaN cell).
 */
export type WorldFieldSample = (x: number, z: number) => number | readonly number[];

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** IEEE 754 half from a number (round to nearest even), little-endian bits. */
function toHalf(value: number): number {
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  f32[0] = value;
  const x = u32[0] as number, sign = (x >>> 16) & 0x8000, exponent = (x >>> 23) & 0xff, mantissa = x & 0x7f_ffff;
  if (exponent === 0xff) return sign | 0x7c00 | (mantissa === 0 ? 0 : 0x200);
  const e = exponent - 127 + 15;
  if (e >= 0x1f) return sign | 0x7c00;
  if (e <= 0) {
    if (e < -10) return sign;
    const m = mantissa | 0x80_0000, shift = 14 - e, half = m >>> shift, rest = m & ((1 << shift) - 1), mid = 1 << (shift - 1);
    return sign | (rest > mid || (rest === mid && (half & 1) === 1) ? half + 1 : half);
  }
  const half = sign | (e << 10) | (mantissa >>> 13), rest = mantissa & 0x1fff;
  return rest > 0x1000 || (rest === 0x1000 && (half & 1) === 1) ? half + 1 : half;
}

/** A baked world field's bytes: `row`'s layout, each cell's channels from `sample` at its centre. */
export function bakeWorldField(row: Omit<FieldBytes, 'id' | 'file'> & { readonly id?: string }, sample: WorldFieldSample): Uint8Array {
  const encoding: WorldFieldEncoding = row.encoding ?? 'u8', size = ENCODING_BYTES[encoding];
  const width = Math.ceil((row.max[0] - row.min[0]) / row.cell), depth = Math.ceil((row.max[1] - row.min[1]) / row.cell);
  const length = worldFieldByteLength({ ...row, id: row.id ?? 'field' });
  const bytes = new Uint8Array(length), view = new DataView(bytes.buffer);
  let at = 0;
  for (let j = 0; j < depth; j++) {
    for (let i = 0; i < width; i++) {
      const x = row.min[0] + (i + 0.5) * row.cell, z = row.min[1] + (j + 0.5) * row.cell;
      const answer = sample(x, z), values = typeof answer === 'number' ? [answer] : answer;
      if (values.length !== row.channels) throw new Error(`World field ${row.id ?? ''}: cell (${String(i)}, ${String(j)}) answered ${String(values.length)} channels, not ${String(row.channels)}`);
      for (const value of values) {
        if (!Number.isFinite(value)) throw new Error(`World field ${row.id ?? ''}: cell (${String(i)}, ${String(j)}) is not a finite number`);
        if (encoding === 'u8') view.setUint8(at, Math.round(clamp01(value) * 255));
        else if (encoding === 'u16') view.setUint16(at, Math.round(clamp01(value) * 65535), true);
        else if (encoding === 'f16') view.setUint16(at, toHalf(value), true);
        else view.setFloat32(at, value, true);
        at += size;
      }
    }
  }
  return bytes;
}
