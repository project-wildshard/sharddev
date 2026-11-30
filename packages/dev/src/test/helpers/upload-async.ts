// oxlint-disable typescript/prefer-readonly-parameter-types -- the HTTP double advances a scripted verdict sequence
import type { IncomingMessage, ServerResponse } from 'node:http'

import { object, parse, string } from 'valibot'

import { sendJson } from './http-double.ts'

import type { Reply } from './upload-commit.ts'
import type { UploadState } from '@wildshard/upload/cli/upload/wire.ts'

interface AsyncUploads {
  enabled: boolean
  sequence: UploadState[]
  report: unknown
  replyId?: string
  readonly uploads: Map<string, string>
  readonly reads: IncomingMessage[]
}
const Hash = object({ hash: string() })
const FIRST = 0
const BAD_REQUEST = 400
const ID_LENGTH = 12

function newAsyncUploads(): AsyncUploads {
  return {
    enabled: false,
    sequence: ['live'],
    report: { failures: [{ reason: 'portal walk failed' }] },
    uploads: new Map(),
    reads: [],
  }
}

function acceptedAsync(state: AsyncUploads, reply: Reply): Reply {
  if (!state.enabled || reply.status >= BAD_REQUEST) {
    return reply
  }
  const { hash } = parse(Hash, reply.body)
  const uploadId = `upload-${hash.slice(FIRST, ID_LENGTH)}`
  state.uploads.set(uploadId, hash)
  return {
    status: 202,
    body: {
      ...(typeof reply.body === 'object' ? reply.body : {}),
      uploadId,
      status: 'cooking',
    },
  }
}

function answerStatus(
  state: AsyncUploads,
  exchange: Readonly<{ response: ServerResponse }>,
  identity: Readonly<{
    id: string
    hash: string | undefined
    authorized: boolean
    summary: boolean
  }>,
): void {
  const { id, hash, authorized, summary } = identity
  if (!authorized && !summary) {
    sendJson(exchange.response, 401, { error: 'no account key' })
  } else if (hash === undefined) {
    sendJson(exchange.response, 404, { error: 'no such upload' })
  } else {
    const status = state.sequence.shift() ?? 'live'
    const verdict = { uploadId: state.replyId ?? id, status }
    sendJson(
      exchange.response,
      200,
      summary
        ? verdict
        : {
            ...verdict,
            hash,
            createdAt: 1,
            updatedAt: 2,
            ...(status === 'refused' ? { report: state.report } : {}),
            ...(status === 'live'
              ? {
                  build: 'test-build',
                  placement: {
                    placed: true,
                    cell: [0, 3],
                    channels: ['preview', 'staging'],
                  },
                }
              : {}),
          },
    )
  }
}

const STATUS_ROUTE =
  /^\/api\/shardfiles\/uploads\/(?<id>[^/]+)(?<summary>\/status)?$/u

function answerAsync(
  state: AsyncUploads,
  exchange: Readonly<{ request: IncomingMessage; response: ServerResponse }>,
  authorized: (header: string) => boolean,
): boolean {
  const route = STATUS_ROUTE.exec(exchange.request.url ?? '')?.groups
  const named = route?.['id']
  if (
    !state.enabled ||
    exchange.request.method !== 'GET' ||
    named === undefined
  ) {
    return false
  }
  state.reads.push(exchange.request)
  const id = decodeURIComponent(named)
  answerStatus(state, exchange, {
    id,
    hash: state.uploads.get(id),
    authorized: authorized(exchange.request.headers.authorization ?? ''),
    summary: route?.['summary'] !== undefined,
  })
  return true
}

export { type AsyncUploads, acceptedAsync, answerAsync, newAsyncUploads }
