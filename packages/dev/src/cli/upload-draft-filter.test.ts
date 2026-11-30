import assert from 'node:assert/strict'
import { test } from 'node:test'

import { draftMessage } from '@wildshard/upload/sharddev/draft'

import { checkLines, runCheck } from '../sharddev/check.ts'
import { draftFilter } from './upload-steps.ts'

import type { CheckSteps, StepOutcome } from '../sharddev/check.ts'

// ONBOARDING ON3 (b): upload runs check, then prepare. Check's draft warning
// says to prepare the folder, which upload is about to do, so upload's
// check step drops that warning and its fix line. This reads check's real
// verdict lines, so a change to their shape fails here rather than letting
// the warning back into upload's output.

const TICK = 10
const STEPS_SHOWN = 5

async function pass(): Promise<StepOutcome> {
  return await Promise.resolve({ status: 'pass' })
}

async function verdict(warnings: readonly string[]): Promise<string[]> {
  const build = async (): Promise<StepOutcome> =>
    await Promise.resolve({
      status: 'pass',
      warnings: warnings.map(
        (message: string): { message: string; as: 'shardfile' } => ({
          message,
          as: 'shardfile',
        }),
      ),
    })
  const steps: CheckSteps = {
    lint: pass,
    build,
    validate: pass,
    prove: pass,
    report: pass,
  }
  let now = 0
  const result = await runCheck(
    '/p',
    (): string => '/o',
    steps,
    (): number => {
      now += TICK
      return now
    },
  )
  return checkLines(result)
}

test('drops the draft warning and its fix line, and keeps every other line', async (): Promise<void> => {
  const lines = await verdict([draftMessage('my-zone')])
  assert.match(
    lines.join('\n'),
    /unprepared draft[^\n]*\n {4}\[shardfile-draft\] fix: /u,
  )
  const kept = lines.filter(draftFilter())
  assert.doesNotMatch(kept.join('\n'), /unprepared draft|shardfile-draft/u)
  assert.deepEqual(kept, [...lines.slice(0, STEPS_SHOWN), ...lines.slice(-1)])
  assert.match(kept.at(-1) ?? '', /^check pass in /u)
})

test('keeps a warning that is not the draft, and its fix line', async (): Promise<void> => {
  const lines = await verdict(['some other warning'])
  assert.deepEqual(lines.filter(draftFilter()), lines)
})
