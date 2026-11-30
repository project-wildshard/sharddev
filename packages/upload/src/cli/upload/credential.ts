import type { Dirent } from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'

import { apiKeyOf } from '../account/command.ts'
import { signInToUpload } from '../account/login-command.ts'
import { reportLine } from '../report.ts'

import type { CliArgs } from '../args.ts'

// What `wildshard upload` alone needs (meta OPEN-UPLOADS OU2, J540): the
// shard file in the project's out/, and a key or sign-in, made on the spot
// by email link when there is none.

type Env = Readonly<Record<string, string | undefined>>
const OUT = 'out'
const SHARDFILE = '.shardfile'
const NONE = 0
const ONE = 1
const FIRST = 0

/**
 * The shard file: the one named, else the one `out/*.shardfile` in this
 * folder (OU2: `wildshard upload` alone, from the project), else why not.
 */
async function shardfileOf(args: CliArgs): Promise<string | Error> {
  if (args.operand !== undefined) {
    return args.operand
  }
  const found = await readdir(OUT, { withFileTypes: true }).catch(
    (): readonly Dirent[] => [],
  )
  const files = found
    .filter((entry: Readonly<Dirent>): boolean =>
      entry.name.endsWith(SHARDFILE),
    )
    .map((entry: Readonly<Dirent>): string => path.join(OUT, entry.name))
  if (files.length === ONE && files[FIRST] !== undefined) {
    reportLine(`upload: ${files[FIRST]}`)
    return files[FIRST]
  }
  return new Error(
    files.length === NONE
      ? 'upload needs a shard file: none in out/ (check, prepare and build it first, GUIDE "Uploading"), or name it'
      : `upload needs a shard file: out/ holds ${String(files.length)}, so name one`,
  )
}

/**
 * The key or sign-in upload sends: WILDSHARD_API_KEY, else the saved one,
 * else a new email sign-in (OU2), or what is wrong.
 */
async function credentialOf(server: string, env: Env): Promise<string | Error> {
  const saved = await apiKeyOf(env['WILDSHARD_API_KEY'])
  if (saved !== undefined) {
    return saved
  }
  const poll = Number(env['WILDSHARD_LOGIN_POLL_MS'] ?? '')
  return await signInToUpload({
    server,
    pollMs: Number.isInteger(poll) && poll > NONE ? poll : undefined,
  })
}

/** The shard file, then the key or sign-in, or what is wrong: no sign-in is asked for before a file is found. */
async function uploadInputs(
  args: CliArgs,
  server: string,
  env: Env,
): Promise<Readonly<{ file: string; apiKey: string }> | string> {
  const file = await shardfileOf(args)
  if (file instanceof Error) {
    return file.message
  }
  const apiKey = await credentialOf(server, env)
  return apiKey instanceof Error ? apiKey.message : { file, apiKey }
}

export { uploadInputs }
