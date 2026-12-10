import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { runCli } from '../test/helpers/cli-run.ts'
import { SLUG, git, newProject } from '../test/helpers/upload-project.ts'
import { openUploadServer } from '../test/helpers/upload-server.ts'

import type { Project } from '../test/helpers/upload-project.ts'

// A shard repo's commit-msg hook refused upload's own commits (Wave 1: the
// message was no Conventional Commits subject, and upload hid git's words),
// so every lane committed by hand and ran upload again.

const SUBJECT = String.raw`echo "$subject" | grep -Eq "^(feat|fix|docs|chore)(\([a-z0-9._/-]+\))?: ."`
const HOOK = [
  '#!/bin/sh',
  'subject=$(head -n 1 "$1")',
  `${SUBJECT} || { echo "commit blocked: Use a Conventional Commits subject" >&2; exit 1; }`,
  '[ $(printf %s "$subject" | wc -c) -le 50 ] || { echo "commit blocked: Subject is over 50 characters" >&2; exit 1; }',
  'grep -q "^Assisted-by: " "$1" || { echo "commit blocked: End AI commits with Assisted-by: Claude:<model>" >&2; exit 1; }',
  '',
].join('\n')
const AGAIN = ['upload', '--channel', 'staging']
const BUILDER = [
  '-c',
  'user.name=t',
  '-c',
  'user.email=t@t.invalid',
  '-c',
  'core.hooksPath=/dev/null',
]

/** Commit the hook the shard repos have, past itself, then a world change the next upload must commit around. */
async function repoWithHook(project: Project): Promise<void> {
  const hooks = path.join(project.dir, '.githooks')
  mkdirSync(hooks, { recursive: true })
  writeFileSync(path.join(hooks, 'commit-msg'), HOOK, { mode: 0o755 })
  await writeFile(
    path.join(project.dir, 'src', 'identity.json'),
    `{"slug":"${SLUG}","name":"${SLUG}"}\n`,
  )
  git(project, ['add', '--', '.githooks', 'src/identity.json'])
  git(project, [...BUILDER, 'commit', '-qm', 'chore: hook'])
  git(project, ['config', 'core.hooksPath', '.githooks'])
}

/** A first upload, the repo's hook, and a committed old hero the next upload re-stamps (and so raises the version). */
async function seeded(
  context: TestContext,
): Promise<{ project: Project; env: Record<string, string> }> {
  const project = await newProject(context)
  const server = await openUploadServer(context)
  const env = {
    ...project.env,
    WILDSHARD_API_URL: server.url,
    WILDSHARD_API_KEY: server.apiKey,
  }
  await runCli(['upload'], env, { cwd: project.dir })
  await repoWithHook(project)
  await writeFile(
    path.join(project.dir, 'src', 'hero.json'),
    '{"content":"old"}\n',
  )
  git(project, ['add', '--', 'src/hero.json'])
  git(project, [...BUILDER, 'commit', '-qm', 'chore: old hero'])
  return { project, env }
}

test("upload's own commits pass a repo's commit-msg hook, and a refusal names the rule", async (context: TestContext): Promise<void> => {
  const { project, env } = await seeded(context)
  const refused = await runCli(AGAIN, env, { cwd: project.dir })

  assert.equal(refused.status, 1)
  assert.match(
    refused.stderr,
    /upload: committing the version 0\.0\.2 failed; commit package\.json and src\/shard\.json, then wildshard upload again\n\s+commit blocked: End AI commits with Assisted-by/u,
  )
  // The refused raise stays written (staged): the builder commits it, or here resets it, and runs upload again.
  git(project, ['reset', '-q', '--hard'])
  const done = await runCli(
    AGAIN,
    { ...env, WILDSHARD_ASSISTED_BY: 'Claude:claude-opus-5-5' },
    { cwd: project.dir },
  )

  assert.equal(done.status, 0, `${done.stdout}\n${done.stderr}`)
  assert.equal(
    git(project, ['log', '--format=%s', '-3']),
    'chore(upload): stamp the hero and look\nchore(upload): version 0.0.2\nchore: old hero',
  )
  assert.match(
    git(project, ['log', '-1', '--format=%b']),
    /^Assisted-by: Claude:claude-opus-5-5$/mu,
  )
})
