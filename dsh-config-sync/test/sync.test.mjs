import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  buildPlan,
  buildUploadManifest,
  isManagedPluginBundle,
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

function snapshot() {
  return { rows: [], config: () => undefined }
}

function plan(nextManifest, bundles) {
  return buildPlan({}, nextManifest, new Map(bundles.map((item) => [item.name, item])), snapshot())
}

test('managed plugins are enabled only and include the sync plugin itself', () => {
  assert.equal(isManagedPluginBundle(bundle('@local/dsh-config-sync', { version: '0.7.0' })), true)
  assert.equal(isManagedPluginBundle(bundle('@local/dsh-gitsnap', { enabled: false })), false)
  assert.equal(isManagedPluginBundle(bundle('@agents-anywhere/dsh-bridge-next')), false)
  assert.equal(isManagedPluginBundle(bundle('@deepseek-ai/dsh-base', { official: true })), false)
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
})

test('diff includes enabled local-only plugins without inventing a cloud action', () => {
  const bundles = [
    bundle('@local/dsh-config-sync', { version: '0.7.0', title: '个人配置同步' }),
    bundle('@local/dsh-gitsnap', { version: '2.9.0', title: 'GitSnap 快照', source: 'link:D:\\tools\\dsh-gitsnap' }),
    bundle('@local/dsh-quick-switch', { version: '1.0.0', title: '快捷切换', source: 'link:D:\\tools\\dsh-quick-switch' }),
    bundle('dsh-live-compact', { version: '1.2.2', enabled: false }),
    bundle('@local/dsh-agent-live', { version: '0.11.0', title: '智能体直播', enabled: false }),
    bundle('dsh-context', { version: '0.99.0', title: '上下文洞察' }),
  ]
  const remote = manifest([
    cloudPlugin('@local/dsh-agent-live', { version: '0.11.0', title: '智能体直播', enabled: true }),
    cloudPlugin('dsh-context', { version: '0.97.0', title: '上下文洞察', enabled: true }),
    cloudPlugin('dsh-portable', { version: '0.1.11', title: '整机迁移', enabled: true }),
    cloudPlugin('billion-context', { version: '0.1.219', enabled: false }),
  ])

  const result = plan(remote, bundles)
  const ids = result.rows.map((row) => row.id)
  const byId = new Map(result.rows.map((row) => [row.id, row]))

  assert.ok(ids.includes('plugin:enabled:@local/dsh-agent-live'))
  assert.ok(ids.includes('plugin:version:dsh-context'))
  assert.ok(ids.includes('plugin:install:dsh-portable'))
  for (const name of ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch']) {
    const row = byId.get(`plugin:cloud-missing:${name}`)
    assert.ok(row, `missing local-only row for ${name}`)
    assert.equal(row.actionable, false)
    assert.equal(row.severity, 'difference')
    assert.equal(row.remote, '云端未收录')
    assert.equal(result.actions.has(row.id), false)
  }
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-gitsnap').title, 'GitSnap 快照')
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-gitsnap').local, '2.9.0')
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-quick-switch').title, '快捷切换')
  assert.equal(byId.get('plugin:cloud-missing:@local/dsh-config-sync').title, '个人配置同步')

  assert.equal(ids.includes('plugin:cloud-missing:dsh-live-compact'), false)
  assert.equal(ids.some((id) => id.includes('billion-context')), false)
  assert.equal(ids.length, 6)
})

test('save publishes enabled local plugins, includes itself, and drops disabled or cloud-only ones', async () => {
  const bundles = [
    bundle('@local/dsh-config-sync', { version: '0.7.0', title: '个人配置同步' }),
    bundle('@local/dsh-gitsnap', { version: '2.9.0', title: 'GitSnap 快照' }),
    bundle('@local/dsh-quick-switch', { version: '1.0.0', title: '快捷切换' }),
    bundle('dsh-live-compact', { version: '1.2.2', enabled: false }),
    bundle('dshmarket', {
      official: true,
      optional: true,
      installed: false,
      enabled: true,
      version: '1.88.3',
      title: '插件市场',
    }),
  ]
  const base = manifest([
    cloudPlugin('dsh-live-compact', { version: '1.2.2', enabled: false }),
    cloudPlugin('ghost-plugin', { version: '1.0.0', enabled: true }),
  ], {
    'dsh-live-compact': { maxTurns: 5 },
    'ghost-plugin': { theme: 'dark' },
  })
  const { next } = await buildUploadManifest(
    base,
    new Map(bundles.map((item) => [item.name, item])),
    snapshot(),
    false,
    undefined,
  )

  assert.deepEqual(
    next.plugins.map((plugin) => plugin.name),
    ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch', 'dshmarket'],
  )
  assert.ok(next.plugins.every((plugin) => plugin.enabled === true))
  assert.deepEqual(next.pluginSettings, {})
  assert.equal(next.plugins.find((plugin) => plugin.name === '@local/dsh-config-sync').version, '0.7.0')
  assert.equal(next.plugins.find((plugin) => plugin.name === '@local/dsh-gitsnap').title, 'GitSnap 快照')
  assert.equal(next.plugins.find((plugin) => plugin.name === '@local/dsh-gitsnap').source.spec, '@local/dsh-gitsnap@2.9.0')
  assert.equal(next.plugins.find((plugin) => plugin.name === 'dshmarket').source.kind, 'official')

  // A fresh computer with none of these bundles gets an install row for every
  // enabled cloud plugin, including the sync plugin and the newly published
  // local-only plugins.
  const fresh = plan(next, [])
  const ids = fresh.rows.map((row) => row.id)
  for (const name of ['@local/dsh-config-sync', '@local/dsh-gitsnap', '@local/dsh-quick-switch', 'dshmarket']) {
    assert.ok(ids.includes(`plugin:install:${name}`), `fresh plan should install ${name}`)
  }
  assert.equal(ids.length, 4)
  assert.equal(fresh.groups.length, 1)
  assert.equal(fresh.groups[0].id, 'plugins')
})
