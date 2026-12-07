// SHARD-COMPAT ST19b: @wildshard/sdk/commons/practiceCourse is a deprecated alias of @wildshard/sdk/commons/courseProgram since 0.9.22.
// It goes once src/scripts/sdk-exports.mjs usage finds no shard repo importing it.
import { warnDeprecatedExport } from '../../../src/sharddev/deprecation.ts'

warnDeprecatedExport(
  '@wildshard/sdk/commons/practiceCourse',
  '@wildshard/sdk/commons/courseProgram',
  '0.9.22',
)
export * from '../../../src/commons/courseProgram.ts'
