// oxlint-disable-next-line import/no-nodejs-modules -- Scaffold a reference project into a scratch folder.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Scaffold a reference project into a scratch folder.
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { writeReferenceProject } from './newProject';

// UP5 found (2026-11-13): a new project kept `/shardfiles/_template/shard.json`, so its build booted Template's file,
// which it never built, and hung at "Preparing application services". It loads its own slug's shard file.
test('a new reference project points at its own shard file, never the template', () => {
  const scratch = resolve(import.meta.dirname, '../../tmp');
  const parent = mkdtempSync(resolve(scratch, 'new-project-shardfile-')), project = resolve(parent, 'my-shard');
  try {
    writeReferenceProject(project, 'my-shard');
    // TR-2 (J434): the starter is a scene module, named only by its own identity.json; nothing names the template's slug.
    const text = readFileSync(resolve(project, 'src/identity.json'), 'utf8');
    expect((JSON.parse(text) as { slug: string }).slug).toBe('my-shard');
    expect(readFileSync(resolve(project, 'src/generators/shard.ts'), 'utf8')).not.toMatch(/_template|mossgate/u);
    // The checkout's own built Template output is never copied into a new project.
    for (const built of ['src/public', 'src/out']) expect(existsSync(resolve(project, built)), built).toBe(false);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});

// HOST-AUDIT HA29 (64ea1d76): Mossgate's scene gained `fightPosts(world)`, the fights' respawn posts, while the encounters
// dropped `respawn`; the new project's own shard.ts kept the old scene, so its build broke the shardfile's respawn rule
// ("encounter … names no respawn"). Its scene calls every builder Mossgate's scene calls.
test("a new reference project's scene calls every builder Mossgate's scene calls", () => {
  const builders = (text: string): string[] => [...(/\(world\) => \{([^}]*)\}/u.exec(text)?.[1] ?? '').matchAll(/(\w+)\(world\)/gu)].map((call) => call[1] ?? '');
  const mossgate = builders(readFileSync(resolve(import.meta.dirname, '../shards/mossgate/generators/shard.ts'), 'utf8'));
  expect(mossgate).toContain('fightPosts');
  const scratch = resolve(import.meta.dirname, '../../tmp');
  const parent = mkdtempSync(resolve(scratch, 'new-project-scene-')), project = resolve(parent, 'my-shard');
  try {
    writeReferenceProject(project, 'my-shard');
    expect(builders(readFileSync(resolve(project, 'src/generators/shard.ts'), 'utf8'))).toEqual(mossgate);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});
