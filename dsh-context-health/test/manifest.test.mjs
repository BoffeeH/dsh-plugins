import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8')
const exists = (name) => fs.existsSync(path.join(ROOT, name))
const readJson = (name) => JSON.parse(read(name))

const pkg = readJson('package.json')
const CLIENT_SOURCE = read('client.js')

// ---------------------------------------------------------------------------
// Manifest + module contract
// ---------------------------------------------------------------------------

test('manifest identity, engine range, keywords, short description, and exports', () => {
  assert.equal(pkg.name, '@local/dsh-context-health')
  assert.equal(pkg.version, '1.5.0')
  assert.equal(pkg.private, true)
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.3')
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0)
  assert.ok(pkg.peerDependencies['@deepseek-ai/schemastery'], 'Host Config needs schemastery')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  for (const dep of [
    '@deepseek-ai/dsh-client-ui-renderer',
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-conversation',
    '@deepseek-ai/dsh-client-ui-settings',
    '@deepseek-ai/dsh-client-ui-plugin-manager',
  ]) assert.ok(pkg.dsh.client.inject.includes(dep))
  for (const keyword of ['dsh-plugin', 'context', '上下文', '上下文健康', '提醒']) {
    assert.ok(pkg.keywords.includes(keyword), `keywords should include ${keyword}`)
  }
  assert.ok(pkg.description.length > 0 && pkg.description.length <= 120)
  for (const phrase of ['上下文健康', '健康分', '压缩轮数', '已用/窗口', '对话消息', '交接', '不会自动发送']) {
    assert.ok(pkg.description.includes(phrase), `description should mention ${phrase}`)
  }
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  for (const file of ['index.js', 'fold.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'locale/en.json', 'locale/zh.json', 'test/fold.test.mjs', 'test/manifest.test.mjs']) {
    assert.ok(exists(file), `${file} must exist`)
  }
  for (const required of ['index.js', 'fold.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'locale/*.json', 'test']) {
    assert.ok(pkg.files.includes(required), `files must include ${required}`)
  }
  assert.equal(pkg.scripts.test.includes('render.test'), false)
  assert.equal(pkg.scripts.test.includes('client.test'), false)
})

test('locale meta explains the new compaction/pruning model and limits', () => {
  const zh = readJson('locale/zh.json')
  const en = readJson('locale/en.json')
  assert.equal(zh.meta.title, '上下文健康提醒')
  assert.equal(en.meta.title, 'Context health alert')
  assert.equal('detail' in zh.meta, false)
  assert.equal('detail' in en.meta, false)
  assert.ok(zh.meta.description.length <= 520)
  assert.ok(en.meta.description.length <= 1600)
  for (const phrase of [
    '健康（80–100）', '留意（60–79）', '警戒（26–59）', '新会话（≤25）', '未评级',
    '整段压缩', '工具输出删除量', '线性计分', '占用与峰值只显示', '0/15/30/63/120/140',
    '对话消息数及占窗口百分比', '100×exp(−(风险/60)^(5/3))', '没有硬下限',
    '失败压缩不计入', '含继承', '交接', '不会自动发送', '默认关闭', '插件设置', '不调用模型', '不联网',
  ]) assert.ok(zh.meta.description.includes(phrase), `zh meta should mention ${phrase}`)
  for (const phrase of [
    'Healthy (80–100)', 'Watch (60–79)', 'Alert (26–59)', 'New session (≤25)', 'Not rated',
    'whole-span compactions', 'old tool-output text removed', 'linear in the percentage',
    'occupancy and peak are display-only', '0/15/30/63/120/140',
    'conversation messages and their share of the window', 'with no hard floor',
    'Failed compactions never count', 'including inherited history',
    'handoff', 'never sends automatically', 'off by default', "plugin's settings", 'Calls no model',
    'no network request',
  ]) assert.ok(en.meta.description.includes(phrase), `en meta should mention ${phrase}`)
  for (const [locale, desc] of [['zh', zh.meta.description], ['en', en.meta.description]]) {
    for (const banned of ['41–59', '≤40', '60%', '25%', '15%', '加权', 'weighted:', '95%', '剪枝', 'shadow price', '齿轮', 'gear setting', '峰值溢出', '轮段占用', 'segment occupancy', 'peak overflow', '0/8/16/25']) {
      assert.equal(desc.includes(banned), false, `${locale} meta must not mention old model phrase ${banned}`)
    }
  }
})

test('icon, patch, Host entry, and fold contract remain intact', () => {
  const icon = read('icon.svg')
  assert.ok(icon.includes('viewBox="0 0 36 36"') && icon.includes('width="36"') && icon.includes('height="36"'))
  assert.equal(/<rect\b/.test(icon), false)
  const patch = read('cordis.patch.yml')
  assert.ok(patch.includes('- insert:') && patch.includes('id: dsh-context-health'))
  assert.ok(patch.includes("name: '@local/dsh-context-health'"))
  const index = read('index.js')
  const fold = read('fold.js')
  assert.ok(index.includes("export const inject = ['sessionProjections']"))
  assert.ok(index.includes('await ctx.sessionProjections.register(contextHealthProjection)'))
  assert.ok(index.includes("import Schema from '@deepseek-ai/schemastery'"))
  assert.ok(index.includes('Schema.boolean().default(false).volatile()'), 'showPercent is a volatile Host config field')
  assert.equal(/@deepseek-ai\//.test(fold), false)
  assert.ok(fold.includes('export const CONTEXT_HEALTH_STATE_VERSION = 2'))
  assert.ok(fold.includes('summary: false'))
  assert.ok(fold.includes('data.error === undefined'))
})

// ---------------------------------------------------------------------------
// Client loading + small helpers
// ---------------------------------------------------------------------------

function reactStub() {
  return {
    createElement: (type, props, ...children) => ({
      type,
      props: { ...(props ?? {}), children: children.length === 1 ? children[0] : children },
    }),
    useState: () => [undefined, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useId: () => ':r0:',
    useCallback: (fn) => fn,
    Fragment: Symbol('Fragment'),
  }
}

function mountClient() {
  let loaded
  const window = { __ModuleLoader__: { load(config) { loaded = config } } }
  vm.runInNewContext(CLIENT_SOURCE, { window }, { filename: 'client.js' })
  assert.ok(loaded)
  const required = []
  const plugin = loaded.factory((name) => {
    required.push(name)
    if (name === 'react') return reactStub()
    throw new Error('unexpected require: ' + name)
  })
  const effectLabels = []
  const dictionaries = []
  const injectedSlots = []
  const registrations = []
  const configForms = []
  const configForm = {
    getSnapshot: () => ({ status: 'ready', value: { showPercent: false }, writable: true, revision: 1 }),
    subscribe: () => () => {},
    mutate: async () => true,
  }
  const ctx = {
    effect(fn, label) { effectLabels.push(label); return fn() },
    locale: { register(ns, dicts) { dictionaries.push({ ns, dicts }); return () => {} } },
    configForms: {
      get(namespace) { configForms.push(namespace); return configForm },
    },
    slots: {
      inject(key, callback) { injectedSlots.push(key); return callback() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  return { loaded, plugin, required, effectLabels, dictionaries, injectedSlots, registrations, configForms, configForm }
}

function makeT(dict) {
  return (key, params) => {
    const template = dict[key] ?? key
    if (!params) return template
    return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
  }
}

test('Client module: react-only require, slot registrations, and zh/en dictionaries', () => {
  const { loaded, plugin, required, effectLabels, dictionaries, injectedSlots, registrations, configForms, configForm } = mountClient()
  assert.equal(loaded.id, pkg.name)
  assert.equal(typeof loaded.factory, 'function')
  assert.deepEqual(required, ['react'])
  assert.deepEqual([...plugin.inject], ['slots', 'locale', 'configForms'])
  assert.equal(effectLabels.length, 1)
  assert.equal(dictionaries[0].ns, 'contextHealth')
  assert.deepEqual(Object.keys(dictionaries[0].dicts).sort(), ['en', 'zh'])
  assert.deepEqual(injectedSlots, ['conversation.composer.dock', 'conversation.input.dock', 'plugins.row.config'])
  assert.deepEqual(registrations.map((r) => r.options.name), ['conversation.composer.dock', 'conversation.input.dock', 'plugins.row.config'])
  assert.deepEqual(registrations.map((r) => r.options.id), ['context-health-pill', 'context-health-alert', undefined])
  assert.deepEqual(registrations.map((r) => r.options.order), [10, 30, undefined])
  assert.deepEqual(configForms, ['dsh-context-health'])
  assert.equal(registrations[0].options.inject().configForm, configForm)
  assert.equal(registrations[2].options.key, '@local/dsh-context-health#dsh-context-health')
  assert.equal(registrations[2].options.locale, 'contextHealth')
  const { zh, en } = dictionaries[0].dicts
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), 'zh/en dictionaries must have the same keys')
  for (const key of Object.keys(zh)) {
    const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
    assert.equal(placeholders(zh[key]), placeholders(en[key]), `placeholders must match for ${key}`)
  }
  for (const key of [
    'pill.scoreSuffix', 'pill.percentPrefix', 'a11y.peakOccupancy',
    'a11y.messages', 'a11y.messagesPercent',
    'panel.percentTitle', 'panel.compressionLabel', 'panel.scoreLabel',
    'panel.messagesTitlePercent',
    'a11y.score', 'a11y.scorePartial',
    'score.title', 'score.titlePartial',
    'settings.showPercent', 'settings.description', 'settings.pending', 'settings.unavailable',
    'settings.readOnly', 'settings.saving', 'settings.saved', 'settings.saveFailed', 'settings.saveError',
  ]) assert.ok(key in zh && key in en, `dictionary must define ${key}`)
  for (const key of [
    'panel.driverTotal', 'panel.driverTotalPartial', 'panel.noDeductions',
    'panel.factorOccupancy', 'panel.factorCompaction', 'panel.factorPrune',
    'panel.monotonicNote', 'panel.verdictCap', 'panel.occUnit',
    'a11y.onlyDecreases', 'score.titleFloor', 'score.titleFloorPartial',
  ]) assert.equal(key in zh || key in en, false, `obsolete copy key ${key} must be gone`)
  for (const key of Object.keys(zh)) {
    for (const banned of ['剪裁', '加权', '60/25/15', '95%']) {
      assert.equal(String(zh[key]).includes(banned), false, `zh ${key} must not contain ${banned}`)
    }
  }
})

test('copy requests: removed monotonic/cumulative text, short pruning label, no-change handoff footer', () => {
  const { dictionaries } = mountClient()
  const { zh, en } = dictionaries[0].dicts
  assert.equal(zh['compress.removed'], '删减 {count} 条')
  assert.equal(en['compress.removed'], 'pruning ×{count}')
  for (const dict of [zh, en]) {
    for (const [key, value] of Object.entries(dict)) {
      const text = String(value)
      assert.equal(text.includes('本次会话只降不升'), false, `removed monotonic copy must be absent from ${key}`)
      assert.equal(text.includes('累计扣'), false, `removed cumulative-deduction copy must be absent from ${key}`)
    }
  }
  assert.ok(zh['handoff.prompt'].includes('以上仅为记录，请不要做任何改动，也不要执行任务或调用工具，等待我的后续指令。'))
  assert.ok(en['handoff.prompt'].includes('This is a record only. Do not make any changes, do not run tasks, and do not call tools; wait for my next instruction.'))
})

// ---------------------------------------------------------------------------
// CSS + markup static contract
// ---------------------------------------------------------------------------

test('CSS: score hero, quiet 2px bar, host tokens only, and alert-strip step-aside', () => {
  const s = CLIENT_SOURCE
  assert.ok(s.includes('width: min(320px, calc(100vw - 24px))'))
  assert.ok(s.includes('--cth-score-size: 38px'))
  assert.ok(s.includes('.cth-verdict {'))
  assert.ok(s.includes('.cth-score-num {'))
  assert.ok(s.includes('.cth-ctx-bar {'))
  assert.ok(s.includes('width: 100%;'))
  assert.equal(s.includes('width: 160px;'), false, 'the bar must span the content width')
  assert.ok(s.includes('height: 2px;'))
  assert.equal(s.includes('.cth-driver'), false, 'the removed deduction driver line must not leave CSS behind')
  assert.equal(s.includes('.cth-verdict-note'), false, 'the removed monotonic note must not leave CSS behind')
  assert.ok(s.includes('.cth-sr'))
  assert.ok(s.includes("html:has(.cth-panel) .cth-alert-dock"))
  assert.ok(s.includes('visibility: hidden;'))
  assert.ok(s.includes('.cth-strip-score-value'))
  assert.ok(s.includes('--cth-bar-messages: color-mix(in srgb, var(--dsw-alias-chart-messages) 72%, var(--dsw-alias-chart-system))'))
  assert.ok(s.includes('--cth-bar-tools: color-mix(in srgb, var(--dsw-alias-chart-tools) 72%, var(--dsw-alias-chart-system))'))
  assert.ok(s.includes('--cth-bar-system: color-mix(in srgb, var(--dsw-alias-chart-system) 70%, var(--dsw-alias-label-tertiary))'))
  assert.ok(s.includes('.cth-ctx-seg-other'))
  assert.ok(s.includes('.cth-msg-percent'))
  assert.ok(s.includes('@keyframes cth-panel-in'), 'panel opens with a restrained fade/settle')
  assert.ok(s.includes('radial-gradient(115% 140% at 0% 0%'), 'verdict uses a soft tone wash')
  assert.ok(s.includes('border-top: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);'), 'action row is separated by a hairline')
  assert.ok(s.includes('background: color-mix(in srgb, var(--cth-tone) 6%, transparent);'), 'action button is tonal, not a default outline')
  assert.ok(s.includes('--dsw-focus-ring-width'))
  assert.ok(s.includes('--dsw-focus-ring-color'))
  assert.equal(s.includes('--dsw-alias-separator-primary'), false)
  assert.equal(s.includes('--dsw-alias-state-error-tertiary'), false)
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(s), false, 'no literal hex colours')
  assert.equal(/\brgba?\(/.test(s), false, 'no literal rgb/rgba colours')
  assert.equal(/url\(/.test(s), false, 'no external assets')
  assert.equal(/@import\b/.test(s), false, 'no imported stylesheets')
  for (const old of ['.cth-hero {', '.cth-meta {', '.cth-score {', '.cth-level-badge', '.cth-seg ']) {
    assert.equal(s.includes(old), false, `old class ${old} must be gone`)
  }
  assert.equal(s.includes('scoreChip'), false, 'old neutral score chip must be gone')
  assert.ok(s.includes('h(HealthRing, { percent: model.score })'), 'pill ring must fill by health score')
  assert.ok(s.includes("text: scoreText(model) + t('pill.scoreSuffix')"), 'pill must carry the score')
  assert.ok(s.includes("parts.push({ text: t('pill.percentPrefix') + percentText(model)"))
  assert.ok(s.includes('noSep: true'), 'score must attach to the status word without a bullet')
  assert.ok(s.includes("if (index > 0 && !part.noSep)"))
  assert.ok(s.includes("className: 'cth-strip-score'"))
  assert.ok(s.indexOf("className: 'cth-strip-score'") < s.indexOf("className: 'cth-alert-status'"), 'alert strip score must lead status')
  assert.ok(s.includes("role: 'status'"))
  assert.ok(s.includes("title: model.ready ? scoreTitle(model, t) : undefined"))
  assert.equal(s.includes('cth-gear-btn'), false, 'the pill settings gear must be gone')
  assert.equal(s.includes('data-context-health-back'), false, 'the pill settings back button must be gone')
  assert.ok(s.includes('.cth-settings .cth-setting-row {'))
})

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

function fakeStorage() {
  const map = new Map()
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: (key) => { map.delete(key) },
  }
}

function blockedStorage() {
  return {
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
    removeItem() { throw new Error('blocked') },
  }
}

function loadInstrumented({ localStorage } = {}) {
  const marker = "    return {\n      inject: ['slots', 'locale', 'configForms'],"
  assert.ok(CLIENT_SOURCE.includes(marker), 'instrumentation anchor must exist')
  const exposure = [
    'CONFIG_NAMESPACE', 'ROW_CONFIG_KEY', 'LEGACY_SHOW_PERCENT_KEY',
    'PEAK_STORAGE_PREFIX',
    'clearLegacyShowPercent', 'showPercentFromConfig',
    'readStoredPeak', 'writeStoredPeak', 'normalizePeak',
    'deriveModel', 'statusText', 'percentText', 'scoreText', 'scoreTitle',
    'buildPillParts', 'buildPillAria', 'verdictNode', 'ctxNode', 'barNode',
    'usageTextParts', 'figuresTitle', 'messagesText', 'messagesTitle', 'compactTokens',
    'barSegments', 'compositionTitle', 'occupancyTitle',
    'renderHealthBody', 'renderPanel', 'compressionRow', 'ContextHealthSettings', 'SETTINGS_CSS',
    'compactionPoints', 'prunePoints',
    'effectiveRiskPoints', 'healthForRawRisk',
    'displayScore', 'formatScoreValue', 'levelForScore',
    'HEALTH_SCORE_MIN', 'PEAK_DISPLAY_FLOOR', 'PRUNE_RISK_PER_WINDOW_PERCENT', 'PRUNE_RISK_CAP',
    'COMPACTION_POINTS_BY_COUNT',
    'RISK_SCALE', 'RISK_SHAPE', 'zh', 'en',
  ]
  const instrumented = CLIENT_SOURCE.replace(marker, `    window.__cthPure = { ${exposure.join(', ')} }\n${marker}`)
  let loaded
  const window = { __ModuleLoader__: { load(config) { loaded = config } } }
  const sandbox = { window }
  if (localStorage !== undefined) sandbox.localStorage = localStorage
  vm.runInNewContext(instrumented, sandbox, { filename: 'client.instrumented.js' })
  loaded.factory((name) => {
    assert.equal(name, 'react')
    return reactStub()
  })
  assert.ok(window.__cthPure)
  return window.__cthPure
}

test('peak storage: display-only persistence, monotonic writes, and blocked storage', () => {
  const storage = fakeStorage()
  const pure = loadInstrumented({ localStorage: storage })
  storage.map.set('dsh-context-health.showPercent', '1')
  pure.clearLegacyShowPercent()
  assert.equal(storage.map.has('dsh-context-health.showPercent'), false, 'the removed percent-switch key must be cleared')
  assert.equal(CLIENT_SOURCE.includes('readShowPercent'), false)
  assert.equal(CLIENT_SOURCE.includes('writeShowPercent'), false)
  assert.equal(CLIENT_SOURCE.includes('SHOW_PERCENT_STORAGE_KEY'), false)

  assert.equal(pure.PEAK_STORAGE_PREFIX, 'dsh-context-health.peak.')
  assert.equal(pure.readStoredPeak('s1'), null)
  pure.writeStoredPeak('s1', 65)
  assert.equal(storage.map.get('dsh-context-health.peak.s1'), '65')
  assert.equal(pure.readStoredPeak('s1'), 65)
  pure.writeStoredPeak('s1', 40)
  assert.equal(pure.readStoredPeak('s1'), 65, 'stored peak must never decrease')
  pure.writeStoredPeak('s1', 69)
  assert.equal(pure.readStoredPeak('s1'), 69)
  pure.writeStoredPeak('s2', 58)
  assert.equal(pure.readStoredPeak('s2'), 58, 'sessions must not share a peak')
  assert.equal(pure.readStoredPeak(null), null)
  pure.writeStoredPeak(null, 70)
  pure.writeStoredPeak(undefined, 70)
  assert.equal(pure.readStoredPeak(null), null)
  assert.equal([...storage.map.keys()].some((k) => k.includes('default')), false, 'no sessionId means no persisted peak')
  assert.equal(pure.normalizePeak(-5), null)
  assert.equal(pure.normalizePeak(140), 100)
  assert.equal(pure.normalizePeak(58.4), 58)
  assert.equal(CLIENT_SOURCE.includes('SEGMENT_STORAGE_PREFIX'), false, 'segment high-water storage must be gone')

  const blocked = loadInstrumented({ localStorage: blockedStorage() })
  assert.equal(blocked.readStoredPeak('x'), null)
  assert.doesNotThrow(() => blocked.writeStoredPeak('x', 60))
  assert.equal(blocked.readStoredPeak('x'), 60, 'in-memory peak keeps the current page monotonic')
  assert.doesNotThrow(() => blocked.clearLegacyShowPercent())
})

test('percentage switch reads Host config, not browser storage', () => {
  const pure = loadInstrumented()
  assert.equal(pure.CONFIG_NAMESPACE, 'dsh-context-health')
  assert.equal(pure.showPercentFromConfig(null), false)
  assert.equal(pure.showPercentFromConfig({ getSnapshot: () => ({ status: 'loading' }) }), false)
  assert.equal(pure.showPercentFromConfig({ getSnapshot: () => ({ status: 'unavailable' }) }), false)
  assert.equal(pure.showPercentFromConfig({ getSnapshot: () => ({ status: 'ready', value: { showPercent: true } }) }), true)
  assert.equal(pure.showPercentFromConfig({ getSnapshot: () => ({ status: 'ready', value: { showPercent: false } }) }), false)
  assert.equal(pure.showPercentFromConfig({ getSnapshot: () => { throw new Error('broken') } }), false)
})

// ---------------------------------------------------------------------------
// Monotonic model: points, bands, scenarios, storage, partial data
// ---------------------------------------------------------------------------

const WINDOW = 1_048_576
const pressure = (pct) => ({ contextWindow: WINDOW, projectedTokens: Math.round(WINDOW * pct / 100) })
const counts = (comp = 0, prune = 0, failed = 0, removed = 0) => ({
  completedCompactions: comp,
  failedCompactions: failed,
  prunedToolResults: prune,
  compactionShadowedTokens: 0,
  prunedTokens: 0,
  prunedRemovedTokens: removed,
})
function model(pure, opts = {}) {
  const health = 'health' in opts
    ? opts.health
    : counts(opts.comp ?? 0, opts.prune ?? 0, opts.failed ?? 0, opts.removed ?? 0)
  const p = 'pressure' in opts ? opts.pressure : pressure(opts.p ?? 20)
  return pure.deriveModel(health, p, opts.breakdown ?? null, opts.storedPeak ?? null)
}
const healthFromRaw = (raw) => raw <= 0 ? 100 : 100 * Math.exp(-Math.pow(raw / 60, 5 / 3))
const closeTo = (actual, expected, message, eps = 0.005) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${message}: expected ~${expected}, got ${actual}`)
}

test('compaction/pruning point tables and score bands', () => {
  const pure = loadInstrumented()
  assert.equal(pure.PEAK_DISPLAY_FLOOR, 69)
  assert.equal(pure.PRUNE_RISK_PER_WINDOW_PERCENT, 0.25)
  assert.equal(pure.PRUNE_RISK_CAP, 25)
  assert.deepEqual([...pure.COMPACTION_POINTS_BY_COUNT], [0, 15, 30, 63, 120, 140])
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map((n) => pure.compactionPoints(n)), [0, 15, 30, 63, 120, 140, 220])
  assert.equal(pure.prunePoints(0, WINDOW), 0)
  closeTo(pure.prunePoints(Math.round(WINDOW / 100), WINDOW), 0.25, '1% of window is linear')
  closeTo(pure.prunePoints(100_000, WINDOW), (100_000 / WINDOW * 100) * 0.25, '100K removed is linear')
  closeTo(pure.prunePoints(WINDOW, WINDOW), 25, 'one full window reaches the cap')
  closeTo(pure.prunePoints(WINDOW * 3, WINDOW), 25, 'cumulative removal stays capped at 25')
  assert.equal(pure.prunePoints(123, null), null, 'removed tokens without a window are unpriceable')
  assert.equal(pure.prunePoints(0, null), 0)
  assert.deepEqual([80, 79, 60, 59, 26, 25, 0].map((n) => pure.levelForScore(n)), [0, 1, 1, 2, 2, 3, 3])
  assert.deepEqual({ ...pure.HEALTH_SCORE_MIN }, { healthy: 80, watch: 60, alert: 26 })
  assert.equal(pure.RISK_SCALE, 60)
  assert.equal(pure.RISK_SHAPE, 5 / 3)
  assert.equal(pure.healthForRawRisk(0), 100)
  closeTo(pure.healthForRawRisk(15), 100 * Math.exp(-Math.pow(15 / 60, 5 / 3)), 'health at raw 15')
  closeTo(pure.healthForRawRisk(120), 100 * Math.exp(-Math.pow(2, 5 / 3)), 'health at raw 120')
  assert.ok(pure.healthForRawRisk(120) < 5)
  assert.ok(pure.healthForRawRisk(1000) > 0, 'health stays positive on the global exponential curve')
  assert.equal(pure.effectiveRiskPoints(0), 0)
  assert.ok(pure.effectiveRiskPoints(120) < 100)
  assert.equal(pure.formatScoreValue(27), '27')
  assert.equal(pure.formatScoreValue(22.173), '22')
  assert.equal(pure.formatScoreValue(0.0001), '0')
  assert.equal(pure.formatScoreValue(0.5), '1')
  assert.equal(pure.formatScoreValue(99.4), '99')
  assert.equal(pure.formatScoreValue(99.7), '99')
  assert.equal(pure.formatScoreValue(99.999), '99')
  assert.equal(pure.formatScoreValue(100), '100')
  assert.equal(pure.displayScore(99.7), 99)
  assert.equal(pure.displayScore(100), 100)
})

test('compaction rounds drive the score; pruning is linear and occupancy/peak are not scored', () => {
  const pure = loadInstrumented()
  const rounds = [
    ['1 round', 1, 0],
    ['2 rounds', 2, 1],
    ['3 rounds', 3, 2],
    ['4 rounds', 4, 3],
    ['5 rounds', 5, 3],
  ]
  for (const [name, comp, level] of rounds) {
    const m = model(pure, { p: 30, comp })
    assert.equal(m.compactionPoints, pure.compactionPoints(comp), `${name}: compaction points`)
    assert.equal(m.prunePoints, 0, `${name}: no pruning`)
    assert.equal(m.rawRiskPoints, pure.compactionPoints(comp), `${name}: raw risk`)
    closeTo(m.score, healthFromRaw(pure.compactionPoints(comp)), `${name}: health`)
    assert.equal(m.level, level, `${name}: level`)
  }

  // Occupancy and peak are display-only.
  const base = model(pure, { p: 20, comp: 1 })
  for (const p of [20, 58, 69, 80, 95, 100]) {
    const m = model(pure, { p, comp: 1, storedPeak: 100 })
    assert.equal(m.rawRiskPoints, base.rawRiskPoints, `p=${p}: risk unaffected`)
    assert.equal(m.score, base.score, `p=${p}: score unaffected`)
  }

  // Linear pruning: 1% of the window is 0.25 risk points up to the 25 cap.
  const onePct = model(pure, { removed: Math.round(WINDOW / 100) })
  closeTo(onePct.prunePoints, 0.25, '1% window risk')
  closeTo(onePct.rawRiskPoints, 0.25, '1% window raw risk')
  closeTo(onePct.score, healthFromRaw(0.25), '1% window health')
  const halfWindow = model(pure, { comp: 1, removed: Math.round(WINDOW / 2) })
  closeTo(halfWindow.prunePoints, 12.5, 'half window pruning risk')
  closeTo(halfWindow.rawRiskPoints, 27.5, '1 round + half window removed')
  closeTo(halfWindow.score, healthFromRaw(27.5), '1 round + half window health')
  assert.equal(halfWindow.level, 1)

  // The number of processed results is not scored when removed tokens are zero.
  const manyCounts = model(pure, { prune: 100, removed: 0 })
  assert.equal(manyCounts.rawRiskPoints, 0)
  assert.equal(manyCounts.score, 100)

  // The real prune batch from the investigated session: 116,730 net removed.
  const realBatch = model(pure, { comp: 1, prune: 33, removed: 116_730 })
  const realRisk = 15 + (116_730 / WINDOW * 100) * 0.25
  closeTo(realBatch.rawRiskPoints, realRisk, 'real batch raw risk')
  closeTo(realBatch.score, healthFromRaw(realRisk), 'real batch health')
  assert.equal(realBatch.level, 0)

  // Four rounds always land below 5, with or without removed tokens.
  for (const removed of [0, Math.round(WINDOW / 10), WINDOW]) {
    const m = model(pure, { comp: 4, removed })
    assert.equal(m.level, 3)
    assert.ok(m.score < 5)
  }

  // Failed compactions are display-only.
  const failed = model(pure, { failed: 4, removed: 0 })
  assert.equal(failed.rawRiskPoints, 0)
  assert.equal(failed.score, 100)
  assert.equal(failed.level, 0)
  assert.equal(failed.health.failedCompactions, 4)

  // The visible integer is also the rating unit: 25.8 shows 26 and stays Alert.
  const roundedBoundary = model(pure, { comp: 3, removed: Math.round(WINDOW * 0.36) })
  closeTo(roundedBoundary.rawRiskPoints, 72, 'rounded threshold source risk')
  closeTo(roundedBoundary.score, healthFromRaw(72), 'rounded threshold source score')
  assert.equal(pure.formatScoreValue(roundedBoundary.score), '26')
  assert.equal(roundedBoundary.level, 2)
})

test('monotonicity: cumulative counts and removed tokens only grow; occupancy changes never move the score', () => {
  const pure = loadInstrumented()
  let last = null
  const steps = [
    ['fresh', { comp: 0, removed: 0, p: 20 }],
    ['prune 1%', { comp: 0, removed: Math.round(WINDOW / 100), p: 20 }],
    ['prune 50%', { comp: 0, removed: Math.round(WINDOW / 2), p: 20 }],
    ['first compaction', { comp: 1, removed: Math.round(WINDOW / 2), p: 19 }],
    ['prune one more window', { comp: 1, removed: WINDOW * 2, p: 19 }],
    ['second compaction', { comp: 2, removed: WINDOW * 2, p: 19 }],
    ['third compaction', { comp: 3, removed: WINDOW * 2, p: 19 }],
    ['fourth compaction', { comp: 4, removed: WINDOW * 2, p: 19 }],
  ]
  for (const [name, opts] of steps) {
    const m = model(pure, opts)
    if (last !== null) {
      assert.ok(m.rawRiskPoints >= last.rawRiskPoints, `${name}: risk must not fall`)
      assert.ok(m.score <= last.score, `${name}: health must not rise`)
      assert.ok(m.level >= last.level, `${name}: level must not improve`)
    }
    last = m
  }
  assert.equal(last.level, 3)
  assert.ok(last.score > 0, 'health stays above 0 even after heavy cumulative loss')
  assert.ok(last.score < 5, 'fourth compaction goes below 5')

  // Same health inputs, very different occupancy/peak: identical score.
  const low = model(pure, { p: 19, comp: 1, removed: 100_000 })
  const high = model(pure, { p: 69, comp: 1, removed: 100_000, storedPeak: 100 })
  assert.equal(low.rawRiskPoints, high.rawRiskPoints)
  assert.equal(low.score, high.score)
})

test('unrated rules: occupancy alone never rates; removed tokens without a window stay unrated', () => {
  const pure = loadInstrumented()
  const noHealth = model(pure, { p: 80, health: null })
  assert.equal(noHealth.score, null)
  assert.equal(noHealth.statusKnown, false)
  assert.equal(noHealth.scorePartial, false)
  const unratedAt58 = model(pure, { p: 58, health: null })
  assert.equal(unratedAt58.score, null)
  assert.equal(unratedAt58.statusKnown, false)
  const unratedAt20 = model(pure, { p: 20, health: null })
  assert.equal(unratedAt20.score, null)
  assert.equal(unratedAt20.statusKnown, false)

  // Window unknown + compactions only: the score is known from the health counts.
  const noWindow1 = model(pure, { comp: 1, health: counts(1, 0), pressure: { projectedTokens: 500_000 } })
  assert.equal(noWindow1.percent, null)
  closeTo(noWindow1.score, healthFromRaw(15), 'window unknown + 1 compaction')
  assert.equal(noWindow1.level, 0)
  assert.equal(noWindow1.statusKnown, true)
  const noWindowZero = model(pure, { health: counts(0, 0), pressure: { projectedTokens: 500_000 } })
  assert.equal(noWindowZero.score, 100)

  // Window unknown + removed tokens: cannot price the linear term, stay unrated.
  const noWindowRemoved = model(pure, { health: counts(0, 0, 0, 100_000), pressure: { projectedTokens: 500_000 } })
  assert.equal(noWindowRemoved.score, null)
  assert.equal(noWindowRemoved.statusKnown, false)

  // Reload gap: a stored peak proves display history but never rates by itself.
  const reloadGap = model(pure, { p: 19, health: null, storedPeak: 69 })
  assert.equal(reloadGap.peakPercent, 69)
  assert.equal(reloadGap.score, null)
  assert.equal(reloadGap.statusKnown, false)
  assert.equal(reloadGap.scorePartial, false)

  // Composition fallback remains display data and does not affect the score.
  const bdModel = pure.deriveModel(counts(0, 0), { contextWindow: WINDOW }, { systemTokens: 10_000, toolsTokens: 10_000, messageTokens: 399_430 }, null)
  assert.equal(bdModel.percent, 40)
  assert.equal(bdModel.score, 100)
  assert.equal(bdModel.messages, 399_430)
  assert.equal(bdModel.messagesPercent, 38)
  assert.equal(bdModel.source, 'breakdown')
})

// ---------------------------------------------------------------------------
// Copy + rendering
// ---------------------------------------------------------------------------

test('score text/titles: global exponential formula, no hard floor, and copy removal', () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  const live = model(pure, { p: 19, comp: 1, prune: 38, removed: 100_000, storedPeak: 69 })
  assert.equal(pure.scoreText(live), pure.formatScoreValue(live.score))
  const title = pure.scoreTitle(live, tZh)
  for (const phrase of [`健康分 ${pure.formatScoreValue(live.score)}/100`, '整段压缩 1 轮', '删减 38 条']) {
    assert.ok(title.includes(phrase), `title should include ${phrase}`)
  }
  assert.equal(title.includes('占用峰值'), false, 'peak is no longer part of the score title')
  assert.equal(title.includes('本次会话只降不升'), false)
  assert.equal(title.includes('累计扣分'), false)
  const deep = model(pure, { p: 19, comp: 4 })
  assert.equal(deep.rawRiskPoints, 120)
  closeTo(deep.score, healthFromRaw(120), '4 comps')
  assert.ok(deep.score > 0, 'health must not be clamped to 0')
  assert.ok(deep.score < 5, '4 comps score below 5')
  assert.equal(pure.scoreText(deep), '4')
  const deepTitle = pure.scoreTitle(deep, tZh)
  assert.ok(deepTitle.includes('健康分 4/100'))
  assert.ok(deepTitle.includes('整段压缩 4 轮'))
  assert.equal(deepTitle.includes('下限'), false)
  assert.equal(deepTitle.includes('封顶'), false)
  assert.equal(deepTitle.includes('累计扣分'), false)
  // A score below 100 never rounds up into a perfect 100 (the 99.7 → 99 rule).
  const almostPerfect = model(pure, { p: 30, removed: 100 })
  assert.ok(almostPerfect.score > 99 && almostPerfect.score < 100)
  assert.equal(pure.scoreText(almostPerfect), '99')
  assert.equal(almostPerfect.level, 0)
  const partial = model(pure, { p: 80, health: null })
  assert.equal(pure.scoreText(partial), '—')
  assert.equal(pure.scoreTitle(partial, tZh), '暂不评分（数据未齐）')
  const unrated = model(pure, { p: 20, health: null })
  assert.equal(pure.scoreText(unrated), '—')
  assert.equal(pure.scoreTitle(unrated, tZh), '暂不评分（数据未齐）')
})

test('pill: status + score by default, optional labelled occupancy, full aria including peak', () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  const live = model(pure, {
    p: 41, comp: 1, prune: 38, removed: 100_000, storedPeak: 69,
    breakdown: { systemTokens: 1_940, toolsTokens: 9_663, messageTokens: 307_000 },
  })
  const status = pure.statusText(live, tZh)
  const score = pure.formatScoreValue(live.score)
  const off = pure.buildPillParts(live, tZh, false)
  assert.deepEqual([...off.map((p) => p.text)], ['上下文', status, score + ' 分'])
  assert.equal(off[2].noSep, true, 'score attaches to the status word')
  const on = pure.buildPillParts(live, tZh, true)
  assert.deepEqual([...on.map((p) => p.text)], ['上下文', status, score + ' 分', '占用 ~41%'])
  const aria = pure.buildPillAria(live, tZh, false)
  for (const phrase of [`状态：${status}`, `健康分 ${score}，满分 100`, '占用约 41%', '本次占用峰值 69%', '对话消息 ~307K，占窗口 29%', '压缩：整段 1 轮 · 删减 38 条']) {
    assert.ok(aria.includes(phrase), `pill aria should include ${phrase}`)
  }
  assert.equal(aria.includes('本次会话只降不升'), false, 'removed monotonic copy must stay out of aria')
  const partial = model(pure, { p: 80, health: null })
  const partialAria = pure.buildPillAria(partial, tZh, false)
  assert.ok(partialAria.includes('健康分暂时无法计算'))
  assert.deepEqual([...pure.buildPillParts(partial, tZh, false).map((p) => p.text)], ['上下文', '未评级'])
  const unrated = model(pure, { p: 20, health: null })
  assert.deepEqual([...pure.buildPillParts(unrated, tZh, false).map((p) => p.text)], ['上下文', '未评级'])
  assert.ok(pure.buildPillAria(unrated, tZh, false).includes('健康分暂时无法计算'))
})

test('occupancy bar: fills to the reported percent and keeps the used-minus-breakdown residual', () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  // Mirrors the reported screenshot: used ~651K/1M (62%), messages ~471K (45% of window),
  // heuristic breakdown ~483K, residual ~168K.
  const shot = pure.deriveModel(counts(1, 38), { contextWindow: WINDOW, pressureTokens: 650_875 }, {
    systemTokens: 1_938,
    toolsTokens: 9_663,
    messageTokens: 471_034,
  }, 69)
  assert.equal(shot.percent, 62)
  assert.equal(shot.messagesPercent, 45)
  const segments = pure.barSegments(shot)
  const total = segments.reduce((sum, segment) => sum + segment.width, 0)
  closeTo(total, 62, 'all segments add up to the reported 62%', 1e-9)
  const byKey = Object.fromEntries(segments.map((segment) => [segment.key, segment.width]))
  assert.ok(byKey.messages > 44 && byKey.messages < 46, `messages should be ~45% of the bar, got ${byKey.messages}`)
  assert.ok(byKey.other > 15 && byKey.other < 17, `other should be ~16% of the bar, got ${byKey.other}`)
  assert.ok(byKey.messages < 62, 'messages must not absorb the other used tokens')
  const title = pure.compositionTitle(shot, tZh)
  assert.ok(title.includes('其他 168,240'), `bar title should explain other tokens: ${title}`)
  const aria = pure.barNode(shot, tZh).props['aria-label']
  assert.ok(aria.includes('其他约 168K'), `bar aria should explain other tokens: ${aria}`)
})

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object' && node.props) return textOf(node.props.children)
  return ''
}
function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out }
  if (predicate(node)) out.push(node)
  if (node.props) findAll(node.props.children, predicate, out)
  return out
}
function classOf(node) { return String(node?.props?.className ?? '') }
function hasClass(node, name) { return classOf(node).split(/\s+/).includes(name) }
const seat = {
  panelRef: { current: null },
  panelId: 'p1', titleId: 't1', anchorName: '--a',
  onClose() {},
  handoffProps: {},
}
function renderSeat(overrides = {}) {
  return { ...seat, panelRef: { current: null }, handoffProps: {}, ...overrides }
}

test('panel body: verdict first, no deduction driver or monotonic copy, quiet evidence', () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  const live = model(pure, {
    p: 41, comp: 1, prune: 38, removed: 100_000, storedPeak: 69,
    breakdown: { systemTokens: 1_940, toolsTokens: 9_663, messageTokens: 307_000 },
  })
  const rows = pure.renderHealthBody(live, tZh, renderSeat())
  assert.ok(hasClass(rows[0], 'cth-verdict'), 'verdict must lead the body')
  assert.equal(rows[0].props['data-cth-verdict'], '')
  assert.ok(hasClass(rows[1], 'cth-ctx'))
  assert.ok(hasClass(rows[2], 'cth-compression'))
  assert.ok(hasClass(rows[3], 'cth-handoff-row'))
  assert.equal(rows.some((n) => classOf(n).includes('meta') || classOf(n).includes('hero')), false)
  const verdictText = textOf(rows[0])
  for (const phrase of ['健康分', pure.formatScoreValue(live.score), '/100', pure.statusText(live, tZh)]) {
    assert.ok(verdictText.includes(phrase), `verdict should include ${phrase}`)
  }
  assert.equal(verdictText.includes('本次会话只降不升'), false)
  assert.equal(verdictText.includes('累计扣'), false)
  assert.equal(findAll(rows[0], (n) => hasClass(n, 'cth-driver')).length, 0)
  const ctxText = textOf(rows[1])
  for (const phrase of ['已用', '~41%', '~430K', '/1M', '对话消息', '29%', '~307K']) {
    assert.ok(ctxText.includes(phrase), `context should include ${phrase}`)
  }
  const bar = findAll(rows[1], (n) => hasClass(n, 'cth-ctx-bar'))[0]
  assert.ok(bar, 'bar must be present')
  assert.equal(bar.props.role, 'img')
  assert.ok(bar.props['aria-label'].includes('已用约 41%'))
  assert.ok(bar.props['aria-label'].includes('其他约'))
  const pctNode = findAll(rows[1], (n) => hasClass(n, 'cth-ctx-percent'))[0]
  assert.equal(pctNode.props.title, '已用 41%（当前）· 会话峰值 69%（仅显示，不计入健康分）')
  const msgNode = findAll(rows[1], (n) => hasClass(n, 'cth-msg'))[0]
  assert.ok(msgNode.props.title.includes('占窗口 29%'), 'message hover title must include its window share')
  assert.equal(bar.props.children.length, 4, 'messages, system, tools and the residual other segment')
  assert.ok(bar.props.children.every((seg) => hasClass(seg, 'cth-ctx-seg')))
  const widthSum = bar.props.children.reduce((sum, seg) => sum + parseFloat(seg.props.style.width), 0)
  closeTo(widthSum, 41, 'bar segment widths sum to the reported occupancy percent', 1e-6)
  assert.ok(rows[1].props.title === undefined)
  // The removed driver line stays absent regardless of deductions.
  const onlyPrune = model(pure, { p: 20, prune: 25 })
  const pruneVerdict = textOf(pure.verdictNode(onlyPrune, tZh, renderSeat()))
  assert.equal(pruneVerdict.includes('累计扣'), false)
  assert.equal(pruneVerdict.includes('占用峰值'), false)
  // Missing health counts show unrated, never a guessed upper bound.
  const partial = model(pure, { p: 80, health: null })
  const partialVerdict = textOf(pure.verdictNode(partial, tZh, renderSeat()))
  assert.ok(partialVerdict.includes('—'))
  assert.ok(partialVerdict.includes('未评级'))
  assert.equal(partialVerdict.includes('≤'), false)
  // Unrated/loading show — and no driver.
  const unrated = model(pure, { p: 20, health: null })
  const unratedVerdict = pure.verdictNode(unrated, tZh, renderSeat())
  assert.ok(textOf(unratedVerdict).includes('—'))
  assert.ok(textOf(unratedVerdict).includes('未评级'))
  assert.equal(findAll(unratedVerdict, (n) => hasClass(n, 'cth-driver')).length, 0)
  const loading = pure.deriveModel(null, null, null, null)
  const loadingVerdict = pure.verdictNode(loading, tZh, renderSeat())
  assert.ok(textOf(loadingVerdict).includes('读取中…'))
  assert.equal(findAll(loadingVerdict, (n) => hasClass(n, 'cth-driver')).length, 0)
  // No floor cue: 4 compactions push the raw score above 100 but keep a smooth
  // positive health score and no 已封顶 marker.
  const capped = model(pure, { p: 19, comp: 4 })
  const cappedVerdict = pure.verdictNode(capped, tZh, renderSeat())
  assert.ok(textOf(cappedVerdict).includes('新会话'))
  assert.ok(textOf(cappedVerdict).includes('4'))
  assert.equal(textOf(cappedVerdict).includes('已封顶'), false)
  assert.equal(textOf(cappedVerdict).includes('累计扣'), false)
})

test('panel shell: sr-only title, health view only, no settings gear, close remains', () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  const live = model(pure, { p: 58 })
  const panel = pure.renderPanel(live, tZh, renderSeat())
  assert.equal(panel.props.role, 'dialog')
  assert.equal(panel.props['aria-labelledby'], 't1')
  assert.equal(panel.props['data-cth-view'], 'health')
  assert.equal(panel.props['data-cth-state'], 'ready')
  assert.equal(panel.props['data-cth-status'], 'rated')
  const title = findAll(panel, (n) => n.type === 'h2')[0]
  assert.ok(hasClass(title, 'cth-sr'))
  assert.equal(textOf(title), '上下文健康')
  assert.equal(findAll(panel, (n) => hasClass(n, 'cth-panel-head')).length, 0)
  const verdict = findAll(panel, (n) => hasClass(n, 'cth-verdict'))[0]
  assert.ok(verdict)
  assert.equal(findAll(verdict, (n) => n.props?.['data-context-health-settings'] !== undefined).length, 0)
  assert.ok(findAll(verdict, (n) => n.props?.['data-context-health-close'] !== undefined).length === 1)
  assert.equal(findAll(panel, (n) => hasClass(n, 'cth-setting-row')).length, 0)
})

test('plugin settings page: one switch, Host config mutation, and state feedback', async () => {
  const pure = loadInstrumented()
  const tZh = makeT(pure.zh)
  const ops = []
  const form = {
    state: { status: 'ready', value: { showPercent: false }, writable: true, revision: 7 },
    mutate: async (operations, revision) => { ops.push({ operations, revision }); return true },
  }
  const settings = pure.ContextHealthSettings({ t: tZh, view: 'page', form })
  assert.ok(settings.props['data-context-health-settings-page'] !== undefined)
  const rows = findAll(settings, (n) => hasClass(n, 'cth-setting-row'))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].props.role, 'switch')
  assert.equal(rows[0].props['aria-checked'], false)
  assert.ok(rows[0].props['aria-describedby'].includes('cth-settings-desc-'))
  assert.ok(textOf(settings).includes('在输入框下方显示占用百分比'))
  assert.ok(textOf(settings).includes('打开后，输入框下方的药丸会多显示当前占用百分比'))
  await rows[0].props.onClick()
  assert.equal(
    JSON.stringify(ops),
    JSON.stringify([{ operations: [{ op: 'set', path: ['showPercent'], value: true }], revision: 7 }]),
  )
  const onForm = {
    state: { status: 'ready', value: { showPercent: true }, writable: true, revision: 8 },
    mutate: async () => true,
  }
  const on = pure.ContextHealthSettings({ t: tZh, view: 'page', form: onForm })
  assert.equal(findAll(on, (n) => hasClass(n, 'cth-setting-row'))[0].props['aria-checked'], true)
  assert.equal(pure.ContextHealthSettings({ t: tZh, view: 'summary', form }).type, 'span')
})

test('README stays a focused user guide and documents the monotonic model and limits', () => {
  const readme = read('README.md')
  assert.ok(readme.length <= 12_500, 'README should stay focused (<= 12.5 KB)')
  for (const phrase of [
    '只降不升', '状态只会变差', '实际删除量', '线性', '0.20', '0.25', '72.9%',
    'CompactionBench', 'Beyond Token Savings', '只用于展示', '不进入健康分',
    '健康', '80–100', '留意', '60–79', '警戒', '26–59', '新会话', '0–25', '未评级',
    '| 风险 | 0 | 15 | 30 | 63 | 120 | 140 |',
    '69.3%', 'scale = 60', 'shape = 5/3', '100 × exp(−(风险 / 60)^(5/3))',
    '每多 1 轮再 +20', '会话峰值', '插件设置', '1 轮', '2 轮',
    '4 轮及以上压缩必须交接', '低于 5', '删减 38 条', '对话消息 29%',
    '失败压缩', '继承', '交接', '不会自动发送',
    '末尾单独要求新会话只记录', '只记录、不要做任何改动',
  ]) assert.ok(readme.includes(phrase), `README should include ${phrase}`)
  for (const banned of ['95%', '41–59', '加权健康分', '权重 60', '- 加权', '100% 占用无历史时正好 40', '已封顶', '下限 0', '健康分仍为 0', '原始扣分 ≤ 75', '1 轮=警戒、2 轮=新会话', '齿轮', '轮段占用', '峰值溢出', '0/8/16/25', 'dsh-context-health.segment']) {
    assert.equal(readme.includes(banned), false, `README must not retain old model phrase ${banned}`)
  }
})
