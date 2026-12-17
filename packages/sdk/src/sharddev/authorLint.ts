// oxlint-disable-next-line import/no-nodejs-modules -- Ask the repo's npr where its pinned oxlint-tsgolint is (DT3c).
import { spawnSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- Find the repo's and the SDK's lint config and oxlint on disk.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- Find oxlint the way the repo (or this package) resolves it.
import { createRequire } from 'node:module';
// oxlint-disable-next-line import/no-nodejs-modules -- Resolve the repo root, its config and the linted folder.
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import ts from '@typescript/typescript6';
import { shardRepoRoot } from '@wildshard/upload/sharddev/shardSource';

/** How `wildshard check` runs the author lint for one project, or why it skips it. */
export type AuthorLintPlan =
  | { readonly kind: 'run'; readonly bin: string; readonly cwd: string; readonly args: readonly string[]; readonly env: Readonly<Record<string, string>>;
    /** DT3c: a second, plain (not type-aware) run over the files no tsconfig includes, which `args` leaves out. */
    readonly untyped?: readonly string[] }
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

/** The files oxlint lints by extension; type-aware lint reads each of them through a TypeScript program. */
const LINTED_SOURCE = /\.[cm]?[jt]sx?$/u;

/** The JS and TS files at or under `path`, node_modules and .git aside (oxlint's own ignores still apply when it runs). */
function sourceFiles(path: string): string[] {
  if (statSync(path).isFile()) return LINTED_SOURCE.test(path) ? [path] : [];
  const found: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const at = resolve(folder, entry.name);
      if (entry.isDirectory()) walk(at);
      else if (entry.isFile() && LINTED_SOURCE.test(entry.name)) found.push(at);
    }
  };
  walk(path);
  return found.sort();
}

/**
 * The files in the program of the tsconfig at `config` (its own and what they import) and of the configs it references.
 * Only the file graph is read: no lib, no type check. A config TypeScript cannot read holds no files.
 */
function programFiles(config: string, seen: Map<string, ReadonlySet<string>>): ReadonlySet<string> {
  const known = seen.get(config);
  if (known !== undefined) return known;
  const files = new Set<string>();
  seen.set(config, files);
  const read = ts.readConfigFile(config, path => ts.sys.readFile(path));
  if (read.error !== undefined) return files;
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(config), undefined, config);
  const program = ts.createProgram({ rootNames: parsed.fileNames, options: { ...parsed.options, noLib: true, noEmit: true } });
  for (const file of program.getSourceFiles()) files.add(resolve(file.fileName));
  for (const reference of parsed.projectReferences ?? []) {
    for (const file of programFiles(ts.resolveProjectReferencePath(reference), seen)) files.add(file);
  }
  return files;
}

/**
 * DEV-TOOLS DT3c: the source files under `project` that no tsconfig.json program includes. Type-aware lint finds a file's
 * program through the tsconfig.json files above it, up to the repo `root`; a file none includes is linted in an inferred
 * program with default options, where the repo's imports do not resolve, so every value from them reads as `error` or
 * `any` typed and the no-unsafe-* rules report what the repo's own type check never sees (one of our shards: 104 such
 * findings in 8 files). `check` lints these files without type-aware rules instead. Returns both sets, sorted.
 */
export function typeCoverage(root: string, project: string): { readonly typed: readonly string[]; readonly untyped: readonly string[] } {
  const seen = new Map<string, ReadonlySet<string>>(), top = resolve(root), typed: string[] = [], untyped: string[] = [];
  for (const file of sourceFiles(resolve(project))) {
    for (let at = dirname(file); ; at = dirname(at)) {
      const config = resolve(at, 'tsconfig.json');
      if (existsSync(config) && programFiles(config, seen).has(file)) { typed.push(file); break; }
      if (at === top || dirname(at) === at) { untyped.push(file); break; }
    }
  }
  return { typed, untyped };
}

/** `file` as an oxlint path from `root`: forward slashes, and an ignore pattern's glob characters escaped. */
const lintPath = (root: string, file: string): string => relative(root, file).split(sep).join('/');
const literalPattern = (path: string): string => path.replaceAll(/[\\*?[\]{}!#]/gu, character => `\\${character}`);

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
    const env = { ...(existsSync(ratchet) ? { WILDSHARD_RATCHET_FILE: ratchet } : {}), ...(tsgolint === undefined ? {} : { OXLINT_TSGOLINT_PATH: tsgolint }) };
    const folder = relative(root, project) || '.';
    if (tsgolint === undefined) return { kind: 'run', bin, cwd: root, args: ['-c', repoConfig, '--format', 'json', folder], env };
    // DT3c: type-aware rules only where a tsconfig gives the file its types; the files none includes get the plain rules.
    // Both runs walk the folder, so oxlint's own ignores (.gitignore, the config's) hold in each; each leaves the other's out.
    const coverage = typeCoverage(root, project);
    const ignore = (files: readonly string[]): string[] => files.flatMap(file => ['--ignore-pattern', literalPattern(lintPath(root, file))]);
    return { kind: 'run', bin, cwd: root, args: ['-c', repoConfig, '--type-aware', ...ignore(coverage.untyped), '--format', 'json', folder], env,
      ...(coverage.untyped.length === 0 ? {} : { untyped: ['-c', repoConfig, ...ignore(coverage.typed), '--format', 'json', folder] }) };
  }
  const sdkConfig = resolve(sdkRoot, AUTHOR_LINT_CONFIG), bin = findOxlint(sdkRoot);
  // The SDK's jsPlugins resolve engine from the working directory: run from the SDK root, as `pnpm lint:author` does. Only
  // a checkout has engine under its own node_modules; an installed sdk ships the config for `new` to copy, not to run here.
  if (bin !== undefined && existsSync(sdkConfig) && existsSync(resolve(sdkRoot, 'node_modules/@wildshard/engine/lint'))) return { kind: 'run', bin, cwd: sdkRoot, args: ['-c', sdkConfig, '--format', 'json', project], env: {} };
  return { kind: 'skip', note: `no author lint: ${root} has no ${AUTHOR_LINT_CONFIG} (a shard repo's lints src with the engine's and the sdk's lint plugins)` };
}
