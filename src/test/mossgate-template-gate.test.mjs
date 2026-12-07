// A main push that changes the Mossgate template must ship as a new upload: a version bump, a new hero capture and
// its recorded look (src/scripts/mossgate-template-gate.mjs; sharddev reds 3694f475 and e18b84b3, 12-07).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { TEMPLATE, refsFailures } from '../scripts/mossgate-template-gate.mjs'

const root = new URL('../../', import.meta.url).pathname
const hero = (card, look) => ({ content: 'c', card: { 'card/thumb.jpg': card }, ...(look ? { look } : {}) })

/** A repo with one commit per state; each state is { version, hero, other }. */
function repoWith(states) {
  mkdirSync(join(root, 'tmp'), { recursive: true })
  const dir = mkdtempSync(join(root, 'tmp', 'mossgate-template-gate-'))
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
    }).trim()
  git('init', '-q')
  writeFileSync(join(dir, 'package.json'), '{}\n')
  mkdirSync(join(dir, TEMPLATE), { recursive: true })
  const shas = states.map((state, at) => {
    writeFileSync(join(dir, TEMPLATE, 'package.json'), `${JSON.stringify({ version: state.version })}\n`)
    writeFileSync(join(dir, TEMPLATE, 'hero.json'), `${JSON.stringify(state.hero)}\n`)
    writeFileSync(join(dir, 'other.txt'), `${state.other ?? 'x'}\n`)
    git('add', '-A')
    git('commit', '-q', '--no-verify', '--allow-empty', '-m', `state ${at}`)
    return git('rev-parse', 'HEAD')
  })
  return { dir, shas }
}

const push = (shas, from, to) => `refs/heads/main ${shas[to]} refs/heads/main ${shas[from]}`

test('a hero re-stamp alone is refused: no bump, no new capture (3694f475)', () => {
  const { dir, shas } = repoWith([
    { version: '0.1.26', hero: hero('a', 'l1') },
    { version: '0.1.26', hero: { ...hero('a', 'l1'), content: 'restamped' } },
  ])
  try {
    const refused = refsFailures(push(shas, 0, 1), dir)
    assert.equal(refused.length, 2)
    assert.match(refused[0], /version stays 0\.1\.26/u)
    assert.match(refused[1], /card images did not/u)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a bump without a new capture is refused (e18b84b3)', () => {
  const { dir, shas } = repoWith([
    { version: '0.1.26', hero: hero('a', 'l1') },
    { version: '0.1.27', hero: { ...hero('a', 'l1'), content: 'restamped' } },
  ])
  try {
    const refused = refsFailures(push(shas, 0, 1), dir)
    assert.deepEqual(refused.length, 1)
    assert.match(refused[0], /wildshard hero/u)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a capture without its recorded look is refused, so the next build cannot dirty main (697a3606)', () => {
  const { dir, shas } = repoWith([
    { version: '0.1.26', hero: hero('a', 'l1') },
    { version: '0.1.27', hero: hero('b') },
  ])
  try {
    const refused = refsFailures(push(shas, 0, 1), dir)
    assert.equal(refused.length, 1)
    assert.match(refused[0], /records no look/u)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a bump with a new capture and its look passes; a push away from the template is not judged', () => {
  const { dir, shas } = repoWith([
    { version: '0.1.26', hero: hero('a', 'l1') },
    { version: '0.1.27', hero: hero('b', 'l2') },
    { version: '0.1.27', hero: hero('b', 'l2'), other: 'y' },
  ])
  try {
    assert.deepEqual(refsFailures(push(shas, 0, 1), dir), [])
    assert.deepEqual(refsFailures(push(shas, 1, 2), dir), [])
    // A remote tip this clone lacks: judged from the pushed commit's parent.
    assert.equal(refsFailures(`refs/heads/main ${shas[1]} refs/heads/main ${'f'.repeat(40)}`, dir).length, 0)
    // A branch push is not judged.
    assert.deepEqual(refsFailures(`refs/heads/x ${shas[1]} refs/heads/plan/x ${shas[0]}`, dir), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
