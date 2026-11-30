import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { runCli } from '../test/helpers/cli-run.ts'
import { SLUG, git, newProject } from '../test/helpers/upload-project.ts'
import { openUploadServer } from '../test/helpers/upload-server.ts'
import { raisedVersion } from './upload-version.ts'

import type { Project } from '../test/helpers/upload-project.ts'
import type { Taken } from './upload-version.ts'

// Meta OPEN-UPLOADS OU10 (J540): an edited zone's `wildshard upload` with
// no file named raises its own patch version, in package.json and
// src/shard.json, commits it and uploads; an unchanged one keeps it. The
// API double refuses a held version with other bytes, as api-server does
// (409 "raise the version"), and answers which versions a slug holds.

const HASH = 'a'.repeat(64)
const SHA = 'b'.repeat(40)

function row(shardVersion: string, commit?: string): Taken {
  return { shardVersion, hash: HASH, commit }
}

async function changed(): Promise<boolean> {
  return await Promise.resolve(false)
}

async function unchanged(): Promise<boolean> {
  return await Promise.resolve(true)
}

test('the version is raised past every held one, and kept when free or unchanged', async (): Promise<void> => {
  assert.equal(await raisedVersion('0.0.1', [], changed), undefined)
  assert.equal(
    await raisedVersion('0.0.3', [row('0.0.1'), row('0.0.2')], changed),
    undefined,
  )
  assert.equal(
    await raisedVersion('0.0.1', [row('0.0.1', SHA)], unchanged),
    undefined,
  )
  assert.equal(
    await raisedVersion('0.0.1', [row('0.0.1', SHA)], changed),
    '0.0.2',
  )
  assert.equal(
    await raisedVersion('0.0.1', [row('0.0.1'), row('0.2.4')], unchanged),
    '0.2.5',
  )
  assert.equal(
    await raisedVersion('0.0.2', [row('0.0.1'), row('0.0.5')], changed),
    '0.0.6',
  )
  assert.equal(
    await raisedVersion('1.0.0-beta', [row('1.0.0-beta')], changed),
    undefined,
  )
})

/** OU10: the project's version, in package.json and src/shard.json. */
async function versions(project: Project): Promise<readonly string[]> {
  const manifest: unknown = JSON.parse(
    await readFile(path.join(project.dir, 'package.json'), 'utf8'),
  )
  const header: unknown = JSON.parse(
    await readFile(path.join(project.dir, 'src', 'shard.json'), 'utf8'),
  )
  assert.ok(typeof manifest === 'object' && manifest !== null)
  assert.ok(typeof header === 'object' && header !== null)
  return [
    'version' in manifest ? String(manifest.version) : '',
    'shardVersion' in header ? String(header.shardVersion) : '',
  ]
}

/** The shard versions the double's commits named, in order. */
function committedVersions(commits: readonly unknown[]): readonly string[] {
  return commits.map((body: unknown): string =>
    typeof body === 'object' && body !== null && 'shardVersion' in body
      ? String(body.shardVersion)
      : '',
  )
}

/** Both files say 0.0.2, in its own commit on the edit, and nothing is left uncommitted. */
async function assertRaised(project: Project): Promise<void> {
  assert.deepEqual(await versions(project), ['0.0.2', '0.0.2'])
  assert.match(
    git(project, ['log', '--format=%s']),
    /wildshard upload: version 0\.0\.2\na new name/u,
  )
  assert.equal(git(project, ['status', '--porcelain', '-uno']), '')
}

/** A first upload, then an edit committed as the builder would. */
async function uploadThenEdit(
  project: Project,
  env: Readonly<Record<string, string>>,
): Promise<void> {
  const first = await runCli(['upload'], env, { cwd: project.dir })
  assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`)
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

test('an edited zone uploaded again raises its patch version in both files, commits it and uploads', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)
  const env = {
    ...project.env,
    WILDSHARD_API_URL: server.url,
    WILDSHARD_API_KEY: server.apiKey,
  }
  await uploadThenEdit(project, env)

  const again = await runCli(['upload'], env, { cwd: project.dir })

  assert.equal(again.status, 0, `${again.stdout}\n${again.stderr}`)
  assert.match(
    again.stdout,
    /upload: my-zone 0\.0\.1 is already uploaded with other files; raising the version to 0\.0\.2 in package\.json and src\/shard\.json/u,
  )
  await assertRaised(project)
  assert.deepEqual(committedVersions(server.state.commits), ['0.0.1', '0.0.2'])
  assert.equal(server.state.revisions.size, 2)
})

test('a zone uploaded again unchanged keeps its version', async (context: TestContext): Promise<void> => {
  const project = await newProject(context)
  const server = await openUploadServer(context)
  const env = {
    ...project.env,
    WILDSHARD_API_URL: server.url,
    WILDSHARD_API_KEY: server.apiKey,
  }
  await runCli(['upload'], env, { cwd: project.dir })

  const again = await runCli(['upload'], env, { cwd: project.dir })

  assert.equal(again.status, 0, `${again.stdout}\n${again.stderr}`)
  assert.doesNotMatch(again.stdout, /raising the version/u)
  assert.deepEqual(await versions(project), ['0.0.1', '0.0.1'])
  assert.doesNotMatch(git(project, ['log', '--format=%s']), /version/u)
  assert.equal(server.state.revisions.size, 1)
})
