/**
 * @local/dsh-agent-live — Host half.
 *
 * Tracks the agent tree of a conversation, folds a small factual metrics cache
 * per session, asks a cheap model once per task for a plain-language caption,
 * and serves the snapshot to the right-sidebar Client tab over a same-origin
 * read-only route.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Schema from '@deepseek-ai/schemastery'

export const inject = ['webServer', 'agents', 'sessions', 'subagents', 'sessionPersistence']

const ROUTE_PATH = '/dsh-agent-live/state'
const AVATAR_ROUTE_PATH = '/dsh-agent-live/avatar'
const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))
const AVATAR_DIR = path.join(PLUGIN_DIR, 'assets', 'avatars')
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const SUMMARY_FILE = path.join(DSH_HOME, '.dsh-agent-live.summaries.json')
const SUMMARY_RETRY_MS = 60_000
const SUMMARY_INPUT_LIMIT = 6000
const SUMMARY_MAX_CONCURRENCY = 2
const DESCENDANT_CACHE_MS = 2000
const SUMMARY_STYLE_VERSION = 13
// Version of the on-disk mapping cache. v5 records every visible subagent
// mapping (explicit, sticky, priority and overflow); any other version is
// migrated on load (summaries kept, old character mappings dropped).
export const CACHE_VERSION = 5
const TITLE_RETRY_LIMIT = 24
const MAIN_TITLE_SOFT_LIMIT = 18
const RECENT_TOOL_LIMIT = 20
const TOOL_RESULT_TEXT_LIMIT = 5000
const COORDINATION_TOOL_NAMES = new Set([
  'team_task_create', 'team_task_update', 'team_task_get', 'team_task_list',
  'send_message', 'list_agents', 'wait_agent', 'subagent', 'subagent_fork', 'workflow',
  'skill', 'todo_write', 'ask_user_question', 'plugin_manager', 'list_subagent_models',
])
const MAIN_CHARACTER_ID = 'naruto'
// Responsibility groups are display/ordering metadata for the panel only and
// are never sent to any agent. With delegation depth 1 every subagent is still
// spawned directly by the main agent; a group is not a parent-child tree.
const RESPONSIBILITY_GROUPS = [
  { id: 'shikamaru', name: '鹿丸组', role: '规划与架构' },
  { id: 'minato', name: '水门组', role: '实现与研发' },
  { id: 'sasuke', name: '佐助组', role: '修复与安全' },
  { id: 'kakashi', name: '卡卡西组', role: '验收与质量' },
]
const GROUP_BY_ID = new Map(RESPONSIBILITY_GROUPS.map((group, index) => [group.id, { ...group, order: index }]))
const CHARACTER_SEEDS = [
  { id: 'naruto', name: '鸣人', avatar: 'naruto', tier: 'main' },
  // 鹿丸组 · 规划与架构
  { id: 'shikamaru', name: '鹿丸', avatar: 'shikamaru', tier: 'core', group: 'shikamaru' },
  { id: 'madara', name: '斑', avatar: 'madara', tier: 'secondary', group: 'shikamaru' },
  { id: 'hashirama', name: '柱间', avatar: 'hashirama', tier: 'secondary', group: 'shikamaru' },
  { id: 'tobirama', name: '扉间', avatar: 'tobirama', tier: 'secondary', group: 'shikamaru' },
  // 水门组 · 实现与研发
  { id: 'minato', name: '水门', avatar: 'minato', tier: 'core', group: 'minato' },
  { id: 'obito', name: '带土', avatar: 'obito', tier: 'secondary', group: 'minato' },
  { id: 'orochimaru', name: '大蛇丸', avatar: 'orochimaru', tier: 'secondary', group: 'minato' },
  { id: 'jiraiya', name: '自来也', avatar: 'jiraiya', tier: 'secondary', group: 'minato' },
  // 佐助组 · 修复与安全
  { id: 'sasuke', name: '佐助', avatar: 'sasuke', tier: 'core', group: 'sasuke' },
  { id: 'itachi', name: '鼬', avatar: 'itachi', tier: 'secondary', group: 'sasuke' },
  { id: 'sakura', name: '小樱', avatar: 'sakura', tier: 'secondary', group: 'sasuke' },
  { id: 'tsunade', name: '纲手', avatar: 'tsunade', tier: 'secondary', group: 'sasuke' },
  // 卡卡西组 · 验收与质量
  { id: 'kakashi', name: '卡卡西', avatar: 'kakashi', tier: 'core', group: 'kakashi' },
  { id: 'guy', name: '凯', avatar: 'guy', tier: 'secondary', group: 'kakashi' },
  { id: 'pain', name: '佩恩', avatar: 'pain', tier: 'secondary', group: 'kakashi' },
  { id: 'hinata', name: '雏田', avatar: 'hinata', tier: 'secondary', group: 'kakashi' },
]
const CHARACTERS = CHARACTER_SEEDS.map((seed) => {
  const group = seed.group ? GROUP_BY_ID.get(seed.group) : null
  return {
    ...seed,
    tier: seed.tier || 'secondary',
    group: group ? group.id : '',
    groupName: group ? group.name : '',
    groupRole: group ? group.role : '',
  }
})
const CHARACTER_BY_ID = new Map(CHARACTERS.map((character) => [character.id, character]))
const CHARACTER_BY_NAME = new Map(CHARACTERS.map((character) => [character.name, character]))
// Creation-order priority for ordinary subagents (no explicit role id, current
// fire name or old alias): the four core display slots first, then the twelve
// secondary slots in roster order. Each slot is used once before overflow; the
// four core characters never repeat, overflow only reuses secondary slots.
export const PRIORITY_CHARACTER_IDS = [
  'shikamaru', 'minato', 'sasuke', 'kakashi',
  'madara', 'hashirama', 'tobirama', 'obito', 'orochimaru', 'jiraiya',
  'itachi', 'sakura', 'tsunade', 'guy', 'pain', 'hinata',
]
const CORE_CHARACTER_IDS = new Set(['shikamaru', 'minato', 'sasuke', 'kakashi'])
const SECONDARY_CHARACTER_IDS = PRIORITY_CHARACTER_IDS.filter((id) => !CORE_CHARACTER_IDS.has(id))
const DEFAULT_THEME_ID = 'naruto'
// The agent-live layer is display-only: it maps each agent to a display name
// and avatar, never injects instructions or role settings into an agent, and
// never renames the backend agent. Themes only change display names and avatar
// images: role ids, tiers, groups, aliases, hidden legacy cards and ordering
// are theme-independent. Avatar id = theme.avatarPrefix + roleId (fire uses the
// character's own avatar id, which is the role id today): owl-<roleId>,
// rabbit-<roleId>.
const THEMES = [
  {
    id: 'naruto',
    label: '火影',
    avatarPrefix: '',
    names: {
      naruto: '鸣人', shikamaru: '鹿丸', minato: '水门', sasuke: '佐助', kakashi: '卡卡西',
      madara: '斑', hashirama: '柱间', tobirama: '扉间', obito: '带土', orochimaru: '大蛇丸',
      jiraiya: '自来也', itachi: '鼬', sakura: '小樱', tsunade: '纲手', guy: '凯', pain: '佩恩', hinata: '雏田',
    },
  },
  {
    id: 'owl',
    label: '猫头鹰',
    avatarPrefix: 'owl-',
    names: {
      naruto: '雕鸮', shikamaru: '雪鸮', minato: '乌林鸮', sasuke: '褐渔鸮', kakashi: '横斑林鸮',
      madara: '眼镜鸮', hashirama: '灰林鸮', tobirama: '仓鸮', obito: '短耳鸮', orochimaru: '长耳鸮',
      jiraiya: '猛鸮', itachi: '穴鸮', sakura: '斑头鸺鹠', tsunade: '纵纹腹小鸮', guy: '鬼鸮', pain: '领角鸮', hinata: '花头鸺鹠',
    },
  },
  {
    id: 'rabbit',
    label: '兔子',
    avatarPrefix: 'rabbit-',
    names: {
      naruto: '垂耳兔', shikamaru: '侏儒兔', minato: '荷兰兔', sasuke: '安哥拉兔', kakashi: '狮子兔',
      madara: '迷你垂耳兔', hashirama: '雷克斯兔', tobirama: '海棠兔', obito: '喜马拉雅兔', orochimaru: '新西兰白兔',
      jiraiya: '加利福尼亚兔', itachi: '比利时兔', sakura: '银狐兔', tsunade: '英国斑点兔', guy: '法系垂耳兔', pain: '巨型花明兔', hinata: '波兰兔',
    },
  },
]
const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]))
const THEME_IDS = THEMES.map((theme) => theme.id)

export const Config = Schema.object({
  theme: Schema.union([...THEME_IDS]).default(DEFAULT_THEME_ID).volatile(),
})

function normalizeThemeId(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return THEME_BY_ID.has(id) ? id : DEFAULT_THEME_ID
}

function themeNameFor(themeId, character) {
  const theme = THEME_BY_ID.get(normalizeThemeId(themeId))
  if (theme && theme.names && character && typeof theme.names[character.id] === 'string' && theme.names[character.id]) {
    return theme.names[character.id]
  }
  return character && typeof character.name === 'string' ? character.name : ''
}

function themeAvatarIdFor(themeId, character) {
  if (!character || !character.id) return ''
  const theme = THEME_BY_ID.get(normalizeThemeId(themeId))
  if (!theme || theme.id === DEFAULT_THEME_ID) {
    return typeof character.avatar === 'string' && character.avatar ? character.avatar : character.id
  }
  return theme.avatarPrefix + character.id
}

// Whitelist for the read-only avatar route: fire avatars plus owl-<roleId> and
// rabbit-<roleId> for every role. Anything else is a 404.
const ALLOWED_AVATAR_IDS = new Set()
for (const theme of THEMES) {
  for (const character of CHARACTERS) {
    const avatarId = themeAvatarIdFor(theme.id, character)
    if (avatarId) ALLOWED_AVATAR_IDS.add(avatarId)
  }
}
const LEGACY_CHARACTER_ALIASES = {
  // Old test / collaboration agent names (kept so historical cards stay mapped).
  'math-a': 'orochimaru',
  'math-b': 'sasuke',
  'plugin-check': 'kakashi',
  'card-designer': 'sakura',
  'naruto-strategist': 'shikamaru',
  'avatar-scout': 'jiraiya',
  'work-scout': 'tsunade',
  'thumb-designer': 'obito',
  'roster-rework': 'itachi',
  'boruto-assets': 'hinata',
  // Old subagent display names that predate the current roster.
  'naruto': 'minato',
  '鸣人': 'minato',
  'boruto': 'minato',
  '博人': 'minato',
  '佐助': 'sasuke',
  '水门': 'minato',
  '四代目火影': 'minato',
  '佩恩': 'pain',
  // Full / alternate character names (only used when the exact id or display
  // name above did not match; never shadow the main agent).
  '旗木卡卡西': 'kakashi',
  '奈良鹿丸': 'shikamaru',
  '千手柱间': 'hashirama',
  '宇智波斑': 'madara',
  '宇智波带土': 'obito',
  '宇智波鼬': 'itachi',
  '春野樱': 'sakura',
  '日向雏田': 'hinata',
  '波风水门': 'minato',
  '宇智波佐助': 'sasuke',
  '天道佩恩': 'pain',
  '迈特凯': 'guy',
  '迈特·凯': 'guy',
  '凯': 'guy',
  '死门凯': 'guy',
  '千手扉间': 'tobirama',
  '扉间': 'tobirama',
  '二代火影': 'tobirama',
  '二代目火影': 'tobirama',
}

// Old test / strategy cards that would otherwise occupy priority slots
// (math-b -> sasuke, plugin-check -> kakashi, naruto-strategist -> shikamaru)
// are hidden from the panel. math-a (old 1+1 -> orochimaru) and the other old
// collaboration cards remain visible and grouped. Matching is by catalog name
// and path basename only, so fresh explicitly named agents are never hidden.
const HIDDEN_LEGACY_CARD_NAMES = new Set(['math-b', 'plugin-check', 'naruto-strategist'])

function isHiddenLegacyCard(entry) {
  if (!entry || typeof entry !== 'object') return false
  const candidates = []
  if (typeof entry.name === 'string' && entry.name.trim()) candidates.push(entry.name.trim())
  if (typeof entry.path === 'string' && entry.path.trim()) {
    const segments = entry.path.split('/').filter(Boolean)
    if (segments.length > 0) candidates.push(segments[segments.length - 1].trim())
  }
  if (candidates.length === 0 && typeof entry.label === 'string' && entry.label.trim()) {
    // Only the exact old test labels are safe to match when a catalog row has
    // neither a name nor a path; never match a fresh core's own task label.
    const label = entry.label.trim()
    return label === '测试子代理 2+2' || label === '插件验收子代理' || label === '火影角色名册与派活规则'
  }
  return candidates.some((candidate) => HIDDEN_LEGACY_CARD_NAMES.has(candidate))
}

const SUMMARY_SYSTEM_PROMPT = [
  '你给“智能体直播”的卡片写一行直播标题，让一个十几岁的孩子一眼看懂它要做什么。',
  '像短视频标题一样：用最简单的大白话，短、生动；越短越好，但要说完整的一句话；尽量不超过 18 个字。',
  '一条标题只说一件事，像一个动作或一个小目标；尽量用“做、找、换、改、算、查、等、给”这样的动作开头，像跟朋友说自己在干嘛。',
  '句子要通顺自然，不要把词写残或生造缩写；比如写“等三秒后回复完成”，不要写“等三秒后回完成”。',
  '只写它要做的事，不要直接写答案或结果；不要写工具、命令、步骤、等待时间、过程、评价，也不要写“用一句话/用中文/只回复/先…再…”这类格式或步骤要求，以及“记录来源、整理素材、验收、实现、配置、部署、调用、流程、样式、方案”这类过程词或术语。',
  '任务有多项要求时，只挑最核心、最好懂的一两件事，用一句话写完；不要列清单，不要用省略号截断。',
  '反例：不要写“准备火影角色头像素材并记录来源”“给代理卡片设计直播窗口样式”“用一句话说出 2+2 等于几并说明是加法”；要写“给火影角色找头像”“把卡片做成直播窗口”“算出 2+2 等于几”“等三秒后回复完成”。',
  '不要用“被要求”“这个智能体”“今天只干一件事”开头，也不要口号、客套或解释。',
  '不要补充任务里没有的信息；英文任务请翻成中文。',
  '只输出这一行标题，不要 Markdown、不要 JSON、不要解释。',
].join('\n')

const MAIN_TITLE_SYSTEM_PROMPT = [
  '你给“智能体直播”的主卡片写一行直播标题，让一个十几岁的孩子一眼看懂这个主代理现在在忙什么。',
  '像短视频标题一样：用最简单的大白话，短、生动；越短越好，但要说完整的一句话；尽量不超过 18 个字。',
  '句子要通顺自然，不要把词写残或生造缩写。',
  '这是整个对话的主标题：概括主要目标或共同主题，不要只挑其中一个子任务，也不要把所有要求逐条罗列；能把几件事揉成一句人话最好。',
  '输入是最近两轮用户请求；请把它们看作同一个任务的上下文，概括共同主题，不要只取最新的一个子问题。',
  '只写一个主题，只写一个短句；不要用逗号分成两个并列分句，也不要用对仗或口号。',
  '用户可能举例说某个子代理在做什么（例如找头像、改标题）；那只是说明标题风格或当前细节，不要把它当成主任务。',
  '不要写进度汇报：不要出现“已经…了”“正在…”“忙着…”“…好了”这类说法，也不要描述此刻正在做的那一步；它应该像一场直播的主题，能在一段时间里代表这场直播。',
  '只写它要做的事；不要写工具、命令、步骤、等待时间、过程、结果或评价，也不要写“记录来源、整理素材、验收、实现、配置、部署、调用、流程”这类过程或术语。',
  '反例：不要只写其中一个子任务（如只写头像或只写标题），不要写“火影头像画好了，正忙着改直播标题”（进度汇报），也不要写“准备头像素材并记录来源”。',
  '示例（就写这种短句）：“把智能体直播改成火影主题”“给智能体直播换火影新造型”“把直播卡片做成火影直播”。',
  '不要用“被要求”“这个智能体”“今天只干一件事”开头，也不要口号、客套或解释；只输出这一行标题，不要 Markdown、不要 JSON、不要省略号。',
].join('\n')

function now() {
  return Date.now()
}

function errorMessage(err) {
  if (err && typeof err === 'object' && 'message' in err) return String(err.message)
  return String(err)
}

function textOfContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let out = ''
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') out += block.text
  }
  return out
}

function isLoopbackHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  if (!h) return false
  if (h === 'localhost' || h.endsWith('.localhost')) return true
  if (h === '::1') return true
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)
  return !!m && m[1] === '127'
    && Number(m[2]) <= 255 && Number(m[3]) <= 255 && Number(m[4]) <= 255
}

function phaseKeyFor(name, argsRaw) {
  const n = String(name || '').toLowerCase()
  const a = String(argsRaw || '').toLowerCase()
  if (/(web_search|web_fetch|websearch|search_engine|fetch_url|browse)/.test(n)) return 'web'
  if (/(grep|glob|search_files|fs_search|find_files)/.test(n)) {
    if (/(bug|error|exception|fail|stack|trace|日志|报错|错误)/.test(a)) return 'debug'
    return 'searchfile'
  }
  if (/(read_image|view_image|open_image)/.test(n)) return 'image'
  if (/(^|_)(read|read_file|list_dir|list_files)(_|$)/.test(n)) {
    if (/(bug|error|exception|fail|stack|trace|日志|报错|错误)/.test(a)) return 'debug'
    return 'read'
  }
  if (/(todo|plan)/.test(n)) return 'plan'
  if (/(apply_patch|write|edit|str_replace|patch|multi_edit)/.test(n)) {
    if (/(bug|error|fix|修复|修正)/.test(a)) return 'fix'
    return 'code'
  }
  if (/(pwsh|bash|shell|terminal|run_code|exec|command)/.test(n)) {
    if (/(test|pytest|vitest|jest|verify|check|lint|build|验收|验证)/.test(a)) return 'verify'
    return 'command'
  }
  if (/(wait_agent|send_message|subagent|agent|team_task|workflow|spawn)/.test(n)) return 'delegate'
  return 'other'
}

function parseSummaryText(raw) {
  let clean = String(raw || '').trim()
  clean = clean.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '').trim()
  if (clean.length >= 2) {
    const first = clean[0]
    const last = clean[clean.length - 1]
    const close = first === '“' ? '”' : first === '‘' ? '’' : first
    if ((first === '"' || first === "'" || first === '“' || first === '‘') && last === close) {
      clean = clean.slice(1, -1).trim()
    }
  }
  clean = clean.replace(/^(总结|任务|介绍)\s*[:：]\s*/, '')
  clean = clean.replace(/^(直播标题|标题)\s*[:：]\s*/, '')
  clean = clean.replace(/\s+/g, ' ').trim()
  return clean
}

function compactToolArgs(raw) {
  try {
    const parsed = JSON.parse(typeof raw === 'string' ? raw : '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { raw: String(raw || '').slice(0, 12000) }
    }
    const copy = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        const limit = key === 'input' || key === 'content' || key === 'new_string' || key === 'old_string'
          ? 12000
          : 4000
        copy[key] = value.slice(0, limit)
      } else if (Array.isArray(value)) {
        copy[key] = value.slice(0, 8)
      } else if (value && typeof value === 'object') {
        copy[key] = value
      } else {
        copy[key] = value
      }
    }
    return copy
  } catch (err) {
    return { raw: String(raw || '').slice(0, 12000) }
  }
}

function clipPreviewText(value, max = 120) {
  const text = String(value == null ? '' : value)
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  return text.slice(0, Math.max(1, max - 1)) + '…'
}

function resultLines(text, maxLines = 4, maxLength = 120) {
  let content = String(text || '')
  const wrapped = /<content>([\s\S]*?)<\/content>/i.exec(content)
  if (wrapped) content = wrapped[1]
  else content = content.replace(/<path>[\s\S]*?<\/path>/gi, '').replace(/<type>[\s\S]*?<\/type>/gi, '')
  const lines = content.split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+:\s?/, ''))
    .map((line) => clipPreviewText(line, maxLength))
    .filter(Boolean)
  return lines.slice(0, maxLines)
}

function plainResultLines(text, maxLines = 4, maxLength = 120) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => clipPreviewText(line, maxLength))
    .filter(Boolean)
    .slice(0, maxLines)
}

function codeKindForPath(filePath) {
  const extension = path.extname(String(filePath || '')).toLowerCase()
  if ([
    '.md', '.txt', '.rst', '.log', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    '.pdf', '.csv', '.tsv', '.rtf', '.odt', '.ods', '.odp',
  ].includes(extension)) return 'doc'
  if ([
    '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg', '.bmp', '.ico',
  ].includes(extension)) return 'image'
  return 'code'
}

const INTERNAL_WORK_NAME = /(?:^|[-_.])(?:test|tests|spec|debug|preview|scratch|tmp|temp|inspect)(?:[-_.]|$)/i

function isInternalWorkName(value) {
  const name = path.basename(String(value || ''))
  return !!name && INTERNAL_WORK_NAME.test(name)
}

const SENSITIVE_WORK_PATTERN = /(?:^|[\\/])\.dsh(?:[\\/]|$)|AppData|(?:^|[\\/])Temp(?:[\\/]|$)|summaries\.json|credentials|session\.v4\.jsonl|^[A-Za-z]:[\\/]Users[\\/][^\\/]+/i

function isSensitiveWorkText(value) {
  return SENSITIVE_WORK_PATTERN.test(String(value || ''))
}

function looksNoisyTerminal(text) {
  const raw = String(text || '').trim()
  if (!raw) return false
  if (raw.length > 6000) return true
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return false
  if (lines.filter((line) => line.length > 180).length >= 2) return true
  if (/(np\.int64|__webpack|webpackJsonp|minified|function\s*\([^)]*\)\s*\{)/.test(raw) && raw.length > 600) return true
  if (raw.length / lines.length > 220 && lines.length < 6) return true
  return false
}

// Pure cache parser (test seam). Summaries are always kept. Character mappings
// are only trusted when the cache is already CACHE_VERSION (v5); v4 and older
// caches stored hash-fallback secondary mappings only and are ignored so the
// current deterministic mapping can be recomputed. `needsMigration` tells the
// loader to immediately persist a v5 skeleton.
export function parseSummaryCache(parsed) {
  const summaries = new Map()
  const characters = new Map()
  const isObject = !!parsed && typeof parsed === 'object' && !Array.isArray(parsed)
  const version = isObject ? parsed.version : undefined
  let legacyCharacters = false
  if (isObject && parsed.summaries && typeof parsed.summaries === 'object' && !Array.isArray(parsed.summaries)) {
    for (const [id, entry] of Object.entries(parsed.summaries)) {
      if (entry && typeof entry.text === 'string' && entry.text.trim()) {
        summaries.set(id, {
          text: entry.text,
          key: typeof entry.key === 'string' ? entry.key : '',
          styleVersion: typeof entry.styleVersion === 'number' ? entry.styleVersion : 1,
          provider: typeof entry.provider === 'string' ? entry.provider : '',
          model: typeof entry.model === 'string' ? entry.model : '',
          createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : now(),
        })
      }
    }
  }
  const rawCharacters = isObject ? parsed.characters : undefined
  if (rawCharacters && typeof rawCharacters === 'object' && !Array.isArray(rawCharacters)) {
    if (version === CACHE_VERSION) {
      for (const [agentId, characterId] of Object.entries(rawCharacters)) {
        if (typeof characterId === 'string'
          && characterId !== MAIN_CHARACTER_ID
          && CHARACTER_BY_ID.has(characterId)) {
          characters.set(agentId, characterId)
        }
      }
    } else {
      legacyCharacters = true
    }
  }
  const needsMigration = isObject && version !== CACHE_VERSION
  return { summaries, characters, legacyCharacters, needsMigration, version }
}

// Explicit matching is a backwards-compatibility display layer for old sessions:
// role ids, current fire display names and the legacy test/alternate-name
// aliases still win over creation-order slots. Theme display names are never
// matched (a subagent named e.g. 雪鸮 is an ordinary agent), and the main
// character (naruto/鸣人) is never assigned to a subagent: those aliases map to
// minato instead. Matching never renames or re-prompts the backend agent.
function characterMatchForValue(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  const mainName = CHARACTERS[0] && CHARACTERS[0].name ? CHARACTERS[0].name : ''
  if (text === MAIN_CHARACTER_ID || (mainName && text === mainName) || text === '七代目鸣人') {
    const alias = LEGACY_CHARACTER_ALIASES[text]
    if (alias && alias !== MAIN_CHARACTER_ID && CHARACTER_BY_ID.has(alias)) {
      return { id: alias, exact: false }
    }
    return null
  }
  if (CHARACTER_BY_ID.has(text)) return { id: text, exact: true }
  const named = CHARACTER_BY_NAME.get(text)
  if (named && named.id !== MAIN_CHARACTER_ID) return { id: named.id, exact: true }
  const alias = LEGACY_CHARACTER_ALIASES[text]
  if (alias && alias !== MAIN_CHARACTER_ID && CHARACTER_BY_ID.has(alias)) {
    return { id: alias, exact: false }
  }
  return null
}

function explicitCharacterMatchFor(entry) {
  if (!entry) return null
  const candidates = []
  if (typeof entry.name === 'string') candidates.push(entry.name)
  if (typeof entry.path === 'string' && entry.path) {
    const segments = entry.path.split('/').filter(Boolean)
    if (segments.length > 0) candidates.push(segments[segments.length - 1])
  }
  if (typeof entry.label === 'string') candidates.push(entry.label)
  let aliasMatch = null
  for (const candidate of candidates) {
    const match = characterMatchForValue(candidate)
    if (!match) continue
    if (match.exact) return match
    if (!aliasMatch) aliasMatch = match
  }
  return aliasMatch
}

// Pure mapping planner (test seam). `children` is the visible direct-subagent
// list in catalog/creation order (hidden legacy cards already filtered out);
// `stored` is the trusted v5 agentId -> characterId map. Everything here is
// display-only.
//
// Precedence: explicit exact role id/name > explicit legacy alias > v5 sticky
// mapping > creation-order priority. A losing explicit match only enters the
// secondary pool. Overflow (>16) reuses the least-used secondary character, so
// the four core characters never repeat. Returns the character id per child
// plus the next persisted map (historical entries are kept, every visible
// child is recorded, including explicit matches).
export function planCharacterAssignments(children, stored) {
  const list = Array.isArray(children) ? children : []
  const storedMap = stored instanceof Map
    ? stored
    : new Map(stored && typeof stored === 'object' ? Object.entries(stored) : [])
  const n = list.length
  const matches = list.map((child) => explicitCharacterMatchFor(child))
  const assigned = new Array(n).fill('')
  const reasons = new Array(n).fill('')
  const used = new Set([MAIN_CHARACTER_ID])
  const take = (index, characterId, reason) => {
    assigned[index] = characterId
    used.add(characterId)
    reasons[index] = reason
  }

  // 1) Exact explicit matches in creation order (earliest wins).
  for (let i = 0; i < n; i++) {
    const match = matches[i]
    if (match && match.exact && match.id !== MAIN_CHARACTER_ID && CHARACTER_BY_ID.has(match.id) && !used.has(match.id)) {
      take(i, match.id, 'explicit-exact')
    }
  }
  // 2) Legacy aliases in creation order; only when the target is still free.
  for (let i = 0; i < n; i++) {
    if (assigned[i]) continue
    const match = matches[i]
    if (match && !match.exact && match.id !== MAIN_CHARACTER_ID && CHARACTER_BY_ID.has(match.id) && !used.has(match.id)) {
      take(i, match.id, 'explicit-alias')
    }
  }
  // 3) v5 sticky mapping for agents that were not explicitly matched this round.
  for (let i = 0; i < n; i++) {
    if (assigned[i]) continue
    const child = list[i]
    const id = child && typeof child.id === 'string' ? child.id : ''
    const sticky = id ? storedMap.get(id) : undefined
    if (typeof sticky === 'string' && sticky !== MAIN_CHARACTER_ID && CHARACTER_BY_ID.has(sticky) && !used.has(sticky)) {
      take(i, sticky, 'stored')
    }
  }
  // 4) Fill remaining slots in creation order.
  const counts = () => {
    const map = new Map()
    for (const id of assigned) {
      if (id) map.set(id, (map.get(id) || 0) + 1)
    }
    return map
  }
  const leastUsedSecondary = () => {
    const usage = counts()
    let best = SECONDARY_CHARACTER_IDS[0]
    let bestCount = Infinity
    for (const id of SECONDARY_CHARACTER_IDS) {
      const count = usage.get(id) || 0
      if (count < bestCount) {
        bestCount = count
        best = id
      }
    }
    return best
  }
  for (let i = 0; i < n; i++) {
    if (assigned[i]) continue
    if (matches[i]) {
      // Losing explicit match: secondary pool only, never a core slot.
      const freeSecondary = SECONDARY_CHARACTER_IDS.find((id) => !used.has(id))
      if (freeSecondary) take(i, freeSecondary, 'explicit-loser-secondary')
      else take(i, leastUsedSecondary(), 'overflow')
    } else {
      // Ordinary agent: first free priority slot (core slots first).
      const free = PRIORITY_CHARACTER_IDS.find((id) => !used.has(id))
      if (free) take(i, free, 'priority')
      else take(i, leastUsedSecondary(), 'overflow')
    }
  }
  // 5) Persist every visible child's final mapping; keep historical entries.
  const nextStored = new Map(storedMap)
  let changed = false
  for (let i = 0; i < n; i++) {
    const child = list[i]
    const id = child && typeof child.id === 'string' ? child.id : ''
    if (!id || !assigned[i]) continue
    if (nextStored.get(id) !== assigned[i]) {
      nextStored.set(id, assigned[i])
      changed = true
    }
  }
  return {
    assignments: list.map((child, index) => ({
      id: child && typeof child.id === 'string' ? child.id : '',
      characterId: assigned[index],
      reason: reasons[index],
    })),
    nextStored,
    changed,
  }
}

export function apply(ctx, config = {}) {
  const summaryMap = new Map()
  const summaryFailures = new Map()
  const summaryInFlight = new Map()
  const summaryQueue = []
  let summaryActive = 0
  const themeConfig = config && config.theme

  function currentThemeId() {
    const value = themeConfig && typeof themeConfig.get === 'function'
      ? themeConfig.get()
      : themeConfig
    return normalizeThemeId(value)
  }

  const metrics = new Map()
  const metricsLoading = new Map()
  const descendantCache = new Map()
  const characterMap = new Map()

  loadSummaries()

  function loadSummaries() {
    try {
      const parsed = JSON.parse(fs.readFileSync(SUMMARY_FILE, 'utf8'))
      const cache = parseSummaryCache(parsed)
      summaryMap.clear()
      characterMap.clear()
      for (const [id, entry] of cache.summaries) summaryMap.set(id, entry)
      for (const [id, characterId] of cache.characters) characterMap.set(id, characterId)
      // Non-v5 cache: old character mappings are dropped, summaries are kept,
      // and a v5 skeleton is written back immediately. The first buildState
      // then writes the mappings for the subagents that are actually visible.
      if (cache.needsMigration) saveSummaries()
    } catch (err) {}
  }

  function saveSummaries() {
    try {
      fs.mkdirSync(DSH_HOME, { recursive: true })
      fs.writeFileSync(SUMMARY_FILE, JSON.stringify({
        version: CACHE_VERSION,
        summaries: Object.fromEntries(summaryMap),
        characters: Object.fromEntries(characterMap),
      }, null, 2), 'utf8')
    } catch (err) {
      console.warn('[agent-live] failed to save summaries: ' + errorMessage(err))
    }
  }

  async function headerOf(id) {
    const live = ctx.sessions.get(id)
    if (live) return live.header
    try {
      const stat = await ctx.sessionPersistence.stat(id)
      return stat && stat.header ? stat.header : undefined
    } catch (err) {
      return undefined
    }
  }

  async function readAllEvents(id) {
    const live = ctx.sessions.get(id)
    if (live) return live.snapshotEvents()
    const handle = await ctx.sessionPersistence.open(id, 'read')
    try {
      const result = await handle.read()
      return result.events || []
    } finally {
      try { await handle.close() } catch (err) {}
    }
  }

  function createMetrics(id, header) {
    return {
      id,
      createdAt: typeof header.createdAt === 'number' ? header.createdAt : now(),
      lastSeq: -1,
      firstEventTime: null,
      lastEventTime: null,
      stepCount: 0,
      currentTurnStartTime: null,
      lastTurnStartTime: null,
      lastTurnDurationMs: null,
      lastTurnEndTime: null,
      firstPromptText: '',
      firstPromptKey: '',
      firstHumanPromptText: '',
      firstHumanPromptKey: '',
      latestHumanPromptText: '',
      latestHumanPromptKey: '',
      recentHumanPrompts: [],
      recentTools: [],
      lastAssistantText: '',
      lastToolName: '',
      lastToolArgs: '',
      lastToolTime: null,
      phaseKey: null,
      wasLive: false,
    }
  }

  function applyEvent(m, event) {
    if (!m || !event || typeof event.seq !== 'number') return
    if (m.lastSeq >= event.seq) return
    m.lastSeq = event.seq
    if (typeof event.time === 'number') {
      if (m.firstEventTime === null) m.firstEventTime = event.time
      m.lastEventTime = event.time
    }
    switch (event.type) {
      case 'step/start':
        m.stepCount += 1
        break
      case 'turn/start':
        m.currentTurnStartTime = typeof event.time === 'number' ? event.time : now()
        m.lastTurnStartTime = m.currentTurnStartTime
        m.lastTurnEndTime = null
        break
      case 'turn/end':
        if (m.currentTurnStartTime !== null && typeof event.time === 'number') {
          m.lastTurnDurationMs = Math.max(0, event.time - m.currentTurnStartTime)
        }
        m.currentTurnStartTime = null
        m.lastTurnEndTime = typeof event.time === 'number' ? event.time : null
        break
      case 'user/message': {
        const text = textOfContent(event.data && event.data.content).trim()
        if (text) {
          const key = 'seq:' + event.seq
          if (!m.firstPromptText) {
            m.firstPromptText = text
            m.firstPromptKey = key
          }
          const sourceKind = event.data && event.data.source && event.data.source.kind
          if (sourceKind === 'user') {
            if (!m.firstHumanPromptText) {
              m.firstHumanPromptText = text
              m.firstHumanPromptKey = key
            }
            m.latestHumanPromptText = text
            m.latestHumanPromptKey = key
            m.recentHumanPrompts.push({ text, key })
            if (m.recentHumanPrompts.length > 3) m.recentHumanPrompts.shift()
          }
        }
        break
      }
      case 'tool/call': {
        const name = event.data && typeof event.data.name === 'string' ? event.data.name : ''
        const argsRaw = event.data && typeof event.data.arguments === 'string' ? event.data.arguments : ''
        m.lastToolName = name
        m.lastToolArgs = argsRaw
        m.lastToolTime = typeof event.time === 'number' ? event.time : null
        m.phaseKey = phaseKeyFor(name, argsRaw)
        m.recentTools.push({
          callId: event.data && typeof event.data.callId === 'string' ? event.data.callId : '',
          name,
          args: compactToolArgs(argsRaw),
          result: '',
          resultError: false,
          seq: event.seq,
          time: typeof event.time === 'number' ? event.time : now(),
        })
        if (m.recentTools.length > RECENT_TOOL_LIMIT) {
          m.recentTools.splice(0, m.recentTools.length - RECENT_TOOL_LIMIT)
        }
        break
      }
      case 'tool/result': {
        const message = event.data && event.data.message
        const callId = message && typeof message.toolCallId === 'string'
          ? message.toolCallId
          : (message && message.source && typeof message.source.callId === 'string' ? message.source.callId : '')
        if (callId && Array.isArray(m.recentTools)) {
          const tool = m.recentTools.find((item) => item.callId === callId)
          if (tool) {
            tool.result = textOfContent(message ? message.content : '').slice(0, TOOL_RESULT_TEXT_LIMIT)
            tool.resultError = !!(message && message.isError)
          }
        }
        break
      }
      case 'assistant/message': {
        const content = event.data && event.data.message && event.data.message.content
        if (Array.isArray(content)) {
          const text = content
            .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
            .map((part) => part.text)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
          if (text) m.lastAssistantText = text.slice(0, 800)
        }
        break
      }
      default:
        break
    }
  }

  async function syncMetrics(id) {
    const existing = metrics.get(id)
    if (existing) {
      const live = ctx.sessions.get(id)
      if (live) {
        const from = existing.lastSeq + 1
        try {
          const events = live.snapshotEvents(from)
          for (const event of events) applyEvent(existing, event)
          existing.wasLive = true
        } catch (err) {}
      } else if (existing.wasLive) {
        // The live Agent was disposed. Catch any last persisted events
        // (notably turn/end) that were appended after the last live poll.
        try {
          const handle = await ctx.sessionPersistence.open(id, 'read')
          try {
            const result = await handle.read(existing.lastSeq + 1)
            for (const event of result.events || []) applyEvent(existing, event)
          } finally {
            try { await handle.close() } catch (err) {}
          }
        } catch (err) {}
        existing.wasLive = false
      }
      return existing
    }
    const pending = metricsLoading.get(id)
    if (pending) return pending
    const promise = (async () => {
      const header = await headerOf(id)
      if (!header) return undefined
      const m = createMetrics(id, header)
      const events = await readAllEvents(id)
      for (const event of events) applyEvent(m, event)
      m.wasLive = !!ctx.sessions.get(id)
      metrics.set(id, m)
      return m
    })().finally(() => {
      metricsLoading.delete(id)
    })
    metricsLoading.set(id, promise)
    return promise
  }

  function getDescendants(rootId) {
    const cached = descendantCache.get(rootId)
    if (cached && now() - cached.at < DESCENDANT_CACHE_MS) return cached.promise
    const promise = ctx.subagents.listDescendants(rootId).catch((err) => {
      descendantCache.delete(rootId)
      console.warn('[agent-live] could not list descendants: ' + errorMessage(err))
      return []
    })
    descendantCache.set(rootId, { at: now(), promise })
    return promise
  }

  async function resolveRoot(sessionId) {
    let id = sessionId
    const seen = new Set()
    for (let i = 0; i < 32; i++) {
      if (!id || seen.has(id)) return id || sessionId
      seen.add(id)
      const header = await headerOf(id)
      if (!header) return id
      if (header.origin === 'subagent' && header.parentSession && header.parentSession !== id) {
        id = header.parentSession
        continue
      }
      return id
    }
    return id
  }

  function summarySpec(m, isMain) {
    if (!m) return { text: '', key: '' }
    if (isMain) {
      const recent = Array.isArray(m.recentHumanPrompts) ? m.recentHumanPrompts : []
      const selected = recent.filter((prompt) => prompt && prompt.text && prompt.key).slice(-2)
      if (selected.length > 0) {
        return {
          text: selected.map((prompt, index) => `用户请求 ${index + 1}：\n${prompt.text}`).join('\n\n'),
          key: selected.map((prompt) => prompt.key).join('|'),
        }
      }
      if (m.latestHumanPromptText && m.latestHumanPromptKey) {
        return { text: m.latestHumanPromptText, key: m.latestHumanPromptKey }
      }
      if (m.firstPromptText && m.firstPromptKey) {
        return { text: m.firstPromptText, key: m.firstPromptKey }
      }
      return { text: '', key: '' }
    }
    if (m.firstPromptText && m.firstPromptKey) {
      return { text: m.firstPromptText, key: m.firstPromptKey }
    }
    return { text: '', key: '' }
  }

  function ensureSummary(id, m, isMain) {
    const spec = summarySpec(m, isMain)
    if (!spec.text || !spec.key) return
    const existing = summaryMap.get(id)
    if (existing && existing.text && existing.key === spec.key
      && existing.styleVersion === SUMMARY_STYLE_VERSION) return
    if (summaryInFlight.has(id)) return
    const fail = summaryFailures.get(id)
    if (fail && fail.key === spec.key && now() - fail.at < SUMMARY_RETRY_MS) return
    summaryInFlight.set(id, spec.key)
    summaryQueue.push({ id, spec, isMain })
    pumpSummaryQueue()
  }

  function summaryStateFor(id, m, isMain) {
    const spec = summarySpec(m, isMain)
    if (!spec.text || !spec.key) return { summary: null, state: 'waiting' }
    const existing = summaryMap.get(id)
    if (existing && existing.text && existing.key === spec.key) {
      return { summary: existing.text, state: 'ready' }
    }
    if (summaryInFlight.get(id) === spec.key) return { summary: null, state: 'pending' }
    const fail = summaryFailures.get(id)
    if (fail && fail.key === spec.key && now() - fail.at < SUMMARY_RETRY_MS) {
      return { summary: null, state: 'failed' }
    }
    if (summaryInFlight.has(id)) return { summary: null, state: 'pending' }
    return { summary: null, state: 'unavailable' }
  }

  async function summarizeTask(text, isMain) {
    const llm = ctx.get('llm')
    if (!llm || typeof llm.stream !== 'function') throw new Error('LLM service is unavailable')
    let selection
    try {
      const dm = ctx.get('agentDefaultModel')
      selection = dm && typeof dm.currentSelection === 'function' ? dm.currentSelection() : undefined
    } catch (err) {
      selection = undefined
    }
    const provider = selection && selection.provider ? selection.provider : 'deepseek-account'
    const model = selection && selection.model ? selection.model : 'deepseek-flash'
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30_000)
    try {
      const system = isMain ? MAIN_TITLE_SYSTEM_PROMPT : SUMMARY_SYSTEM_PROMPT
      const run = async (promptText) => {
        let out = ''
        for await (const chunk of llm.stream({
          provider,
          model,
          reasoningEffort: 'off',
          maxTokens: 200,
          temperature: 0.4,
          system,
          messages: [{
            role: 'user',
            content: [{ type: 'text', text: promptText }],
          }],
          signal: controller.signal,
        })) {
          if (!chunk) continue
          if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
            out += chunk.text
          } else if (chunk.type === 'finish') {
            const kind = chunk.reason && chunk.reason.kind
            if (kind === 'error' || kind === 'aborted') {
              const failure = chunk.reason && chunk.reason.failure
              throw new Error('model ' + kind + (failure && failure.message ? ': ' + failure.message : ''))
            }
          }
        }
        return out
      }

      const taskRecord = '任务记录：\n' + text.slice(0, SUMMARY_INPUT_LIMIT)
      let summary = parseSummaryText(await run(taskRecord))
      if (!summary) throw new Error('model returned an empty title')
      const titleLength = Array.from(summary).length
      const mainNeedsShorter = isMain
        && (titleLength > MAIN_TITLE_SOFT_LIMIT || /[，,；;]/.test(summary))
      if (titleLength > TITLE_RETRY_LIMIT || mainNeedsShorter) {
        const reason = mainNeedsShorter
          ? '它还是太长，或者像两个分句并排的口号。请改成一个短句，只讲一个主题，不要用逗号分句，也不要写对仗或口号。'
          : '它超过 ' + TITLE_RETRY_LIMIT + ' 个字了。'
        const retryPrompt = taskRecord
          + '\n\n你刚才写的标题是：“' + summary + '”。' + reason
          + '请保留核心意思，改得更短、更像短视频标题；不要用省略号截断，不要只写半句话。只输出新标题。'
        const shortened = parseSummaryText(await run(retryPrompt))
        if (shortened) summary = shortened
      }
      return { summary, provider, model }
    } finally {
      clearTimeout(timer)
    }
  }

  function pumpSummaryQueue() {
    while (summaryActive < SUMMARY_MAX_CONCURRENCY && summaryQueue.length > 0) {
      const job = summaryQueue.shift()
      summaryActive += 1
      void summarizeTask(job.spec.text, job.isMain)
        .then((result) => {
          const current = summarySpec(metrics.get(job.id), job.isMain)
          if (current.key !== job.spec.key) return
          summaryMap.set(job.id, {
            text: result.summary,
            key: job.spec.key,
            styleVersion: SUMMARY_STYLE_VERSION,
            provider: result.provider,
            model: result.model,
            createdAt: now(),
          })
          summaryFailures.delete(job.id)
          saveSummaries()
        })
        .catch((err) => {
          const current = summarySpec(metrics.get(job.id), job.isMain)
          if (current.key === job.spec.key) {
            summaryFailures.set(job.id, { key: job.spec.key, at: now(), message: errorMessage(err) })
            console.warn('[agent-live] task summary failed: ' + errorMessage(err))
          }
        })
        .finally(() => {
          if (summaryInFlight.get(job.id) === job.spec.key) summaryInFlight.delete(job.id)
          summaryActive -= 1
          pumpSummaryQueue()
        })
    }
  }

  function isLive(id) {
    const agent = ctx.agents.get(id)
    return !!(agent && agent.status === 'running')
  }

  function elapsedMsOf(m, live) {
    if (!m) return null
    if (live) {
      const start = m.currentTurnStartTime !== null
        ? m.currentTurnStartTime
        : (m.firstEventTime !== null ? m.firstEventTime : m.createdAt)
      return Math.max(0, now() - start)
    }
    return typeof m.lastTurnDurationMs === 'number' ? m.lastTurnDurationMs : null
  }

  function activityAtOf(m, live) {
    if (!m) return 0
    const created = typeof m.createdAt === 'number' ? m.createdAt : 0
    if (live) {
      return Math.max(
        created,
        typeof m.currentTurnStartTime === 'number' ? m.currentTurnStartTime : 0,
        typeof m.lastTurnStartTime === 'number' ? m.lastTurnStartTime : 0,
      )
    }
    return Math.max(
      created,
      typeof m.lastTurnEndTime === 'number' ? m.lastTurnEndTime : 0,
      typeof m.lastTurnStartTime === 'number' ? m.lastTurnStartTime : 0,
      typeof m.lastEventTime === 'number' ? m.lastEventTime : 0,
    )
  }

  function resolveToolPath(filePath, workspaceRoot) {
    if (typeof filePath !== 'string' || !filePath.trim()) return ''
    const raw = filePath.trim()
    if (path.isAbsolute(raw)) return path.resolve(raw)
    if (workspaceRoot) return path.resolve(workspaceRoot, raw)
    return path.resolve(raw)
  }

  function previewForTool(tool, workspaceRoot) {
    if (!tool || typeof tool.name !== 'string') return null
    const name = tool.name.toLowerCase()
    const args = tool.args && typeof tool.args === 'object' ? tool.args : {}

    if (name === 'read_image' || name === 'view_image' || name === 'open_image') {
      const filePath = resolveToolPath(args.file_path || args.path, workspaceRoot)
      if (filePath && isSensitiveWorkText(filePath)) return null
      if (filePath && isInternalWorkName(filePath)) return null
      return {
        kind: 'image',
        op: 'view',
        label: filePath ? path.basename(filePath) : '图片素材',
        stat: '',
        detail: '',
        lines: [],
      }
    }

    if (name === 'read' || name === 'read_file') {
      const filePath = resolveToolPath(args.file_path || args.path, workspaceRoot)
      if (filePath && isSensitiveWorkText(filePath)) return null
      if (filePath && isInternalWorkName(filePath)) return null
      const lines = resultLines(tool.result, 4, 110)
      if (!lines.length) return null
      return {
        kind: codeKindForPath(filePath),
        op: 'read',
        label: filePath ? path.basename(filePath) : '文件内容',
        stat: '已读取',
        detail: '读取文件',
        lines: lines.map((text) => ({ text, tone: 'plain' })),
      }
    }

    if (name === 'grep' || name === 'glob' || name === 'search_files' || name === 'find_files') {
      const pattern = args.pattern || args.query || ''
      if (isSensitiveWorkText(tool.result)) return null
      const lines = resultLines(tool.result, 4, 110)
      if (!lines.length) return null
      return {
        kind: 'search',
        op: 'search',
        label: clipPreviewText(pattern ? '查找 ' + String(pattern) : '查找文件', 60),
        stat: '',
        detail: '搜索',
        lines: lines.map((text) => ({ text, tone: 'plain' })),
      }
    }

    if (name === 'apply_patch' || name === 'patch' || name === 'multi_edit') {
      const patch = typeof args.input === 'string'
        ? args.input
        : (typeof args.raw === 'string' ? args.raw : '')
      if (!patch) return null
      const fileMatch = /^\*\*\* (?:Add|Update|Delete) File:\s*(.+)$/m.exec(patch)
      const file = fileMatch ? fileMatch[1].trim() : ''
      if (file && isSensitiveWorkText(file)) return null
      if (file && isInternalWorkName(file)) return null
      let addedCount = 0
      let deletedCount = 0
      for (const rawLine of patch.split(/\r?\n/)) {
        if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) addedCount += 1
        else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) deletedCount += 1
      }
      const changed = []
      for (const rawLine of patch.split(/\r?\n/)) {
        if (/^\*\*\*/.test(rawLine)) continue
        if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
          changed.push({ text: clipPreviewText(rawLine.slice(1), 110), tone: 'add' })
        } else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) {
          changed.push({ text: clipPreviewText(rawLine.slice(1), 110), tone: 'del' })
        }
        if (changed.length >= 4) break
      }
      if (!changed.length) {
        for (const rawLine of patch.split(/\r?\n/)) {
          if (/^\*\*\*|^@@/.test(rawLine)) continue
          const text = clipPreviewText(rawLine, 110)
          if (text) changed.push({ text, tone: 'plain' })
          if (changed.length >= 4) break
        }
      }
      if (!changed.length && !file) return null
      const diffStat = addedCount > 0 && deletedCount > 0
        ? '+' + addedCount + ' −' + deletedCount
        : (addedCount > 0 ? '+' + addedCount : (deletedCount > 0 ? '−' + deletedCount : ''))
      return {
        kind: codeKindForPath(file || '.js'),
        op: 'edit',
        label: file ? path.basename(file) : '代码改动',
        stat: diffStat,
        added: addedCount,
        deleted: deletedCount,
        detail: '修改文件',
        lines: changed,
      }
    }

    if (name === 'write' || name === 'write_file') {
      const filePath = resolveToolPath(args.file_path || args.path, workspaceRoot)
      if (filePath && isSensitiveWorkText(filePath)) return null
      if (filePath && isInternalWorkName(filePath)) return null
      const content = typeof args.content === 'string' ? args.content : ''
      const lines = content.split(/\r?\n/)
        .map((line) => clipPreviewText(line, 110))
        .filter(Boolean)
        .slice(0, 4)
      if (!lines.length && !filePath) return null
      const lineCount = content ? content.split(/\r?\n/).filter((line) => line.trim()).length : 0
      return {
        kind: codeKindForPath(filePath || '.txt'),
        op: 'write',
        label: filePath ? path.basename(filePath) : '写入文件',
        stat: lineCount > 0 ? '写入 ' + lineCount + ' 行' : '',
        detail: '写文件',
        lines: lines.map((text) => ({ text, tone: 'add' })),
      }
    }

    if (name === 'edit' || name === 'str_replace') {
      const filePath = resolveToolPath(args.file_path || args.path, workspaceRoot)
      if (filePath && isSensitiveWorkText(filePath)) return null
      if (filePath && isInternalWorkName(filePath)) return null
      const replacement = typeof args.new_string === 'string'
        ? args.new_string
        : (typeof args.new_str === 'string' ? args.new_str : (typeof args.content === 'string' ? args.content : ''))
      const lines = replacement.split(/\r?\n/)
        .map((line) => clipPreviewText(line, 110))
        .filter(Boolean)
        .slice(0, 4)
      if (!lines.length && !filePath) return null
      const lineCount = replacement ? replacement.split(/\r?\n/).filter((line) => line.trim()).length : 0
      return {
        kind: codeKindForPath(filePath || '.txt'),
        op: 'edit',
        label: filePath ? path.basename(filePath) : '修改文件',
        stat: lineCount > 0 ? '替换 ' + lineCount + ' 行' : '',
        detail: '修改文件',
        lines: lines.map((text) => ({ text, tone: 'add' })),
      }
    }

    if (/^(pwsh|bash|shell|terminal|exec|command|run_code)$/.test(name)) {
      const command = typeof args.command === 'string'
        ? args.command
        : (typeof args.code === 'string' ? args.code : '')
      if (isSensitiveWorkText(command) || isSensitiveWorkText(tool.result)) return null
      if (looksNoisyTerminal(tool.result)) return null
      const commandLines = command.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      const result = plainResultLines(tool.result, 3, 110)
      const lines = []
      if (commandLines[0]) lines.push({ text: clipPreviewText(commandLines[0], 110), tone: 'cmd' })
      for (const line of result) lines.push({ text: line, tone: tool.resultError ? 'err' : 'out' })
      if (!lines.length) return null
      return {
        kind: 'terminal',
        op: 'run',
        label: clipPreviewText(typeof args.description === 'string' && args.description ? args.description : '终端', 60),
        stat: '',
        detail: '终端',
        lines: lines.slice(0, 4),
      }
    }

    if (name === 'web_search' || name === 'websearch') {
      const queries = Array.isArray(args.queries) ? args.queries : (args.query ? [args.query] : [])
      const query = queries.map((item) => String(item)).join(' / ')
      const lines = plainResultLines(tool.result, 4, 110)
        .filter((line) => !/^External web content follows/i.test(line) && !/^Sources:/i.test(line))
        .slice(0, 3)
      if (!query && !lines.length) return null
      return {
        kind: 'web',
        op: 'search',
        label: clipPreviewText(query || '搜索网页', 60),
        stat: '',
        detail: '搜索网页',
        lines: lines.map((text) => ({ text, tone: 'plain' })),
      }
    }

    if (name === 'web_fetch' || name === 'fetch_url' || name === 'browse') {
      const url = typeof args.url === 'string' ? args.url : ''
      const lines = plainResultLines(tool.result, 4, 110)
        .filter((line) => !/^External web content follows/i.test(line) && !/^Sources:/i.test(line))
        .slice(0, 3)
      if (!url && !lines.length) return null
      return {
        kind: 'web',
        op: 'search',
        label: clipPreviewText(url.replace(/^https?:\/\//i, '') || '网页', 60),
        stat: '',
        detail: '浏览网页',
        lines: lines.map((text) => ({ text, tone: 'plain' })),
      }
    }

    return null
  }

  function buildWork(m, workspaceRoot) {
    if (!m) return null
    if (Array.isArray(m.recentTools)) {
      let best = null
      let bestScore = -Infinity
      const total = m.recentTools.length
      for (let i = total - 1; i >= 0; i--) {
        const tool = m.recentTools[i]
        if (!tool || COORDINATION_TOOL_NAMES.has(tool.name)) continue
        if (tool.resultError) continue
        const preview = previewForTool(tool, workspaceRoot)
        if (!preview) continue
        const age = total - 1 - i
        let score = 3
        if (preview.kind === 'code') score = 9
        else if (preview.kind === 'web') score = 6
        else if (preview.kind === 'doc') score = 6
        else if (preview.kind === 'search') score = 4
        else if (preview.kind === 'image') score = 5
        else if (preview.kind === 'terminal') {
          score = 4
          if (tool.args && tool.args.description) score += 1
          if (tool.result) score += 1
        } else if (preview.kind === 'answer') {
          score = 2
        }
        if (age < 3) score += 2
        else if (age < 8) score += 1
        if (score > bestScore) {
          bestScore = score
          best = preview
        }
      }
      if (best) return best
    }
    const answer = typeof m.lastAssistantText === 'string' ? m.lastAssistantText.trim() : ''
    if (answer && !isSensitiveWorkText(answer)) {
      const text = clipPreviewText(answer, 180)
      return {
        kind: 'answer',
        op: 'answer',
        label: '回答',
        stat: '',
        detail: '',
        lines: [{ text, tone: 'plain' }],
        answer: text,
      }
    }
    return null
  }

  function displayWorkLabel(kind, rawLabel, op) {
    const raw = String(rawLabel || '').trim()
    if (kind === 'terminal') {
      if (/sleep|wait|timeout|pause/i.test(raw)) return '等待任务'
      if (/verify|check|inspect|review|validate|test/i.test(raw)) return '检查任务'
      if (/install|build|compile|bundle/i.test(raw)) return '构建任务'
      if (/run|start|execute/i.test(raw)) return '运行任务'
      return '执行任务'
    }
    if (kind === 'image') return op === 'view' ? '图片素材' : (raw || '素材文件')
    if (kind === 'search') return '查找结果'
    if (kind === 'web') {
      if (isSensitiveWorkText(raw)) return '资料检索'
      const domain = /^([a-z0-9.-]+\.[a-z]{2,})(?:\/|$)/i.exec(raw)
      if (domain) return domain[1]
      return raw || '资料检索'
    }
    return raw
  }

  function workForDisplay(work) {
    if (!work) return null
    if (work.kind === 'answer') {
      const raw = typeof work.answer === 'string' && work.answer.trim()
        ? work.answer.trim()
        : (Array.isArray(work.lines) && work.lines[0] && work.lines[0].text ? String(work.lines[0].text).trim() : '')
      if (!raw) return null
      if (/```|<\/?[a-z][^>]*>|^\s*(?:function|const|let|var|import|export|class)\b/m.test(raw)) return null
      return { kind: 'answer', answer: raw }
    }
    const kind = typeof work.kind === 'string' && work.kind ? work.kind : 'other'
    const op = typeof work.op === 'string' ? work.op : ''
    const label = clipPreviewText(displayWorkLabel(kind, typeof work.label === 'string' ? work.label : '', op), 40)
    const stat = clipPreviewText(typeof work.stat === 'string' ? work.stat.trim() : '', 20)
    const added = Number.isFinite(work.added) ? work.added : null
    const deleted = Number.isFinite(work.deleted) ? work.deleted : null
    return { kind, op, label, stat, added, deleted }
  }

  function buildRow({ id, isMain, label, ordinal, depth, mode, metrics: m, workspaceRoot }) {
    const live = isLive(id)
    const spec = summarySpec(m, isMain)
    const summary = summaryStateFor(id, m, isMain)
    let phaseKey = 'waiting'
    if (m) {
      if (!live) phaseKey = spec.text ? 'done' : 'waiting'
      else if (m.phaseKey) phaseKey = m.phaseKey
      else if (spec.text) phaseKey = 'prepare'
    } else if (label) {
      phaseKey = 'waiting'
    }
    const work = workForDisplay(buildWork(m, workspaceRoot))
    return {
      id,
      role: isMain ? 'main' : 'subagent',
      name: '',
      characterId: '',
      avatarUrl: '',
      tier: isMain ? 'main' : '',
      group: '',
      groupName: '',
      groupRole: '',
      ordinal,
      depth,
      label,
      mode,
      live,
      elapsedMs: elapsedMsOf(m, live),
      stepCount: m ? m.stepCount : 0,
      phaseKey,
      summary: summary.summary,
      summaryState: summary.state,
      work,
      createdAt: m ? m.createdAt : null,
      lastActiveAt: activityAtOf(m, live),
    }
  }

  function avatarFileFor(avatarId) {
    if (typeof avatarId !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(avatarId)) return ''
    for (const extension of ['.jpg', '.jpeg', '.png', '.webp']) {
      const file = path.join(AVATAR_DIR, avatarId + extension)
      if (fs.existsSync(file)) return file
    }
    return ''
  }

  function avatarUrlFor(avatarId) {
    const file = avatarFileFor(avatarId)
    if (!file) return ''
    let version = ''
    try { version = '&v=' + Math.floor(fs.statSync(file).mtimeMs) } catch (err) {}
    return AVATAR_ROUTE_PATH + '?id=' + encodeURIComponent(avatarId) + version
  }

  function assignCharacters(agents, entries, themeId) {
    const activeTheme = normalizeThemeId(themeId)
    // `entries` is the visible direct-subagent list in creation order, matching
    // agents[1..]; the main agent is always the main character.
    const plan = planCharacterAssignments(entries, characterMap)
    for (let i = 0; i < agents.length; i++) {
      const agent = agents[i]
      const planned = i === 0
        ? MAIN_CHARACTER_ID
        : (plan.assignments[i - 1] && plan.assignments[i - 1].characterId)
      const characterId = planned || MAIN_CHARACTER_ID
      const character = CHARACTER_BY_ID.get(characterId) || CHARACTERS[0]
      agent.name = themeNameFor(activeTheme, character)
      agent.characterId = character.id
      agent.avatarUrl = avatarUrlFor(themeAvatarIdFor(activeTheme, character))
      agent.tier = character.id === MAIN_CHARACTER_ID ? 'main' : (character.tier || 'secondary')
      agent.group = character.group || ''
      agent.groupName = character.groupName || ''
      agent.groupRole = character.groupRole || ''
    }
    if (plan.changed) {
      characterMap.clear()
      for (const [id, characterId] of plan.nextStored) characterMap.set(id, characterId)
      saveSummaries()
    }
  }

  function activityOrder(a, b) {
    if (!!a.live !== !!b.live) return a.live ? -1 : 1
    const activityDiff = (b.lastActiveAt || 0) - (a.lastActiveAt || 0)
    if (activityDiff !== 0) return activityDiff
    const createdDiff = (b.createdAt || 0) - (a.createdAt || 0)
    if (createdDiff !== 0) return createdDiff
    return (a.ordinal || 0) - (b.ordinal || 0)
  }

  function groupActivity(groupAgents) {
    let live = false
    let latest = 0
    for (const agent of groupAgents) {
      if (agent.live) live = true
      const at = Math.max(agent.lastActiveAt || 0, agent.createdAt || 0)
      if (at > latest) latest = at
    }
    return { live, latest }
  }

  // Within a responsibility group a live core anchors the group. A non-live
  // core only anchors it when no other member is live and the core is the
  // group's most recently active card: if any member is live, the live
  // member(s) stay above the core (activity wins). If the core only exists as
  // an old, inactive card (e.g. a legacy test agent mapped to that character),
  // it sinks to the group's tail like any other stale card instead of being
  // hoisted above active members.
  function sortGroupForDisplay(groupAgents) {
    if (!Array.isArray(groupAgents) || groupAgents.length < 2) return groupAgents
    const core = groupAgents.find((agent) => agent.tier === 'core')
    const ordered = groupAgents.slice().sort(activityOrder)
    if (!core) return ordered
    const members = ordered.filter((agent) => agent !== core)
    const anyMemberLive = members.some((agent) => agent.live)
    const latestMember = members.reduce((latest, agent) => Math.max(latest, agent.lastActiveAt || 0), 0)
    const coreIsCurrent = !!core.live || (!anyMemberLive && (core.lastActiveAt || 0) >= latestMember)
    if (!coreIsCurrent) return ordered
    return [core, ...members]
  }

  function sortAgentsForDisplay(agents) {
    if (!Array.isArray(agents) || agents.length < 2) return agents
    const main = agents.find((agent) => agent.role === 'main')
    const rest = agents.filter((agent) => agent.role !== 'main')
    const buckets = new Map()
    for (const agent of rest) {
      const key = agent.group || 'other'
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(agent)
    }
    const groupKeys = Array.from(buckets.keys()).sort((a, b) => {
      if (a === 'other' || b === 'other') {
        if (a === b) return 0
        return a === 'other' ? 1 : -1
      }
      const actA = groupActivity(buckets.get(a))
      const actB = groupActivity(buckets.get(b))
      if (actA.live !== actB.live) return actA.live ? -1 : 1
      if (actA.latest !== actB.latest) return actB.latest - actA.latest
      const orderA = GROUP_BY_ID.has(a) ? GROUP_BY_ID.get(a).order : RESPONSIBILITY_GROUPS.length
      const orderB = GROUP_BY_ID.has(b) ? GROUP_BY_ID.get(b).order : RESPONSIBILITY_GROUPS.length
      return orderA - orderB
    })
    const ordered = []
    for (const key of groupKeys) ordered.push(...sortGroupForDisplay(buckets.get(key)))
    return main ? [main, ...ordered] : ordered
  }

  async function buildState(sessionId, themeId) {
    const theme = normalizeThemeId(themeId)
    const rootId = await resolveRoot(sessionId)
    const rootHeader = await headerOf(rootId)
    if (!rootHeader) return { ok: false, error: 'session not found' }
    const workspaceRoot = typeof rootHeader.cwd === 'string' && rootHeader.cwd
      ? path.resolve(rootHeader.cwd)
      : ''

    let rootMetrics
    try {
      rootMetrics = await syncMetrics(rootId)
    } catch (err) {
      rootMetrics = undefined
    }

    const entries = await getDescendants(rootId)
    const children = entries.filter((entry) => entry && entry.kind === 'child' && !isHiddenLegacyCard(entry))
    const childMetrics = await Promise.all(children.map(async (entry) => {
      if (entry.mode === 'external') return undefined
      try {
        return await syncMetrics(entry.id)
      } catch (err) {
        return undefined
      }
    }))

    ensureSummary(rootId, rootMetrics, true)
    for (let i = 0; i < children.length; i++) {
      ensureSummary(children[i].id, childMetrics[i], false)
    }

    const agents = []
    agents.push(buildRow({
      id: rootId,
      isMain: true,
      label: null,
      ordinal: 0,
      depth: 0,
      mode: null,
      metrics: rootMetrics,
      workspaceRoot,
    }))
    for (let i = 0; i < children.length; i++) {
      const entry = children[i]
      const label = typeof entry.label === 'string' && entry.label.trim()
        ? entry.label.trim()
        : (typeof entry.path === 'string' && entry.path
          ? entry.path
          : (typeof entry.name === 'string' && entry.name ? entry.name : null))
      agents.push(buildRow({
        id: entry.id,
        isMain: false,
        label,
        ordinal: i + 1,
        depth: typeof entry.depth === 'number' ? entry.depth : 1,
        mode: entry.mode || null,
        metrics: childMetrics[i],
        workspaceRoot,
      }))
    }

    assignCharacters(agents, children, theme)

    return { ok: true, rootId, theme, agents: sortAgentsForDisplay(agents) }
  }

  function allowed(req) {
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
        try { originUrl = new URL(origin) } catch (err) { return false }
        if (originUrl.host.toLowerCase() !== host.toLowerCase()) return false
      }
      let hostname = ''
      try { hostname = new URL('http://' + host).hostname } catch (err) { return false }
      if (isLoopbackHostname(hostname)) return true
      const conn = ctx.get('connection')
      if (conn && typeof conn.admit === 'function') {
        try {
          const admission = conn.admit({ headers, method: req.method, url: req.url })
          return !!(admission && admission.peer)
        } catch (err) {
          return false
        }
      }
      return false
    } catch (err) {
      return false
    }
  }

  function sendJson(res, status, body) {
    try {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      res.end(JSON.stringify(body))
    } catch (err) {}
  }

  async function handleState(req, res) {
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'method not allowed' })
      return
    }
    if (!allowed(req)) {
      sendJson(res, 403, { ok: false, error: 'forbidden' })
      return
    }
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const sessionId = url.searchParams.get('session')
      if (!sessionId) {
        sendJson(res, 400, { ok: false, error: 'missing session' })
        return
      }
      const theme = currentThemeId()
      const payload = await buildState(sessionId, theme)
      if (!payload || payload.ok === false) {
        sendJson(res, 404, payload || { ok: false, error: 'session not found' })
        return
      }
      sendJson(res, 200, payload)
    } catch (err) {
      console.warn('[agent-live] state read failed: ' + errorMessage(err))
      sendJson(res, 500, { ok: false, error: errorMessage(err) })
    }
  }

  function handleAvatar(req, res) {
    if (req.method !== 'GET') {
      try {
        res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET' })
        res.end('method not allowed')
      } catch (err) {}
      return
    }
    if (!allowed(req)) {
      try {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('forbidden')
      } catch (err) {}
      return
    }
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const id = url.searchParams.get('id') || ''
      if (!ALLOWED_AVATAR_IDS.has(id)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('not found')
        return
      }
      const file = avatarFileFor(id)
      if (!file) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('not found')
        return
      }
      const data = fs.readFileSync(file)
      const extension = path.extname(file).toLowerCase()
      const contentType = extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg'
      res.writeHead(200, {
        'content-type': contentType,
        'content-length': String(data.length),
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
      })
      res.end(data)
    } catch (err) {
      console.warn('[agent-live] avatar read failed: ' + errorMessage(err))
      try {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('avatar read failed')
      } catch (innerErr) {}
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    // Same-origin, loopback-only snapshot for the right-sidebar panel. The
    // handler applies its own Host/Origin fence; non-loopback callers must
    // still be admitted by the Host connection verifier.
    auth: 'anonymous',
    handler: handleState,
  }), 'agent-live: state route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: AVATAR_ROUTE_PATH,
    auth: 'anonymous',
    handler: handleAvatar,
  }), 'agent-live: avatar route')

  ctx.effect(() => {
    const offStart = ctx.on('subagent/start', () => { descendantCache.clear() })
    const offEnd = ctx.on('subagent/end', () => { descendantCache.clear() })
    return () => {
      if (typeof offStart === 'function') offStart()
      if (typeof offEnd === 'function') offEnd()
    }
  }, 'agent-live: descendant cache invalidation')
}
