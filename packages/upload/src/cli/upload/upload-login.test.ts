// oxlint-disable typescript/prefer-readonly-parameter-types -- a run collects what the double saw
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { openLink } from '../../../../dev/src/test/helpers/auth-double.ts'
import {
  keyFileIn,
  runCli,
  scratchHome,
} from '../../../../dev/src/test/helpers/cli-run.ts'
import {
  COMMIT,
  VERSION,
  open,
} from '../../../../dev/src/test/helpers/upload-run.ts'

import type { CliRun } from '../../../../dev/src/test/helpers/cli-run.ts'
import type { Run } from '../../../../dev/src/test/helpers/upload-run.ts'

// Meta OPEN-UPLOADS OU2 (J540): `wildshard upload` with no saved sign-in
// asks for an email, has the API mail a link, waits until it is opened and
// saves the session; the upload goes on with it, and the next upload needs
// no email. The API is the HTTP double; opening the link is `openLink`.

const EMAIL = 'builder@example.test'
const POLL_MS = '40'
const STEP_MS = 20

function uploadArgs(run: Run): readonly string[] {
  return [
    'upload',
    run.file,
    '--server',
    run.server.url,
    '--channel',
    'staging',
    '--version',
    VERSION,
    '--commit',
    COMMIT,
  ]
}

async function uploadAs(
  run: Run,
  home: string,
  stdin: string,
): Promise<CliRun> {
  return await runCli(
    uploadArgs(run),
    { HOME: home, WILDSHARD_LOGIN_POLL_MS: POLL_MS },
    { cwd: path.dirname(run.file), stdin },
  )
}

/** Open the link once the CLI has asked for one: what a person does with the mail. */
async function openWhenMailed(run: Run): Promise<void> {
  while (!openLink(run.server.state.accounts, EMAIL)) {
    // oxlint-disable-next-line no-await-in-loop -- wait for the CLI's ask
    await sleep(STEP_MS)
  }
}

function logins(run: Run): number {
  return run.server.state.apiRequests.filter(
    (request: IncomingMessage): boolean => request.url === '/api/login/cli',
  ).length
}

function bearers(run: Run): readonly (string | undefined)[] {
  return run.server.state.apiRequests
    .filter((request: IncomingMessage): boolean => request.method === 'POST')
    .filter(
      (request: IncomingMessage): boolean => request.url !== '/api/login/cli',
    )
    .map((request: IncomingMessage): string | undefined =>
      request.headers.authorization?.slice(0, 'Bearer wss_'.length),
    )
}

test('a first upload asks for the email, waits for the link, then uploads with the session', async (context: TestContext): Promise<void> => {
  const run = await open(context)
  const home = await scratchHome(context)

  const [result] = await Promise.all([
    uploadAs(run, home, `${EMAIL}\n`),
    openWhenMailed(run),
  ])

  assert.equal(result.status, 0, result.stderr)
  assert.match(
    result.stdout,
    /we mailed a link to builder@example\.test; its code is [\dA-F]{6}/u,
  )
  assert.match(result.stdout, /signed in as builder@example\.test/u)
  assert.match(result.stdout, /committed:/u)
  assert.deepEqual(bearers(run), ['Bearer wss_', 'Bearer wss_'])
  const saved = await readFile(keyFileIn(home), 'utf8')
  assert.match(saved, /^wss_[\w-]{43}\n$/u)
})

test('the second upload reuses the saved sign-in and asks for no email', async (context: TestContext): Promise<void> => {
  const run = await open(context)
  const home = await scratchHome(context)
  await Promise.all([uploadAs(run, home, `${EMAIL}\n`), openWhenMailed(run)])

  const again = await uploadAs(run, home, '')

  assert.equal(again.status, 0, again.stderr)
  assert.doesNotMatch(again.stdout, /sign in first|we mailed/u)
  assert.equal(logins(run), 1)
})

test('with no saved sign-in and no email typed, upload refuses and names wildshard login', async (context: TestContext): Promise<void> => {
  const run = await open(context)

  const result = await uploadAs(run, await scratchHome(context), '')

  assert.equal(result.status, 1)
  assert.match(result.stderr, /not signed in: run wildshard login <email>/u)
  assert.equal(logins(run), 0)
})

test('wildshard login <email> signs in and whoami names the account', async (context: TestContext): Promise<void> => {
  const run = await open(context)
  const home = await scratchHome(context)
  const env = { HOME: home, WILDSHARD_LOGIN_POLL_MS: POLL_MS }

  const [login] = await Promise.all([
    runCli(['login', EMAIL, '--server', run.server.url], env),
    openWhenMailed(run),
  ])
  const who = await runCli(['whoami', '--server', run.server.url], env)

  assert.equal(login.status, 0, login.stderr)
  assert.match(who.stdout, /key wss_/u)
  assert.match(who.stdout, /account builder@example\.test owns 0 slugs/u)
})
