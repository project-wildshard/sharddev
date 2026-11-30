// CLEAN-TEMPLATE CT3: check and the sdk read one set of budget lines. The sdk's build warns against the format it pins;
// check's report (`@wildshard/engine/host/checkShardfile`) reads the format copy the engine depends on. When the two
// copies drift, a new zone's check prints the old lines (sharddev a820bac0 on engine 0.1.100: 44 report-only lines,
// and the report refused the new `merged` tile key). Moving the format's lines needs an engine pin bump with them.
import { expect, test } from 'vitest';
// oxlint-disable-next-line import/no-nodejs-modules -- The test finds each format copy where its package resolves it.
import { existsSync, readFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- The engine's copy resolves from the engine's own folder.
import { createRequire } from 'node:module';
// oxlint-disable-next-line import/no-nodejs-modules -- Walk up from a resolved module to its package.json.
import { dirname, join } from 'node:path';
// oxlint-disable-next-line import/no-nodejs-modules -- Import each copy by its resolved file.
import { pathToFileURL } from 'node:url';

/** The budget lines a new zone's build and check both print against, and whether a tile row may say `merged`. */
interface FormatLines {
  readonly version: string;
  readonly lines: Readonly<Record<string, number | boolean | string>>;
}

/** One format copy, as the modules it exports. */
interface FormatCopy {
  readonly version: string;
  readonly contentBounds: { readonly CONTENT_CAPS: Readonly<Record<string, unknown>> };
  readonly viewDraws: Readonly<Record<string, unknown>>;
}

const CAPS: Readonly<Record<string, readonly string[]>> = {
  l0: ['resident', 'compressed', 'triangles', 'draws'],
  l1: ['resident', 'compressed', 'triangles', 'draws'],
  far: ['resident', 'compressed', 'triangles', 'draws'],
  library: ['resident', 'compressed'],
  sim: ['resident', 'compressed'],
};

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function scalar(value: unknown): number | boolean | string {
  return typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string' ? value : 'absent';
}

/** A copy's lines: the tile, far, library and simulation lines, the view-draw and tile-triangle lines per tier, and
 *  whether it knows the merged-draw tile key (`mergedWithinTile`, format 0.82.12). */
function formatLines(copy: FormatCopy): FormatLines {
  const lines: Record<string, number | boolean | string> = {};
  for (const [kind, keys] of Object.entries(CAPS))
    for (const key of keys) lines[`${kind}.${key}`] = scalar(field(field(copy.contentBounds.CONTENT_CAPS, kind), key));
  for (const tier of ['phone', 'desktop']) {
    lines[`view draws.${tier}`] = scalar(field(copy.viewDraws['VIEW_DRAWS'], tier));
    lines[`tile triangles.${tier}`] = scalar(field(copy.viewDraws['TILE_TRIANGLES'], tier));
  }
  lines['merged tile key'] = typeof copy.viewDraws['mergedWithinTile'] === 'function';
  return { version: copy.version, lines };
}

/** Each line the two copies disagree on, naming both versions; empty when they read one set. */
function formatLineDrift(sdk: FormatLines, engine: FormatLines): string[] {
  const keys = [...new Set([...Object.keys(sdk.lines), ...Object.keys(engine.lines)])];
  return keys.filter((key) => sdk.lines[key] !== engine.lines[key]).map((key) =>
    `${key}: the sdk's format ${sdk.version} says ${String(sdk.lines[key])}, the engine's format ${engine.version} says ${String(engine.lines[key])}`);
}

/** The format copy a package resolves, as its own `@wildshard/format` import would. */
async function formatCopy(from: string): Promise<FormatCopy> {
  const resolve = createRequire(from).resolve;
  const bounds = resolve('@wildshard/format/contentBounds');
  let root = dirname(bounds);
  while (!existsSync(join(root, 'package.json'))) root = dirname(root);
  const manifest: unknown = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const load = async (file: string): Promise<Readonly<Record<string, unknown>>> => await import(pathToFileURL(file).href) as Readonly<Record<string, unknown>>;
  const contentBounds = await load(bounds);
  return { version: String(field(manifest, 'version')), contentBounds: contentBounds as FormatCopy['contentBounds'], viewDraws: await load(resolve('@wildshard/format/viewDraws')) };
}

test('the sdk and the engine dev runs read one set of budget lines', async () => {
  // the sdk builds against its own format; check runs in this package, on the engine this package pins
  const here = createRequire(import.meta.url), sdk = here.resolve('@wildshard/sdk/package.json'), engine = here.resolve('@wildshard/engine/package.json');
  const drift = formatLineDrift(formatLines(await formatCopy(sdk)), formatLines(await formatCopy(engine)));
  expect(drift, `bump the engine pin to one whose format has these lines:\n${drift.join('\n')}`).toEqual([]);
});

test('an engine on an older format names each line and both versions', () => {
  const copy = (version: string, library: number, fine: number, merged: boolean): FormatCopy => ({
    version,
    contentBounds: { CONTENT_CAPS: { l0: { resident: 4, compressed: fine, triangles: 40_000, draws: 8 }, library: { resident: library, compressed: 8 } } },
    viewDraws: { VIEW_DRAWS: { phone: 320, desktop: 400 }, ...(merged ? { mergedWithinTile: (): boolean => true } : {}) },
  });
  expect(formatLineDrift(formatLines(copy('0.82.12', 28, 0.72, true)), formatLines(copy('0.82.12', 28, 0.72, true)))).toEqual([]);
  expect(formatLineDrift(formatLines(copy('0.82.12', 28, 0.72, true)), formatLines(copy('0.82.4', 25, 0.3, false)))).toEqual([
    "l0.compressed: the sdk's format 0.82.12 says 0.72, the engine's format 0.82.4 says 0.3",
    "library.resident: the sdk's format 0.82.12 says 28, the engine's format 0.82.4 says 25",
    "merged tile key: the sdk's format 0.82.12 says true, the engine's format 0.82.4 says false",
  ]);
});
