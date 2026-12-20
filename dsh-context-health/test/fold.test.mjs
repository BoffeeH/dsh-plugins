import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CONTEXT_HEALTH_FIELDS,
  CONTEXT_HEALTH_KEY,
  CONTEXT_HEALTH_STATE_VERSION,
  applyContextHealthEvent,
  contextHealthProjection,
  contextHealthStateSchema,
  contextHealthViewSchema,
  createContextHealthState,
  parseContextHealthState,
} from '../fold.js'

const ZERO = {
  completedCompactions: 0,
  failedCompactions: 0,
  prunedToolResults: 0,
  compactionShadowedTokens: 0,
  prunedTokens: 0,
  prunedRemovedTokens: 0,
  pendingPruneSeq: 0,
  pendingPruneTokens: 0,
}

/** Minimal session-event shape the fold reads: type + data (seq/time are opaque). */
function evt(type, data) {
  return { type, seq: 1, time: 1, data }
}

const toolMessage = (text) => ({
  role: 'tool',
  content: [{ type: 'text', text }],
})

const compactionEndOk = (id = 'c1') => evt('compaction/end', { compactionId: id, turn: 1 })
const compactionEndFailed = (id = 'c1', error = 'provider failed') => evt('compaction/end', { compactionId: id, turn: 1, error })
const compactionSummary = (tokens) => evt('compaction/summary', {
  compactionId: 'c1',
  shadowedRange: { start: 1, end: 2 },
  shadowedSeqs: [1, 2],
  shadowedTokenCount: tokens,
})
const compactionPrune = (seqs, tokens) => evt('compaction/prune', {
  shadowedRange: { start: 1, end: 1 },
  shadowedSeqs: seqs,
  shadowedTokenCount: tokens,
})

function fold(events, initial = contextHealthProjection.init({}, 0)) {
  return events.reduce((state, event) => contextHealthProjection.apply(state, event), initial)
}

test('projection definition: key, version, schemas, wire and init', () => {
  assert.equal(CONTEXT_HEALTH_KEY, 'contextHealth')
  assert.equal(CONTEXT_HEALTH_STATE_VERSION, 2)
  assert.equal(contextHealthProjection.key, 'contextHealth')
  assert.equal(contextHealthProjection.stateVersion, 2)
  // The runtime only calls `.parse`; the minimal schema objects are enough.
  assert.equal(typeof contextHealthStateSchema.parse, 'function')
  assert.equal(typeof contextHealthViewSchema.parse, 'function')
  assert.equal(contextHealthProjection.stateSchema, contextHealthStateSchema)
  assert.deepEqual(contextHealthProjection.init({}, 0), ZERO)
  assert.deepEqual(contextHealthProjection.init({}, 37), ZERO, 'init ignores the inherited prefix length; the drive folds the whole log')
  assert.notEqual(contextHealthProjection.init({}, 0), contextHealthProjection.init({}, 0), 'init returns a fresh object per Session')
  assert.equal(contextHealthProjection.wire.summary, false, 'excluded from Session summaries')
  const state = createContextHealthState()
  assert.equal(contextHealthProjection.wire.view(state), state, 'view returns the state reference')
  assert.deepEqual(contextHealthProjection.wire.viewSchema.parse(state), state)
  assert.deepEqual(Object.keys(state), CONTEXT_HEALTH_FIELDS)
})

test('successful compaction: compaction/end without error increments completedCompactions only', () => {
  const before = createContextHealthState()
  const after = applyContextHealthEvent(before, compactionEndOk())
  assert.deepEqual(after, { ...ZERO, completedCompactions: 1 })
  assert.notEqual(after, before)
  assert.deepEqual(before, ZERO, 'previous state is not mutated')
  assert.equal(after.failedCompactions, 0)

  // An explicitly present `error: undefined` is still a success (`=== undefined`).
  const explicitUndefined = applyContextHealthEvent(before, evt('compaction/end', { compactionId: 'c2', turn: 2, error: undefined }))
  assert.deepEqual(explicitUndefined, { ...ZERO, completedCompactions: 1 })

  // compaction/start is not a completion; only the durable end marker counts.
  const started = applyContextHealthEvent(before, evt('compaction/start', { compactionId: 'c3', turn: 3 }))
  assert.equal(started, before)
})

test('failed compaction: any error value other than undefined increments failedCompactions only', () => {
  const before = createContextHealthState()
  for (const error of ['boom', '', null, 0, false, { code: 'E' }]) {
    const after = applyContextHealthEvent(before, compactionEndFailed('c1', error))
    assert.deepEqual(after, { ...ZERO, failedCompactions: 1 }, `error=${String(error)} must be a failure`)
    assert.equal(after.completedCompactions, 0)
  }
  assert.deepEqual(before, ZERO)
})

test('compaction/summary accumulates shadowed tokens without deciding completion', () => {
  const before = createContextHealthState()
  let state = applyContextHealthEvent(before, compactionSummary(120))
  assert.deepEqual(state, { ...ZERO, compactionShadowedTokens: 120 })
  assert.equal(state.completedCompactions, 0, 'summary is not a completion')
  assert.equal(state.failedCompactions, 0)
  state = applyContextHealthEvent(state, compactionSummary(80))
  assert.deepEqual(state, { ...ZERO, compactionShadowedTokens: 200 })
  // A summary followed by an error end counts tokens but only the failure.
  const ended = applyContextHealthEvent(state, compactionEndFailed('c9', 'late failure'))
  assert.deepEqual(ended, { ...ZERO, failedCompactions: 1, compactionShadowedTokens: 200 })
  // Zero / malformed token counts are ignored without touching the reference.
  assert.equal(applyContextHealthEvent(state, compactionSummary(0)), state)
  assert.equal(applyContextHealthEvent(state, compactionSummary(-5)), state)
  assert.equal(applyContextHealthEvent(state, compactionSummary(1.5)), state)
  assert.equal(applyContextHealthEvent(state, compactionSummary('100')), state)
  assert.equal(applyContextHealthEvent(state, compactionSummary(Number.NaN)), state)
  assert.equal(applyContextHealthEvent(state, compactionSummary(Number.POSITIVE_INFINITY)), state)
})

test('compaction/prune counts each shadowed tool result and accumulates pruned tokens', () => {
  const before = createContextHealthState()
  let state = applyContextHealthEvent(before, compactionPrune([11, 12, 13], 80))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 3, prunedTokens: 80 })
  state = applyContextHealthEvent(state, compactionPrune([20], 20))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 4, prunedTokens: 100, pendingPruneSeq: 20, pendingPruneTokens: 20 })
  // Counting is by list length: duplicate seqs each count as one pruned result.
  state = applyContextHealthEvent(state, compactionPrune([30, 30], 10))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 6, prunedTokens: 110 })
  assert.equal(state.completedCompactions, 0, 'pruning does not decide compaction completion')
  assert.deepEqual(before, ZERO)

  // Empty seq list with tokens still accrues tokens; non-array seqs are ignored.
  const tokensOnly = applyContextHealthEvent(before, compactionPrune([], 45))
  assert.deepEqual(tokensOnly, { ...ZERO, prunedTokens: 45 })
  const noSeqs = applyContextHealthEvent(before, evt('compaction/prune', { shadowedSeqs: 'nope', shadowedTokenCount: 7 }))
  assert.deepEqual(noSeqs, { ...ZERO, prunedTokens: 7 })

  // Nothing countable: same reference.
  assert.equal(applyContextHealthEvent(before, compactionPrune([], 0)), before)
  assert.equal(applyContextHealthEvent(before, compactionPrune([], -1)), before)
  assert.equal(applyContextHealthEvent(before, evt('compaction/prune', { shadowedSeqs: [], shadowedTokenCount: '7' })), before)
})

test('a paired prune replacement records the tokens actually removed', () => {
  const before = createContextHealthState()
  const pruned = applyContextHealthEvent(before, evt('compaction/prune', {
    shadowedSeqs: [30],
    shadowedTokenCount: 80,
  }))
  assert.equal(pruned.pendingPruneSeq, 30)
  assert.equal(pruned.pendingPruneTokens, 80)
  assert.equal(pruned.prunedRemovedTokens, 0)

  // 40 text characters = 10 + 4 block + 4 role = 18 heuristic tokens.
  const replacement = {
    type: 'tool/result',
    seq: 99,
    time: 1,
    data: { turn: 1, step: 1, message: toolMessage('x'.repeat(40)) },
    sourceEventSeqs: [30],
  }
  const after = applyContextHealthEvent(pruned, replacement)
  assert.equal(after.prunedRemovedTokens, 62)
  assert.equal(after.pendingPruneSeq, 0)
  assert.equal(after.pendingPruneTokens, 0)
  assert.equal(after.prunedTokens, 80, 'the original shadow price is still retained for display')

  // A replacement that is not larger than the original removes zero tokens but
  // still consumes the pending pair.
  const tiny = applyContextHealthEvent(before, evt('compaction/prune', {
    shadowedSeqs: [40],
    shadowedTokenCount: 10,
  }))
  const tinyAfter = applyContextHealthEvent(tiny, {
    type: 'tool/result',
    seq: 100,
    time: 1,
    data: { turn: 1, step: 1, message: toolMessage('x'.repeat(40)) },
    sourceEventSeqs: [40],
  })
  assert.equal(tinyAfter.prunedRemovedTokens, 0)
  assert.equal(tinyAfter.pendingPruneTokens, 0)
  assert.notEqual(tinyAfter, tiny)

  // Unrelated tool results and malformed matching replacements leave the
  // pending pair untouched and never throw.
  const unrelated = { type: 'tool/result', seq: 101, time: 1, data: { message: toolMessage('x'.repeat(40)) } }
  assert.equal(applyContextHealthEvent(pruned, unrelated), pruned)
  const malformed = {
    type: 'tool/result',
    seq: 102,
    time: 1,
    data: { message: { role: 'tool', content: 'nope' } },
    sourceEventSeqs: [30],
  }
  assert.equal(applyContextHealthEvent(pruned, malformed), pruned)
})

test('irrelevant events return the exact same state reference', () => {
  let state = fold([
    compactionEndOk('c1'),
    compactionSummary(100),
    compactionPrune([1, 2], 50),
  ])
  const irrelevant = [
    evt('compaction/start', { compactionId: 'c2', turn: 2 }),
    evt('turn/start', { turn: 1 }),
    evt('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    evt('step/start', { turn: 1, step: 1 }),
    evt('user/message', { role: 'user', content: [] }),
    evt('assistant/message', { turn: 1, step: 1, message: {}, stream: [] }),
    evt('tool/result', { turn: 1, step: 1, message: {} }),
    evt('request/header', { header: {}, reason: 'initial' }),
    evt('compaction/prune', { shadowedSeqs: [], shadowedTokenCount: 0 }),
    evt('future/unknown-event', { whatever: true }),
    evt('compaction/END', { error: 'wrong case' }),
  ]
  for (const event of irrelevant) {
    assert.equal(applyContextHealthEvent(state, event), state, `event ${event.type} must keep the reference`)
  }
  // And folding an irrelevant-only log keeps the initial reference.
  const initial = createContextHealthState()
  assert.equal(fold(irrelevant, initial), initial)
})

test('malformed events never throw and never change the state', () => {
  const state = fold([compactionEndOk('c1'), compactionSummary(10), compactionPrune([1], 5)])
  const malformed = [
    undefined,
    null,
    0,
    'compaction/end',
    [],
    {},
    { type: 42, data: null },
    { type: null },
    { type: 'compaction/end' },
    { type: 'compaction/end', data: null },
    { type: 'compaction/end', data: 'oops' },
    { type: 'compaction/end', data: [] },
    { type: 'compaction/end', data: 7 },
    { type: 'compaction/summary' },
    { type: 'compaction/summary', data: null },
    { type: 'compaction/summary', data: [] },
    { type: 'compaction/summary', data: { shadowedTokenCount: {} } },
    { type: 'compaction/prune' },
    { type: 'compaction/prune', data: null },
    { type: 'compaction/prune', data: 3 },
    { type: 'compaction/prune', data: {} },
    { type: 'compaction/prune', data: { shadowedSeqs: null, shadowedTokenCount: null } },
  ]
  for (const event of malformed) {
    let result
    assert.doesNotThrow(() => { result = applyContextHealthEvent(state, event) })
    assert.equal(result, state, `malformed event ${JSON.stringify(event)} must keep the reference`)
  }
  // Event payloads may carry values that are not JSON; they are never copied.
  const withBigInt = evt('compaction/start', { note: 1n })
  assert.doesNotThrow(() => applyContextHealthEvent(state, withBigInt))
  assert.equal(applyContextHealthEvent(state, withBigInt), state)
  const big = fold([compactionSummary(10), evt('compaction/start', { note: 1n })])
  assert.doesNotThrow(() => JSON.stringify(big))
  assert.deepEqual(JSON.parse(JSON.stringify(big)), big)
})

test('state accumulates across the whole log, including an inherited prefix', () => {
  // The framework folds `init` over the entire log; a forked Session's log
  // starts with its parent's inherited prefix. Simulate both parts in order.
  const inheritedPrefix = [
    compactionEndOk('c1'),
    compactionSummary(400),
    compactionPrune([1, 2, 3], 90),
    compactionEndFailed('c2', 'timeout'),
  ]
  const childEvents = [
    compactionEndOk('c3'),
    compactionSummary(50),
    compactionPrune([4], 10),
    evt('compaction/start', { compactionId: 'c4', turn: 9 }),
    compactionEndFailed('c4', 'refused'),
  ]
  const state = fold([...inheritedPrefix, ...childEvents], contextHealthProjection.init({}, inheritedPrefix.length))
  assert.deepEqual(state, {
    completedCompactions: 2,
    failedCompactions: 2,
    prunedToolResults: 4,
    compactionShadowedTokens: 450,
    prunedTokens: 100,
    prunedRemovedTokens: 0,
    pendingPruneSeq: 4,
    pendingPruneTokens: 10,
  })
  // State is plain JSON and passes the strict schema as-is.
  assert.deepEqual(parseContextHealthState(JSON.parse(JSON.stringify(state))), state)
})

test('JSON round-trip, structured clone, and schema/view validation for a folded state', () => {
  const state = fold([
    compactionEndOk('c1'),
    compactionEndOk('c2'),
    compactionEndFailed('c3', 'boom'),
    compactionSummary(1234),
    compactionPrune([7, 8], 321),
    compactionPrune([9], 100),
  ])
  assert.deepEqual(state, {
    completedCompactions: 2,
    failedCompactions: 1,
    prunedToolResults: 3,
    compactionShadowedTokens: 1234,
    prunedTokens: 421,
    prunedRemovedTokens: 0,
    pendingPruneSeq: 9,
    pendingPruneTokens: 100,
  })

  // Plain JSON round-trip preserves the exact state.
  const roundTripped = JSON.parse(JSON.stringify(state))
  assert.deepEqual(roundTripped, state)
  assert.deepEqual(parseContextHealthState(roundTripped), state)
  assert.deepEqual(contextHealthStateSchema.parse(roundTripped), state)

  // Every field is a non-negative integer and JSON-safe.
  for (const field of CONTEXT_HEALTH_FIELDS) {
    assert.ok(Number.isSafeInteger(state[field]) && state[field] >= 0, `${field} must be a non-negative safe integer`)
  }
  assert.equal(JSON.stringify(state).includes('"undefined"'), false)

  // Structured clone (what the checkpoint cache uses) is equivalent.
  assert.deepEqual(structuredClone(state), state)

  // The wire view is the state, and its schema accepts the same shape.
  const view = contextHealthProjection.wire.view(state)
  assert.equal(view, state)
  assert.deepEqual(contextHealthViewSchema.parse(view), state)
  assert.deepEqual(contextHealthViewSchema.parse(JSON.parse(JSON.stringify(view))), state)

  // A normalized copy is returned by parse; mutating it cannot mutate the input.
  const parsed = parseContextHealthState(state)
  assert.notEqual(parsed, state)
  parsed.completedCompactions = 999
  assert.equal(state.completedCompactions, 2)
})

test('schema rejects malformed state and view values', () => {
  const valid = { ...ZERO, completedCompactions: 1, compactionShadowedTokens: 10 }
  assert.deepEqual(parseContextHealthState(valid), valid)

  const invalidValues = [
    undefined,
    null,
    [],
    'state',
    1,
    true,
    new Date(),
    new Map(),
    Object.assign(Object.create({ inherited: true }), valid),
  ]
  for (const value of invalidValues) {
    assert.throws(() => parseContextHealthState(value), TypeError, `expected TypeError for ${String(value)}`)
    assert.throws(() => contextHealthStateSchema.parse(value), TypeError)
    assert.throws(() => contextHealthViewSchema.parse(value), TypeError)
  }

  // Missing each field.
  for (const field of CONTEXT_HEALTH_FIELDS) {
    const missing = { ...valid }
    delete missing[field]
    assert.throws(() => parseContextHealthState(missing), new RegExp(field), `missing ${field}`)
  }

  // Extra fields are rejected (strict state).
  assert.throws(() => parseContextHealthState({ ...valid, extra: 0 }), /unexpected state field/)
  assert.throws(() => parseContextHealthState({ ...valid, completedCompactions2: 0 }), /unexpected state field/)

  // Each field must be a non-negative safe integer.
  const badFieldValues = [-1, 1.5, '1', null, true, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, {}, []]
  for (const field of CONTEXT_HEALTH_FIELDS) {
    for (const bad of badFieldValues) {
      assert.throws(
        () => parseContextHealthState({ ...valid, [field]: bad }),
        new RegExp(field),
        `${field} = ${String(bad)} must be rejected`,
      )
    }
  }

  // A null-prototype record is a plain JSON value and is accepted (normalized to a plain object).
  const nullProto = Object.assign(Object.create(null), valid)
  const normalized = parseContextHealthState(nullProto)
  assert.deepEqual(normalized, valid)
  assert.equal(Object.getPrototypeOf(normalized), Object.prototype)
})

test('view identity: unchanged state publishes nothing, changed state gets a new reference', () => {
  const state = fold([compactionEndOk('c1'), compactionSummary(20), compactionPrune([1], 5)])
  const view = (s) => contextHealthProjection.wire.view(s)
  assert.equal(view(state), view(state))
  const sameAfterSummary = applyContextHealthEvent(state, compactionSummary(0))
  assert.equal(sameAfterSummary, state)
  assert.equal(view(sameAfterSummary), view(state))
  const changed = applyContextHealthEvent(state, compactionEndOk('c2'))
  assert.notEqual(changed, state)
  assert.notEqual(view(changed), view(state))
  // The view value compares by Object.is exactly like the state.
  assert.ok(Object.is(view(changed), changed))
})

test('extreme counts saturate instead of producing unsafe integers', () => {
  const max = Number.MAX_SAFE_INTEGER
  const state = fold([
    compactionSummary(max),
    compactionSummary(10),
    compactionPrune([1], max),
    compactionPrune([2], 10),
  ])
  assert.equal(state.compactionShadowedTokens, max)
  assert.equal(state.prunedTokens, max)
  assert.equal(state.prunedToolResults, 2)
  // The saturated state still passes the strict schema and JSON round-trip.
  assert.doesNotThrow(() => contextHealthStateSchema.parse(state))
  assert.deepEqual(contextHealthStateSchema.parse(JSON.parse(JSON.stringify(state))), state)
  assert.deepEqual(contextHealthViewSchema.parse(contextHealthProjection.wire.view(state)), state)
})

test('failed compactions are counted but never feed the completeness counters', () => {
  const state = fold([
    compactionEndFailed('c1', 'rate limit'),
    compactionEndFailed('c2', 'context too large'),
  ])
  assert.equal(state.failedCompactions, 2)
  assert.equal(state.completedCompactions, 0)
  assert.equal(state.compactionShadowedTokens, 0)
  assert.equal(state.prunedToolResults, 0)
})
