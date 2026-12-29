/**
 * Extract direct human prompts from a DSH Session.
 *
 * The Session log stores every user-role surface message as `user/message`.
 * Only messages whose `source.kind === 'user'` are typed by the human;
 * synthetic injections (file notices, goal continuations, etc.) have other
 * producer kinds and must not be copied into GitSnap's natural prompt.
 * Every event also carries a monotonic seq and epoch-ms time, so callers can
 * select all direct messages after the previous snapshot commit.
 */

/** Extract plain text from DSH's ContentBlock[] (or a legacy string). */
export function textOfMessageContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (typeof block === 'string') parts.push(block)
    else if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    else if (block && block.type === 'image') parts.push('[图片]')
    else if (block && block.type === 'file') parts.push(block.name ? `[文件：${block.name}]` : '[文件]')
  }
  return parts.join('\n')
}

/**
 * All direct human messages in the live Session, in log order.
 * @param {object} session live DSH Session
 * @returns {{seq:number,time:number,text:string}[]}
 */
export function extractDirectUserPrompts(session) {
  if (!session || typeof session.snapshotEvents !== 'function') return []
  let events
  try {
    events = session.snapshotEvents()
  } catch {
    return []
  }
  if (!Array.isArray(events)) return []
  const messages = []
  events.forEach((event, index) => {
    if (!event || event.type !== 'user/message') return
    const message = event.data
    if (!message || message.role !== 'user') return
    if (!message.source || message.source.kind !== 'user') return
    const text = textOfMessageContent(message.content).trim()
    if (!text) return
    messages.push({
      seq: Number.isFinite(Number(event.seq)) ? Number(event.seq) : index,
      time: Number.isFinite(Number(event.time)) ? Number(event.time) : NaN,
      text,
    })
  })
  return messages
}

/**
 * Return the last direct human message text, or '' when there is none.
 * @param {object} session live DSH Session
 */
export function extractLatestUserPrompt(session) {
  const messages = extractDirectUserPrompts(session)
  return messages.length ? messages[messages.length - 1].text : ''
}

/** Local wall-clock time for human-readable message boundaries. */
export function formatPromptTimestamp(value) {
  const date = new Date(Number(value))
  const pad = part => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * Build the natural-prompt field from every direct human message sent after
 * the previous snapshot commit. No model rewriting or summarization happens.
 * @param {object} session live DSH Session
 * @param {number} sinceTime epoch ms of the previous snapshot commit
 */
export function buildNaturalPrompt(session, sinceTime) {
  const since = Number(sinceTime)
  if (!Number.isFinite(since) || since <= 0) return ''
  const messages = extractDirectUserPrompts(session)
    .filter(message => Number.isFinite(message.time) && message.time > since)
    .sort((left, right) => left.time - right.time || left.seq - right.seq)
  if (!messages.length) return ''
  const lines = [
    `以下是上一版快照之后、本次填写之前，我在当前对话中发送的全部用户消息：共 ${messages.length} 条，按发送时间从早到晚原样保留（不包含系统提示、助手回复或工具输出）。`,
    `上一版快照提交时间：${formatPromptTimestamp(since)}`,
  ]
  messages.forEach((message, index) => {
    lines.push('', `[${index + 1}/${messages.length}] ${formatPromptTimestamp(message.time)}`, message.text)
  })
  return lines.join('\n')
}
