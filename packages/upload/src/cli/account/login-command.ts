import { refuse, reportLine } from '../report.ts'
import { typedLine } from './command.ts'
import { signIn } from './login.ts'

import type { CliArgs } from '../args.ts'

// `wildshard login [email]` and upload's sign-in (meta OPEN-UPLOADS OU2,
// J540): anyone signs in with an email link (`login.ts`), then uploads.
// With no saved key or sign-in, upload asks for the email itself, so the
// first upload is one command. main.ts reads the environment and hands it
// in: the server (default https://api.wildshard.io) and, for tests, how
// often to ask whether the link was opened.

const EXIT_OK = 0
const EXIT_USAGE = 1
const EXIT_FAILED = 3
const DEFAULT_SERVER = 'https://api.wildshard.io'
const NOT_SIGNED_IN =
  'not signed in: run wildshard login <email>, or set WILDSHARD_API_KEY'

/** Where sign-in goes, and how often it asks (tests set it short). */
interface LoginTarget {
  /** `--server`, else WILDSHARD_API_URL, else empty (the default server). */
  readonly server: string
  readonly pollMs?: number | undefined
}

function serverOr(server: string): string {
  return server === '' ? DEFAULT_SERVER : server
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The email typed at the prompt, or undefined when none was. */
async function askEmail(): Promise<string | undefined> {
  const typed = await typedLine('Your email: ')
  const email = typed?.trim() ?? ''
  return email === '' ? undefined : email
}

async function signInAs(target: LoginTarget, email: string): Promise<string> {
  return await signIn({
    server: serverOr(target.server),
    email,
    report: reportLine,
    ...(target.pollMs === undefined ? {} : { pollMs: target.pollMs }),
  })
}

/** `wildshard login [email]`: sign in by email link and save the session. */
async function runLogin(args: CliArgs, target: LoginTarget): Promise<number> {
  const email = args.operand ?? (await askEmail())
  if (email === undefined) {
    refuse('account', '', 'usage: wildshard login <email>')
    return EXIT_USAGE
  }
  try {
    await signInAs(target, email)
    return EXIT_OK
  } catch (error: unknown) {
    refuse('account', 'sign-in failed: ', messageOf(error))
    return EXIT_FAILED
  }
}

/** Upload with no saved key or sign-in: ask the email and sign in, or say why not. */
async function signInToUpload(target: LoginTarget): Promise<string | Error> {
  reportLine(
    'upload: sign in first. Type your email and we mail you a link (anyone may upload, J540).',
  )
  const email = await askEmail()
  if (email === undefined) {
    return new Error(NOT_SIGNED_IN)
  }
  try {
    return await signInAs(target, email)
  } catch (error: unknown) {
    return new Error(`sign-in failed: ${messageOf(error)}`)
  }
}

export { DEFAULT_SERVER, type LoginTarget, runLogin, signInToUpload }
