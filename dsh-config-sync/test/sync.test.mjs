import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  buildPlan,
  buildUploadManifest,
  executeAction,
  isManagedPluginBundle,
  normalizeExcludedPlugins,
  setConfiguredPluginExclusions,
} from '../index.js'

// readLocalDshSettings reads preference files from DSH_HOME. Point it at an
// empty directory so the unit tests never touch the real desktop profile.
const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-config-sync-test-'))
process.env.DSH_HOME = emptyHome
test.after(() => fs.rmSync(emptyHome, { recursive: true, force: true }))

function bundle(name, options = {}) {
  const version = options.version ?? '1.0.0'
  const official = options.official ?? false
  const optional = options.optional ?? false
  const installed = options.installed ?? true
  const enabled = options.enabled ?? true
  const result = {
    name,
    official,
    optional,
    installed,
    enabled,
    removable: true,
    availability: options.availability ?? (installed ? 'profile' : 'installation'),
    version,
    meta: { title: { zh: options.title ?? name, en: options.title ?? name } },
    rows: [],
    overrides: [],
  }
  if (options.source !== null && !official) result.source = options.source ?? `${name}@${version}`
  return result
}

function cloudPlugin(name, options = {}) {
  const version = options.version ?? '1.0.0'
  return {
    name,
    title: options.title ?? name,
    version,
    enabled: options.enabled ?? true,
    source: { kind: 'npm', label: '插件市场', spec: `${name}@${version}` },
  }
}

function manifest(plugins = [], pluginSettings = {}) {
  return {
    format: 1,
    generatedAt: '2026-12-29T00:00:00.000Z',
    plugins,
    dshSettings: {},
    pluginSettings,
  }
}

function snapshot(rows = []) {
  return { rows, config: () => undefined }
}

function plan(nextManifest, bundles, snap = snapshot()) {
  return buildPlan({}, nextManifest, new Map(bundles.map((item) => [item.name, item])), snap)
}

test('managed plugins include every installed plugin and the sync plugin itself, even when disabled', () => {
  assert.equal(isManagedPluginBundle(bundle('@local/dsh-config-sync', { version: '0.8.0' })), true)
  assert.equal(isManagedPluginBundle(bundle('@local/dsh-gitsnap', { enabled: false })), true)
  assert.equal(isManagedPluginBundle(bundle('@local/dsh-agent-live', { enabled: false })), true)
  assert.equal(isManagedPluginBundle(bundle('@agents-anywhere/dsh-bridge-next', { enabled: false })), false)
  assert.equal(isManagedPluginBundle(bundle('@deepseek-ai/dsh-base', { official: true })), false)
  // Shipped optional bundles count only while selected; they are not profile
  // dependencies. Once installed, disabled still counts via installed=true.
  assert.equal(isManagedPluginBundle(bundle('dshmarket', {
    official: true,
    optional: true,
    installed: false,
    enabled: true,
    version: '1.88.3',
  })), true)
  assert.equal(isManagedPluginBundle(bundle('dshmarket', {
    official: true,
    optional: true,
    installed: false,
    enabled: false,
    version: '1.88.3',
  })), false)
  assert.equal(isManagedPluginBundle(bundle('dshmarket', {
    official: true,
    optional: true,
    installed: true,
    enabled: false,
    version: '1.88.3',
  })), true)
})

test('default exclusion hides local taskQuad plugin; excludePlugins can override it', () => {
  const taskQuad = bundle('@local/dsh-taskquad-todo', {
    version: '0.2.0',
    source: 'link:D:\\Tools\\projects\\taskQuad\\dsh-taskquad-todo',
  })
  assert.equal(isManagedPluginBundle(taskQuad), false)
  assert.deepEqual(normalizeExcludedPlugins(undefined), ['@local/dsh-taskquad-todo'])
  assert.deepEqual(normalizeExcludedPlugins([' @local/a ', '', 42, '@local/a']), ['@local/a'])

  setConfiguredPluginExclusions([])
  assert.equal(isManagedPluginBundle(taskQuad), true)
  setConfiguredPluginExclusions(['@local/dsh-taskquad-todo'])
  assert.equal(isManagedPluginBundle(taskQuad), false)
})

test('diff includes disabled local-only plugins and installs missing disabled plugins switched off', () => {
  const bundles = [
    bundle('@local/dsh-config-sync', { version: '0.8.0', title: '个人配置同步' }),
    bundle('@local/dsh-gitsnap', { version: '2.9.0', title: 'GitSnap 快照', source: 'link:D:\\tools\\dsh-gitsnap' }),
    bundle('@local/dsh-quick-switch', { version: '1.0.0', title: '快捷切换', source: 'link:D:\\tools\\dsh-quick-switch' }),
    bundle('@local/dsh-taskquad-todo', { version: '0.2.0', title: '快速待办（taskQuad）', source: 'link:D:\\Tools\\projects\\taskQuad\\dsh-taskquad-todo' }),
    bundle('dsh-live-compact', { version: '1.2.2', enabled: false }),
    bundle('dsh-whale-widget', { version: '0.4.3', enabled: false }),
    bundle('@local/dsh-agent-live', { version: '0.11.0', title: '智能体直播', enabled: false }),
    bundle('@local/dsh-turn-notify', { version: '0.6.1', enabled: false }),
    bundle('billion-context', { version: '0.1.219', enabled: false }),
    bundle('dsh-context', { version: '0.99.0', title: '上下文洞察' }),
  ]
  const remote = manifest([
    cloudPlugin('@local/dsh-agent-live', { version: '0.11.0', title: '智能体直播', enabled: false }),
    cloudPlugin('@local/dsh-turn-notify', { version: '0.6.1', enabled: true }),
    cloudPlugin('dsh-context', { version: '0.97.0', title: '上下文洞察', enabled: true }),
    cloudPlugin('billion-context', { version: '0.2.0', enabled: false }),
    cloudPlugin('dsh-portable', { version: '0.1.11', title: '整机迁移', enabled: true }),
    cloudPlugin('ghost-closed', { version: '1.0.0', title: '从未安装的关闭插件', enabled: false }),
  ])

  const result = plan(remote, bundles)
  const ids = result.rows.map((row) => row.id)
  const byId = new Map(result.rows.map((row) => [row.id, row]))

  // A disabled plugin still compares and updates its version; only a real
  // enabled-state mismatch creates an enable/disable row.
  assert.ok(ids.includes('plugin:version:dsh-context'))
  assert.ok(ids.includes('plugin:version:billion-context'))
  assert.ok(ids.includes('plugin:enabled:@local/dsh-turn-notify'))
  assert.equal(ids.includes('plugin:enabled:@local/dsh-agent-live'), false)

  // Missing enabled plugin keeps existing install semantics.
  assert.equal(result.actions.get('plugin:install:dsh-portable').type, 'plugin-install')
  assert.equal(result.actions.get('plugin:install:dsh-portable').enabled, true)
  // Missing disabled plugin is installed with enabled=false.
  const closedInstall = byId.get('plugin:install:ghost-closed')
  assert.ok(closedInstall)
  assert.match(closedInstall.remote, /默认关闭/)
  assert.equal(closedInstall.choiceLabels.remote, '安装（默认关闭）')
  assert.equal(result.actions.get('plugin:install:ghost-closed').type, 'plugin-install')
  assert.equal(result.actions.get('plugin:install:ghost-closed').enabled, false)

  for (const name of ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch', 'dsh-live-compact', 'dsh-whale-widget']) {
    const row = byId.get(`plugin:cloud-missing:${name}`)
    assert.ok(row, `missing local-only row for ${name}`)
    assert.equal(row.actionable, false)
    assert.equal(row.severity, 'difference')
    assert.equal(row.remote, '云端未收录')
    assert.equal(result.actions.has(row.id), false)
  }
  assert.equal(ids.some((id) => id.includes('@local/dsh-taskquad-todo')), false)
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-gitsnap').title, 'GitSnap 快照')
  assert.equal(byId.get('plugin:cloud-missing:dsh-live-compact').local, '1.2.2')
  assert.match(byId.get('plugin:cloud-missing:dsh-live-compact').subtitle, /已关闭/)
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-quick-switch').title, '快捷切换')
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-config-sync').title, '个人配置同步')
})

test('save publishes every installed plugin, including disabled ones and their settings', async () => {
  const bundles = [
    bundle('@local/dsh-config-sync', { version: '0.8.0', title: '个人配置同步' }),
    bundle('@local/dsh-gitsnap', { version: '2.9.0', title: 'GitSnap 快照' }),
    bundle('@local/dsh-quick-switch', { version: '1.0.0', title: '快捷切换' }),
    bundle('@local/dsh-taskquad-todo', { version: '0.2.0', title: '快速待办（taskQuad）', source: 'link:D:\\Tools\\projects\\taskQuad\\dsh-taskquad-todo' }),
    bundle('@local/dsh-agent-live', { version: '0.11.0', title: '智能体直播', enabled: false }),
    bundle('dsh-live-compact', { version: '1.2.2', enabled: false }),
    bundle('dsh-whale-widget', { version: '0.4.3', enabled: false }),
    bundle('billion-context', { version: '0.1.219', enabled: false }),
    bundle('dsh-mobile-plugin', {
      version: '0.5.222',
      enabled: false,
      source: 'https://registry.npmjs.org/dsh-mobile-plugin/-/dsh-mobile-plugin-0.5.222.tgz',
    }),
    bundle('dshmarket', {
      official: true,
      optional: true,
      installed: false,
      enabled: true,
      version: '1.88.3',
      title: '插件市场',
    }),
  ]
  const schema = { dict: { theme: { meta: { default: 'naruto' } } } }
  const snap = snapshot([{
    entry: {
      options: {
        id: 'dsh-agent-live',
        name: '@local/dsh-agent-live',
        config: { theme: 'owl' },
      },
      fiber: { runtime: { Config: schema } },
    },
    inherited: {},
    override: {},
  }])
  // readLocalDshSettings looks up DSH targets through snapshot.config; returning
  // undefined leaves all DSH settings absent from this focused fixture.
  snap.config = () => undefined
  const base = manifest([
    cloudPlugin('ghost-plugin', { version: '1.0.0', enabled: true }),
  ], {
    'ghost-plugin': { theme: 'dark' },
  })
  const { next } = await buildUploadManifest(
    base,
    new Map(bundles.map((item) => [item.name, item])),
    snap,
    false,
    undefined,
  )

  const names = ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch', '@local/dsh-agent-live', 'dsh-live-compact', 'dsh-whale-widget', 'billion-context', 'dsh-mobile-plugin', 'dshmarket']
  assert.deepEqual(next.plugins.map((plugin) => plugin.name), names)
  const byName = new Map(next.plugins.map((plugin) => [plugin.name, plugin]))
  for (const enabledName of ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch', 'dshmarket']) {
    assert.equal(byName.get(enabledName).enabled, true)
  }
  for (const disabledName of ['@local/dsh-agent-live', 'dsh-live-compact', 'dsh-whale-widget', 'billion-context', 'dsh-mobile-plugin']) {
    assert.equal(byName.get(disabledName).enabled, false, `${disabledName} should stay disabled`)
  }
  assert.equal(byName.get('@local/dsh-config-sync').version, '0.8.0')
  assert.equal(byName.get('@local/dsh-gitsnap').title, 'GitSnap 快照')
  assert.equal(byName.get('@local/dsh-gitsnap').source.spec, '@local/dsh-gitsnap@2.9.0')
  assert.equal(byName.get('dsh-mobile-plugin').source.kind, 'npm')
  assert.equal(byName.get('dsh-mobile-plugin').source.spec, 'dsh-mobile-plugin@0.5.222')
  assert.equal(byName.get('dshmarket').source.kind, 'official')
  assert.equal(next.plugins.some((plugin) => plugin.name === 'ghost-plugin'), false)
  assert.equal(next.plugins.some((plugin) => plugin.name === '@local/dsh-taskquad-todo'), false)
  // A disabled plugin keeps its real configuration as well.
  assert.equal(next.pluginSettings['@local/dsh-agent-live'].theme, 'owl')

  // A fresh computer with none of these bundles gets install rows for every
  // plugin in the snapshot, including closed ones; closed ones stay off.
  const fresh = plan(next, [], snap)
  const freshIds = fresh.rows.map((row) => row.id)
  for (const name of names) {
    assert.ok(freshIds.includes(`plugin:install:${name}`), `fresh plan should install ${name}`)
  }
  for (const disabledName of ['@local/dsh-agent-live', 'dsh-live-compact', 'dsh-whale-widget', 'billion-context', 'dsh-mobile-plugin']) {
    const action = fresh.actions.get(`plugin:install:${disabledName}`)
    assert.equal(action.type, 'plugin-install')
    assert.equal(action.enabled, false, `${disabledName} should install disabled`)
  }
  assert.equal(fresh.actions.get('plugin:install:@local/dsh-gitsnap').enabled, true)
})

test('install action passes the recorded enabled state to pluginManager', async () => {
  const calls = []
  const ctx = {
    pluginManager: {
      async installBundle(spec, options) {
        calls.push({ spec, options })
        return { changed: true, application: 'applied' }
      },
    },
  }
  const disabled = await executeAction(ctx, {
    type: 'plugin-install',
    name: 'ghost-closed',
    version: '1.0.0',
    spec: 'ghost-closed@1.0.0',
    sourceKind: 'npm',
    enabled: false,
  })
  const enabled = await executeAction(ctx, {
    type: 'plugin-install',
    name: 'ghost-open',
    version: '1.0.0',
    spec: 'ghost-open@1.0.0',
    sourceKind: 'npm',
    enabled: true,
  })
  assert.equal(calls[0].options.enabled, false)
  assert.equal(calls[0].options.saveExact, true)
  assert.equal(calls[1].options.enabled, true)
  assert.deepEqual(disabled.installed, 1)
  assert.deepEqual(enabled.installed, 1)
})
