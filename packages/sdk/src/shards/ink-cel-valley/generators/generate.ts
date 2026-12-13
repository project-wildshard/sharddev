import type { GeneratedProject, ProjectGenerationContext } from '@wildshard/sdk/projectGeneration';
import { parseShardfile, type Shardfile } from '@wildshard/format/shardSchema';
import { inkProduct } from './product';
import { inkMapPixels } from './mapProgram';
import { inkWorld } from './bake';
import { inkBehaviour, inkSimModules, INK_BEHAVIOUR_INPUTS } from './behaviour';
import { emitPlatformSections } from '@wildshard/sdk/platformSections';
import { startPost, type AuthorWaypointPost } from '@wildshard/sdk/places';

/** GR9 (G783): the ink valley's terrain, props, map and declaration, baked together in the build; only immutable
 *  cache / product files are emitted (no launcher writes the source tree). */
export async function generate(ctx: ProjectGenerationContext): Promise<GeneratedProject> {
  const behaviour = await inkBehaviour(ctx);
  const files = await ctx.cached({ id: 'world-product', native: true, inputs: INK_BEHAVIOUR_INPUTS }, async () => {
    const world = inkWorld(), pixels = await inkMapPixels(world.files);
    const assets = [...world.files].filter(([path]) => path.startsWith('assets/')).map(([path, bytes]) => [path.slice('assets/'.length), bytes] as const);
    return new Map([['map.rgba', pixels], ['shard.json', new TextEncoder().encode(JSON.stringify(inkProduct(world.terrain, world.props, behaviour)))], ...assets]);
  });
  const metadata = files.get('shard.json'), pixels = files.get('map.rgba');
  if (metadata === undefined || pixels === undefined) throw new Error('Missing Ink world or map lattice');
  for (const [hash, bytes] of files) if (hash !== 'shard.json' && hash !== 'map.rgba' && ctx.asset(bytes) !== hash) throw new Error('Ink asset hash differs');
  const shard = parseShardfile(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(metadata)));
  const platform = emitPlatformSections(new Map([['sim/modules', inkSimModules(behaviour)], ['world/waypoints', { posts: respawnPosts(shard) }]]));
  return { shard, output: { platform }, map: { pixels } };
}

/** HOST-AUDIT HA29 D (format 0.113): the start post, then each fight's respawn post where its old encounter `respawn`
 *  stood (the origin, facing +z), as the format's `ha29-spawn-posts` repair writes them. */
function respawnPosts(shard: Readonly<Shardfile>): AuthorWaypointPost[] {
  return [startPost(shard.spawn), ...shard.encounters.map((row): AuthorWaypointPost => ({ id: `${row.id}.respawn`, kind: 'respawn', at: [0, 0, 0], yaw: 0, encounter: row.id }))];
}
