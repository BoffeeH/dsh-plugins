import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_MAX_SNAPSHOTS,
  DEFAULT_MAX_SNAPSHOT_TOKENS,
  countSnapshots,
  isSnapshotEvent,
  rangeContainsSnapshot,
  selectOldestSnapshotPair,
  selectSnapshotAwareRange,
  snapshotSeqs,
  validateSnapshotSettings,
} from '../snapshot-policy.js'

const sys = seq => ({ type: 'system/message', seq, data: {} })
const user = seq => ({ type: 'user/message', seq, data: { role: 'user', source: { kind: 'user' }, content: [] } })
const assistant = seq => ({ type: 'assistant/message', seq, data: {} })
const snap = seq => ({ type: 'user/message', seq, data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } })

function sessionOf(events) {
  const bySeq = new Map(events.map(event => [event.seq, event]))
  return {
    surface: { nodes: events.map(event => event.seq) },
    eventAt(seq) { return bySeq.get(seq) },
  }
}

function measurement(events, tokens = 10) {
  return { nodes: events.map(event => ({ seq: event.seq, tokens, heuristicTokens: tokens })) }
}

const balanced = () => true

test('snapshot identity and ordering helpers', () => {
  const events = [sys(1), snap(2), user(3), snap(4), snap(5), assistant(6)]
  const session = sessionOf(events)
  assert.equal(isSnapshotEvent(events[1]), true)
  assert.equal(isSnapshotEvent(events[2]), false)
  assert.equal(isSnapshotEvent(null), false)
  assert.deepEqual(snapshotSeqs(session), [2, 4, 5])
  assert.equal(countSnapshots(session), 3)
  assert.deepEqual(selectOldestSnapshotPair(session), { start: 4, end: 5 })
  assert.equal(rangeContainsSnapshot(session, 3, 3), false)
  assert.equal(rangeContainsSnapshot(session, 2, 3), true)
  assert.equal(rangeContainsSnapshot(session, 4, 6), true)
  assert.equal(rangeContainsSnapshot(session, 6, 6), false)
})

test('no snapshots: range matches native oldest-span plus retained tail selection', () => {
  const events = [sys(1), user(2), assistant(3), user(4), assistant(5)]
  const session = sessionOf(events)
  assert.deepEqual(selectSnapshotAwareRange(session, measurement(events), 20, balanced), { start: 2, end: 3 })
})

test('leading snapshot is never inside the range and the recent tail is still retained', () => {
  const events = [sys(1), snap(2), user(3), assistant(4), user(5), assistant(6)]
  const session = sessionOf(events)
  assert.deepEqual(selectSnapshotAwareRange(session, measurement(events), 20, balanced), { start: 3, end: 4 })
})

test('a snapshot in the middle is protected; only messages after the latest candidate snapshot are eligible', () => {
  const events = [sys(1), user(2), assistant(3), snap(4), user(5), assistant(6), user(7), assistant(8)]
  const session = sessionOf(events)
  // Retain the last two messages (7,8); candidate prefix ends at 6. The
  // newest snapshot in that prefix is seq 4, so only seq 5..6 are eligible.
  assert.deepEqual(selectSnapshotAwareRange(session, measurement(events), 20, balanced), { start: 5, end: 6 })
})

test('snapshots in the retained tail do not force compaction and only-snapshots yields null', () => {
  const tail = [sys(1), user(2), assistant(3), user(4), snap(5)]
  assert.deepEqual(selectSnapshotAwareRange(sessionOf(tail), measurement(tail), 20, balanced), { start: 2, end: 3 })

  const onlySnaps = [sys(1), snap(2), snap(3)]
  assert.equal(selectSnapshotAwareRange(sessionOf(onlySnaps), measurement(onlySnaps), 0, balanced), null)
})

test('a snapshot immediately before the balanced keep boundary leaves no eligible range', () => {
  const events = [sys(1), snap(2), user(3), assistant(4)]
  const session = sessionOf(events)
  // Keep seq 4 (10) and seq 3 (20 cumulative), so end is seq 2 (a snapshot).
  assert.equal(selectSnapshotAwareRange(session, measurement(events), 20, balanced), null)
})

test('native boundary backtracking and range validation are preserved', () => {
  const events = [sys(1), user(2), assistant(3), user(4), assistant(5)]
  const session = sessionOf(events)
  // Keep idx 4 first; not balanced -> keep idx 3 -> end idx 2.
  const balancedBefore = (_session, seq) => seq !== 5
  assert.deepEqual(selectSnapshotAwareRange(session, measurement(events), 10, balancedBefore), { start: 2, end: 3 })
  assert.throws(
    () => selectSnapshotAwareRange(session, { nodes: [{ seq: 1, tokens: 10 }] }, 0, balanced),
    /token-meter surface does not match/,
  )
  assert.equal(selectSnapshotAwareRange(session, { nodes: [] }, 0, balanced), null)
})

test('oldest adjacent pair resets across non-snapshot messages', () => {
  assert.deepEqual(selectOldestSnapshotPair(sessionOf([sys(1), snap(2), user(3), snap(4), snap(5)])), { start: 4, end: 5 })
  assert.equal(selectOldestSnapshotPair(sessionOf([sys(1), snap(2), user(3), snap(4)])), null)
  assert.equal(selectOldestSnapshotPair(sessionOf([sys(1)])), null)
})

test('snapshot settings defaults and integer validation', () => {
  assert.deepEqual(validateSnapshotSettings({}), {
    maxSnapshots: DEFAULT_MAX_SNAPSHOTS,
    maxSnapshotTokens: DEFAULT_MAX_SNAPSHOT_TOKENS,
  })
  assert.deepEqual(validateSnapshotSettings({ maxSnapshots: 2, maxSnapshotTokens: 256 }), { maxSnapshots: 2, maxSnapshotTokens: 256 })
  for (const maxSnapshots of [1, 0, -1, 2.5, '5', null]) {
    assert.throws(() => validateSnapshotSettings({ maxSnapshots }), /maxSnapshots/)
  }
  for (const maxSnapshotTokens of [0, -1, 1, 255, 1.5, '10000', null]) {
    assert.throws(() => validateSnapshotSettings({ maxSnapshotTokens }), /maxSnapshotTokens/)
  }
})
