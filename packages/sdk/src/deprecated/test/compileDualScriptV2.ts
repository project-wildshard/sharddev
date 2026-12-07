// SHARD-COMPAT ST19b: @wildshard/sdk/test/compileDualScriptV2 is a deprecated alias of @wildshard/sdk/compileScript since 0.9.22.
// It goes once src/scripts/sdk-exports.mjs usage finds no shard repo importing it.
import { warnDeprecatedExport } from '../../../src/sharddev/deprecation.ts'

warnDeprecatedExport(
  '@wildshard/sdk/test/compileDualScriptV2',
  '@wildshard/sdk/compileScript',
  '0.9.22',
)
export * from '../../../src/sharddev/bake/compileScript.ts'
