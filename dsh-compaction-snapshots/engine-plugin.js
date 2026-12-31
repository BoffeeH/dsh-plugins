/**
 * Subpath entry mounted in every agent preset in place of the stock backend.
 * See `@local/dsh-compaction-snapshots/engine` in package exports.
 */

import { installRuntimeResolver } from './runtime.js'

installRuntimeResolver()

const engineModule = await import('./engine.js')

/** Snapshot-preserving basic compaction backend. */
export const SnapshotCompactionEngine = engineModule.SnapshotCompactionEngine

export default engineModule.default
