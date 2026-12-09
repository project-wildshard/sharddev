import { HELD_CLASSES, type HeldClass } from '@wildshard/format/itemTemplate';
import type { LookStyle, WorldField } from '@wildshard/format/lookStyle';
import type { ModelLibrary, ModelRow } from '@wildshard/format/modelLibrary';
import type { ShardRows } from '@wildshard/format/rows';
import type { UiWidget, UiWidgetInput } from '@wildshard/format/uiWidgets';
import type { WeatherClimate } from '@wildshard/format/weatherClimate';
import type { Camp, Population } from '@wildshard/format/population';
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
 *   a camp; `world.camp` and `world.population` in a scene, the Shardfile's `creatures` in a project.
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
