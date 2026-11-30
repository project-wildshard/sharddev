import assert from 'node:assert/strict'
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
