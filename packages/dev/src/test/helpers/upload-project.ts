import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'

import { scratchHome } from './cli-run.ts'

// Meta OPEN-UPLOADS OU7 (J540), OU10: a `wildshard new` project for the
// upload-chain tests, whose steps are a stand-in `wildshard`
// (WILDSHARD_STEP_BIN) that logs its verb and writes what the real one
// would, since the real hero, prepare and build need the game's 300 MB
// client and a browser. Its build makes the shard file of the project's
// version and name, so an edit is new bytes.

const DEV_BIN = fileURLToPath(
  new URL('../../../bin/wildshard.mjs', import.meta.url),
)
const SLUG = 'my-zone'
const SHARDFILE_HELPER = fileURLToPath(new URL('shardfile.ts', import.meta.url))

const STEP_BIN = `import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const [verb, ...rest] = process.argv.slice(2)
appendFileSync(process.env.STEP_LOG, [verb, ...rest].join(' ') + '\\n')
const { slug } = JSON.parse(readFileSync('src/identity.json', 'utf8'))
if (verb === 'dev') {
  console.log('scene: the budget table')
  console.log('wildshard dev: http://127.0.0.1:9/?skipintro')
  setInterval(() => undefined, 1000)
} else if (verb === 'hero') {
  writeFileSync('src/hero.json', '{"content":"captured"}\\n')
} else if (verb === 'check') {
  mkdirSync('out/' + slug, { recursive: true })
  // The real verdict's draft warning and its fix line (check.ts checkLines), which upload drops (ON3 b).
  console.log('  build: warning: ' + slug + ' is an unprepared draft (no preparation): prepare its folder and build it again before upload')
  console.log('    [shardfile-draft] fix: Run wildshard prepare on the built folder (GUIDE.md#shardfile-draft)')
  console.log('  build: warning: a warning upload keeps')
  console.log('check pass in 1 s')
  if (process.env.CHECK_FAILS === '1') process.exit(1)
} else if (verb === 'build') {
  // The shard file the project's version and name make (OU10: an edit is new bytes).
  const { makeShardfile } = await import(process.env.SHARDFILE_HELPER)
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const { name } = JSON.parse(readFileSync('src/identity.json', 'utf8'))
  writeFileSync('out/' + slug + '.shardfile', await makeShardfile({ slug, shardVersion: version, name }))
}
`

interface Project {
  readonly dir: string
  readonly env: Readonly<Record<string, string>>
  readonly log: string
}

/** `wildshard new my-zone` in a scratch folder, and the stand-in steps. */
async function newProject(context: TestContext): Promise<Project> {
  const scratch = await mkdtemp(path.join(tmpdir(), 'sharddev-ou7-'))
  context.after(async (): Promise<void> => {
    await rm(scratch, { recursive: true })
  })
  execFileSync(process.execPath, [DEV_BIN, 'new', SLUG], {
    cwd: scratch,
    stdio: 'ignore',
  })
  const bin = path.join(scratch, 'steps.mjs')
  const log = path.join(scratch, 'steps.log')
  await Promise.all([writeFile(bin, STEP_BIN), writeFile(log, '')])
  return {
    dir: path.join(scratch, SLUG),
    env: {
      HOME: await scratchHome(context),
      WILDSHARD_STEP_BIN: bin,
      STEP_LOG: log,
      SHARDFILE_HELPER,
    },
    log,
  }
}

async function steps(project: Project): Promise<readonly string[]> {
  const log = await readFile(project.log, 'utf8')
  return log.trim() === '' ? [] : log.trim().split('\n')
}

function git(project: Project, args: readonly string[]): string {
  return execFileSync('git', [...args], {
    cwd: project.dir,
    encoding: 'utf8',
    env: { PATH: process.env['PATH'], HOME: project.env['HOME'] },
  }).trim()
}

export { type Project, SLUG, git, newProject, steps }
