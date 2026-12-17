#!/usr/bin/env node
// Meta MZ3 (J452, J453): the template zone's staging slot follows the template. The slot drifted once: the
// template's gameplay landed on main (TR-12a/b) while staging kept serving rev 3, and nothing noticed.
// `.github/workflows/template-slot.yml` republishes on every template change and runs `drift` after it and daily.
//   node src/scripts/template-slot.mjs version              the declared shard version, refused unless above staging
//   node src/scripts/template-slot.mjs stamp <shard.json>   stamp the built index before preparing it
//   node src/scripts/template-slot.mjs drift [--staging=<sha>] [--ref=<ref>]
//       red (exit 1) when staging's template commit does not contain the template's last change on <ref> (default
//       HEAD); --staging= checks a given commit instead of reading the API (rev 3's f97831a8 is red)
import { agentFetch as fetch } from '../../packages/dev/scripts/wildshard-agent-requests.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const API = (process.env.WILDSHARD_API_URL ?? 'https://api.wildshard.io').replace(/\/$/u, '');
const TEMPLATE = 'packages/sdk/src/shards/starter';
/** The template zone's slug: the one folder its `static/assets/` holds. */
const SLUG = readdirSync(new URL(`../../${TEMPLATE}/static/assets`, import.meta.url))[0] ?? 'missing';
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const flag = (/** @type {string} */ name) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/** @returns {string} */
function templateVersion() {
  const own = JSON.parse(readFileSync(new URL(`../../${TEMPLATE}/package.json`, import.meta.url), 'utf8')).version;
  if (typeof own !== 'string' || !SEMVER.test(own)) throw new Error(`${SLUG}: declared version must be X.Y.Z`);
  return own;
}

/**
 * Whether `ref`'s template differs from `live`'s by moves alone (git's R100), so staging already serves its bytes: a
 * commit that only renames the template's folder is no change to ship.
 * @param {string} live @param {string} ref @returns {boolean}
 */
function movedOnly(live, ref) {
  const rows = git('diff', '-M', '--name-status', live, ref).split('\n').filter(Boolean).map(line => line.split('\t'));
  return rows.every(([status = '', from = '', to = from]) => status === 'R100' || ![from, to].some(path => path.startsWith(`${TEMPLATE}/`)));
}

/** @returns {Promise<{ version: string, commit: string, channel: string }>} */
async function staging() {
  const response = await fetch(`${API}/api/catalogue/shards/${SLUG}`);
  if (!response.ok) throw new Error(`GET /api/catalogue/shards/${SLUG}: ${String(response.status)}`);
  const row = /** @type {{ version?: unknown, commit?: unknown, channel?: unknown }} */ (await response.json());
  if (typeof row.version !== 'string' || typeof row.commit !== 'string') throw new Error(`${SLUG}: the catalogue names no version or commit`);
  return { version: row.version, commit: row.commit, channel: String(row.channel) };
}

const command = process.argv[2];
if (command === 'version') {
  const { version } = await staging();
  const own = templateVersion();
  if (!SEMVER.test(version)) throw new Error(`${SLUG}: staging version must be X.Y.Z`);
  const live = version.split('.').map(Number);
  const delta = own.split('.').map((part, index) => Number(part) - live[index]).find(value => value !== 0) ?? 0;
  if (delta <= 0) throw new Error(`${SLUG}: declared version ${own} is not above staging ${version}; bump ${TEMPLATE}/package.json`);
  console.log(own);
} else if (command === 'stamp') {
  const file = process.argv[3];
  if (file === undefined) throw new Error('stamp needs the built shard.json');
  const index = JSON.parse(readFileSync(file, 'utf8'));
  const version = templateVersion();
  if (index.identity?.slug !== SLUG || index.shardVersion !== undefined && index.shardVersion !== version) {
    throw new Error(`stamp needs the built ${SLUG} index for ${version}`);
  }
  writeFileSync(file, `${JSON.stringify({...index, shardVersion: version})}\n`);
} else if (command === 'drift') {
  const ref = flag('ref') ?? 'HEAD', last = git('log', '-1', '--format=%H', ref, '--', TEMPLATE);
  const live = flag('staging') ?? (await staging()).commit;
  let contains = false;
  try { git('cat-file', '-e', `${live}^{commit}`); contains = (() => { try { git('merge-base', '--is-ancestor', last, live); return true; } catch { return movedOnly(live, ref); } })(); }
  catch { console.error(`staging's commit ${live} is not in this clone (fetch with full history)`); }
  console.log(`${contains ? 'green' : 'RED'}: staging ${SLUG} is ${live.slice(0, 10)}; the template's last change is ${last.slice(0, 10)} (${git('log', '-1', '--format=%s', last)})`);
  if (!contains) {
    console.log(`the slot drifted: republish with \`gh workflow run template-slot.yml -R project-wildshard/sharddev\``);
    process.exitCode = 1;
  }
} else {
  console.error('usage: template-slot.mjs version | stamp <shard.json> | drift [--staging=<sha>] [--ref=<ref>]');
  process.exitCode = 2;
}
