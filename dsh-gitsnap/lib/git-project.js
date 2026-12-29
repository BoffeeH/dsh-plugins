/**
 * GitSnap-compatible project discovery, snapshot creation, and metadata overlay.
 *
 * Design constraints:
 * - A project is eligible only when the Session directory lies inside the
 *   configured projects root, resolves to one direct child directory that is a
 *   real Git work tree, and already has at least one commit ("Git node").
 * - New snapshots use GitSnap's message format and write both the commit and
 *   .gitsnap/snapshots.json. Metadata-only edits never invoke a Git write
 *   command and therefore cannot change a snapshot hash.
 * - No path supplied by the browser is ever handed to Git. The project path is
 *   derived from the live Session's cwd and the configured root.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { GitSnapError, errorMessage } from './errors.js'
import {
  applySnapshotMetadata,
  assertSnapshotRoundTrip,
  buildNewSnapshotEntry,
  computeVersionHints,
  formatVersionNumber,
  parseSnapshotMessage,
  snapshotMetadataFields,
  validateSnapshotInput,
} from './gitsnap-format.js'

export const DEFAULT_PROJECTS_ROOT = 'D:\\Tools\\projects\\'
export const SNAPSHOT_HISTORY_LIMIT = 100
export const RECENT_SNAPSHOT_LIMIT = 20
export const VISIBLE_CHANGE_LIMIT = 10
const IS_WINDOWS = process.platform === 'win32'
const GIT_TIMEOUT_MS = 30_000
const COMMIT_TIMEOUT_MS = 120_000
const SNAPSHOT_FILE = 'snapshots.json'
const SNAPSHOT_DIR = '.gitsnap'

const gitExecutablePromise = (() => {
  let cached
  return () => {
    if (!cached) cached = resolveGitExecutable()
    return cached
  }
})()

function isFile(file) {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

async function resolveGitExecutable() {
  const explicit = String(process.env.DSH_GIT_PATH || '').trim()
  const candidates = []
  if (explicit) candidates.push(explicit)
  candidates.push('git', 'git.exe')
  if (IS_WINDOWS) {
    candidates.push(
      'C:\\Program Files\\Git\\cmd\\git.exe',
      'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
      'D:\\Tools\\Git\\PortableGit\\cmd\\git.exe',
    )
    try {
      const where = await runProcess('where.exe', ['git.exe'], { timeout: 5000 })
      for (const line of where.stdout.split(/\r?\n/)) {
        if (line.trim() && isFile(line.trim())) candidates.push(line.trim())
      }
    } catch {
      // Fall through to the direct candidates.
    }
  }
  const tried = new Set()
  for (const candidate of candidates) {
    if (!candidate || tried.has(candidate)) continue
    tried.add(candidate)
    try {
      const result = await runProcess(candidate, ['--version'], { timeout: 5000 })
      if (result.code === 0) return candidate
    } catch {
      // Try the next location.
    }
  }
  throw new GitSnapError('git-not-found', '未找到 Git。请确认 Git 已安装，或设置环境变量 DSH_GIT_PATH 后重试。')
}

function runProcess(file, args, { cwd, timeout = GIT_TIMEOUT_MS, input, env } = {}) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(file, args, {
        cwd,
        env: env || process.env,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
    } catch (error) {
      reject(error)
      return
    }
    const stdout = []
    const stderr = []
    let settled = false
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch {}
    }, timeout)
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    child.stdout.on('data', chunk => stdout.push(chunk))
    child.stderr.on('data', chunk => stderr.push(chunk))
    child.stdin.on('error', () => {})
    child.on('error', error => finish(reject, error))
    child.on('close', code => {
      const result = {
        code: typeof code === 'number' ? code : 1,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        timedOut,
      }
      finish(resolve, result)
    })
    if (input !== undefined) child.stdin.end(input)
    else child.stdin.end()
  })
}

function truncate(text, max = 1200) {
  const value = String(text || '').trim()
  return value.length > max ? `${value.slice(0, max)}…` : value
}

async function runGit(project, args, { input, timeout, allowFailure = false, readOnly = false } = {}) {
  const executable = await gitExecutablePromise()
  const env = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    ...(readOnly ? { GIT_OPTIONAL_LOCKS: '0' } : {}),
  }
  let result
  try {
    result = await runProcess(executable, ['-C', project, '-c', 'core.quotepath=false', ...args], {
      timeout: timeout || GIT_TIMEOUT_MS,
      input,
      env,
    })
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      throw new GitSnapError('git-not-found', '未找到 Git，请确认 Git 已安装且可用。')
    }
    throw new GitSnapError('git-failed', `无法运行 Git：${errorMessage(error)}`)
  }
  if (result.timedOut) {
    throw new GitSnapError('git-timeout', `Git 命令超时（${Math.round((timeout || GIT_TIMEOUT_MS) / 1000)} 秒），未完成本次操作。`)
  }
  if (result.code !== 0 && !allowFailure) {
    const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim()
    throw new GitSnapError(
      'git-failed',
      output ? `Git 执行失败：${truncate(output)}` : `Git 执行失败（退出码 ${result.code}）。`,
      { stdout: result.stdout, stderr: result.stderr, code: result.code },
    )
  }
  return result
}

function pathKey(value) {
  const resolved = path.resolve(value)
  return IS_WINDOWS ? resolved.toLowerCase() : resolved
}

function isStrictlyInside(parent, child) {
  const rel = path.relative(pathKey(parent), pathKey(child))
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function isSamePath(left, right) {
  return pathKey(left) === pathKey(right)
}

export function withTrailingSeparator(value) {
  const resolved = path.resolve(value)
  return resolved.endsWith(path.sep) ? resolved : `${resolved}${path.sep}`
}

/** Validate the projects-root setting shown in the panel. */
export function normalizeProjectsRootSetting(input) {
  let text = String(input ?? '').trim()
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    text = text.slice(1, -1).trim()
  }
  if (!text) throw new GitSnapError('invalid-root', '项目根目录不能为空，例如 D:\\Tools\\projects\\。')
  if (!path.isAbsolute(text)) {
    throw new GitSnapError('invalid-root', '项目根目录必须是绝对路径，例如 D:\\Tools\\projects\\。')
  }
  try {
    return withTrailingSeparator(path.resolve(text))
  } catch (error) {
    throw new GitSnapError('invalid-root', `项目根目录路径无效：${errorMessage(error)}`)
  }
}

/** Settings-save validation: the configured root must already be a directory. */
export function validateProjectsRootForSave(input) {
  const normalized = normalizeProjectsRootSetting(input)
  let stat
  try {
    stat = fs.statSync(normalized)
  } catch {
    throw new GitSnapError('root-missing', `项目根目录不存在：${normalized}`)
  }
  if (!stat.isDirectory()) throw new GitSnapError('root-missing', `项目根目录不是文件夹：${normalized}`)
  return normalized
}

/**
 * Resolve the live Session's cwd to one direct child project, but only after
 * strict lexical + realpath containment checks. Never invokes Git for paths
 * outside the configured root.
 */
export async function resolveManagedProject(cwd, projectsRoot) {
  if (typeof cwd !== 'string' || !cwd.trim()) {
    return { ok: false, code: 'no-session', message: '没有找到要处理的项目路径。' }
  }
  let root
  try {
    root = path.resolve(projectsRoot || DEFAULT_PROJECTS_ROOT)
  } catch {
    return { ok: false, code: 'invalid-root', message: '项目根目录设置无效，请在运行设置中重新填写。' }
  }
  let rootReal
  try {
    const rootStat = fs.statSync(root)
    if (!rootStat.isDirectory()) {
      return { ok: false, code: 'root-missing', message: `项目根目录不是文件夹：${root}` }
    }
    rootReal = fs.realpathSync.native(root)
  } catch {
    return { ok: false, code: 'root-missing', message: `项目根目录不存在：${root}。请在运行设置中填写本机路径。` }
  }

  const cwdAbs = path.resolve(cwd)
  let cwdReal
  try {
    if (!fs.statSync(cwdAbs).isDirectory()) {
      return { ok: false, code: 'cwd-missing', message: `项目路径不是文件夹：${cwdAbs}` }
    }
    cwdReal = fs.realpathSync.native(cwdAbs)
  } catch {
    return { ok: false, code: 'cwd-missing', message: `项目路径不存在：${cwdAbs}` }
  }

  const relative = path.relative(pathKey(rootReal), pathKey(cwdReal))
  if (!relative) {
    return {
      ok: false,
      code: 'root-itself',
      message: '项目路径不能是项目根目录本身，请填写根目录下的具体项目文件夹。',
    }
  }
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return {
      ok: false,
      code: 'outside-root',
      message: '项目路径不在项目根目录内，本插件不会读取或更新这个路径。',
    }
  }

  const firstSegment = relative.split(path.sep).filter(Boolean)[0]
  if (!firstSegment) {
    return { ok: false, code: 'outside-root', message: '项目路径不在项目根目录内。' }
  }
  let candidate
  let candidateReal
  try {
    candidate = path.join(rootReal, firstSegment)
    if (!fs.statSync(candidate).isDirectory()) {
      return { ok: false, code: 'not-a-project', message: '项目路径不在一个可识别的项目目录内。' }
    }
    candidateReal = fs.realpathSync.native(candidate)
  } catch {
    return { ok: false, code: 'not-a-project', message: '项目路径对应的项目目录不存在。' }
  }
  if (!isStrictlyInside(rootReal, candidateReal) || !isSamePath(path.dirname(candidateReal), rootReal)) {
    return {
      ok: false,
      code: 'not-direct-child',
      message: '只支持项目根目录下的直接子项目，当前目录不在允许的层级。',
    }
  }
  if (!fs.existsSync(path.join(candidateReal, '.git'))) {
    return {
      ok: false,
      code: 'not-git',
      message: '项目路径不是 Git 项目（没有 .git，也没有可用的快照节点），本插件不会在这个路径存快照。',
    }
  }
  // One Git invocation resolves work-tree membership, its root, and the
  // "has at least one commit" check (HEAD^{commit}), keeping state reads fast.
  const probe = await runGit(candidateReal, [
    'rev-parse',
    '--is-inside-work-tree',
    '--show-toplevel',
    '--verify',
    '--quiet',
    'HEAD^{commit}',
  ], {
    readOnly: true,
    allowFailure: true,
  })
  const probeLines = probe.stdout.replace(/\r\n?/g, '\n').split('\n').map(line => line.trim()).filter(Boolean)
  if (probeLines[0] !== 'true' || !probeLines[1]) {
    return { ok: false, code: 'not-git', message: '项目路径不是可用的 Git 工作区，本插件不会在这个路径存快照。' }
  }
  let topReal
  try {
    topReal = fs.realpathSync.native(probeLines[1])
  } catch {
      return { ok: false, code: 'not-git', message: '无法确认这个项目路径的 Git 根目录。' }
  }
  if (!isSamePath(topReal, candidateReal)) {
    return {
      ok: false,
      code: 'not-direct-child',
      message: '项目路径对应的 Git 仓库不是项目根目录下的直接子项目，本插件不会更新它。',
    }
  }
  const headHash = probeLines[2] || ''
  if (probe.code !== 0 || !/^[0-9a-f]{40}$/i.test(headHash)) {
    return {
      ok: false,
      code: 'no-commit',
      message: '项目还没有 Git 节点（首次快照）。请先在 GitSnap 中完成第一次快照，再使用本插件。',
    }
  }
  return {
    ok: true,
    project: candidateReal,
    root: rootReal,
    cwd: cwdReal,
    name: path.basename(candidateReal),
  }
}

/**
 * List the direct child projects under the configured root that are real Git
 * work trees with at least one commit. Read-only; safe to call when inspecting
 * candidates for the conversation view.
 */
export async function listManagedProjects(projectsRoot) {
  let rootReal
  try {
    const rootRaw = normalizeProjectsRootSetting(projectsRoot)
    const stat = fs.statSync(rootRaw)
    if (!stat.isDirectory()) throw new GitSnapError('root-missing', `项目根目录不是文件夹：${rootRaw}`)
    rootReal = fs.realpathSync.native(rootRaw)
  } catch (error) {
    if (error instanceof GitSnapError) throw error
    throw new GitSnapError('root-missing', `项目根目录不存在：${String(projectsRoot || '').trim()}`)
  }
  let entries
  try {
    entries = fs.readdirSync(rootReal, { withFileTypes: true })
  } catch (error) {
    throw new GitSnapError('root-missing', `无法读取项目根目录：${errorMessage(error)}`)
  }
  const projects = []
  const seen = new Set()
  for (const entry of entries) {
    let candidate
    try {
      candidate = path.join(rootReal, entry.name)
      if (!fs.statSync(candidate).isDirectory()) continue
    } catch {
      continue
    }
    const resolved = await resolveManagedProject(candidate, rootReal)
    if (!resolved.ok || seen.has(pathKey(resolved.project))) continue
    seen.add(pathKey(resolved.project))
    projects.push({ path: resolved.project, name: resolved.name, root: resolved.root })
  }
  return projects.sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'))
}

/** Canonicalize an existing path, or its nearest existing ancestor plus the missing tail. */
export function canonicalizeLoosePath(value) {
  const absolute = path.resolve(String(value || ''))
  const tail = []
  let current = absolute
  while (true) {
    try {
      const real = fs.realpathSync.native(current)
      return tail.length ? path.join(real, ...tail.reverse()) : real
    } catch {
      const parent = path.dirname(current)
      if (parent === current) return absolute
      tail.push(path.basename(current))
      current = parent
    }
  }
}

/** Find the managed project that owns one changed file path. */
export function findProjectForPath(filePath, projects) {
  if (typeof filePath !== 'string' || !filePath.trim()) return null
  const resolved = canonicalizeLoosePath(filePath)
  for (const project of projects || []) {
    if (isSamePath(resolved, project.path) || isStrictlyInside(project.path, resolved)) return project
  }
  return null
}

function metadataPaths(project) {
  const dir = path.join(project, SNAPSHOT_DIR)
  return { dir, file: path.join(dir, SNAPSHOT_FILE) }
}

/**
 * Check that .gitsnap and snapshots.json, when present, are real entries
 * inside the project and not symlinks/junctions that could redirect writes.
 */
function assertSafeMetadataLocation(project) {
  const projectReal = fs.realpathSync.native(project)
  const dir = path.join(projectReal, SNAPSHOT_DIR)
  const file = path.join(dir, SNAPSHOT_FILE)
  let dirExists = false
  try {
    const dirStat = fs.lstatSync(dir)
    dirExists = true
    if (dirStat.isSymbolicLink()) {
      throw new GitSnapError('unsafe-metadata', '项目里的 .gitsnap 是符号链接，为避免写到项目外，已拒绝读取或修改。')
    }
    if (!dirStat.isDirectory()) {
      throw new GitSnapError('unsafe-metadata', '项目里的 .gitsnap 不是文件夹，无法读写快照说明。')
    }
    const dirReal = fs.realpathSync.native(dir)
    if (!isStrictlyInside(projectReal, dirReal)) {
      throw new GitSnapError('unsafe-metadata', '.gitsnap 目录解析到了项目目录之外，已拒绝操作。')
    }
  } catch (error) {
    if (error instanceof GitSnapError) throw error
    if (!error || error.code !== 'ENOENT') {
      throw new GitSnapError('unsafe-metadata', `无法检查 .gitsnap 目录：${errorMessage(error)}`)
    }
  }
  let fileExists = false
  if (dirExists) {
    try {
      const fileStat = fs.lstatSync(file)
      fileExists = true
      if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
        throw new GitSnapError('unsafe-metadata', '项目里的 .gitsnap/snapshots.json 不是普通文件，已拒绝读取或修改。')
      }
      const fileReal = fs.realpathSync.native(file)
      if (!isStrictlyInside(projectReal, fileReal)) {
        throw new GitSnapError('unsafe-metadata', '.gitsnap/snapshots.json 解析到了项目目录之外，已拒绝操作。')
      }
    } catch (error) {
      if (error instanceof GitSnapError) throw error
      if (!error || error.code !== 'ENOENT') {
        throw new GitSnapError('unsafe-metadata', `无法检查 .gitsnap/snapshots.json：${errorMessage(error)}`)
      }
    }
  }
  return { projectReal, dir, file, dirExists, fileExists }
}

/**
 * Read the overlay without modifying it. Corrupt JSON is reported and treated
 * as "no entries" so GitSnap's fallback fields can still be displayed.
 */
export function readSnapshotMetadata(project) {
  const { file } = metadataPaths(project)
  let location
  try {
    location = assertSafeMetadataLocation(project)
  } catch (error) {
    return {
      entries: {},
      exists: fs.existsSync(file),
      corrupt: false,
      unsafe: true,
      warning: errorMessage(error),
      file,
    }
  }
  if (!location.fileExists) {
    return { entries: {}, exists: false, corrupt: false, unsafe: false, warning: '', file: location.file }
  }
  try {
    const raw = fs.readFileSync(location.file, 'utf8').replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw)
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('元数据不是对象。')
    return { entries: parsed, exists: true, corrupt: false, unsafe: false, warning: '', file: location.file }
  } catch (error) {
    return {
      entries: {},
      exists: true,
      corrupt: true,
      unsafe: false,
      warning: '项目里的 .gitsnap/snapshots.json 损坏，当前只能按 Git 提交说明兜底显示。为避免覆盖，存快照和改说明已暂停；请先修复或移走该文件。',
      error: errorMessage(error),
      file: location.file,
    }
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/** Atomic .gitsnap/snapshots.json write, matching GitSnap's two-space JSON. */
function writeMetadataEntries(project, entries) {
  // Re-check after creating the directory so a symlink cannot redirect the write.
  let location = assertSafeMetadataLocation(project)
  try {
    fs.mkdirSync(location.dir, { recursive: true })
  } catch (error) {
    throw new GitSnapError('metadata-write-failed', `无法创建 .gitsnap 目录：${errorMessage(error)}`)
  }
  location = assertSafeMetadataLocation(project)
  if (location.fileExists) {
    // Existing files were already checked by assertSafeMetadataLocation above.
  }
  const temp = path.join(location.dir, `${SNAPSHOT_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`)
  const data = JSON.stringify(entries, null, 2)
  try {
    fs.writeFileSync(temp, data, 'utf8')
    const retryable = new Set(['EIO', 'EPERM', 'EEXIST', 'EBUSY', 'EACCES'])
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        fs.renameSync(temp, location.file)
        return
      } catch (error) {
        if (!retryable.has(error.code) || attempt === 5) throw error
        sleepSync(25 * (attempt + 1))
      }
    }
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp) } catch {}
    throw new GitSnapError(
      'metadata-write-failed',
      `写入 .gitsnap/snapshots.json 失败：${errorMessage(error)}`,
    )
  }
}

function isGitsnapStatusPath(file) {
  let value = String(file || '')
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
  value = value.replace(/\\/g, '/')
  return value === '.gitsnap' || value.startsWith('.gitsnap/')
}

/** Git status excluding the plugin's own ignored metadata directory. */
export async function getRepoStatus(project) {
  // -z avoids C-style quoting for paths with spaces or non-ASCII characters
  // and gives an unambiguous record boundary.
  const result = await runGit(project, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { readOnly: true })
  const changes = []
  const records = result.stdout.split('\0')
  for (let index = 0; index < records.length; index++) {
    const record = records[index]
    if (!record) continue
    const rawStatus = record.slice(0, 2)
    const status = rawStatus.trim() || '??'
    const file = record.slice(3)
    let originalFile = ''
    // With -z, a rename/copy record is followed by its original path. Consume
    // that token so it cannot be mistaken for a separate change.
    if (rawStatus[0] === 'R' || rawStatus[0] === 'C') originalFile = records[++index] || ''
    if (isGitsnapStatusPath(file) || isGitsnapStatusPath(originalFile)) continue
    changes.push({ status, file, ...(originalFile ? { originalFile } : {}) })
  }
  return { changes, dirty: changes.length > 0 }
}

/**
 * A content-sensitive digest of the project's uncommitted state. Used only by
 * automatic mode to tell whether a project's working tree actually changed
 * during a root turn (including shell edits that workspace/changes cannot see).
 */
export async function getWorktreeFingerprint(project) {
  const status = await getRepoStatus(project)
  if (!status.dirty) return { dirty: false, digest: '' }
  const hash = crypto.createHash('sha256')
  hash.update(JSON.stringify(status.changes.map(change => ({
    status: change.status,
    file: change.file,
    originalFile: change.originalFile || '',
  }))))
  hash.update('\0')
  const diff = await runGit(project, ['diff', 'HEAD', '--binary', '--no-ext-diff', '--no-color'], { readOnly: true })
  hash.update(diff.stdout)
  hash.update('\0')
  // Untracked files are not part of `git diff HEAD`; include content while it
  // is reasonably small, falling back to immutable file metadata for huge files.
  for (const change of status.changes) {
    if (change.status !== '??') continue
    const absolute = path.resolve(project, change.file)
    if (!isStrictlyInside(project, absolute)) continue
    hash.update(`untracked:${change.file}\0`)
    try {
      const stat = fs.lstatSync(absolute)
      if (stat.isFile() && stat.size <= 2 * 1024 * 1024) {
        hash.update(fs.readFileSync(absolute))
      } else {
        hash.update(`${stat.size}:${stat.mtimeMs}`)
      }
    } catch {
      hash.update('missing')
    }
    hash.update('\0')
  }
  return { dirty: true, digest: hash.digest('hex') }
}

/**
 * Collect the complete difference from the previous snapshot commit (HEAD) to
 * the current working tree for a model prompt: staged + unstaged changes and
 * untracked files. This is the sole summarization basis, including changes made
 * by shell commands across multiple chat rounds. Truncation is explicit.
 */
export async function collectChangeEvidence(project, {
  maxDiffChars = 48_000,
  maxChangedFiles = 80,
  maxUntrackedFiles = 12,
  maxUntrackedFileChars = 4_000,
  maxUntrackedTotalChars = 12_000,
} = {}) {
  const status = await getRepoStatus(project)
  if (!status.dirty) return { dirty: false, baseCommit: '', changes: [], diff: '', diffTruncated: false, untrackedFiles: [], changedFilesTruncated: false }
  const baseResult = await runGit(project, ['rev-parse', 'HEAD'], { readOnly: true })
  const baseCommit = baseResult.stdout.trim().toLowerCase()
  const diffResult = await runGit(project, [
    'diff', baseCommit, '--no-ext-diff', '--no-color', '--unified=3', '--find-renames',
  ], { readOnly: true })
  let diff = diffResult.stdout
  const diffTruncated = diff.length > maxDiffChars
  if (diffTruncated) diff = `${diff.slice(0, maxDiffChars)}\n…（diff 已截断，原文共 ${diffResult.stdout.length} 字符；只能依据已提供的证据，信息不足请返回 needsInfo）`

  const untracked = []
  let untrackedBudget = maxUntrackedTotalChars
  const untrackedChanges = status.changes.filter(change => change.status === '??')
  for (const change of untrackedChanges) {
    if (untracked.length >= maxUntrackedFiles || untrackedBudget <= 0) break
    const absolute = path.resolve(project, change.file)
    if (!isStrictlyInside(project, absolute)) continue
    let stat
    try { stat = fs.lstatSync(absolute) } catch { continue }
    if (!stat.isFile()) continue
    const entry = { path: change.file, bytes: stat.size }
    if (stat.size > 1_000_000) {
      entry.note = '文件过大，未提供正文；只可依据文件名和大小描述，不要编造内容。'
      untracked.push(entry)
      continue
    }
    try {
      const buffer = fs.readFileSync(absolute)
      if (buffer.includes(0)) {
        entry.note = '二进制文件，不提供正文；不要编造内容。'
      } else {
        const text = buffer.toString('utf8')
        const limit = Math.min(maxUntrackedFileChars, Math.max(0, untrackedBudget))
        if (text.length > limit) {
          entry.text = `${text.slice(0, limit)}\n…（文件正文已截断，原文共 ${text.length} 字符）`
          entry.truncated = true
        } else {
          entry.text = text
        }
        untrackedBudget -= Math.min(text.length, limit)
      }
    } catch (error) {
      entry.note = `读取失败：${errorMessage(error)}`
    }
    untracked.push(entry)
  }
  return {
    dirty: true,
    baseCommit,
    changes: status.changes.slice(0, maxChangedFiles),
    changedFilesTruncated: status.changes.length > maxChangedFiles,
    changeCount: status.changes.length,
    untrackedFileCount: untrackedChanges.length,
    untrackedFilesTruncated: untrackedChanges.length > untracked.length,
    diff,
    diffTruncated,
    untrackedFiles: untracked,
  }
}

/** Branch, HEAD, interrupted-operation flags, and tracked .gitsnap detection. */
export async function getRepoFlags(project) {
  const [revResult, trackedResult, committedResult] = await Promise.all([
    // Outputs: full HEAD hash and the absolute git dir. Reading the git dir's
    // HEAD file (UTF-8) then yields the branch without another process.
    runGit(project, ['rev-parse', 'HEAD', '--absolute-git-dir'], { readOnly: true }),
    runGit(project, ['ls-files', '--', '.gitsnap'], { readOnly: true, allowFailure: true }),
    runGit(project, ['show', '-s', '--format=%ct', 'HEAD'], { readOnly: true }),
  ])
  const revLines = revResult.stdout.replace(/\r\n?/g, '\n').split('\n').map(line => line.trim()).filter(Boolean)
  const head = (revLines[0] || '').toLowerCase()
  if (!/^[0-9a-f]{40}$/i.test(head)) {
    throw new GitSnapError('no-commit', '项目还没有可用的 Git 节点，无法读取 HEAD。')
  }
  const gitDir = path.resolve(revLines[1] || path.join(project, '.git'))
  let headContent = ''
  try {
    headContent = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim()
  } catch {
    headContent = ''
  }
  const branchPrefix = 'ref: refs/heads/'
  const branchName = headContent.startsWith(branchPrefix) ? headContent.slice(branchPrefix.length).trim() : ''
  const detached = !branchName
  const interruptedFiles = ['MERGE_HEAD', 'MERGE_MODE', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'REBASE_HEAD', 'BISECT_LOG', 'rebase-merge', 'rebase-apply']
  const interrupted = interruptedFiles.filter(name => fs.existsSync(path.join(gitDir, name)))
  const indexLock = fs.existsSync(path.join(gitDir, 'index.lock'))
  const trackedGitsnapFiles = trackedResult.stdout.split(/\r?\n/).map(item => item.trim()).filter(Boolean)
  const committedSeconds = Number(committedResult.stdout.trim())
  return {
    branch: detached ? '' : branchName,
    detached,
    head,
    headCommittedAt: Number.isFinite(committedSeconds) && committedSeconds > 0 ? committedSeconds * 1000 : 0,
    mergeInProgress: interrupted.length > 0,
    interrupted,
    indexLock,
    trackedGitsnap: trackedGitsnapFiles.length > 0,
    trackedGitsnapFiles,
  }
}

async function readSnapshots(project, entries, limit = SNAPSHOT_HISTORY_LIMIT) {
  const result = await runGit(project, [
    'log',
    '--all',
    '--date-order',
    `--max-count=${limit}`,
    '--pretty=format:%H%x1f%aI%x1f%P%x1f%s%x1f%B%x1e',
  ], { readOnly: true })
  const snapshots = []
  for (const section of result.stdout.split('\x1e')) {
    const normalized = section.replace(/^\r?\n/, '')
    if (!normalized.trim()) continue
    const meta = normalized.split('\x1f')
    if (meta.length < 5 || !/^[0-9a-f]{40}$/i.test(meta[0])) continue
    const [hash, date, parents, subject] = meta
    const rawMessage = meta.slice(4).join('\x1f')
    const parsed = parseSnapshotMessage(rawMessage, subject)
    const message = applySnapshotMetadata({ hash, ...parsed }, entries)
    snapshots.push({
      hash,
      shortHash: hash.slice(0, 7),
      date,
      parents: (parents || '').split(' ').filter(Boolean),
      subject: message.subject,
      version: formatVersionNumber(message.version),
      title: message.title,
      body: message.body,
      naturalPrompt: message.naturalPrompt,
      agentPrompt: message.agentPrompt,
      note: message.note,
      tags: message.tags,
      metadataFallback: message.metadataFallback,
      hasOverlay: message.hasOverlay,
    })
  }
  return snapshots
}

function snapshotBlockReason({ enabled, metadata, flags, status }) {
  if (!enabled) return '插件已关闭；开启后才能创建快照。'
  if (metadata.unsafe) return metadata.warning || '项目里的 .gitsnap 路径不安全，无法保存说明。'
  if (metadata.corrupt) return metadata.warning || '项目里的 .gitsnap/snapshots.json 损坏，请先修复或移走。'
  if (flags.trackedGitsnap) return '项目的 .gitsnap 目录已被 Git 跟踪；为避免把说明 JSON 写进版本库，已暂停存快照。'
  if (flags.detached) return '当前处于临时查看（游离 HEAD）；请先回到分支，再存快照。'
  if (flags.mergeInProgress) return '当前有合并、变基或拣选尚未完成；请先完成或中止，再存快照。'
  if (flags.indexLock) return 'Git 正在执行其他操作（存在 index.lock）；请稍后重试，本插件不会自动删除该锁。'
  if (!status.dirty) return '当前工作区没有未提交改动；请先在 DSH 中修改项目，再存快照。'
  return ''
}

function snapshotEditBlockReason({ enabled, metadata, flags }) {
  if (!enabled) return '插件已关闭；开启后才能修改快照说明。'
  if (metadata.unsafe) return metadata.warning || '项目里的 .gitsnap 路径不安全，无法保存说明。'
  if (metadata.corrupt) return metadata.warning || '项目里的 .gitsnap/snapshots.json 损坏，请先修复或移走。'
  if (flags.trackedGitsnap) return '项目的 .gitsnap 目录已被 Git 跟踪；为避免改动版本库文件，已暂停修改说明。'
  return ''
}

/** Read-only project inspection for the sidebar panel. */
export async function inspectProject(project, { enabled = true, snapshotLimit = RECENT_SNAPSHOT_LIMIT } = {}) {
  const metadata = readSnapshotMetadata(project)
  const [status, flags, allSnapshots] = await Promise.all([
    getRepoStatus(project),
    getRepoFlags(project),
    readSnapshots(project, metadata.entries, SNAPSHOT_HISTORY_LIMIT),
  ])
  const blockedReason = snapshotBlockReason({ enabled, metadata, flags, status })
  const editBlockedReason = snapshotEditBlockReason({ enabled, metadata, flags })
  return {
    branch: flags.branch,
    detached: flags.detached,
    mergeInProgress: flags.mergeInProgress,
    interrupted: flags.interrupted,
    indexLock: flags.indexLock,
    trackedGitsnap: flags.trackedGitsnap,
    head: flags.head,
    headCommittedAt: flags.headCommittedAt,
    dirty: status.dirty,
    changeCount: status.changes.length,
    changes: status.changes.slice(0, VISIBLE_CHANGE_LIMIT),
    changesTruncated: status.changes.length > VISIBLE_CHANGE_LIMIT,
    metadataWarning: metadata.warning,
    metadataExists: metadata.exists,
    canSnapshot: blockedReason === '',
    blockedReason,
    canEditMetadata: editBlockedReason === '',
    editBlockedReason,
    snapshots: allSnapshots.slice(0, snapshotLimit),
    totalSnapshotCount: allSnapshots.length,
    versionHints: computeVersionHints(allSnapshots.map(item => item.version)),
  }
}

async function ensureGitIdentity(project) {
  const name = await runGit(project, ['config', '--get', 'user.name'], { readOnly: true, allowFailure: true })
  if (!name.stdout.trim()) {
    await runGit(project, ['config', 'user.name', '快照工具用户'])
  }
  const email = await runGit(project, ['config', '--get', 'user.email'], { readOnly: true, allowFailure: true })
  if (!email.stdout.trim()) {
    await runGit(project, ['config', 'user.email', 'snapshot-tool@localhost'])
  }
}

/**
 * Mirror GitSnap's ensureBoardGitIgnore. Appending .gitsnap/ is itself part of
 * the snapshot when it was missing, because GitSnap commits .gitignore too.
 */
async function ensureGitsnapIgnored(project) {
  const file = path.join(project, '.gitignore')
  let exists = false
  let stat
  try {
    stat = fs.lstatSync(file)
    exists = true
  } catch (error) {
    if (!error || error.code !== 'ENOENT') {
      throw new GitSnapError('ignore-write-failed', `无法检查 .gitignore：${errorMessage(error)}`)
    }
  }
  if (exists && stat.isSymbolicLink()) {
    throw new GitSnapError('unsafe-gitignore', '项目的 .gitignore 是符号链接；为避免写到项目外，已拒绝自动补充忽略规则。')
  }
  if (exists && !stat.isFile()) {
    throw new GitSnapError('unsafe-gitignore', '项目的 .gitignore 不是普通文件，无法自动补充忽略规则。')
  }
  let content = ''
  if (exists) {
    try {
      content = fs.readFileSync(file, 'utf8')
    } catch (error) {
      throw new GitSnapError('ignore-write-failed', `无法读取 .gitignore：${errorMessage(error)}`)
    }
  }
  if (content.split(/\r?\n/).some(line => line.trim() === '.gitsnap/')) return false
  const separator = !content || content.endsWith('\n') ? '' : '\n'
  try {
    fs.writeFileSync(file, `${content}${separator}.gitsnap/\n`, 'utf8')
  } catch (error) {
    throw new GitSnapError('ignore-write-failed', `无法把 .gitsnap/ 写入 .gitignore：${errorMessage(error)}`)
  }
  return true
}

function normalizeSnapshotHash(hash) {
  const value = String(hash || '').trim().toLowerCase()
  if (!/^[0-9a-f]{40}$/.test(value)) throw new GitSnapError('invalid-hash', '快照哈希无效。')
  return value
}

/**
 * Create one GitSnap-compatible snapshot from the current uncommitted changes.
 * The commit message carries the fields; the same values are then written as
 * an overlay entry keyed by the new full hash.
 */
export async function createSnapshot(project, input) {
  const values = validateSnapshotInput(input, { requireAll: true })
  const metadataBefore = readSnapshotMetadata(project)
  if (metadataBefore.unsafe) throw new GitSnapError('metadata-unavailable', metadataBefore.warning)
  if (metadataBefore.corrupt) throw new GitSnapError('metadata-corrupt', metadataBefore.warning)

  const statusBefore = await getRepoStatus(project)
  if (!statusBefore.dirty) {
    throw new GitSnapError('no-changes', '当前工作区没有可保存的改动；请先在 DSH 中修改项目，再存快照。')
  }
  const flags = await getRepoFlags(project)
  if (flags.trackedGitsnap) {
    throw new GitSnapError(
      'gitsnap-tracked',
      '项目的 .gitsnap 目录已被 Git 跟踪，无法保证说明 JSON 不进入版本库；请先在 GitSnap 或 Git 中移出跟踪后再试。',
    )
  }
  if (flags.detached) throw new GitSnapError('detached', '当前处于临时查看（游离 HEAD）；请先回到分支，再存快照。')
  if (flags.mergeInProgress) {
    throw new GitSnapError('merge-in-progress', '当前有合并、变基或拣选尚未完成；请先完成或中止，再存快照。')
  }
  if (flags.indexLock) {
    throw new GitSnapError('index-locked', 'Git 正在执行其他操作（存在 index.lock）；请稍后重试，本插件不会自动删除该锁。')
  }

  // Preflight all writes that would happen after the commit, so an unsafe
  // metadata location or read-only path fails before the hash is created.
  assertSafeMetadataLocation(project)
  const ignoreAdded = await ensureGitsnapIgnored(project)
  const statusToCommit = await getRepoStatus(project)
  if (!statusToCommit.dirty) {
    throw new GitSnapError('no-changes', '当前工作区没有可提交的改动。')
  }

  await ensureGitIdentity(project)
  const message = assertSnapshotRoundTrip({
    version: values.version,
    title: values.title,
    body: values.body,
    naturalPrompt: values.naturalPrompt,
    agentPrompt: values.agentPrompt,
    note: values.note,
  })
  try {
    await runGit(project, ['add', '-A'], { timeout: COMMIT_TIMEOUT_MS })
  } catch (error) {
    throw new GitSnapError('stage-failed', `暂存改动失败，未生成快照：${errorMessage(error)}`)
  }
  // A negated .gitignore rule could still stage metadata despite the
  // .gitsnap/ line. Never commit the overlay file; unstage it and abort.
  const stagedMetadata = await runGit(project, ['diff', '--cached', '--name-only', '-z', '--', '.gitsnap'], {
    readOnly: true,
    allowFailure: true,
  })
  if (stagedMetadata.code === 0 && stagedMetadata.stdout.replace(/\0/g, '').trim()) {
    await runGit(project, ['reset', '-q', '--', '.gitsnap'], { readOnly: true, allowFailure: true })
    throw new GitSnapError(
      'metadata-staged',
      '.gitsnap 下的说明文件被 .gitignore 的后续规则重新纳入暂存，已取消暂存并中止存快照；请检查 .gitignore 中针对 .gitsnap/ 的反向规则。',
    )
  }
  try {
    // Reading the message from stdin avoids Windows command-line length limits
    // for long natural requirement prompts. The resulting message is identical
    // to `git commit -m <message>` for GitSnap's format.
    await runGit(project, ['commit', '--cleanup=whitespace', '-F', '-'], {
      input: `${message}\n`,
      timeout: COMMIT_TIMEOUT_MS,
    })
  } catch (error) {
    throw new GitSnapError('commit-failed', `Git 提交失败，未生成快照：${errorMessage(error)}`)
  }
  const newHeadResult = await runGit(project, ['rev-parse', 'HEAD'], { readOnly: true })
  const hash = newHeadResult.stdout.trim().toLowerCase()
  if (!/^[0-9a-f]{40}$/.test(hash) || hash === flags.head) {
    throw new GitSnapError('commit-failed', 'Git 没有产生新的快照节点，请检查项目状态后重试。')
  }

  const entry = buildNewSnapshotEntry(values)
  try {
    const latest = readSnapshotMetadata(project)
    if (latest.unsafe || latest.corrupt) throw new GitSnapError('metadata-unavailable', latest.warning)
    writeMetadataEntries(project, { ...latest.entries, [hash]: entry })
  } catch (error) {
    throw new GitSnapError(
      'metadata-write-failed',
      `快照已提交（${hash.slice(0, 7)}…），但说明 JSON 写入失败：${errorMessage(error)}。可在最近快照里点“修改说明”补写，哈希不会改变。`,
      { hash, shortHash: hash.slice(0, 7), committed: true },
    )
  }
  return {
    hash,
    shortHash: hash.slice(0, 7),
    entry,
    changedFiles: statusToCommit.changes,
    changeCount: statusToCommit.changes.length,
    appendedGitignore: ignoreAdded,
    metadataFile: '.gitsnap/snapshots.json',
  }
}

/**
 * Update only .gitsnap/snapshots.json for an existing commit. This function
 * never calls git add/commit/reset; the commit hash is immutable here.
 */
export async function updateSnapshotMetadata(project, rawHash, input) {
  const hash = normalizeSnapshotHash(rawHash)
  const values = validateSnapshotInput(input, { requireAll: false })
  const metadata = readSnapshotMetadata(project)
  if (metadata.unsafe) throw new GitSnapError('metadata-unavailable', metadata.warning)
  if (metadata.corrupt) throw new GitSnapError('metadata-corrupt', metadata.warning)
  const flags = await getRepoFlags(project)
  if (flags.trackedGitsnap) {
    throw new GitSnapError(
      'gitsnap-tracked',
      '项目的 .gitsnap 目录已被 Git 跟踪；为避免修改版本库文件，已暂停修改说明。',
    )
  }
  const verify = await runGit(project, ['rev-parse', '--verify', '--quiet', `${hash}^{commit}`], {
    readOnly: true,
    allowFailure: true,
  })
  if (verify.code !== 0 || verify.stdout.trim().toLowerCase() !== hash) {
    throw new GitSnapError('snapshot-not-found', '找不到目标快照，可能已被回滚或删除；请刷新列表后重试。')
  }
  const rawMessage = await runGit(project, ['show', '-s', '--format=%s%x1f%B', hash], { readOnly: true })
  const separator = rawMessage.stdout.indexOf('\x1f')
  const subject = separator >= 0 ? rawMessage.stdout.slice(0, separator) : ''
  const bodyText = separator >= 0 ? rawMessage.stdout.slice(separator + 1) : rawMessage.stdout
  const parsed = parseSnapshotMessage(bodyText, subject)
  const hasEntry = Object.prototype.hasOwnProperty.call(metadata.entries, hash)
  const base = hasEntry
    ? snapshotMetadataFields(metadata.entries[hash])
    : snapshotMetadataFields(parsed)
  const previous = {
    version: base.version,
    title: base.title,
    body: base.body,
    naturalPrompt: base.naturalPrompt,
    agentPrompt: base.agentPrompt,
    note: base.note,
  }
  const nextEntry = {
    ...base,
    version: values.version,
    title: values.title,
    body: values.body,
    naturalPrompt: values.naturalPrompt,
  }
  // The two optional fields are PATCH-like: an older caller that does not send
  // them must not erase a value that was already stored by GitSnap.
  if (Object.prototype.hasOwnProperty.call(input || {}, 'agentPrompt')) {
    nextEntry.agentPrompt = values.agentPrompt
  }
  if (Object.prototype.hasOwnProperty.call(input || {}, 'note')) {
    nextEntry.note = values.note
  }
  writeMetadataEntries(project, { ...metadata.entries, [hash]: nextEntry })
  return {
    hash,
    shortHash: hash.slice(0, 7),
    entry: nextEntry,
    previous,
    metadataFile: '.gitsnap/snapshots.json',
  }
}

export { GitSnapError, errorMessage }
