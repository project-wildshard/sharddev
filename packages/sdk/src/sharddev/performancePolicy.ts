// oxlint-disable-next-line import/no-nodejs-modules -- Only canonical checkout paths can receive the declared offline warning policy.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Author identities and symlink spellings do not confer checkout provenance.
import { resolve } from 'node:path';
import type { Shardfile } from '@wildshard/format/shardSchema';

/** The field a built-in shard repo's package.json sets to keep the old offline policy (P4): `"wildshard": {
 * "offlinePerformance": "warn" }`. package.json is not part of the uploaded tree or its hash, so a repo declares it
 * without a re-upload. */
const OFFLINE_POLICY_FIELD = 'offlinePerformance';
/** A built-in shard repo is `project-wildshard/shard-*`, its package `@wildshard/shard-*`. SA28: `wildshard new` writes
 * an AGENTS.md into every author repo, so AGENTS.md alone no longer tells a built-in checkout from a `new` one. Only such
 * a repo may declare the warn policy. */
function declaresWarn(root: string): boolean {
  const file = resolve(root, 'package.json');
  if (!existsSync(file) || !existsSync(resolve(root, 'AGENTS.md'))) return false;
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const name: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'name') : undefined;
    const field: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'wildshard') : undefined;
    const policy: unknown = typeof field === 'object' && field !== null ? Reflect.get(field, OFFLINE_POLICY_FIELD) : undefined;
    return typeof name === 'string' && name.startsWith('@wildshard/shard-') && policy === 'warn';
  } catch { return false; }
}
/** Offline policy is selected by host-owned checkout provenance, never by author slug or a product flag. */
export function projectPerformancePolicy(project: string | undefined, source: Pick<Shardfile,'identity'>, root: string = process.cwd()): 'warn' | 'refuse' {
  if (project === undefined) return 'refuse';
  // P4: a built-in shard repo that declares the policy is the checkout (the cwd), and it holds the shard at this path.
  if (!declaresWarn(root)) return 'refuse';
  // SA16 (J317): a single-shard repo holds it at src/ (SA24 moves the six there), a multi-shard repo at src/shards/<slug>/.
  const canonical = existsSync(resolve(root, 'src/shard.config.ts')) ? resolve(root, 'src') : resolve(root, 'src/shards', source.identity.slug);
  if (!existsSync(project) || !existsSync(canonical)) return 'refuse';
  const actual = realpathSync(project), products = [resolve(root,'out',source.identity.slug)];
  return actual === realpathSync(canonical) || products.some(product => existsSync(product) && actual === realpathSync(product)) ? 'warn' : 'refuse';
}
