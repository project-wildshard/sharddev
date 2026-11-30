import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

import ts from '@typescript/typescript6'

// ONBOARDING ON3 (c): a public author saw "(anyone may upload, J540)" when
// upload asked for their email. Decision numbers (J540, D34) are ours, not
// an author's: no string or template in a published package's source may
// carry one, nor may the author's guide or skills. Comments may. The list
// below only shrinks: a new hit fails, and so does a count that fell
// without the list falling with it.

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  cwd: import.meta.dirname,
  encoding: 'utf8',
}).trim()
const CODE = /\b[JD]\d{1,4}\b/u
const SOURCE = /^packages\/[^/]+\/src\/.+\.(?:[cm]?ts|[cm]?js)$/u
const NOT_SHIPPED = /\.test\.|\.d\.[cm]?ts$|\/(?:test|e2e|ci)\//u
const SAY_IT = 'say it in words: authors never see our decision numbers'
const NONE = 0
const NEXT = 1
const SHOWN = 120
/** Left for the "fix sharddev check + mossgate template" plan (opus-clean-template), which owns the budget table. */
const ALLOWED: Readonly<Record<string, number>> = {
  'packages/sdk/src/sharddev/scene/budget.ts': 1,
}

/** A string's or a template part's text; undefined for any other node. */
function textOf(node: ts.Node): string | undefined {
  if (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  ) {
    return node.text
  }
  return undefined
}

/** Each string or template part with a decision number in `text`, as `line: text`. */
function codesIn(name: string, text: string): string[] {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const said = textOf(node)
    if (said !== undefined && CODE.test(said)) {
      const { line } = file.getLineAndCharacterOfPosition(node.getStart(file))
      found.push(`${String(line + NEXT)}: ${said.trim().slice(NONE, SHOWN)}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

/** Tracked files under `paths`, relative to the repo root. */
function tracked(...paths: readonly string[]): string[] {
  return execFileSync('git', ['ls-files', '--', ...paths], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((name: string): boolean => name !== '')
}

test('finds a decision number in a string or template, never in a comment', (): void => {
  const curly = ['$', '{cap}'].join('')
  assert.deepEqual(
    codesIn('a.ts', "// J540: uploads\nconst a = 'sign in'\n"),
    [],
  )
  assert.deepEqual(
    codesIn('a.ts', "const a = 'sign in (anyone may upload, J540)'\n"),
    ['1: sign in (anyone may upload, J540)'],
  )
  assert.deepEqual(
    codesIn('a.ts', `const a = \`over the ${curly} cap (its D34)\`\n`),
    ['1: cap (its D34)'],
  )
  assert.deepEqual(codesIn('a.ts', "const a = 'J540x, nor DJ5'\n"), [])
})

/** Each hit over its file's allowance, and each allowance its file no longer needs. */
function judge(files: readonly string[]): {
  over: string[]
  stale: string[]
} {
  const over: string[] = []
  const stale: string[] = []
  for (const name of files) {
    const hits = codesIn(name, readFileSync(path.join(ROOT, name), 'utf8'))
    const allowed = ALLOWED[name] ?? NONE
    if (hits.length > allowed) {
      over.push(...hits.map((hit: string): string => `${name}:${hit}`))
    } else if (hits.length < allowed) {
      stale.push(
        `${name} has ${String(hits.length)}, listed ${String(allowed)}`,
      )
    }
  }
  return { over, stale }
}

test('no published package says a decision number to an author', (): void => {
  const files = tracked('packages').filter(
    (name: string): boolean => SOURCE.test(name) && !NOT_SHIPPED.test(name),
  )
  assert.ok(files.length > SHOWN, `read ${String(files.length)} source files`)
  const { over, stale } = judge(files)
  assert.deepEqual(over, [], SAY_IT)
  assert.deepEqual(stale, [], 'lower ALLOWED')
})

test("the author's guide and skills, copied into every new zone, cite no decision number", (): void => {
  const docs = tracked('packages/sdk/GUIDE.md', 'packages/sdk/skills').filter(
    (name: string): boolean => name.endsWith('.md'),
  )
  assert.ok(docs.length > NEXT, `read ${String(docs.length)} docs`)
  const hits = docs.flatMap((name: string): string[] =>
    readFileSync(path.join(ROOT, name), 'utf8')
      .split('\n')
      .flatMap((line: string, at: number): string[] =>
        CODE.test(line) ? [`${name}:${String(at + NEXT)}: ${line}`] : [],
      ),
  )
  assert.deepEqual(hits, [], SAY_IT)
})
