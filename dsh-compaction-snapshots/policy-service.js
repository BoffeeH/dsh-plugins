/**
 * Top-level policy service for the two snapshot settings.
 *
 * Agent presets run their plugin trees in isolated groups. Keeping the
 * persisted limits in a Host service lets every mounted compaction engine use
 * the same settings without duplicating a configuration UI per preset.
 */

import { Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

import { validateSnapshotSettings } from './snapshot-policy.js'

export class SnapshotPolicyService extends Service {
  static Config = z.object({
    maxSnapshots: z.number().step(1).min(2).default(5),
    maxSnapshotTokens: z.number().step(1).min(256).default(10000),
  })

  constructor(ctx, config = {}) {
    super(ctx, 'compactionSnapshotsPolicy')
    this.limits = Object.freeze(validateSnapshotSettings(config))
    ctx.logger?.info?.(`snapshot compaction policy ready: maxSnapshots=${this.limits.maxSnapshots}, maxSnapshotTokens=${this.limits.maxSnapshotTokens}`)
  }
}

export default SnapshotPolicyService
