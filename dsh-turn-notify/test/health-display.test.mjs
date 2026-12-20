import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8')

/**
 * Load the real Host module helpers without DSH services: strip the ESM
 * imports/exports and the Schema-dependent Config, then expose only the health
 * helpers for assertions. This keeps the copied health formatting honest.
 */
function loadHealthHelpers() {
  let code = source
    .replace(/^import .*$/gm, '')
    .replace('export const inject', 'const inject')
    .replace(/export const Config = Schema\.object\([\s\S]*?\n\}\)/, 'const Config = {}')
    .replace('export function apply', 'function apply')
  assert.ok(!/^export /m.test(code), 'module exports must be stripped for the sandbox')
  const sandbox = {
    Buffer,
    console,
    execFile() {},
    path,
    process: { platform: 'win32', env: {} },
    promisify: (fn) => fn,
  }
  vm.createContext(sandbox)
  vm.runInContext(
    `${code}\n;globalThis.__health = { healthDisplayScore, formatHealthScore, healthSnapshotFor, formatHealthBadge, healthLevelForScore }`,
    sandbox,
  )
  return sandbox.__health
}

const health = loadHealthHelpers()

function snapshot(completedCompactions, prunedToolResults, percent, highWater) {
  return health.healthSnapshotFor(
    {
      completedCompactions,
      prunedToolResults,
      failedCompactions: 0,
      compactionShadowedTokens: 0,
      prunedTokens: 0,
    },
    percent,
    highWater,
  )
}

test('health score display uses integers and the shared 99 exception', () => {
  assert.equal(health.healthDisplayScore(99.7), 99)
  assert.equal(health.healthDisplayScore(99.4), 99)
  assert.equal(health.healthDisplayScore(99.999), 99)
  assert.equal(health.healthDisplayScore(100), 100)
  assert.equal(health.healthDisplayScore(22.173), 22)
  assert.equal(health.healthDisplayScore(0.0001), 0)
  assert.equal(health.healthDisplayScore(0.5), 1)
  assert.equal(health.formatHealthScore(99.7), '99')
  assert.equal(health.formatHealthScore(100), '100')
  assert.equal(health.formatHealthScore(Number.NaN), '—')
})

test('badges show the rounded integer, and a non-100 score never becomes 100', () => {
  assert.equal(
    health.formatHealthBadge(snapshot(3, 0, 19, { peak: 19, rounds: 3, fill: 19 })),
    '「警戒 34」',
  )
  assert.equal(
    health.formatHealthBadge(snapshot(0, 0, 30, { peak: 30, rounds: 0, fill: 30 })),
    '「健康 99」',
  )
})

test('the stage is judged from the displayed integer, not the raw fraction', () => {
  const boundary = snapshot(2, 25, 67, { peak: 71, rounds: 2, fill: 67 })
  assert.equal(boundary.level, 2)
  assert.equal(health.formatHealthBadge(boundary), '「警戒 26」')
  assert.equal(health.healthLevelForScore(26), 2)
  assert.equal(health.healthLevelForScore(25), 3)
})
