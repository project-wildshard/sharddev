// PUSH-GATE PG4, PG5 (meta asks 2026-12-03 rows 19 and 22; Jake D1, D4, D6): sharddev's pre-push, `pnpm check:push`.
// A push sends one small change; this proves that change and nothing else, in 3 minutes or less on a loaded machine.
// `pnpm check` stays the whole suite: hosted CI runs every member of it (ci.yml `check` and `products`), and releases.
//
//   WS_PUSH_FILES  the paths the pushed range changes, one per line (.githooks/run-checks.mjs sets it)
//   WS_PUSH_MODE   docs     only prose changed: the cheap repo checks, no tests
//                  ci-only  a change no test maps to (a lockfile, package.json, a tsconfig or Vitest config, .github/):
//                           the static checks here, the suite on hosted CI (D6)
//                  related  the static checks, then the tests the change can reach (PG5)
// Run by hand, it reads the range `origin/main...HEAD`. Every step prints its seconds; the first red stops it.
// test/hosted-only.json lists the files that never run here (PG6, J222: over 20 s); hosted CI runs them.
// oxlint-disable-next-line import/no-nodejs-modules -- a node script: it runs the checks as children.
import { spawnSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- it reads the hosted-only list and finds the tests beside a file.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- paths from the repo root.
import { basename, dirname, extname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const CODE = /\.(?:ts|tsx|js|mjs|cjs)$/u;
const FORMATTABLE = /\.(?:ts|tsx|js|mjs|cjs|json|jsonc)$/u;
const TEST = /\.test\.(?:ts|tsx|mjs|js)$/u;
/** Each Vitest package and the workspace packages whose source its tests import (package.json dependencies). */
const VITEST = { sdk: ['sdk', 'kit', 'upload'], build: ['build', 'sdk', 'kit', 'upload'], dev: ['dev', 'build', 'sdk', 'kit', 'upload'] };
/** Root node test folders: a changed file here runs the tests that name it. */
const NODE_TESTS = ['src/test', 'src/test/.kit', '.githooks', '.agents/hooks/test'];

const hosted = new Set(JSON.parse(readFileSync(join(ROOT, 'test/hosted-only.json'), 'utf8')).files.map((file) => file.path));
const files = changedFiles().filter((path) => existsSync(join(ROOT, path)));
const mode = process.env.WS_PUSH_MODE || modeOf(files);

/** The pushed range's paths, or by hand the branch's against origin/main. */
function changedFiles() {
  const named = process.env.WS_PUSH_FILES;
  if (named !== undefined) return named.split('\n').filter(Boolean);
  const diff = spawnSync('git', ['diff', '--name-only', '--no-renames', 'origin/main...HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return diff.status === 0 ? diff.stdout.split('\n').filter(Boolean) : [];
}

/** The same rule as .githooks/run-checks.mjs's, for a run by hand. @param {string[]} paths */
function modeOf(paths) {
  if (paths.length > 0 && paths.every((path) => /\.(?:md|txt)$/u.test(path) || path.startsWith('docs/'))) return 'docs';
  const unmapped = paths.some((path) => /(?:^|\/)(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig[^/]*\.json|vitest[^/]*\.(?:ts|mjs|js)|\.node-version)$/u.test(path)
    || path.startsWith('.github/') || path.startsWith('.bin-deps/') || path.startsWith('kit/'));
  return unmapped ? 'ci-only' : 'related';
}

/** @type {{ name: string, command: string, args: string[], cwd?: string }[]} */
const steps = [];
const add = (name, command, args, cwd = ROOT) => steps.push({ name, command, args, cwd });

if (mode !== 'docs') {
  add('bin-pins', 'node', ['src/scripts/.kit/bin-pins.mjs']);
  add('typecheck', 'pnpm', ['run', '--silent', 'typecheck']); // D4: the whole repo, 31 s
  // The commit lane's lists: code under src/, kit/ and each packages/<name>/src, relative to the root.
  const owned = files.filter((path) => /^(?:src|kit|packages\/[^/]+\/src)\//u.test(path));
  const lint = owned.filter((path) => CODE.test(path)), format = owned.filter((path) => FORMATTABLE.test(path));
  if (lint.length > 0) add('lint', 'pnpm', ['run', '--silent', 'lint', ...lint]);
  if (format.length > 0) add('format:check', 'pnpm', ['run', '--silent', 'format:check', '--no-error-on-unmatched-pattern', ...format]);
}
// The cheap repo checks, each under 2 s.
add('check:asks', 'pnpm', ['run', '--silent', 'check:asks']);
add('check:agents', 'pnpm', ['run', '--silent', 'check:agents']);
add('check:agent-sync', 'pnpm', ['run', '--silent', 'check:agent-sync']);
add('check:parity', 'pnpm', ['run', '--silent', 'check:parity']);
add('retired-vocabulary', 'node', ['src/scripts/retired-vocabulary.mjs']);
add('sdk-exports', 'node', ['src/scripts/sdk-exports.mjs', 'check']);
add('keychain-check', 'node', ['--check', 'src/scripts/.kit/chromium-keychain-check.mjs']);
if (mode === 'related') relatedTests();
if (mode !== 'docs') heroTemplates();

/** WASM-HOST H13 (2026-12-06): a template's hero is stamped with its built content, so a change that moves the content
 *  (the starter's decision rows to ABI 2.0, 43ee497f) leaves it stale, and only main's starter build said so. A change under
 *  a package's src builds each template that carries a hero here; the build refuses a stale one (8 s warm). */
function heroTemplates() {
  if (!files.some((path) => /^packages\/[^/]+\/src\//u.test(path))) return;
  const shards = join(ROOT, 'packages/sdk/src/shards');
  for (const name of readdirSync(shards).filter((entry) => existsSync(join(shards, entry, 'hero.json'))).sort())
    add(`${name} hero`, 'node', ['../dev/bin/wildshard.mjs', 'build', `src/shards/${name}`, `tmp/push-hero/${name}`], join(ROOT, 'packages/sdk'));
}

/** PG5: the tests the change can reach, at 2 Vitest workers; nothing in test/hosted-only.json. */
function relatedTests() {
  const ownerOf = (path) => /^packages\/([^/]+)\//u.exec(path)?.[1];
  const code = files.filter((path) => CODE.test(path) || /\.json$/u.test(path));
  for (const [pkg, reads] of Object.entries(VITEST)) {
    const reached = code.filter((path) => reads.includes(ownerOf(path) ?? '') && !hosted.has(path));
    if (reached.length === 0) continue;
    const at = join(ROOT, 'packages', pkg);
    const skip = [...hosted].filter((path) => path.startsWith(`packages/${pkg}/`)).flatMap((path) => ['--exclude', relative(at, join(ROOT, path))]);
    add(`vitest related (${pkg})`, 'pnpm', ['exec', 'vitest', 'related', '--run', '--passWithNoTests', '--maxWorkers=2', ...skip, ...reached.map((path) => join(ROOT, path))], at);
  }
  // node tests: a package's own suite when the change is in it, else the test files that name the changed file.
  if (code.some((path) => ownerOf(path) === 'kit')) add('test:content', 'pnpm', ['run', '--silent', 'test:content']);
  if (code.some((path) => ownerOf(path) === 'cli')) add('cli tests', 'pnpm', ['--filter', '@wildshard/cli', 'test']);
  if (code.some((path) => ownerOf(path) === 'upload')) add('upload tests', 'node', ['--test', '--test-concurrency=2', 'packages/upload/src/**/*.test.ts']);
  const devNode = nodeTests(code.filter((path) => /^packages\/dev\/src\/(?:cli|server|test)\//u.test(path)), ['packages/dev/src/cli', 'packages/dev/src/server', 'packages/dev/src/test']);
  if (devNode.length > 0) add('dev node tests', 'node', ['--test', '--test-concurrency=2', ...devNode.map((path) => relative('packages/dev', path))], join(ROOT, 'packages/dev'));
  const rootNode = nodeTests(code.filter((path) => !path.startsWith('packages/')), NODE_TESTS);
  if (rootNode.length > 0) add('root node tests', 'node', ['--test', '--test-concurrency=2', ...rootNode]);
}

/** The node test files a change reaches: a changed test runs itself; a changed source runs each test in `folders`
 * (and beside it) whose text names its file. Hosted-only files never. @param {string[]} changed @param {string[]} folders */
function nodeTests(changed, folders) {
  /** @type {Set<string>} */ const chosen = new Set();
  const candidates = (folder) => existsSync(join(ROOT, folder)) ? walk(folder).filter((path) => TEST.test(path)) : [];
  for (const path of changed) {
    if (TEST.test(path)) { chosen.add(path); continue; }
    const name = basename(path, extname(path));
    for (const test of new Set([...folders, dirname(path)].flatMap(candidates))) {
      if (readFileSync(join(ROOT, test), 'utf8').includes(`${name}${extname(path)}`) || basename(test).startsWith(`${name}.`)) chosen.add(test);
    }
  }
  return [...chosen].filter((path) => !hosted.has(path)).sort();
}

/** The files under `folder` (relative to the root), not into node_modules. @param {string} folder @returns {string[]} */
function walk(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'tmp' ? [] : walk(path);
    return [path];
  });
}

console.info(`push gate: ${mode}, ${files.length} changed file(s); ${steps.length} step(s)`);
const started = Date.now();
for (const { name, command, args, cwd } of steps) {
  const at = Date.now();
  const done = spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env });
  const seconds = ((Date.now() - at) / 1000).toFixed(1);
  // Vitest names the files it ran itself; a node test step names its list here.
  if (name.endsWith('node tests')) console.info(`  ${name} ran: ${args.filter((arg) => TEST.test(arg)).map((arg) => relative(ROOT, resolve(cwd, arg))).join(', ')}`);
  console.info(`  ${done.status === 0 ? 'ok' : 'RED'} ${name} ${seconds} s`);
  if (done.status !== 0) {
    console.error(`push gate: ${name} is red (${((Date.now() - started) / 1000).toFixed(1)} s in)`);
    process.exit(done.status ?? 1);
  }
}
console.info(`push gate: green in ${((Date.now() - started) / 1000).toFixed(1)} s${mode === 'related' ? '' : '; hosted CI runs the suite'}`);
