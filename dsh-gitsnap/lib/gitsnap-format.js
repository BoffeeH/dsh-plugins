/**
 * GitSnap's snapshot-message and metadata-overlay contract, reimplemented
 * without importing the user's GitSnap installation.
 *
 * Sources checked in gitSnap/lib/git-service.js:
 *   cleanMessagePart, composeSnapshotMessage, splitVersionAndTitle,
 *   takePromptSection, parseSnapshotMessage, snapshotMetadataFields,
 *   applySnapshotMetadata, ensureBoardGitIgnore, executeCommit,
 *   writeSnapshotMetadata.
 *
 * GitSnap stores the human fields twice:
 *   1. in the commit message (so the snapshot hash covers them), and
 *   2. in .gitsnap/snapshots.json keyed by the full 40-character hash.
 * A missing or blank JSON field falls back to the commit-message value.
 */
import { GitSnapError } from './errors.js'

export const LEGACY_PROMPT_MARKER = '--- 快照提示语（GitSnap） ---'
export const NATURAL_PROMPT_MARKER = '--- 自然需求提示语（GitSnap） ---'
export const AGENT_PROMPT_MARKER = '--- AGENT 提示语（GitSnap） ---'
export const NOTE_MARKER = '--- 备注（GitSnap） ---'
export const SNAPSHOT_METADATA_FIELDS = ['version', 'title', 'body', 'naturalPrompt', 'agentPrompt', 'note']
export const TITLE_MAX_LENGTH = 200
export const VERSION_MAX_LENGTH = 80
export const TEXT_MAX_LENGTH = 300_000
export const VERSION_PATTERN = /^v\d+(?:\.\d+){0,3}(?:[-+][0-9A-Za-z.-]+)?$/
const RESERVED_MARKERS = new Set([
  LEGACY_PROMPT_MARKER,
  NATURAL_PROMPT_MARKER,
  AGENT_PROMPT_MARKER,
  NOTE_MARKER,
])

/** GitSnap strips these characters before writing a commit message. */
export function cleanMessagePart(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00\x1d-\x1f]/g, '')
    .trim()
}

function normalizeTitle(value) {
  return cleanMessagePart(value).replace(/\n+/g, ' ')
}

function normalizeVersion(value) {
  return cleanMessagePart(value).replace(/\s+/g, ' ')
}

/**
 * Canonical version label: keep the v prefix and omit a zero third counter.
 * Plain v3.2.0 displays as v3.2; suffixed/custom legacy versions are untouched.
 */
export function formatVersionNumber(value) {
  let version = normalizeVersion(value)
  if (/^V\d/.test(version)) version = `v${version.slice(1)}`
  return version.replace(/^(v\d+\.\d+)\.0$/, '$1')
}

/**
 * Match git's `--cleanup=whitespace` transform for a section, so the fallback
 * parsed from the commit message equals the JSON values we store.
 */
export function canonicalizeSectionText(value) {
  return cleanMessagePart(value)
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function hasReservedMarkerLine(value) {
  return String(value || '').split('\n').some(line => RESERVED_MARKERS.has(line.trim()))
}

/**
 * Exact message builder used by GitSnap. `agentPrompt` and `note` are kept
 * for round-trip compatibility; the DSH panel writes the four requested
 * fields and leaves those two empty for new snapshots.
 */
export function composeSnapshotMessage(params = {}) {
  const title = normalizeTitle(params.title || params.subject || params.message)
  const version = normalizeVersion(params.version)
  const body = cleanMessagePart(params.body)
  const naturalPrompt = cleanMessagePart(params.naturalPrompt)
  const agentPrompt = cleanMessagePart(params.agentPrompt === undefined ? params.prompt : params.agentPrompt)
  const note = cleanMessagePart(params.note)
  if (!title) throw new GitSnapError('invalid-title', '请填写快照标题。')
  const sections = [version ? `${version} ${title}` : title]
  if (body) sections.push(body)
  if (naturalPrompt) sections.push(`${NATURAL_PROMPT_MARKER}\n${naturalPrompt}`)
  if (agentPrompt) sections.push(`${AGENT_PROMPT_MARKER}\n${agentPrompt}`)
  if (note) sections.push(`${NOTE_MARKER}\n${note}`)
  return sections.join('\n\n')
}

/** GitSnap's subject splitter: a version-looking prefix belongs to version. */
export function splitVersionAndTitle(subject) {
  const match = /^(v?\d+(?:\.\d+){0,3}(?:[-+][0-9A-Za-z.-]+)?)\s+(.+)$/i.exec(subject || '')
  return match ? { version: match[1], title: match[2] } : { version: '', title: subject || '' }
}

function takePromptSection(content, marker) {
  const inlineMarker = `\n\n${marker}\n`
  const markerIndex = content.indexOf(inlineMarker)
  if (markerIndex >= 0) {
    return {
      before: content.slice(0, markerIndex),
      after: content.slice(markerIndex + inlineMarker.length),
      found: true,
    }
  }
  if (content.startsWith(`${marker}\n`)) {
    return { before: '', after: content.slice(marker.length + 1), found: true }
  }
  return { before: content, after: '', found: false }
}

/** GitSnap's fallback parser for a commit's subject and raw `%B` message. */
export function parseSnapshotMessage(rawMessage, subject) {
  const normalized = String(rawMessage || '').replace(/\r\n?/g, '\n')
  const firstNewline = normalized.indexOf('\n')
  let content = firstNewline < 0 ? '' : normalized.slice(firstNewline + 1).replace(/^\n/, '')
  let naturalPrompt = ''
  let agentPrompt = ''
  let note = ''
  const noteSection = takePromptSection(content, NOTE_MARKER)
  if (noteSection.found) {
    content = noteSection.before
    note = noteSection.after
  }
  const agentSection = takePromptSection(content, AGENT_PROMPT_MARKER)
  if (agentSection.found) {
    content = agentSection.before
    agentPrompt = agentSection.after
  }
  const naturalSection = takePromptSection(content, NATURAL_PROMPT_MARKER)
  if (naturalSection.found) {
    content = naturalSection.before
    naturalPrompt = naturalSection.after
  }
  const legacySection = takePromptSection(content, LEGACY_PROMPT_MARKER)
  if (legacySection.found) {
    content = legacySection.before
    if (!agentPrompt) agentPrompt = legacySection.after
  }
  return {
    subject,
    ...splitVersionAndTitle(subject),
    body: content.trim(),
    naturalPrompt: naturalPrompt.trim(),
    agentPrompt: agentPrompt.trim(),
    note: note.trim(),
  }
}

export function snapshotTags(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(tag => String(tag).trim()).filter(Boolean))]
}

/** Build one complete six-field + tags JSON entry, exactly as GitSnap stores it. */
export function snapshotMetadataFields(source = {}) {
  return {
    ...Object.fromEntries(SNAPSHOT_METADATA_FIELDS.map(key => [key, String(source[key] || '')])),
    tags: snapshotTags(source.tags),
  }
}

/** Apply GitSnap's "JSON wins when present, otherwise commit message" rule. */
export function applySnapshotMetadata(message, entries) {
  if (!message) return null
  const hasMetadata = Object.prototype.hasOwnProperty.call(entries, message.hash)
  const result = { ...message, metadataFallback: !hasMetadata, hasOverlay: hasMetadata, tags: [] }
  if (hasMetadata) {
    const stored = entries[message.hash] || {}
    for (const key of SNAPSHOT_METADATA_FIELDS) {
      const value = stored[key]
      result[key] = value === undefined || value === null || String(value).trim() === ''
        ? message[key]
        : String(value)
    }
    result.tags = snapshotTags(stored.tags)
    result.subject = result.version ? `${result.version} ${result.title}` : result.title
  }
  return result
}

/**
 * Validate and normalize the six GitSnap human fields edited in the DSH panel.
 * New snapshots require the four release fields; AGENT prompt and note are
 * optional and default to empty. Metadata-only edits require a title but allow
 * legacy snapshots to omit a field.
 */
export function validateSnapshotInput(input, { requireAll = true } = {}) {
  const raw = input && typeof input === 'object' ? input : {}
  for (const key of SNAPSHOT_METADATA_FIELDS) {
    if (raw[key] !== undefined && raw[key] !== null && typeof raw[key] !== 'string') {
      throw new GitSnapError(`invalid-${key}`, '输入内容格式无效，请用文本重新填写。')
    }
  }
  let version = formatVersionNumber(raw.version)
  const title = normalizeTitle(raw.title)
  const body = canonicalizeSectionText(raw.body)
  const naturalPrompt = canonicalizeSectionText(raw.naturalPrompt)
  const agentPrompt = canonicalizeSectionText(raw.agentPrompt)
  const note = canonicalizeSectionText(raw.note)

  if (version.length > VERSION_MAX_LENGTH) {
    throw new GitSnapError('version-too-long', `版本号不能超过 ${VERSION_MAX_LENGTH} 个字符。`)
  }
  if (title.length > TITLE_MAX_LENGTH) {
    throw new GitSnapError('title-too-long', `标题不能超过 ${TITLE_MAX_LENGTH} 个字符。`)
  }
  if (body.length > TEXT_MAX_LENGTH) {
    throw new GitSnapError('body-too-long', `发布说明不能超过 ${TEXT_MAX_LENGTH} 个字符。`)
  }
  if (naturalPrompt.length > TEXT_MAX_LENGTH) {
    throw new GitSnapError('natural-prompt-too-long', `自然需求提示语不能超过 ${TEXT_MAX_LENGTH} 个字符。`)
  }
  if (agentPrompt.length > TEXT_MAX_LENGTH) {
    throw new GitSnapError('agent-prompt-too-long', `AGENT 提示语不能超过 ${TEXT_MAX_LENGTH} 个字符。`)
  }
  if (note.length > TEXT_MAX_LENGTH) {
    throw new GitSnapError('note-too-long', `备注不能超过 ${TEXT_MAX_LENGTH} 个字符。`)
  }
  if (!title) throw new GitSnapError('invalid-title', '请填写标题。')
  if (requireAll) {
    if (!version) throw new GitSnapError('invalid-version', '请填写版本号，例如 v1.2.3（末尾 .0 可省略）。')
    if (!body) throw new GitSnapError('invalid-body', '请填写发布说明：这次改动给未来回顾留下了什么？')
    if (!naturalPrompt) throw new GitSnapError('invalid-natural-prompt', '请填写自然需求提示语；也可以从当前对话填入。')
  }
  if (version && !VERSION_PATTERN.test(version)) {
    throw new GitSnapError(
      'invalid-version',
      '版本号需以 v 开头，例如 v1.2.3；第三位为 0 时可写成 v1.2。',
    )
  }
  if (hasReservedMarkerLine(body) || hasReservedMarkerLine(naturalPrompt)
    || hasReservedMarkerLine(agentPrompt) || hasReservedMarkerLine(note)) {
    throw new GitSnapError(
      'reserved-marker',
      '发布说明、自然需求提示语、AGENT 提示语或备注里不能整行出现 GitSnap 的内部标记（如“--- 备注（GitSnap） ---”）；请改写或删掉这一行后再保存。',
    )
  }
  return { version, title, body, naturalPrompt, agentPrompt, note }
}

/**
 * Check that the commit-message fallback reads back exactly as the four JSON
 * values. This guards the marker syntax and version/title split before a
 * commit is created.
 */
export function assertSnapshotRoundTrip(values) {
  const message = composeSnapshotMessage(values)
  const subject = message.split('\n', 1)[0]
  const parsed = parseSnapshotMessage(`${message}\n`, subject)
  const same = parsed.version === values.version
    && parsed.title === values.title
    && parsed.body === values.body
    && parsed.naturalPrompt === values.naturalPrompt
    && parsed.agentPrompt === (values.agentPrompt || '')
    && parsed.note === (values.note || '')
  if (!same) {
    throw new GitSnapError(
      'roundtrip-failed',
      '这些内容会让 GitSnap 的“按 Git 原文兜底”与 JSON 说明不一致（通常是内部标记行或版本号/标题格式）；请调整版本号、标题或提示语后重试。',
    )
  }
  return message
}

/** Build the clean JSON entry for a newly created snapshot. */
export function buildNewSnapshotEntry(values) {
  return snapshotMetadataFields({
    ...values,
    agentPrompt: values.agentPrompt || '',
    note: values.note || '',
    tags: [],
  })
}

/** Parse a version into three numeric counters; tolerates legacy v3/v1.2 forms. */
export function parseVersionParts(version) {
  const match = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?/i.exec(String(version || '').trim())
  if (!match) return null
  const [major, minor = 0, patch = 0] = match.slice(1, 4).map(part => Number(part || 0))
  if (![major, minor, patch].every(Number.isSafeInteger)) return null
  return { major, minor, patch }
}

function compareVersionParts(left, right) {
  return left.major - right.major || left.minor - right.minor || left.patch - right.patch
}

function renderVersion({ major, minor, patch }) {
  return formatVersionNumber(`v${major}.${minor}.${patch}`)
}

/**
 * Suggest the next three release numbers from the highest version seen.
 * With no existing version we start from the documented v1.0 baseline.
 */
export function computeVersionHints(versions) {
  let highest = null
  for (const version of versions || []) {
    const parsed = parseVersionParts(version)
    if (parsed && (highest === null || compareVersionParts(parsed, highest) > 0)) highest = parsed
  }
  const base = highest || { major: 1, minor: 0, patch: 0 }
  return {
    base: renderVersion(base),
    patch: renderVersion({ major: base.major, minor: base.minor, patch: base.patch + 1 }),
    minor: renderVersion({ major: base.major, minor: base.minor + 1, patch: 0 }),
    major: renderVersion({ major: base.major + 1, minor: 0, patch: 0 }),
  }
}
