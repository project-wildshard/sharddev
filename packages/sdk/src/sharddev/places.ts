import * as v from 'valibot';
import { WaypointsSchema, type Waypoints, type WaypointPost } from '@wildshard/format/waypoints';
import type { PlaceTags } from '@wildshard/format/placeTags';
import type { WaterDriver, WaterFall, WaterSwell } from '@wildshard/format/waterMotion';
import type { Shardfile } from '@wildshard/format/shardSchema';
import { emitPlatformSections } from './platformSections';
import type { EmittedSections } from './sections';

/**
 * HOST-AUDIT HA29 (G26 with G21), the sdk's writer: where a player comes back is `world/waypoints`' posts. Every build
 * writes the start post from the shard's spawn, unless the shard writes its own posts; a fight's respawn post is the
 * shard's own (`world.waypoint(..., { kind: 'respawn', encounter })`). Format 0.113 deleted the encounter `respawn`
 * (HA29 D), so the sdk no longer reads one; the format's `ha29-spawn-posts` repair lifts an old upload's into a post.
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

type Placed = Pick<Shardfile, 'spawn'>;

/** The posts a shard's spawn stands for: the start post alone (the format repair writes the same one). */
export function startPosts(shard: Readonly<Placed>): AuthorWaypoints | undefined {
  const section = { posts: [startPost(shard.spawn)] };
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
