/**
 * Pure fold, schemas, and projection definition for the `contextHealth` unit.
 *
 * The unit counts durable compaction/pruning facts already recorded in the
 * session log:
 *   - `compaction/end`     → one completed (no `error`) or failed attempt
 *   - `compaction/summary` → tokens shadowed by a successful summary
 *   - `compaction/prune`   → pruned tool-result count and tokens
 *   - the following `tool/result` replacement → the tokens actually removed
 *     from that tool result (original price minus replacement price)
 *
 * `compactionShadowedTokens` and `prunedTokens` accumulate the per-event
 * heuristic shadow price of each replacement/pruning. They are NOT net savings
 * and NOT billed tokens: the same content can be replaced or pruned repeatedly,
 * and these sums must never be subtracted from current occupancy.
 *
 * `prunedRemovedTokens` is the net heuristic-token reduction of paired prune
 * replacements: the prune event prices the old tool result, and the adjacent
 * replacement prices what remains. The two pending fields hold that small
 * between-events pairing state; they are zero when no prune is awaiting its
 * replacement.
 *
 * Every other event (including `compaction/start`) returns the same state
 * reference so the projection drive performs no downstream work. State is plain
 * JSON and every field is always present.
 *
 * The fold is intentionally defensive: a malformed event payload never throws.
 * A unit whose `apply` throws is stopped for that Session by the projection
 * drive, so one damaged event must not poison the counters or the Session
 * control baseline.
 */

/** Projection key; client-visible through `wire` and excluded from Session summaries. */
export const CONTEXT_HEALTH_KEY = 'contextHealth'

/** Bump when state fields or fold semantics change. */
export const CONTEXT_HEALTH_STATE_VERSION = 2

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
])

/**
 * Build a fresh all-zero state.
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number }} a new state object.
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
function estimateMessageTokens(message) {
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
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number }} validated state copy.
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
 * @param {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number }} state - previous state; never mutated.
 * @param {unknown} event - committed session event.
 * @returns {{ completedCompactions: number, failedCompactions: number, prunedToolResults: number, compactionShadowedTokens: number, prunedTokens: number, prunedRemovedTokens: number, pendingPruneSeq: number, pendingPruneTokens: number }} next state; the exact same reference for every irrelevant or malformed event.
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
    return {
      ...state,
      prunedToolResults: addCount(state.prunedToolResults, results),
      prunedTokens: addCount(state.prunedTokens, tokens),
      // Pair one-result prune events with the replacement that follows them.
      // A multi-result prune has no per-result price to subtract, so its net
      // removal stays uncounted (the current pruner always emits one result).
      pendingPruneSeq: results === 1 && tokens > 0 ? singleSeq : 0,
      pendingPruneTokens: results === 1 && tokens > 0 ? tokens : 0,
    }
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
