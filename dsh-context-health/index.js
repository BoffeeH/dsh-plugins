/**
 * @local/dsh-context-health — Host half.
 *
 * Registers the pure `contextHealth` session projection and declares the one
 * persisted preference (`showPercent`), which the Client edits through the
 * plugin's configuration page. The projection registration is an effect on
 * this plugin's own fiber, so unloading the plugin releases the unit
 * automatically; this module subscribes to nothing, emits nothing, and reads
 * no external state. The fold and the projection definition live in `./fold.js`
 * and import no DSH package.
 */
import Schema from '@deepseek-ai/schemastery'
import { contextHealthProjection } from './fold.js'

export const inject = ['sessionProjections']

export const Config = Schema.object({
  showPercent: Schema.boolean().default(false).volatile(),
})

export async function apply(ctx) {
  await ctx.sessionProjections.register(contextHealthProjection)
}
