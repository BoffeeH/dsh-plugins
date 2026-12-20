/**
 * @local/dsh-turn-notify — Host-only turn-end notifications for DSH-IM.
 *
 * Watches committed session events, keeps the latest assistant text per
 * top-level session in memory, and sends one short plain-text message through
 * `ctx.dshIm.send()` when a top-level agent in another workspace ends a turn
 * and the Windows session has been idle long enough. A completed notice may
 * append the session's context health score and status from the
 * `dsh-context-health` projection. The notification summary may use a small
 * extra model call, but the agent's own context is untouched.
 */
import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import Schema from '@deepseek-ai/schemastery'

export const inject = ['dshIm']

const DEFAULT_MAX_CHARS = 50
const MIN_MAX_CHARS = 6
const DEFAULT_TARGET_ID = 'turn-notify'
const DEFAULT_TARGET_NAME = '任务完成通知'
const DEFAULT_IDLE_SECONDS = 180
const IDLE_PROBE_TIMEOUT_MS = 10_000
const SUMMARY_TIMEOUT_MS = 8_000
const SUMMARY_INPUT_LIMIT = 2_000
const SUMMARY_HEAD_CHARS = 1_500
const SUMMARY_TAIL_CHARS = 500
// Health formula, bands, and integer display mirror @local/dsh-context-health 1.4.1. The health
// plugin owns the model; this copy only lets the Host attach its snapshot to a
// notification without a browser round trip.
const HEALTH_STAGE_LABELS = Object.freeze(['健康', '留意', '警戒', '新会话'])
const HEALTH_UNRATED_LABEL = '未评级'
const HEALTH_SCORE_MIN = Object.freeze({ healthy: 80, watch: 60, alert: 26 })
const HEALTH_OCCUPANCY_BASELINE = 20
const HEALTH_OCCUPANCY_CEILING = 69.3
const HEALTH_OCCUPANCY_CEILING_FLOOR = 69
const HEALTH_OCCUPANCY_NORMAL_MAX = 15
const HEALTH_OCCUPANCY_OVERFLOW_MAX = 60
const HEALTH_COMPACTION_POINTS = Object.freeze([0, 15, 30, 63, 120, 140])
const HEALTH_COMPACTION_EXTRA_POINTS = 20
const HEALTH_PRUNE_POINTS = Object.freeze([0, 8, 16, 25])
const HEALTH_RISK_SCALE = 60
const HEALTH_RISK_SHAPE = 5 / 3
const HEALTH_PASSIVE_EVENTS = new Set([
  'compaction/start',
  'compaction/end',
  'compaction/summary',
  'compaction/prune',
  'request/context',
])
const SESSION_STATUS_LABELS = Object.freeze({
  completed: '完成',
  error: '出错',
  aborted: '终止',
  'max-tokens': '超限',
  blocked: '阻止',
  interrupted: '中断',
  forked: '分叉',
})
const DEFAULT_SESSION_STATUS = '结束'
const FIRST_LINE_MAX_CHARS = 18
// The first line is budgeted in full-width character units: 【完成】 takes 4,
// leaving 14 for the title. Emoji and other pictographs count as two units
// because they render wider than a Hanzi, so an 18-unit line still fits on one
// WeChat line. Every glyph counts at least one unit, so the first line never
// exceeds 18 Unicode code points either.
const WIDE_GLYPH_UNITS = 2
const EXTENDED_PICTOGRAPHIC = /\p{Extended_Pictographic}/u
// Drop a dangling separator or opening bracket before appending "…".
const FIRST_LINE_TRAILING_TRIM = /[，,、；;：:。.！？!?…（(【\[「『《〈“‘]+$/u
const MAX_TOKENS_NOTICE = '回复达到长度上限'
const HEALTH_BADGE_OPEN = '「'
const HEALTH_BADGE_CLOSE = '」'
const HEALTH_BADGE_SEPARATOR = ' '
const IDLE_PROBE_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class DshTurnNotifyIdleProbe {
  [StructLayout(LayoutKind.Sequential)]
  private struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")]
  private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  [DllImport("kernel32.dll")]
  private static extern uint GetTickCount();
  public static uint GetIdleMilliseconds() {
    LASTINPUTINFO info = new LASTINPUTINFO();
    info.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
    if (!GetLastInputInfo(ref info)) throw new InvalidOperationException("GetLastInputInfo failed");
    return unchecked(GetTickCount() - info.dwTime);
  }
}
"@
[DshTurnNotifyIdleProbe]::GetIdleMilliseconds()
`
const IDLE_PROBE_SCRIPT_BASE64 = Buffer.from(IDLE_PROBE_SCRIPT, 'utf16le').toString('base64')
const IDLE_POWERSHELL = path.join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32',
  'WindowsPowerShell',
  'v1.0',
  'powershell.exe',
)
const execFileAsync = promisify(execFile)

export const Config = Schema.object({
  idleSeconds: Schema.number().step(1).min(1).max(3600).default(DEFAULT_IDLE_SECONDS).volatile(),
  maxChars: Schema.number().step(1).min(MIN_MAX_CHARS).max(2000).default(DEFAULT_MAX_CHARS),
  botId: Schema.string().default(''),
  targetId: Schema.string().default(DEFAULT_TARGET_ID),
  toUserId: Schema.string().default(''),
  targetName: Schema.string().default(DEFAULT_TARGET_NAME),
  summaryProvider: Schema.string().default(''),
  summaryModel: Schema.string().default(''),
  excludeWorkspaces: Schema.array(Schema.string()).default([]),
})

function warn(message, error) {
  let suffix = ''
  if (error) {
    if (typeof error === 'object' && typeof error.message === 'string' && error.message) {
      suffix = `: ${error.message}`
    } else if (typeof error === 'string' && error) {
      suffix = `: ${error}`
    }
  }
  console.warn(`[dsh-turn-notify] ${message}${suffix}`)
}

function getService(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : undefined
  } catch {
    return undefined
  }
}

function resolveIdleSeconds(value) {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return DEFAULT_IDLE_SECONDS
  return Math.max(1, Math.floor(numeric))
}

async function getIdleMilliseconds() {
  if (process.platform !== 'win32') {
    throw new Error('Windows idle-time detection is only available on Windows')
  }
  const { stdout } = await execFileAsync(IDLE_POWERSHELL, [
    '-NoLogo',
    '-NoProfile',
    '-NonInteractive',
    '-EncodedCommand',
    IDLE_PROBE_SCRIPT_BASE64,
  ], {
    windowsHide: true,
    timeout: IDLE_PROBE_TIMEOUT_MS,
    maxBuffer: 64 * 1024,
  })
  const raw = String(stdout).trim()
  if (!/^\d+$/.test(raw)) {
    throw new Error(`unexpected idle-time probe output: ${raw.slice(0, 80)}`)
  }
  const milliseconds = Number(raw)
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new Error('invalid idle-time probe output')
  }
  return milliseconds
}

function chars(value) {
  return Array.from(typeof value === 'string' ? value : String(value ?? ''))
}

function collapseWhitespace(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function cleanMarkdown(input) {
  if (typeof input !== 'string') return ''
  let text = input.replace(/\r\n?/g, '\n')

  // Drop code-fence lines but keep the code as plain text.
  text = text.replace(/^[ \t]*```[^\n]*$/gm, ' ')
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/`([^`\n]*)`/g, '$1')
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '$1')
  text = text.replace(/__([^_\n]+)__/g, '$1')
  text = text.replace(/~~([^~\n]+)~~/g, '$1')
  text = text.replace(/(^|[^\w*])\*([^*\s](?:[^*\n]*[^*\s])?)\*(?=[^\w*]|$)/g, '$1$2')
  text = text.replace(/(^|[^\w_])_([^_\s](?:[^_\n]*[^_\s])?)_(?=[^\w_]|$)/g, '$1$2')

  text = text.split('\n').map((line) => line
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/^\s{0,3}>\s?/, '')
    .replace(/^\s{0,3}(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/^\s{0,3}(?:[-*_]\s*){3,}$/, '')
  ).join(' ')

  text = text.replace(/\|/g, ' ')
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, '$1')
  return collapseWhitespace(text)
}

function resolveMaxChars(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(MIN_MAX_CHARS, Math.floor(value))
    : DEFAULT_MAX_CHARS
}

function assistantTextOf(message) {
  const content = message && message.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (typeof block === 'string') parts.push(block)
    else if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

function abortReasonText(cause) {
  if (!cause || typeof cause !== 'object') return ''
  switch (cause.kind) {
    case 'user':
      return '用户取消'
    case 'parent':
      return '父会话取消'
    case 'hook':
      return collapseWhitespace(typeof cause.reason === 'string' ? cause.reason : '')
    case 'disposed':
      return '会话关闭'
    case 'legacy':
    default:
      return ''
  }
}

function sessionStatusLabel(kind) {
  return SESSION_STATUS_LABELS[kind] || DEFAULT_SESSION_STATUS
}

function glyphUnits(ch) {
  return EXTENDED_PICTOGRAPHIC.test(ch) ? WIDE_GLYPH_UNITS : 1
}

function textUnits(list) {
  let total = 0
  for (const ch of list) total += glyphUnits(ch)
  return total
}

function fitFirstLine(kind, sessionLabel) {
  const prefix = `【${sessionStatusLabel(kind)}】`
  const label = collapseWhitespace(sessionLabel)
  const budget = FIRST_LINE_MAX_CHARS - textUnits(chars(prefix))
  if (budget <= 0) return chars(prefix).slice(0, FIRST_LINE_MAX_CHARS).join('')
  const title = chars(label)
  if (textUnits(title) <= budget) return prefix + title.join('')
  if (budget === 1) return prefix + '…'
  // Keep at most budget - 1 units for the title so "…" fits in the line.
  const kept = []
  let used = 0
  for (const ch of title) {
    const units = glyphUnits(ch)
    if (used + units > budget - 1) break
    kept.push(ch)
    used += units
  }
  let clipped = kept.join('').trimEnd()
  const trimmed = clipped.replace(FIRST_LINE_TRAILING_TRIM, '').trimEnd()
  if (trimmed) clipped = trimmed
  return prefix + clipped + '…'
}

function buildTurnMessage(kind, reason, summary, maxChars, sessionLabel, healthBadge = '') {
  const lines = [fitFirstLine(kind, sessionLabel)]
  if (kind === 'completed') {
    const body = cleanMarkdown(summary)
    const content = body && chars(body).length <= maxChars ? body : '已完成'
    lines.push(healthBadge ? `${healthBadge}${HEALTH_BADGE_SEPARATOR}${content}` : content)
  } else if (kind === 'error') {
    const body = collapseWhitespace(reason && reason.error && reason.error.message)
    if (body && chars(body).length <= maxChars) lines.push(body)
  } else if (kind === 'aborted') {
    const body = abortReasonText(reason && reason.reason)
    if (body && chars(body).length <= maxChars) lines.push(body)
  } else if (kind === 'max-tokens') {
    if (chars(MAX_TOKENS_NOTICE).length <= maxChars) lines.push(MAX_TOKENS_NOTICE)
  }
  return lines.join('\n')
}

function comparisonPath(value) {
  const resolved = path.resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isWithin(root, target) {
  const rel = path.relative(root, target)
  if (rel === '') return true
  if (rel === '..') return false
  if (rel.startsWith('..' + path.sep)) return false
  if (path.isAbsolute(rel)) return false
  return true
}

function createExcludedWorkspaces(value) {
  const entries = Array.isArray(value) ? value : (typeof value === 'string' ? [value] : [])
  const roots = []
  for (const entry of entries) {
    if (typeof entry !== 'string' || !entry.trim()) continue
    try {
      roots.push(comparisonPath(entry.trim()))
    } catch (error) {
      warn('ignoring invalid excludeWorkspaces entry', error)
    }
  }
  return roots
}

function isExcludedWorkspace(cwd, roots) {
  if (typeof cwd !== 'string' || !cwd.trim() || roots.length === 0) return false
  let target
  try {
    target = comparisonPath(cwd.trim())
  } catch (error) {
    return false
  }
  return roots.some((root) => isWithin(root, target))
}

function isEligibleSession(session, excludeRoots) {
  const header = session && session.header
  if (header) {
    if (header.origin === 'subagent') return false
    if (typeof header.delegationDepth === 'number' && header.delegationDepth > 0) return false
  }
  return !isExcludedWorkspace(header && header.cwd, excludeRoots)
}

function targetsOf(value) {
  if (Array.isArray(value)) return value
  if (value && Array.isArray(value.targets)) return value.targets
  return []
}

function isWechatPrivateConversation(conversation) {
  if (!conversation || conversation.channel !== 'weixin') return false
  const key = typeof conversation.conversationKey === 'string' ? conversation.conversationKey : ''
  const chatType = typeof conversation.chatType === 'string' ? conversation.chatType.toLowerCase() : ''
  if (chatType === 'p2p' || chatType === 'direct' || chatType === 'private' || chatType === 'dm') return true
  return key.startsWith('p2p:')
}

function wechatUserIdOf(conversation) {
  if (!conversation) return ''
  const key = typeof conversation.conversationKey === 'string' ? conversation.conversationKey : ''
  const value = conversation.senderId
    || conversation.chatId
    || (key.startsWith('p2p:') ? key.slice(4) : '')
  return typeof value === 'string' ? value.trim() : ''
}

function clipForSummary(value) {
  const list = chars(value)
  if (list.length <= SUMMARY_INPUT_LIMIT) return list.join('')
  const head = list.slice(0, SUMMARY_HEAD_CHARS).join('')
  const tail = list.slice(-SUMMARY_TAIL_CHARS).join('')
  return `${head}\n[中间内容略]\n${tail}`
}

function summarySystemPrompt(maxChars) {
  return [
    '你为任务完成通知写一句摘要。',
    `摘要会放在微信通知的第二行，最多 ${maxChars} 个字符（含标点）。生成时就必须控制在 ${maxChars} 个字符以内，不要超字数。`,
    '只输出摘要正文：不要写“完成：”等前缀，不要写会话名或状态，不要加引号。',
    '用简体中文，直接说结果和关键问题。',
    '不写过程、不写客套、不用 Markdown、不要换行、不要加“总结：”等前缀、不要用省略号。',
    '如果输入里出现“[中间内容略]”，摘要里不要提到或照抄这个标记。',
    '信息不足就写“已完成”。',
  ].join('\n')
}

function summaryRequestText(original, maxChars) {
  const intro = `请把下面这段回复概括成一句摘要。只输出摘要正文，最多 ${maxChars} 个字符（含标点）。不要写“完成：”等前缀，不要写会话名或状态。请在生成时就控制好字数，不要超过 ${maxChars} 个字符。`
  return `${intro}\n\n${clipForSummary(original)}`
}

function finiteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function normalizeHealthCounts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const fields = [
    'completedCompactions',
    'failedCompactions',
    'prunedToolResults',
    'compactionShadowedTokens',
    'prunedTokens',
  ]
  const counts = {}
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) return null
    counts[field] = typeof value[field] === 'number' && Number.isFinite(value[field]) && value[field] >= 0
      ? Math.floor(value[field])
      : 0
  }
  return counts
}

function normalizeHealthBreakdown(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const systemTokens = finiteNonNegative(value.systemTokens)
  const toolsTokens = finiteNonNegative(value.toolsTokens)
  const messageTokens = finiteNonNegative(value.messageTokens)
  if (systemTokens === null || toolsTokens === null || messageTokens === null) return null
  return { systemTokens, toolsTokens, messageTokens }
}

function healthOccupancyPercent(pressure, breakdown) {
  const p = pressure && typeof pressure === 'object' && !Array.isArray(pressure) ? pressure : null
  const contextWindow = p && typeof p.contextWindow === 'number' && Number.isFinite(p.contextWindow) && p.contextWindow > 0
    ? p.contextWindow
    : null
  const projectedTokens = p ? finiteNonNegative(p.projectedTokens) : null
  const pressureTokens = p ? finiteNonNegative(p.pressureTokens) : null
  const parts = normalizeHealthBreakdown(breakdown)
  let used = null
  if (projectedTokens !== null) used = projectedTokens
  else if (pressureTokens !== null) used = pressureTokens
  else if (parts !== null) used = parts.systemTokens + parts.toolsTokens + parts.messageTokens
  if (used === null || contextWindow === null) return null
  const rounded = Math.min(100, Math.round((used / contextWindow) * 100))
  return Number.isFinite(rounded) && rounded >= 0 ? rounded : null
}

function healthNormalOccupancyPoints(percent) {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) return 0
  if (percent <= HEALTH_OCCUPANCY_BASELINE) return 0
  const ratio = Math.min(1, Math.max(0, (percent - HEALTH_OCCUPANCY_BASELINE) / (HEALTH_OCCUPANCY_CEILING - HEALTH_OCCUPANCY_BASELINE)))
  return Math.round(ratio * HEALTH_OCCUPANCY_NORMAL_MAX)
}

function healthOverflowOccupancyPoints(peakPercent) {
  if (typeof peakPercent !== 'number' || !Number.isFinite(peakPercent)) return 0
  if (peakPercent <= HEALTH_OCCUPANCY_CEILING) return 0
  const ratio = Math.min(1, Math.max(0, (peakPercent - HEALTH_OCCUPANCY_CEILING) / (100 - HEALTH_OCCUPANCY_CEILING)))
  return Math.round(ratio * HEALTH_OCCUPANCY_OVERFLOW_MAX)
}

function healthCompactionPoints(count) {
  const safe = typeof count === 'number' && Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0
  const last = HEALTH_COMPACTION_POINTS.length - 1
  if (safe <= last) return HEALTH_COMPACTION_POINTS[safe]
  return HEALTH_COMPACTION_POINTS[last] + (safe - last) * HEALTH_COMPACTION_EXTRA_POINTS
}

function healthPrunePoints(count) {
  const safe = typeof count === 'number' && Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0
  if (safe >= 25) return HEALTH_PRUNE_POINTS[3]
  if (safe >= 10) return HEALTH_PRUNE_POINTS[2]
  if (safe >= 1) return HEALTH_PRUNE_POINTS[1]
  return HEALTH_PRUNE_POINTS[0]
}

function healthScoreForRisk(rawRisk) {
  if (typeof rawRisk !== 'number' || !Number.isFinite(rawRisk) || rawRisk <= 0) return 100
  return 100 * Math.exp(-Math.pow(rawRisk / HEALTH_RISK_SCALE, HEALTH_RISK_SHAPE))
}

function healthLevelForScore(score) {
  if (score >= HEALTH_SCORE_MIN.healthy) return 0
  if (score >= HEALTH_SCORE_MIN.watch) return 1
  if (score >= HEALTH_SCORE_MIN.alert) return 2
  return 3
}

/**
 * The integer shown in WeChat: round normally, but never claim a perfect 100
 * before the score has actually reached 100 (99.7 → 99, 100 → 100).
 */
function healthDisplayScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null
  const clamped = Math.min(100, Math.max(0, score))
  const rounded = Math.round(clamped)
  if (clamped < 100 && rounded === 100) return 99
  return rounded
}

function formatHealthScore(score) {
  const value = healthDisplayScore(score)
  return value === null ? '—' : String(value)
}

function updateHealthHighWater(previous, completedCompactions, percent) {
  const prev = previous || { peak: null, rounds: null, fill: null }
  let peak = prev.peak
  if (percent !== null) peak = peak === null ? percent : Math.max(peak, percent)
  let rounds = prev.rounds
  let fill = prev.fill
  if (rounds === null || completedCompactions !== rounds) {
    rounds = completedCompactions
    fill = percent
  } else if (percent !== null) {
    fill = fill === null ? percent : Math.max(fill, percent)
  }
  return { peak, rounds, fill }
}

function healthSnapshotFor(health, percent, highWater) {
  if (!health) return null
  const storedPeak = highWater && typeof highWater.peak === 'number' && Number.isFinite(highWater.peak)
    ? highWater.peak
    : null
  const storedSegment = highWater
    && typeof highWater.rounds === 'number'
    && typeof highWater.fill === 'number'
    ? { rounds: highWater.rounds, fill: highWater.fill }
    : null

  const peaks = []
  if (percent !== null) peaks.push(percent)
  if (storedPeak !== null) peaks.push(storedPeak)
  if (health.completedCompactions > 0) peaks.push(HEALTH_OCCUPANCY_CEILING_FLOOR)
  const peakPercent = peaks.length > 0 ? Math.max(...peaks) : null

  const segmentCandidates = []
  if (percent !== null) segmentCandidates.push(percent)
  if (storedSegment !== null && storedSegment.rounds === health.completedCompactions) {
    segmentCandidates.push(storedSegment.fill)
  }
  const segmentPeakPercent = segmentCandidates.length > 0 ? Math.max(...segmentCandidates) : null

  const occupancy = (segmentPeakPercent === null ? 0 : healthNormalOccupancyPoints(segmentPeakPercent))
    + (peakPercent === null ? 0 : healthOverflowOccupancyPoints(peakPercent))
  const rawRisk = occupancy
    + healthCompactionPoints(health.completedCompactions)
    + healthPrunePoints(health.prunedToolResults)
  const score = healthScoreForRisk(rawRisk)
  const visibleScore = healthDisplayScore(score)
  const complete = peakPercent !== null && segmentPeakPercent !== null
  const statusKnown = complete || visibleScore < HEALTH_SCORE_MIN.healthy
  if (!statusKnown) {
    return { statusKnown: false, score: null, scorePartial: false, level: null, stage: HEALTH_UNRATED_LABEL }
  }
  // Use the same integer as the badge, so its stage never contradicts the score.
  const level = healthLevelForScore(visibleScore)
  return { statusKnown: true, score, scorePartial: !complete, level, stage: HEALTH_STAGE_LABELS[level] }
}

function formatHealthBadge(snapshot) {
  if (!snapshot) return ''
  if (!snapshot.statusKnown) return `${HEALTH_BADGE_OPEN}${HEALTH_UNRATED_LABEL}${HEALTH_BADGE_CLOSE}`
  const score = `${snapshot.scorePartial ? '≤' : ''}${formatHealthScore(snapshot.score)}`
  return `${HEALTH_BADGE_OPEN}${snapshot.stage} ${score}${HEALTH_BADGE_CLOSE}`
}

export function apply(ctx, config = {}) {
  const options = config && typeof config === 'object' ? config : {}
  console.info('[dsh-turn-notify] starting; context health will be attached when available')
  const configuredBotId = typeof options.botId === 'string' ? options.botId.trim() : ''
  const configuredTargetId = typeof options.targetId === 'string' && options.targetId.trim()
    ? options.targetId.trim()
    : DEFAULT_TARGET_ID
  const configuredToUserId = typeof options.toUserId === 'string' ? options.toUserId.trim() : ''
  const configuredTargetName = typeof options.targetName === 'string' && options.targetName.trim()
    ? options.targetName.trim()
    : DEFAULT_TARGET_NAME
  const configuredSummaryProvider = typeof options.summaryProvider === 'string' ? options.summaryProvider.trim() : ''
  const configuredSummaryModel = typeof options.summaryModel === 'string' ? options.summaryModel.trim() : ''
  const maxChars = resolveMaxChars(options.maxChars)
  const idleSecondsConfig = options.idleSeconds
  const excludeRoots = createExcludedWorkspaces(options.excludeWorkspaces)
  const lastAssistant = new Map()
  const activeSummaryControllers = new Set()
  const healthHighWater = new Map()
  let destination = null
  let destinationCheck = null
  let disposed = false

  function idleThresholdMs() {
    const value = idleSecondsConfig && typeof idleSecondsConfig.get === 'function'
      ? idleSecondsConfig.get()
      : idleSecondsConfig
    return resolveIdleSeconds(value) * 1000
  }

  async function ensureTargetFor(botId, targetId, toUserId, channel) {
    let targets
    try {
      targets = targetsOf(await ctx.dshIm.listTargets(botId))
    } catch (error) {
      warn(`could not list dsh-im targets for bot "${botId}"`, error)
      return null
    }
    if (targets.some((target) => target && target.targetId === targetId)) {
      return { botId, targetId }
    }
    if (toUserId) {
      const sameUser = targets.find((target) => target && typeof target.targetId === 'string'
        && target.route && target.route.toUserId === toUserId)
      if (sameUser) return { botId, targetId: sameUser.targetId }
    }
    if (!toUserId) {
      warn(`target "${targetId}" is not configured for bot "${botId}" and no toUserId was found`)
      return null
    }
    if (channel && channel !== 'weixin') {
      warn(`cannot auto-create a dsh-im target for channel "${channel}"; configure a target manually`)
      return null
    }
    try {
      await ctx.dshIm.createTarget(botId, {
        targetId,
        name: configuredTargetName,
        kind: 'user',
        route: { toUserId },
      })
    } catch (error) {
      warn(`could not create dsh-im target "${targetId}" for bot "${botId}"`, error)
      return null
    }
    return { botId, targetId }
  }

  function sessionHeadersOf(workspace) {
    if (!workspace) return []
    try {
      if (typeof workspace.getSessionHeaders === 'function') {
        return [...workspace.getSessionHeaders()]
      }
      if (Array.isArray(workspace.sessionIds)) {
        return workspace.sessionIds.map((id) => ({ id }))
      }
    } catch (error) {
      warn('could not read sessions from a workspace', error)
    }
    return []
  }

  function topLevelHeadersOf(workspace) {
    return sessionHeadersOf(workspace)
      .filter((header) => header && header.id && header.origin !== 'subagent'
        && !(typeof header.delegationDepth === 'number' && header.delegationDepth > 0))
      .sort((left, right) => (right.createdAt || 0) - (left.createdAt || 0))
  }

  async function findWechatBinding(workspace) {
    if (typeof ctx.dshIm.describeConversation !== 'function') return null
    for (const header of topLevelHeadersOf(workspace)) {
      let conversation = null
      try {
        conversation = await ctx.dshIm.describeConversation(header.id)
      } catch {
        continue
      }
      if (!isWechatPrivateConversation(conversation)) continue
      const botId = typeof conversation.botId === 'string' ? conversation.botId.trim() : ''
      const toUserId = wechatUserIdOf(conversation)
      if (!botId || !toUserId) continue
      return { workspace, header, botId, toUserId }
    }
    return null
  }

  async function detectBotWorkspace() {
    let workspaces
    try {
      const registry = getService(ctx, 'workspaceRegistry')
      if (!registry || typeof registry.list !== 'function') {
        warn('workspace registry is unavailable; configure botId/targetId manually')
        return null
      }
      workspaces = registry.list()
    } catch (error) {
      warn('could not list workspaces', error)
      return null
    }
    if (!Array.isArray(workspaces)) return null

    const candidates = []
    for (const workspace of workspaces) {
      if (!workspace || typeof workspace.path !== 'string') continue
      const binding = await findWechatBinding(workspace)
      if (!binding) continue
      if (configuredBotId && binding.botId !== configuredBotId) continue
      candidates.push(binding)
    }
    if (candidates.length === 0) return null

    candidates.sort((left, right) => (right.header.createdAt || 0) - (left.header.createdAt || 0))
    const chosen = candidates[0]
    const boundWorkspaces = new Set(candidates.map((candidate) => candidate.workspace.path))
    if (boundWorkspaces.size > 1) {
      warn(`multiple workspaces have bound WeChat private conversations; using "${chosen.workspace.path}". `
        + 'Set botId/targetId to pin the destination, or add other workspaces to excludeWorkspaces.')
    }
    return chosen
  }

  function excludeWorkspace(workspace) {
    if (!workspace || typeof workspace.path !== 'string') return
    try {
      const root = comparisonPath(workspace.path)
      if (!excludeRoots.includes(root)) excludeRoots.push(root)
    } catch (error) {
      warn('could not exclude the detected bot workspace', error)
    }
  }

  async function detectDestination() {
    const binding = await detectBotWorkspace()
    if (!binding) {
      warn('no workspace with a bound private WeChat conversation was found; '
        + 'send the bot a message once so it can be detected, or configure botId/targetId manually')
      return null
    }
    excludeWorkspace(binding.workspace)
    const resolved = await ensureTargetFor(binding.botId, configuredTargetId, binding.toUserId, 'weixin')
    if (resolved) {
      console.info(`[dsh-turn-notify] ready: workspace ${binding.workspace.path}; bot ${resolved.botId}; target ${resolved.targetId}`)
      return resolved
    }
    return null
  }

  async function resolveManualDestination() {
    const resolved = await ensureTargetFor(
      configuredBotId,
      configuredTargetId,
      configuredToUserId,
    )
    if (!resolved) return null
    console.info(`[dsh-turn-notify] configured bot: ${resolved.botId}; target: ${resolved.targetId}`)
    return resolved
  }

  function ensureDestination() {
    if (destination) return Promise.resolve(destination)
    if (destinationCheck) return destinationCheck
    destinationCheck = (async () => {
      if (configuredBotId) {
        const detected = await detectBotWorkspace()
        if (detected) {
          excludeWorkspace(detected.workspace)
          console.info(`[dsh-turn-notify] workspace: ${detected.workspace.path}`)
        }
        return resolveManualDestination()
      }
      return detectDestination()
    })()
      .then((resolved) => {
        if (resolved) destination = resolved
        return resolved
      })
      .catch((error) => {
        warn('could not resolve the notification destination', error)
        return null
      })
      .finally(() => {
        destinationCheck = null
      })
    return destinationCheck
  }

  async function summarizeReply(rawText) {
    if (disposed) return ''
    const original = typeof rawText === 'string' ? rawText : ''
    const direct = cleanMarkdown(original)
    if (!direct) return ''
    if (chars(direct).length <= maxChars) return direct
    const llm = getService(ctx, 'llm')
    if (!llm || typeof llm.stream !== 'function') {
      warn('summary model is unavailable; sending a short completion notice instead of truncating')
      return ''
    }
    let selection
    try {
      const modelService = getService(ctx, 'agentDefaultModel')
      if (modelService && typeof modelService.currentSelection === 'function') {
        selection = modelService.currentSelection()
      }
    } catch {
      selection = undefined
    }
    const provider = configuredSummaryProvider
      || (selection && typeof selection.provider === 'string' && selection.provider)
      || 'deepseek-account'
    const model = configuredSummaryModel
      || (selection && typeof selection.model === 'string' && selection.model)
      || 'deepseek-flash'
    const controller = new AbortController()
    activeSummaryControllers.add(controller)
    const timer = setTimeout(() => controller.abort(), SUMMARY_TIMEOUT_MS)
    let output = ''
    let finishKind = 'stop'
    try {
      for await (const chunk of llm.stream({
        provider,
        model,
        reasoningEffort: 'off',
        maxTokens: 256,
        temperature: 0.2,
        system: summarySystemPrompt(maxChars),
        messages: [{
          role: 'user',
          content: [{
            type: 'text',
            text: summaryRequestText(original, maxChars),
          }],
        }],
        signal: controller.signal,
      })) {
        if (!chunk) continue
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
          output += chunk.text
        } else if (chunk.type === 'finish') {
          finishKind = chunk.reason && typeof chunk.reason.kind === 'string' ? chunk.reason.kind : 'stop'
          if (finishKind === 'error' || finishKind === 'aborted') {
            const failure = chunk.reason && chunk.reason.failure
            throw new Error('summary model ' + finishKind + (failure && failure.message ? ': ' + failure.message : ''))
          }
        }
      }
    } catch (error) {
      if (disposed) return ''
      warn('summary model failed; sending a short completion notice instead of truncating', error)
      return ''
    } finally {
      clearTimeout(timer)
      activeSummaryControllers.delete(controller)
    }
    if (disposed) return ''
    if (finishKind === 'max-tokens') {
      warn('summary model hit its output limit before finishing; sending a short completion notice instead of truncating')
      return ''
    }
    if (finishKind !== 'stop') {
      warn(`summary model stopped with "${finishKind}"; sending a short completion notice instead of truncating`)
      return ''
    }
    let summary = cleanMarkdown(output)
    summary = summary.replace(/^(?:总结|摘要|完成|结果)\s*[:：]\s*/, '').trim()
    if (!summary) return ''
    if (/(?:…|\.{3,})/u.test(summary)) {
      warn('summary model used an ellipsis; sending a short completion notice instead of truncating')
      return ''
    }
    if (summary.includes('[中间内容略]') || summary.includes('中间内容略')) {
      warn('summary model reused the input clipping marker; sending a short completion notice instead of truncating')
      return ''
    }
    if (chars(summary).length > maxChars) {
      warn(`summary model returned ${chars(summary).length} characters (limit ${maxChars}); sending a short completion notice instead of truncating`)
      return ''
    }
    return summary
  }

  function readSessionObservation(session) {
    const projections = getService(ctx, 'sessionProjections')
    if (!projections || typeof projections.getProjections !== 'function') return null
    let snapshot
    try {
      snapshot = projections.getProjections(session, ['title', 'contextHealth', 'contextPressure', 'contextBreakdown'])
    } catch (error) {
      warn('could not read session projections for the notification', error)
      return null
    }
    const values = snapshot && snapshot.values && typeof snapshot.values === 'object' ? snapshot.values : null
    if (!values) return null
    const title = typeof values.title === 'string' ? collapseWhitespace(values.title) : ''
    const health = normalizeHealthCounts(values.contextHealth)
    let percent = null
    let highWater = null
    if (health) {
      percent = healthOccupancyPercent(values.contextPressure, values.contextBreakdown)
      const id = session && session.id !== undefined && session.id !== null ? String(session.id) : ''
      const previous = id ? healthHighWater.get(id) : null
      highWater = updateHealthHighWater(previous, health.completedCompactions, percent)
      if (id) healthHighWater.set(id, highWater)
    }
    return { title, health, percent, highWater }
  }

  function observeHealth(session) {
    void readSessionObservation(session)
  }

  function sessionLabelFor(session, observation) {
    const title = observation && observation.title ? observation.title : ''
    if (title) return title
    const header = session && session.header && typeof session.header === 'object' ? session.header : null
    if (header && typeof header.title === 'string' && collapseWhitespace(header.title)) {
      return collapseWhitespace(header.title)
    }
    const cwd = header && typeof header.cwd === 'string' ? header.cwd : ''
    if (cwd) {
      const base = path.basename(cwd.replace(/[\\/]+$/, ''))
      if (base) return base
    }
    const id = session && session.id !== undefined && session.id !== null ? String(session.id) : ''
    return id ? id.slice(0, 12) : '未知'
  }

  async function handleEvent(session, event) {
    if (!session || !event || typeof event.type !== 'string') return
    if (event.type === 'assistant/message') {
      if (!isEligibleSession(session, excludeRoots)) return
      const turn = event.data ? event.data.turn : undefined
      const text = assistantTextOf(event.data ? event.data.message : undefined)
      lastAssistant.set(session.id, { turn, text })
      observeHealth(session)
      return
    }
    if (event.type !== 'turn/end') {
      if (HEALTH_PASSIVE_EVENTS.has(event.type) && isEligibleSession(session, excludeRoots)) observeHealth(session)
      return
    }

    if (!isEligibleSession(session, excludeRoots)) {
      lastAssistant.delete(session.id)
      return
    }
    const turn = event.data ? event.data.turn : undefined
    const reason = event.data ? event.data.reason : undefined
    const kind = reason && typeof reason.kind === 'string' ? reason.kind : ''
    let summary = ''
    if (kind === 'completed') {
      const cached = lastAssistant.get(session.id)
      if (cached && cached.turn === turn) summary = cached.text
    }
    lastAssistant.delete(session.id)

    if (disposed) return
    let idleMilliseconds
    try {
      idleMilliseconds = await getIdleMilliseconds()
    } catch (error) {
      warn('could not read Windows idle time; notification skipped', error)
      return
    }
    if (disposed || idleMilliseconds < idleThresholdMs()) return

    const target = await ensureDestination()
    if (!target || disposed) return
    // The bot workspace may finish resolving after this event started. Its own
    // replies must not trigger a notification, so check the now-known exclusions
    // again before sending.
    if (!isEligibleSession(session, excludeRoots)) return

    const observation = readSessionObservation(session)
    const label = sessionLabelFor(session, observation)
    let noticeSummary = summary
    let healthBadge = ''
    if (kind === 'completed') {
      healthBadge = observation && observation.health
        ? formatHealthBadge(healthSnapshotFor(observation.health, observation.percent, observation.highWater))
        : ''
      noticeSummary = await summarizeReply(summary)
      if (disposed) return
    }

    const text = buildTurnMessage(kind, reason, noticeSummary, maxChars, label, healthBadge)
    try {
      const result = await ctx.dshIm.send(target.botId, target.targetId, text, { format: 'plain' })
      if (result && result.sent !== true) {
        warn(`dsh-im did not report success for target "${target.targetId}"`)
      }
    } catch (error) {
      if (error && error.code === 'unknown-target') destination = null
      warn(`failed to send a notification to target "${target.targetId}"`, error)
    }
  }

  const onSessionEvent = (session, event) => {
    if (disposed) return
    handleEvent(session, event).catch((error) => {
      warn('failed to handle a session event', error)
    })
  }

  const onSessionDisposed = (session) => {
    if (disposed) return
    if (session && session.id !== undefined && session.id !== null) {
      lastAssistant.delete(session.id)
    }
  }

  ctx.effect(() => {
    const offEvent = ctx.on('session/event', onSessionEvent, { global: true })
    const offDisposed = ctx.on('session/disposed', onSessionDisposed, { global: true })
    return () => {
      disposed = true
      for (const controller of activeSummaryControllers) controller.abort()
      activeSummaryControllers.clear()
      lastAssistant.clear()
      healthHighWater.clear()
      if (typeof offEvent === 'function') offEvent()
      if (typeof offDisposed === 'function') offDisposed()
    }
  }, 'dsh-turn-notify: session listener')

  void ensureDestination()
}
