// J186: actual publishable tarballs, not generator rows. CI only.
import '@wildshard/engine/scripts/format-hook.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const { readTar } = await import('@wildshard/format/tar');
const { manifestFolders, builtShardFolders } = await import('@wildshard/build/scripts/shard-outputs.mjs');
const bin = resolve(import.meta.dirname, '../../bin/wildshard.mjs');
const declared = builtShardFolders(process.cwd(), manifestFolders(process.cwd()));
const built = existsSync('out') ? readdirSync('out', { withFileTypes: true }).filter(row => row.isDirectory() && !row.name.startsWith('.') && row.name !== 'tars').map(row => row.name) : [];
assert.deepEqual(built.sort(), declared.map(row => row.slug).sort());
// HOST-AUDIT nuke-tail: Pastel Plain was the last declared product, so the starter, built on its own
// (WS_STARTER_OUT, as template-play reads it), is the product this checkout packs.
const expected = [...declared.map(({ slug }) => ({ slug, directory: resolve('out', slug) })),
  ...process.env.WS_STARTER_OUT ? [{ slug: 'mossgate', directory: resolve(process.env.WS_STARTER_OUT) }] : []];
assert.ok(expected.length, 'This checkout must declare its products or build the starter (WS_STARTER_OUT)');
for (const { slug, directory } of expected) test(`${slug}: publishable tarball includes its real discovery document`, { timeout: 9_500 }, () => {
  const parent = process.env.WS_PROOF_SCRATCH ?? tmpdir();
  mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, 'shard-package-'));
  try {
    const tar = join(root, `${slug}.tar`);
    const done = spawnSync(process.execPath, [bin, 'pack', directory, '--out', tar], { encoding: 'utf8', timeout: 8_000 });
    assert.ifError(done.error);
    assert.equal(done.status, 0, `${done.stdout}\n${done.stderr}`);
    const files = readTar(readFileSync(tar));
    const discoveries = [...files].filter(([name]) => name.endsWith('/discovery.json'));
    assert.equal(discoveries.length, 1, 'Each shipped product must be discoverable');
    const [, bytes] = discoveries[0], document = JSON.parse(new TextDecoder().decode(bytes));
    assert.equal(document.slug, slug);
    assert.ok(document.data.shardfile, 'The discovery document must point to the actual shardfile');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
