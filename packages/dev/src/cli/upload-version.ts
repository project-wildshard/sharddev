import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { commit, refusalTail } from './upload-commit.ts'
import { git } from './upload-steps.ts'

import type { Steps } from './upload-steps.ts'

// Meta OPEN-UPLOADS OU10 (J540): a builder edits a zone they uploaded and
// runs `wildshard upload` again. The API refuses a version it holds with
// other bytes (409 "<slug> 0.0.1 is already <hash>; raise the version"),
// so before the build upload asks the API which versions the slug holds
// (the public GET /api/catalogue/shards/<slug>/versions) and, when this
// version is taken by a commit whose files differ from HEAD's, raises the
// patch version in package.json and the shard's shard.json and commits
// it. An unchanged re-upload (HEAD's files are the ones that version was
// built from) keeps its version: the API answers those bytes as a retry.

/** One version the API holds for the slug. */
interface Taken {
  readonly shardVersion: string
  readonly hash: string
  readonly commit?: string | undefined
}

interface Semver {
  readonly major: number
  readonly minor: number
  readonly patch: number
}

/** Whether HEAD's files are the ones a commit holds. */
type Same = (commit: string) => Promise<boolean>

interface Shard {
  readonly source: string
  readonly slug: string
  readonly server: string
}

const SEMVER = /^(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u
const LOOKUP_MS = 15_000
const OK = 200
const NONE = 0
const NEXT = 1
const PACKAGE = 'package.json'
const HEADER = 'shard.json'
const PACKAGE_VERSION = /(?<field>"version"\s*:\s*)"[^"]*"/u
const HEADER_VERSION = /(?<field>"shardVersion"\s*:\s*)"[^"]*"/u

function semver(version: string): Semver | undefined {
  const groups = SEMVER.exec(version)?.groups
  return groups === undefined
    ? undefined
    : {
        major: Number(groups['major']),
        minor: Number(groups['minor']),
        patch: Number(groups['patch']),
      }
}

function compare(left: Semver, right: Semver): number {
  return (
    left.major - right.major ||
    left.minor - right.minor ||
    left.patch - right.patch
  )
}

function isTaken(row: unknown): row is Taken {
  return (
    typeof row === 'object' &&
    row !== null &&
    'shardVersion' in row &&
    'hash' in row &&
    typeof row.shardVersion === 'string' &&
    typeof row.hash === 'string'
  )
}

/** The versions the API holds for `slug`, or undefined when it cannot say (then upload sends as before). */
async function takenVersions(
  server: string,
  slug: string,
): Promise<readonly Taken[] | undefined> {
  try {
    const response = await fetch(
      new URL(
        `/api/catalogue/shards/${encodeURIComponent(slug)}/versions`,
        server,
      ),
      {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(LOOKUP_MS),
      },
    )
    const body: unknown =
      response.status === OK ? await response.json() : undefined
    const versions =
      typeof body === 'object' && body !== null && 'versions' in body
        ? body.versions
        : undefined
    return Array.isArray(versions)
      ? versions.filter((row: unknown): row is Taken => isTaken(row))
      : undefined
  } catch {
    return undefined
  }
}

/** The highest of `mine` and every held version. */
function highest(mine: Semver, versions: readonly Taken[]): Semver {
  let top = mine
  for (const row of versions) {
    const version = semver(row.shardVersion)
    if (version !== undefined && compare(version, top) > NONE) {
      top = version
    }
  }
  return top
}

/** Whether a row holding this version was built from HEAD's files. */
async function builtFromHead(
  held: readonly Taken[],
  same: Same,
): Promise<boolean> {
  const answers = await Promise.all(
    held.map(
      async (row: Taken): Promise<boolean> =>
        row.commit !== undefined && (await same(row.commit)),
    ),
  )
  return answers.includes(true)
}

/** The version to raise `local` to, or undefined to keep it. */
async function raisedVersion(
  local: string,
  versions: readonly Taken[],
  same: Same,
): Promise<string | undefined> {
  const mine = semver(local)
  if (mine === undefined) {
    return undefined
  }
  const top = highest(mine, versions)
  const held = versions.filter(
    (row: Taken): boolean => row.shardVersion === local,
  )
  const keep =
    held.length === NONE
      ? compare(mine, top) === NONE
      : await builtFromHead(held, same)
  return keep
    ? undefined
    : `${String(top.major)}.${String(top.minor)}.${String(top.patch + NEXT)}`
}

/** Write `version` into the file's first field `pattern` matches; false when it has none. */
async function rewrite(
  file: string,
  pattern: Readonly<RegExp>,
  version: string,
): Promise<boolean> {
  const text = await readFile(file, 'utf8')
  if (!pattern.test(text)) {
    return false
  }
  await writeFile(file, text.replace(pattern, `$<field>"${version}"`))
  return true
}

async function localVersion(root: string): Promise<string | undefined> {
  try {
    const manifest: unknown = JSON.parse(
      await readFile(path.join(root, PACKAGE), 'utf8'),
    )
    return typeof manifest === 'object' &&
      manifest !== null &&
      'version' in manifest &&
      typeof manifest.version === 'string'
      ? manifest.version
      : undefined
  } catch {
    return undefined
  }
}

/** The version this upload should carry, raised or not, with the one it had. */
async function versionsOf(
  steps: Steps,
  shard: Shard,
  repo: boolean,
): Promise<Readonly<{ local: string; raised: string }> | undefined> {
  const local = await localVersion(steps.cwd)
  const versions = await takenVersions(shard.server, shard.slug)
  if (local === undefined || versions === undefined) {
    return undefined
  }
  const raised = await raisedVersion(
    local,
    versions,
    async (sha: string): Promise<boolean> =>
      repo &&
      (await git(steps.cwd, ['diff', '--quiet', sha, 'HEAD', '--', '.'])) !==
        undefined,
  )
  return raised === undefined ? undefined : { local, raised }
}

/** Write the raised version into both files; false when either has no version field. */
async function writeVersion(
  files: readonly [string, string],
  raised: string,
): Promise<boolean> {
  const [manifest, header] = files
  return (
    (await rewrite(manifest, PACKAGE_VERSION, raised)) &&
    (await rewrite(header, HEADER_VERSION, raised))
  )
}

/** Write the raised version into both files, say so, and commit it. */
async function raiseTo(
  steps: Steps,
  raise: Shard & Readonly<{ local: string; raised: string; repo: boolean }>,
): Promise<string | undefined> {
  const files = [
    path.join(steps.cwd, PACKAGE),
    path.join(raise.source, HEADER),
  ] as const
  const named = files.map((file: string): string =>
    path.relative(steps.cwd, file),
  )
  const both = named.join(' and ')
  if (!(await writeVersion(files, raise.raised))) {
    return `upload: ${raise.slug} ${raise.local} is already uploaded; raise the version in ${both} to ${raise.raised}, commit, then wildshard upload again`
  }
  steps.report(
    `upload: ${raise.slug} ${raise.local} is already uploaded with other files; raising the version to ${raise.raised} in ${both}`,
  )
  const refused = raise.repo
    ? await commit(steps, `chore(upload): version ${raise.raised}`, named)
    : undefined
  return refused === undefined
    ? undefined
    : `upload: committing the version ${raise.raised} failed; commit ${both}, then wildshard upload again\n${refusalTail(refused)}`
}

/**
 * OU10: raise the patch version in package.json and shard.json, and
 * commit it, when the API holds this version with other files; what went
 * wrong, if anything. `repo` is false before a project's first commit:
 * that commit takes the raise along.
 */
async function versionStep(
  steps: Steps,
  shard: Shard,
  repo: boolean,
): Promise<string | undefined> {
  const versions = await versionsOf(steps, shard, repo)
  return versions === undefined
    ? undefined
    : await raiseTo(steps, { ...shard, ...versions, repo })
}

export { type Taken, raisedVersion, takenVersions, versionStep }
