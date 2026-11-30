import {
  boolean,
  literal,
  number,
  object,
  optional,
  picklist,
  pipe,
  parse,
  regex,
  safeParse,
  string,
} from 'valibot'

import { takenReply, versionsRead } from './upload-versions.ts'

import type { InferOutput } from 'valibot'

// The upload double's commit answers, as api-server's J275 commit gives them
// (API-CLOUDFLARE AC6, AC16): the body must carry `version` and `commit`
// (V1), and the answer adds `version`, `formatVersion` and `migrations`.
// UP3 adds `channel` and the three versions; like today's API the double
// drops them unless `echo` is on, as UP2's API will answer them.
// SA32: `grid` plays api-server's SA30 grid step, in its own words.

const SHARD = 'upload-test'
const TIME = '2026-11-05T00:00:00.000Z'
const FORMAT_VERSION = '0.1'
const OK = 200
const CREATED = 201
const CONFLICT = 409
const UNPROCESSABLE = 422

const TicketRequestSchema = object({
  hash: string(),
  storedBytes: number(),
  contentEncoding: optional(literal('br')),
})
function ticketBodyOf(
  body: string,
): Readonly<InferOutput<typeof TicketRequestSchema>> {
  const raw: unknown = JSON.parse(body)
  return parse(TicketRequestSchema, raw)
}
const FIRST_FAILURE = 300
const VERSION_CORE = String.raw`(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})`
const VERSION = new RegExp(`^${VERSION_CORE}$`, 'u')
const ENGINE_VERSION = new RegExp(
  String.raw`^${VERSION_CORE}(?:-next\.(?!0\d+$)[0-9a-f]{8,40})?$`,
  'u',
)
const VersionSchema = pipe(string(), regex(VERSION))
const EngineVersionSchema = pipe(string(), regex(ENGINE_VERSION))

const CommitBodySchema = object({
  contentEncoding: optional(literal('br')),
  // The shard version keeps the API's stable version format.
  shardVersion: VersionSchema,
  commit: pipe(string(), regex(/^[\da-f]{40}$/u)),
  channel: optional(picklist(['staging', 'production'])),
  engine: optional(EngineVersionSchema),
  sharddev: optional(VersionSchema),
  shardFormat: optional(VersionSchema),
  place: optional(boolean()),
})

type CommitBody = InferOutput<typeof CommitBodySchema>

/** A catalogue shard as the double serves it. */
interface CatalogueShard {
  readonly slug: string
  readonly shardVersion?: string
  readonly version?: string
  readonly heroHash?: string
}

/** One upload the double recorded. */
interface Recorded {
  readonly revision: number
  readonly version: string
}

interface Reply {
  readonly status: number
  readonly body: unknown
}

interface Sizes {
  readonly bytes: number
  readonly storedBytes: number
}

function commitBodyOf(raw: unknown): CommitBody | undefined {
  const parsed = safeParse(CommitBodySchema, raw)
  return parsed.success ? parsed.output : undefined
}

function missingVersion(): Reply {
  return {
    status: UNPROCESSABLE,
    body: { error: 'pass `--shard-version X.Y.Z` and `--commit <sha>`' },
  }
}

function answer(
  hash: string,
  recorded: Recorded,
  created: Readonly<{ created: boolean } & Sizes>,
): unknown {
  return {
    hash,
    shard: SHARD,
    uploadNumber: recorded.revision,
    staged: false,
    signedBy: 'test',
    notified: false,
    shardVersion: recorded.version,
    formatVersion: FORMAT_VERSION,
    migrations: [],
    ...created,
  }
}

/** A new upload's 201. */
function createdReply(hash: string, recorded: Recorded, sizes: Sizes): Reply {
  return {
    status: CREATED,
    body: answer(hash, recorded, { created: true, ...sizes }),
  }
}

/** Known bytes, as api-server's `known`: a retry, or another version's. */
function knownReply(hash: string, recorded: Recorded, version: string): Reply {
  return recorded.version === version
    ? {
        status: OK,
        body: answer(hash, recorded, {
          created: false,
          bytes: 1,
          storedBytes: 1,
        }),
      }
    : {
        status: CONFLICT,
        body: { error: `these bytes are already ${SHARD} ${recorded.version}` },
      }
}

/** A success with UP2's echo of the channel and the three versions. */
function echoed(reply: Reply, body: CommitBody): Reply {
  if (reply.status >= FIRST_FAILURE || typeof reply.body !== 'object') {
    return reply
  }
  const { channel, engine, sharddev, shardFormat } = body
  return {
    status: reply.status,
    body: { ...reply.body, channel, engine, sharddev, shardFormat },
  }
}

/**
 * The API's SA30 grid step: `off` while its `GRID_AUTOPLACE` is; `failed`
 * and `garbled` misbehave; `revived` answers a DEL7 revival, which takes
 * no cell.
 */
type Grid = 'off' | 'free' | 'full' | 'taken' | 'failed' | 'garbled' | 'revived'

const PLACED_CELL = [0, 3]
const ANSWERS: Readonly<Partial<Record<Grid, unknown>>> = {
  full: { placed: false, reason: 'grid full, not placed' },
  failed: {
    placed: false,
    reason: 'not placed: the grid step failed; commit again to retry',
  },
  garbled: { placed: 'maybe', cell: 'none' },
}

/** SA30's `placement` for a commit, in the API's own words. */
function placementOf(grid: Grid, body: CommitBody): unknown {
  if (body.place === false) {
    return { placed: false, reason: 'not placed (place: false)' }
  }
  const fixed = ANSWERS[grid]
  if (fixed !== undefined) {
    return fixed
  }
  const channels =
    body.channel === 'production'
      ? ['preview', 'staging', 'production']
      : ['preview', 'staging']
  return {
    placed: true,
    cell: PLACED_CELL,
    channels: grid === 'taken' ? channels.slice(0, 1) : channels,
  }
}

/** A success with SA30's `placement`, unless the grid step is off. */
function placed(reply: Reply, body: CommitBody, grid: Grid): Reply {
  if (
    grid === 'off' ||
    reply.status >= FIRST_FAILURE ||
    typeof reply.body !== 'object'
  ) {
    return reply
  }
  const extra =
    grid === 'revived'
      ? { revived: true }
      : { placement: placementOf(grid, body) }
  return { status: reply.status, body: { ...reply.body, ...extra } }
}

/** A success as the double's API answers it: SA30's grid step, UP2's echo. */
function dressed(
  reply: Reply,
  body: CommitBody,
  api: Readonly<{ grid: Grid; echo: boolean; held: string | undefined }>,
): Reply {
  const placedReply = placed(reply, body, api.grid)
  const answered =
    api.held === undefined ||
    placedReply.status >= FIRST_FAILURE ||
    typeof placedReply.body !== 'object'
      ? placedReply
      : {
          status: placedReply.status,
          body: { ...placedReply.body, held: api.held },
        }
  return api.echo ? echoed(answered, body) : answered
}

/** `GET /api/shardfiles` over what the double recorded. */
function listingOf(revisions: ReadonlyMap<string, Recorded>): unknown {
  return {
    shardfiles: [...revisions].map(
      ([hash, { revision }]: readonly [string, Recorded]): unknown => ({
        hash,
        bytes: 1,
        storedBytes: 1,
        uploadedAt: TIME,
        revisions: [{ shard: SHARD, revision }],
      }),
    ),
  }
}

/** OU10: new bytes at a held version are refused, as api-server's `notRising`. */
function takenAt(
  revisions: ReadonlyMap<string, Recorded>,
  version: string,
): Reply | undefined {
  return takenReply(revisions, { shard: SHARD, version })
}

/** A GET the double answers 200: the catalogue, a slug's versions (OU10), else the shardfile listing. */
function apiRead(
  state: Readonly<{
    catalogue: readonly CatalogueShard[]
    revisions: ReadonlyMap<string, Recorded>
    commits: readonly unknown[]
    unlisted: boolean
  }>,
  path: string,
): unknown {
  if (path === '/api/catalogue') {
    return { shards: state.catalogue }
  }
  return (
    versionsRead(state.revisions, {
      shard: SHARD,
      path,
      commits: state.commits.map((raw: unknown): CommitBody | undefined =>
        commitBodyOf(raw),
      ),
    }) ?? listingOf(state.unlisted ? new Map() : state.revisions)
  )
}

export {
  type CatalogueShard,
  type Grid,
  type Recorded,
  type Reply,
  apiRead,
  commitBodyOf,
  createdReply,
  dressed,
  knownReply,
  listingOf,
  missingVersion,
  takenAt,
  ticketBodyOf,
}
