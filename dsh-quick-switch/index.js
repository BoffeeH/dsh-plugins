/**
 * Quick switch — Host half.
 *
 * All behaviour lives in the browser half (`client.js`): the five shortcut
 * commands, their focus/navigation work, and the settings form on the Plugins
 * page. This Host row contributes the two live (volatile) settings, so edits
 * made in the form apply immediately without restarting the plugin.
 */
import Schema from '@deepseek-ai/schemastery'

export const name = 'quick-switch'

export const Config = Schema.object({
  cycle: Schema.boolean()
    .default(false)
    .description('Wrap around from the first item to the last and back when switching chats or workspaces.')
    .volatile(),
  boundaryNotice: Schema.boolean()
    .default(true)
    .description('Show a brief notice when wrapping is off and navigation stops at the first or last item.')
    .volatile(),
})

/** Host registration; the row exists so the browser half can load and expose settings. */
export function apply() {}
