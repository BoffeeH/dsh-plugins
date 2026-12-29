/**
 * @local/dsh-gitsnap — Host half.
 *
 * Exposes same-origin endpoints used by the Conversation "快照" view:
 *   GET  /gitsnap-dsh/state
 *   POST /gitsnap-dsh/generate
 *   POST /gitsnap-dsh/snapshot
 *   POST /gitsnap-dsh/metadata
 *   POST /gitsnap-dsh/settings
 *
 * Projects are no longer inferred from the Session's cwd alone. A root turn
 * may edit projects under projectsRoot while its workspace is somewhere else,
 * so the Host tracks:
 *   - `workspace/changes` summaries mapped to managed projects, and
 *   - content-sensitive Git working-tree fingerprints captured per turn when
 *     automatic snapshots are enabled (this also catches shell/subagent edits).
 *
 * Automatic snapshots run after a root Session's completed turn, generate
 * version/title/body through the configured LLM, and commit using the same
 * safe snapshot path as manual confirmation. Manual mode calls the model only
 * after an explicit click on "生成内容" (generate content), fills the three
 * fields into the form, and waits for the user to confirm.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import Schema from '@deepseek-ai/schemastery'
import { GitSnapError, errorMessage } from './lib/errors.js'
import {
  DEFAULT_PROJECTS_ROOT,
  RECENT_SNAPSHOT_LIMIT,
  canonicalizeLoosePath,
  collectChangeEvidence,
  createSnapshot,
  findProjectForPath,
  getRepoStatus,
  getWorktreeFingerprint,
  inspectProject,
  listManagedProjects,
  readSnapshotMetadata,
  resolveManagedProject,
  updateSnapshotMetadata,
  validateProjectsRootForSave,
} from './lib/git-project.js'
import { buildNaturalPrompt, extractLatestUserPrompt } from './lib/prompt.js'
import { generateMetadataWithLlm } from './lib/metadata-ai.js'
import { createAutoSnapshotSessionStore, defaultAutoSnapshotSessionsFile } from './lib/auto-snapshot-sessions.js'

export const name = 'dsh-gitsnap'
export const inject = ['webServer', 'sessions', 'configEditor']

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).volatile(),
  projectsRoot: Schema.string().default(DEFAULT_PROJECTS_ROOT).volatile(),
})

const ROUTE_BASE = '/gitsnap-dsh'
const MAX_BODY_BYTES = 2 * 1024 * 1024
const IS_WINDOWS = process.platform === 'win32'

function volatileValue(value, fallback) {
  if (value && typeof value.get === 'function') {
    try {
      const current = value.get()
      return current === undefined ? fallback : current
    } catch {
      return fallback
    }
  }
  return value === undefined ? fallback : value
}

function readSettings(config) {
  const enabled = volatileValue(config && config.enabled, true) !== false
  const rawRoot = volatileValue(config && config.projectsRoot, DEFAULT_PROJECTS_ROOT)
  const projectsRoot = typeof rawRoot === 'string' && rawRoot.trim() ? rawRoot : DEFAULT_PROJECTS_ROOT
  // Legacy global autoSnapshot config is intentionally ignored: auto snapshots
  // are now an explicit per-conversation switch stored by the session store.
  return { enabled, autoSnapshot: false, projectsRoot }
}

function isLoopbackHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') return true
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
}

/** Same-origin / local-owner guard, matching the installed config-sync plugin. */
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
    const connection = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
    if (connection && typeof connection.admit === 'function') {
      try {
        const admission = connection.admit({ headers, method: req.method, url: req.url })
        return Boolean(admission && admission.peer)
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
    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new GitSnapError('body-too-large', '提交内容太大（上限 2 MB）。'))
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
        const parsed = JSON.parse(text)
        if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('not an object')
        resolve(parsed)
      } catch {
        reject(new GitSnapError('invalid-json', '请求内容不是有效的 JSON。'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, payload) {
  try {
    const body = JSON.stringify(payload)
    res.writeHead(status, {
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

function getSessionCwd(ctx, session) {
  const headerCwd = session && session.header && typeof session.header.cwd === 'string'
    ? session.header.cwd
    : ''
  if (headerCwd.trim()) return headerCwd
  try {
    const workingDirectory = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : undefined
    if (workingDirectory && typeof workingDirectory.get === 'function') {
      const cwd = workingDirectory.get(session)
      if (typeof cwd === 'string' && cwd.trim()) return cwd
    }
  } catch {
    // Fall through to the empty cwd.
  }
  return ''
}

function chooseSession(ctx, requestedId) {
  const id = typeof requestedId === 'string' ? requestedId.trim() : ''
  if (!id) return { session: null, pickedBy: 'none' }
  const requested = ctx.sessions.get(id)
  if (requested) return { session: requested, pickedBy: 'requested' }
  // A stale Session id must never fall back to another project.
  return { session: null, pickedBy: 'stale' }
}

function normalizeSessionId(value) {
  if (typeof value !== 'string') return ''
  const id = value.trim()
  return id.length <= 200 ? id : ''
}

function normalizeProjectPath(value) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  return text && text.length <= 1024 ? text : ''
}

function blankProject(code, message, extra = {}) {
  return {
    eligible: false,
    code,
    message,
    changes: [],
    changeCount: 0,
    changesTruncated: false,
    snapshots: [],
    totalSnapshotCount: 0,
    versionHints: null,
    canSnapshot: false,
    blockedReason: message,
    canEditMetadata: false,
    editBlockedReason: message,
    ...extra,
  }
}

function emptyAuto() {
  return { running: false, turn: null, startedAt: null, finishedAt: null, results: [] }
}

function safeLatestPrompt(session) {
  try {
    return extractLatestUserPrompt(session)
  } catch {
    return ''
  }
}

function safeNaturalPrompt(session, sinceTime) {
  try {
    return buildNaturalPrompt(session, sinceTime)
  } catch {
    return ''
  }
}

function isMainSession(session) {
  const header = session && session.header
  if (!header) return true
  if (header.origin === 'subagent') return false
  if (typeof header.delegationDepth === 'number' && header.delegationDepth > 0) return false
  return true
}

function pathKey(value) {
  const resolved = path.resolve(value)
  return IS_WINDOWS ? resolved.toLowerCase() : resolved
}

function samePath(left, right) {
  return pathKey(left) === pathKey(right)
}

function summaryChangedProjectPaths(summary, projectsRoot) {
  const result = new Set()
  if (!summary || !Array.isArray(summary.files)) return result
  let rootReal
  try {
    rootReal = fs.realpathSync.native(path.resolve(projectsRoot))
  } catch {
    return result
  }
  const rootKey = pathKey(rootReal)
  const cwd = summary.cwd || ''
  for (const file of summary.files) {
    if (!file || typeof file.path !== 'string') continue
    const rawAbsolute = path.isAbsolute(file.path) ? path.resolve(file.path) : path.resolve(cwd, file.path)
    const absolute = canonicalizeLoosePath(rawAbsolute)
    const rel = path.relative(rootKey, pathKey(absolute))
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue
    const first = rel.split(path.sep).filter(Boolean)[0]
    if (!first) continue
    const candidate = path.join(rootReal, first)
    try {
      if (!fs.statSync(candidate).isDirectory()) continue
      if (!fs.existsSync(path.join(candidate, '.git'))) continue
      const canonical = fs.realpathSync.native(candidate)
      if (samePath(path.dirname(canonical), rootReal)) result.add(canonical)
    } catch {
      // A deleted/nonexistent project cannot be snapshotted.
    }
  }
  return result
}

function generationStamp({ evidence, versionHints, snapshots }) {
  return createHash('sha256')
    .update(JSON.stringify({
      changes: evidence.changes,
      diff: evidence.diff,
      diffTruncated: evidence.diffTruncated,
      untrackedFiles: evidence.untrackedFiles,
      hints: versionHints || null,
      recent: (snapshots || []).slice(0, 8).map(item => ({
        version: item.version || '', title: item.title || '', date: item.date || '',
      })),
    }))
    .digest('hex')
}

/**
 * Cheap recency signal for default project selection. Does not run Git:
 * it looks at files whose mtime moves when a project is snapshotted or edited
 * (Git reflog, snapshot JSON, dirty files, and the project directory itself).
 */
function projectActivityAt(projectPath, changes) {
  let latest = 0
  const consider = file => {
    try {
      const stat = fs.statSync(file)
      if (stat.mtimeMs > latest) latest = stat.mtimeMs
    } catch {
      // Missing/deleted paths do not contribute.
    }
  }
  consider(path.join(projectPath, '.git', 'logs', 'HEAD'))
  consider(path.join(projectPath, '.git', 'HEAD'))
  consider(path.join(projectPath, '.git'))
  consider(path.join(projectPath, '.gitsnap', 'snapshots.json'))
  consider(projectPath)
  for (const change of (changes || []).slice(0, 40)) {
    if (change && typeof change.file === 'string' && change.file) consider(path.join(projectPath, change.file))
  }
  return latest
}

function autoResultsForClient(state) {
  if (!state) return emptyAuto()
  return {
    running: Boolean(state.running),
    turn: state.turn ?? null,
    startedAt: state.startedAt || null,
    finishedAt: state.finishedAt || null,
    results: (state.results || []).map(item => ({
      projectPath: item.projectPath || '',
      name: item.name || '',
      status: item.status || 'error',
      message: String(item.message || '').slice(0, 1000),
      ...(item.hash ? { hash: item.hash, shortHash: item.shortHash || String(item.hash).slice(0, 7) } : {}),
      ...(item.version ? { version: item.version } : {}),
      ...(item.title ? { title: item.title } : {}),
      ...(item.model ? { model: item.model } : {}),
      at: item.at || null,
    })),
  }
}

export function apply(ctx, config = {}) {
  const locks = new Map()
  const lifetime = new AbortController()
  let disposed = false
  /** sessionId -> Map<projectPath, { at, turn }> (projects actually changed) */
  const activity = new Map()
  /** `${sessionId}\0${turn}` -> { root, promise } */
  const turnBaselines = new Map()
  /** sessionId -> latest auto-snapshot batch state */
  const autoState = new Map()
  /** sessionId -> tail promise for serializing auto jobs */
  const autoChains = new Map()
  /** sessionId|projectPath -> { stamp, result } for manual generation reuse */
  const generationCache = new Map()
  /** Per-conversation automatic snapshot switches (default off, persisted in DSH_HOME). */
  const autoSnapshotSessions = createAutoSnapshotSessionStore(defaultAutoSnapshotSessionsFile())
  const generationControllers = new Set()
  /** sessionId -> cached inference from the Session's recent events */
  const sessionInferenceCache = new Map()

  function withProjectLock(projectPath, task) {
    const key = projectPath.toLowerCase()
    const previous = locks.get(key) || Promise.resolve()
    const run = previous.catch(() => {}).then(task)
    locks.set(key, run.then(() => undefined, () => undefined))
    return run
  }

  function touchProject(sessionId, projectPath, turn) {
    if (!sessionId || !projectPath) return
    let map = activity.get(sessionId)
    if (!map) {
      map = new Map()
      activity.set(sessionId, map)
    }
    map.set(projectPath, { at: Date.now(), turn: turn ?? null })
  }

  /**
   * Default project recognition for a conversation. The workspace is
   * deliberately irrelevant: we look for a managed project path mentioned in
   * the latest direct user message or recent Session events (including tool
   * calls/results). This survives Host restarts because the Session log does.
   */
  function inferProjectFromSession(session, managed) {
    if (!session || !Array.isArray(managed) || !managed.length) return null
    let events = []
    try {
      events = typeof session.snapshotEvents === 'function' ? session.snapshotEvents() : []
    } catch {
      events = []
    }
    const sessionId = String(session.id || '')
    const pathsKey = managed.map(project => project.path).join('\u0000')
    const cached = sessionInferenceCache.get(sessionId)
    if (cached && cached.length === events.length && cached.pathsKey === pathsKey) return cached.path

    const ordered = [...managed].sort((left, right) => right.path.length - left.path.length)
    const needles = ordered.map(project => ({
      path: project.path,
      values: [...new Set([
        project.path,
        project.path.replaceAll('\\', '/'),
        JSON.stringify(project.path).slice(1, -1),
      ].map(value => value.toLowerCase()))],
    }))
    const find = text => {
      if (!text) return null
      const lower = String(text).toLowerCase()
      for (const item of needles) {
        if (item.values.some(value => value && lower.includes(value))) return item.path
      }
      return null
    }

    let found = find(safeLatestPrompt(session))
    if (!found && events.length) {
      const start = Math.max(0, events.length - 80)
      for (let index = events.length - 1; index >= start; index--) {
        let text
        try {
          text = JSON.stringify(events[index])
        } catch {
          continue
        }
        if (!text) continue
        if (text.length > 250_000) text = text.slice(0, 250_000)
        found = find(text)
        if (found) break
      }
    }
    const result = found || null
    sessionInferenceCache.set(sessionId, { length: events.length, pathsKey, path: result })
    if (sessionInferenceCache.size > 50) {
      const first = sessionInferenceCache.keys().next().value
      sessionInferenceCache.delete(first)
    }
    return result
  }

  function generationKey(sessionId, projectPath) {
    return `${sessionId}|${projectPath.toLowerCase()}`
  }

  function dropGeneration(sessionId, projectPath) {
    generationCache.delete(generationKey(sessionId, projectPath))
  }

  function rememberGeneration(sessionId, projectPath, stamp, result) {
    generationCache.set(generationKey(sessionId, projectPath), { stamp, result })
    if (generationCache.size > 200) {
      const first = generationCache.keys().next().value
      generationCache.delete(first)
    }
  }

  async function captureProjectBaselines(projectsRoot) {
    try {
      const managed = await listManagedProjects(projectsRoot)
      const entries = await Promise.all(managed.map(async project => {
        try {
          return [project.path, await getWorktreeFingerprint(project.path)]
        } catch (error) {
          return [project.path, { dirty: true, digest: `error:${errorMessage(error)}` }]
        }
      }))
      return { ok: true, root: projectsRoot, baselines: new Map(entries) }
    } catch (error) {
      return { ok: false, root: projectsRoot, error: errorMessage(error), baselines: new Map() }
    }
  }

  function readTurnSummary(session, turn) {
    try {
      const wc = typeof ctx.get === 'function' ? ctx.get('workspaceChanges') : undefined
      if (!wc || typeof wc.summary !== 'function' || !session || typeof session.snapshotEvents !== 'function') return null
      const events = session.snapshotEvents()
      if (!Array.isArray(events)) return null
      for (let index = events.length - 1; index >= 0; index--) {
        const event = events[index]
        if (!event || event.type !== 'workspace/changes') continue
        if (Number(event.data && event.data.turn) !== Number(turn)) continue
        return wc.summary(String(session.id), event.seq) || null
      }
    } catch {
      // The summary is an enhancement; the turn-start fingerprint still works.
    }
    return null
  }

  async function runAutoSnapshot(session, turn, baselineEntry) {
    const sessionId = String(session.id)
    const state = { running: true, turn, startedAt: new Date().toISOString(), finishedAt: null, results: [] }
    autoState.set(sessionId, state)
    try {
      if (disposed) return
      const settings = readSettings(config)
      if (!settings.enabled || !autoSnapshotSessions.isEnabled(sessionId)) return
      let managed
      try {
        managed = await listManagedProjects(settings.projectsRoot)
      } catch (error) {
        state.results.push({ projectPath: '', name: '', status: 'error', message: errorMessage(error), at: new Date().toISOString() })
        return
      }
      // Let workspace/changes (and any summary lookup) settle for this turn.
      await new Promise(resolve => setTimeout(resolve, 20))
      if (disposed || lifetime.signal.aborted) return

      const summary = readTurnSummary(session, turn)
      const changedPaths = summaryChangedProjectPaths(summary, settings.projectsRoot)
      let baseline = null
      if (baselineEntry) {
        try {
          baseline = await baselineEntry.promise
        } catch {
          baseline = null
        }
      }
      if (baseline && baseline.ok && !samePath(baseline.root, settings.projectsRoot)) baseline = null
      if (baseline && baseline.ok) {
        // Compare end state with the turn-start fingerprints for every managed
        // project. This catches shell edits and subagent edits missed by
        // workspace/changes, and ignores projects that were already dirty but
        // did not change during this turn.
        const endFingerprints = new Map()
        await Promise.all(managed.map(async project => {
          try {
            endFingerprints.set(project.path, await getWorktreeFingerprint(project.path))
          } catch {
            // Reading failure is not evidence of a change.
          }
        }))
        for (const project of managed) {
          const end = endFingerprints.get(project.path)
          if (!end || !end.dirty) continue
          const start = baseline.baselines.get(project.path)
          const changed = !start
            ? true
            : (!start.dirty ? true : start.digest !== end.digest)
          if (changed) changedPaths.add(project.path)
        }
      }
      const changedProjects = managed.filter(project => changedPaths.has(project.path))
      if (!changedProjects.length) return
      for (const project of changedProjects) touchProject(sessionId, project.path, turn)
      for (const project of changedProjects) {
        if (disposed || lifetime.signal.aborted) break
        const currentSettings = readSettings(config)
        if (!currentSettings.enabled || !autoSnapshotSessions.isEnabled(sessionId)) {
          state.results.push({
            projectPath: project.path,
            name: project.name,
            status: 'skipped',
            message: '自动快照已关闭，本次未保存。',
            at: new Date().toISOString(),
          })
          continue
        }
        const result = await processAutoProject(session, sessionId, project)
        if (result) state.results.push(result)
      }
    } catch (error) {
      state.results.push({
        projectPath: '',
        name: '',
        status: 'error',
        message: errorMessage(error),
        at: new Date().toISOString(),
      })
    } finally {
      state.running = false
      state.finishedAt = new Date().toISOString()
      autoState.set(sessionId, state)
    }
  }

  async function processAutoProject(session, sessionId, project) {
    return withProjectLock(project.path, async () => {
      const at = new Date().toISOString()
      const base = { projectPath: project.path, name: project.name, at }
      try {
        if (disposed || lifetime.signal.aborted) return null
        const inspect = await inspectProject(project.path, { enabled: true, snapshotLimit: RECENT_SNAPSHOT_LIMIT })
        if (!inspect.canSnapshot) {
          return { ...base, status: 'skipped', message: inspect.blockedReason || '当前不能存快照。' }
        }
        const evidence = await collectChangeEvidence(project.path)
        if (!evidence.dirty) return { ...base, status: 'skipped', message: '当前工作区没有未提交改动。' }
        const prompt = safeNaturalPrompt(session, inspect.headCommittedAt)
        if (!prompt) {
          return { ...base, status: 'skipped', message: '上一版快照之后，本对话没有可用的用户消息，无法填写自然需求提示语；未自动存快照。' }
        }
        const generation = await generateMetadataWithLlm(ctx, {
          session,
          project: { name: project.name, path: project.path },
          branch: inspect.branch,
          head: inspect.head,
          versionHints: inspect.versionHints,
          snapshots: inspect.snapshots,
          evidence,
          now: at,
          signal: lifetime.signal,
        })
        const model = generation.route ? { provider: generation.route.provider, model: generation.route.model } : undefined
        if (generation.needsInfo) {
          return { ...base, status: 'needs-info', message: generation.question, ...(model ? { model } : {}) }
        }
        if (disposed || lifetime.signal.aborted) return null
        const current = readSettings(config)
        if (!current.enabled || !autoSnapshotSessions.isEnabled(sessionId)) {
          return { ...base, status: 'skipped', message: '自动快照已关闭，本次未保存。' }
        }
        try {
          const snapshot = await createSnapshot(project.path, {
            version: generation.metadata.version,
            title: generation.metadata.title,
            body: generation.metadata.body,
            naturalPrompt: prompt,
            agentPrompt: '',
            note: '',
          })
          dropGeneration(sessionId, project.path)
          return {
            ...base,
            status: 'saved',
            hash: snapshot.hash,
            shortHash: snapshot.shortHash,
            version: generation.metadata.version,
            title: generation.metadata.title,
            ...(model ? { model } : {}),
          }
        } catch (error) {
          return {
            ...base,
            status: 'error',
            message: errorMessage(error),
            ...(error && error.details && error.details.hash ? { hash: error.details.hash, shortHash: error.details.shortHash } : {}),
            ...(model ? { model } : {}),
          }
        }
      } catch (error) {
        return { ...base, status: 'error', message: errorMessage(error) }
      }
    })
  }

  function scheduleAutoSnapshot(session, turn, baselineEntry) {
    if (disposed) return
    const sessionId = String(session.id)
    const previous = autoChains.get(sessionId) || Promise.resolve()
    const job = previous.catch(() => {}).then(() => runAutoSnapshot(session, turn, baselineEntry))
    const guarded = job.catch(error => {
      console.warn(`[dsh-gitsnap] auto snapshot failed: ${errorMessage(error)}`)
      const state = autoState.get(sessionId) || emptyAuto()
      autoState.set(sessionId, {
        ...state,
        running: false,
        finishedAt: new Date().toISOString(),
        results: [...(state.results || []), {
          projectPath: '', name: '', status: 'error', message: errorMessage(error), at: new Date().toISOString(),
        }],
      })
    })
    autoChains.set(sessionId, guarded)
    guarded.then(() => {
      if (autoChains.get(sessionId) === guarded) autoChains.delete(sessionId)
    })
  }

  const onSessionEvent = (session, event) => {
    if (disposed || !session || !event || !isMainSession(session)) return
    const sessionId = String(session.id || '')
    if (event.type === 'turn/start') {
      const turn = event.data && event.data.turn
      if (!Number.isFinite(Number(turn))) return
      const settings = readSettings(config)
      if (!settings.enabled || !autoSnapshotSessions.isEnabled(sessionId)) return
      const key = `${sessionId}\u0000${Number(turn)}`
      const promise = captureProjectBaselines(settings.projectsRoot)
      turnBaselines.set(key, { root: settings.projectsRoot, promise })
      // Avoid unbounded stale entries if a turn never ends.
      if (turnBaselines.size > 100) {
        const first = turnBaselines.keys().next().value
        turnBaselines.delete(first)
      }
      return
    }
    if (event.type === 'workspace/changes') {
      const turn = event.data && event.data.turn
      const seq = event.seq
      // The recorder stores its summary just after appending the event; defer
      // the lookup so summary(sessionId, seq) is available.
      setTimeout(() => {
        if (disposed) return
        try {
          const wc = typeof ctx.get === 'function' ? ctx.get('workspaceChanges') : undefined
          if (!wc || typeof wc.summary !== 'function') return
          const summary = wc.summary(sessionId, seq)
          if (!summary) return
          const settings = readSettings(config)
          for (const projectPath of summaryChangedProjectPaths(summary, settings.projectsRoot)) {
            touchProject(sessionId, projectPath, turn)
          }
        } catch {
          // Activity hints only; state still scans dirty projects.
        }
      }, 0)
      return
    }
    if (event.type === 'turn/end') {
      const turn = event.data && event.data.turn
      const reasonKind = event.data && event.data.reason && event.data.reason.kind
      const key = `${sessionId}\u0000${Number(turn)}`
      const baselineEntry = turnBaselines.get(key)
      turnBaselines.delete(key)
      if (reasonKind !== 'completed') return
      // No baseline means this conversation was not auto-enabled at turn start;
      // switching it on mid-turn must not retroactively snapshot that turn.
      if (!baselineEntry) return
      const settings = readSettings(config)
      if (!settings.enabled || !autoSnapshotSessions.isEnabled(sessionId)) return
      // Let the turn-end notification finish before any model/file work.
      setTimeout(() => {
        if (disposed) return
        scheduleAutoSnapshot(session, turn, baselineEntry)
      }, 0)
    }
  }

  const onSessionDisposed = session => {
    if (!session) return
    const sessionId = String(session.id || '')
    if (!sessionId) return
    activity.delete(sessionId)
    autoState.delete(sessionId)
    sessionInferenceCache.delete(sessionId)
    for (const key of [...turnBaselines.keys()]) {
      if (key.startsWith(`${sessionId}\u0000`)) turnBaselines.delete(key)
    }
    for (const key of [...generationCache.keys()]) {
      if (key.startsWith(`${sessionId}|`)) generationCache.delete(key)
    }
  }

  ctx.effect(() => {
    disposed = false
    const offEvent = ctx.on('session/event', onSessionEvent, { global: true })
    const offDisposed = ctx.on('session/disposed', onSessionDisposed, { global: true })
    return () => {
      disposed = true
      try { lifetime.abort() } catch {}
      for (const controller of generationControllers) {
        try { controller.abort() } catch {}
      }
      generationControllers.clear()
      if (typeof offEvent === 'function') offEvent()
      if (typeof offDisposed === 'function') offDisposed()
    }
  }, 'dsh-gitsnap: session activity')

  async function buildState(requestedSessionId, requestedProjectPath) {
    const settings = readSettings(config)
    const selected = chooseSession(ctx, requestedSessionId)
    if (!selected.session) {
      const message = selected.pickedBy === 'stale'
        ? '当前对话已失效或已关闭；请重新打开当前对话后再试，本插件不会猜测其他项目。'
        : '没有找到当前对话。请打开一个对话后再进入「快照」页签。'
      return {
        settings,
        session: null,
        project: blankProject('no-session', message),
        candidates: [],
        latestPrompt: '',
        auto: emptyAuto(),
        serverTime: new Date().toISOString(),
      }
    }
    const session = selected.session
    const sessionId = String(session.id)
    settings.autoSnapshot = autoSnapshotSessions.isEnabled(sessionId)
    const cwd = getSessionCwd(ctx, session)
    let latestPrompt = ''
    const auto = autoResultsForClient(autoState.get(sessionId))
    const sessionInfo = { id: sessionId, cwd }
    let managed = []
    let rootError = ''
    try {
      managed = await listManagedProjects(settings.projectsRoot)
    } catch (error) {
      rootError = errorMessage(error)
    }
    if (rootError) {
      return {
        settings,
        session: sessionInfo,
        project: blankProject('root-error', rootError, { cwd }),
        candidates: [],
        latestPrompt,
        auto,
        serverTime: new Date().toISOString(),
      }
    }
    const touchedMap = activity.get(sessionId) || new Map()
    // Project recognition is NOT based on the Session workspace: every direct
    // Git project under projectsRoot is selectable, including clean projects
    // whose first snapshot was made outside this plugin. The cwd is only shown
    // for context; it never gates or ranks a project.
    const entries = await Promise.all(managed.map(async project => {
      let status = { dirty: false, changes: [] }
      let failed = false
      try {
        status = await getRepoStatus(project.path)
      } catch {
        failed = true
      }
      let snapshotCount = 0
      try {
        const metadata = readSnapshotMetadata(project.path)
        snapshotCount = metadata && metadata.entries ? Object.keys(metadata.entries).length : 0
      } catch {
        snapshotCount = 0
      }
      return { project, status, failed, snapshotCount }
    }))
    const candidates = []
    for (const entry of entries) {
      if (entry.failed) continue
      const { project, status, snapshotCount } = entry
      const touched = touchedMap.has(project.path)
      candidates.push({
        path: project.path,
        name: project.name,
        touched,
        dirty: Boolean(status.dirty),
        lastTouchedAt: touched ? touchedMap.get(project.path).at : null,
        lastActivityAt: projectActivityAt(project.path, status.changes || []),
        snapshotCount,
      })
    }
    candidates.sort((left, right) => {
      if ((right.lastActivityAt || 0) !== (left.lastActivityAt || 0)) return (right.lastActivityAt || 0) - (left.lastActivityAt || 0)
      return left.name.localeCompare(right.name, 'zh-Hans-CN')
    })

    if (!candidates.length) {
      const message = managed.length
        ? '读取项目根目录下的 Git 项目状态失败；请刷新后重试。'
        : '项目根目录下还没有可用的 Git 项目（需要直接子目录、.git 和至少一个提交）。'
      return {
        settings,
        session: sessionInfo,
        project: blankProject(managed.length ? 'inspect-failed' : 'no-projects', message, { cwd }),
        candidates,
        latestPrompt,
        auto,
        serverTime: new Date().toISOString(),
      }
    }

    let selectedPath = ''
    let selectedBy = ''
    if (requestedProjectPath) {
      const resolved = await resolveManagedProject(requestedProjectPath, settings.projectsRoot)
      if (!resolved.ok) {
        return {
          settings,
          session: sessionInfo,
          project: blankProject(resolved.code, resolved.message, { cwd }),
          candidates,
          selectedProjectPath: '',
          selectedBy: 'requested',
          latestPrompt,
          auto,
          serverTime: new Date().toISOString(),
        }
      }
      selectedPath = resolved.project
      selectedBy = 'requested'
    }
    if (!selectedPath) {
      const inferredPath = inferProjectFromSession(session, managed)
      const inferred = inferredPath ? candidates.find(candidate => samePath(candidate.path, inferredPath)) : null
      if (inferred) {
        selectedPath = inferred.path
        selectedBy = 'session'
      }
    }
    if (!selectedPath) {
      const touchedCandidate = candidates
        .filter(candidate => candidate.touched)
        .sort((left, right) => (right.lastTouchedAt || 0) - (left.lastTouchedAt || 0))[0]
      if (touchedCandidate) {
        selectedPath = touchedCandidate.path
        selectedBy = 'touched'
      }
    }
    if (!selectedPath) {
      selectedPath = candidates[0].path
      selectedBy = 'recent'
    }

    let project
    try {
      const resolved = await resolveManagedProject(selectedPath, settings.projectsRoot)
      if (!resolved.ok) {
        project = blankProject(resolved.code, resolved.message, { cwd, candidates })
      } else {
        const details = await inspectProject(resolved.project, {
          enabled: settings.enabled,
          snapshotLimit: RECENT_SNAPSHOT_LIMIT,
        })
        const candidate = candidates.find(item => samePath(item.path, resolved.project))
        project = {
          eligible: true,
          code: 'ok',
          message: '',
          name: resolved.name,
          path: resolved.project,
          root: resolved.root,
          cwd,
          touched: Boolean(candidate && candidate.touched),
          lastTouchedAt: candidate ? candidate.lastTouchedAt : null,
          ...details,
        }
      }
    } catch (error) {
      project = blankProject('inspect-failed', `读取项目状态失败：${errorMessage(error)}`, { cwd })
    }
    if (project && project.eligible && project.code === 'ok') {
      latestPrompt = safeNaturalPrompt(session, project.headCommittedAt)
    }
    return {
      settings,
      session: sessionInfo,
      project,
      selectedProjectPath: selectedPath,
      selectedBy,
      candidates,
      latestPrompt,
      auto,
      serverTime: new Date().toISOString(),
    }
  }

  async function resolveActiveProject(sessionId, projectPath) {
    const settings = readSettings(config)
    const selected = chooseSession(ctx, sessionId)
    if (!selected.session) {
      throw new GitSnapError(
        'no-session',
        selected.pickedBy === 'stale'
          ? '当前对话已失效或已关闭；请重新打开当前对话后再试。'
          : '没有找到当前对话，请打开一个对话后重试。',
      )
    }
    if (!projectPath) throw new GitSnapError('missing-project', '没有指定要处理的项目。')
    const resolved = await resolveManagedProject(projectPath, settings.projectsRoot)
    if (!resolved.ok) throw new GitSnapError(resolved.code, resolved.message)
    return {
      settings,
      session: selected.session,
      sessionId: String(selected.session.id),
      project: resolved.project,
      name: resolved.name,
      cwd: getSessionCwd(ctx, selected.session),
    }
  }

  const guard = handler => async (req, res, peer) => {
    try {
      if (!allowedRequest(ctx, req)) {
        sendJson(res, 403, { ok: false, error: '这个请求不是来自本机 DSH 页面。' })
        return
      }
      await handler(req, res, peer)
    } catch (error) {
      console.warn(`[dsh-gitsnap] request failed: ${errorMessage(error)}`)
      sendJson(res, error instanceof GitSnapError ? 400 : 500, {
        ok: false,
        code: error instanceof GitSnapError ? error.code : 'internal-error',
        error: errorMessage(error),
      })
    }
  }

  const stateHandler = guard(async (req, res) => {
    if (!requireMethod(req, res, 'GET')) return
    const url = new URL(req.url, 'http://localhost')
    const sessionId = normalizeSessionId(url.searchParams.get('sessionId') || '')
    const projectPath = normalizeProjectPath(url.searchParams.get('projectPath') || '')
    const state = await buildState(sessionId, projectPath)
    sendJson(res, 200, { ok: true, state })
  })

  const generateHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以让模型生成快照说明。' })
      return
    }
    const body = await readRequestBody(req)
    const settings = readSettings(config)
    if (!settings.enabled) throw new GitSnapError('disabled', '插件已关闭；请先开启“启用 GitSnap 快照”。')
    const sessionId = normalizeSessionId(body.sessionId)
    const active = await resolveActiveProject(sessionId, normalizeProjectPath(body.projectPath))
    if (autoState.get(active.sessionId)?.running) {
      throw new GitSnapError('auto-running', '自动快照正在生成，请稍候刷新页面。')
    }
    touchProject(active.sessionId, active.project, null)
    const inspect = await inspectProject(active.project, { enabled: true, snapshotLimit: RECENT_SNAPSHOT_LIMIT })
    if (!inspect.canSnapshot) throw new GitSnapError('blocked', inspect.blockedReason || '当前不能生成快照说明。')
    const evidence = await collectChangeEvidence(active.project)
    if (!evidence.dirty) throw new GitSnapError('no-changes', '当前工作区没有可生成说明的改动。')
    const userPrompt = safeNaturalPrompt(active.session, inspect.headCommittedAt)
    const stamp = generationStamp({ evidence, versionHints: inspect.versionHints, snapshots: inspect.snapshots })
    const key = generationKey(active.sessionId, active.project)
    if (!body.force) {
      const cached = generationCache.get(key)
      if (cached && cached.stamp === stamp) {
        sendJson(res, 200, { ok: true, result: { ...cached.result, cached: true, naturalPrompt: userPrompt } })
        return
      }
    }
    const controller = new AbortController()
    const onLifetimeAbort = () => controller.abort()
    if (lifetime.signal.aborted) controller.abort()
    else lifetime.signal.addEventListener('abort', onLifetimeAbort, { once: true })
    generationControllers.add(controller)
    try {
      const generation = await generateMetadataWithLlm(ctx, {
        session: active.session,
        project: { name: active.name, path: active.project },
        branch: inspect.branch,
        head: inspect.head,
        versionHints: inspect.versionHints,
        snapshots: inspect.snapshots,
        evidence,
        now: new Date().toISOString(),
        signal: controller.signal,
      })
      const route = generation.route ? { provider: generation.route.provider, model: generation.route.model } : undefined
      let result
      if (generation.needsInfo) {
        result = { needsInfo: true, question: generation.question, ...(route ? { route } : {}) }
      } else {
        result = {
          needsInfo: false,
          metadata: generation.metadata,
          ...(route ? { route } : {}),
        }
      }
      rememberGeneration(active.sessionId, active.project, stamp, result)
      sendJson(res, 200, { ok: true, result: { ...result, cached: false, naturalPrompt: userPrompt } })
    } finally {
      generationControllers.delete(controller)
      lifetime.signal.removeEventListener('abort', onLifetimeAbort)
    }
  })

  const snapshotHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以创建快照。' })
      return
    }
    const body = await readRequestBody(req)
    const settings = readSettings(config)
    if (!settings.enabled) throw new GitSnapError('disabled', '插件已关闭；请先开启“启用 GitSnap 快照”，再存快照。')
    const sessionId = normalizeSessionId(body.sessionId)
    const active = await resolveActiveProject(sessionId, normalizeProjectPath(body.projectPath))
    touchProject(active.sessionId, active.project, null)
    const result = await withProjectLock(active.project, () => createSnapshot(active.project, {
      version: body.version,
      title: body.title,
      body: body.body,
      naturalPrompt: body.naturalPrompt,
      agentPrompt: body.agentPrompt,
      note: body.note,
    }))
    dropGeneration(active.sessionId, active.project)
    const state = await buildState(sessionId, active.project)
    sendJson(res, 200, { ok: true, result, state })
  })

  const metadataHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以修改快照说明。' })
      return
    }
    const body = await readRequestBody(req)
    const settings = readSettings(config)
    if (!settings.enabled) throw new GitSnapError('disabled', '插件已关闭；请先开启“启用 GitSnap 快照”，再修改说明。')
    const sessionId = normalizeSessionId(body.sessionId)
    const active = await resolveActiveProject(sessionId, normalizeProjectPath(body.projectPath))
    touchProject(active.sessionId, active.project, null)
    const result = await withProjectLock(active.project, () => updateSnapshotMetadata(active.project, body.hash, {
      version: body.version,
      title: body.title,
      body: body.body,
      naturalPrompt: body.naturalPrompt,
      ...(Object.prototype.hasOwnProperty.call(body, 'agentPrompt') ? { agentPrompt: body.agentPrompt } : {}),
      ...(Object.prototype.hasOwnProperty.call(body, 'note') ? { note: body.note } : {}),
    }))
    const state = await buildState(sessionId, active.project)
    sendJson(res, 200, { ok: true, result, state })
  })

  const settingsHandler = guard(async (req, res, peer) => {
    if (!requireMethod(req, res, 'POST')) return
    if (!peer || peer.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: '只有这台电脑的 DSH 主人可以修改插件设置。' })
      return
    }
    const body = await readRequestBody(req)
    const hasEnabled = Object.prototype.hasOwnProperty.call(body, 'enabled')
    const hasAuto = Object.prototype.hasOwnProperty.call(body, 'autoSnapshot')
    const hasRoot = Object.prototype.hasOwnProperty.call(body, 'projectsRoot')
    if (!hasEnabled && !hasAuto && !hasRoot) throw new GitSnapError('invalid-settings', '没有提供要保存的设置。')
    let nextEnabled
    let nextAuto
    let nextRoot
    let autoSessionId = ''
    if (hasEnabled) {
      if (typeof body.enabled !== 'boolean') throw new GitSnapError('invalid-settings', '启用开关的值无效。')
      nextEnabled = body.enabled
    }
    if (hasAuto) {
      if (typeof body.autoSnapshot !== 'boolean') throw new GitSnapError('invalid-settings', '自动存快照开关的值无效。')
      autoSessionId = normalizeSessionId(body.sessionId)
      if (!autoSessionId) throw new GitSnapError('invalid-settings', '修改自动快照开关时必须提供当前对话 ID。')
      if (!chooseSession(ctx, autoSessionId).session) {
        throw new GitSnapError('invalid-settings', '当前对话已失效或已关闭，请重新打开该对话后再设置自动快照。')
      }
      nextAuto = body.autoSnapshot
    }
    if (hasRoot) {
      nextRoot = validateProjectsRootForSave(body.projectsRoot)
      if (!nextRoot) throw new GitSnapError('invalid-settings', '项目根目录无效。')
    }
    if (hasEnabled || hasRoot) {
      const entry = ctx.fiber && ctx.fiber.entry
      if (!entry || !ctx.configEditor) {
        throw new GitSnapError('settings-unavailable', '当前环境无法保存插件设置，请通过“插件 → GitSnap 快照”的配置保存。')
      }
      await ctx.configEditor.edit(entry, current => {
        const next = { ...current }
        if (nextEnabled !== undefined) next.enabled = nextEnabled
        if (nextRoot !== undefined) next.projectsRoot = nextRoot
        return next
      })
      generationCache.clear()
      if (nextRoot !== undefined) {
        activity.clear()
        turnBaselines.clear()
      }
    }
    if (hasAuto) {
      try {
        autoSnapshotSessions.setEnabled(autoSessionId, nextAuto)
      } catch (error) {
        throw new GitSnapError('settings-save-failed', `保存本对话的自动快照开关失败：${errorMessage(error)}`)
      }
    }
    sendJson(res, 200, {
      ok: true,
      settings: {
        ...readSettings(config),
        autoSnapshot: autoSessionId ? autoSnapshotSessions.isEnabled(autoSessionId) : false,
      },
    })
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/state`,
    auth: 'anonymous',
    handler: stateHandler,
  }), 'dsh-gitsnap: state route')
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/generate`,
    auth: 'required',
    handler: generateHandler,
  }), 'dsh-gitsnap: generate route')
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/snapshot`,
    auth: 'required',
    handler: snapshotHandler,
  }), 'dsh-gitsnap: snapshot route')
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/metadata`,
    auth: 'required',
    handler: metadataHandler,
  }), 'dsh-gitsnap: metadata route')
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_BASE}/settings`,
    auth: 'required',
    handler: settingsHandler,
  }), 'dsh-gitsnap: settings route')
}
