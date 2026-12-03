// SDK-SPLIT SP10: which program a `wildshard` invocation runs. Kept apart from the bin so tests can import it.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
/** @param {string} name @param {string} file @returns {string} `file` inside the installed package `name`. */
export const inPackage = (name, file) => resolve(dirname(require.resolve(`${name}/package.json`)), file);

/** @param {readonly string[]} args @returns {string | undefined} build's compiled bin, when this `build` is its to run. */
export function buildBin(args) {
  const [command, operand] = args;
  if (command !== 'build' || operand === undefined || operand.startsWith('-')) return undefined;
  if (args.some(arg => arg === '--help' || arg === '-h' || arg === '--behaviour-only' || arg.startsWith('--input-receipt='))) return undefined;
  // `build <folder>` of a built shard file folder (SA3) is dev's: it writes the shard file, no generators run.
  if (existsSync(resolve(operand, 'shard.json')) && !existsSync(resolve(operand, 'shard.config.ts'))) return undefined;
  return ['scripts/run-source.mjs', 'dist/build.mjs'].map(file => inPackage('@wildshard/build', file)).find(file => existsSync(file));
}

/**
 * Meta DEV-TOOLS DT1a: `lane …` runs this package's bin/lane.mjs, except `lane --help`, which dev's help prints like
 * every verb's.
 * @param {readonly string[]} args @returns {boolean} whether this invocation is the lane verb's to run
 */
export const isLane = args => args[0] === 'lane' && args[1] !== '--help' && args[1] !== '-h';

/** @param {readonly string[]} args @returns {string} the script this invocation runs. */
export function route(args) {
  if (isLane(args)) return resolve(import.meta.dirname, 'lane.mjs');
  return buildBin(args) ?? inPackage('@wildshard/dev', 'bin/wildshard.mjs');
}
