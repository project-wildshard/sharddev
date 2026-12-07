#!/usr/bin/env node
// A push to main that changes the Mossgate template must ship as a new Mossgate upload, or mossgate-slot.yml goes
// red after the push: the slot uploads every template change, the slot refuses a version not above staging, and the
// API refuses a new version whose card images match the last one's (J306). Those reds ran for days (sharddev main,
// 11-30 to 12-07: 3694f475 re-stamped hero.json alone, e18b84b3 bumped without a capture). So the pre-push refuses
// a template change unless it bumps the version, carries a new hero capture and records the capture's look.
//   .githooks/pre-push runs `node src/scripts/mossgate-template-gate.mjs refs` with git's ref lines on stdin.
//   Escape hatch: ALLOW_MOSSGATE_UNSHIPPED=1 (the slot then goes red until a bump ships the change).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const TEMPLATE = 'packages/sdk/src/shards/mossgate'
const ZERO = /^0+$/u
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/u

/** @param {string} root @param {string} sha */
function showAt(root, sha) {
  return (/** @type {string} */ file) => {
    try {
      return execFileSync('git', ['show', `${sha}:${file}`], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    } catch {
      return undefined
    }
  }
}

/** @param {string | undefined} text */
function parsed(text) {
  if (text === undefined) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** @param {string} left @param {string} right @returns {number} */
function compareVersion(left, right) {
  const a = SEMVER.exec(left)?.slice(1).map(Number) ?? [0, 0, 0]
  const b = SEMVER.exec(right)?.slice(1).map(Number) ?? [0, 0, 0]
  return a.map((part, at) => part - (b[at] ?? 0)).find(value => value !== 0) ?? 0
}

/** @param {unknown} hero @returns {string} */
function cardKey(hero) {
  const card = /** @type {{ card?: Record<string, string> }} */ (hero ?? {}).card ?? {}
  return Object.keys(card)
    .sort()
    .map(name => `${name}:${card[name]}`)
    .join('\n')
}

/**
 * What a main push from `before` to `after` lacks to ship its Mossgate template change; empty when the template did
 * not move or the push carries all of it.
 * @param {string} root @param {string} before @param {string} after @returns {string[]}
 */
export function templateFailures(root, before, after) {
  const changed = execFileSync('git', ['diff', '--name-only', before, after, '--', TEMPLATE], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
  if (changed === '') return []
  const was = showAt(root, before), now = showAt(root, after)
  const failures = []
  const oldVersion = parsed(was(`${TEMPLATE}/package.json`))?.version
  const newVersion = parsed(now(`${TEMPLATE}/package.json`))?.version
  if (typeof oldVersion === 'string' && typeof newVersion === 'string' && compareVersion(newVersion, oldVersion) <= 0) {
    failures.push(
      `the Mossgate template changed but its version stays ${newVersion}: bump ${TEMPLATE}/package.json, or mossgate-slot refuses the upload`,
    )
  }
  const oldHero = parsed(was(`${TEMPLATE}/hero.json`)), newHero = parsed(now(`${TEMPLATE}/hero.json`))
  if (oldHero !== undefined && newHero !== undefined) {
    if (cardKey(newHero) === cardKey(oldHero)) {
      failures.push(
        `the Mossgate template changed but its card images did not: the API refuses a new version with the last hero (J306); serve it with \`wildshard dev ${TEMPLATE}\` and run \`wildshard hero ${TEMPLATE} --base <url>\``,
      )
    }
    if (typeof newHero.look !== 'string') {
      failures.push(
        `${TEMPLATE}/hero.json records no look: build the template once after the capture (\`wildshard build ${TEMPLATE}\`) and commit the stamp with it`,
      )
    }
  }
  return failures
}

/** The failures for each pushed main ref. @param {string} refs @param {string} root @returns {string[]} */
export function refsFailures(refs, root) {
  const failures = []
  for (const line of refs.split('\n')) {
    const [, local, remoteRef, remote] = line.trim().split(/\s+/u)
    if (remoteRef !== 'refs/heads/main' || local === undefined || remote === undefined || ZERO.test(local)) continue
    const known = !ZERO.test(remote) && showAt(root, remote)('package.json') !== undefined
    failures.push(...templateFailures(root, known ? remote : `${local}^`, local))
  }
  return failures
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename && process.argv[2] === 'refs') {
  const failures = refsFailures(readFileSync(0, 'utf8'), process.cwd())
  for (const failure of failures) console.error(`mossgate-template-gate: ${failure}`)
  if (failures.length > 0 && process.env.ALLOW_MOSSGATE_UNSHIPPED !== '1') {
    console.error('mossgate-template-gate: refused (escape hatch: ALLOW_MOSSGATE_UNSHIPPED=1)')
    process.exitCode = 1
  }
}
