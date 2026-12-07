import { mkdirSync, writeFileSync } from 'node:fs';
import { starterSpearContent } from './generators/spear.ts';
import { buildWorld, disposeWorld, worldBytes } from './generators/world.ts';

const scene = buildWorld();
try {
  mkdirSync('assets', { recursive: true });
  mkdirSync('data', { recursive: true });
  writeFileSync('assets/world.glb', worldBytes(scene));
  const spear = starterSpearContent();
  writeFileSync(`assets/${spear.hash}`, spear.model);
  writeFileSync('data/generated-spear.json', JSON.stringify({ hash: spear.hash, bytes: spear.model.length, cost: spear.cost, items: spear.items }, null, 2) + '\n');
} finally { disposeWorld(scene); }
