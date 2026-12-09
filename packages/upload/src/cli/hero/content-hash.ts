import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

// The hash a hero stamp records (stamp.ts): every content file's folder-relative path and bytes.

// Not what a hero shows: generated, ignored, test or prose files, and at the
// top only out/ (build), static/ (A7), scripts/ and test/ (lean tooling, D31).
const SKIPPED_DIRECTORIES = new Set(
  '.cache .git .worktrees dist node_modules out public scripts static test tmp'.split(
    ' ',
  ),
)
const SKIPPED_SUFFIXES = '.generated.ts .test.ts .test.mjs .md .DS_Store'.split(
  ' ',
)
async function contentFiles(
  directory: string,
  skip: ReadonlySet<string>,
  top = true,
): Promise<readonly string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(
      async (
        entry: Readonly<{
          name: string
          isDirectory: () => boolean
          isFile: () => boolean
        }>,
      ): Promise<readonly string[]> => {
        const file = path.join(directory, entry.name)
        if (entry.isDirectory()) {
          return top && SKIPPED_DIRECTORIES.has(entry.name)
            ? []
            : await contentFiles(file, skip, false)
        }
        const ignored =
          !entry.isFile() ||
          skip.has(file) ||
          SKIPPED_SUFFIXES.some((suffix: string): boolean =>
            entry.name.endsWith(suffix),
          )
        return ignored ? [] : [file]
      },
    ),
  )
  return nested.flat()
}

/** One hash over every content file under `root` but `skip`: its folder-relative path and bytes. */
async function folderContentHash(
  root: string,
  skip: ReadonlySet<string>,
): Promise<string> {
  const found = await contentFiles(root, skip)
  const rows = await Promise.all(
    found.map(async (file: string): Promise<string> => {
      const relative = path.relative(root, file).split(path.sep).join('/')
      const bytes = createHash('sha256')
        .update(await readFile(file))
        .digest('hex')
      return `${relative}\0${bytes}\n`
    }),
  )
  return createHash('sha256').update(rows.toSorted().join('')).digest('hex')
}

export { folderContentHash }
