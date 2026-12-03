// Meta DEV-TOOLS DT1a (D2): `wildshard lane browser|heavy`, a shard repo's stable entry to engine's machine-wide lanes.
// It runs the installed engine's own src/scripts/browser-lane.sh or heavy-lane.py with the arguments as given: the same
// locks (~/.browser-lane, ~/.wildshard-heavy-lanes), the same protocol, and no copy of either script leaves engine.
// The engine comes with @wildshard/dev, so it is found from there first, then from the folder the command runs in.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { constants } from 'node:os';

/** Each lane kind: the program that runs its engine script, and the script inside the engine package. */
export const LANES = Object.freeze({
  browser: { program: 'bash', script: 'src/scripts/browser-lane.sh' },
  heavy: { program: 'python3', script: 'src/scripts/heavy-lane.py' },
});

export const LANE_HINT = 'usage: wildshard lane browser [--max <min>] -- <cmd …> | wildshard lane heavy <resource> -- <cmd …>'
  + ' (wildshard lane --help)';

/**
 * @param {readonly string[]} from files or folders to resolve the engine from, in order
 * @returns {string | undefined} the installed @wildshard/engine folder
 */
export function engineRoot(from) {
  for (const start of from) {
    const paths = createRequire(join(start, 'noop.js')).resolve.paths('@wildshard/engine') ?? [];
    const root = paths.map(dir => join(dir, '@wildshard', 'engine')).find(dir => existsSync(join(dir, 'package.json')));
    if (root !== undefined) return root;
  }
  return undefined;
}

/**
 * @param {readonly string[]} args the arguments after `lane`
 * @param {readonly string[]} from where to look for the engine (engineRoot)
 * @returns {{ program: string, argv: string[] } | { error: string }} what to run, or why not
 */
export function laneCommand(args, from) {
  const [kind, ...rest] = args;
  const lane = kind === undefined ? undefined : Object.hasOwn(LANES, kind) ? LANES[kind] : undefined;
  if (lane === undefined) return { error: `wildshard lane: ${kind === undefined ? 'name a lane' : `unknown lane ${kind}`}\n${LANE_HINT}` };
  const root = engineRoot(from);
  if (root === undefined) {
    return { error: 'wildshard lane: no @wildshard/engine installed here; it comes with the wildshard command.\n'
      + 'Install it in this repo: pnpm add -D @wildshard/cli (then pnpm install)' };
  }
  const script = join(root, lane.script);
  if (!existsSync(script)) return { error: `wildshard lane: the installed engine (${root}) has no ${lane.script}; update it: pnpm update @wildshard/cli` };
  return { program: lane.program, argv: [script, ...rest] };
}

/**
 * Run a lane: the engine script owns the terminal, and its exit code (or signal) is this command's.
 * @param {readonly string[]} args the arguments after `lane`
 * @param {readonly string[]} from where to look for the engine
 * @returns {Promise<number>} the exit code
 */
export async function runLane(args, from) {
  const command = laneCommand(args, from);
  if ('error' in command) {
    process.stderr.write(`${command.error}\n`);
    return 64;
  }
  const child = spawn(command.program, command.argv, { stdio: 'inherit' });
  const forward = signal => { child.kill(signal); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, forward);
  return await new Promise(done => {
    child.on('error', error => {
      process.stderr.write(`wildshard lane: could not start ${command.program}: ${error.message}\n`);
      done(69);
    });
    child.on('exit', (code, signal) => done(code ?? 128 + (signal === null ? 0 : constants.signals[signal] ?? 0)));
  });
}
