#!/usr/bin/env node
// `wildshard` (SDK-SPLIT SP10, D4, Q34): the one command an author installs. It only dispatches (bin/route.mjs).
// - `build <source>` runs @wildshard/build's compiled bin (dist/build.mjs, from its prepack) straight away: no dev, no
//   engine, no vite. A built folder (`build <folder>` with a shard.json), recorded builds (`--input-receipt`) and
//   `--behaviour-only` stay on dev's CLI, which owns them; so does a checkout whose build is not compiled yet.
// - `lane browser|heavy …` (meta DEV-TOOLS DT1a) runs the installed engine's lane script (bin/lane.mjs).
// - Every other verb, help and `--version` load dev's CLI (packages/dev/bin/wildshard.mjs) only when they run.
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildBin, inPackage, isLane } from './route.mjs';

if (isLane(process.argv.slice(2))) {
  const { runLane } = await import('./lane.mjs');
  /** @type {string[]} */
  const from = [];
  try { from.push(dirname(inPackage('@wildshard/dev', 'package.json'))); } catch { /* no dev: the cwd's install only */ }
  process.exit(await runLane(process.argv.slice(3), [...from, process.cwd()]));
}
const build = buildBin(process.argv.slice(2));
// SDK 0.5.0 plan M2: dev's bin refuses a verb while a migration is pending; `build` skips dev's bin, so ask here.
const gate = build === undefined ? undefined : await import(pathToFileURL(inPackage('@wildshard/dev', 'scripts/migration-gate.mjs')).href);
if (gate !== undefined && await gate.migrationGate(process.argv.slice(2), process.cwd())) process.exitCode = 1;
else {
  // Build's bin reads its operands from argv[2]; dev's bin reads the verb from argv[2] as before.
  if (build !== undefined) process.argv.splice(1, 2, build);
  await import(pathToFileURL(build ?? inPackage('@wildshard/dev', 'bin/wildshard.mjs')).href);
}
