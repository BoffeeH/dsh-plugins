/**
 * Pure fold, schemas, and projection definition for the `contextHealth` unit.
 *
 * The unit counts durable compaction/pruning facts already recorded in the
 * session log:
 *   - `compaction/end`     → one completed (no `error`) or failed attempt
 *   - `compaction/summary` → tokens shadowed by a successful summary
 *   - `compaction/prune`   → pruned result/message count and original tokens
 *   - the following replacement → the tokens actually removed:
 *     a one-result prune is followed by a `tool/result`; a multi-result spine
 *     fold/checkpoint is followed by a `user/message` carrying the excerpt
 *
 * `compactionShadowedTokens` and `prunedTokens` accumulate the per-event
 * heuristic shadow price of each replacement/pruning. They are NOT net savings
 * and NOT billed tokens: the same content can be replaced or pruned repeatedly,
 * and these sums must never be subtracted from current occupancy.
 *
 * `prunedRemovedTokens` is the net heuristic-token reduction of paired prune
 * replacements: the prune event prices the old content, and the adjacent
 * replacement prices what remains. `pendingPrune*` holds a one-result prune
 * awaiting its `tool/result`; `pendingFold*` holds a multi-result spine
 * fold/checkpoint awaiting its excerpt `user/message`. Both are zero when no
 * replacement is pending. Keeping the two kinds separate prevents a single
 * tool-result prune and a batch spine fold from consuming each other's price.
 *
 * Every other event (including `compaction/start`) returns the same state
 * reference so the projection drive performs no downstream work. State is plain
 * JSON and every field is always present.
 *
 * The fold is intentionally defensive: a malformed event payload never throws.
 * A unit whose `apply` throws is stopped for that Session by the projection
 * drive, so one damaged event must not poison the counters or the Session
 * control baseline.
 *
 * The same module also defines the independent `contextSnapshots` unit. It
 * tracks which compaction checkpoints (`user/message` with
 * `data.source.kind === 'compact-checkpoint'`) are still on the current
 * surface and their fixed-heuristic token price. A surface `replace` first
 * removes every tracked snapshot whose seq falls inside the replaced range;
 * a checkpoint event then adds its own message back. This is the retained
 * snapshot occupancy shown as a subset of conversation messages — it is not a
 * compaction counter and never feeds the health score.
 */

/** Projection key; client-visible through `wire` and excluded from Session summaries. */
export const CONTEXT_HEALTH_KEY = 'contextHealth'

/** Bump when state fields or fold semantics change. */
export const CONTEXT_HEALTH_STATE_VERSION = 3

/** Fields always present in state and view, in stable order. */
export const CONTEXT_HEALTH_FIELDS = Object.freeze([
  'completedCompactions',
  'failedCompactions',
  'prunedToolResults',
  'compactionShadowedTokens',
  'prunedTokens',
  'prunedRemovedTokens',
  'pendingPruneSeq',
  'pendingPruneTokens',
  'pendingFoldSeq',
  'pendingFoldTokens',
])

/**
 * Build a fresh all-zero state.
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number, pendingFoldSeq: number, pendingFoldTokens: number }} a new state object.
 */
export function createContextHealthState() {
  return {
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
}

/** @param {unknown} value - candidate. @returns {boolean} true for `{}` or null-prototype records. */
function isPlainRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** @param {unknown} value - candidate. @returns {boolean} true for a non-negative safe integer. */
function isNonNegativeSafeInteger(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/**
 * Positive integer token delta, or 0 for any malformed, non-integer, or negative value.
 * @param {unknown} value - event token count.
 * @returns {number} additive delta.
 */
function tokenDelta(value) {
  return isNonNegativeSafeInteger(value) && value > 0 ? value : 0
}

/**
 * Saturating non-negative integer add. A real session never reaches the bound,
 * but a hostile/overflowing event must still leave a state that passes the
 * strict schema (an unsafe integer would make later view validation throw).
 * @param {unknown} base - current field value.
 * @param {number} delta - non-negative safe integer to add.
 * @returns {number} safe integer sum, clamped to `Number.MAX_SAFE_INTEGER`.
 */
function addCount(base, delta) {
  const current = isNonNegativeSafeInteger(base) ? base : 0
  const total = current + delta
  return total > Number.MAX_SAFE_INTEGER ? Number.MAX_SAFE_INTEGER : total
}

/**
 * Mirror the token meter's fixed heuristic so a prune's replacement can be
 * priced in the same units as its `shadowedTokenCount`. The fold stays
 * dependency-free; mirrors the token meter's fixed estimate module.
 *
 * @param {unknown} message - tool-result message from the replacement event.
 * @returns {number|null} heuristic tokens, or null for malformed content.
 */
export function estimateMessageTokens(message) {
  if (!isPlainRecord(message) || !Array.isArray(message.content)) return null
  const CHARS_PER_TOKEN = 4
  const BLOCK_OVERHEAD = 4
  const ROLE_OVERHEAD = 4
  try {
    if (message.role === 'system') {
      let characters = 0
      for (const block of message.content) {
        if (!isPlainRecord(block)) return null
        const text = block.type === 'text' && typeof block.text === 'string'
          ? block.text.trim()
          : JSON.stringify(block)
        if (typeof text !== 'string') return null
        if (text.length === 0) continue
        if (characters > 0) characters += 2
        characters += text.length
      }
      return characters === 0 ? 0 : Math.ceil(characters / CHARS_PER_TOKEN) + ROLE_OVERHEAD
    }
    let tokens = 0
    for (const block of message.content) {
      if (!isPlainRecord(block)) return null
      if (block.type === 'text' || block.type === 'reasoning') {
        if (typeof block.text !== 'string') return null
        tokens += Math.ceil(block.text.length / CHARS_PER_TOKEN) + BLOCK_OVERHEAD
      } else if (block.type === 'tool-call') {
        if (typeof block.name !== 'string' || typeof block.arguments !== 'string') return null
        tokens += Math.ceil(block.name.length / CHARS_PER_TOKEN)
          + Math.ceil(block.arguments.length / CHARS_PER_TOKEN)
          + BLOCK_OVERHEAD
      } else {
        let priced = block
        if (block.type === 'image' && 'offloaded' in block) {
          const { offloaded: _offloaded, ...reference } = block
          priced = reference
        }
        const json = JSON.stringify(priced)
        if (typeof json !== 'string') return null
        tokens += BLOCK_OVERHEAD + Math.ceil(json.length / CHARS_PER_TOKEN)
      }
    }
    return tokens + ROLE_OVERHEAD
  } catch (_error) {
    return null
  }
}

/**
 * Strict state/view validator. The projection runtime only calls `.parse`.
 * Rejects non-plain objects, missing fields, extra fields, arrays, and any field
 * that is not a non-negative safe integer, and always returns a normalized copy
 * containing exactly the five known fields.
 * @param {unknown} value - candidate state or wire view.
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number, pendingFoldSeq: number, pendingFoldTokens: number }} validated state copy.
 * @throws {TypeError} when `value` is not a plain JSON object with exactly the five non-negative integer fields.
 */
export function parseContextHealthState(value) {
  if (!isPlainRecord(value)) {
    throw new TypeError('contextHealth: state must be a plain JSON object')
  }
  const state = {}
  for (const field of CONTEXT_HEALTH_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) {
      throw new TypeError(`contextHealth: state.${field} is required`)
    }
    if (!isNonNegativeSafeInteger(value[field])) {
      throw new TypeError(`contextHealth: state.${field} must be a non-negative safe integer`)
    }
    state[field] = value[field]
  }
  const extras = Object.keys(value).filter((key) => !CONTEXT_HEALTH_FIELDS.includes(key))
  if (extras.length > 0) {
    throw new TypeError(`contextHealth: unexpected state field(s): ${extras.join(', ')}`)
  }
  return state
}

/** Minimal schema object: the runtime only requires `.parse`. */
export const contextHealthStateSchema = Object.freeze({ parse: parseContextHealthState })

/**
 * Minimal wire-view schema. `view` returns the state itself, so the view has the
 * same strict shape; it is validated again before leaving the Host.
 */
export const contextHealthViewSchema = Object.freeze({ parse: parseContextHealthState })

/**
 * Pure transition for one committed session event.
 *
 * @param {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number, pendingFoldSeq: number, pendingFoldTokens: number }} state - previous state; never mutated.
 * @param {unknown} event - committed session event.
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number, pendingFoldSeq: number, pendingFoldTokens: number }} next state; the exact same reference for every irrelevant or malformed event.
 */
export function applyContextHealthEvent(state, event) {
  if (event === null || typeof event !== 'object') return state
  const type = event.type

  if (type === 'compaction/end') {
    const data = event.data
    if (!isPlainRecord(data)) return state
    // Completion is decided by the durable `end` marker only: a summary event
    // is metering, not proof that the compaction succeeded.
    return data.error === undefined
      ? { ...state, completedCompactions: addCount(state.completedCompactions, 1) }
      : { ...state, failedCompactions: addCount(state.failedCompactions, 1) }
  }

  if (type === 'compaction/summary') {
    const data = event.data
    if (!isPlainRecord(data)) return state
    const tokens = tokenDelta(data.shadowedTokenCount)
    if (tokens === 0) return state
    return { ...state, compactionShadowedTokens: addCount(state.compactionShadowedTokens, tokens) }
  }

  if (type === 'compaction/prune') {
    const data = event.data
    if (!isPlainRecord(data)) return state
    // A non-array `shadowedSeqs` contributes 0 pruned results, but a valid
    // numeric `shadowedTokenCount` still accumulates its shadow price.
    const results = Array.isArray(data.shadowedSeqs) ? data.shadowedSeqs.length : 0
    const tokens = tokenDelta(data.shadowedTokenCount)
    if (results === 0 && tokens === 0) return state
    const singleSeq = results === 1 && isNonNegativeSafeInteger(data.shadowedSeqs[0])
      ? data.shadowedSeqs[0]
      : 0
    const hasSinglePair = results === 1 && tokens > 0 && singleSeq > 0
    // A multi-result prune from live-compact's spine-fold / spine-checkpoint
    // is replaced immediately afterwards by a user/message whose
    // sourceEventSeqs starts with this prune event's seq. Store that seq so
    // the following replacement can be priced against the full batch.
    const hasFoldPair = results > 1 && tokens > 0 && isNonNegativeSafeInteger(event.seq) && event.seq > 0
    return {
      ...state,
      prunedToolResults: addCount(state.prunedToolResults, results),
      prunedTokens: addCount(state.prunedTokens, tokens),
      // Pair one-result prune events with the replacement that follows them.
      // Multi-result prunes are paired separately with a spine replacement.
      pendingPruneSeq: hasSinglePair ? singleSeq : 0,
      pendingPruneTokens: hasSinglePair ? tokens : 0,
      pendingFoldSeq: hasFoldPair ? event.seq : 0,
      pendingFoldTokens: hasFoldPair ? tokens : 0,
    }
  }

  if (type === 'user/message') {
    const pendingSeq = isNonNegativeSafeInteger(state.pendingFoldSeq) ? state.pendingFoldSeq : 0
    const pendingTokens = isNonNegativeSafeInteger(state.pendingFoldTokens) ? state.pendingFoldTokens : 0
    const sources = event.sourceEventSeqs
    const sourceKind = isPlainRecord(event.data) && isPlainRecord(event.data.source)
      ? event.data.source.kind
      : undefined
    if (
      pendingSeq > 0
      && pendingTokens > 0
      && (sourceKind === 'spine-fold' || sourceKind === 'spine-checkpoint')
      && Array.isArray(sources)
      && sources.includes(pendingSeq)
      && isPlainRecord(event.data)
    ) {
      const replacementTokens = estimateMessageTokens(event.data)
      if (replacementTokens === null) return state
      const removed = Math.max(0, pendingTokens - replacementTokens)
      return {
        ...state,
        prunedRemovedTokens: addCount(state.prunedRemovedTokens, removed),
        pendingFoldSeq: 0,
        pendingFoldTokens: 0,
      }
    }
    return state
  }

  if (type === 'tool/result') {
    const pendingTokens = isNonNegativeSafeInteger(state.pendingPruneTokens)
      ? state.pendingPruneTokens
      : 0
    const pendingSeq = isNonNegativeSafeInteger(state.pendingPruneSeq)
      ? state.pendingPruneSeq
      : 0
    const sources = event.sourceEventSeqs
    if (
      pendingTokens > 0
      && Array.isArray(sources)
      && sources.includes(pendingSeq)
      && isPlainRecord(event.data)
    ) {
      const replacementTokens = estimateMessageTokens(event.data.message)
      if (replacementTokens === null) return state
      const removed = Math.max(0, pendingTokens - replacementTokens)
      return {
        ...state,
        prunedRemovedTokens: addCount(state.prunedRemovedTokens, removed),
        pendingPruneSeq: 0,
        pendingPruneTokens: 0,
      }
    }
    return state
  }

  // `compaction/start` and every unrelated event: identity reference.
  return state
}

/**
 * Projection definition registered as `contextHealth`.
 *
 * `init` always returns a fresh all-zero state: the framework folds `init` over
 * the whole log (including a fork's inherited prefix), so the counters cover
 * every compaction/pruning event in the Session, inherited ones included.
 *
 * `wire.summary: false` keeps the key out of Session summaries (the list read
 * path) while the live Session still receives it as a client-visible value;
 * `view` returns the state reference, so unchanged state publishes nothing.
 */
export const contextHealthProjection = {
  key: CONTEXT_HEALTH_KEY,
  stateVersion: CONTEXT_HEALTH_STATE_VERSION,
  stateSchema: contextHealthStateSchema,
  init: (_header, _inheritedEventCount) => createContextHealthState(),
  apply: (state, event) => applyContextHealthEvent(state, event),
  wire: {
    viewSchema: contextHealthViewSchema,
    view: (state) => state,
    summary: false,
  },
}

// ---------------------------------------------------------------------------
// contextSnapshots — current compaction snapshots retained on the surface
// ---------------------------------------------------------------------------

/** Projection key; client-visible through `wire` and excluded from Session summaries. */
export const CONTEXT_SNAPSHOTS_KEY = 'contextSnapshots'

/** Bump when state fields or fold semantics change. */
export const CONTEXT_SNAPSHOTS_STATE_VERSION = 1

/** Fields always present in state and view, in stable order. */
export const CONTEXT_SNAPSHOTS_FIELDS = Object.freeze(['snapshots'])

/**
 * Build a fresh empty snapshot state.
 * @returns {{ snapshots: Array<{ seq: number, tokens: number }> }} a new state object.
 */
export function createContextSnapshotsState() {
  return { snapshots: [] }
}

/**
 * Strict state/view validator for `contextSnapshots`. Rejects non-plain
 * objects, missing/extra fields, non-array snapshots, and snapshot entries
 * that are not exactly `{ seq, tokens }` with non-negative safe integers.
 * Always returns a normalized copy.
 * @param {unknown} value - candidate state or wire view.
 * @returns {{ snapshots: Array<{ seq: number, tokens: number }> }} validated state copy.
 * @throws {TypeError} for any shape outside the exact snapshot state.
 */
export function parseContextSnapshotsState(value) {
  if (!isPlainRecord(value)) {
    throw new TypeError('contextSnapshots: state must be a plain JSON object')
  }
  const keys = Object.keys(value)
  if (keys.length !== 1 || keys[0] !== 'snapshots' || !Array.isArray(value.snapshots)) {
    throw new TypeError('contextSnapshots: state must contain exactly a snapshots array')
  }
  const snapshots = value.snapshots.map((entry, index) => {
    if (!isPlainRecord(entry)) {
      throw new TypeError(`contextSnapshots: snapshots[${index}] must be a plain JSON object`)
    }
    const entryKeys = Object.keys(entry)
    if (
      entryKeys.length !== 2
      || !Object.prototype.hasOwnProperty.call(entry, 'seq')
      || !Object.prototype.hasOwnProperty.call(entry, 'tokens')
    ) {
      throw new TypeError(`contextSnapshots: snapshots[${index}] must contain exactly seq and tokens`)
    }
    if (!isNonNegativeSafeInteger(entry.seq)) {
      throw new TypeError(`contextSnapshots: snapshots[${index}].seq must be a non-negative safe integer`)
    }
    if (!isNonNegativeSafeInteger(entry.tokens)) {
      throw new TypeError(`contextSnapshots: snapshots[${index}].tokens must be a non-negative safe integer`)
    }
    return { seq: entry.seq, tokens: entry.tokens }
  })
  return { snapshots }
}

/** Minimal state schema object: the runtime only requires `.parse`. */
export const contextSnapshotsStateSchema = Object.freeze({ parse: parseContextSnapshotsState })

/** Minimal wire-view schema; the view is the state itself. */
export const contextSnapshotsViewSchema = Object.freeze({ parse: parseContextSnapshotsState })

/**
 * Pure transition for one committed session event.
 *
 * Every event is first placed on the surface. A `replace` removes the tracked
 * snapshots that were actually shadowed, whether or not the replacement
 * itself is a checkpoint; an `append` removes nothing. DSH replaces a
 * POSITIONAL range, so `startSeq..endSeq` is not a numeric filter: a
 * checkpoint inserted earlier at the head of the surface can have a larger
 * seq than retained tail nodes while sitting outside a later replaced range.
 * Every real replace event must cite every shadowed surface node in
 * `sourceEventSeqs` (validated by dsh-session), so that set decides which
 * snapshots are shadowed; legacy/synthetic events without it fall back to the
 * inclusive numeric range.
 * A `user/message` carrying `data.source.kind === 'compact-checkpoint'` then
 * adds itself with the same fixed heuristic as the health fold (4 chars per
 * token, 4 per block, 4 for the role). Non-checkpoint appends and events off
 * the surface return the same state reference; malformed events never throw.
 *
 * @param {{ snapshots: Array<{ seq: number, tokens: number }> }} state - previous state; never mutated.
 * @param {unknown} event - committed session event.
 * @returns {{ snapshots: Array<{ seq: number, tokens: number }> }} next state; the same reference when nothing changed.
 */
export function applyContextSnapshotsEvent(state, event) {
  if (event === null || typeof event !== 'object') return state
  const current = isPlainRecord(state) && Array.isArray(state.snapshots) ? state.snapshots : []
  const surfaceOp = event.surfaceOp
  let kept = current
  let removed = false

  if (surfaceOp === 'append' || surfaceOp === undefined) {
    // Surface append (or a legacy event with no surface marker): nothing is
    // shadowed, so a following checkpoint simply joins the list.
  } else if (
    isPlainRecord(surfaceOp)
    && surfaceOp.op === 'replace'
    && isNonNegativeSafeInteger(surfaceOp.startSeq)
    && isNonNegativeSafeInteger(surfaceOp.endSeq)
  ) {
    // Real replace events always cite every shadowed surface node in
    // `sourceEventSeqs`; this is the authoritative shadowed set and does not
    // assume the numeric order matches positional surface order. Without that
    // citation (legacy/synthetic events) use the inclusive numeric range.
    const sources = event.sourceEventSeqs
    const authoritative = Array.isArray(sources)
      && sources.length > 0
      && sources.every((seq) => isNonNegativeSafeInteger(seq))
    if (!authoritative && surfaceOp.startSeq > surfaceOp.endSeq) return state
    const shadowed = authoritative ? new Set(sources) : null
    kept = current.filter((snapshot) => {
      const covered = isPlainRecord(snapshot)
        && isNonNegativeSafeInteger(snapshot.seq)
        && (shadowed !== null
          ? shadowed.has(snapshot.seq)
          : snapshot.seq >= surfaceOp.startSeq && snapshot.seq <= surfaceOp.endSeq)
      if (covered) removed = true
      return !covered
    })
  } else {
    // A malformed surface operation cannot be placed safely: ignore it.
    return state
  }

  const isCheckpoint = event.type === 'user/message'
    && isPlainRecord(event.data)
    && isPlainRecord(event.data.source)
    && event.data.source.kind === 'compact-checkpoint'
  let next = kept
  let added = false
  if (isCheckpoint && isNonNegativeSafeInteger(event.seq)) {
    const tokens = estimateMessageTokens(event.data)
    if (tokens !== null) {
      // A seq is unique in a log; drop a duplicate defensively before adding.
      const withoutSame = kept.filter((snapshot) => !(isPlainRecord(snapshot) && snapshot.seq === event.seq))
      next = [...withoutSame, { seq: event.seq, tokens }]
      added = true
    }
  }

  if (!removed && !added) return state
  return { snapshots: next }
}

/**
 * Projection definition registered as `contextSnapshots`.
 *
 * `init` returns a fresh empty state; the framework folds the whole log
 * (including a fork's inherited prefix), so inherited retained checkpoints
 * and later replacements are reflected naturally. `wire.summary: false` keeps
 * the key out of Session summaries while the live Session receives the full
 * client-visible state.
 */
export const contextSnapshotsProjection = {
  key: CONTEXT_SNAPSHOTS_KEY,
  stateVersion: CONTEXT_SNAPSHOTS_STATE_VERSION,
  stateSchema: contextSnapshotsStateSchema,
  init: (_header, _inheritedEventCount) => createContextSnapshotsState(),
  apply: (state, event) => applyContextSnapshotsEvent(state, event),
  wire: {
    viewSchema: contextSnapshotsViewSchema,
    view: (state) => state,
    summary: false,
  },
}
