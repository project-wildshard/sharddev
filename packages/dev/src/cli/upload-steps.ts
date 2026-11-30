import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { text as readAll } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

// The processes behind `wildshard upload`'s own build (meta OPEN-UPLOADS
// OU7, upload-build.ts): each step is a `wildshard <verb>` in the project,
// `dev` serves the shard while the hero is captured, and git records the
// commit upload names.

type Report = (line: string) => void

interface Steps {
  /** The `wildshard` each step runs: dev's bin, or WILDSHARD_STEP_BIN (tests). */
  readonly bin: string
  /** How the headless browsers are installed (browsersCommand). */
  readonly browsers: readonly string[]
  /** The project folder: the repo root the shard source sits in. */
  readonly cwd: string
  readonly report: Report
}

const DEV_BIN = fileURLToPath(
  new URL('../../bin/wildshard.mjs', import.meta.url),
)
const MS_PER_S = 1000
const DEV_URL = /^wildshard dev: (?<url>https?:\/\/\S+)/u
const TAIL = 20
const NONE = 0
// Only when the builder has no git identity yet: a commit needs one.
const FALLBACK_IDENTITY = [
  '-c',
  'user.name=wildshard upload',
  '-c',
  'user.email=upload@wildshard.invalid',
]

/**
 * The command that installs the headless browsers hero (Chromium) and
 * prepare (WebKit) use: Playwright's own installer from dev's copy, which
 * returns at once when they are there. A new builder has none: their cache
 * is per machine, and pnpm runs no install script. With
 * WILDSHARD_STEP_BIN (tests) it is that bin's `browsers`.
 */
function browsersCommand(
  env: Readonly<Record<string, string | undefined>>,
): readonly string[] {
  const given = env['WILDSHARD_STEP_BIN'] ?? ''
  if (given !== '') {
    return [given, 'browsers']
  }
  const manifest = createRequire(import.meta.url).resolve(
    'playwright/package.json',
  )
  return [
    path.join(path.dirname(manifest), 'cli.js'),
    'install',
    'chromium',
    'webkit',
  ]
}

/** The bin each step runs. */
function stepBin(env: Readonly<Record<string, string | undefined>>): string {
  const given = env['WILDSHARD_STEP_BIN'] ?? ''
  return given === '' ? DEV_BIN : given
}

function seconds(since: number): string {
  return `${String(Math.round((Date.now() - since) / MS_PER_S))} s`
}

/** `node <args>` in the project, its output the builder's; true when it passed. */
async function runNode(
  steps: Steps,
  args: readonly string[],
): Promise<boolean> {
  const child = spawn(process.execPath, [...args], {
    cwd: steps.cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  await once(child, 'close')
  return child.exitCode === NONE
}

/** One `wildshard <verb>` in the project, its output the builder's; true when it passed. */
async function runStep(
  steps: Steps,
  args: readonly string[],
): Promise<boolean> {
  return await runNode(steps, [steps.bin, ...args])
}

// ONBOARDING ON3 (b): check's verdict warns that the shard file is an
// unprepared draft and says to prepare it, but upload runs prepare right
// after check, so upload's own check step drops that warning and its fix
// line. Every other line passes through unchanged.
const DRAFT_WARNING = /^ {2}\w+: warning: \S+ is an unprepared draft \(/u
const DRAFT_FIX = /^ {4}\[shardfile-draft\] fix: /u

/** Whether each line of check's output reaches the builder: not the draft warning, nor the fix line after it. */
function draftFilter(): (line: string) => boolean {
  let dropped = false
  return (line: string): boolean => {
    const after = dropped
    dropped = DRAFT_WARNING.test(line)
    return !dropped && !(after && DRAFT_FIX.test(line))
  }
}

/** `wildshard check .` in the project, less the draft warning prepare settles next; true when it passed. */
async function runCheckStep(steps: Steps): Promise<boolean> {
  const child = spawn(process.execPath, [steps.bin, 'check', '.'], {
    cwd: steps.cwd,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(child, 'close')
  const keep = draftFilter()
  for await (const line of createInterface({ input: child.stdout })) {
    if (keep(line)) {
      process.stdout.write(`${line}\n`)
    }
  }
  await closed
  return child.exitCode === NONE
}

/** Git's stdout, or undefined when it failed. */
async function git(
  cwd: string,
  args: readonly string[],
): Promise<string | undefined> {
  const child = spawn('git', [...args], {
    cwd,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const output = readAll(child.stdout)
  try {
    await once(child, 'close')
  } catch {
    // No git: the caller says what to do.
  }
  return child.exitCode === NONE ? await output : undefined
}

/** The repo's changed and untracked paths, one porcelain line each. */
async function changes(cwd: string): Promise<ReadonlySet<string>> {
  const out = (await git(cwd, ['status', '--porcelain', '-uall'])) ?? ''
  return new Set(out.split('\n').filter((line: string): boolean => line !== ''))
}

/** Commit `paths`, as the builder when git knows them, else as `wildshard upload`. */
async function commit(
  cwd: string,
  message: string,
  paths: readonly string[],
): Promise<boolean> {
  const email = (await git(cwd, ['config', 'user.email'])) ?? ''
  const identity = email.trim() === '' ? FALLBACK_IDENTITY : []
  const added = await git(cwd, ['add', '--', ...paths])
  const made = await git(cwd, [
    ...identity,
    'commit',
    '-q',
    '-m',
    message,
    '--',
    ...paths,
  ])
  return added !== undefined && made !== undefined
}

/** The path of a porcelain line (`XY path`, or `XY old -> new`). */
function pathOf(line: string): string {
  const named = line.slice('XY '.length)
  const arrow = named.indexOf(' -> ')
  return arrow < NONE ? named : named.slice(arrow + ' -> '.length)
}

/** The URL `dev` prints once it serves the shard, or undefined when it stopped first; its last lines go in `tail`. */
async function servedUrl(
  // oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- a live process is read and resumed
  child: ChildProcess,
  // oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- the caller keeps the last lines
  tail: string[],
): Promise<string | undefined> {
  if (child.stdout === null) {
    return undefined
  }
  for await (const line of createInterface({ input: child.stdout })) {
    tail.push(line)
    tail.splice(NONE, Math.max(NONE, tail.length - TAIL))
    const url = DEV_URL.exec(line)?.groups?.['url']
    if (url !== undefined) {
      // Keep reading what dev prints, so it never waits on a full pipe.
      child.stdout.resume()
      return url
    }
  }
  return undefined
}

// oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- stopping a process changes it
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode === null && child.signalCode === null) {
    const closed = once(child, 'close')
    child.kill('SIGTERM')
    await closed
  }
}

/** Serve the shard with `dev` until its page is up, run `capture` against it, then stop `dev`. */
async function withDev<Result>(
  steps: Steps,
  capture: (url: string) => Promise<Result>,
): Promise<Result | string> {
  const child = spawn(process.execPath, [steps.bin, 'dev', '.'], {
    cwd: steps.cwd,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const tail: string[] = []
  try {
    const url = await servedUrl(child, tail)
    if (url === undefined) {
      steps.report(tail.join('\n'))
      return 'upload: `wildshard dev .` stopped before it served the shard (above); fix what it says, then wildshard upload again'
    }
    return await capture(url)
  } finally {
    await stop(child)
  }
}

export {
  browsersCommand,
  runNode,
  type Report,
  type Steps,
  changes,
  commit,
  git,
  draftFilter,
  pathOf,
  runCheckStep,
  runStep,
  seconds,
  stepBin,
  withDev,
}
