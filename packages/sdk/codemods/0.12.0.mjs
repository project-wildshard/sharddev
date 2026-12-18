// HOST-AUDIT nuke-tail: shard-format 0.122 dropped the migration chain's steps (0.122.3 keeps one in-place repair).
// A shard repo that ran the keyed-sky steps by id from its sky generator has nothing to find; it reads its keyed
// sky's day rows through `keyedSkyDayRows` instead. The edit is a generator's own code, so this codemod names it.
/* oxlint-disable node/no-sync, import/no-nodejs-modules -- A release codemod reads a shard repo once. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

export const title = 'Stop running format migration steps by id'
export const guide = 'migrate-0-12-0'

const SKIP = new Set(['node_modules', 'out', 'dist', 'tmp', '.git'])
const CODE = /\.(?:[cm]?ts|[cm]?js)$/u
const CHAIN = /@wildshard\/(?:shard-)?format\/formatMigrations/u
const RUNS_STEPS = /FORMAT_MIGRATIONS/u

function codeFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (SKIP.has(entry.name)) return []
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return codeFiles(path)
    return CODE.test(entry.name) ? [path] : []
  })
}

function readers(project) {
  const root = resolve(project)
  return codeFiles(join(root, 'src'))
    .filter(file => {
      const text = readFileSync(file, 'utf8')
      return CHAIN.test(text) && RUNS_STEPS.test(text)
    })
    .map(file => relative(root, file))
}

export function pending({ project }) {
  const files = readers(project)
  return files.length === 0
    ? undefined
    : `${files.join(', ')} run format migration steps, and format 0.122 ships none`
}

// oxlint-disable-next-line import/no-default-export -- migrate and upgrade load release codemods by their default export.
export default function codemod({ project }) {
  return {
    lines: [],
    manual: readers(project).map(
      path =>
        `${path}: FORMAT_MIGRATIONS is empty from format 0.122. A keyed sky's world/days rows come from keyedSkyDayRows(keyedSky) in @wildshard/format/keyedSkyDays (GUIDE.md, migrate-0-12-0)`,
    ),
  }
}
