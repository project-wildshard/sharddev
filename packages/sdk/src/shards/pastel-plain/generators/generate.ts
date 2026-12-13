import type { GeneratedProject, ProjectGenerationContext } from '@wildshard/sdk/projectGeneration';
import { parseShardfile, type Shardfile } from '@wildshard/format/shardSchema';
import { bakeProps } from '@wildshard/sdk/bake/props';
import { rasterGroundMap } from '@wildshard/sdk/bake/groundMap';
import { pastelTerrain } from './terrain';
import { pastelProps } from './props';
import { pastelProduct } from './product';
import { pastelBehaviour, pastelSimModules, PASTEL_BEHAVIOUR_INPUTS } from './behaviour';
import { emitPlatformSections } from '@wildshard/sdk/platformSections';
import { startPost, type AuthorWaypointPost } from '@wildshard/sdk/places';
import mapSettings from '../data/map.json' with { type: 'json' };

/** Execute the original author laws once; only immutable cache/product files are emitted. */
export async function generate(ctx: ProjectGenerationContext): Promise<GeneratedProject> {
  const behaviour = await pastelBehaviour(ctx);
  const files = await ctx.cached({ id: 'world-product', inputs: PASTEL_BEHAVIOUR_INPUTS }, async () => {
    const produced = pastelTerrain(), { assets, ...terrain } = produced, fixture = pastelProps(20);
    try {
      const props = bakeProps(fixture.source), map = await rasterGroundMap(produced, props, mapSettings.style);
      return new Map([['map.rgba', map.pixels], ['shard.json', new TextEncoder().encode(JSON.stringify(pastelProduct(terrain, props, behaviour)))], ...assets, ...props.assets]);
    } finally { fixture.dispose(); }
  });
  const metadata = files.get('shard.json'), pixels = files.get('map.rgba');
  if (metadata === undefined || pixels === undefined) throw new Error('Missing Pastel world or map lattice');
  for (const [hash, bytes] of files) if (hash !== 'shard.json' && hash !== 'map.rgba' && ctx.asset(bytes) !== hash) throw new Error('Pastel asset hash differs');
  const shard = parseShardfile(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(metadata)));
  const platform = emitPlatformSections(new Map([['sim/modules', pastelSimModules(behaviour)], ['world/waypoints', { posts: respawnPosts(shard) }]]));
  return { shard, output: { platform }, map: { pixels } };
}

/** HOST-AUDIT HA29 D (format 0.113): the start post, then each fight's respawn post where its old encounter `respawn`
 *  stood (the origin, facing +z), as the format's `ha29-spawn-posts` repair writes them. */
function respawnPosts(shard: Readonly<Shardfile>): AuthorWaypointPost[] {
  return [startPost(shard.spawn), ...shard.encounters.map((row): AuthorWaypointPost => ({ id: `${row.id}.respawn`, kind: 'respawn', at: [0, 0, 0], yaw: 0, encounter: row.id }))];
}
