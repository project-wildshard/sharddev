// oxlint-disable-next-line import/no-nodejs-modules -- Ask the repo's npr where its pinned oxlint-tsgolint is (DT3c).
import { spawnSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- Find the repo's and the SDK's lint config and oxlint on disk.
import { existsSync, readFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Find oxlint the way the repo (or this package) resolves it.
import { createRequire } from 'node:module';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the repo root, its config and the linted folder.
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { shardRepoRoot } from '@wildshard/upload/sharddev/shardSource';

/** How `wildshard check` runs the author lint for one project, or why it skips it. */
export type AuthorLintPlan =
  | { readonly kind: 'run'; readonly bin: string; readonly cwd: string; readonly args: readonly string[]; readonly env: Readonly<Record<string, string>> }
  | { readonly kind: 'skip'; readonly note: string };

export const AUTHOR_LINT_CONFIG = '.oxlintrc.author.json';

/** The oxlint binary `root`'s package resolves, if it has one. */
export function oxlintFrom(root: string): string | undefined {
  try {
    const manifest = createRequire(resolve(root, 'package.json')).resolve('oxlint/package.json');
    const bin = resolve(dirname(manifest), 'bin/oxlint');
    return existsSync(bin) ? bin : undefined;
  } catch { return undefined; }
}

/** The platform's tsgolint binary inside an installed `oxlint-tsgolint`, found from its package.json. */
function tsgolintBinary(manifest: string, pin?: string): string | undefined {
  const parsed: unknown = JSON.parse(readFileSync(manifest, 'utf8'));
  const version = typeof parsed === 'object' && parsed !== null && 'version' in parsed ? parsed.version : undefined;
  if (pin !== undefined && version !== pin) return undefined;
  const binary = createRequire(manifest).resolve(`@oxlint-tsgolint/${process.platform}-${process.arch}/tsgolint${process.platform === 'win32' ? '.exe' : ''}`);
  return existsSync(binary) ? binary : undefined;
}

/**
 * DEV-TOOLS DT3c: the repo's own type-aware lint helper (`oxlint-tsgolint`), which oxlint cannot find by itself under
 * `check`: `OXLINT_TSGOLINT_PATH` when set, else a normal install the repo resolves, else the `binDependencies` pin
 * through the repo's `npr which tsgolint`, as repo-kit's `bin-tools.mjs` finds it for `pnpm lint` (the cache layout is
 * npr's own). A helper of another version than the pin is not used.
 */
export function tsgolintFrom(root: string, environment: Readonly<Record<string, string | undefined>> = process.env): string | undefined {
  const set = environment['OXLINT_TSGOLINT_PATH'];
  if (set !== undefined && set !== '') return existsSync(set) ? set : undefined;
  const manifest = resolve(root, 'package.json');
  if (!existsSync(manifest)) return undefined;
  try { return tsgolintBinary(createRequire(manifest).resolve('oxlint-tsgolint/package.json')); } catch { /* not a normal dependency */ }
  try {
    const parsed: unknown = JSON.parse(readFileSync(manifest, 'utf8'));
    const bins = typeof parsed === 'object' && parsed !== null && 'binDependencies' in parsed ? parsed.binDependencies : undefined;
    const pin = typeof bins === 'object' && bins !== null && 'oxlint-tsgolint' in bins ? bins['oxlint-tsgolint'] : undefined;
    const npr = resolve(root, 'node_modules/.bin/npr');
    if (typeof pin !== 'string' || !existsSync(npr)) return undefined;
    const found = spawnSync(npr, ['which', 'tsgolint'], { cwd: root, encoding: 'utf8', timeout: 30_000 });
    const entry = found.stdout.trim();
    if (found.error !== undefined || found.status !== 0 || !isAbsolute(entry) || entry.includes('\n')) return undefined;
    return tsgolintBinary(createRequire(entry).resolve('oxlint-tsgolint/package.json'), pin);
  } catch { return undefined; }
}

/** What a repo's own config says about type-aware lint (`"typeAware": true | false` in its own text), if anything. */
function ownTypeAware(configText: string): boolean | undefined {
  const match = /"typeAware"\s*:\s*(true|false)/u.exec(configText);
  return match === null ? undefined : match[1] === 'true';
}

/**
 * SS3 follow-up: a shard repo's own author lint first. Every shard repo carries `.oxlintrc.author.json` (it extends the
 * installed sdk's `lint/author.json`, DT3a; an older one names the sdk's lint plugins, under `./node_modules`) and lints
 * `src` with it from its root; oxlint matches a config's `overrides` against paths under the config's folder, so the
 * wildshard rules hold only when the config sits in the repo. `check` runs that same lint, with the repo's oxlint and
 * `lint/ratchet.json`, so an npm-installed sdk lints too. Without one, the SDK's own config (a sharddev checkout);
 * without either, a skip that names the fix.
 */
export function authorLintPlan(projectPath: string, sdkRoot: string, findOxlint: (root: string) => string | undefined = oxlintFrom,
  findTsgolint: (root: string) => string | undefined = tsgolintFrom): AuthorLintPlan {
  const project = resolve(projectPath), root = shardRepoRoot(project), repoConfig = resolve(root, AUTHOR_LINT_CONFIG);
  // A missing source has nothing to lint; build names it (source-file-missing).
  if (!existsSync(project)) return { kind: 'skip', note: `no source at ${project} to lint` };
  if (resolve(root) !== resolve(sdkRoot) && existsSync(repoConfig)) {
    // TC-NE4: the config loads its plugins from the repo's own node_modules; before `pnpm install` there they cannot load,
    // and oxlint would stop with no report. Say so instead.
    // DT3a: an extended base (`@wildshard/sdk/lint/author.json`) is as missing as a plugin.
    const configText = readFileSync(repoConfig, 'utf8');
    const missing = [...configText.matchAll(/"(\.\/node_modules\/[^"]+\.(?:[cm]?js|json))"/gu)]
      .map(match => match[1] ?? '').find(plugin => !existsSync(resolve(root, plugin)));
    if (missing !== undefined) return { kind: 'skip', note: `${AUTHOR_LINT_CONFIG} loads ${missing}, which ${root} has not installed: run pnpm install in the repo` };
    const bin = findOxlint(root) ?? findOxlint(sdkRoot);
    if (bin === undefined) return { kind: 'skip', note: `oxlint is installed neither in ${root} nor with this @wildshard/sdk, so ${AUTHOR_LINT_CONFIG} cannot run` };
    // DT3c: the repo's oxlint-tsgolint turns type-aware lint on, as the repo's own `pnpm lint` runs it, unless the repo's
    // own config says `"typeAware": false`; a config asking for it without the helper installed says how to install it.
    const ratchet = resolve(root, 'lint/ratchet.json'), asked = ownTypeAware(configText);
    const tsgolint = asked === false ? undefined : findTsgolint(root);
    if (asked === true && tsgolint === undefined) return { kind: 'skip', note: `${AUTHOR_LINT_CONFIG} asks for type-aware lint, but ${root} has no oxlint-tsgolint installed: run pnpm exec npr install --frozen (its binDependencies pin) or add oxlint-tsgolint` };
    return { kind: 'run', bin, cwd: root, args: ['-c', repoConfig, ...(tsgolint === undefined ? [] : ['--type-aware']), '--format', 'json', relative(root, project) || '.'],
      env: { ...(existsSync(ratchet) ? { WILDSHARD_RATCHET_FILE: ratchet } : {}), ...(tsgolint === undefined ? {} : { OXLINT_TSGOLINT_PATH: tsgolint }) } };
  }
  const sdkConfig = resolve(sdkRoot, AUTHOR_LINT_CONFIG), bin = findOxlint(sdkRoot);
  // The SDK's jsPlugins resolve engine from the working directory: run from the SDK root, as `pnpm lint:author` does. Only
  // a checkout has engine under its own node_modules; an installed sdk ships the config for `new` to copy, not to run here.
  if (bin !== undefined && existsSync(sdkConfig) && existsSync(resolve(sdkRoot, 'node_modules/@wildshard/engine/lint'))) return { kind: 'run', bin, cwd: sdkRoot, args: ['-c', sdkConfig, '--format', 'json', project], env: {} };
  return { kind: 'skip', note: `no author lint: ${root} has no ${AUTHOR_LINT_CONFIG} (a shard repo's lints src with the engine's and the sdk's lint plugins)` };
}
