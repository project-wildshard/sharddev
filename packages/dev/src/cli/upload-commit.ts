import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { text as readAll } from 'node:stream/consumers'

import { git } from './upload-steps.ts'

import type { Steps } from './upload-steps.ts'

// Upload's own commits (the first commit, the version raise, the hero and
// look stamp). A shard repo's commit-msg hook judges them like any commit:
// a Conventional Commits subject of at most 50 characters, and an
// Assisted-by trailer on an AI's commit.

const NONE = 0
const TAIL_LINES = 6
// Only when the builder has no git identity yet: a commit needs one.
const FALLBACK_IDENTITY = [
  '-c',
  'user.name=wildshard upload',
  '-c',
  'user.email=upload@wildshard.invalid',
]
/** An `Agent:model` value for the Assisted-by trailer. */
const ASSISTED = /^[A-Za-z][A-Za-z0-9-]*:\S+$/u

/** The message upload commits with: the subject, and the trailer when WILDSHARD_ASSISTED_BY names an agent. */
function commitMessage(subject: string, assistedBy: string): string {
  const assisted = assistedBy.trim()
  return ASSISTED.test(assisted)
    ? `${subject}\n\nAssisted-by: ${assisted}`
    : subject
}

/** Run git, keeping what it said on stderr (a hook's refusal): undefined when it succeeded. */
async function gitRefusal(
  cwd: string,
  args: readonly string[],
): Promise<string | undefined> {
  const child = spawn('git', [...args], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const stdout = readAll(child.stdout)
  const stderr = readAll(child.stderr)
  try {
    await once(child, 'close')
  } catch {
    return 'git did not run'
  }
  await stdout
  const said = await stderr
  return child.exitCode === NONE
    ? undefined
    : said.trim() || 'git commit failed'
}

/**
 * Commit `paths`, as the builder when git knows them, else as `wildshard upload`. Undefined when it committed;
 * otherwise what git or the repo's hooks said, so the builder reads the rule that refused it.
 */
async function commit(
  steps: Pick<Steps, 'assistedBy' | 'cwd'>,
  subject: string,
  paths: readonly string[],
): Promise<string | undefined> {
  const { cwd } = steps
  const email = (await git(cwd, ['config', 'user.email'])) ?? ''
  const identity = email.trim() === '' ? FALLBACK_IDENTITY : []
  if ((await git(cwd, ['add', '--', ...paths])) === undefined) {
    return `git add failed for ${paths.join(', ')}`
  }
  return await gitRefusal(cwd, [
    ...identity,
    'commit',
    '-q',
    '-m',
    commitMessage(subject, steps.assistedBy),
    '--',
    ...paths,
  ])
}

/** A refusal's last lines, indented under the upload line that names it. */
function refusalTail(refusal: string): string {
  const lines = refusal
    .split('\n')
    .filter((line: string): boolean => line.trim() !== '')
  return lines
    .slice(-TAIL_LINES)
    .map((line: string): string => `  ${line}`)
    .join('\n')
}

export { commit, refusalTail }
