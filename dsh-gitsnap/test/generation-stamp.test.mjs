import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const source = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8')

test('the generation cache stamp depends on actual diff evidence, not the latest chat message', () => {
  const start = source.indexOf('function generationStamp(')
  const end = source.indexOf('\n}\n', start)
  assert.ok(start >= 0 && end > start, 'generationStamp found')
  const stampSource = source.slice(start, end)
  assert.ok(!stampSource.includes('userPrompt'), 'a new chat message must not invalidate the same-diff generation cache')
  for (const field of [
    'evidence.changes', 'evidence.diff', 'evidence.diffTruncated', 'evidence.untrackedFiles',
    'versionHints', 'snapshots',
  ]) {
    assert.ok(stampSource.includes(field), `stamp keeps actual-diff field: ${field}`)
  }
})

test('both automatic and manual metadata calls omit chat prompts and pass the comparison baseline', () => {
  const marker = 'generateMetadataWithLlm(ctx, {'
  let from = 0
  let calls = 0
  while (true) {
    const at = source.indexOf(marker, from)
    if (at < 0) break
    calls += 1
    const body = source.slice(at, source.indexOf('})', at))
    assert.ok(body.includes('head: inspect.head'), 'call passes the previous snapshot HEAD for baseline matching')
    assert.ok(!body.includes('userPrompt'), 'chat prompt is not sent for summarization')
    from = at + marker.length
  }
  assert.equal(calls, 2, 'manual and automatic generation calls were both checked')
})

test('the natural prompt aggregates messages from each project previous-snapshot time, not just the latest message', () => {
  assert.ok(source.includes("import { buildNaturalPrompt, extractLatestUserPrompt } from './lib/prompt.js'"))
  assert.ok(source.includes('function safeNaturalPrompt(session, sinceTime)'))
  assert.ok(source.includes('latestPrompt = safeNaturalPrompt(session, project.headCommittedAt)'), 'state form uses the selected project previous snapshot commit')
  assert.ok(source.includes('const prompt = safeNaturalPrompt(session, inspect.headCommittedAt)'), 'automatic mode uses that project previous snapshot commit')
  assert.ok(source.includes('const userPrompt = safeNaturalPrompt(active.session, inspect.headCommittedAt)'), 'manual generation uses that project previous snapshot commit')
  assert.ok(!source.includes('const userPrompt = safeLatestPrompt'), 'the last message is no longer used as the natural prompt')
  assert.ok(!source.includes('scheduleAutoSnapshot(session, turn, baselineEntry, userPrompt)'), 'auto mode does not reuse a previous latest-message snapshot')
})

test('automatic snapshots are scoped and persisted per conversation instead of a global config switch', () => {
  const configBlock = source.slice(source.indexOf('export const Config ='), source.indexOf('const ROUTE_BASE'))
  assert.ok(!configBlock.includes('autoSnapshot'), 'the global Config no longer owns autoSnapshot')
  assert.ok(source.includes('createAutoSnapshotSessionStore(defaultAutoSnapshotSessionsFile())'))
  assert.ok(source.includes('settings.autoSnapshot = autoSnapshotSessions.isEnabled(sessionId)'), 'state exposes the switch for the selected conversation')
  assert.equal((source.match(/!autoSnapshotSessions\.isEnabled\(sessionId\)/g) || []).length, 5, 'turn-start/end, auto batch start, each project, and pre-save rechecks all use the session switch')
  assert.ok(source.includes('autoSnapshotSessions.setEnabled(autoSessionId, nextAuto)'))
  assert.ok(source.includes('修改自动快照开关时必须提供当前对话 ID'))
  assert.ok(source.includes('if (!baselineEntry) return'), 'enabling mid-turn cannot retroactively snapshot a turn started while off')
  for (const stale of ['!settings.autoSnapshot', '!currentSettings.autoSnapshot', '!current.autoSnapshot', 'next.autoSnapshot = nextAuto']) {
    assert.ok(!source.includes(stale), `global switch check removed: ${stale}`)
  }
})
