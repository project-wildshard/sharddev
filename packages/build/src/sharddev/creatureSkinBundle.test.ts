// oxlint-disable-next-line import/no-nodejs-modules -- The native fixture owns its scratch.
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Locate the owned fixture inputs.
import { join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { executeBundle } from '@wildshard/sdk/executeBundle';
import { closeFixtures, fixtureRoot } from '@wildshard/sdk/internal/test/ownedScratch';
import { bundleAuthor } from './authorBundle';

afterAll(closeFixtures);

// Meta QA 12-01 row 9: the author bundle inlines its own copy of the meshopt decoder, so the host's awaited ready says
// nothing about it. creatureSkin reads its meshopt GLB synchronously; called while the config module evaluates, the
// bundled decoder had not compiled yet ("reading 'exports'"), and under load the same race hit a ctx.cached callback.
test('a config that compiles a creature skin while it loads reads its meshopt GLB through a ready decoder', async () => {
  const root = fixtureRoot('creature-skin-bundle-');
  try {
    mkdirSync(resolve(root, '.git'));
    mkdirSync(join(root, 'node_modules', '@wildshard'), { recursive: true });
    symlinkSync(resolve(import.meta.dirname, '../../../sdk'), join(root, 'node_modules', '@wildshard', 'sdk'), 'dir');
    symlinkSync(resolve(import.meta.dirname, '../../../kit'), join(root, 'node_modules', '@wildshard', 'kit'), 'dir');
    symlinkSync(resolve(import.meta.dirname, '../../../kit/node_modules/three'), join(root, 'node_modules', 'three'), 'dir');
    writeFileSync(resolve(root, 'shard.config.ts'), `import {BoxGeometry} from 'three';
import {humanoidSource} from '@wildshard/kit/skeletons';
import {skinnedGlb} from '@wildshard/sdk/bake/skinned';
import {creatureSkin} from '@wildshard/sdk/scene/creature';
const source=humanoidSource({look:'fixture.look',scale:1,head:new BoxGeometry(.5,.3,.2),attachments:[]});
export const row=creatureSkin({glb:skinnedGlb(source).glb,bones:source.bones,clips:[],lamps:[]},{id:'fixture.humanoid',binding:{loops:[],material:{family:'pbr',vertexColours:true}}}).row;
`);
    const chunk = await bundleAuthor(root, 'shard.config.ts');
    const loaded: unknown = await executeBundle(chunk.code, root);
    if (typeof loaded !== 'object' || loaded === null) throw new Error('Missing native author exports');
    expect(Reflect.get(loaded, 'row')).toMatchObject({ id: 'fixture.humanoid', cost: { triangles: expect.any(Number) } });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);
