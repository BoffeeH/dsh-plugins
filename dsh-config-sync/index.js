/**
 * @local/dsh-config-sync — Host half.
 *
 * Reads a public GitHub data repository, compares its whitelisted plugin and
 * settings state with this computer, and applies the user's explicit choices.
 * Checking is read-only; an explicit, confirmed upload can push this computer's
 * whitelisted local state back to the repository. It never restarts DSH.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import {
  NOTIFICATION_FIELDS,
  deepEqual,
  formatAgentLiveTheme,
  formatBool,
  formatContentSummary,
  formatDesktopTheme,
  formatIndexes,
  formatLocale,
  formatMaxChars,
  formatMilliseconds,
  formatModel,
  formatModels,
  formatPerformance,
  formatReasoning,
  formatSeconds,
  formatTargetLength,
  formatTranscript,
  humanError,
  summarizeWhaleBubble,
  summarizeWhaleSize,
  summarizeWhaleUsage,
} from './lib/core.js'

export const name = 'dsh-config-sync'
export const inject = ['webServer', 'pluginManager', 'configEditor']

// DSH injects the schemastery instance at runtime; plain `node --test` does not
// have it. Keeping the fallback lets the Host logic and tests load without the
// DSH runtime while still exposing a real plugin Config inside DSH.
let Schema = null
try {
  const loaded = await import('@deepseek-ai/schemastery')
  Schema = loaded?.default ?? loaded ?? null
} catch {}

export const Config = Schema
  ? Schema.object({
      excludePlugins: Schema.array(Schema.string())
        .default(['@local/dsh-taskquad-todo'])
        .description('不参与个人配置同步的插件包名：不检查、不保存、不安装；插件本身仍正常工作和启用。'),
    })
  : undefined

const ROUTE_BASE = '/dsh-config-sync'
const CONFIG_PATH = 'Config/sync.json'
const GLOBAL_AGENTS_PATH = 'Config/AGENTS.md'
const DEFAULT_REPO_URL = 'https://github.com/BoffeeH/dsh-config'
const DEFAULT_PLUGIN_REPO = 'https://github.com/BoffeeH/dsh-plugins'
const DEFAULT_BRANCH = 'main'
const STATE_FILE_NAME = '.dsh-config-sync.json'
const BACKUP_DIR_NAME = 'dsh-config-sync'
const MAX_MANIFEST_BYTES = 4 * 1024 * 1024
const MAX_BODY_BYTES = 256 * 1024

const DEFAULT_PLUGIN_SETTINGS = {
  agentLiveTheme: 'naruto',
  contextHealthShowPercent: false,
  turnNotifyMaxChars: 50,
  turnNotifyIdleSeconds: 180,
  pluginMarketIndexes: [],
}

let runtimeHome = null

class RepoError extends Error {
  constructor(userMessage, cause, code) {
    super(userMessage, cause === undefined ? undefined : { cause })
    this.name = 'RepoError'
    this.userMessage = userMessage
    this.code = code
  }
}

function dshHome() {
  return runtimeHome || process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function stateFilePath() {
  return path.join(dshHome(), STATE_FILE_NAME)
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    return undefined
  }
}

function readJsonObject(file) {
  const value = readJsonFile(file)
  return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

function writeTextFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(temporary, text, { encoding: 'utf8', mode: 0o600 })
    try {
      fs.renameSync(temporary, file)
    } catch {
      fs.copyFileSync(temporary, file)
      fs.rmSync(temporary, { force: true })
    }
  } catch (error) {
    fs.rmSync(temporary, { force: true })
    throw error
  }
}

function writeJsonFile(file, value) {
  writeTextFile(file, `${JSON.stringify(value, null, 2)}\n`)
}

function normalizeRepoUrl(input) {
  const raw = String(input ?? '').trim().replace(/^git\+/, '')
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new RepoError('配置地址需要是 GitHub 地址，例如 https://github.com/BoffeeH/dsh-config')
  }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') {
    throw new RepoError('配置地址需要是 GitHub 地址，例如 https://github.com/BoffeeH/dsh-config')
  }
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts.length !== 2) {
    throw new RepoError('配置地址需要写成 https://github.com/账号/名称')
  }
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/, '')
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new RepoError('配置地址里有不支持的字符，请检查配置地址。')
  }
  return { owner, repo, url: `https://github.com/${owner}/${repo}` }
}

function normalizeBranch(input) {
  const branch = String(input ?? '').trim()
  if (!branch) throw new RepoError('分支不能为空。')
  if (branch.length > 120 || !/^[A-Za-z0-9._/-]+$/.test(branch) || branch.includes('..') || branch.startsWith('/') || branch.endsWith('/')) {
    throw new RepoError('分支名不合法，请填写例如 main 这样的分支名。')
  }
  return branch
}

function readLocalState() {
  const raw = readJsonObject(stateFilePath())
  let repoUrl = DEFAULT_REPO_URL
  let branch = DEFAULT_BRANCH
  if (raw && typeof raw.repoUrl === 'string') {
    try {
      repoUrl = normalizeRepoUrl(raw.repoUrl).url
    } catch {
      repoUrl = DEFAULT_REPO_URL
    }
  }
  if (raw && typeof raw.branch === 'string') {
    try {
      branch = normalizeBranch(raw.branch)
    } catch {
      branch = DEFAULT_BRANCH
    }
  }
  return {
    repoUrl,
    branch,
    syncGlobalAgents: raw?.syncGlobalAgents === true,
    lastResult: raw && raw.lastResult && typeof raw.lastResult === 'object' ? raw.lastResult : null,
    lastBackup: raw && typeof raw.lastBackup === 'string' ? raw.lastBackup : null,
  }
}

function writeLocalState(next) {
  writeJsonFile(stateFilePath(), {
    repoUrl: next.repoUrl,
    branch: next.branch,
    syncGlobalAgents: next.syncGlobalAgents === true,
    lastResult: next.lastResult ?? null,
    lastBackup: next.lastBackup ?? null,
  })
}

function runExecutable(file, args, options) {
  return new Promise((resolve, reject) => {
    execFile(file, args, {
      encoding: 'utf8',
      timeout: 45_000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      ...options,
    }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout
        error.stderr = stderr
        reject(error)
        return
      }
      resolve(stdout)
    })
  })
}

function makeTreeWritable(directory) {
  let entries
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const target = path.join(directory, entry.name)
    try {
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        makeTreeWritable(target)
        fs.chmodSync(target, 0o777)
      } else {
        fs.chmodSync(target, 0o666)
      }
    } catch {
      // A locked or vanished entry is retried by the next rmSync pass.
    }
  }
}

function removeTemporaryDirectory(directory) {
  if (!directory) return
  try {
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 })
    return
  } catch (firstError) {
    makeTreeWritable(directory)
    try {
      fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
      return
    } catch (finalError) {
      // Cleanup is best effort once the actual work has already succeeded.
      console.warn(`[dsh-config-sync] temporary folder cleanup failed for ${directory}: ${humanError(finalError)}`)
      void firstError
    }
  }
}

function cleanupStaleTemporaryDirectories() {
  try {
    const now = Date.now()
    for (const entry of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      if (!/^dsh-config-sync-(?:push-)?/.test(entry.name)) continue
      const target = path.join(os.tmpdir(), entry.name)
      try {
        const stat = fs.statSync(target)
        if (now - stat.mtimeMs > 24 * 60 * 60 * 1000) removeTemporaryDirectory(target)
      } catch {
        // Another cleanup or a transient stat failure; leave it alone.
      }
    }
  } catch {
    // A missing/unreadable temp root is not an error for the save operation.
  }
}

function isNotFoundError(error) {
  const text = `${error?.stderr ?? ''}\n${error?.stdout ?? ''}\n${error?.message ?? ''}`
  return /\b404\b/.test(text) || /not found/i.test(text) || /no such file/i.test(text)
}

function missingFileError(relativePath) {
  return new RepoError(`云端配置里找不到 ${relativePath}，请确认配置地址和分支。`, undefined, 'not-found')
}

async function fetchWithCurl(url, relativePath, maxTimeSeconds = 25, extraArgs = []) {
  const curl = process.platform === 'win32' ? 'curl.exe' : 'curl'
  const args = ['-fsSL', '--max-time', String(Math.max(1, Math.ceil(maxTimeSeconds))), ...extraArgs]
  if (process.platform === 'win32') args.push('--ssl-no-revoke')
  args.push(url)
  try {
    return await runExecutable(curl, args)
  } catch (error) {
    if (isNotFoundError(error)) {
      throw missingFileError(relativePath)
    }
    throw error
  }
}

async function fetchWithGit(owner, repo, branch, relativePath, timeoutMs = 60_000) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-config-sync-'))
  try {
    await runExecutable('git', [
      'clone', '--quiet', '--depth', '1', '--branch', branch,
      `https://github.com/${owner}/${repo}.git`, directory,
    ], {
      timeout: timeoutMs,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
    const file = path.join(directory, ...relativePath.split('/'))
    try {
      return fs.readFileSync(file, 'utf8')
    } catch {
      throw missingFileError(relativePath)
    }
  } finally {
    removeTemporaryDirectory(directory)
  }
}

async function fetchGitHubBranchCommit(owner, repo, branch, timeoutMs = 12_000) {
  const output = await runExecutable('git', [
    'ls-remote', `https://github.com/${owner}/${repo}.git`, `refs/heads/${branch}`,
  ], {
    timeout: timeoutMs,
    env: gitPushEnvironment(),
  })
  const match = /^([0-9a-f]{40})\s+refs\/heads\//m.exec(output)
  if (!match) throw new RepoError('无法读取云端配置分支的最新提交。')
  return match[1]
}

async function fetchRepositoryText(repoUrl, branch, relativePath = CONFIG_PATH) {
  const { owner, repo } = normalizeRepoUrl(repoUrl)
  const filePath = relativePath.split('/').map(encodeURIComponent).join('/')
  let lastError
  const deadline = Date.now() + 25_000
  const remainingMs = () => Math.max(800, deadline - Date.now())

  // The raw CDN can keep serving an old branch snapshot for a long time. Read
  // through the contents API (which returns the current branch content), then
  // fall back to raw-at-commit and finally a fresh clone.
  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`
    return await fetchWithCurl(apiUrl, relativePath, Math.min(8, remainingMs() / 1000), [
      '-H', 'User-Agent: dsh-config-sync/0.6.0',
      '-H', 'Accept: application/vnd.github.raw+json',
      '-H', 'Cache-Control: no-cache',
    ])
  } catch (error) {
    if (error instanceof RepoError) throw error
    lastError = error
  }

  let commit
  try {
    commit = await fetchGitHubBranchCommit(owner, repo, branch, Math.min(12_000, remainingMs()))
  } catch (error) {
    lastError = error
  }
  if (commit) {
    try {
      const rawAtCommit = `https://raw.githubusercontent.com/${owner}/${repo}/${commit}/${filePath}?t=${Date.now()}`
      return await fetchWithCurl(rawAtCommit, relativePath, Math.min(8, remainingMs() / 1000))
    } catch (error) {
      if (error instanceof RepoError) throw error
      lastError = error
    }
  }

  try {
    return await fetchWithGit(owner, repo, branch, relativePath, Math.min(20_000, remainingMs()))
  } catch (error) {
    if (error instanceof RepoError) throw error
    lastError = error
  }

  throw new RepoError('云端配置无法访问。请检查网络，或确认配置地址和分支；私有配置暂不支持。', lastError)
}

async function fetchOptionalRepositoryText(repoUrl, branch, relativePath) {
  try {
    return await fetchRepositoryText(repoUrl, branch, relativePath)
  } catch (error) {
    if (error instanceof RepoError && error.code === 'not-found') return undefined
    throw error
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function normalizePluginSource(source, name, version) {
  if (!isObject(source) || typeof source.kind !== 'string') {
    throw new RepoError(`云端配置清单里的插件「${name}」缺少来源信息，已停止同步。`)
  }
  const kind = source.kind
  if (kind === 'official') {
    return { kind, label: typeof source.label === 'string' && source.label ? source.label : '官方自带', spec: null }
  }
  if (kind === 'npm') {
    const spec = typeof source.spec === 'string' ? source.spec.trim() : ''
    if (!spec || spec !== `${name}@${version}`) {
    throw new RepoError(`云端配置清单里插件「${name}」的市场来源和版本不一致，已停止同步。`)
    }
    return { kind, label: typeof source.label === 'string' && source.label ? source.label : '插件市场', spec }
  }
  if (kind === 'git') {
    const spec = typeof source.spec === 'string' ? source.spec.trim() : ''
    const valid = /^git\+https:\/\/github\.com\/BoffeeH\/[A-Za-z0-9_.-]+\.git#[0-9a-f]{40}(?:&path:\/[A-Za-z0-9_./-]+)?$/.test(spec)
    if (!valid) {
    throw new RepoError(`云端配置清单里插件「${name}」的安装来源不受支持；只允许 BoffeeH 插件来源的固定提交。`)
    }
    return { kind, label: typeof source.label === 'string' && source.label ? source.label : 'GitHub 插件索引', spec }
  }
    throw new RepoError(`云端配置清单里插件「${name}」的来源类型不受支持，已停止同步。`)
}

function validateManifest(value) {
  if (!isObject(value)) throw new RepoError('云端配置里的同步内容不是有效格式。')
  if (value.format !== 1) throw new RepoError('云端配置里的同步内容版本不受支持，请更新同步插件。')
  if (!Array.isArray(value.plugins)) throw new RepoError('云端配置里的同步内容缺少插件清单。')
  if (value.dshSettings !== undefined && !isObject(value.dshSettings)) throw new RepoError('云端配置里的 DSH 设置格式不对。')
  if (value.pluginSettings !== undefined && !isObject(value.pluginSettings)) throw new RepoError('云端配置里的插件设置格式不对。')

  const plugins = value.plugins.map((entry, index) => {
    if (!isObject(entry) || typeof entry.name !== 'string' || !entry.name) {
      throw new RepoError(`云端配置清单第 ${index + 1} 个插件缺少包名。`)
    }
    if (typeof entry.version !== 'string' || !entry.version) {
      throw new RepoError(`云端配置清单里的插件「${entry.name}」缺少版本号。`)
    }
    if (typeof entry.enabled !== 'boolean') {
      throw new RepoError(`云端配置清单里的插件「${entry.name}」缺少启用状态。`)
    }
    return {
      name: entry.name,
      title: typeof entry.title === 'string' && entry.title ? entry.title : entry.name,
      version: entry.version,
      enabled: entry.enabled,
      source: normalizePluginSource(entry.source, entry.name, entry.version),
    }
  })

  const pluginSettings = { ...(value.pluginSettings ?? {}) }
  // Older manifests kept this plugin's file-backed preferences in a separate
  // top-level block. Fold it into pluginSettings so it is treated like every
  // other online plugin's personalization.
  if (!Object.hasOwn(pluginSettings, 'dsh-whale-widget') && isObject(value.whaleSettings)) {
    pluginSettings['dsh-whale-widget'] = value.whaleSettings
  }

  return {
    format: 1,
    generatedAt: typeof value.generatedAt === 'string' ? value.generatedAt : null,
    plugins,
    dshSettings: value.dshSettings ?? {},
    pluginSettings,
  }
}

async function fetchManifest(repoUrl, branch) {
  let text
  try {
    text = await fetchRepositoryText(repoUrl, branch)
  } catch (error) {
    throw error instanceof RepoError ? error : new RepoError('云端配置无法访问。请检查网络，或确认配置地址和分支。', error)
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_MANIFEST_BYTES) {
    throw new RepoError('云端配置里的同步内容太大，已停止读取。')
  }
  let parsed
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new RepoError('云端配置里的同步内容看不懂（Config/sync.json 不是有效 JSON）。')
  }
  return validateManifest(parsed)
}

function baseManifestOf(manifest) {
  return JSON.parse(JSON.stringify({
    format: metaValue(manifest, 'format', 1),
    generatedAt: manifest.generatedAt ?? null,
    plugins: manifest.plugins ?? [],
    dshSettings: manifest.dshSettings ?? {},
    pluginSettings: manifest.pluginSettings ?? {},
  }))
}

function metaValue(object, key, fallback) {
  return object && Object.hasOwn(object, key) ? object[key] : fallback
}

function findConfigurationRow(rows, target) {
  const { patchId, packageName } = target
  const exact = rows.find((row) => {
    const id = String(row?.entry?.options?.id ?? '')
    return id === patchId || id === `include:${patchId}`
  })
  if (exact) return exact
  return rows.find((row) => String(row?.entry?.options?.name ?? '') === packageName)
}

function effectiveConfig(row) {
  if (!row) return undefined
  const output = {}
  for (const layer of [row.inherited, row.override, row.entry?.options?.config]) {
    if (isObject(layer)) Object.assign(output, layer)
  }
  return output
}

function readConfigSnapshot(ctx) {
  let rows
  try {
    rows = ctx.configEditor.configuration()
  } catch (error) {
    throw new RepoError(`读取本机设置失败：${humanError(error)}`, error)
  }
  return {
    rows,
    config(target) {
      return effectiveConfig(findConfigurationRow(rows, target))
    },
  }
}

function readLocalPreferences() {
  const home = dshHome()
  return {
    desktopPreferences: readJsonObject(path.join(home, 'desktop-preferences.json')) ?? {},
    desktopLocale: readJsonObject(path.join(home, 'desktop-locale.json')) ?? {},
    desktopTheme: readJsonObject(path.join(home, 'desktop-theme.json')) ?? {},
    whaleSize: readJsonObject(path.join(home, '.dshw-size.json')),
    whaleBubble: readJsonObject(path.join(home, '.dshw-bubble.json')),
    whaleUsage: readJsonObject(path.join(home, '.dshw-usage.json')),
  }
}

function readLocalAgentsText() {
  try {
    const text = fs.readFileSync(path.join(dshHome(), 'AGENTS.md'), 'utf8')
    return text.trim() ? text : undefined
  } catch {
    return undefined
  }
}

function isBundleAvailable(bundle) {
  return !!bundle && bundle.availability !== 'missing' && (bundle.installed || bundle.availability === 'installation')
}

function isAbsent(value) {
  return value === undefined || value === null || value === ''
}

function severityFor(local, remote) {
  return isAbsent(local) || isAbsent(remote) ? 'difference' : 'conflict'
}

function presentChoiceLabels(local, remote) {
  return {
    local: local ? '保留本机' : '保持未设置',
    remote: remote ? '用云端配置' : '用云端配置（未设置）',
  }
}

const DSH_TARGETS = {
  defaultModel: { patchId: 'agent-default-model', packageName: '@deepseek-ai/dsh-agent-default-model' },
  uiChat: { patchId: 'ui-chat', packageName: '@deepseek-ai/dsh-client-ui-chat' },
  subagent: { patchId: 'subagent-model-selection-settings', packageName: '@deepseek-ai/dsh-tool-subagent' },
  sessionTitle: { patchId: 'session-title-llm', packageName: '@deepseek-ai/dsh-session-title-first-prompt-llm' },
  agentLive: { patchId: 'dsh-agent-live', packageName: '@local/dsh-agent-live' },
  contextHealth: { patchId: 'dsh-context-health', packageName: '@local/dsh-context-health' },
  turnNotify: { patchId: 'dsh-turn-notify', packageName: '@local/dsh-turn-notify' },
  pluginMarket: { patchId: 'plugin-market', packageName: '@deepseek-ai/dsh-plugin-market' },
}

// Plugin membership follows the running profile, not a stale allowlist.
// Every installed plugin participates, including disabled ones, so their
// installed state and settings can be restored without silently dropping them.
// The sync plugin itself is included too. The remote/device bridge and the
// profile's own base/app infrastructure bundles stay out by design.
const PLUGIN_EXCLUSIONS = new Set([
  '@agents-anywhere/dsh-bridge-next',
])
const DEFAULT_EXCLUDED_PLUGINS = ['@local/dsh-taskquad-todo']
let configuredPluginExclusions = new Set(DEFAULT_EXCLUDED_PLUGINS)

function normalizeExcludedPlugins(value) {
  if (!Array.isArray(value)) return [...DEFAULT_EXCLUDED_PLUGINS]
  return [...new Set(value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean))]
}

function setConfiguredPluginExclusions(value) {
  configuredPluginExclusions = new Set(normalizeExcludedPlugins(value))
}

const INFRASTRUCTURE_BUNDLES = new Set([
  '@deepseek-ai/dsh-base',
  '@deepseek-ai/dsh-web-app',
  '@deepseek-ai/dsh-desktop-host',
])

// Fields already presented by the friendly, hand-labelled rows. Everything
// else discovered from plugin config is added as an extra setting row.
const FRIENDLY_PLUGIN_FIELDS = {
  '@local/dsh-agent-live': new Set(['theme']),
  '@local/dsh-context-health': new Set(['showPercent']),
  '@local/dsh-turn-notify': new Set(['maxChars', 'idleSeconds']),
  '@deepseek-ai/dsh-plugin-market': new Set(['indexes']),
  '@deepseek-ai/dsh-experimental-plugin-market-bundle': new Set(['indexes']),
  'dsh-whale-widget': new Set(['size', 'bubble', 'usageSettings']),
}

const PLUGIN_FIELD_LABELS = {
  botId: '通知绑定 Bot',
  targetId: '通知目标 ID',
  toUserId: '通知目标用户 ID',
  targetName: '通知目标名称',
  summaryProvider: '摘要模型提供方',
  summaryModel: '摘要模型',
  excludeWorkspaces: '排除的工作区',
  fetchTimeoutMs: '索引读取超时',
  maxBytes: '索引最大体积',
  cacheTtlMs: '索引缓存时间',
  detailMaxBytes: '详情文档最大体积',
  detailImageMaxBytes: '详情图片最大体积',
  detailRepositoryMaxBytes: '详情来源最大体积',
  detailCacheMaxBytes: '详情缓存最大体积',
  detailCacheDir: '详情缓存目录',
  detailGitTimeoutMs: '详情 Git 超时',
  detailNpmFileSources: '详情文件镜像',
  detailGitlabHosts: 'GitLab 主机',
  maxRequestSteps: '最大请求步数',
  maxKeptTurns: '保留对话轮数',
  maxEvents: '最大事件数',
  maxNodes: '最大节点数',
  maxArchiveNodes: '归档最大节点数',
  maxFileOps: '最大文件操作数',
  maxCommands: '最大命令数',
  maxSpans: '最大 Span 数',
  maxCommandChars: '命令最大字符数',
  defaultPlacement: '默认放置位置',
  defaultGranularity: '默认粒度',
  defaultTimelineMode: '默认时间线模式',
  defaultTimelineMetric: '默认时间线指标',
  defaultDeltaBase: '默认差值基准',
  defaultToolSort: '默认工具排序',
  defaultFileSort: '默认文件排序',
  insightsEntry: '洞察入口显示',
  overviewAutoSteps: '概览自动步数',
  defaultOverviewRange: '默认概览范围',
  fleetTab: '并发标签显示',
  sessionPanelCard: '会话面板卡片显示',
  balanceSource: '余额来源',
  promptPrefix: '提示词前缀',
  promptSuffix: '提示词后缀',
  defaultProvider: '默认语音识别提供方',
  autoOrder: '自动选择顺序',
  dataRoot: '数据目录',
}

function isManagedPluginBundle(bundle) {
  if (!bundle || typeof bundle.name !== 'string' || !bundle.name) return false
  if (PLUGIN_EXCLUSIONS.has(bundle.name) || configuredPluginExclusions.has(bundle.name) || INFRASTRUCTURE_BUNDLES.has(bundle.name)) return false
  if (bundle.installed === true) return true
  return bundle.official === true && bundle.optional === true && bundle.enabled === true && bundle.availability === 'installation'
}

function localizedText(value) {
  if (typeof value === 'string') return value
  if (!isObject(value)) return ''
  for (const key of ['zh', 'zh-CN', 'zh-cn', 'en']) {
    if (typeof value[key] === 'string' && value[key]) return value[key]
  }
  for (const candidate of Object.values(value)) {
    if (typeof candidate === 'string' && candidate) return candidate
  }
  return ''
}

function bundleDisplayTitle(bundle) {
  return localizedText(bundle?.meta?.title)
    || (typeof bundle?.title === 'string' && bundle.title ? bundle.title : '')
    || (typeof bundle?.name === 'string' && bundle.name)
    || ''
}

function pluginModuleNames(bundle) {
  const names = new Set([bundle.name])
  if (Array.isArray(bundle.rows)) {
    for (const row of bundle.rows) {
      if (row && typeof row.moduleName === 'string' && row.moduleName) names.add(row.moduleName)
    }
  }
  return names
}

function pluginSettingsKeyFor(pluginName, localRows, pluginSettings) {
  if (isObject(pluginSettings?.[pluginName])) return pluginName
  if (localRows && Array.isArray(localRows.rows)) {
    for (const row of localRows.rows) {
      if (row && typeof row.packageName === 'string' && isObject(pluginSettings?.[row.packageName])) {
        return row.packageName
      }
    }
  }
  return pluginName
}

function isLoaderExpressionValue(value) {
  return isObject(value) && Object.keys(value).length === 1 && typeof value.__jsExpr === 'string'
}

function isSensitivePluginField(field) {
  return /(api[_-]?key|secret|token|password|passwd|credential|authorization|private[_-]?key)/i.test(field)
}

function isDevicePluginField(field) {
  return /(?:^|_)(?:dataRoot|root|path|dir|directory|file|filePath|cacheDir|workspaceRoot)$/i.test(field) || /(?:Dir|Root|Path)$/u.test(field)
}

function filterPluginFields(fields) {
  const output = {}
  if (!isObject(fields)) return output
  for (const [field, value] of Object.entries(fields)) {
    if (value === undefined || isLoaderExpressionValue(value)) continue
    if (isSensitivePluginField(field) || isDevicePluginField(field)) continue
    if (isObject(value) && Object.keys(value).length === 0) continue
    output[field] = value
  }
  return output
}

function resolveSchemaValue(schema, value) {
  if (typeof schema === 'function') {
    try {
      const resolved = schema(value)
      if (isObject(resolved)) return resolved
    } catch {
      // Fall back to the raw layer config when validation cannot resolve it.
    }
  }
  return isObject(value) ? value : {}
}

function schemaObjectDefaults(schema) {
  if (!schema || !schema.dict || typeof schema.dict !== 'object') return undefined
  const defaults = {}
  for (const [field, fieldSchema] of Object.entries(schema.dict)) {
    if (isObject(fieldSchema?.meta) && Object.hasOwn(fieldSchema.meta, 'default')) {
      defaults[field] = fieldSchema.meta.default
    }
  }
  return defaults
}

function resolveSchemaFields(schema, raw) {
  const rawFields = isObject(raw) ? raw : {}
  const objectDefaults = schemaObjectDefaults(schema)
  if (objectDefaults) {
    // Some DSH fields are volatile wrappers. Calling the whole object schema
    // would turn them into {}; their field-level meta still carries the
    // default, so merge defaults with the raw layer directly.
    return { fields: { ...objectDefaults, ...rawFields }, defaults: objectDefaults }
  }
  return {
    fields: resolveSchemaValue(schema, rawFields),
    defaults: resolveSchemaValue(schema, undefined),
  }
}

function describePluginField(field) {
  if (PLUGIN_FIELD_LABELS[field]) return PLUGIN_FIELD_LABELS[field]
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (character) => character.toUpperCase())
}

function formatGenericSetting(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  if (typeof value === 'boolean') return value ? '开启' : '关闭'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.length > 120 ? `${value.slice(0, 117)}...` : value
  if (Array.isArray(value)) {
    if (value.length === 0) return '空'
    const text = value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(', ')
    return text.length > 120 ? `${text.slice(0, 117)}...` : text
  }
  const text = JSON.stringify(value)
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

function readDynamicPluginSettings(bundles, snapshot) {
  const result = new Map()
  for (const bundle of bundles.values()) {
    if (!isManagedPluginBundle(bundle)) continue
    const names = pluginModuleNames(bundle)
    const rows = []
    const fields = {}
    const defaults = {}
    for (const row of snapshot.rows) {
      const entry = row?.entry
      const packageName = String(entry?.options?.name ?? '')
      if (!names.has(packageName)) continue
      const patchId = String(entry?.options?.id ?? '')
      if (!patchId) continue
      const raw = effectiveConfig(row)
      const schema = entry?.fiber?.runtime?.Config
      if (raw === undefined && typeof schema !== 'function') continue
      const resolved = resolveSchemaFields(schema, raw)
      // The plugin's own bundle/patch layer is the baseline another computer
      // gets by default. Only values above that baseline (or values already
      // present in the repository) are personalization differences.
      const baseline = resolveSchemaFields(schema, isObject(row.inherited) ? row.inherited : {})
      const filteredFields = filterPluginFields(resolved.fields)
      const filteredDefaults = filterPluginFields(baseline.fields)
      if (Object.keys(filteredFields).length === 0 && Object.keys(filteredDefaults).length === 0) continue
      rows.push({ patchId, packageName, fields: filteredFields, defaults: filteredDefaults })
      Object.assign(fields, filteredFields)
      Object.assign(defaults, filteredDefaults)
    }
    result.set(bundle.name, { fields, defaults, rows })
  }
  return result
}

function isNpmRegistryTarballFor(source, packageName) {
  try {
    const url = new URL(source)
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'registry.npmjs.org') return false
    const pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const marker = pathname.indexOf('/-/')
    if (marker < 0) return false
    const name = pathname.slice(0, marker)
    const file = pathname.slice(marker + 3)
    const baseName = name.split('/').pop()
    return name === packageName && file.startsWith(`${baseName}-`) && file.endsWith('.tgz')
  } catch {
    return false
  }
}

function derivePluginSource(bundle) {
  if (bundle.official === true) return { kind: 'official', label: '官方自带', spec: null }
  const source = typeof bundle.source === 'string' ? bundle.source.trim() : ''
  if (/^git\+https:\/\/github\.com\/BoffeeH\/[A-Za-z0-9_.-]+\.git#[0-9a-f]{40}(?:&path:\/[A-Za-z0-9_./-]+)?$/.test(source)) {
    return { kind: 'git', label: 'GitHub 插件索引', spec: source }
  }
  if (source && (source.startsWith(`${bundle.name}@`) || isNpmRegistryTarballFor(source, bundle.name))) {
    return { kind: 'npm', label: '插件市场', spec: source }
  }
  return undefined
}

const PLUGIN_GIT_SOURCE_PATTERN = /^git\+(https:\/\/github\.com\/[^#]+?)(?:\.git)?#([0-9a-f]{40})(?:&path:\/(.+))?$/

function parseGitPluginSource(source) {
  if (!isObject(source) || source.kind !== 'git' || typeof source.spec !== 'string') return undefined
  const match = PLUGIN_GIT_SOURCE_PATTERN.exec(source.spec.trim())
  if (!match) return undefined
  try {
    return {
      repoUrl: normalizeRepoUrl(match[1]).url,
      commit: match[2],
      path: match[3],
    }
  } catch {
    return undefined
  }
}

function gitPluginSourceSpec(repoUrl, commit, pluginPath, label) {
  const normalized = normalizeRepoUrl(repoUrl).url
  const targetPath = typeof pluginPath === 'string' ? pluginPath.replace(/^\/+|\/+$/g, '') : ''
  const pathSuffix = targetPath ? `&path:/${targetPath}` : ''
  return {
    kind: 'git',
    label: typeof label === 'string' && label ? label : 'GitHub 插件索引',
    spec: `git+${normalized}.git#${commit}${pathSuffix}`,
  }
}

async function fetchPluginRepoHead(repoUrl) {
  const { owner, repo } = normalizeRepoUrl(repoUrl)
  const output = await runExecutable('git', [
    'ls-remote', '--symref', `https://github.com/${owner}/${repo}.git`, 'HEAD',
  ], {
    timeout: 20_000,
    env: gitPushEnvironment(),
  })
  let branch = 'main'
  let commit
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    const symbolic = /^ref:\s+refs\/heads\/(.+)\tHEAD$/.exec(line)
    if (symbolic) branch = symbolic[1]
    const head = /^([0-9a-f]{40})\tHEAD$/.exec(line)
    if (head) commit = head[1]
  }
  if (!commit) throw new RepoError('无法读取插件来源的最新提交。')
  return { branch, commit }
}

async function fetchPluginRepoText(repoUrl, ref, relativePath) {
  const { owner, repo } = normalizeRepoUrl(repoUrl)
  const refPath = String(ref).split('/').map(encodeURIComponent).join('/')
  const filePath = relativePath.split('/').map(encodeURIComponent).join('/')
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${refPath}/${filePath}?t=${Date.now()}`
  return fetchWithCurl(rawUrl, relativePath, 10)
}

async function readPluginRepoIndex(repoUrl, branch, cache) {
  const key = `${repoUrl}|${branch}`
  if (!cache.indexes.has(key)) {
    cache.indexes.set(key, (async () => {
      let text
      try {
        text = await fetchPluginRepoText(repoUrl, branch, 'index.json')
      } catch (error) {
        if (error instanceof RepoError && error.code === 'not-found') return null
        throw error
      }
      try {
        const parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
        return isObject(parsed) ? parsed : null
      } catch {
        return null
      }
    })())
  }
  return cache.indexes.get(key)
}

async function readPluginPackage(repoUrl, ref, pluginPath, cache) {
  const cleanPath = String(pluginPath ?? '').replace(/^\/+|\/+$/g, '')
  if (!cleanPath) throw new RepoError('插件来源缺少目录信息。')
  const key = `${repoUrl}|${ref}|${cleanPath}`
  if (!cache.packages.has(key)) {
    cache.packages.set(key, (async () => {
      const text = await fetchPluginRepoText(repoUrl, ref, `${cleanPath}/package.json`)
      let parsed
      try {
        parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
      } catch {
        throw new RepoError(`插件来源中 ${cleanPath}/package.json 不是有效 JSON。`)
      }
      return {
        name: typeof parsed?.name === 'string' ? parsed.name : '',
        version: typeof parsed?.version === 'string' ? parsed.version : '',
      }
    })())
  }
  return cache.packages.get(key)
}

async function searchPluginRepoHistory(repoUrl, branch, pluginPath, name, localVersion) {
  const { owner, repo } = normalizeRepoUrl(repoUrl)
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-config-sync-plugin-'))
  try {
    await runExecutable('git', [
      'clone', '--quiet', '--no-checkout', '--single-branch', '--branch', branch,
      `https://github.com/${owner}/${repo}.git`, directory,
    ], {
      timeout: 45_000,
      env: gitPushEnvironment(),
    })
    const log = await runExecutable('git', [
      'log', '--format=%H', '--', `${pluginPath}/package.json`,
    ], {
      cwd: directory,
      timeout: 20_000,
      env: gitPushEnvironment(),
    })
    const commits = log.split(/\r?\n/).map((line) => line.trim()).filter((line) => /^[0-9a-f]{40}$/.test(line))
    for (const commit of commits.slice(0, 100)) {
      try {
        const text = await runExecutable('git', ['show', `${commit}:${pluginPath}/package.json`], {
          cwd: directory,
          timeout: 10_000,
          env: gitPushEnvironment(),
        })
        const pkg = JSON.parse(text.replace(/^\uFEFF/, ''))
        if (pkg && pkg.version === localVersion && (pkg.name === name || !pkg.name)) return commit
      } catch {
        // Try the next historical commit.
      }
    }
    return undefined
  } finally {
    removeTemporaryDirectory(directory)
  }
}

async function verifyGitPluginSource(name, localVersion, source, cache) {
  const parsed = parseGitPluginSource(source)
  if (!parsed || !parsed.path) return false
  try {
    const pkg = await readPluginPackage(parsed.repoUrl, parsed.commit, parsed.path, cache)
    return pkg.version === localVersion && (pkg.name === name || !pkg.name)
  } catch {
    return false
  }
}

async function fetchPluginRepoHeadCached(repoUrl, cache) {
  if (!cache.heads.has(repoUrl)) cache.heads.set(repoUrl, fetchPluginRepoHead(repoUrl))
  return cache.heads.get(repoUrl)
}

async function resolveGitPluginContent(name, title, localVersion, previousSource, cache) {
  const parsed = parseGitPluginSource(previousSource)
  if (!parsed || !parsed.path) {
    throw new RepoError(`插件「${title}」的来源格式不完整，无法核对 ${localVersion} 的插件内容。`)
  }
  const repoUrl = parsed.repoUrl
  const pluginPath = parsed.path
  const label = previousSource.label || 'GitHub 插件索引'
  let head
  let headError
  try {
    head = await fetchPluginRepoHeadCached(repoUrl, cache)
  } catch (error) {
    headError = error
  }

  let index
  let indexError
  let latestPackage
  let latestError
  let candidateError
  if (head) {
    const [indexResult, latestResult] = await Promise.allSettled([
      readPluginRepoIndex(repoUrl, head.commit, cache),
      readPluginPackage(repoUrl, head.commit, pluginPath, cache),
    ])
    if (indexResult.status === 'fulfilled') index = indexResult.value
    else indexError = indexResult.reason
    if (latestResult.status === 'fulfilled') latestPackage = latestResult.value
    else latestError = latestResult.reason

    // 1) The plugin index is the canonical version map when it already lists
    //    this version. Verify the referenced package content before using it.
    const entry = Array.isArray(index?.plugins)
      ? index.plugins.find((item) => item && item.name === name)
      : undefined
    const versionEntry = Array.isArray(entry?.versions)
      ? entry.versions.find((item) => item && item.version === localVersion && isObject(item.source) && typeof item.source.commit === 'string')
      : undefined
    if (versionEntry) {
      const candidatePath = typeof versionEntry.source.path === 'string' && versionEntry.source.path
        ? versionEntry.source.path
        : pluginPath
      try {
        const candidate = await readPluginPackage(repoUrl, versionEntry.source.commit, candidatePath, cache)
        if (candidate.version === localVersion && (candidate.name === name || !candidate.name)) {
          return gitPluginSourceSpec(repoUrl, versionEntry.source.commit, candidatePath, label)
        }
      } catch (error) {
        if (!(error instanceof RepoError && error.code === 'not-found')) candidateError = error
      }
    }

    // 2) The version may have been published on the plugin branch before the
    //    index caught up; its package.json is the content proof.
    if (latestPackage && latestPackage.version === localVersion && (latestPackage.name === name || !latestPackage.name)) {
      return gitPluginSourceSpec(repoUrl, head.commit, pluginPath, label)
    }
  }

  // 3) A stale snapshot version with an already-correct pinned source.
  let existingError
  try {
    const existing = await readPluginPackage(repoUrl, parsed.commit, pluginPath, cache)
    if (existing.version === localVersion && (existing.name === name || !existing.name)) {
      return gitPluginSourceSpec(repoUrl, parsed.commit, pluginPath, label)
    }
  } catch (error) {
    if (!(error instanceof RepoError && error.code === 'not-found')) existingError = error
  }

  // 4) The version may be older than the current index/HEAD. Search the
  //    default branch history and verify the package manifest at each commit.
  let historyError
  if (head) {
    try {
      const historical = await searchPluginRepoHistory(repoUrl, head.branch, pluginPath, name, localVersion)
      if (historical) return gitPluginSourceSpec(repoUrl, historical, pluginPath, label)
    } catch (error) {
      historyError = error
    }
  }

  if (!head && headError) {
    throw new RepoError(`无法核对插件「${title}」${localVersion} 对应的内容：${humanError(headError)}`)
  }
  const readFailures = [indexError, latestError, candidateError, existingError, historyError].filter(Boolean)
  if (readFailures.length > 0) {
    throw new RepoError(`无法核对插件「${title}」${localVersion} 对应的内容：${humanError(readFailures[0])}`)
  }
  const latestVersion = latestPackage && latestPackage.version
    ? `；插件来源最新版本为 ${latestPackage.version}`
    : ''
  throw new RepoError(`插件来源里找不到「${title}」${localVersion} 对应的内容${latestVersion}；请先发布该版本，再保存到云端。`)
}

function defaultRepoPathForPlugin(name) {
  if (typeof name !== 'string' || !name) return ''
  const slash = name.indexOf('/')
  return slash >= 0 ? name.slice(slash + 1) : name
}

// A plugin installed from a local folder has no usable install spec of its
// own. Once its code is published to the shared plugin index, the same
// version proves the pinned commit we can use on every other computer.
async function resolvePublishedPluginSource(name, title, localVersion, cache) {
  const repoUrl = DEFAULT_PLUGIN_REPO
  let head
  try {
    head = await fetchPluginRepoHeadCached(repoUrl, cache)
  } catch (error) {
    throw new RepoError(`本机插件「${title}」是本地文件夹安装的，无法读取 ${DEFAULT_PLUGIN_REPO} 核对 ${localVersion} 的安装来源：${humanError(error)}`, error)
  }
  let pluginPath = defaultRepoPathForPlugin(name)
  try {
    const index = await readPluginRepoIndex(repoUrl, head.commit, cache)
    const entry = Array.isArray(index?.plugins)
      ? index.plugins.find((item) => item && item.name === name)
      : undefined
    if (entry) {
      const directory = typeof entry.repository?.directory === 'string'
        ? entry.repository.directory.replace(/^\/+|\/+$/g, '')
        : ''
      if (directory) {
        pluginPath = directory
      } else {
        const versionEntry = Array.isArray(entry.versions)
          ? entry.versions.find((item) => item && item.version === localVersion && typeof item.source?.path === 'string')
          : undefined
        if (versionEntry?.source?.path) pluginPath = versionEntry.source.path.replace(/^\/+|\/+$/g, '')
      }
    }
  } catch {
    // An unreadable index still leaves the package manifest as content proof.
  }
  if (!pluginPath) {
    throw new RepoError(`本机插件「${title}」是本地文件夹安装的，无法确定它在 ${repoUrl} 的目录；请先发布该插件，再保存到云端。`)
  }
  const seed = gitPluginSourceSpec(repoUrl, head.commit, pluginPath, 'GitHub 插件索引')
  try {
    return await resolveGitPluginContent(name, title, localVersion, seed, cache)
  } catch (error) {
    if (error instanceof RepoError) {
      throw new RepoError(`本机插件「${title}」是本地文件夹安装的。${error.userMessage}`, error)
    }
    throw error
  }
}

async function buildDynamicPluginCollections(manifest, bundles, snapshot) {
  const dynamic = readDynamicPluginSettings(bundles, snapshot)
  const selected = [...bundles.values()].filter(isManagedPluginBundle)
  const selectedNames = new Set(selected.map((bundle) => bundle.name))
  const existing = new Map(manifest.plugins.map((plugin) => [plugin.name, plugin]))
  const orderedNames = []
  for (const plugin of manifest.plugins) {
    if (selectedNames.has(plugin.name)) orderedNames.push(plugin.name)
  }
  for (const bundle of selected) {
    if (!orderedNames.includes(bundle.name)) orderedNames.push(bundle.name)
  }

  const plugins = []
  const sourceCache = { heads: new Map(), indexes: new Map(), packages: new Map() }
  for (const name of orderedNames) {
    const bundle = bundles.get(name)
    const previous = existing.get(name)
    const title = previous?.title || bundleDisplayTitle(bundle) || name
    let version = typeof bundle.version === 'string' && bundle.version
      ? bundle.version
      : previous?.version
    if (!version) throw new RepoError(`本机插件「${title}」缺少版本号，无法保存到云端。`)
    let source = previous?.source ?? derivePluginSource(bundle)
    if (!source) {
      source = await resolvePublishedPluginSource(name, title, version, sourceCache)
    }
    if (source.kind === 'npm') {
      source = { ...source, spec: `${name}@${version}` }
    } else if (source.kind === 'git') {
      const sourceIsPinned = Boolean(parseGitPluginSource(source))
      const sameVersionAsSnapshot = Boolean(previous) && previous.version === version
      if (sourceIsPinned && (!previous || sameVersionAsSnapshot)) {
        // Even when the pinned commit looks unchanged, verify that its
        // package.json really is this version; a stale/wrong source must not
        // survive just because the version string already matches.
        const verified = await verifyGitPluginSource(name, version, source, sourceCache)
        if (!verified) {
          source = await resolveGitPluginContent(name, title, version, source, sourceCache)
        }
      } else if (!previous || !sameVersionAsSnapshot) {
        // Self-built plugins are installed from local folders, so their local
        // version can run ahead of the committed snapshot. Resolve the exact
        // plugin content for that version before touching the cloud snapshot.
        source = await resolveGitPluginContent(name, title, version, source, sourceCache)
      } else {
        version = previous.version
      }
    }
    plugins.push({ name, title, version, enabled: !!bundle.enabled, source })
  }

  const pluginSettings = {}
  for (const name of orderedNames) {
    const previous = existing.get(name)
    const isNew = !previous
    const local = dynamic.get(name)
    // A few older entries were keyed by the config row's package name rather
    // than the bundle name (notably plugin-market). Preserve that key so saving
    // an unrelated setting does not silently migrate the cloud snapshot.
    const settingsKey = pluginSettingsKeyFor(name, local, manifest.pluginSettings)
    const remote = filterPluginFields(isObject(manifest.pluginSettings?.[settingsKey]) ? manifest.pluginSettings[settingsKey] : {})
    const next = { ...remote }
    if (local) {
      for (const [field, value] of Object.entries(local.fields)) {
        if (Object.hasOwn(next, field) || isNew || !deepEqual(value, local.defaults[field])) {
          next[field] = value
        }
      }
    }
    if (name === 'dsh-whale-widget') {
      const files = readLocalPreferences()
      if (isObject(files.whaleSize)) {
        const { updatedAt: _updatedAt, ...localSize } = files.whaleSize
        next.size = localSize
      }
      if (isObject(files.whaleBubble)) next.bubble = files.whaleBubble
      if (isObject(files.whaleUsage?.settings)) next.usageSettings = files.whaleUsage.settings
    }
    if (Object.keys(next).length > 0) pluginSettings[settingsKey] = next
  }

  return { plugins, pluginSettings }
}

function pluginRepoUrlFromManifest(manifest) {
  const urls = new Set()
  for (const plugin of manifest.plugins) {
    if (plugin.source.kind !== 'git') continue
    const match = /^git\+(https:\/\/github\.com\/[^#]+?)(?:\.git)?#[0-9a-f]{40}/.exec(plugin.source.spec)
    if (match) urls.add(match[1])
  }
  if (urls.size === 1) return [...urls][0]
  return DEFAULT_PLUGIN_REPO
}

function readLocalDshSettings(snapshot, bundles) {
  const defaultModelConfig = snapshot.config(DSH_TARGETS.defaultModel)
  const defaultModel = isObject(defaultModelConfig) && typeof defaultModelConfig.provider === 'string' && typeof defaultModelConfig.model === 'string'
    ? { provider: defaultModelConfig.provider, model: defaultModelConfig.model }
    : undefined
  const reasoningEffort = typeof defaultModelConfig?.reasoningEffort === 'string' && defaultModelConfig.reasoningEffort
    ? defaultModelConfig.reasoningEffort
    : undefined

  const uiChat = snapshot.config(DSH_TARGETS.uiChat)
  const transcriptView = typeof uiChat?.transcriptView === 'string' && uiChat.transcriptView
    ? uiChat.transcriptView
    : (uiChat !== undefined ? 'standard' : undefined)
  const performanceUsage = typeof uiChat?.performanceUsage === 'string' && uiChat.performanceUsage
    ? uiChat.performanceUsage
    : (uiChat !== undefined ? 'detailed' : undefined)

  const subagentConfig = snapshot.config(DSH_TARGETS.subagent)
  const subagent = subagentConfig === undefined
    ? { enabled: undefined, allowedModels: undefined }
    : {
      enabled: typeof subagentConfig.enabled === 'boolean' ? subagentConfig.enabled : false,
      allowedModels: Array.isArray(subagentConfig.allowedModels) ? subagentConfig.allowedModels : [],
    }

  const sessionTitleConfig = snapshot.config(DSH_TARGETS.sessionTitle)
  const sessionTitle = sessionTitleConfig === undefined
    ? undefined
    : {
      targetWords: typeof sessionTitleConfig.targetWords === 'number' ? sessionTitleConfig.targetWords : undefined,
      targetCjkCharacters: typeof sessionTitleConfig.targetCjkCharacters === 'number' ? sessionTitleConfig.targetCjkCharacters : undefined,
    }

  const files = readLocalPreferences()
  const notifications = {}
  for (const field of NOTIFICATION_FIELDS) {
    notifications[field.key] = Object.hasOwn(files.desktopPreferences, field.key) ? files.desktopPreferences[field.key] : undefined
  }
  return {
    defaultModel,
    reasoningEffort,
    transcriptView,
    performanceUsage,
    subagentEnabled: subagent.enabled,
    subagentModels: subagent.allowedModels,
    sessionTitle,
    locale: typeof files.desktopLocale.desktop === 'string' ? files.desktopLocale.desktop : undefined,
    theme: typeof files.desktopTheme.desktop === 'string' ? files.desktopTheme.desktop : undefined,
    notifications,
    files,
  }
}

function readLocalPluginSettings(snapshot, bundles) {
  const available = (bundleName) => isBundleAvailable(bundles.get(bundleName))
  const settings = {}

  const agentLiveConfig = available('@local/dsh-agent-live') ? snapshot.config(DSH_TARGETS.agentLive) : undefined
  settings.agentLiveTheme = available('@local/dsh-agent-live')
    ? (typeof agentLiveConfig?.theme === 'string' ? agentLiveConfig.theme : DEFAULT_PLUGIN_SETTINGS.agentLiveTheme)
    : undefined

  const contextHealthConfig = available('@local/dsh-context-health') ? snapshot.config(DSH_TARGETS.contextHealth) : undefined
  settings.contextHealthShowPercent = available('@local/dsh-context-health')
    ? (typeof contextHealthConfig?.showPercent === 'boolean' ? contextHealthConfig.showPercent : DEFAULT_PLUGIN_SETTINGS.contextHealthShowPercent)
    : undefined

  const turnNotifyConfig = available('@local/dsh-turn-notify') ? snapshot.config(DSH_TARGETS.turnNotify) : undefined
  if (available('@local/dsh-turn-notify')) {
    settings.turnNotifyMaxChars = typeof turnNotifyConfig?.maxChars === 'number'
      ? turnNotifyConfig.maxChars
      : DEFAULT_PLUGIN_SETTINGS.turnNotifyMaxChars
    settings.turnNotifyIdleSeconds = typeof turnNotifyConfig?.idleSeconds === 'number'
      ? turnNotifyConfig.idleSeconds
      : DEFAULT_PLUGIN_SETTINGS.turnNotifyIdleSeconds
  } else {
    settings.turnNotifyMaxChars = undefined
    settings.turnNotifyIdleSeconds = undefined
  }

  const marketPluginAvailable = available('@deepseek-ai/dsh-experimental-plugin-market-bundle')
  const marketConfig = marketPluginAvailable ? snapshot.config(DSH_TARGETS.pluginMarket) : undefined
  settings.pluginMarketIndexes = marketPluginAvailable
    ? (Array.isArray(marketConfig?.indexes) ? marketConfig.indexes : DEFAULT_PLUGIN_SETTINGS.pluginMarketIndexes)
    : undefined

  return settings
}

/**
 * Build the next repository manifest from the local whitelisted state.
 * Only values already present in the manifest are changed; entries the
 * repository has but this computer does not are left untouched, so an upload
 * never deletes another machine's plugins or settings.
 */
async function buildUploadManifest(manifest, bundles, snapshot, syncGlobalAgents, remoteAgentsInput) {
  const base = baseManifestOf(manifest)
  const next = JSON.parse(JSON.stringify(base))
  const localDsh = readLocalDshSettings(snapshot, bundles)

  // Plugin membership and personalization follow the running profile. No
  // fixed list is maintained here: installed plugins are added, uninstalled
  // plugins are removed, and each plugin's settings follow its actual config.
  const dynamicPlugins = await buildDynamicPluginCollections(manifest, bundles, snapshot)
  next.plugins = dynamicPlugins.plugins
  next.pluginSettings = dynamicPlugins.pluginSettings

  const dsh = next.dshSettings
  if (isObject(dsh.defaultModel) && isObject(localDsh.defaultModel)) {
    dsh.defaultModel = { ...dsh.defaultModel, ...localDsh.defaultModel }
  }
  if (Object.hasOwn(dsh, 'reasoningEffort') && localDsh.reasoningEffort !== undefined) {
    dsh.reasoningEffort = localDsh.reasoningEffort
  }
  if (Object.hasOwn(dsh, 'transcriptView') && localDsh.transcriptView !== undefined) {
    dsh.transcriptView = localDsh.transcriptView
  }
  if (Object.hasOwn(dsh, 'performanceUsage') && localDsh.performanceUsage !== undefined) {
    dsh.performanceUsage = localDsh.performanceUsage
  }
  if (isObject(dsh.subagent)) {
    if (Object.hasOwn(dsh.subagent, 'enabled') && typeof localDsh.subagentEnabled === 'boolean') {
      dsh.subagent.enabled = localDsh.subagentEnabled
    }
    if (Object.hasOwn(dsh.subagent, 'allowedModels') && Array.isArray(localDsh.subagentModels)) {
      dsh.subagent.allowedModels = localDsh.subagentModels
    }
  }
  if (isObject(dsh.sessionTitle) && isObject(localDsh.sessionTitle)) {
    for (const key of ['targetWords', 'targetCjkCharacters']) {
      if (Object.hasOwn(dsh.sessionTitle, key) && typeof localDsh.sessionTitle[key] === 'number') {
        dsh.sessionTitle[key] = localDsh.sessionTitle[key]
      }
    }
  }
  if (Object.hasOwn(dsh, 'locale') && localDsh.locale !== undefined) dsh.locale = localDsh.locale
  if (Object.hasOwn(dsh, 'theme') && localDsh.theme !== undefined) dsh.theme = localDsh.theme
  if (isObject(dsh.notifications)) {
    for (const field of NOTIFICATION_FIELDS) {
      if (Object.hasOwn(dsh.notifications, field.key) && localDsh.notifications[field.key] !== undefined) {
        dsh.notifications[field.key] = localDsh.notifications[field.key]
      }
    }
  }

  const manifestChanged = !deepEqual(next, base)
  if (manifestChanged) next.generatedAt = new Date().toISOString()

  let agentsAfter = remoteAgentsInput
  let agentsChanged = false
  if (syncGlobalAgents === true) {
    const localAgents = readLocalAgentsText()
    if (localAgents !== undefined) {
      const remoteAgents = typeof remoteAgentsInput === 'string' && remoteAgentsInput.trim()
        ? remoteAgentsInput
        : undefined
      if (localAgents !== remoteAgents) {
        agentsAfter = localAgents
        agentsChanged = true
      } else {
        agentsAfter = remoteAgents
      }
    }
  }

  return { base, next, manifestChanged, agentsAfter, agentsChanged }
}

function buildPlan(ctx, manifest, bundles, snapshot) {
  const groups = []
  const rows = []
  const actions = new Map()
  const add = (groupId, row, action) => {
    rows.push(row)
    if (action !== undefined) actions.set(row.id, action)
    let group = groups.find((item) => item.id === groupId)
    if (!group) {
      const title = groupId === 'plugins' ? '插件' : groupId === 'plugin-settings' ? '插件设置' : 'DSH 设置'
      group = { id: groupId, title, rows: [] }
      groups.push(group)
    }
    group.rows.push(row)
  }

  const localDsh = readLocalDshSettings(snapshot, bundles)
  const localPlugins = readLocalPluginSettings(snapshot, bundles)
  const dsh = manifest.dshSettings ?? {}
  const pluginSettings = manifest.pluginSettings ?? {}
  const remotePlugins = manifest.plugins
  const remotePluginNames = new Set(remotePlugins.map((plugin) => plugin.name))
  const pluginPersonalization = remotePluginNames.has('dsh-whale-widget') && isObject(pluginSettings['dsh-whale-widget'])
    ? pluginSettings['dsh-whale-widget']
    : {}

  // ---------------------------------------------------------------- plugins
  // The cloud manifest is a snapshot of installed plugins, with `enabled`
  // recording whether each plugin is switched on. Disabled plugins still
  // travel with the snapshot; a missing disabled plugin is installed switched
  // off instead of being enabled automatically.
  for (const plugin of remotePlugins) {
    const bundle = bundles.get(plugin.name)
    const available = isBundleAvailable(bundle)
    const localVersion = typeof bundle?.version === 'string' ? bundle.version : undefined
    const localEnabled = !!bundle?.enabled
    const subtitle = `${plugin.name} · ${plugin.source.label}`

    if (!available) {
      const isOfficial = plugin.source.kind === 'official'
      // Official optional bundles are supplied by the DSH installation rather
      // than by an installable manifest spec. A disabled official bundle that
      // is not present at all has no safe install action here.
      if (isOfficial && !plugin.enabled) continue
      add('plugins', {
        id: `plugin:install:${plugin.name}`,
        kind: 'plugin-install',
        title: plugin.title,
        subtitle,
        local: '本机没有',
        remote: `云端配置有 ${plugin.version}${plugin.enabled ? '' : '（默认关闭）'}`,
        severity: 'difference',
        choiceLabels: { local: '跳过', remote: isOfficial ? '启用' : (plugin.enabled ? '安装' : '安装（默认关闭）') },
      }, isOfficial
        ? { type: 'plugin-enabled', name: plugin.name, enabled: true, sourceKind: 'official' }
        : {
          type: 'plugin-install',
          name: plugin.name,
          version: plugin.version,
          spec: plugin.source.spec,
          sourceKind: plugin.source.kind,
          enabled: plugin.enabled,
        })
      continue
    }

    if (plugin.source.kind !== 'official' && localVersion && localVersion !== plugin.version) {
      add('plugins', {
        id: `plugin:version:${plugin.name}`,
        kind: 'plugin-version',
        title: plugin.title,
        subtitle,
        local: localVersion,
        remote: plugin.version,
        severity: 'conflict',
        choiceLabels: { local: '保留本机', remote: '用云端配置' },
      }, {
        type: 'plugin-update',
        name: plugin.name,
        version: plugin.version,
        spec: plugin.source.spec,
        sourceKind: plugin.source.kind,
        updateKind: bundle?.update ?? null,
        localVersion,
      })
    }

    if (plugin.enabled !== localEnabled) {
      add('plugins', {
        id: `plugin:enabled:${plugin.name}`,
        kind: 'plugin-enabled',
        title: `${plugin.title}插件状态`,
        subtitle,
        local: localEnabled ? '开启' : '关闭',
        remote: plugin.enabled ? '开启' : '关闭',
        severity: 'conflict',
        choiceLabels: {
          local: localEnabled ? '保持开启' : '保持关闭',
          remote: plugin.enabled ? '开启' : '关闭',
        },
      }, { type: 'plugin-enabled', name: plugin.name, enabled: plugin.enabled, sourceKind: plugin.source.kind })
    }
  }

  // Installed locally but absent from the cloud snapshot. Saving to cloud adds
  // these entries, so show them now instead of silently dropping them from the
  // comparison. There is nothing to apply from cloud here, therefore the row
  // is informational rather than a "keep local / use cloud" choice.
  for (const bundle of bundles.values()) {
    if (!isManagedPluginBundle(bundle) || remotePluginNames.has(bundle.name)) continue
    const localVersion = typeof bundle.version === 'string' && bundle.version ? bundle.version : '已安装'
    add('plugins', {
      id: `plugin:cloud-missing:${bundle.name}`,
      kind: 'plugin-cloud-missing',
      title: bundleDisplayTitle(bundle) || bundle.name,
      subtitle: `${bundle.name} · 仅本机已安装${bundle.enabled ? '' : '（已关闭）'}`,
      local: localVersion,
      remote: '云端未收录',
      severity: 'difference',
      actionable: false,
    })
  }

  // -------------------------------------------------------- plugin settings
  const agentLive = pluginSettings['@local/dsh-agent-live']
  if (remotePluginNames.has('@local/dsh-agent-live') && isObject(agentLive) && Object.hasOwn(agentLive, 'theme')) {
    const local = localPlugins.agentLiveTheme
    const remote = agentLive.theme
    if (!deepEqual(local, remote)) {
      add('plugin-settings', {
        id: 'plugin-setting:agent-live:theme',
        kind: 'setting',
        title: '智能体直播主题',
        subtitle: '智能体直播',
        local: formatAgentLiveTheme(local),
        remote: formatAgentLiveTheme(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.agentLive,
        fields: { theme: remote },
        failureLabel: '智能体直播主题',
      })
    }
  }

  const contextHealth = pluginSettings['@local/dsh-context-health']
  if (remotePluginNames.has('@local/dsh-context-health') && isObject(contextHealth) && Object.hasOwn(contextHealth, 'showPercent')) {
    const local = localPlugins.contextHealthShowPercent
    const remote = contextHealth.showPercent
    if (!deepEqual(local, remote)) {
      add('plugin-settings', {
        id: 'plugin-setting:context-health:showPercent',
        kind: 'setting',
        title: '在输入框下方显示占用百分比',
        subtitle: '上下文健康提醒',
        local: formatBool(local),
        remote: formatBool(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.contextHealth,
        fields: { showPercent: remote },
        failureLabel: '上下文健康提醒设置',
      })
    }
  }

  const turnNotify = pluginSettings['@local/dsh-turn-notify']
  if (remotePluginNames.has('@local/dsh-turn-notify') && isObject(turnNotify) && Object.hasOwn(turnNotify, 'maxChars')) {
    const local = localPlugins.turnNotifyMaxChars
    const remote = turnNotify.maxChars
    if (!deepEqual(local, remote)) {
      add('plugin-settings', {
        id: 'plugin-setting:turn-notify:maxChars',
        kind: 'setting',
        title: '通知摘要最多字数',
        subtitle: '任务完成通知',
        local: formatMaxChars(local),
        remote: formatMaxChars(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.turnNotify,
        fields: { maxChars: remote },
        failureLabel: '任务完成通知摘要字数',
      })
    }
  }
  if (remotePluginNames.has('@local/dsh-turn-notify') && isObject(turnNotify) && Object.hasOwn(turnNotify, 'idleSeconds')) {
    const local = localPlugins.turnNotifyIdleSeconds
    const remote = turnNotify.idleSeconds
    if (!deepEqual(local, remote)) {
      add('plugin-settings', {
        id: 'plugin-setting:turn-notify:idleSeconds',
        kind: 'setting',
        title: '任务完成通知等待时间',
        subtitle: '任务完成通知',
        local: formatSeconds(local),
        remote: formatSeconds(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.turnNotify,
        fields: { idleSeconds: remote },
        failureLabel: '任务完成通知等待时间',
      })
    }
  }

  const marketInCloud = remotePluginNames.has('@deepseek-ai/dsh-plugin-market')
    || remotePluginNames.has('@deepseek-ai/dsh-experimental-plugin-market-bundle')
  const marketSettings = marketInCloud
    ? (pluginSettings['@deepseek-ai/dsh-plugin-market']
      ?? pluginSettings['@deepseek-ai/dsh-experimental-plugin-market-bundle'])
    : undefined
  if (isObject(marketSettings) && Object.hasOwn(marketSettings, 'indexes')) {
    const local = localPlugins.pluginMarketIndexes
    const remote = marketSettings.indexes
    if (!deepEqual(local, remote)) {
      add('plugin-settings', {
        id: 'plugin-setting:plugin-market:indexes',
        kind: 'setting',
        title: '插件市场索引',
        subtitle: '实验性插件索引',
        local: formatIndexes(local),
        remote: formatIndexes(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(Array.isArray(local), Array.isArray(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.pluginMarket,
        fields: { indexes: remote },
        failureLabel: '插件市场索引',
      })
    }
  }

  // File-backed personalization for an online plugin. Only the settings files
  // are compared; its usage ledger/balance/history stay local.
  {
    const repoSize = isObject(pluginPersonalization.size) ? pluginPersonalization.size : undefined
    const localSize = localDsh.files.whaleSize
      ? Object.fromEntries(Object.entries(localDsh.files.whaleSize).filter(([key]) => key !== 'updatedAt'))
      : undefined
    if (repoSize && !deepEqual(localSize, repoSize)) {
      add('plugin-settings', {
        id: 'plugin-setting:online-widget:appearance',
        kind: 'setting',
        title: '线上插件外观与音效',
        subtitle: '线上插件',
        local: summarizeWhaleSize(localSize),
        remote: summarizeWhaleSize(repoSize),
        severity: severityFor(localSize, repoSize),
        choiceLabels: presentChoiceLabels(isObject(localSize), isObject(repoSize)),
      }, { type: 'whale-file', group: 'size', data: repoSize, failureLabel: '线上插件外观与音效' })
    }

    const repoBubble = isObject(pluginPersonalization.bubble) ? pluginPersonalization.bubble : undefined
    const localBubble = localDsh.files.whaleBubble
    if (repoBubble && !deepEqual(localBubble, repoBubble)) {
      add('plugin-settings', {
        id: 'plugin-setting:online-widget:bubble',
        kind: 'setting',
        title: '线上插件点击气泡',
        subtitle: '线上插件',
        local: summarizeWhaleBubble(localBubble),
        remote: summarizeWhaleBubble(repoBubble),
        severity: severityFor(localBubble, repoBubble),
        choiceLabels: presentChoiceLabels(isObject(localBubble), isObject(repoBubble)),
      }, { type: 'whale-file', group: 'bubble', data: repoBubble, failureLabel: '线上插件点击气泡' })
    }

    const repoUsage = isObject(pluginPersonalization.usageSettings) ? pluginPersonalization.usageSettings : undefined
    const localUsage = isObject(localDsh.files.whaleUsage?.settings) ? localDsh.files.whaleUsage.settings : undefined
    if (repoUsage && !deepEqual(localUsage, repoUsage)) {
      add('plugin-settings', {
        id: 'plugin-setting:online-widget:usage',
        kind: 'setting',
        title: '线上插件用量提示与事件音效',
        subtitle: '线上插件',
        local: summarizeWhaleUsage(localUsage),
        remote: summarizeWhaleUsage(repoUsage),
        severity: severityFor(localUsage, repoUsage),
        choiceLabels: presentChoiceLabels(isObject(localUsage), isObject(repoUsage)),
      }, { type: 'whale-file', group: 'usage', data: repoUsage, failureLabel: '线上插件用量提示与事件音效' })
    }
  }

  // Everything else a plugin exposes in its config is discovered from the live
  // config rows. A missing remote setting is treated as its schema default, so
  // unchanged defaults do not create noise; non-default values and remote
  // values do become rows. This is what keeps personalization dynamic without
  // a maintained per-plugin field list.
  const discoveredPluginSettings = readDynamicPluginSettings(bundles, snapshot)
  for (const plugin of remotePlugins) {
    const local = discoveredPluginSettings.get(plugin.name)
    if (!local) continue
    const covered = FRIENDLY_PLUGIN_FIELDS[plugin.name] ?? new Set()
    const settingsKey = pluginSettingsKeyFor(plugin.name, local, pluginSettings)
    const remote = filterPluginFields(isObject(pluginSettings[settingsKey]) ? pluginSettings[settingsKey] : {})
    const rowForField = new Map()
    for (const row of local.rows) {
      for (const field of Object.keys(row.fields)) {
        if (!rowForField.has(field)) rowForField.set(field, row)
      }
    }
    const candidates = new Set([...Object.keys(local.fields), ...Object.keys(remote)])
    for (const field of candidates) {
      if (covered.has(field) || isSensitivePluginField(field) || isDevicePluginField(field)) continue
      const targetRow = rowForField.get(field)
      if (!targetRow) continue
      const localHas = Object.hasOwn(local.fields, field)
      const remoteHas = Object.hasOwn(remote, field)
      const localValue = local.fields[field]
      let remoteValue = remote[field]
      let remoteIsDefault = false
      let remoteAvailable = remoteHas
      if (!remoteHas) {
        if (!localHas) continue
        if (Object.hasOwn(local.defaults, field)) {
          if (deepEqual(localValue, local.defaults[field])) continue
          remoteValue = local.defaults[field]
          remoteIsDefault = true
          remoteAvailable = true
        } else {
          // Settings without a schema default are unset in the repository
          // until the local value is uploaded.
          remoteValue = undefined
          remoteAvailable = true
        }
      } else if (localHas && deepEqual(localValue, remoteValue)) {
        continue
      }
      const label = describePluginField(field)
      const failureLabel = `${plugin.title}：${label}`
      add('plugin-settings', {
        id: `plugin-setting:${plugin.name}:${field}`,
        kind: 'setting',
        title: label,
        subtitle: plugin.title,
        local: localHas ? formatGenericSetting(localValue) : '未设置',
        remote: remoteHas
          ? formatGenericSetting(remoteValue)
          : (remoteIsDefault ? `默认（${formatGenericSetting(remoteValue)}）` : '未设置'),
        severity: severityFor(localHas ? localValue : undefined, remoteValue),
        choiceLabels: presentChoiceLabels(localHas, remoteAvailable),
      }, {
        type: 'config-edit',
        target: { patchId: targetRow.patchId, packageName: targetRow.packageName },
        fields: { [field]: remoteValue },
        failureLabel,
      })
    }
  }

  // ------------------------------------------------------------ DSH settings
  if (isObject(dsh.defaultModel)) {
    const local = localDsh.defaultModel
    const remote = dsh.defaultModel
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:defaultModel',
        kind: 'setting',
        title: '默认模型',
        local: formatModel(local),
        remote: formatModel(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(isObject(local), isObject(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.defaultModel,
        fields: { provider: remote.provider, model: remote.model },
        failureLabel: '默认模型',
      })
    }
  }

  if (Object.hasOwn(dsh, 'reasoningEffort')) {
    const local = localDsh.reasoningEffort
    const remote = dsh.reasoningEffort
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:reasoningEffort',
        kind: 'setting',
        title: '默认思考强度',
        local: formatReasoning(local),
        remote: formatReasoning(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.defaultModel,
        fields: { reasoningEffort: remote },
        failureLabel: '默认思考强度',
      })
    }
  }

  if (Object.hasOwn(dsh, 'transcriptView')) {
    const local = localDsh.transcriptView
    const remote = dsh.transcriptView
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:transcriptView',
        kind: 'setting',
        title: '工作步骤展示',
        local: formatTranscript(local),
        remote: formatTranscript(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.uiChat,
        fields: { transcriptView: remote },
        failureLabel: '工作步骤展示',
      })
    }
  }

  if (Object.hasOwn(dsh, 'performanceUsage')) {
    const local = localDsh.performanceUsage
    const remote = dsh.performanceUsage
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:performanceUsage',
        kind: 'setting',
        title: '性能与用量',
        local: formatPerformance(local),
        remote: formatPerformance(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'config-edit',
        target: DSH_TARGETS.uiChat,
        fields: { performanceUsage: remote },
        failureLabel: '性能与用量',
      })
    }
  }

  if (isObject(dsh.subagent)) {
    if (Object.hasOwn(dsh.subagent, 'enabled')) {
      const local = localDsh.subagentEnabled
      const remote = dsh.subagent.enabled
      if (!deepEqual(local, remote)) {
        add('dsh', {
          id: 'dsh:subagentEnabled',
          kind: 'setting',
          title: '允许为子代理选择模型',
          local: formatBool(local),
          remote: formatBool(remote),
          severity: severityFor(local, remote),
          choiceLabels: presentChoiceLabels(typeof local === 'boolean', typeof remote === 'boolean'),
        }, {
          type: 'config-edit',
          target: DSH_TARGETS.subagent,
          fields: { enabled: remote },
          failureLabel: '子代理模型选择开关',
        })
      }
    }
    if (Object.hasOwn(dsh.subagent, 'allowedModels')) {
      const local = localDsh.subagentModels
      const remote = dsh.subagent.allowedModels
      if (!deepEqual(local, remote)) {
        add('dsh', {
          id: 'dsh:subagentModels',
          kind: 'setting',
          title: '子代理可选模型',
          local: formatModels(local),
          remote: formatModels(remote),
          severity: severityFor(local, remote),
          choiceLabels: presentChoiceLabels(Array.isArray(local), Array.isArray(remote)),
        }, {
          type: 'config-edit',
          target: DSH_TARGETS.subagent,
          fields: { allowedModels: remote },
          failureLabel: '子代理可选模型',
        })
      }
    }
  }

  if (isObject(dsh.sessionTitle)) {
    const localTitle = isObject(localDsh.sessionTitle) ? localDsh.sessionTitle : {}
    for (const [key, title, failureLabel] of [
      ['targetWords', '自动标题目标字数（英文）', '自动标题目标字数（英文）'],
      ['targetCjkCharacters', '自动标题目标汉字数', '自动标题目标汉字数'],
    ]) {
      if (!Object.hasOwn(dsh.sessionTitle, key)) continue
      const local = localTitle[key]
      const remote = dsh.sessionTitle[key]
      if (!deepEqual(local, remote)) {
        add('dsh', {
          id: `dsh:sessionTitle:${key}`,
          kind: 'setting',
          title,
          subtitle: '会话标题',
          local: formatTargetLength(local),
          remote: formatTargetLength(remote),
          severity: severityFor(local, remote),
          choiceLabels: presentChoiceLabels(typeof local === 'number', typeof remote === 'number'),
        }, {
          type: 'config-edit',
          target: DSH_TARGETS.sessionTitle,
          fields: { [key]: remote },
          failureLabel,
        })
      }
    }
  }

  if (Object.hasOwn(dsh, 'locale')) {
    const local = localDsh.locale
    const remote = dsh.locale
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:locale',
        kind: 'setting',
        title: '界面语言',
        local: formatLocale(local),
        remote: formatLocale(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'json-merge',
        file: 'desktop-locale.json',
        fields: { desktop: remote },
        notice: '语言更改可能需要刷新页面或重启 DSH 后生效。',
        failureLabel: '界面语言',
      })
    }
  }

  if (Object.hasOwn(dsh, 'theme')) {
    const local = localDsh.theme
    const remote = dsh.theme
    if (!deepEqual(local, remote)) {
      add('dsh', {
        id: 'dsh:theme',
        kind: 'setting',
        title: '桌面主题',
        local: formatDesktopTheme(local),
        remote: formatDesktopTheme(remote),
        severity: severityFor(local, remote),
        choiceLabels: presentChoiceLabels(!isAbsent(local), !isAbsent(remote)),
      }, {
        type: 'json-merge',
        file: 'desktop-theme.json',
        fields: { desktop: remote },
        notice: '主题更改可能需要刷新页面或重启 DSH 后生效。',
        failureLabel: '桌面主题',
      })
    }
  }

  if (isObject(dsh.notifications)) {
    for (const field of NOTIFICATION_FIELDS) {
      if (!Object.hasOwn(dsh.notifications, field.key)) continue
      const local = localDsh.notifications[field.key]
      const remote = dsh.notifications[field.key]
      if (!deepEqual(local, remote)) {
        add('dsh', {
          id: `dsh:notification:${field.key}`,
          kind: 'setting',
          title: field.label,
          local: formatBool(local),
          remote: formatBool(remote),
          severity: severityFor(local, remote),
          choiceLabels: presentChoiceLabels(typeof local === 'boolean', typeof remote === 'boolean'),
        }, {
          type: 'json-merge',
          file: 'desktop-preferences.json',
          fields: { [field.key]: remote },
          failureLabel: field.label,
        })
      }
    }
  }

  // Optional global AGENTS.md. It is off by default and only participates when
  // the user turns it on and the repository actually contains Config/AGENTS.md.
  if (manifest.globalAgentsEnabled === true && typeof manifest.globalAgents === 'string' && manifest.globalAgents.trim()) {
    let localAgents
    try {
      localAgents = fs.readFileSync(path.join(dshHome(), 'AGENTS.md'), 'utf8')
    } catch {
      localAgents = undefined
    }
    if (typeof localAgents === 'string' && !localAgents.trim()) localAgents = undefined
    const remoteAgents = manifest.globalAgents
    if (localAgents !== remoteAgents) {
      add('dsh', {
        id: 'dsh:globalAgents',
        kind: 'setting',
        title: '全局 AGENTS.md',
        subtitle: '所有工作区共用的说明',
        local: formatContentSummary(localAgents),
        remote: formatContentSummary(remoteAgents),
        severity: severityFor(localAgents, remoteAgents),
        choiceLabels: presentChoiceLabels(typeof localAgents === 'string', true),
      }, {
        type: 'agents-file',
        content: remoteAgents,
        failureLabel: '全局 AGENTS.md',
      })
    }
  }

  const conflictCount = rows.filter((row) => row.severity === 'conflict').length
  const status = rows.length === 0 ? 'synced' : conflictCount > 0 ? 'conflict' : 'differences'
  return { groups, rows, actions, status, conflictCount }
}

function publicState({
  repoUrl,
  branch,
  status,
  message,
  error,
  checkedAt,
  repoGeneratedAt,
  groups,
  lastResult,
  pluginRepoUrl = DEFAULT_PLUGIN_REPO,
  syncGlobalAgents = false,
  globalAgentsAvailable = null,
}) {
  return {
    ok: true,
    repoUrl,
    branch,
    pluginRepoUrl,
    syncGlobalAgents,
    globalAgentsAvailable,
    configPath: CONFIG_PATH,
    status,
    message,
    error: error ?? null,
    checkedAt: checkedAt ?? null,
    repoGeneratedAt: repoGeneratedAt ?? null,
    groups: groups ?? [],
    lastResult: lastResult ?? null,
  }
}

function baseState(local, overrides = {}) {
  return publicState({
    repoUrl: local.repoUrl,
    branch: local.branch,
    status: 'idle',
      message: '点“检查差异”，看看这台电脑和云端配置哪里不一样。',
    error: null,
    checkedAt: null,
    repoGeneratedAt: null,
    groups: [],
    lastResult: local.lastResult,
    syncGlobalAgents: local.syncGlobalAgents === true,
    pluginRepoUrl: DEFAULT_PLUGIN_REPO,
    globalAgentsAvailable: null,
    ...overrides,
  })
}

function initialViewState(local) {
  if (local.lastResult) {
    const failed = Number(local.lastResult.failed ?? 0)
    const unhandled = Number(local.lastResult.unhandled ?? 0)
    const remaining = failed + unhandled
    return baseState(local, {
      status: remaining > 0 ? 'differences' : 'synced',
      message: remaining > 0
        ? '上次同步还有未处理或失败的项目，点“检查差异”继续。'
        : '上次同步已完成；点“检查差异”可再次核对。',
    })
  }
  return baseState(local)
}

function makeFailure(title, message) {
  return { title, message }
}

function managementMessage(code, diagnostic) {
  const messages = {
    'incompatible-version': '插件与当前 DSH 版本不兼容',
    'unsupported-platform': '插件不支持当前平台',
    'not-found': '找不到插件或版本',
    'network': '插件源网络无法访问',
    'build-blocked': '插件安装脚本需要确认，第一版不会自动同意',
    'unexpected-package': '安装结果和清单不一致，已回滚',
    'not-bundle': '这个包不是 DSH 插件',
    'already-installed': '插件已经安装',
    'invalid-spec': '插件安装地址不合法',
    'stop-profile': '需要停止当前 profile 才能继续',
    'bundle-in-use': '插件正在使用中',
    'not-removable': '这个插件不能移除',
    'overridden': '设置被更高优先级配置覆盖',
    'unknown-plugin': '找不到插件',
  }
  if (code && messages[code]) return messages[code]
  if (diagnostic) {
    const line = String(diagnostic).split(/\r?\n/).map((part) => part.trim()).find(Boolean)
    if (line) return line.length > 180 ? `${line.slice(0, 180)}…` : line
  }
  return '请重试；如果持续失败，请查看 DSH 日志'
}

function ensureChangeResult(result, label) {
  if (!result || typeof result !== 'object') {
    throw new Error(`${label}失败：没有返回结果`)
  }
  if (result.error || result.application === 'failed' || result.application === 'overridden' || result.application === 'cancelled') {
    const code = result.error?.code ?? result.application
    throw new Error(`${label}失败：${managementMessage(code, result.error?.diagnostic)}`)
  }
  return result
}

async function executeAction(ctx, action) {
  const notices = []
  if (action.type === 'plugin-install') {
    const installOptions = {
      saveExact: true,
      expected: { name: action.name, version: action.version },
    }
    // A plugin recorded as disabled in the cloud must come up switched off on
    // a machine that did not have it yet. DSH enables a new bundle by default.
    if (typeof action.enabled === 'boolean') installOptions.enabled = action.enabled
    const result = await ctx.pluginManager.installBundle(action.spec, installOptions)
    ensureChangeResult(result, `安装「${action.name}」`)
    if (result.application === 'restart-required') {
      notices.push('有插件更改需要重启 DSH 后生效，请手动重启。')
    }
    return { installed: 1, notices }
  }

  if (action.type === 'plugin-update') {
    if (!action.updateKind) {
      throw new Error('这个插件是本机文件夹安装的，不能在同步里直接更新；请先在插件页移除本机版，再重新同步。')
    }
    let updateResult
    if (action.updateKind === 'registry') {
      updateResult = await ctx.pluginManager.updateBundle(action.name, action.version, {})
    } else if (action.updateKind === 'git') {
      if (!action.spec) throw new Error('这个插件的 Git 来源不完整，不能更新。')
      updateResult = await ctx.pluginManager.updateBundle(action.name, action.version, { spec: action.spec })
    } else {
      throw new Error('这个插件暂不支持在同步里更新，请到插件页手动处理。')
    }
    const change = updateResult?.result
    ensureChangeResult(change, `更新「${action.name}」`)
    if (change.application === 'restart-required') {
      notices.push('有插件更改需要重启 DSH 后生效，请手动重启。')
    }
    return { updated: 1, notices }
  }

  if (action.type === 'plugin-enabled') {
    const result = await ctx.pluginManager.setBundleEnabled(action.name, action.enabled)
    ensureChangeResult(result, `${action.enabled ? '开启' : '关闭'}「${action.name}」`)
    if (result.application === 'restart-required') {
      notices.push('有插件更改需要重启 DSH 后生效，请手动重启。')
    }
    return action.enabled ? { enabled: 1, notices } : { disabled: 1, notices }
  }

  if (action.type === 'config-edit') {
    let entries
    try {
      entries = ctx.configEditor.entries()
    } catch (error) {
      throw new Error(`读取本机设置失败：${humanError(error)}`)
    }
    const entry = entries.find((candidate) => {
      const id = String(candidate?.options?.id ?? '')
      return id === action.target.patchId || id === `include:${action.target.patchId}`
    }) ?? entries.find((candidate) => String(candidate?.options?.name ?? '') === action.target.packageName)
    if (!entry) {
      throw new Error(`找不到要修改的设置项；请确认对应插件已安装并启用。`)
    }
    await ctx.configEditor.editRow(entry, (current) => ({ ...current, ...action.fields }))
    return { notices }
  }

  if (action.type === 'json-merge') {
    const file = path.join(dshHome(), action.file)
    const current = readJsonObject(file) ?? {}
    writeJsonFile(file, { ...current, ...action.fields })
    if (action.notice) notices.push(action.notice)
    return { notices }
  }

  if (action.type === 'whale-file') {
    if (action.group === 'size') {
      writeJsonFile(path.join(dshHome(), '.dshw-size.json'), { ...action.data, updatedAt: new Date().toISOString() })
    } else if (action.group === 'bubble') {
      writeJsonFile(path.join(dshHome(), '.dshw-bubble.json'), action.data)
    } else if (action.group === 'usage') {
      const file = path.join(dshHome(), '.dshw-usage.json')
      const current = readJsonObject(file) ?? {}
      writeJsonFile(file, { ...current, settings: action.data })
    } else {
      throw new Error('不支持的插件设置分组。')
    }
    return { notices }
  }

  if (action.type === 'agents-file') {
    if (typeof action.content !== 'string') throw new Error('全局 AGENTS.md 内容不完整。')
    writeTextFile(path.join(dshHome(), 'AGENTS.md'), action.content)
    notices.push('全局 AGENTS.md 已更新；新会话或下一次请求会读取它。')
    return { notices }
  }

  throw new Error('不支持的同步操作。')
}

function profileDirectory(ctx) {
  if (ctx?.profileContext?.dir) return ctx.profileContext.dir
  if (process.env.DSH_PROFILE_DIR) return process.env.DSH_PROFILE_DIR
  try {
    if (ctx.configEditor.documentPath) return path.dirname(ctx.configEditor.documentPath)
  } catch {
    // fall through
  }
  return undefined
}

function createBackup(ctx) {
  const profileDir = profileDirectory(ctx)
  const home = dshHome()
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
  const backupDir = path.join(home, 'backups', BACKUP_DIR_NAME, `${stamp}-${Math.random().toString(36).slice(2, 6)}`)
  fs.mkdirSync(path.join(backupDir, 'profile'), { recursive: true })
  fs.mkdirSync(path.join(backupDir, 'home'), { recursive: true })
  if (!profileDir) throw new Error('找不到当前 profile 目录，无法备份。')

  const profileFiles = ['package.json', 'cordis.patch.yml', 'pnpm-lock.yaml', 'cordis.yml', 'compatibility.json']
  const homeFiles = [
    'AGENTS.md',
    'cordis.patch.yml',
    'desktop-preferences.json',
    'desktop-preferences-extra.json',
    'desktop-locale.json',
    'desktop-theme.json',
    '.dshw-size.json',
    '.dshw-bubble.json',
    '.dshw-usage.json',
    STATE_FILE_NAME,
  ]
  for (const file of profileFiles) {
    const source = path.join(profileDir, file)
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(backupDir, 'profile', file))
  }
  for (const file of homeFiles) {
    const source = path.join(home, file)
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(backupDir, 'home', file))
  }
  return backupDir
}

function buildSummary({ applied, keptLocal, unhandled, installed, updated, enabled, disabled, failed }) {
  let text = `已应用 ${applied} 项，本机保留 ${keptLocal} 项，未处理 ${unhandled} 项。`
  const extras = []
  if (installed) extras.push(`安装插件 ${installed} 个`)
  if (updated) extras.push(`更新插件 ${updated} 个`)
  if (enabled || disabled) extras.push(`开启/关闭插件 ${enabled + disabled} 个`)
  if (failed) extras.push(`失败 ${failed} 项`)
  if (extras.length > 0) text += `${extras.join('，')}。`
  return text
}

function remainingGroups(plan, localIds, successIds) {
  const groups = []
  for (const group of plan.groups) {
    const rows = group.rows.filter((row) => !localIds.has(row.id) && !successIds.has(row.id))
    if (rows.length > 0) groups.push({ ...group, rows })
  }
  return groups
}

async function planFromRepository(ctx, repoUrl, branch, options = {}) {
  const manifest = await fetchManifest(repoUrl, branch)
  manifest.globalAgentsEnabled = options.globalAgentsEnabled === true
  if (manifest.globalAgentsEnabled) {
    manifest.globalAgents = await fetchOptionalRepositoryText(repoUrl, branch, GLOBAL_AGENTS_PATH)
  } else {
    manifest.globalAgents = undefined
  }
  manifest.pluginRepoUrl = pluginRepoUrlFromManifest(manifest)
  const [bundles, snapshot] = await Promise.all([
    ctx.pluginManager.listBundles().then((list) => new Map(list.map((item) => [item.name, item]))),
    Promise.resolve()
      .then(() => readConfigSnapshot(ctx)),
  ])
  return { manifest, plan: buildPlan(ctx, manifest, bundles, snapshot), bundles, snapshot }
}

function gitPushEnvironment() {
  return { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }
}

async function readGitConfigValue(key) {
  try {
    const value = await runExecutable('git', ['config', '--get', key], {
      timeout: 5_000,
      env: gitPushEnvironment(),
    })
    return value.trim()
  } catch {
    return ''
  }
}

function gitFailureMessage(error, stage = 'upload') {
  const text = `${error?.stderr ?? ''}\n${error?.stdout ?? ''}\n${error?.message ?? ''}`
  if (stage === 'clone' && /unable to access|Could not resolve|timed out|Failed to connect|network|404|not found/i.test(text)) {
    return '无法访问云端配置，请检查网络后再保存。'
  }
  if (/Authentication failed|could not read Username|Permission denied|Write access to repository not granted|remote: Permission|returned error: 40[13]/i.test(text)) {
    return '保存到云端需要这台电脑有 GitHub 推送权限。请先在这台电脑上登录 GitHub 或配置 Git 凭据，然后再试。'
  }
  if (/non-fast-forward|fetch first|rejected/i.test(text)) {
    return '云端配置刚刚有新的提交，请重新检查后再保存。'
  }
  if (/not a git repository|git: command not found|不是内部或外部命令|不是可识别的命令/i.test(text)) {
    return '找不到可用的 Git，无法保存到云端。请确认这台电脑已安装 Git。'
  }
  return `保存到云端失败：${humanError(error)}`
}

function readAgentsFromRepository(directory) {
  try {
    const text = fs.readFileSync(path.join(directory, ...GLOBAL_AGENTS_PATH.split('/')), 'utf8')
    return text.trim() ? text : undefined
  } catch {
    return undefined
  }
}

async function cloneConfigRepository(repoUrl, branch) {
  const { owner, repo } = normalizeRepoUrl(repoUrl)
  const safeBranch = normalizeBranch(branch)
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-config-sync-push-'))
  try {
    await runExecutable('git', [
      '-c', 'core.autocrlf=false',
      'clone', '--quiet', '--depth', '1', '--branch', safeBranch,
      `https://github.com/${owner}/${repo}.git`, directory,
    ], {
      timeout: 120_000,
      env: gitPushEnvironment(),
    })
    const configFile = path.join(directory, ...CONFIG_PATH.split('/'))
    let manifest
    try {
      manifest = validateManifest(JSON.parse(fs.readFileSync(configFile, 'utf8').replace(/^\uFEFF/, '')))
    } catch (error) {
      throw new RepoError('云端配置里的同步内容看不懂，已停止保存。', error)
    }
    return { directory, manifest, branch: safeBranch }
  } catch (error) {
    removeTemporaryDirectory(directory)
    if (error instanceof RepoError) throw error
    throw new RepoError(gitFailureMessage(error, 'clone'), error)
  }
}

async function pushPreparedManifest({ directory, branch, nextManifest, manifestChanged, agentsContent }) {
  const configFile = path.join(directory, ...CONFIG_PATH.split('/'))
  const staged = []
  if (manifestChanged) {
    writeTextFile(configFile, `${JSON.stringify(nextManifest, null, 2)}\n`)
    staged.push(CONFIG_PATH)
  }
  if (typeof agentsContent === 'string') {
    writeTextFile(path.join(directory, ...GLOBAL_AGENTS_PATH.split('/')), agentsContent)
    staged.push(GLOBAL_AGENTS_PATH)
  }
  if (staged.length === 0) throw new RepoError('本机没有可保存的变化。')

  await runExecutable('git', ['add', '--', ...staged], {
    cwd: directory,
    timeout: 30_000,
    env: gitPushEnvironment(),
  })
  const status = await runExecutable('git', ['status', '--porcelain'], {
    cwd: directory,
    timeout: 30_000,
    env: gitPushEnvironment(),
  })
  if (!status.trim()) throw new RepoError('本机没有可保存的变化。')

  const configuredName = await readGitConfigValue('user.name')
  const configuredEmail = await readGitConfigValue('user.email')
  const name = configuredName || 'DSH Config Sync'
  const email = configuredEmail || 'dsh-config-sync@users.noreply.github.com'
  await runExecutable('git', [
    '-c', `user.name=${name}`,
    '-c', `user.email=${email}`,
    'commit', '--quiet', '-m', 'Sync local DSH configuration',
  ], {
    cwd: directory,
    timeout: 60_000,
    env: gitPushEnvironment(),
  })
  await runExecutable('git', ['push', '--quiet', 'origin', `HEAD:${branch}`], {
    cwd: directory,
    timeout: 120_000,
    env: gitPushEnvironment(),
  })
}

async function uploadLocalConfig(ctx) {
  const local = readLocalState()
  cleanupStaleTemporaryDirectories()
  const [bundles, snapshot] = await Promise.all([
    ctx.pluginManager.listBundles().then((list) => new Map(list.map((item) => [item.name, item]))),
    Promise.resolve().then(() => readConfigSnapshot(ctx)),
  ])
  let clone
  try {
    // The upload reads the current remote through its own clone, never through
    // the raw/CDN cache used by read-only checks, so a repeated upload never
    // mistakes a cached previous value for a concurrent change.
    clone = await cloneConfigRepository(local.repoUrl, local.branch)
    const remoteManifest = clone.manifest
    const remoteAgents = local.syncGlobalAgents ? readAgentsFromRepository(clone.directory) : undefined
    const upload = await buildUploadManifest(remoteManifest, bundles, snapshot, local.syncGlobalAgents, remoteAgents)
    if (!upload.manifestChanged && !upload.agentsChanged) {
      throw new RepoError('本机没有可保存的变化。')
    }
    const nextManifest = validateManifest({ ...upload.next, format: 1 })
    await pushPreparedManifest({
      directory: clone.directory,
      branch: clone.branch,
      nextManifest,
      manifestChanged: upload.manifestChanged,
      agentsContent: upload.agentsChanged ? upload.agentsAfter : undefined,
    })
    const afterManifest = {
      ...nextManifest,
      pluginRepoUrl: pluginRepoUrlFromManifest(nextManifest),
      syncGlobalAgents: local.syncGlobalAgents,
      globalAgentsEnabled: local.syncGlobalAgents,
      globalAgents: upload.agentsAfter,
    }
    let afterPlan = null
    try {
      afterPlan = buildPlan(ctx, afterManifest, bundles, snapshot)
    } catch (error) {
      console.warn(`[dsh-config-sync] refresh after upload failed: ${humanError(error)}`)
    }
    return { local, afterManifest, afterPlan, upload }
  } catch (error) {
    if (error instanceof RepoError) throw error
    throw new RepoError(gitFailureMessage(error), error)
  } finally {
    if (clone) removeTemporaryDirectory(clone.directory)
  }
}

async function checkRepository(ctx) {
  const local = readLocalState()
  const checkedAt = new Date().toISOString()
  try {
    const { manifest, plan } = await planFromRepository(ctx, local.repoUrl, local.branch, {
      globalAgentsEnabled: local.syncGlobalAgents,
    })
    const state = publicState({
      repoUrl: local.repoUrl,
      branch: local.branch,
      pluginRepoUrl: manifest.pluginRepoUrl,
      syncGlobalAgents: local.syncGlobalAgents,
      globalAgentsAvailable: local.syncGlobalAgents
        ? (typeof manifest.globalAgents === 'string' && manifest.globalAgents.trim().length > 0)
        : null,
      status: plan.status,
      message: plan.rows.length === 0
        ? '已是最新，没有需要处理的差异。'
        : `发现 ${plan.rows.length} 项不同；选好后点“应用选择”。`,
      error: null,
      checkedAt,
      repoGeneratedAt: manifest.generatedAt,
      groups: plan.groups,
      lastResult: null,
    })
    writeLocalState({ ...local, lastResult: null })
    return state
  } catch (error) {
    const message = humanError(error)
    writeLocalState({ ...local, lastResult: null })
    return publicState({
      repoUrl: local.repoUrl,
      branch: local.branch,
      syncGlobalAgents: local.syncGlobalAgents,
      status: 'error',
      message,
      error: message,
      checkedAt,
      repoGeneratedAt: null,
      groups: [],
      lastResult: null,
    })
  }
}

async function applyChoices(ctx, rawChoices) {
  if (!isObject(rawChoices)) throw new Error('没有收到选择内容。')
  const choices = {}
  for (const [id, choice] of Object.entries(rawChoices)) {
    if (choice !== 'local' && choice !== 'remote') throw new Error('选择内容不合法。')
    choices[id] = choice
  }
  if (Object.keys(choices).length === 0) throw new Error('还没有选择任何项。')

  const local = readLocalState()
  const { manifest, plan } = await planFromRepository(ctx, local.repoUrl, local.branch, {
    globalAgentsEnabled: local.syncGlobalAgents,
  })
  const known = new Set(plan.rows.map((row) => row.id))
  const stale = Object.keys(choices).filter((id) => !known.has(id))
  if (stale.length > 0) throw new Error('差异已经变化，请重新检查后再应用。')

  const chosenRows = plan.rows.filter((row) => Object.hasOwn(choices, row.id))
  const remoteRows = chosenRows.filter((row) => choices[row.id] === 'remote')
  const localRows = chosenRows.filter((row) => choices[row.id] === 'local')
  const unhandled = plan.rows.length - chosenRows.length
  const localIds = new Set(localRows.map((row) => row.id))

  let backupDir = null
  if (remoteRows.length > 0) {
    try {
      backupDir = createBackup(ctx)
    } catch (error) {
      throw new Error(`自动备份失败，已取消本次应用：${humanError(error)}`)
    }
  }

  const failures = []
  const notices = []
  const successIds = new Set()
  const counts = {
    applied: 0,
    installed: 0,
    updated: 0,
    enabled: 0,
    disabled: 0,
    failed: 0,
  }

  if (backupDir) notices.push('应用前已自动备份当前配置。')

  for (const row of remoteRows) {
    try {
      const effects = await executeAction(ctx, plan.actions.get(row.id))
      successIds.add(row.id)
      counts.applied += 1
      counts.installed += effects.installed ?? 0
      counts.updated += effects.updated ?? 0
      counts.enabled += effects.enabled ?? 0
      counts.disabled += effects.disabled ?? 0
      for (const notice of effects.notices ?? []) notices.push(notice)
    } catch (error) {
      counts.failed += 1
      failures.push(makeFailure(row.title, humanError(error)))
      console.warn(`[dsh-config-sync] ${row.title}: ${humanError(error)}`)
    }
  }

  const result = {
    summary: buildSummary({
      applied: counts.applied,
      keptLocal: localRows.length,
      unhandled,
      installed: counts.installed,
      updated: counts.updated,
      enabled: counts.enabled,
      disabled: counts.disabled,
      failed: counts.failed,
    }),
    applied: counts.applied,
    keptLocal: localRows.length,
    unhandled,
    installed: counts.installed,
    updated: counts.updated,
    enabled: counts.enabled,
    disabled: counts.disabled,
    failed: counts.failed,
    failures,
    notices: [...new Set(notices)],
  }

  let afterPlan = null
  try {
    const bundles = await ctx.pluginManager.listBundles()
    const snapshot = readConfigSnapshot(ctx)
    afterPlan = buildPlan(ctx, manifest, new Map(bundles.map((item) => [item.name, item])), snapshot)
  } catch (error) {
    console.warn(`[dsh-config-sync] refresh after apply failed: ${humanError(error)}`)
  }

  let groups = []
  let status = 'synced'
  let message = '同步完成。'
  if (afterPlan) {
    groups = remainingGroups(afterPlan, localIds, successIds)
    const remaining = groups.reduce((sum, group) => sum + group.rows.length, 0)
    if (remaining > 0) {
      status = groups.some((group) => group.rows.some((row) => row.severity === 'conflict')) ? 'conflict' : 'differences'
      message = `还有 ${remaining} 项差异；可以继续检查。`
    }
  } else {
    status = 'differences'
    message = '结果已记录，但重新读取本机状态失败；请点“检查差异”再次核对。'
  }

  writeLocalState({
    ...local,
    lastResult: result,
    lastBackup: backupDir ?? local.lastBackup,
  })

  const state = publicState({
    repoUrl: local.repoUrl,
    branch: local.branch,
    pluginRepoUrl: manifest.pluginRepoUrl,
    syncGlobalAgents: local.syncGlobalAgents,
    globalAgentsAvailable: local.syncGlobalAgents
      ? (typeof manifest.globalAgents === 'string' && manifest.globalAgents.trim().length > 0)
      : null,
    status,
    message,
    error: null,
    checkedAt: new Date().toISOString(),
    repoGeneratedAt: manifest.generatedAt,
    groups,
    lastResult: result,
  })
  return { ok: true, result, state }
}

function isLoopbackHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') return true
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
}

function allowedRequest(ctx, req) {
  try {
    const headers = req.headers || {}
    const host = String(headers.host || '')
    if (!host) return false
    const site = String(headers['sec-fetch-site'] || '').toLowerCase()
    if (site === 'cross-site') return false
    const origin = headers.origin
    if (origin !== undefined && origin !== '') {
      if (origin === 'null') return false
      let originUrl
      try {
        originUrl = new URL(origin)
      } catch {
        return false
      }
      if (originUrl.host.toLowerCase() !== host.toLowerCase()) return false
    }
    let hostname = ''
    try {
      hostname = new URL(`http://${host}`).hostname
    } catch {
      return false
    }
    if (isLoopbackHostname(hostname)) return true
    const conn = ctx.get('connection')
    if (conn && typeof conn.admit === 'function') {
      try {
        const admission = conn.admit({ headers, method: req.method, url: req.url })
        return !!(admission && admission.peer)
      } catch {
        return false
      }
    }
    return false
  } catch {
    return false
  }
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('请求内容太大。'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('请求内容不是有效 JSON。'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, payload) {
  try {
    const body = JSON.stringify(payload)
    res.writeHead(statusCode, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-length': Buffer.byteLength(body),
    })
    res.end(body)
  } catch {
    try {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('internal error')
    } catch {
      // The socket may already be closed.
    }
  }
}

function requireMethod(req, res, method) {
  if (req.method === method) return true
  sendJson(res, 405, { ok: false, error: `只支持 ${method} 请求。` })
  return false
}

export function apply(ctx, config = {}) {
  setConfiguredPluginExclusions(config?.excludePlugins)
  runtimeHome = ctx.profileContext?.home ?? null
  let applying = false

  const guard = (handler) => async (req, res, peer) => {
    try {
      if (!allowedRequest(ctx, req)) {
        sendJson(res, 403, { ok: false, error: '这个请求不是来自本机 DSH 页面。' })
        return
      }
      await handler(req, res, peer)
    } catch (error) {
      console.warn(`[dsh-config-sync] request failed: ${humanError(error)}`)
      sendJson(res, 500, { ok: false, error: humanError(error) })
    }
  }

  const stateHandler = guard(async (req, res) => {
    if (!requireMethod(req, res, 'GET')) return
    sendJson(res, 200, initialViewState(readLocalState()))
  })

  const checkHandler = guard(async (req, res) => {
    if (!requireMethod(req, res, 'POST')) return
    await readRequestBody(req).catch(() => ({}))
    sendJson(res, 200, await checkRepository(ctx))
  })

  const applyHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以应用改动。' })
      return
    }
    if (applying) {
      sendJson(res, 409, { ok: false, error: '上一次应用还没有完成，请稍等。' })
      return
    }
    applying = true
    try {
      const body = await readRequestBody(req)
      const result = await applyChoices(ctx, body?.choices)
      sendJson(res, 200, result)
    } catch (error) {
      sendJson(res, 200, { ok: false, error: humanError(error) })
    } finally {
      applying = false
    }
  })

  const uploadHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
    sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以把本机配置保存到云端。' })
      return
    }
    if (applying) {
      sendJson(res, 409, { ok: false, error: '上一次操作还没有完成，请稍等。' })
      return
    }
    applying = true
    try {
      const body = await readRequestBody(req)
      if (body?.confirm !== true) throw new Error('还没有确认保存到云端。')
      const result = await uploadLocalConfig(ctx)
      const local = result.local
      let state
      if (result.afterPlan) {
        const remaining = result.afterPlan.rows.length
        state = publicState({
          repoUrl: local.repoUrl,
          branch: local.branch,
          pluginRepoUrl: result.afterManifest.pluginRepoUrl,
          syncGlobalAgents: local.syncGlobalAgents,
          globalAgentsAvailable: local.syncGlobalAgents
            ? (typeof result.afterManifest.globalAgents === 'string' && result.afterManifest.globalAgents.trim().length > 0)
            : null,
          status: result.afterPlan.status,
          message: remaining > 0
            ? `已保存本机配置到云端。还有 ${remaining} 项差异没有处理（例如本机未安装的插件或自建插件版本）。`
            : '已保存本机配置到云端；现在本机和云端配置一致。',
          error: null,
          checkedAt: new Date().toISOString(),
          repoGeneratedAt: result.afterManifest.generatedAt,
          groups: result.afterPlan.groups,
          lastResult: null,
        })
      } else {
        state = baseState({ ...local, lastResult: null }, {
          pluginRepoUrl: result.afterManifest.pluginRepoUrl,
          status: 'idle',
          message: '已保存本机配置到云端；请点“检查差异”查看最新状态。',
        })
      }
      writeLocalState({ ...local, lastResult: null })
      sendJson(res, 200, { ok: true, state })
    } catch (error) {
      sendJson(res, 200, { ok: false, error: humanError(error) })
    } finally {
      applying = false
    }
  })

  const settingsHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
    sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以修改云端配置设置。' })
      return
    }
    try {
      const body = await readRequestBody(req)
      const repoUrl = normalizeRepoUrl(body?.repoUrl).url
      const branch = normalizeBranch(body?.branch)
      const current = readLocalState()
      const syncGlobalAgents = typeof body?.syncGlobalAgents === 'boolean'
        ? body.syncGlobalAgents
        : current.syncGlobalAgents
      const next = { ...current, repoUrl, branch, syncGlobalAgents, lastResult: null }
      writeLocalState(next)
      sendJson(res, 200, { ok: true, state: baseState(next) })
    } catch (error) {
      sendJson(res, 200, { ok: false, error: humanError(error) })
    }
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/state`,
    auth: 'anonymous',
    handler: stateHandler,
  }), 'dsh-config-sync: state route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/check`,
    auth: 'anonymous',
    handler: checkHandler,
  }), 'dsh-config-sync: check route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/apply`,
    auth: 'required',
    handler: applyHandler,
  }), 'dsh-config-sync: apply route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/settings`,
    auth: 'required',
    handler: settingsHandler,
  }), 'dsh-config-sync: settings route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/upload`,
    auth: 'required',
    handler: uploadHandler,
  }), 'dsh-config-sync: upload route')
}

// Internal helpers exported for the repository's unit tests.
export {
  buildDynamicPluginCollections,
  buildPlan,
  buildUploadManifest,
  executeAction,
  isManagedPluginBundle,
  normalizeExcludedPlugins,
  setConfiguredPluginExclusions,
  validateManifest,
}
