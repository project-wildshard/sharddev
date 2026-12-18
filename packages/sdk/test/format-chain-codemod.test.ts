// oxlint-disable-next-line import/no-nodejs-modules -- Exercise a real checkout in the test's own scratch.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
// oxlint-disable-next-line import/no-nodejs-modules -- Keep the shard source in its real layout.
import { dirname, join } from 'node:path'

import { expect, test } from 'vitest'

import migrate, { pending } from '../codemods/0.12.0.mjs'
import {
  closeFixtures,
  fixtureRoot,
} from '../src/sharddev/test/ownedScratch.ts'

test('a generator that runs format steps by id is named; one that does not is left alone', () => {
  const project = fixtureRoot('format-chain-')
  const write = (path: string, text: string): void => {
    const file = join(project, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  try {
    write(
      'src/generators/skyDays.ts',
      "import { FORMAT_MIGRATIONS } from '@wildshard/format/formatMigrations';\n",
    )
    write('src/generators/plain.ts', 'export const rows = [];\n')
    write(
      'node_modules/x/index.ts',
      "import { FORMAT_MIGRATIONS } from '@wildshard/format/formatMigrations';\n",
    )
    expect(pending({ project })).toContain('src/generators/skyDays.ts')
    expect(migrate({ project })).toEqual({
      lines: [],
      manual: [expect.stringContaining('src/generators/skyDays.ts: FORMAT_MIGRATIONS is empty')],
    })
    rmSync(join(project, 'src/generators/skyDays.ts'))
    expect(pending({ project })).toBeUndefined()
  } finally {
    rmSync(project, { recursive: true, force: true })
    closeFixtures()
  }
})
