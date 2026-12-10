/**
 * HOST-AUDIT prepare-checks: what the client's prepare step refuses, caught by `wildshard check` before an upload.
 * Two Wave 1 uploads passed every sim proof and then failed prepare on engine v0.1.137 (Pine "Missing quadruped pose
 * joint: neck1", Driftwood "Undeclared fixed draw: reef-fish"). Both are pure data checks over the built product, so
 * they run in the validate step with the engine's own rules written once here:
 *
 * - a creature whose body names a fixed skeleton the engine poses (`quadruped`) must have every joint that pose reads in
 *   its skin's rig (engine `QuadrupedRigPose`, `entities/animalRig.ts`: body, neck1, neck2, head, tail and the twelve leg
 *   joints; the client binds a `quadruped` body as `kit.quadruped`, so earL, earR and belly stay optional);
 * - every slot a world stage draws must be declared in the shard's fixed draws (engine `fixedDraws().handle`).
 */
import { CREATURE_SKELETONS, skeletonBones } from '@wildshard/format/creatureSkeletons';
import { resolveSkinLookFiles } from '@wildshard/format/skinAssets';
import type { Shardfile } from '@wildshard/format/shardSchema';

/** A finding in check's shape: a stable code (refusals.ts names its rule) and the words. */
export interface PrepareFinding { readonly code: string; readonly message: string }

/** The joints the engine's pose reads for a body naming this skeleton (only the quadruped's pose refuses a missing one). */
export function requiredPoseJoints(skeleton: string): readonly string[] {
  return skeleton === 'quadruped' ? skeletonBones(CREATURE_SKELETONS.quadruped) : [];
}

/** Each creature naming a fixed skeleton whose skin rig lacks a joint its pose needs, one finding per creature. */
export function creatureRigRefusals(source: Pick<Shardfile, 'rows' | 'files'>, assets: ReadonlyMap<string, Uint8Array>): PrepareFinding[] {
  return source.rows.species.flatMap((row): PrepareFinding[] => {
    const body = row.body;
    if (body?.skeleton === undefined) return [];
    const look = source.rows.looks.find(entry => entry.species === row.id && entry.id === body.look);
    if (look?.recipe !== 'platform.skin') return [];
    const required = requiredPoseJoints(body.skeleton);
    const resolved = resolveSkinLookFiles(source, look, assets);
    const skins = [resolved.skin, ...resolved.variants?.values() ?? []].map(skin => skin.row);
    const missing = new Set(skins.flatMap(skin => {
      const have = new Set(skin.rig.joints[0]);
      return required.filter(joint => !have.has(joint));
    }));
    return missing.size === 0 ? [] : [{ code: 'creature-rig-joints',
      message: `creature ${row.id} names skeleton '${body.skeleton}' but its rig lacks ${[...missing].join(', ')}: the client pose needs them (name no skeleton to play the rig's own clips)` }];
  });
}

type Json = unknown;
const record = (value: Json): Record<string, Json> | undefined => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, Json> : undefined;
const list = (value: Json): readonly Json[] => Array.isArray(value) ? value : [];
const text = (value: Json): string[] => typeof value === 'string' ? [value] : [];

/** The draw slots one world-assembly stage reads (engine `worldAssembly.ts`, per stage kind). */
export function stageSlots(stage: Json): string[] {
  const row = record(stage);
  if (row === undefined) return [];
  const draws = record(row['draws']);
  return [
    ...text(record(row['draw'])?.['slot']),
    ...list(row['models']).flatMap(model => text(record(model)?.['draw'])),
    ...text(record(record(row['site'])?.['draws'])?.['specimen']), ...text(record(record(row['site'])?.['draws'])?.['world']),
    ...text(record(record(row['life'])?.['cloud'])?.['draw']),
    ...Object.values(draws ?? {}).flatMap(text),
  ];
}

/** The slots of a fixed-draw rows array (`FixedDrawRowsSchema`: each row a `slot`, its `channels` and a source). */
function rowSlots(rows: Json): string[] {
  return list(rows).flatMap(row => {
    const entry = record(row);
    return entry !== undefined && Array.isArray(entry['channels']) ? text(entry['slot']) : [];
  });
}

/**
 * Every fixed-draw slot the shard declares: each `models/*` section's `draws` rows, and every JSON file of fixed-draw
 * rows (a page's or a `fixed-draws` stage's own file, named by a feature, not by a section).
 */
export function declaredDrawSlots(sections: ReadonlyMap<string, unknown>, files: readonly { readonly hash: string; readonly kind: string }[] = [],
  assets: ReadonlyMap<string, Uint8Array> = new Map()): Set<string> {
  const slots = new Set<string>();
  for (const [name, section] of sections) {
    if (name.startsWith('models/')) for (const slot of rowSlots(record(section)?.['draws'])) slots.add(slot);
  }
  for (const file of files) {
    const bytes = file.kind === 'json' ? assets.get(file.hash) : undefined;
    if (bytes === undefined || bytes[0] !== 0x5b) continue;
    try { for (const slot of rowSlots(JSON.parse(new TextDecoder().decode(bytes)) as Json)) slots.add(slot); } catch { /* not rows */ }
  }
  return slots;
}

/** Each world stage naming a draw slot the shard never declared (the geometry's build name is not a slot). */
export function stageSlotRefusals(sections: ReadonlyMap<string, unknown>, files: readonly { readonly hash: string; readonly kind: string }[] = [],
  assets: ReadonlyMap<string, Uint8Array> = new Map()): PrepareFinding[] {
  const declared = declaredDrawSlots(sections, files, assets);
  const plan = record(sections.get('client/plan'));
  return list(plan?.['features']).flatMap(feature => {
    const assembly = record(feature);
    if (assembly?.['kind'] !== 'world.assembly') return [];
    return list(record(assembly['rows'])?.['stages']).flatMap((stage): PrepareFinding[] => {
      const id = text(record(stage)?.['id'])[0] ?? '(stage)';
      return stageSlots(stage).filter(slot => !declared.has(slot)).map(slot => ({ code: 'undeclared-fixed-draw',
        message: `stage ${id} draws slot '${slot}', which no fixed draw declares (declared: a models/* draws row's slot, not a geometry's build name)` }));
    });
  });
}
