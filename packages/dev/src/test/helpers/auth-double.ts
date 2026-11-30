// oxlint-disable typescript/prefer-readonly-parameter-types -- a double's state is what it mutates
import { createHash, randomBytes, verify } from 'node:crypto'
import type { KeyObject } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

import { object, parse, string } from 'valibot'

import { sendJson } from './http-double.ts'

// Who may call the api-server double: the creator signature (J60) and the
// account key (meta SHARD-DELETE DEL4, DEL5, DEL6). `POST /api/accounts`
// answers a `wsk_` key once per email (any case), then 409; the ticket and
// the commit need `Authorization: Bearer <key>`, else 401, as api-server
// answers since DEL5. `GET /api/accounts/me` names a key's account (api-server
// v0.12.0): the double's own key answers `me`, a key `POST /api/accounts`
// made answers its email and no slugs, any other key 401; `me` undefined is
// an older API with no such route (404). Meta OPEN-UPLOADS OU2: `POST
// /api/login/cli {email, session}` records a sign-in by its session hash
// and answers its code; `openLink` is the test opening the mailed link,
// after which the `wss_` token with that hash uploads and answers `me`.

const SIGNATURE_HEADER = 'x-wildshard-signature'
const KEY_BYTES = 16
const COMMIT = /^\/api\/shardfiles\/uploads\/[\da-f]{64}\/commit$/u
const TICKET = '/api/shardfiles/uploads'

const AccountRequestSchema = object({ email: string() })
const LoginRequestSchema = object({ email: string(), session: string() })
const CODE_LENGTH = 6
const START = 0

/** What `GET /api/accounts/me` answers for the double's own key. */
interface Me {
  readonly email: string
  readonly slugs: number
  readonly deletedSlugs: number
}

/** The double's accounts. */
interface Accounts {
  /** The key the ticket and the commit take. */
  readonly apiKey: string
  /** The accounts `POST /api/accounts` made: lower-cased email to key. */
  readonly byEmail: Map<string, string>
  /** The own key's account; undefined: an API older than the route (404). */
  me: Me | undefined
  /** OU2's sign-ins by session hash: the email, and whether its link was opened. */
  readonly logins: Map<string, { readonly email: string; opened: boolean }>
}

interface Exchange {
  readonly request: IncomingMessage
  readonly response: ServerResponse
}

function newApiKey(): string {
  return `wsk_${randomBytes(KEY_BYTES).toString('hex')}`
}

function newAccounts(): Accounts {
  return {
    apiKey: newApiKey(),
    byEmail: new Map(),
    me: { email: 'owner@example.com', slugs: 2, deletedSlugs: 1 },
    logins: new Map(),
  }
}

function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** The email of the opened sign-in `header`'s session belongs to, or undefined. */
function sessionEmail(accounts: Accounts, header: string): string | undefined {
  const token = header.replace(/^Bearer /u, '')
  const login = token.startsWith('wss_')
    ? accounts.logins.get(hashOf(token))
    : undefined
  return login?.opened === true ? login.email : undefined
}

/** Whether `header` may upload: the double's own key, or an opened sign-in. */
function bearerAuthorized(accounts: Accounts, header: string): boolean {
  return (
    header === `Bearer ${accounts.apiKey}` ||
    sessionEmail(accounts, header) !== undefined
  )
}

/** `bearerAuthorized` for one double's accounts. */
function bearerCheck(accounts: Accounts): (header: string) => boolean {
  return (header: string): boolean => bearerAuthorized(accounts, header)
}

/** The test opens the mailed link: every sign-in asked for `email` goes live. */
function openLink(accounts: Accounts, email: string): boolean {
  const asked = [...accounts.logins.values()].filter(
    (login: { readonly email: string }): boolean => login.email === email,
  )
  for (const login of asked) {
    login.opened = true
  }
  return asked.length > 0
}

/** `POST /api/login/cli`: record the sign-in, answer its code. */
function askLogin(accounts: Accounts, exchange: Exchange, body: string): void {
  const { email, session } = parse(LoginRequestSchema, JSON.parse(body))
  accounts.logins.set(session, { email: email.toLowerCase(), opened: false })
  sendJson(exchange.response, 202, {
    sent: true,
    code: session.slice(START, CODE_LENGTH).toUpperCase(),
  })
}

/** Whether the request carries the creator signature over `hash`. */
function signedBy(
  key: KeyObject,
  hash: string,
  request: IncomingMessage,
): boolean {
  const header = request.headers[SIGNATURE_HEADER]
  const digest = Buffer.from(hash, 'hex')
  return (
    typeof header === 'string' &&
    verify(undefined, digest, key, Buffer.from(header, 'base64'))
  )
}

/** Account auth is checked first; a supplied signature must still verify. */
function uploadAuthorized(
  key: KeyObject,
  hash: string,
  request: IncomingMessage,
): boolean {
  return (
    request.headers[SIGNATURE_HEADER] === undefined ||
    signedBy(key, hash, request)
  )
}

function makeAccount(
  accounts: Accounts,
  exchange: Exchange,
  body: string,
): void {
  const { email } = parse(AccountRequestSchema, JSON.parse(body))
  const known = email.toLowerCase()
  if (accounts.byEmail.has(known)) {
    sendJson(exchange.response, 409, { error: 'that email has an account' })
    return
  }
  const key = newApiKey()
  accounts.byEmail.set(known, key)
  sendJson(exchange.response, 201, { email: known, key })
}

const NO_SLUGS = 0

/** The account `header`'s key belongs to, or undefined. */
function meOf(accounts: Accounts, header: string): Me | undefined {
  if (header === `Bearer ${accounts.apiKey}`) {
    return accounts.me
  }
  const signedIn = sessionEmail(accounts, header)
  if (signedIn !== undefined) {
    return { email: signedIn, slugs: NO_SLUGS, deletedSlugs: NO_SLUGS }
  }
  const made = [...accounts.byEmail].find(
    ([, key]: readonly [string, string]): boolean => header === `Bearer ${key}`,
  )
  return made && { email: made[0], slugs: NO_SLUGS, deletedSlugs: NO_SLUGS }
}

/** `GET /api/accounts/me`: the key's account, 401, or 404 for an older API. */
function answerMe(accounts: Accounts, exchange: Exchange): void {
  const { request, response } = exchange
  const me = meOf(accounts, request.headers.authorization ?? '')
  if (accounts.me === undefined) {
    sendJson(response, 404, { error: 'not found' })
  } else if (me === undefined) {
    sendJson(response, 401, { error: 'unknown API key' })
  } else {
    sendJson(response, 200, {
      id: 'acct_0123456789abcdef0123456789abcdef',
      createdAt: '2026-11-13T00:00:00.000Z',
      ...me,
    })
  }
}

function needsKey(path: string): boolean {
  return path === TICKET || COMMIT.test(path)
}

const ACCOUNT_ROUTES: ReadonlyMap<
  string,
  (accounts: Accounts, exchange: Exchange, body: string) => void
> = new Map([
  ['/api/accounts', makeAccount],
  ['/api/login/cli', askLogin],
  [
    '/api/accounts/me',
    (accounts: Accounts, exchange: Exchange): void => {
      answerMe(accounts, exchange)
    },
  ],
])

/** Answer an account call or a keyless upload call; false: not answered. */
function answerAccount(
  accounts: Accounts,
  exchange: Exchange,
  body: string,
): boolean {
  const { request, response } = exchange
  const path = request.url ?? ''
  const own = ACCOUNT_ROUTES.get(path)
  if (own !== undefined) {
    own(accounts, exchange, body)
    return true
  }
  if (
    needsKey(path) &&
    !bearerAuthorized(accounts, request.headers.authorization ?? '')
  ) {
    sendJson(response, 401, { error: 'an account key is required' })
    return true
  }
  return false
}

export {
  type Accounts,
  answerAccount,
  bearerAuthorized,
  bearerCheck,
  newAccounts,
  openLink,
  signedBy,
  uploadAuthorized,
}
