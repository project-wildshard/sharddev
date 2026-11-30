import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'

import { runCli, scratchHome } from '../test/helpers/cli-run.ts'
import { makeShardfile } from '../test/helpers/shardfile.ts'
import { openUploadServer } from '../test/helpers/upload-server.ts'

// Meta OPEN-UPLOADS OU7 (J540): wildshard.io's steps are `new`, then
// `upload` from the zone's folder. `upload` with no flags makes the shard
// file itself: the hero, check, the first commit, prepare and build, then
// sends it. Each step is a stand-in `wildshard` (WILDSHARD_STEP_BIN) that
// logs its verb and writes what the real one would, since the real hero,
// prepare and build need the game's 300 MB client and a browser.

const DEV_BIN = fileURLToPath(
  new URL('../../bin/wildshard.mjs', import.meta.url),
)
const SLUG = 'my-zone'
const SHARDFILE = await makeShardfile({ slug: SLUG, shardVersion: '0.0.1' })

const STEP_BIN = `import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
  if (process.env.CHECK_FAILS === '1') process.exit(1)
} else if (verb === 'build') {
  copyFileSync(process.env.SHARDFILE, 'out/' + slug + '.shardfile')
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
  const shardfile = path.join(scratch, 'fixture.shardfile')
  await Promise.all([
    writeFile(bin, STEP_BIN),
    writeFile(log, ''),
    writeFile(shardfile, SHARDFILE),
  ])
  return {
    dir: path.join(scratch, SLUG),
    env: {
      HOME: await scratchHome(context),
      WILDSHARD_STEP_BIN: bin,
      STEP_LOG: log,
      SHARDFILE: shardfile,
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

test('new, then upload with no flags, builds the shard file and uploads it', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)

  const result = await runCli(
    ['upload'],
    {
      ...project.env,
      WILDSHARD_API_URL: server.url,
      WILDSHARD_API_KEY: server.apiKey,
    },
    { cwd: project.dir },
  )

  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  assert.deepEqual(await steps(project), [
    'browsers',
    'dev .',
    `hero . --base http://127.0.0.1:9/?skipintro`,
    'check .',
    `prepare out/${SLUG}`,
    `build out/${SLUG}`,
  ])
  assert.match(
    result.stdout,
    /upload: capturing the hero \(it is generated\)[\s\S]*upload: made a git repo here and committed[\s\S]*upload: shard file built in \d+ s[\s\S]*committed:/u,
  )
  assert.doesNotMatch(result.stdout, /names this zone/u)
  assert.equal(git(project, ['status', '--porcelain', '-uno']), '')
  assert.equal(
    git(project, ['log', '--format=%s']),
    'wildshard upload: the first upload',
  )
  assert.match(
    git(project, ['show', '--stat', '--format=', 'HEAD']),
    /src\/hero\.json/u,
  )
})

/** A committed world change: an old hero, and (OU9) a name that is only the slug, "Coming soon" to players on the grid. */
async function changeWorld(
  project: Awaited<ReturnType<typeof newProject>>,
): Promise<void> {
  await writeFile(
    path.join(project.dir, 'src', 'hero.json'),
    '{"content":"old"}\n',
  )
  await writeFile(
    path.join(project.dir, 'src', 'identity.json'),
    `{"slug":"${SLUG}","name":"${SLUG}"}\n`,
  )
  git(project, [
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t.invalid',
    'commit',
    '-qam',
    'world change',
  ])
}

test('a second upload in a clean repo commits only what the hero and check wrote', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)
  const env = {
    ...project.env,
    WILDSHARD_API_URL: server.url,
    WILDSHARD_API_KEY: server.apiKey,
  }
  await runCli(['upload'], env, { cwd: project.dir })
  await changeWorld(project)

  const again = await runCli(['upload', '--channel', 'staging'], env, {
    cwd: project.dir,
  })

  assert.match(again.stdout, /upload: committing src\/hero\.json/u)
  assert.match(
    again.stdout,
    /upload: warning: identity\.json names this zone "my-zone", its slug;[^\n]*"Coming soon" to players/u,
  )
  assert.equal(git(project, ['status', '--porcelain', '-uno']), '')
  assert.equal(
    git(project, ['log', '-1', '--format=%s']),
    'wildshard upload: the hero and look this build wears',
  )
})

test('uncommitted changes in the repo stop upload before any step, naming the commit to make', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  git(project, ['init', '-q'])
  git(project, ['add', '--', '.'])
  git(project, [
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t.invalid',
    'commit',
    '-qm',
    'start',
  ])
  await writeFile(
    path.join(project.dir, 'src', 'identity.json'),
    '{"slug":"my-zone","name":"Changed"}\n',
  )

  const result = await runCli(['upload'], project.env, { cwd: project.dir })

  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /upload builds from a commit and this repo has uncommitted changes: commit them \(git commit -am "<what changed>"\), then wildshard upload again/u,
  )
  assert.deepEqual(await steps(project), [])
})

test('a failing check stops upload with the one next step and sends nothing', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)

  const result = await runCli(
    ['upload'],
    {
      ...project.env,
      CHECK_FAILS: '1',
      WILDSHARD_API_URL: server.url,
      WILDSHARD_API_KEY: server.apiKey,
    },
    { cwd: project.dir },
  )

  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /wildshard check \. failed \(above\); fix what it names, then wildshard upload again/u,
  )
  assert.equal(server.state.apiRequests.length, 0)
})
