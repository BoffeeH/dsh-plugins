import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

// client.js is loaded by the DSH browser module loader (not Node's ESM loader),
// so these source-level regression checks guard the interaction contract that
// the React component harness in research/ui-test exercises against React.
const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')

test('manual mode calls the model only from the generate-content button click', () => {
  const calls = source.split('\n').filter(line => /\brequestGeneration\(/.test(line) && !/function requestGeneration\b/.test(line))
  assert.equal(calls.length, 1, 'there must be exactly one caller of requestGeneration')
  const callAt = source.indexOf(calls[0])
  const callSite = source.slice(callAt - 260, callAt + calls[0].length)
  assert.match(callSite, /\bonClick:\s*\(\)\s*=>\s*\{[\s\S]*void requestGeneration\(metadataStarted\)/, 'the only generation trigger is a button click, never an effect or initial load')
  assert.equal((source.match(/\/generate['"`]/g) || []).length, 1, 'only the button-driven request helper talks to /generate')
})

test('the generate-content button sits beside the create-form heading and regenerates explicitly', () => {
  assert.match(source, /'form\.generate': '生成内容'/)
  assert.match(source, /'form\.regenerate': '重新生成'/)
  const buttonAt = source.indexOf("id: 'gsd-generate-content'")
  const headAt = source.indexOf("className: 'gsd-card-head gsd-form-head'")
  const fieldsAt = source.indexOf("className: 'gsd-form'", headAt)
  assert.ok(headAt > 0 && buttonAt > headAt && buttonAt < fieldsAt, 'button is rendered in the form header, above the fields')
  assert.match(source, /const metadataStarted = Boolean\(form\.version\.trim\(\) \|\| form\.title\.trim\(\) \|\| form\.body\.trim\(\)\)/)
  assert.match(source, /void requestGeneration\(metadataStarted\)/)
})

test('manual and automatic copy distinguish token-consuming triggers', () => {
  assert.match(source, /手动模式不会自动调用模型/)
  assert.match(source, /(点击|点)「生成内容」/)
  assert.ok(!source.includes('关闭时，打开本页会用模型'))
  assert.ok(!source.includes('让模型生成'))
  assert.match(source, /自动存快照/)
  assert.match(source, /自动汇总上一版快照之后你在当前对话发送的全部直接消息/)
  assert.ok(!source.includes('自动填入当前对话里你最近一条直接发送的消息'))
  assert.match(source, /填入本轮消息/)
  assert.match(source, /每条正文最多 25 个字（标点、数字、字母也计入，不含“1\. ”编号）/)
  assert.match(source, /Each item body is at most 25 characters/)
  assert.match(source, /function shortVersionLabel\(value\)/)
  assert.match(source, /if \(form\.version\) form\.version = shortVersionLabel\(form\.version\)/)
  assert.match(source, /第三位为 0 时省略不显示，例如 v3\.2\.0 显示为 v3\.2/)
  assert.match(source, /A zero third counter is omitted: v3\.2\.0 displays as v3\.2/)
  assert.match(source, /纯样式\/观感优化按主题合并（通常 3–4 条/)
  assert.match(source, /Group pure style\/visual polish by theme: usually 3–4 items/)
  assert.match(source, /同一个新功能的入口、档位、选中后的重算结果、跨页共用与持久保持只写一条/)
  assert.match(source, /Group one new feature into one item: its entry, options, recalculated results, shared state and persistence are sides of the same feature/)
  assert.match(source, /'settings\.auto': '本对话自动存快照'/)
  assert.match(source, /只对当前这个对话生效/)
  assert.match(source, /每个对话默认关闭，互不影响/)
  assert.match(source, /field === 'autoSnapshot' \? \{ autoSnapshot: checked, sessionId \}/)
})

test('the filled form is stored per session/project and restored without calling the model', () => {
  assert.match(source, /const DRAFT_STORAGE_PREFIX = 'gitsnapDsh\.draft\.'/)
  assert.match(source, /function draftStorageKey\(sessionId, projectPath\)/)
  assert.match(source, /function readStoredDraft\(sessionId, projectPath\)/)
  assert.match(source, /function writeStoredDraft\(sessionId, projectPath, form, naturalTouched, promptAuto\)/)
  assert.match(source, /function clearStoredDraft\(sessionId, projectPath\)/)
  assert.match(source, /if \(!naturalTouched\) storedForm\.naturalPrompt = ''/, 'automatic prompt text is not duplicated into browser storage')
  assert.match(source, /writeStoredDraft\(sessionId, project\.path, form, ui\.naturalTouched, ui\.promptAuto\)/)
  assert.match(source, /applyStoredDraft\(nextPath, next\.latestPrompt \|\| ''\)/, 'project entry restores the saved draft directly')
  assert.match(source, /applyStoredDraft\(projectPath, prompt\)/, 'cancelling edit restores the pending create draft')
  const saveSuccessAt = source.search(/clearStoredDraft\(sessionId, project\.path\)\s+ui\.editingHash = null/)
  assert.ok(saveSuccessAt > 0, 'successful snapshot save clears the draft')
  assert.ok(source.slice(saveSuccessAt, saveSuccessAt + 700).includes('setForm({ ...emptyForm(), naturalPrompt: prompt })'), 'successful snapshot save resets the form after clearing its draft')
  assert.match(source, /'form\.draftRestored': '已恢复上次填写的内容，没有重新调用模型/)
  assert.match(source, /'form\.draftHint': '已填写的内容会自动保存在本机/)
})
