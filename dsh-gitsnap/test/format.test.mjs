import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AGENT_PROMPT_MARKER,
  NATURAL_PROMPT_MARKER,
  NOTE_MARKER,
  applySnapshotMetadata,
  assertSnapshotRoundTrip,
  buildNewSnapshotEntry,
  canonicalizeSectionText,
  composeSnapshotMessage,
  computeVersionHints,
  formatVersionNumber,
  parseSnapshotMessage,
  snapshotMetadataFields,
  validateSnapshotInput,
} from '../lib/gitsnap-format.js'
import {
  buildNaturalPrompt,
  extractDirectUserPrompts,
  extractLatestUserPrompt,
  formatPromptTimestamp,
  textOfMessageContent,
} from '../lib/prompt.js'

const sample = {
  version: 'v1.2.3',
  title: '修复导出列错位',
  body: 'fix:\n- 导出列按模板顺序排列\n- 保留“客户名称”字段',
  naturalPrompt: '导出的时候列错位了，客户名称跑到最后，帮我修一下。',
}

test('composeSnapshotMessage matches GitSnap grammar exactly', () => {
  const message = composeSnapshotMessage(sample)
  assert.equal(message, [
    'v1.2.3 修复导出列错位',
    '',
    'fix:',
    '- 导出列按模板顺序排列',
    '- 保留“客户名称”字段',
    '',
    NATURAL_PROMPT_MARKER,
    '导出的时候列错位了，客户名称跑到最后，帮我修一下。',
  ].join('\n'))
  assert.equal(parseSnapshotMessage(`${message}\n`, 'v1.2.3 修复导出列错位').body, sample.body)
})

test('full GitSnap field order round-trips through the fallback parser', () => {
  const full = {
    ...sample,
    agentPrompt: '请只改导出模块。',
    note: '内部备注',
  }
  const message = composeSnapshotMessage(full)
  assert.ok(message.includes(`\n\n${NATURAL_PROMPT_MARKER}\n`))
  assert.ok(message.includes(`\n\n${AGENT_PROMPT_MARKER}\n`))
  assert.ok(message.includes(`\n\n${NOTE_MARKER}\n`))
  const parsed = parseSnapshotMessage(`${message}\n`, 'v1.2.3 修复导出列错位')
  for (const field of ['version', 'title', 'body', 'naturalPrompt', 'agentPrompt', 'note']) {
    assert.equal(parsed[field], full[field], field)
  }
})

test('legacy prompt marker is read as agentPrompt, never written', () => {
  const raw = 'v1.0 标题\n\n正文\n\n--- 快照提示语（GitSnap） ---\n旧提示语'
  const parsed = parseSnapshotMessage(raw, 'v1.0 标题')
  assert.equal(parsed.agentPrompt, '旧提示语')
  assert.equal(parsed.naturalPrompt, '')
  const message = composeSnapshotMessage({ title: '标题', agentPrompt: '新提示语' })
  assert.ok(!message.includes('--- 快照提示语（GitSnap） ---'))
  assert.ok(message.includes(AGENT_PROMPT_MARKER))
})

test('JSON overlay wins per field; blank values fall back to the commit message', () => {
  const hash = 'a'.repeat(40)
  const parsed = parseSnapshotMessage(
    `${composeSnapshotMessage(sample)}\n`,
    'v1.2.3 修复导出列错位',
  )
  const entries = {
    [hash]: snapshotMetadataFields({
      ...sample,
      title: 'JSON 里改过的标题',
      body: '   ',
      naturalPrompt: 'JSON 改写后的自然需求',
      tags: ['部署', '部署', ''],
    }),
  }
  const applied = applySnapshotMetadata({ hash, ...parsed }, entries)
  assert.equal(applied.metadataFallback, false)
  assert.equal(applied.title, 'JSON 里改过的标题')
  assert.equal(applied.body, sample.body)
  assert.equal(applied.naturalPrompt, 'JSON 改写后的自然需求')
  assert.deepEqual(applied.tags, ['部署'])
  assert.equal(applied.subject, 'v1.2.3 JSON 里改过的标题')
  const fallback = applySnapshotMetadata({ hash, ...parsed }, {})
  assert.equal(fallback.metadataFallback, true)
  assert.equal(fallback.title, sample.title)
  assert.deepEqual(fallback.tags, [])
})

test('new JSON entry has exactly GitSnap six string fields and tags', () => {
  const values = validateSnapshotInput(sample)
  const entry = buildNewSnapshotEntry(values)
  assert.deepEqual(Object.keys(entry), [
    'version', 'title', 'body', 'naturalPrompt', 'agentPrompt', 'note', 'tags',
  ])
  assert.deepEqual(entry.tags, [])
  assert.equal(entry.agentPrompt, '')
  assert.equal(entry.note, '')
})

test('new snapshots require all four fields; edit validation allows legacy omissions', () => {
  assert.throws(() => validateSnapshotInput({ ...sample, version: '' }), /版本号/)
  assert.throws(() => validateSnapshotInput({ ...sample, body: '' }), /发布说明/)
  assert.throws(() => validateSnapshotInput({ ...sample, naturalPrompt: '' }), /自然需求提示语/)
  assert.throws(() => validateSnapshotInput({ ...sample, title: '' }), /标题/)
  assert.throws(() => validateSnapshotInput({ ...sample, title: '标'.repeat(201) }), /200/)
  assert.throws(() => validateSnapshotInput({ ...sample, version: '1.2.3' }), /v 开头/)
  assert.throws(() => validateSnapshotInput({ ...sample, version: 'v1.2.3.4.5' }), /版本号/)
  assert.equal(validateSnapshotInput({ ...sample, version: 'V1.2.3' }).version, 'v1.2.3')
  const edit = validateSnapshotInput({ version: '', title: '只有标题' }, { requireAll: false })
  assert.deepEqual(edit, {
    version: '', title: '只有标题', body: '', naturalPrompt: '', agentPrompt: '', note: '',
  })
  const withOptional = validateSnapshotInput({
    ...sample,
    agentPrompt: '请只改导出模块。',
    note: '内部备注\n\n',
  })
  assert.equal(withOptional.agentPrompt, '请只改导出模块。')
  assert.equal(withOptional.note, '内部备注')
  assert.throws(
    () => validateSnapshotInput({ ...sample, agentPrompt: `x\n\n${NOTE_MARKER}\ny` }),
    /内部标记/,
  )
})

test('section canonicalization mirrors git cleanup so fallback equals JSON', () => {
  const cleaned = canonicalizeSectionText('  first  \r\n\r\n\r\n\r\nsecond\t\n\n\n')
  assert.equal(cleaned, 'first\n\nsecond')
  const values = validateSnapshotInput({
    ...sample,
    body: 'line one   \r\n\r\n\r\n\r\nline two\n\n\n',
    naturalPrompt: ' prompt line   \n\n\n\nlast line  ',
  })
  assert.equal(values.body, 'line one\n\nline two')
  assert.equal(values.naturalPrompt, 'prompt line\n\nlast line')
  const message = assertSnapshotRoundTrip(values)
  const parsed = parseSnapshotMessage(`${message}\n`, message.split('\n', 1)[0])
  assert.equal(parsed.body, values.body)
  assert.equal(parsed.naturalPrompt, values.naturalPrompt)
})

test('reserved marker line is rejected instead of corrupting fallback', () => {
  assert.throws(
    () => validateSnapshotInput({ ...sample, body: `前面\n\n${NOTE_MARKER}\n后面` }),
    /内部标记/,
  )
  assert.throws(
    () => validateSnapshotInput({ ...sample, naturalPrompt: `${AGENT_PROMPT_MARKER}\n伪装` }),
    /内部标记/,
  )
  // A harmless inline mention is not a marker line.
  const values = validateSnapshotInput({ ...sample, naturalPrompt: `请保留 ${NOTE_MARKER} 这段说明` })
  assert.doesNotThrow(() => assertSnapshotRoundTrip(values))
})

test('round-trip handles Chinese, quotes and shell-looking characters without a shell', () => {
  const values = validateSnapshotInput({
    version: 'v2.0.0',
    title: '导出“客户名称”& <列> 修复',
    body: 'fix:\n- 列顺序：客户名称 / 机构 / 金额\n- 不改接口',
    naturalPrompt: '把 “客户名称” & <列> 放在第一列；不要动接口。',
  })
  const message = assertSnapshotRoundTrip(values)
  assert.ok(message.startsWith('v2.0 导出“客户名称”& <列> 修复\n\n'))
})

test('version hints use the highest version and never carry a minor into major', () => {
  assert.deepEqual(computeVersionHints(['v1.9', 'v1.10', 'v1.2.0']), {
    base: 'v1.10',
    patch: 'v1.10.1',
    minor: 'v1.11',
    major: 'v2.0',
  })
  assert.deepEqual(computeVersionHints([]), {
    base: 'v1.0',
    patch: 'v1.0.1',
    minor: 'v1.1',
    major: 'v2.0',
  })
  assert.equal(computeVersionHints(['v3']).patch, 'v3.0.1')
})

test('version labels omit a zero third counter but keep non-zero counters and legacy suffixes', () => {
  assert.equal(formatVersionNumber('v3.2.0'), 'v3.2')
  assert.equal(formatVersionNumber('V3.2.0'), 'v3.2')
  assert.equal(formatVersionNumber('v4.0.0'), 'v4.0')
  assert.equal(formatVersionNumber('v4.0'), 'v4.0')
  assert.equal(formatVersionNumber('v3.2.1'), 'v3.2.1')
  assert.equal(formatVersionNumber('v3.2.1-b1-f1.0.1'), 'v3.2.1-b1-f1.0.1')
  assert.equal(validateSnapshotInput({ ...sample, version: 'v3.2.0' }).version, 'v3.2')
})

test('direct human prompts are extracted; synthetic user-role injections are ignored', () => {
  assert.equal(textOfMessageContent([
    { type: 'text', text: '第一段' },
    { type: 'image', attachment: {} },
    { type: 'file', name: '需求.txt' },
    { type: 'text', text: '第二段' },
  ]), '第一段\n[图片]\n[文件：需求.txt]\n第二段')
  const events = [
    { type: 'user/message', seq: 10, time: 1000, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '最早的请求' }] } },
    { type: 'assistant/message', data: {} },
    { type: 'user/message', seq: 11, time: 1500, data: { role: 'user', source: { kind: 'goal' }, content: [{ type: 'text', text: '系统注入的继续执行' }] } },
    { type: 'user/message', seq: 12, time: 2000, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'image', attachment: {} }, { type: 'text', text: '  最新的请求  ' }] } },
    { type: 'user/message', seq: 13, time: 2500, data: { role: 'user', source: { kind: 'time-context' }, content: [{ type: 'text', text: '时间上下文' }] } },
    { type: 'user/message', seq: 14, time: 3000, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '   ' }] } },
  ]
  const session = { snapshotEvents: () => events }
  assert.deepEqual(extractDirectUserPrompts(session).map(message => ({
    seq: message.seq, time: message.time, text: message.text,
  })), [
    { seq: 10, time: 1000, text: '最早的请求' },
    { seq: 12, time: 2000, text: '[图片]\n  最新的请求' },
  ])
  assert.equal(extractLatestUserPrompt(session), '[图片]\n  最新的请求')
  assert.equal(extractLatestUserPrompt({ snapshotEvents: () => [] }), '')
  assert.equal(extractLatestUserPrompt(null), '')
})

test('natural prompt collects every direct human message after the previous snapshot commit in order', () => {
  const events = [
    { type: 'user/message', seq: 1, time: 1000, data: { role: 'user', source: { kind: 'user' }, content: '上一版快照之前的消息' } },
    { type: 'user/message', seq: 2, time: 2000, data: { role: 'user', source: { kind: 'user' }, content: '刚过上一版快照的第一条消息' } },
    { type: 'user/message', seq: 3, time: 2000, data: { role: 'user', source: { kind: 'user' }, content: '同一毫秒的第二条消息' } },
    { type: 'user/message', seq: 4, time: 2500, data: { role: 'user', source: { kind: 'runtime-context' }, content: '自动注入，不是人发的' } },
    { type: 'assistant/message', seq: 5, time: 3000, data: { role: 'assistant', source: { kind: 'model' }, content: '助手实际回复不应出现' } },
    { type: 'user/message', seq: 6, time: 4000, data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '最后一条补充要求' }, { type: 'image', attachment: {} }] } },
    { type: 'user/message', seq: 7, time: 4500, data: { role: 'user', source: { kind: 'time-context' }, content: '时间提示' } },
  ]
  const session = { snapshotEvents: () => events }
  const prompt = buildNaturalPrompt(session, 1500)
  assert.equal(prompt, [
    '以下是上一版快照之后、本次填写之前，我在当前对话中发送的全部用户消息：共 3 条，按发送时间从早到晚原样保留（不包含系统提示、助手回复或工具输出）。',
    `上一版快照提交时间：${formatPromptTimestamp(1500)}`,
    '',
    `[1/3] ${formatPromptTimestamp(2000)}`,
    '刚过上一版快照的第一条消息',
    '',
    `[2/3] ${formatPromptTimestamp(2000)}`,
    '同一毫秒的第二条消息',
    '',
    `[3/3] ${formatPromptTimestamp(4000)}`,
    '最后一条补充要求\n[图片]',
  ].join('\n'))
  assert.ok(prompt.includes('刚过上一版快照的第一条消息'))
  assert.ok(prompt.includes('同一毫秒的第二条消息'))
  assert.ok(prompt.includes('最后一条补充要求'))
  assert.ok(!prompt.includes('上一版快照之前的消息'))
  assert.ok(!prompt.includes('自动注入'))
  assert.ok(!prompt.includes('助手实际回复不应出现'))
  assert.ok(!prompt.includes('时间提示'))
  assert.equal(buildNaturalPrompt(session, 5000), '', 'no message after the boundary yields an empty prompt')
  const atBaseline = buildNaturalPrompt(session, 2000)
  assert.ok(!atBaseline.includes('刚过上一版快照的第一条消息'), 'messages exactly at the baseline instant are excluded')
  assert.ok(!atBaseline.includes('同一毫秒的第二条消息'))
  assert.ok(atBaseline.includes('最后一条补充要求'))
  assert.equal(buildNaturalPrompt(session, NaN), '')
  assert.equal(buildNaturalPrompt(null, 0), '')
})
