/**
 * Formatting helpers for the config-sync UI. Everything here is presentation
 * only: no filesystem, network, or DSH calls.
 */
import { isDeepStrictEqual } from 'node:util'

export const NOTIFICATION_FIELDS = [
  { key: 'notifications', label: '桌面通知' },
  { key: 'turnCompleted', label: '对话完成提醒' },
  { key: 'turnFailed', label: '对话失败提醒' },
  { key: 'jobCompleted', label: '后台任务完成提醒' },
  { key: 'jobFailed', label: '后台任务失败提醒' },
  { key: 'scheduleCompleted', label: '定时任务完成提醒' },
  { key: 'scheduleFailed', label: '定时任务失败提醒' },
]

export const REASONING_LABELS = {
  minimal: '最低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '极高',
}

export const TRANSCRIPT_LABELS = {
  compact: '简洁',
  standard: '标准',
  detailed: '详细',
  verbose: '完全展开',
}

export const PERFORMANCE_LABELS = {
  compact: '简洁',
  detailed: '详细',
}

export const AGENT_LIVE_THEME_LABELS = {
  naruto: '火影',
  owl: '猫头鹰',
  rabbit: '兔子',
}

export const LOCALE_LABELS = {
  zh: '中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  pt: 'Português',
  ru: 'Русский',
}

export const DESKTOP_THEME_LABELS = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
}

const KNOWN_INDEX_LABELS = {
  'https://cdn.jsdelivr.net/gh/realguan/dsh-plugin-market@dist/dsh-index.json': 'DSH 社区插件市场',
  'git+https://github.com/BoffeeH/dsh-plugins.git': 'BoffeeH 插件索引',
  'https://github.com/BoffeeH/dsh-plugins': 'BoffeeH 插件索引',
}

export function deepEqual(left, right) {
  return isDeepStrictEqual(left, right)
}

export function formatBool(value) {
  if (value === true) return '开启'
  if (value === false) return '关闭'
  return '未设置'
}

export function formatModel(selection) {
  if (!selection || typeof selection !== 'object' || typeof selection.model !== 'string' || selection.model === '') {
    return '未设置'
  }
  if (selection.provider === 'deepseek-account' || !selection.provider) return selection.model
  return `${selection.provider} / ${selection.model}`
}

export function formatModels(list) {
  if (!Array.isArray(list) || list.length === 0) return '未设置'
  return list.map(formatModel).join('、')
}

export function formatReasoning(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return REASONING_LABELS[value] ?? String(value)
}

export function formatTranscript(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return TRANSCRIPT_LABELS[value] ?? String(value)
}

export function formatPerformance(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return PERFORMANCE_LABELS[value] ?? String(value)
}

export function formatLocale(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return LOCALE_LABELS[value] ?? String(value)
}

export function formatDesktopTheme(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return DESKTOP_THEME_LABELS[value] ?? String(value)
}

export function formatAgentLiveTheme(value) {
  if (value === undefined || value === null || value === '') return '未设置'
  return AGENT_LIVE_THEME_LABELS[value] ?? String(value)
}

export function formatSeconds(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '未设置'
  if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} 分钟`
  return `${seconds} 秒`
}

export function formatMilliseconds(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '未设置'
  if (ms >= 60000 && ms % 60000 === 0) return `${ms / 60000} 分钟`
  if (ms >= 1000) return `${Number((ms / 1000).toFixed(1))} 秒`
  return `${ms} 毫秒`
}

export function formatPercent(ratio) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '未设置'
  return `${Math.round(ratio * 100)}%`
}

export function formatMaxChars(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '未设置'
  return `${value} 字`
}

export function formatTargetLength(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '未设置'
  return `${value} 字`
}

export function formatContentSummary(text) {
  if (typeof text !== 'string' || !text.trim()) return '未设置'
  const lines = text.trim().split(/\r?\n/).length
  return `有内容（${lines} 行，${text.trim().length} 字）`
}

export function formatIndexes(indexes) {
  if (!Array.isArray(indexes)) return '未设置'
  if (indexes.length === 0) return '未设置'
  return indexes.map((url) => KNOWN_INDEX_LABELS[url] ?? String(url)).join('、')
}

/**
 * A short, human-readable summary of the whale widget appearance/sound file.
 * The detailed custom bubble sequence and event sound settings are compared as
 * a whole and shown by their own group rows.
 */
export function summarizeWhaleSize(size) {
  if (!size || typeof size !== 'object') return '未设置'
  const parts = []
  if (typeof size.scale === 'number') parts.push(`缩放 ${formatPercent(size.scale)}`)
  if (typeof size.sound === 'boolean') parts.push(`音效${size.sound ? '开' : '关'}`)
  if (typeof size.bubbleOn === 'boolean') parts.push(`气泡${size.bubbleOn ? '开' : '关'}`)
  if (typeof size.turnCostOn === 'boolean') parts.push(`每轮消耗提示${size.turnCostOn ? '开' : '关'}`)
  if (typeof size.menuBtnHide === 'boolean') parts.push(`隐藏菜单按钮${size.menuBtnHide ? '开' : '关'}`)
  return parts.join('，') || '已设置'
}

export function summarizeWhaleBubble(bubble) {
  if (!bubble || typeof bubble !== 'object') return '未设置'
  const count = Array.isArray(bubble.items) ? bubble.items.length : 0
  return count > 0 ? `自定义气泡 ${count} 组` : '自定义气泡'
}

export function summarizeWhaleUsage(usage) {
  if (!usage || typeof usage !== 'object') return '未设置'
  const parts = []
  if (usage.taskEnd && typeof usage.taskEnd.on === 'boolean') {
    parts.push(`任务结束音${usage.taskEnd.on ? '开' : '关'}`)
  }
  if (usage.subagent && typeof usage.subagent.mute === 'boolean') {
    parts.push(`子代理静音${usage.subagent.mute ? '开' : '关'}`)
  }
  if (usage.wait && typeof usage.wait.charClose === 'boolean') {
    parts.push(`等待提示${usage.wait.charClose ? '开' : '关'}`)
  }
  return parts.join('，') || '已设置'
}

export function humanError(error) {
  if (error && typeof error === 'object' && typeof error.userMessage === 'string' && error.userMessage.trim()) {
    return error.userMessage.trim()
  }
  const message = error instanceof Error ? error.message : String(error ?? '')
  const trimmed = message.trim()
  if (!trimmed) return '操作失败，请重试。'
  return trimmed.length > 240 ? `${trimmed.slice(0, 240)}…` : trimmed
}
