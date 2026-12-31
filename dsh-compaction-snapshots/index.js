/**
 * @local/dsh-compaction-snapshots — Host settings/policy entry.
 *
 * This top-level instance owns the two profile settings and exposes them as
 * `ctx.compactionSnapshotsPolicy`. The actual compaction engines live inside
 * each agent preset at the `@local/dsh-compaction-snapshots/engine` subpath.
 */

import { installRuntimeResolver } from './runtime.js'

installRuntimeResolver()

const policyModule = await import('./policy-service.js')

/** Profile-wide snapshot limits read by every per-preset compaction engine. */
export const SnapshotPolicyService = policyModule.SnapshotPolicyService

export default policyModule.default
