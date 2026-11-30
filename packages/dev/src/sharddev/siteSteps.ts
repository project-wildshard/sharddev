// oxlint-disable-next-line import/no-nodejs-modules -- `new` installs the project it made, with pnpm.
import { spawnSync } from 'node:child_process';
// oxlint-disable-next-line import/no-nodejs-modules -- the site slug's suffix is a fresh random pick, never a game's rng.
import { randomInt } from 'node:crypto';
// oxlint-disable-next-line import/no-nodejs-modules -- the pinned pnpm is the new project's `packageManager`.
import { readFileSync } from 'node:fs';
// oxlint-disable-next-line import/no-nodejs-modules -- the project's package.json.
import { join } from 'node:path';

// Meta OPEN-UPLOADS OU8 (J540): what wildshard.io's steps need of the CLI. Its first step is `npx @wildshard/cli new my-zone`, then
// `npx @wildshard/cli dev` in its folder. Run from npx's cache, `new` leaves a project with no install of its own, so
// `dev` there would have no sdk, engine or three; `new` installs the project itself (pnpm, the project's package manager,
// or npx's copy of its pinned pnpm when there is none on PATH). Run from a project's own install, it leaves that to the
// author as before.

/** Whether this `wildshard` runs from npx's (or a dlx) cache rather than a project's own install. */
export function runsFromCache(script: string): boolean {
  return /[\\/](?:_npx|dlx)[\\/]/u.test(script);
}

/** The install command: pnpm when it is on PATH, else npx's copy of `pinned` (the project's `packageManager`). */
export function installCommand(hasPnpm: boolean, pinned: string): [string, string[]] {
  return hasPnpm ? ['pnpm', ['install']] : ['npx', ['--yes', pinned, 'install']];
}

/** The project's pinned package manager (`packageManager`, written by `new`), else pnpm 10. */
export function packageManagerOf(dir: string): string {
  const parsed: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const named = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'packageManager') : undefined;
  return typeof named === 'string' && named.startsWith('pnpm@') ? named : 'pnpm@10';
}

/** Install the new project in `dir`; true when it installed. */
export function installProject(dir: string, pinned: string): boolean {
  const hasPnpm = spawnSync('pnpm', ['--version'], { stdio: 'ignore' }).status === 0;
  const [command, args] = installCommand(hasPnpm, pinned);
  console.info(`wildshard new: installing ${dir} (${[command, ...args].join(' ')}; about 700 MB the first time)`);
  return spawnSync(command, args, { cwd: dir, stdio: 'inherit' }).status === 0;
}

/** The verbs that take the project they run in when no source is named. */
const PROJECT_VERBS: ReadonlySet<string> = new Set(['check', 'dev', 'watch']);

/** The site's `wildshard dev` names no source: dev, watch and check get `.`, the project they run in. */
export function projectArgs(given: readonly string[]): readonly string[] {
  const [verb, first] = given;
  return PROJECT_VERBS.has(verb ?? '') && (first === undefined || first.startsWith('--')) ? [verb ?? '', '.', ...given.slice(1)] : given;
}

/** Four base-36 characters: the suffix that keeps the site's `my-zone` one builder's own. */
const SUFFIX_LENGTH = 4;

/**
 * OU8: every builder who follows the site types `new my-zone`, and a slug belongs to the first account that uploads it,
 * so `new` run from npx's cache (the site's step) names the shard `my-zone-<4 letters or digits>`; the folder keeps the
 * name typed. A slug named on purpose (`new my-zone my-slug`), or `new` from a project's own install, is kept as typed.
 */
export function siteSlug(base: string, pick: (below: number) => number = randomInt): string {
  let suffix = '';
  while (suffix.length < SUFFIX_LENGTH) suffix += pick(36).toString(36);
  return `${base}-${suffix}`;
}
