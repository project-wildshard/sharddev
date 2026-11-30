// The upload double's version rule and read (meta OPEN-UPLOADS OU10):
// `GET /api/catalogue/shards/<slug>/versions` (every version held, as
// api-server's `shardVersions`) and api-server's `notRising` 409 for new
// bytes at a held version. upload-commit.ts serves both.

const VERSIONS = /^\/api\/catalogue\/shards\/[^/]+\/versions$/u
const CONFLICT = 409
const START = 0
const SHORT_HASH = 8

/** What the double recorded of one upload, as far as versions go. */
interface Held {
  readonly version: string
}

/** New bytes at a version another upload holds: "raise the version". */
function takenReply(
  revisions: ReadonlyMap<string, Held>,
  call: Readonly<{ shard: string; version: string }>,
): Readonly<{ status: number; body: unknown }> | undefined {
  const taken = [...revisions].find(
    ([, recorded]: readonly [string, Held]): boolean =>
      recorded.version === call.version,
  )
  return taken === undefined
    ? undefined
    : {
        status: CONFLICT,
        body: {
          error: `${call.shard} ${call.version} is already ${taken[0].slice(START, SHORT_HASH)}; raise the version`,
        },
      }
}

/** The versions read's body, or undefined when `path` is not that read. */
function versionsRead(
  revisions: ReadonlyMap<string, Held>,
  call: Readonly<{
    shard: string
    path: string
    /** Every commit call's body, parsed: the first for a version names its commit. */
    commits: readonly (
      | Readonly<{ shardVersion: string; commit: string }>
      | undefined
    )[]
  }>,
): unknown {
  return VERSIONS.test(call.path)
    ? {
        slug: call.shard,
        versions: [...revisions].map(
          ([hash, recorded]: readonly [string, Held]): unknown => ({
            shardVersion: recorded.version,
            version: recorded.version,
            hash,
            commit: call.commits.find(
              (body: Readonly<{ shardVersion: string }> | undefined): boolean =>
                body?.shardVersion === recorded.version,
            )?.commit,
          }),
        ),
      }
    : undefined
}

export { takenReply, versionsRead }
