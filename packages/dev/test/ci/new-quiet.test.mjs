// CLEAN-TEMPLATE CT2 (Jake, onboarding grill Q51: a new zone prints zero budget warnings, by fixing the template or the
// check, never by hiding them). Ring 2, CI only (J186): the installed CLI, outside the checkout, runs `new` on the real
// template, then `check` and `dev`, and fails on any budget line either prints. check's report reads the format copy the
// installed engine depends on, not the sdk's, so only an installed run sees a stale engine pin.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { installWildshard } from '../../src/test/helpers/install.ts';

const parent = process.env.WS_PROOF_SCRATCH ?? tmpdir();
mkdirSync(parent, { recursive: true });
const root = mkdtempSync(join(parent, 'new-quiet-'));
after(() => rmSync(root, { recursive: true, force: true }));
const bin = installWildshard(root), app = join(root, 'app'), repo = join(app, 'my-zone'), source = join(repo, 'src');
const env = { ...process.env, WILDSHARD_GEN_CACHE: join(root, 'generation'), WILDSHARD_SHARDFILE_CACHE: join(root, 'compiler') };

/** A line about a budget: the build's G453 and AP28 lines, check's report-only warnings and their fix lines, the parts
 *  table's overruns, the library's same-bytes line and the far target's. */
const BUDGET = /Output budget|report-only|\bover:|exceeds budget|over the resident target|AP28|past the 16 brightest/u;

/** Every budget line in a command's output; the unprepared-draft warning every new zone gets is not one. */
function budgetLines(output) {
  return output.split('\n').filter(line => BUDGET.test(line) && !/unprepared draft/u.test(line));
}

function run(args, timeout) {
  const done = spawnSync(process.execPath, [bin, ...args], { cwd: app, encoding: 'utf8', timeout, env });
  assert.ifError(done.error);
  return done;
}

test('wildshard new copies the real template', { timeout: 120_000 }, () => {
  const done = run(['new', repo, 'my-zone'], 115_000);
  assert.equal(done.status, 0, `${done.stdout}\n${done.stderr}`);
});

test('wildshard check on a new zone passes and prints no budget line', { timeout: 300_000 }, () => {
  const done = run(['check', source, join(repo, 'checked')], 295_000), output = `${done.stdout}${done.stderr}`;
  const lines = budgetLines(output);
  assert.deepEqual(lines, [], `check printed ${String(lines.length)} budget lines:\n${lines.join('\n')}`);
  assert.equal(done.status, 0, output);
  assert.match(done.stdout, /^check pass in /mu);
});

test('wildshard dev on a new zone builds and serves it with no budget line', { timeout: 300_000 }, async context => {
  // dev fetches the engine's dev client; a stand-in client served locally keeps the test off the network.
  const client = join(root, 'dev-client');
  mkdirSync(client, { recursive: true });
  writeFileSync(join(client, 'index.html'), '<!doctype html><html><head></head><body></body></html>');
  writeFileSync(join(client, 'build-flags.json'), JSON.stringify({ devserver: true }));
  const engine = dirname(createRequire(join(bin, '../../package.json')).resolve('@wildshard/engine/package.json'));
  writeFileSync(join(client, 'version.json'), JSON.stringify({ build: 'fixture', clientVersion: JSON.parse(readFileSync(join(engine, 'package.json'), 'utf8')).version, saveEpoch: 1 }));
  const archive = join(root, 'devserver-client.tar.gz');
  execFileSync('tar', ['-czf', archive, '-C', client, '.']);
  const release = createServer((_request, response) => { response.end(readFileSync(archive)); });
  await new Promise(done => { release.listen(0, '127.0.0.1', done); });
  context.after(() => { release.close(); });
  const url = `http://127.0.0.1:${String(release.address().port)}/devserver-client.tar.gz`;
  const dev = spawn(process.execPath, [bin, 'dev', source], { cwd: app, env: { ...env, WILDSHARD_DEV_CLIENT_URL: url, WILDSHARD_DEV_CLIENT_CACHE: join(root, 'dev-client-cache') } });
  context.after(() => { dev.kill(); });
  let output = '';
  // dev builds the zone, then prints its URL: every build line is out by then.
  await new Promise((done, fail) => {
    dev.stdout.on('data', chunk => { output += chunk; if (/wildshard dev: http:\/\/\S+/u.test(output)) done(); });
    dev.stderr.on('data', chunk => { output += chunk; });
    dev.once('exit', code => { fail(new Error(`wildshard dev exited ${String(code)}: ${output}`)); });
  });
  dev.kill();
  const lines = budgetLines(output);
  assert.deepEqual(lines, [], `dev printed ${String(lines.length)} budget lines:\n${lines.join('\n')}`);
});
