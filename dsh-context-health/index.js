/**
 * @local/dsh-context-health — Host half.
 *
 * Registers the pure `contextHealth` and `contextSnapshots` session
 * projections and declares the two persisted preferences (`showPercent` and
 * `hideBuiltinContextMeter`), which
 * the Client edits through the plugin's configuration page. The projection
 * registration is an effect on
 * this plugin's own fiber, so unloading the plugin releases the unit
 * automatically; this module subscribes to nothing, emits nothing, and reads
 * no external state. The fold and the projection definition live in `./fold.js`
 * and import no DSH package.
 */
import Schema from '@deepseek-ai/schemastery'
import { contextHealthProjection, contextSnapshotsProjection } from './fold.js'

export const inject = ['sessionProjections']

export const Config = Schema.object({
  showPercent: Schema.boolean().default(false).volatile(),
  // On by default: the health pill already shows occupancy, so the official
  // ContextMeter ring below the composer would otherwise duplicate it.
  hideBuiltinContextMeter: Schema.boolean().default(true).volatile(),
})

export async function apply(ctx) {
  await ctx.sessionProjections.register(contextHealthProjection)
  await ctx.sessionProjections.register(contextSnapshotsProjection)
}
