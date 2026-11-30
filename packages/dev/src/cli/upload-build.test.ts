import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { realpathSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { runCli } from '../test/helpers/cli-run.ts'
import { SLUG, git, newProject, steps } from '../test/helpers/upload-project.ts'
import { openUploadServer } from '../test/helpers/upload-server.ts'

// Meta OPEN-UPLOADS OU7 (J540): wildshard.io's steps are `new`, then
// `upload` from the zone's folder. `upload` with no flags makes the shard
// file itself: the hero, check, the first commit, prepare and build, then
// sends it, each a stand-in step (upload-project.ts).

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

// ONBOARDING ON3 (b): prepare runs right after check, so check's draft
// warning ("prepare its folder ... before upload") and its fix line never
// reach the builder; check's other lines do.
test("upload's check step drops the draft warning prepare settles next", async (context: TestContext): Promise<void> => {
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
  assert.doesNotMatch(
    `${result.stdout}${result.stderr}`,
    /unprepared draft|shardfile-draft/u,
  )
  assert.match(result.stdout, /^ {2}build: warning: a warning upload keeps$/mu)
  assert.match(result.stdout, /^check pass in 1 s$/mu)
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
  // OU10: only the read of which versions the slug holds.
  assert.deepEqual(
    server.state.apiRequests.map(
      (request: Readonly<{ url?: string | undefined }>): string =>
        request.url ?? '',
    ),
    [`/api/catalogue/shards/${SLUG}/versions`],
  )
})

/** Meta BUG-FIX BF5: the zone's folder sits in a repo that ignores it, as a builder's scratch folder often does. */
function outerRepo(
  project: Readonly<{ dir: string }>,
): (args: readonly string[]) => string {
  const outer = path.dirname(project.dir)
  const run = (args: readonly string[]): string =>
    execFileSync(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args],
      {
        cwd: outer,
        encoding: 'utf8',
      },
    ).trim()
  run(['init', '-q'])
  writeFileSync(path.join(outer, '.gitignore'), `${SLUG}/\nsteps.*\n`)
  run(['add', '.gitignore'])
  run(['commit', '-qm', 'outer'])
  return run
}

/** One `wildshard upload` that must succeed; its output. */
async function uploadOk(
  project: Readonly<{ dir: string }>,
  env: Readonly<Record<string, string>>,
): Promise<string> {
  const result = await runCli(['upload'], env, { cwd: project.dir })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  return result.stdout
}

/** The builder renames the zone and commits it in the zone's own repo. */
async function renameZone(
  project: Awaited<ReturnType<typeof newProject>>,
): Promise<void> {
  await writeFile(
    path.join(project.dir, 'src', 'identity.json'),
    `{"slug":"${SLUG}","name":"My Edited Zone"}\n`,
  )
  git(project, [
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t.invalid',
    'commit',
    '-qam',
    'a new name',
  ])
}

test('a zone in a folder another repo ignores gets its own repo, and an edit raises its version', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)
  const env = {
    ...project.env,
    WILDSHARD_API_URL: server.url,
    WILDSHARD_API_KEY: server.apiKey,
  }
  const outer = outerRepo(project)

  assert.match(
    await uploadOk(project, env),
    /upload: made a git repo here and committed the project/u,
  )
  assert.equal(
    realpathSync(git(project, ['rev-parse', '--show-toplevel'])),
    realpathSync(project.dir),
  )
  assert.deepEqual(
    [outer(['rev-list', '--count', 'HEAD']), outer(['status', '--porcelain'])],
    ['1', ''],
    'the outer repo is untouched',
  )

  await renameZone(project)
  assert.match(await uploadOk(project, env), /raising the version to 0\.0\.2/u)
  assert.equal(server.state.revisions.size, 2)
})
