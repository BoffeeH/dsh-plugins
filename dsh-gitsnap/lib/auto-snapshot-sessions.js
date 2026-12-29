/**
 * Durable per-conversation switches for automatic snapshots.
 *
 * A missing session id means disabled. Only explicitly enabled conversations
 * are stored; the file lives under DSH_HOME (not inside any managed project).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const AUTO_SNAPSHOT_SESSIONS_VERSION = 1

export function defaultAutoSnapshotSessionsFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, '.dsh-gitsnap.auto-snapshot-sessions.json')
}

export function createAutoSnapshotSessionStore(filePath = defaultAutoSnapshotSessionsFile()) {
  let loaded = false
  let enabled = new Set()

  function load() {
    if (loaded) return
    loaded = true
    let raw
    try {
      raw = fs.readFileSync(filePath, 'utf8')
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        console.warn(`[dsh-gitsnap] 无法读取自动快照对话开关，按全部关闭处理：${error && error.message ? error.message : error}`)
      }
      return
    }
    try {
      const parsed = JSON.parse(raw)
      if (parsed && parsed.version === AUTO_SNAPSHOT_SESSIONS_VERSION && Array.isArray(parsed.enabledSessionIds)) {
        enabled = new Set(parsed.enabledSessionIds
          .filter(id => typeof id === 'string')
          .map(id => id.trim())
          .filter(Boolean))
      }
    } catch (error) {
      console.warn(`[dsh-gitsnap] 自动快照对话开关文件损坏，按全部关闭处理：${error && error.message ? error.message : error}`)
    }
  }

  function persist() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    const temporary = `${filePath}.${process.pid}.tmp`
    fs.writeFileSync(temporary, JSON.stringify({
      version: AUTO_SNAPSHOT_SESSIONS_VERSION,
      enabledSessionIds: [...enabled].sort(),
    }, null, 2), 'utf8')
    fs.renameSync(temporary, filePath)
  }

  return {
    isEnabled(sessionId) {
      load()
      const id = String(sessionId || '').trim()
      return Boolean(id) && enabled.has(id)
    },
    setEnabled(sessionId, value) {
      load()
      const id = String(sessionId || '').trim()
      if (!id) throw new Error('缺少对话 ID。')
      const next = value === true
      const changed = next ? !enabled.has(id) : enabled.has(id)
      if (!changed) return false
      if (next) enabled.add(id)
      else enabled.delete(id)
      persist()
      return true
    },
    listEnabled() {
      load()
      return [...enabled].sort()
    },
  }
}
