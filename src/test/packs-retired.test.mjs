// meta RETIRE-PACKS-BUCKET RP1 (J555): the wildshard-packs bucket and its address retire. Every tracked file that
// still names them is on packs-retired.allow.json (next to this file) with its line count, and the list only
// shrinks: a new file or a higher count fails, and a file whose count fell must be lowered (or dropped) in the list
// in the same commit. project/ (history) and docs/tasks/asks/ (Jake's words as asked) are not read.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: HERE, encoding: 'utf8' }).trim()
const LIST = join(HERE, 'packs-retired.allow.json')
const NAMES = ['wildshard' + '-packs', 'packs\\.wildshard\\.io', 'R2_' + 'PACKS', 'R2_BUCKET_' + 'PACKS']
const SKIP = ['project/', 'docs/tasks/asks/', relative(ROOT, LIST), relative(ROOT, fileURLToPath(import.meta.url))]

function packsHits(root) {
  let out = ''
  try {
    out = execFileSync('git', ['grep', '-c', '-I', '-E', NAMES.join('|'), '--', '.', ...SKIP.map((path) => `:(exclude)${path}`)], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
  } catch (error) {
    if (error.status === 1) return {}
    throw error
  }
  const hits = {}
  for (const line of out.split('\n').filter(Boolean)) {
    const at = line.lastIndexOf(':')
    hits[line.slice(0, at)] = Number(line.slice(at + 1))
  }
  return hits
}

function judgePacks(hits, allowed) {
  const added = Object.entries(hits).filter(([path, count]) => count > (allowed[path] ?? 0)).map(([path, count]) => `${path} (${count}, allowed ${allowed[path] ?? 0})`)
  const stale = Object.entries(allowed).filter(([path, count]) => (hits[path] ?? 0) < count).map(([path, count]) => `${path} (${hits[path] ?? 0}, listed ${count})`)
  return { added, stale }
}

test('packs guard: a new file or a higher count fails, and so does a stale list entry', () => {
  assert.deepEqual(judgePacks({ 'a.ts': 1 }, { 'a.ts': 1 }), { added: [], stale: [] })
  assert.deepEqual(judgePacks({ 'a.ts': 2, 'b.ts': 1 }, { 'a.ts': 1 }).added, ['a.ts (2, allowed 1)', 'b.ts (1, allowed 0)'])
  assert.deepEqual(judgePacks({}, { 'a.ts': 1 }).stale, ['a.ts (0, listed 1)'])
})

test('packs guard: every tracked file that names the retired bucket is on the list, at its count', () => {
  const allowed = JSON.parse(readFileSync(LIST, 'utf8'))
  const { added, stale } = judgePacks(packsHits(ROOT), allowed)
  assert.deepEqual(added, [], 'new reference to the retired packs bucket: point it at cooked.wildshard.io (wildshard-cooked)')
  assert.deepEqual(stale, [], 'lower or drop these in packs-retired.allow.json: the list only shrinks')
})
