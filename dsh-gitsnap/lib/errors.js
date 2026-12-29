/** Errors that are safe to show to the person using the plugin. */
export class GitSnapError extends Error {
  /**
   * @param {string} code stable machine-readable code
   * @param {string} message Chinese message shown by the panel
   * @param {Record<string, unknown>} [details] optional structured context
   */
  constructor(code, message, details) {
    super(message)
    this.name = 'GitSnapError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

/** Convert any thrown value to a short, user-facing message. */
export function errorMessage(error, fallback = '操作失败，请稍后重试。') {
  if (error && typeof error.message === 'string' && error.message.trim()) return error.message.trim()
  if (typeof error === 'string' && error.trim()) return error.trim()
  return fallback
}
