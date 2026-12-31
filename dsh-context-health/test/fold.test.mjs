import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CONTEXT_HEALTH_FIELDS,
  CONTEXT_HEALTH_KEY,
  CONTEXT_HEALTH_STATE_VERSION,
  CONTEXT_SNAPSHOTS_FIELDS,
  CONTEXT_SNAPSHOTS_KEY,
  CONTEXT_SNAPSHOTS_STATE_VERSION,
  applyContextHealthEvent,
  applyContextSnapshotsEvent,
  contextHealthProjection,
  contextHealthStateSchema,
  contextHealthViewSchema,
  contextSnapshotsProjection,
  contextSnapshotsStateSchema,
  contextSnapshotsViewSchema,
  createContextHealthState,
  createContextSnapshotsState,
  estimateMessageTokens,
  parseContextHealthState,
  parseContextSnapshotsState,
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
  pendingFoldSeq: 0,
  pendingFoldTokens: 0,
}

/** Minimal session-event shape the fold reads: type + data (seq/time are opaque). */
function evt(type, data, seq = 1) {
  return { type, seq, time: 1, data }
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
const compactionPrune = (seqs, tokens, seq = 1) => evt('compaction/prune', {
  shadowedRange: { start: 1, end: 1 },
  shadowedSeqs: seqs,
  shadowedTokenCount: tokens,
}, seq)

function fold(events, initial = contextHealthProjection.init({}, 0)) {
  return events.reduce((state, event) => contextHealthProjection.apply(state, event), initial)
}

test('projection definition: key, version, schemas, wire and init', () => {
  assert.equal(CONTEXT_HEALTH_KEY, 'contextHealth')
  assert.equal(CONTEXT_HEALTH_STATE_VERSION, 3)
  assert.equal(contextHealthProjection.key, 'contextHealth')
  assert.equal(contextHealthProjection.stateVersion, 3)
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
  let state = applyContextHealthEvent(before, compactionPrune([11, 12, 13], 80, 70))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 3, prunedTokens: 80, pendingFoldSeq: 70, pendingFoldTokens: 80 })
  state = applyContextHealthEvent(state, compactionPrune([20], 20, 71))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 4, prunedTokens: 100, pendingPruneSeq: 20, pendingPruneTokens: 20 })
  // Counting is by list length: duplicate seqs each count as one pruned result.
  state = applyContextHealthEvent(state, compactionPrune([30, 30], 10, 72))
  assert.deepEqual(state, { ...ZERO, prunedToolResults: 6, prunedTokens: 110, pendingFoldSeq: 72, pendingFoldTokens: 10 })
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

test('multi-result spine fold/checkpoint replacements price their excerpt message', () => {
  const prune = compactionPrune([30, 31, 32], 100, 500)
  const before = applyContextHealthEvent(createContextHealthState(), prune)
  assert.deepEqual(before, {
    ...ZERO,
    prunedToolResults: 3,
    prunedTokens: 100,
    pendingFoldSeq: 500,
    pendingFoldTokens: 100,
  })
  assert.equal(before.pendingPruneTokens, 0, 'a multi-result prune is not a single tool-result pair')

  const excerpt = (seq, kind, text = 'x'.repeat(40), refs = [500, 30, 31, 32]) => ({
    type: 'user/message',
    seq,
    time: 1,
    data: {
      role: 'user',
      source: { kind },
      content: [{ type: 'text', text }],
    },
    sourceEventSeqs: refs,
  })
  const folded = applyContextHealthEvent(before, excerpt(501, 'spine-fold'))
  // 40 text chars = 10 + 4 block + 4 role = 18 heuristic tokens.
  assert.equal(folded.prunedRemovedTokens, 82)
  assert.equal(folded.pendingFoldSeq, 0)
  assert.equal(folded.pendingFoldTokens, 0)
  assert.equal(folded.prunedTokens, 100, 'the original shadow price is still retained for display')

  const checkpoint = applyContextHealthEvent(before, excerpt(502, 'spine-checkpoint'))
  assert.equal(checkpoint.prunedRemovedTokens, 82)
  assert.equal(checkpoint.pendingFoldSeq, 0)

  // A normal user message, an unrelated replacement, malformed content, or a
  // missing prune-event reference must not consume the pending fold price.
  for (const rejected of [
    excerpt(503, 'user'),
    excerpt(504, 'spine-fold', 'x'.repeat(40), [30, 31, 32]),
    {
      type: 'user/message',
      seq: 505,
      data: { role: 'user', source: { kind: 'spine-fold' }, content: 'not-an-array' },
      sourceEventSeqs: [500, 30, 31, 32],
    },
    { type: 'user/message', seq: 506, data: null, sourceEventSeqs: [500] },
  ]) {
    assert.equal(applyContextHealthEvent(before, rejected), before)
  }

  // A tiny excerpt can leave no net removal but still consumes the pair.
  const tiny = applyContextHealthEvent(before, excerpt(507, 'spine-fold', 'ok'))
  assert.equal(tiny.prunedRemovedTokens, Math.max(0, 100 - (Math.ceil(2 / 4) + 4 + 4)))
  assert.equal(tiny.pendingFoldSeq, 0)
  assert.equal(tiny.pendingFoldTokens, 0)

  // A new prune supersedes any pending fold from an earlier malformed pair.
  const superseded = applyContextHealthEvent(before, compactionPrune([9], 40, 508))
  assert.equal(superseded.pendingFoldSeq, 0)
  assert.equal(superseded.pendingFoldTokens, 0)
  assert.equal(superseded.pendingPruneSeq, 9)
  assert.equal(superseded.pendingPruneTokens, 40)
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
    pendingFoldSeq: 0,
    pendingFoldTokens: 0,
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
    pendingFoldSeq: 0,
    pendingFoldTokens: 0,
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

// ---------------------------------------------------------------------------
// contextSnapshots — retained compaction checkpoints on the current surface
// ---------------------------------------------------------------------------

const checkpointData = (text) => ({
  role: 'user',
  content: [{ type: 'text', text }],
  source: { kind: 'compact-checkpoint', compactionId: 'c1' },
})

function snapshotEvent(seq, data, surfaceOp = 'append', extra = {}) {
  return { type: 'user/message', seq, time: 1, surfaceOp, data, ...extra }
}

function foldSnapshots(events, initial = contextSnapshotsProjection.init({}, 0)) {
  return events.reduce((state, event) => contextSnapshotsProjection.apply(state, event), initial)
}

test('snapshot projection definition: key, version, schema, wire and init', () => {
  assert.equal(CONTEXT_SNAPSHOTS_KEY, 'contextSnapshots')
  assert.equal(CONTEXT_SNAPSHOTS_STATE_VERSION, 1)
  assert.equal(contextSnapshotsProjection.key, 'contextSnapshots')
  assert.equal(contextSnapshotsProjection.stateVersion, 1)
  assert.equal(contextSnapshotsProjection.stateSchema, contextSnapshotsStateSchema)
  assert.equal(contextSnapshotsProjection.wire.viewSchema, contextSnapshotsViewSchema)
  assert.equal(contextSnapshotsProjection.wire.summary, false, 'excluded from Session summaries')
  assert.deepEqual(contextSnapshotsProjection.init({}, 0), { snapshots: [] })
  assert.deepEqual(contextSnapshotsProjection.init({}, 37), { snapshots: [] }, 'init ignores the inherited prefix; the drive folds the whole log')
  const a = contextSnapshotsProjection.init({}, 0)
  assert.notEqual(a, contextSnapshotsProjection.init({}, 0), 'init returns a fresh object per Session')
  const state = createContextSnapshotsState()
  assert.deepEqual(Object.keys(state), CONTEXT_SNAPSHOTS_FIELDS)
  assert.equal(contextSnapshotsProjection.wire.view(state), state, 'view returns the state reference')
  assert.deepEqual(contextSnapshotsViewSchema.parse(state), state)
  // The health unit keeps its own version and shape; snapshots are independent.
  assert.equal(CONTEXT_HEALTH_STATE_VERSION, 3)
  assert.equal('snapshots' in createContextHealthState(), false)
})

test('snapshot token price reuses the health fold heuristic and is exported', () => {
  // 40 chars → 10 + 4 block + 4 role = 18; source metadata is not priced.
  assert.equal(estimateMessageTokens(checkpointData('x'.repeat(40))), 18)
  assert.equal(estimateMessageTokens(checkpointData('')), 8)
  assert.equal(estimateMessageTokens({
    role: 'user',
    content: [{ type: 'text', text: 'x'.repeat(40) }, { type: 'text', text: 'y'.repeat(8) }],
  }), 24)
  assert.equal(estimateMessageTokens({ role: 'user', content: 'nope' }), null)
  assert.equal(estimateMessageTokens(null), null)
})

test('append: a compact-checkpoint user/message adds itself with its heuristic price', () => {
  const empty = createContextSnapshotsState()
  const first = snapshotEvent(10, checkpointData('x'.repeat(40)), 'append')
  let state = applyContextSnapshotsEvent(empty, first)
  assert.deepEqual(state, { snapshots: [{ seq: 10, tokens: 18 }] })
  assert.notEqual(state, empty)
  assert.deepEqual(empty, { snapshots: [] }, 'previous state is not mutated')

  // 8 chars → 2 + 4 + 4 = 10; snapshots accumulate in log order.
  state = applyContextSnapshotsEvent(state, snapshotEvent(20, checkpointData('y'.repeat(8)), 'append'))
  assert.deepEqual(state, { snapshots: [{ seq: 10, tokens: 18 }, { seq: 20, tokens: 10 }] })

  // Non-checkpoint appends are not snapshots and keep the same reference.
  const plain = { role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } }
  assert.equal(applyContextSnapshotsEvent(state, snapshotEvent(21, plain, 'append')), state)
  assert.equal(applyContextSnapshotsEvent(state, {
    type: 'assistant/message', seq: 22, time: 1, surfaceOp: 'append', data: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
  }), state)
  assert.equal(applyContextSnapshotsEvent(state, { type: 'compaction/end', seq: 23, time: 1, data: {} }), state)

  // A legacy checkpoint without a surface marker is treated as an append.
  const legacy = { type: 'user/message', seq: 30, time: 1, data: checkpointData('z'.repeat(12)) }
  assert.deepEqual(applyContextSnapshotsEvent(createContextSnapshotsState(), legacy), { snapshots: [{ seq: 30, tokens: 11 }] })
})

test('replace: old snapshots inside the inclusive range are removed, then a checkpoint adds itself', () => {
  const before = foldSnapshots([
    snapshotEvent(5, checkpointData('a'.repeat(4))), // 1 + 4 + 4 = 9
    snapshotEvent(10, checkpointData('b'.repeat(40))), // 18
    snapshotEvent(20, checkpointData('c'.repeat(8))), // 10
  ])
  assert.deepEqual(before.snapshots, [{ seq: 5, tokens: 9 }, { seq: 10, tokens: 18 }, { seq: 20, tokens: 10 }])

  // A new whole-span checkpoint replaces 10..20 (both ends inclusive): both old
  // snapshots disappear, seq 5 outside the range survives, and the replacement
  // joins the list at its own seq.
  const after = applyContextSnapshotsEvent(before, snapshotEvent(
    30,
    checkpointData('d'.repeat(12)),
    { op: 'replace', startSeq: 10, endSeq: 20 },
  ))
  assert.deepEqual(after, { snapshots: [{ seq: 5, tokens: 9 }, { seq: 30, tokens: 11 }] })
  assert.deepEqual(before.snapshots, [{ seq: 5, tokens: 9 }, { seq: 10, tokens: 18 }, { seq: 20, tokens: 10 }], 'old state is untouched')

  // A replacement whose range does not cover any snapshot keeps them all and
  // appends the new checkpoint.
  const disjoint = applyContextSnapshotsEvent(before, snapshotEvent(
    40,
    checkpointData('e'.repeat(4)),
    { op: 'replace', startSeq: 21, endSeq: 29 },
  ))
  assert.deepEqual(disjoint, {
    snapshots: [{ seq: 5, tokens: 9 }, { seq: 10, tokens: 18 }, { seq: 20, tokens: 10 }, { seq: 40, tokens: 9 }],
  })

  // Range boundaries are exact: [10, 10] removes only seq 10.
  const single = applyContextSnapshotsEvent(before, snapshotEvent(
    50,
    checkpointData('f'.repeat(4)),
    { op: 'replace', startSeq: 10, endSeq: 10 },
  ))
  assert.deepEqual(single.snapshots, [{ seq: 5, tokens: 9 }, { seq: 20, tokens: 10 }, { seq: 50, tokens: 9 }])
})

test('replace: a non-checkpoint replacement still removes shadowed snapshots', () => {
  const before = foldSnapshots([
    snapshotEvent(10, checkpointData('b'.repeat(40))),
    snapshotEvent(20, checkpointData('c'.repeat(8))),
  ])
  // Replacing 10..10 with an assistant message drops snapshot 10; 20 stays.
  const replaced = applyContextSnapshotsEvent(before, {
    type: 'assistant/message',
    seq: 30,
    time: 1,
    surfaceOp: { op: 'replace', startSeq: 10, endSeq: 10 },
    data: { role: 'assistant', content: [{ type: 'text', text: 'new answer' }] },
  })
  assert.deepEqual(replaced, { snapshots: [{ seq: 20, tokens: 10 }] })
  assert.notEqual(replaced, before)

  // A non-checkpoint user message replacing the remaining snapshot leaves an
  // explicit empty list (not the same reference: a real removal happened).
  const emptied = applyContextSnapshotsEvent(replaced, snapshotEvent(
    31,
    { role: 'user', content: [{ type: 'text', text: 'plain' }], source: { kind: 'user' } },
    { op: 'replace', startSeq: 20, endSeq: 20 },
  ))
  assert.deepEqual(emptied, { snapshots: [] })
  assert.notEqual(emptied, replaced)

  // A replace that shadows nothing returns the exact same state reference.
  const none = { snapshots: [{ seq: 20, tokens: 10 }] }
  assert.equal(applyContextSnapshotsEvent(none, snapshotEvent(
    32,
    { role: 'user', content: [{ type: 'text', text: 'plain' }], source: { kind: 'user' } },
    { op: 'replace', startSeq: 1, endSeq: 9 },
  )), none)
})

test('replace: sourceEventSeqs is the authoritative shadowed set when present', () => {
  const before = foldSnapshots([
    snapshotEvent(10, checkpointData('b'.repeat(40))), // 18
    snapshotEvent(20, checkpointData('c'.repeat(8))), // 10
  ])
  // DSH replaces a POSITIONAL range. A checkpoint inserted at the head of the
  // surface can have a larger seq than retained tail nodes and still sit
  // outside a later replaced range, so a numeric startSeq..endSeq filter would
  // wrongly drop it. Every real replace event cites every shadowed surface
  // node in sourceEventSeqs; snapshots not cited there are not shadowed even
  // when their seq falls inside the numeric span.
  const notShadowed = applyContextSnapshotsEvent(before, {
    type: 'assistant/message',
    seq: 30,
    time: 1,
    surfaceOp: { op: 'replace', startSeq: 8, endSeq: 25 },
    sourceEventSeqs: [8, 9, 12, 13],
    data: { role: 'assistant', content: [{ type: 'text', text: 'rewritten range' }] },
  })
  assert.deepEqual(notShadowed, before, 'numeric span alone does not shadow a non-cited snapshot')
  assert.equal(notShadowed, before, 'nothing changed, so the state reference is reused')

  // The mirror case: a snapshot cited as shadowed is removed even when a
  // numerically-ordered range would not include it. Start/end may also be out
  // of numeric order because surface order is positional, not seq order.
  const shadowed = applyContextSnapshotsEvent(before, {
    type: 'assistant/message',
    seq: 31,
    time: 1,
    surfaceOp: { op: 'replace', startSeq: 30, endSeq: 10 },
    sourceEventSeqs: [30, 15, 10, 999],
    data: { role: 'assistant', content: [{ type: 'text', text: 'rewritten range' }] },
  })
  assert.deepEqual(shadowed, { snapshots: [{ seq: 20, tokens: 10 }] }, 'only the cited snapshot 10 is shadowed')
  assert.notEqual(shadowed, before)

  // With an authoritative source list, a checkpoint replacement removes the
  // cited old snapshots and adds its own message.
  const replaced = applyContextSnapshotsEvent(before, snapshotEvent(
    32,
    checkpointData('d'.repeat(12)),
    { op: 'replace', startSeq: 9, endSeq: 12 },
    { sourceEventSeqs: [9, 10, 11, 12] },
  ))
  assert.deepEqual(replaced, { snapshots: [{ seq: 20, tokens: 10 }, { seq: 32, tokens: 11 }] })

  // A malformed or empty source list is not authoritative: the legacy numeric
  // inclusive range fallback still applies.
  for (const sourceEventSeqs of [undefined, [], ['10'], [10, -1], 'nope']) {
    const fallback = applyContextSnapshotsEvent(before, {
      type: 'assistant/message',
      seq: 33,
      time: 1,
      surfaceOp: { op: 'replace', startSeq: 10, endSeq: 20 },
      ...(sourceEventSeqs === undefined ? {} : { sourceEventSeqs }),
      data: { role: 'assistant', content: [{ type: 'text', text: 'rewritten range' }] },
    })
    assert.deepEqual(fallback, { snapshots: [] }, `sourceEventSeqs ${JSON.stringify(sourceEventSeqs)} falls back to the numeric range`)
  }
})

test('snapshots fold defensively: malformed events never throw or corrupt state', () => {
  const before = { snapshots: [{ seq: 10, tokens: 18 }] }
  const state = Object.freeze({ snapshots: Object.freeze([{ seq: 10, tokens: 18 }]) })
  for (const event of [null, 42, 'nope']) {
    assert.equal(applyContextSnapshotsEvent(state, event), state, `event ${String(event)} must be ignored`)
  }

  // Invalid surface operations are ignored whole, even when they name a range.
  for (const surfaceOp of [
    'replace',
    { op: 'replace', startSeq: '10', endSeq: 10 },
    { op: 'replace', startSeq: 10, endSeq: 10.5 },
    { op: 'replace', startSeq: 20, endSeq: 10 },
    { op: 'replace', startSeq: 10 },
    { op: 'other', startSeq: 10, endSeq: 10 },
    null,
  ]) {
    assert.equal(applyContextSnapshotsEvent(state, snapshotEvent(40, checkpointData('x'), surfaceOp)), state, `malformed surfaceOp ${JSON.stringify(surfaceOp)}`)
  }

  // A malformed checkpoint payload is not priced and does not join the list.
  for (const data of [
    null,
    {},
    { role: 'user', content: 'nope', source: { kind: 'compact-checkpoint' } },
    { role: 'user', content: [{ type: 'text', text: 5 }], source: { kind: 'compact-checkpoint' } },
  ]) {
    assert.equal(applyContextSnapshotsEvent(state, snapshotEvent(50, data, 'append')), state)
  }
  // Missing/invalid source kind and seq are not snapshots.
  assert.equal(applyContextSnapshotsEvent(state, {
    type: 'user/message', seq: 51, time: 1, surfaceOp: 'append',
    data: { role: 'user', content: [{ type: 'text', text: 'x' }] },
  }), state)
  assert.equal(applyContextSnapshotsEvent(state, {
    ...snapshotEvent(52, checkpointData('x'), 'append'),
    seq: '52',
  }), state)

  // A valid replace still removes shadowed snapshots even if the replacement
  // checkpoint payload is malformed; the removal is real, the addition is not.
  const removedOnly = applyContextSnapshotsEvent(state, snapshotEvent(
    60,
    { role: 'user', content: 'nope', source: { kind: 'compact-checkpoint' } },
    { op: 'replace', startSeq: 10, endSeq: 10 },
  ))
  assert.deepEqual(removedOnly, { snapshots: [] })
  assert.deepEqual(before, { snapshots: [{ seq: 10, tokens: 18 }] })
})

test('snapshot state: JSON round-trip, schema validation, and change identity', () => {
  const state = foldSnapshots([
    snapshotEvent(10, checkpointData('x'.repeat(40))),
    snapshotEvent(20, checkpointData('y'.repeat(8))),
  ])
  assert.deepEqual(contextSnapshotsStateSchema.parse(JSON.parse(JSON.stringify(state))), state)
  assert.deepEqual(contextSnapshotsViewSchema.parse(contextSnapshotsProjection.wire.view(state)), state)
  assert.equal(contextSnapshotsProjection.wire.view(state), state)
  assert.deepEqual(parseContextSnapshotsState({ snapshots: [] }), { snapshots: [] })
  assert.deepEqual(parseContextSnapshotsState({ snapshots: [{ seq: 0, tokens: 0 }] }), { snapshots: [{ seq: 0, tokens: 0 }] })

  for (const bad of [
    null,
    [],
    {},
    { snapshots: {} },
    { snapshots: null },
    { snapshots: [null] },
    { snapshots: ['x'] },
    { snapshots: [{ seq: 1 }] },
    { snapshots: [{ tokens: 1 }] },
    { snapshots: [{ seq: 1, tokens: 1, extra: true }] },
    { snapshots: [{ seq: -1, tokens: 1 }] },
    { snapshots: [{ seq: 1.5, tokens: 1 }] },
    { snapshots: [{ seq: 1, tokens: -1 }] },
    { snapshots: [{ seq: 1, tokens: 1.5 }] },
    { snapshots: [], extra: true },
  ]) {
    assert.throws(() => parseContextSnapshotsState(bad), TypeError, `must reject ${JSON.stringify(bad)}`)
  }

  // Unchanged state produces no work; a removal or addition produces a new view.
  const view = (s) => contextSnapshotsProjection.wire.view(s)
  assert.equal(view(state), view(state))
  assert.equal(applyContextSnapshotsEvent(state, snapshotEvent(30, {
    role: 'user',
    content: [{ type: 'text', text: 'plain' }],
    source: { kind: 'user' },
  }, 'append')), state)
  assert.equal(applyContextSnapshotsEvent(state, { type: 'turn/start', seq: 31, data: {} }), state)
  const changed = applyContextSnapshotsEvent(state, snapshotEvent(32, checkpointData('z'.repeat(4))))
  assert.notEqual(changed, state)
  assert.notEqual(view(changed), view(state))
})

test('snapshots fold the whole log, including an inherited prefix, and survive forks naturally', () => {
  const events = [
    snapshotEvent(3, checkpointData('a'.repeat(4))),
    snapshotEvent(8, checkpointData('b'.repeat(40))),
    snapshotEvent(15, checkpointData('c'.repeat(8)), { op: 'replace', startSeq: 3, endSeq: 8 }),
    snapshotEvent(22, checkpointData('d'.repeat(12))),
  ]
  const inherited = foldSnapshots(events)
  assert.deepEqual(inherited, { snapshots: [{ seq: 15, tokens: 10 }, { seq: 22, tokens: 11 }] })
  // The drive always starts from init and folds the inherited prefix; init
  // ignores the inherited event count.
  const fromInit = contextSnapshotsProjection.init({ id: 'fork' }, 2)
  assert.deepEqual(events.reduce((state, event) => contextSnapshotsProjection.apply(state, event), fromInit), inherited)
  // An old cached row at another version would be rejected by the runtime;
  // the new state itself is strict and re-foldable.
  assert.doesNotThrow(() => contextSnapshotsStateSchema.parse(inherited))
})
