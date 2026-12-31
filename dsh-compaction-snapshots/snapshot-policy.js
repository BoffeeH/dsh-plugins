/**
 * Pure snapshot-aware range policy for the fork of dsh-compaction-basic.
 *
 * A "snapshot" is a native DSH compaction checkpoint already present on the
 * active surface. New compactions summarize only original messages after the
 * retained snapshots; the native range-selection rules (system head, recent
 * verbatim tail, balanced tool-call/result boundaries) still apply.
 *
 * This module deliberately has no DSH imports so the selection policy can be
 * unit-tested with plain Node.
 */

export const DEFAULT_MAX_SNAPSHOTS = 5
export const DEFAULT_MAX_SNAPSHOT_TOKENS = 10000
/** Snapshot framing alone is about 132 fixed-heuristic tokens. */
export const MIN_SNAPSHOT_TOKENS = 256

/** Whether an event is a native DSH compaction checkpoint message. */
export function isSnapshotEvent(event) {
  return Boolean(
    event
    && event.type === 'user/message'
    && event.data
    && event.data.source
    && event.data.source.kind === 'compact-checkpoint',
  )
}

/** Event seqs of retained compaction snapshots currently visible on the surface. */
export function snapshotSeqs(session) {
  return session.surface.nodes.filter(seq => isSnapshotEvent(session.eventAt(seq)))
}

/** Number of retained snapshots currently visible on the surface. */
export function countSnapshots(session) {
  return snapshotSeqs(session).length
}

/**
 * Native-equivalent range selection, except that the returned range never
 * contains a retained snapshot. Messages after the last snapshot in the
 * candidate prefix are compacted; everything from that snapshot onward remains.
 *
 * @param {object} session - DSH session (surface, eventAt).
 * @param {object} measurement - tokenMeter measurement with aligned priced nodes.
 * @param {number} retainTokens - native verbatim recent-tail budget.
 * @param {(session: object, seq: number) => boolean} balancedBefore - native tool-pair boundary helper.
 * @returns {{start:number,end:number}|null} inclusive surface-node seqs, or null when no safe new range remains.
 */
export function selectSnapshotAwareRange(session, measurement, retainTokens, balancedBefore) {
  const pricedNodes = measurement?.nodes
  const surfaceNodes = session?.surface?.nodes
  if (!Array.isArray(pricedNodes) || !Array.isArray(surfaceNodes)) return null
  if (pricedNodes.length === 0) return null
  if (
    surfaceNodes.length !== pricedNodes.length
    || surfaceNodes.some((seq, index) => seq !== pricedNodes[index]?.seq)
  ) {
    throw new Error('compaction: token-meter surface does not match the current session surface')
  }

  const firstIdx = session.eventAt(surfaceNodes[0])?.type === 'system/message' ? 1 : 0
  let accumulated = 0
  let keepFromIdx = pricedNodes.length
  for (let index = pricedNodes.length - 1; index >= 0; index -= 1) {
    accumulated += pricedNodes[index].tokens
    keepFromIdx = index
    if (accumulated >= retainTokens) break
  }
  if (keepFromIdx <= firstIdx) return null
  while (keepFromIdx > firstIdx) {
    if (balancedBefore(session, surfaceNodes[keepFromIdx])) break
    keepFromIdx -= 1
  }
  if (keepFromIdx <= firstIdx) return null

  // Only messages after the newest snapshot inside the candidate prefix are
  // eligible. This both protects the snapshot itself and keeps its read-only
  // context out of the replaced span.
  let startIdx = firstIdx
  for (let index = firstIdx; index < keepFromIdx; index += 1) {
    if (isSnapshotEvent(session.eventAt(surfaceNodes[index]))) startIdx = index + 1
  }
  while (startIdx < keepFromIdx) {
    if (balancedBefore(session, surfaceNodes[startIdx])) break
    startIdx += 1
  }
  if (startIdx >= keepFromIdx) return null
  return {
    start: surfaceNodes[startIdx],
    end: surfaceNodes[keepFromIdx - 1],
  }
}

/**
 * Oldest adjacent pair of retained snapshots, or null. The engine calls this
 * only when a new snapshot would exceed maxSnapshots and it must consolidate
 * the oldest retained history to free one slot.
 */
export function selectOldestSnapshotPair(session) {
  const nodes = session.surface.nodes
  let firstIdx = -1
  let previousIdx = -2
  for (let index = 0; index < nodes.length; index += 1) {
    if (!isSnapshotEvent(session.eventAt(nodes[index]))) {
      firstIdx = -1
      previousIdx = -2
      continue
    }
    if (firstIdx >= 0 && index === previousIdx + 1) {
      return { start: nodes[firstIdx], end: nodes[index] }
    }
    firstIdx = index
    previousIdx = index
  }
  return null
}

/** Whether an inclusive surface seq range intersects a protected snapshot. */
export function rangeContainsSnapshot(session, start, end) {
  const nodes = session.surface.nodes
  const startIdx = nodes.indexOf(start)
  const endIdx = nodes.indexOf(end)
  if (startIdx < 0 || endIdx < startIdx) return false
  for (let index = startIdx; index <= endIdx; index += 1) {
    if (isSnapshotEvent(session.eventAt(nodes[index]))) return true
  }
  return false
}

/** Validate and normalize the two snapshot-policy settings. */
export function validateSnapshotSettings(config = {}) {
  const maxSnapshots = config.maxSnapshots === undefined ? DEFAULT_MAX_SNAPSHOTS : config.maxSnapshots
  const maxSnapshotTokens = config.maxSnapshotTokens === undefined ? DEFAULT_MAX_SNAPSHOT_TOKENS : config.maxSnapshotTokens
  if (!Number.isInteger(maxSnapshots) || maxSnapshots < 2) {
    throw new Error(`SnapshotCompactionConfig.maxSnapshots (${String(maxSnapshots)}) must be an integer >= 2`)
  }
  if (!Number.isInteger(maxSnapshotTokens) || maxSnapshotTokens < MIN_SNAPSHOT_TOKENS) {
    throw new Error(`SnapshotCompactionConfig.maxSnapshotTokens (${String(maxSnapshotTokens)}) must be an integer >= ${MIN_SNAPSHOT_TOKENS}`)
  }
  return { maxSnapshots, maxSnapshotTokens }
}
