import * as v from 'valibot';
import { WaypointsSchema, type Waypoints, type WaypointPost } from '@wildshard/format/waypoints';
import type { PlaceTags } from '@wildshard/format/placeTags';
import type { WaterDriver, WaterFall, WaterSwell } from '@wildshard/format/waterMotion';
import type { Shardfile } from '@wildshard/format/shardSchema';
import { emitPlatformSections } from './platformSections';
import type { EmittedSections } from './sections';

/**
 * HOST-AUDIT HA29 (G26 with G21), the sdk's writer: where a player comes back is `world/waypoints`' posts. Every build
 * writes the start post from the shard's spawn (and a respawn post for each encounter that says where its fighter
 * stands up), unless the shard writes its own posts. These are the places the format's `ha29-spawn-posts` repair
 * writes, so a rebuilt shard and a repaired upload carry the same posts. `world/spawn` and the encounter `respawn` stay
 * until HA29's delete step, so an engine that still reads them puts players where it did.
 */

/** The `world/waypoints` section. */
export type AuthorWaypoints = Waypoints;
/** One post: a respawn, checkpoint or travel post. */
export type AuthorWaypointPost = WaypointPost;
/** HOST-AUDIT HA8 (G12): the `world/tags` section: declared tags, tagged points, links and volumes. */
export type AuthorPlaceTags = PlaceTags;
/** HOST-AUDIT HA10 (G4): a water body's swell, what moves its level, and a falling sheet of water. */
export type AuthorWaterSwell = WaterSwell;
export type AuthorWaterDriver = WaterDriver;
export type AuthorWaterFall = WaterFall;

/** The start post's id, as the format's repair names it. */
export const START_POST = 'start';

const FULL_TURN = Math.PI * 2;
/** A yaw in radians folded into one turn about zero: the same facing, inside the post's bounds. */
function turned(yaw: number): number {
  const folded = yaw - FULL_TURN * Math.round(yaw / FULL_TURN);
  return Object.is(folded, -0) ? 0 : folded;
}

/** The start respawn post a spawn stands for. */
export function startPost(spawn: Readonly<{ x: number; y: number; z: number; yaw: number }>): WaypointPost {
  return { id: START_POST, kind: 'respawn', at: [spawn.x, spawn.y, spawn.z], yaw: turned(spawn.yaw), start: true };
}

type Placed = Pick<Shardfile, 'spawn'> & { readonly encounters?: readonly { readonly id: string; readonly respawn?: { readonly at: readonly number[]; readonly yaw: number } }[] };

/** The posts a shard's spawn and encounter respawns stand for: the start, then one respawn post per encounter that the
 *  format admits beside it (an encounter whose post it refuses stays behind alone, as in the repair). */
export function startPosts(shard: Readonly<Placed>): AuthorWaypoints | undefined {
  const start = [startPost(shard.spawn)];
  const fits = (post: WaypointPost): boolean => v.safeParse(WaypointsSchema, { posts: [...start, post] }).success;
  const encounters = (shard.encounters ?? []).flatMap((row): WaypointPost[] => {
    if (row.respawn === undefined) return [];
    const [x = 0, y = 0, z = 0] = row.respawn.at;
    return [{ id: `${row.id}.respawn`, kind: 'respawn', at: [x, y, z], yaw: turned(row.respawn.yaw), encounter: row.id }];
  }).filter(fits);
  const section = { posts: [...start, ...encounters] };
  return v.safeParse(WaypointsSchema, section).success ? section : undefined;
}

/** A build's platform sections with `world/waypoints` written from the shard's spawn, when the shard writes none. */
export function withStartPosts(platform: EmittedSections | undefined, shard: Readonly<Placed>): EmittedSections | undefined {
  if (platform?.sections.some((row) => row.name === 'world/waypoints') === true) return platform;
  const posts = startPosts(shard);
  if (posts === undefined) return platform;
  const added = emitPlatformSections(new Map([['world/waypoints', posts]]));
  const sections = [...platform?.sections ?? [], ...added.sections].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const files = new Map([...platform?.files ?? [], ...added.files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  return { sections, files };
}
