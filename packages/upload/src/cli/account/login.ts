import { createHash, randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

import { object, safeParse, string } from 'valibot'

import { draftKeyFile, keyFile, keyTransport } from './key.ts'

// Sign in by email link (meta OPEN-UPLOADS OU2, J540): `wildshard login
// <email>`, and `wildshard upload` with no saved sign-in. The command makes
// its own session token, `wss_` and 32 random bytes, and sends api-server
// only its SHA-256 (`POST /api/login/cli {email, session}`), so the token
// never crosses the wire before it is live. The API mails a link that
// names a code, which is printed here too. Opening the link signs this
// token in; the command waits on `GET /api/accounts/me` with it until it
// answers 200, then saves the token where the account key lives
// (`~/.config/wildshard/sharddev-key`, mode 600) for every later upload.
// The session lasts 30 days; after that the API's 401 says to sign in
// again.

const ACCEPTED = 202
const OK = 200
const UNAUTHORIZED = 401
const NOT_FOUND = 404
const TOKEN_BYTES = 32
const POLL_MS = 2000
/** 15 minutes: as long as the mailed link lives. */
const WAIT_MS = 900_000
const ASK_TIMEOUT_MS = 30_000

const Sent = object({ code: string() })
const Me = object({ email: string() })
const Failure = object({ error: string() })

interface SignInOptions {
  /** The api-server origin. */
  readonly server: string
  readonly email: string
  readonly report: (line: string) => void
  /** The file the token is saved to; the default is under the user's home. */
  readonly file?: string
  /** How often to ask whether the link was opened. */
  readonly pollMs?: number
  /** How long to wait for the link before giving up. */
  readonly waitMs?: number
}

function newToken(): string {
  return `wss_${randomBytes(TOKEN_BYTES).toString('base64url')}`
}

function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

async function bodyOf(reply: Response): Promise<unknown> {
  try {
    const value: unknown = JSON.parse(await reply.text())
    return value
  } catch {
    return undefined
  }
}

function reasonOf(body: unknown): string {
  const parsed = safeParse(Failure, body)
  return parsed.success ? parsed.output.error : 'not an api-server reply'
}

/** Ask the API to mail the link: the code the mail shows. */
async function askLink(
  options: SignInOptions,
  session: string,
): Promise<string> {
  const reply = await fetch(new URL('/api/login/cli', options.server), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: options.email, session }),
    signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
  })
  const body = await bodyOf(reply)
  const sent = safeParse(Sent, body)
  if (reply.status === NOT_FOUND) {
    throw new Error(
      `${options.server} has no email sign-in (an api-server older than OPEN-UPLOADS)`,
    )
  }
  if (reply.status !== ACCEPTED || !sent.success) {
    throw new Error(
      `sign-in answered ${String(reply.status)}: ${reasonOf(body)}`,
    )
  }
  return sent.output.code
}

/** The account's email once the link is opened; undefined while it is not. */
async function signedInAs(
  server: string,
  token: string,
): Promise<string | undefined> {
  const reply = await fetch(new URL('/api/accounts/me', server), {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
  })
  const body = await bodyOf(reply)
  if (reply.status === UNAUTHORIZED) {
    return undefined
  }
  const me = safeParse(Me, body)
  if (reply.status !== OK || !me.success) {
    throw new Error(
      `/api/accounts/me answered ${String(reply.status)}: ${reasonOf(body)}`,
    )
  }
  return me.output.email
}

/** Ask until the link is opened, or give up after `waitMs`. */
async function waitForLink(
  options: SignInOptions,
  token: string,
): Promise<string> {
  const deadline = Date.now() + (options.waitMs ?? WAIT_MS)
  while (Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- one question at a time, by design
    const email = await signedInAs(options.server, token)
    if (email !== undefined) {
      return email
    }
    // oxlint-disable-next-line no-await-in-loop -- the wait between questions
    await sleep(options.pollMs ?? POLL_MS)
  }
  throw new Error(
    'the sign-in link was not opened in time: run the command again for a new one',
  )
}

/** Keep the token in the key file, replacing what it held. */
async function save(file: string, token: string): Promise<void> {
  const draft = await draftKeyFile(file, true)
  await draft.keep(token)
}

/** Report `line`, then hand back the token. */
function reported(
  options: Pick<SignInOptions, 'report'>,
  line: string,
  token: string,
): string {
  options.report(line)
  return token
}

/**
 * Sign in: mail the link, wait for it to be opened, save the session. The
 * token is the return value; a saved key or session is replaced.
 */
async function signIn(options: SignInOptions): Promise<string> {
  const refusal = keyTransport(options.server)
  if (refusal !== undefined) {
    throw new Error(refusal)
  }
  const file = options.file ?? keyFile()
  const token = newToken()
  const code = await askLink(options, hashOf(token))
  options.report(
    `sign-in: we mailed a link to ${options.email}; its code is ${code}. Open it here or on your phone; waiting…`,
  )
  const email = await waitForLink(options, token)
  await save(file, token)
  return reported(
    options,
    `signed in as ${email} (saved to ${file}, mode 600)`,
    token,
  )
}

export { type SignInOptions, signIn }
