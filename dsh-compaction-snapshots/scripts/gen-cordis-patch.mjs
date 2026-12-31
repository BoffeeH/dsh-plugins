/**
 * Regenerate cordis.patch.yml from the installed DSH preset declarations.
 *
 * Run with the Desktop npm package's Electron executable as Node:
 *   ELECTRON_RUN_AS_NODE=1 <DSH executable> scripts/gen-cordis-patch.mjs
 *
 * DSH's preset override replaces config.plugins wholesale, so each shipped
 * preset must be restated in full with only its compaction backend swapped.
 */

import fs from 'node:fs'
import path from 'node:path'

const installDir = process.env.DSH_INSTALL_DIR
if (!installDir) throw new Error('DSH_INSTALL_DIR is required')
const presetsDir = path.join(installDir, 'node_modules', '@deepseek-ai', 'dsh-web-app', 'presets')
const output = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'cordis.patch.yml')
const names = ['standard', 'chat', 'ptc', 'minimal', 'cordis']

const lines = [
  '# Generated with the DSH 0.3.0-rc.3 web-app preset declarations.',
  '# Each preset below is a full override (profile patch semantics replace',
  '# config.plugins wholesale); only the nested compaction engine changed.',
  '- insert:',
  '    - id: dsh-compaction-snapshots',
  "      name: '@local/dsh-compaction-snapshots'",
  '      config:',
  '        maxSnapshots: 5',
  '        maxSnapshotTokens: 10000',
  '',
]

for (const name of names) {
  const source = fs.readFileSync(path.join(presetsDir, name + '.patch.yml'), 'utf8').replace(/\r\n/g, '\n').split('\n')
  const row = source.findIndex(line => /^    - id: preset-/.test(line))
  if (row < 0) throw new Error('preset row missing: ' + name)
  const id = source[row].match(/^    - id: (.+)$/)[1]
  const nameMatch = source[row + 1].match(/^      name: (.+)$/)
  if (!nameMatch) throw new Error('preset name missing: ' + name)
  const config = source.findIndex((line, index) => index > row && line === '      config:')
  if (config < 0) throw new Error('preset config missing: ' + name)
  const body = source.slice(config).map(line => line.startsWith('    ') ? line.slice(4) : line)
  let entry = ['- id: ' + id, '  name: ' + nameMatch[1], ...body].join('\n')
  const before = entry
  entry = entry.replace("name: '@deepseek-ai/dsh-compaction-basic'", "name: '@local/dsh-compaction-snapshots/engine'")
  if (entry === before || entry.split('@local/dsh-compaction-snapshots/engine').length !== 2) {
    throw new Error('compaction-basic replacement mismatch: ' + name)
  }
  lines.push('', entry.trimEnd())
}

fs.writeFileSync(output, lines.join('\n') + '\n', 'utf8')
process.stdout.write(`wrote ${output} (${names.length} preset overrides)\n`)
