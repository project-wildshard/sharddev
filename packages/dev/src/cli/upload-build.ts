import { access, readFile } from 'node:fs/promises'
import path from 'node:path'

import { heroState } from '@wildshard/upload/cli/hero/stamp.ts'
import {
  SHARD_CONFIG,
  findShardSource,
  shardFolderName,
  shardOutputRoot,
} from '@wildshard/upload/sharddev/shardSource.ts'

import { commit, refusalTail } from './upload-commit.ts'
import {
  browsersCommand,
  changes,
  git,
  pathOf,
  runCheckStep,
  runNode,
  runStep,
  seconds,
  stepBin,
  withDev,
} from './upload-steps.ts'
import { versionStep } from './upload-version.ts'

import type { Report, Steps } from './upload-steps.ts'

// Meta OPEN-UPLOADS OU7 (J540): wildshard.io's steps are `new`, `dev`,
// `upload` and sign in, so `wildshard upload` with no shard file named
// makes the shard file itself, the GUIDE's "Uploading" in order: capture
// the hero when it is the generated card or older than the world (serving
// the shard with `dev` for it), `check`, commit what those wrote (a project
// with no git yet gets its first commit), `prepare`, then `build`. A file
// named on the command line skips all of it, as before. OU10: first, a
// version the API holds with other files is raised (upload-version.ts).

/** The shard file to upload, or the one line that says what to do instead. */
type Built = Readonly<{ file: string }> | Readonly<{ refusal: string }>

/** The project's git before the build: no repo yet, or its changed paths. */
type Before =
  | Readonly<{ repo: false }>
  | Readonly<{ repo: true; changed: ReadonlySet<string> }>

const NONE = 0
const FIRST_COMMIT = 'chore(upload): the first upload'
const HERO_COMMIT = 'chore(upload): stamp the hero and look'
const AGAIN = 'then wildshard upload again'

async function exists(file: string): Promise<boolean> {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

/** Capture the hero when it is generated, unstamped or older than the world, and not curated. */
async function heroStep(
  steps: Steps,
  source: string,
): Promise<string | undefined> {
  const hero = await heroState(source)
  if (hero.state === 'fresh' || hero.curated === true) {
    return undefined
  }
  const started = Date.now()
  steps.report(
    `upload: capturing the hero (it is ${hero.state}): serving the shard with wildshard dev, then wildshard hero`,
  )
  const captured = await withDev(
    steps,
    async (url: string): Promise<boolean> =>
      await runStep(steps, ['hero', '.', '--base', url]),
  )
  if (captured === true) {
    steps.report(`upload: hero captured in ${seconds(started)}`)
    return undefined
  }
  return captured === false
    ? `upload: the hero capture failed (above); fix what it says, ${AGAIN}`
    : captured
}

/** Whether the project sits in a folder its enclosing repo ignores: that repo's commits never hold the zone. */
async function ignoredByRepo(root: string): Promise<boolean> {
  return (await git(root, ['check-ignore', '-q', '.'])) !== undefined
}

/**
 * Where the build starts: no repo, or a clean one and its changed paths; a repo with uncommitted changes refuses.
 * Meta BUG-FIX BF5 (OPEN-UPLOADS OU10): a project in another repo's ignored folder counts as no repo, so it gets its
 * own; before, upload named the outer repo's HEAD, which the zone's edits never move, and its version never rose.
 */
async function gitBefore(root: string): Promise<Before | string> {
  if (
    (await git(root, ['rev-parse', '--show-toplevel'])) === undefined ||
    (await ignoredByRepo(root))
  ) {
    return { repo: false }
  }
  const tracked = (await git(root, ['status', '--porcelain', '-uno'])) ?? ''
  return tracked.trim() === ''
    ? { repo: true, changed: await changes(root) }
    : `upload builds from a commit and this repo has uncommitted changes: commit them (git commit -am "<what changed>"), ${AGAIN}`
}

/** A project with no git yet: `git init` and its first commit. */
async function firstCommit(steps: Steps): Promise<string | undefined> {
  if ((await git(steps.cwd, ['init', '-q'])) === undefined) {
    return `upload: git init failed; run git init, commit the project, ${AGAIN}`
  }
  const refused = await commit(steps, FIRST_COMMIT, ['.'])
  if (refused !== undefined) {
    return `upload: the first commit failed; commit the project, ${AGAIN}\n${refusalTail(refused)}`
  }
  steps.report(
    'upload: made a git repo here and committed the project (upload names the commit it was built from)',
  )
  return undefined
}

/** Commit what the hero and check wrote. */
async function commitStep(
  steps: Steps,
  before: Before,
): Promise<string | undefined> {
  if (!before.repo) {
    return await firstCommit(steps)
  }
  const after = await changes(steps.cwd)
  const written = [...after]
    .filter((line: string): boolean => !before.changed.has(line))
    .map((line: string): string => pathOf(line))
  if (written.length === NONE) {
    return undefined
  }
  steps.report(`upload: committing ${written.join(', ')}`)
  const refused = await commit(steps, HERO_COMMIT, written)
  return refused === undefined
    ? undefined
    : `upload: committing ${written.join(', ')} failed; commit them, ${AGAIN}\n${refusalTail(refused)}`
}

/** One step that must pass, timed. */
async function timed(
  steps: Steps,
  args: readonly string[],
  run: (given: Steps) => Promise<boolean> = async (
    given: Steps,
  ): Promise<boolean> => await runStep(given, args),
): Promise<string | undefined> {
  const started = Date.now()
  const [verb] = args
  if (!(await run(steps))) {
    return `upload: wildshard ${args.join(' ')} failed (above); fix what it names, ${AGAIN}`
  }
  steps.report(`upload: ${verb ?? ''} done in ${seconds(started)}`)
  return undefined
}

/** The headless browsers hero and prepare use, installed the first time (about 250 MB). */
async function browsersStep(steps: Steps): Promise<string | undefined> {
  const started = Date.now()
  steps.report(
    'upload: the headless browsers hero and prepare use (about 250 MB the first time)',
  )
  if (!(await runNode(steps, steps.browsers))) {
    return `upload: installing the browsers failed (above); check the network, ${AGAIN}`
  }
  steps.report(`upload: browsers ready in ${seconds(started)}`)
  return undefined
}

/** The identity's slug and name, when both are strings. */
async function identityOf(
  source: string,
): Promise<Readonly<{ slug: string; name: string }> | undefined> {
  try {
    const identity: unknown = JSON.parse(
      await readFile(path.join(source, 'identity.json'), 'utf8'),
    )
    if (
      typeof identity === 'object' &&
      identity !== null &&
      'slug' in identity &&
      'name' in identity &&
      typeof identity.slug === 'string' &&
      typeof identity.name === 'string'
    ) {
      return { slug: identity.slug, name: identity.name }
    }
  } catch {
    // No identity.json, or not JSON: check names it.
  }
  return undefined
}

/** OU9: a zone named only by its slug is a test placement on the grid (engine `placedCards.ts`, SB12): "Coming soon" to a player. */
async function warnSlugName(steps: Steps, source: string): Promise<void> {
  const identity = await identityOf(source)
  if (identity !== undefined && identity.name.trim() === identity.slug) {
    steps.report(
      `upload: warning: identity.json names this zone "${identity.slug}", its slug; the grid shows a zone named only by its slug to Developers only ("Coming soon" to players). Give it a real name there, commit, ${AGAIN}`,
    )
  }
}

/** The version, browsers, hero, check, commit, prepare, build; what stopped it, if anything. */
async function allSteps(
  steps: Steps,
  shard: Readonly<{ source: string; server: string }>,
  before: Before,
): Promise<string | undefined> {
  const { source } = shard
  const slug = shardFolderName(source)
  const folder = path.join('out', slug)
  await warnSlugName(steps, source)
  return (
    (await versionStep(steps, { ...shard, slug }, before.repo)) ??
    (await browsersStep(steps)) ??
    (await heroStep(steps, source)) ??
    (await timed(steps, ['check', '.'], runCheckStep)) ??
    (await commitStep(steps, before)) ??
    (await timed(steps, ['prepare', folder])) ??
    (await timed(steps, ['build', folder]))
  )
}

/** Run every step and name the shard file they made, relative to where upload runs. */
async function built(
  steps: Steps,
  shard: Readonly<{ source: string; server: string }>,
  before: Before,
): Promise<Built> {
  const { source } = shard
  const started = Date.now()
  steps.report(
    'upload: building the shard file: the browsers, the hero when it needs one, check, commit, prepare, build (about 2 minutes; the first time also fetches the browsers and the game, about 550 MB)',
  )
  const stopped = await allSteps(steps, shard, before)
  if (stopped !== undefined) {
    return { refusal: stopped }
  }
  steps.report(`upload: shard file built in ${seconds(started)}`)
  const file = path.join(
    steps.cwd,
    'out',
    `${shardFolderName(source)}.shardfile`,
  )
  return { file: path.relative(process.cwd(), file) }
}

/**
 * OU7: the prepared shard file for `wildshard upload` with none named, built
 * here from the project's shard source (`server` is the API upload sends to,
 * asked which versions the slug holds), or undefined when this folder is no
 * project with a `shard.config.ts` (upload then looks in `out/` as before).
 */
async function buildForUpload(
  where: Readonly<{ cwd: string; server: string }>,
  env: Readonly<Record<string, string | undefined>>,
  report: Report,
): Promise<Built | undefined> {
  const { cwd, server } = where
  const source = findShardSource(cwd)
  if (!(await exists(path.join(source, SHARD_CONFIG)))) {
    return undefined
  }
  const root = shardOutputRoot(source)
  const before = await gitBefore(root)
  return typeof before === 'string'
    ? { refusal: before }
    : await built(
        {
          bin: stepBin(env),
          browsers: browsersCommand(env),
          assistedBy: env['WILDSHARD_ASSISTED_BY'] ?? '',
          cwd: root,
          report,
        },
        { source, server },
        before,
      )
}

export { buildForUpload }
