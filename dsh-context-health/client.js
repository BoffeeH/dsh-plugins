/**
 * @local/dsh-context-health — Web Client half.
 *
 * A compact, plain-language context-health reminder for the session input area:
 *   - a pill showing only the status word by default (occupancy percentage can
 *     be enabled from the plugin's own settings; the preference is stored in
 *     the Host config, not in browser storage);
 *   - by default, hides DSH's built-in composer context-occupancy ring and its
 *     breakdown panel so the health pill does not duplicate them (can be
 *     turned off from the plugin's own settings);
 *   - a small panel with a cumulative health score, three token figures
 *     (conversation messages, used context, context window), a same-level
 *     "compaction snapshot" detail row under messages, a segmented
 *     occupancy bar, one merged "compression" line (with the removed-token
 *     share of the window when known), and the handoff button (no settings
 *     view inside the panel anymore);
 *   - an alert strip at level 2+ with just the status, the handoff button, and
 *     dismiss.
 *
 * Only `react` is required; the document portal comes from the standard
 * `useDocumentPortal` prop and locale copy from the injected `t`. The UI calls
 * no model, makes no network request, never reads message content, and never
 * sends automatically.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-context-health',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'contextHealth'
    const CONFIG_NAMESPACE = 'dsh-context-health'
    const ROW_CONFIG_KEY = '@local/dsh-context-health#dsh-context-health'
    /** Removed browser-storage key from before the switch moved to Host config. */
    const LEGACY_SHOW_PERCENT_KEY = 'dsh-context-health.showPercent'

    /**
     * Per-session high-water occupancy, persisted only for the diagnostic
     * "session peak" reading in the panel and screen-reader copy. It no longer
     * contributes to the health score. The value is only an integer
     * percentage; no message content is stored.
     */
    const PEAK_STORAGE_PREFIX = 'dsh-context-health.peak.'
    const peakMemory = new Map()
    const peakListeners = new Set()

    /** Delete the old localStorage switch value once this version loads. */
    function clearLegacyShowPercent() {
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_SHOW_PERCENT_KEY)
      } catch (_error) {
        // Blocked storage is harmless: the old key is ignored from now on.
      }
    }

    /** Read one boolean Host-backed setting defensively. */
    function configBoolean(form, field) {
      try {
        const state = form && typeof form.getSnapshot === 'function' ? form.getSnapshot() : null
        if (!state || state.status !== 'ready' || !state.value) return false
        return state.value[field] === true
      } catch (_error) {
        return false
      }
    }

    /** Whether the Host-backed setting asks the pill to show occupancy. */
    function showPercentFromConfig(form) {
      return configBoolean(form, 'showPercent')
    }

    /** Whether the Host-backed setting asks us to hide DSH's built-in meter. */
    function hideBuiltinMeterFromConfig(form) {
      return configBoolean(form, 'hideBuiltinContextMeter')
    }

    /** Follow one boolean Host config field; stays OFF until a ready snapshot arrives. */
    function useConfigBoolean(form, field) {
      const [value, setValue] = React.useState(() => configBoolean(form, field))
      React.useEffect(() => {
        if (!form || typeof form.subscribe !== 'function') {
          setValue(false)
          return undefined
        }
        const sync = () => setValue(configBoolean(form, field))
        sync()
        return form.subscribe(sync)
      }, [form, field])
      return value
    }

    /** Follow the occupancy-percentage switch. */
    function useShowPercent(form) {
      return useConfigBoolean(form, 'showPercent')
    }

    /** Follow the switch that hides DSH's built-in context meter. */
    function useHideBuiltinMeter(form) {
      return useConfigBoolean(form, 'hideBuiltinContextMeter')
    }

    // ---------------------------------------------------------------------
    // Handoff prompt (inserted into the composer; never sent automatically)
    // ---------------------------------------------------------------------

    const HANDOFF_PROMPT_ZH = [
      '请根据当前会话生成一份可以直接粘贴到新会话的交接摘要，供接手的新会话继续工作。要求：',
      '1. 用 Markdown 写，简洁但信息完整，控制在 400 字以内。',
      '2. 必须包含：任务目标与当前进度；已确认的关键事实、决策与原因；已修改或新增的文件及路径；尚未解决的风险与待办；下一步的具体行动。',
      '3. 不要编造未发生的工作；不确定的信息标注“待确认”。',
      '4. 只输出交接摘要，放在一个 Markdown 代码块中，便于整段复制；不要复述本提示，不要调用工具，也不要继续执行任务。',
      '5. 在摘要的最后单独写一行：“以上仅为记录，请不要做任何改动，也不要执行任务或调用工具，等待我的后续指令。”',
    ].join('\n')

    const HANDOFF_PROMPT_EN = [
      'Write a handoff summary for the current session that can be pasted directly into a new session so the next session can continue the work. Requirements:',
      '1. Use Markdown; keep it concise but complete, within 400 words.',
      '2. Include: the goal and current progress; confirmed facts, decisions, and reasons; files changed or added with paths; open risks and remaining to-dos; concrete next actions.',
      '3. Do not invent work that did not happen; mark uncertain items as "to confirm".',
      '4. Output only the handoff summary, inside a single Markdown code block so it can be copied as a whole. Do not repeat this prompt, call tools, or continue the task.',
      '5. End the summary with a separate line: "This is a record only. Do not make any changes, do not run tasks, and do not call tools; wait for my next instruction."',
    ].join('\n')

    // ---------------------------------------------------------------------
    // Locale dictionaries (flat keys; {name} placeholders are filled by t)
    // ---------------------------------------------------------------------

    const zh = {
      'pill.label': '上下文',
      'pill.loading': '…',
      'pill.scoreSuffix': ' 分',
      'pill.percentPrefix': '占用 ',
      'status.0': '健康',
      'status.1': '留意',
      'status.2': '警戒',
      'status.3': '新会话',
      'status.unknown': '未评级',

      'a11y.contextHealth': '上下文健康',
      'a11y.status': '状态：{status}',
      'a11y.occupancy': '占用 {percent}',
      'a11y.occupancyApprox': '占用约 {percent}',
      'a11y.occupancyEstimated': '估算占用约 {percent}',
      'a11y.occupancyUnknown': '占用未知',
      'a11y.peakOccupancy': '本次占用峰值 {percent}%',
      'a11y.usage': '已用 {used} / 窗口 {window}',
      'a11y.messages': '对话消息 {messages}',
      'a11y.messagesPercent': '对话消息 {messages}，占窗口 {percent}%',
      'a11y.score': '健康分 {score}，满分 100',
      'a11y.scorePartial': '健康分不超过 {score}（满分 100，数据未收齐）',
      'a11y.scoreUnknown': '健康分暂时无法计算',
      'a11y.compression': '压缩：{value}',
      'a11y.loading': '读取中',
      'a11y.openPanel': '打开详情',
      'a11y.closePanel': '关闭详情',
      'a11y.sep': '，',
      'a11y.handoff': '插入交接提示到输入框（不会自动发送）',
      'a11y.dismissAlert': '关闭提醒，直到状态变化',

      'alert.status': '上下文健康：{status}',

      'panel.title': '上下文健康',
      'panel.close': '关闭',
      'panel.loading': '读取中…',
      'panel.unrated': '还没收到读数',
      'panel.unratedOccupancy': '占用读数未知，暂不评级',
      'panel.unratedCompression': '还没收到压缩记录',
      'panel.usageLabel': '已用',
      'panel.messagesLabel': '对话消息',
      'panel.snapshotLabel': '压缩快照',
      'panel.scoreLabel': '健康分',
      'panel.compressionLabel': '压缩',
      'panel.percentTitle': '已用 {current}（当前）· 会话峰值 {peak}（仅显示，不计入健康分）',
      'panel.compositionTitle': '组成：系统提示词 {system} · 工具定义 {tools} · 对话消息 {messages}',
      'panel.compositionTitleOther': '组成：系统提示词 {system} · 工具定义 {tools} · 对话消息 {messages} · 其他 {other}',
      'panel.messagesTitle': '对话消息约 {compact}（精确值 {raw}）',
      'panel.messagesTitlePercent': '对话消息约 {compact}（精确值 {raw}，占窗口 {percent}%）',
      'panel.snapshotTitle': '压缩快照约 {compact}（精确值 {raw}）',
      'panel.snapshotTitlePercent': '压缩快照约 {compact}（精确值 {raw}，占窗口 {percent}%）',
      'panel.figuresTitle': '已用 {used} / 窗口 {window}',
      'panel.barAria': '已用约 {percent}%：系统提示词约 {system}、工具定义约 {tools}、对话消息约 {messages}',
      'panel.barAriaOther': '已用约 {percent}%：系统提示词约 {system}、工具定义约 {tools}、对话消息约 {messages}、其他约 {other}',
      'panel.barAriaSimple': '已用约 {percent}%',
      'panel.scoreUnrated': '暂不评分（数据未齐）',

      'score.title': '健康分 {score}/100 · 整段压缩 {compaction} 轮 · 删减 {prune} 条',
      'score.titlePartial': '健康分不超过 {score}/100（数据未收齐，缺失项暂按 0 计）· 整段压缩 {compaction} 轮 · 删减 {prune} 条',
      'score.titleWindow': '健康分 {score}/100 · 整段压缩 {compaction} 轮 · 删减 {prune} 条（占窗口约 {percent}%）',
      'score.titlePartialWindow': '健康分不超过 {score}/100（数据未收齐，缺失项暂按 0 计）· 整段压缩 {compaction} 轮 · 删减 {prune} 条（占窗口约 {percent}%）',

      'compress.full': '整段 {count} 轮',
      'compress.removed': '删减 {count} 条',
      'compress.removedWindow': '删减 {count} 条（占窗口约 {percent}%）',
      'compress.failed': '失败 {count}（不计入）',
      'compress.none': '无',

      'settings.showPercent': '在输入框下方显示占用百分比',
      'settings.description': '打开后，输入框下方的药丸会多显示当前占用百分比；修改后自动保存并立即生效。',
      'settings.hideBuiltinMeter': '隐藏内置的上下文占用环',
      'settings.hideBuiltinMeterDescription': '默认开启。打开后，隐藏输入框下方官方自带的「上下文已用 x%」圆环及其详情面板，避免与健康分的占用读数重复；健康分药丸和其他统计不受影响。',
      'settings.pending': '正在读取设置…如果长时间没有出现，请刷新页面。',
      'settings.unavailable': '当前无法编辑这项设置；请确认插件已启用，然后重试。',
      'settings.readOnly': '当前配置是只读的。',
      'settings.saving': '正在保存…',
      'settings.saved': '已保存',
      'settings.saveFailed': '保存被拒绝，请重试。',
      'settings.saveError': '保存失败',

      'handoff.button': '插入交接提示',
      'handoff.busy': '输入框处理中，暂不能插入',
      'handoff.unavailable': '输入动作不可用',
      'handoff.inserted': '已插入，请自行发送。',
      'handoff.failed': '插入失败，请重试。',
      'handoff.prompt': HANDOFF_PROMPT_ZH,
    }

    const en = {
      'pill.label': 'Context',
      'pill.loading': '…',
      'pill.scoreSuffix': ' pts',
      'pill.percentPrefix': 'occupancy ',
      'status.0': 'Healthy',
      'status.1': 'Watch',
      'status.2': 'Alert',
      'status.3': 'New session',
      'status.unknown': 'Not rated',

      'a11y.contextHealth': 'Context health',
      'a11y.status': 'Status: {status}',
      'a11y.occupancy': 'Occupancy {percent}',
      'a11y.occupancyApprox': 'Occupancy about {percent}',
      'a11y.occupancyEstimated': 'Estimated occupancy about {percent}',
      'a11y.occupancyUnknown': 'Occupancy unknown',
      'a11y.peakOccupancy': 'Peak occupancy this session {percent}%',
      'a11y.usage': 'Used {used} / window {window}',
      'a11y.messages': 'Conversation messages {messages}',
      'a11y.messagesPercent': 'Conversation messages {messages}, {percent}% of the window',
      'a11y.score': 'Health score {score} out of 100',
      'a11y.scorePartial': 'Health score at most {score} out of 100 (data incomplete)',
      'a11y.scoreUnknown': 'Health score unavailable',
      'a11y.compression': 'Compaction: {value}',
      'a11y.loading': 'Loading',
      'a11y.openPanel': 'open details',
      'a11y.closePanel': 'close details',
      'a11y.sep': ', ',
      'a11y.handoff': 'Insert handoff prompt into the composer (never sends automatically)',
      'a11y.dismissAlert': 'Dismiss the alert until the status changes',

      'alert.status': 'Context health: {status}',

      'panel.title': 'Context health',
      'panel.close': 'Close',
      'panel.loading': 'Reading…',
      'panel.unrated': 'No reading yet',
      'panel.unratedOccupancy': 'Occupancy reading unknown; not rated yet',
      'panel.unratedCompression': 'No compaction records yet',
      'panel.usageLabel': 'Used',
      'panel.messagesLabel': 'Messages',
      'panel.snapshotLabel': 'Snapshot',
      'panel.scoreLabel': 'Score',
      'panel.compressionLabel': 'Compaction',
      'panel.percentTitle': 'Used {current} (current) · session peak {peak} (display only; not part of the health score)',
      'panel.compositionTitle': 'Composition: system prompt {system} · tool definitions {tools} · messages {messages}',
      'panel.compositionTitleOther': 'Composition: system prompt {system} · tool definitions {tools} · messages {messages} · other {other}',
      'panel.messagesTitle': 'Messages ~{compact} (exactly {raw})',
      'panel.messagesTitlePercent': 'Messages ~{compact} (exactly {raw}, {percent}% of the window)',
      'panel.snapshotTitle': 'Compaction snapshot ~{compact} (exactly {raw})',
      'panel.snapshotTitlePercent': 'Compaction snapshot ~{compact} (exactly {raw}, {percent}% of the window)',
      'panel.figuresTitle': 'Used {used} / window {window}',
      'panel.barAria': 'About {percent}% used: system prompt ~{system}, tool definitions ~{tools}, conversation messages ~{messages}',
      'panel.barAriaOther': 'About {percent}% used: system prompt ~{system}, tool definitions ~{tools}, conversation messages ~{messages}, other ~{other}',
      'panel.barAriaSimple': 'About {percent}% used',
      'panel.scoreUnrated': 'Not scored yet (data incomplete)',

      'score.title': 'Health score {score}/100 · whole-span compaction {compaction} rounds · pruning {prune} items',
      'score.titlePartial': 'Health score at most {score}/100 (data incomplete; missing factors count as 0) · whole-span compaction {compaction} rounds · pruning {prune} items',
      'score.titleWindow': 'Health score {score}/100 · whole-span compaction {compaction} rounds · pruning {prune} items (about {percent}% of the window)',
      'score.titlePartialWindow': 'Health score at most {score}/100 (data incomplete; missing factors count as 0) · whole-span compaction {compaction} rounds · pruning {prune} items (about {percent}% of the window)',

      'compress.full': 'whole-span ×{count}',
      'compress.removed': 'pruning ×{count}',
      'compress.removedWindow': 'pruning ×{count} (about {percent}% of the window)',
      'compress.failed': 'failed ×{count} (not counted)',
      'compress.none': 'None',

      'settings.showPercent': 'Show occupancy percentage under the composer',
      'settings.description': 'When on, the pill under the composer also shows the current occupancy percentage. Changes save automatically and apply immediately.',
      'settings.hideBuiltinMeter': 'Hide the built-in context meter',
      'settings.hideBuiltinMeterDescription': 'On by default. Hides DSH’s own context-used ring and breakdown panel below the composer so they do not duplicate the health pill; the health pill and other statistics are unaffected.',
      'settings.pending': 'Loading settings… If this does not appear, refresh the page.',
      'settings.unavailable': 'These settings are unavailable right now. Make sure the plugin is enabled and try again.',
      'settings.readOnly': 'This configuration is read-only.',
      'settings.saving': 'Saving…',
      'settings.saved': 'Saved',
      'settings.saveFailed': 'The save was rejected. Please try again.',
      'settings.saveError': 'Save failed',

      'handoff.button': 'Insert handoff prompt',
      'handoff.busy': 'Composer busy; insert unavailable',
      'handoff.unavailable': 'Composer actions unavailable',
      'handoff.inserted': 'Inserted; send it yourself.',
      'handoff.failed': 'Insert failed; retry.',
      'handoff.prompt': HANDOFF_PROMPT_EN,
    }

    // ---------------------------------------------------------------------
    // Styles: host tokens only; every class is prefixed `cth-`.
    // Deliberately compact: header + usage block + compression + handoff. The
    // pill no longer contains a settings view; its only switch lives on the
    // plugin's configuration page.
    // ---------------------------------------------------------------------

    const CSS = `
/* ==========================================================================
   Context Health v2.1 — Hierarchy redesign (Direction A: "Verdict header")
   Health score is the hero (38px, top-left in a tone-tinted full-bleed header);
   the old cumulative-deduction driver line and monotonic note are omitted;
   occupancy is demoted to 18px + a full-width 2px segmented bar under the evidence.
   Host tokens only; no literal hex/rgb; color-mix is token-based.
   Classes are 'cth-' prefixed. Reference for porting into client.js.

   Rubric alignment (itachi R1–R7): score 38px (R2 pass band 32–38; 2.11×
   occupancy 18px); height target ≤240; bar 160×2 = 320px² vs host 240×4 =
   960px², fill no darker than host; alert strip hides while the panel is open.
   ========================================================================== */

/* ---- Status tone map: host Tag tones 1:1 (success / info / warning / danger) ---- */
.cth-anchor,
.cth-panel,
.cth-alert-dock {
  --cth-tone: var(--dsw-alias-label-tertiary);      /* unrated / loading default */
  --cth-tone-soft: 0%;
  --cth-tone-line: 24%;
  --cth-tone-ink: color-mix(in srgb, var(--cth-tone) 76%, var(--dsw-alias-label-primary));
  /* Secondary occupancy accent: 2px high, muted, never darker than the host fill.
     Light: messages fill rel. luminance 0.31 vs host fill 0.29 → contrast 2.79:1
     vs panel (host 3.02:1), so the fill is lighter than the host's, not heavier. */
  --cth-bar-track: color-mix(in srgb, var(--dsw-alias-label-tertiary) 12%, transparent);
  --cth-bar-messages: color-mix(in srgb, var(--dsw-alias-chart-messages) 72%, var(--dsw-alias-chart-system));
  --cth-bar-tools: color-mix(in srgb, var(--dsw-alias-chart-tools) 72%, var(--dsw-alias-chart-system));
  --cth-bar-system: color-mix(in srgb, var(--dsw-alias-chart-system) 70%, var(--dsw-alias-label-tertiary));
}
/* Only rated surfaces take a semantic tone; unrated/loading stay neutral. */
.cth-anchor[data-cth-status='rated'][data-cth-level='0'],
.cth-panel[data-cth-status='rated'][data-cth-level='0'],
.cth-alert-dock[data-cth-level='0'] {
  --cth-tone: var(--dsw-alias-state-success-primary);
  --cth-tone-soft: 10%;
  --cth-tone-line: 28%;
}
.cth-anchor[data-cth-status='rated'][data-cth-level='1'],
.cth-panel[data-cth-status='rated'][data-cth-level='1'],
.cth-alert-dock[data-cth-level='1'] {
  --cth-tone: var(--dsw-alias-state-business-primary);
  --cth-tone-soft: 10%;
  --cth-tone-line: 28%;
}
.cth-anchor[data-cth-status='rated'][data-cth-level='2'],
.cth-panel[data-cth-status='rated'][data-cth-level='2'],
.cth-alert-dock[data-cth-level='2'] {
  --cth-tone: var(--dsw-alias-state-warn-primary);
  --cth-tone-soft: 12%;
  --cth-tone-line: 32%;
}
.cth-anchor[data-cth-status='rated'][data-cth-level='3'],
.cth-panel[data-cth-status='rated'][data-cth-level='3'],
.cth-alert-dock[data-cth-level='3'] {
  --cth-tone: var(--dsw-alias-state-error-primary);
  --cth-tone-soft: 12%;
  --cth-tone-line: 34%;
}

/* ---- Shared: visually hidden title, icon buttons ---- */
.cth-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.cth-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 999px;
  corner-shape: round;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
  transition: background-color 120ms var(--ds-ease-in-out), color 120ms var(--ds-ease-in-out);
}
.cth-icon-btn svg {
  width: 14px;
  height: 14px;
}
@media (hover: hover) {
  .cth-icon-btn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.cth-icon-btn:active {
  background: var(--dsw-alias-interactive-bg-active);
}
.cth-icon-btn:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
/* ---- Pill (dock): ring = health score; compact score on the face; optional % ---- */
.cth-anchor {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
}
.cth-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  padding: 1px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-variant-numeric: tabular-nums;
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms var(--ds-ease-in-out);
}
.cth-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.cth-pill[aria-expanded='true'] {
  background: color-mix(in srgb, var(--cth-tone) 8%, transparent);
}
.cth-pill:active {
  background: color-mix(in srgb, var(--cth-tone) 11%, transparent);
}
@media (hover: hover) {
  .cth-pill:hover {
    background: color-mix(in srgb, var(--cth-tone) 7%, transparent);
  }
}
.cth-pill:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.cth-reading {
  display: block;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cth-part {
  white-space: nowrap;
}
.cth-label {
  color: var(--dsw-alias-label-tertiary);
}
.cth-sep {
  margin: 0 3px;
  color: var(--dsw-alias-label-tertiary);
}
.cth-status {
  color: var(--dsw-alias-label-secondary);
}
.cth-anchor[data-cth-level='2'] .cth-status,
.cth-anchor[data-cth-level='3'] .cth-status {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.cth-anchor[data-cth-status='unrated'] .cth-status {
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
}
/* Score on the pill face: 13px/600 primary, after the status word (e.g. 留意 46) */
.cth-pill-score {
  display: inline-block;
  margin-left: 3px;
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.cth-percent {
  color: var(--dsw-alias-label-secondary);
}
.cth-loading-text {
  color: var(--dsw-alias-label-secondary);
}
.cth-ring-track {
  fill: none;
  stroke: var(--dsw-alias-border-l3);
  stroke-width: 2;
}
.cth-ring-fill {
  fill: none;
  stroke: var(--cth-tone-ink);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke-dasharray 240ms var(--ds-ease-in-out), stroke 160ms var(--ds-ease-in-out);
}
@media (max-width: 560px) {
  .cth-reading .cth-label,
  .cth-reading .cth-label + .cth-sep {
    display: none;
  }
}

/* ---- Panel shell: host menu surface + elevation, same anchor machinery ---- */
.cth-panel {
  --cth-score-size: 38px;
  --cth-score-line: 40px;
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: min(320px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  padding: 12px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent), inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);
  animation: cth-panel-in 150ms var(--ds-ease-in-out);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  cursor: default;
  max-height: calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)));
  overflow-x: hidden;
  overflow-y: auto;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: anchor(left);
  right: 12px;
  position-try-fallbacks: --cth-ctx-window, --cth-ctx-opposite, --cth-ctx-wide-opposite, --cth-ctx-tall, --cth-ctx-viewport;
  align-self: end;
  justify-self: start;
  height: fit-content;
  min-height: 0;
  margin: 0;
}
@keyframes cth-panel-in {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}
@position-try --cth-ctx-window {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: 12px;
  right: 12px;
  margin: 0;
  align-self: safe end;
  justify-self: safe end;
}
@position-try --cth-ctx-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  align-self: start;
}
@position-try --cth-ctx-wide-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  left: 12px;
  right: 12px;
  align-self: start;
  justify-self: safe end;
}
@position-try --cth-ctx-tall {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: 12px;
  left: anchor(left);
  right: 12px;
  margin: 0;
  align-self: safe start;
  justify-self: start;
}
@position-try --cth-ctx-viewport {
  position-area: none;
  inset: max(12px, var(--dsh-frame-overlay-top, 12px)) 12px 12px;
  margin: 0;
  align-self: safe start;
  justify-self: safe end;
}
.cth-panel:focus {
  outline: none;
}

/* ---- ZONE 1 — VERDICT: full-bleed tone-tinted header (score + status + close) ---- */
.cth-verdict {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: -12px -12px 12px;
  padding: 8px 12px 7px;
  border: 0;
  border-bottom: 1px solid color-mix(in srgb, var(--cth-tone) calc(var(--cth-tone-line) * 0.55), transparent);
  border-radius: var(--dsw-radius-lg) var(--dsw-radius-lg) 0 0;
  background:
    radial-gradient(115% 140% at 0% 0%,
      color-mix(in srgb, var(--cth-tone) calc(var(--cth-tone-soft) + 5%), transparent) 0%,
      transparent 68%),
    linear-gradient(180deg,
      color-mix(in srgb, var(--cth-tone) var(--cth-tone-soft), transparent) 0%,
      color-mix(in srgb, var(--cth-tone) calc(var(--cth-tone-soft) * 0.55), transparent) 100%);
  transition: background-color 160ms var(--ds-ease-in-out), border-color 160ms var(--ds-ease-in-out);
}
.cth-verdict-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  min-height: 24px;
}
.cth-verdict-label {
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.cth-verdict-heading {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.cth-head-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
  margin: 0 -4px 0 0;
}
.cth-verdict-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  min-height: var(--cth-score-line);
}
.cth-verdict-score {
  display: inline-flex;
  align-items: baseline;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cth-score-num {
  font-size: var(--cth-score-size);
  line-height: var(--cth-score-line);
  font-weight: 600;
  letter-spacing: -0.04em;
}
.cth-score-none {
  font-size: 30px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  letter-spacing: 0;
}
.cth-score-le {
  font-size: 24px;
  line-height: var(--cth-score-line);
  font-weight: 500;
  margin-right: 1px;
}
.cth-score-unit {
  margin-left: 6px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--dsw-alias-label-secondary);
}
.cth-verdict-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex: none;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.cth-verdict-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--cth-tone-ink);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cth-tone) 13%, transparent);
}

.cth-panel[data-cth-status='unrated'] .cth-verdict {
  border-bottom: 1px dashed var(--dsw-alias-border-l3);
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 5%, transparent);
}
.cth-panel[data-cth-status='unrated'] .cth-verdict-status {
  color: var(--dsw-alias-label-secondary);
}
.cth-panel[data-cth-status='unrated'] .cth-verdict-dot {
  background: var(--dsw-alias-label-tertiary);
  box-shadow: none;
}
.cth-panel[data-cth-state='loading'] .cth-verdict {
  border-bottom: 1px dashed var(--dsw-alias-border-l3);
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 4%, transparent);
}
.cth-panel[data-cth-state='loading'] .cth-verdict-status {
  font-size: 13px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}

/* ---- ZONE 2 — EVIDENCE: occupancy (18px), total/window (13px), 2px×160 muted bar, messages (13px) ---- */
.cth-ctx {
  margin-top: 0;
  padding-top: 1px;
  min-width: 0;
}
.cth-ctx-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}
.cth-ctx-left {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.cth-ctx-label {
  font-size: 12px;
  line-height: 24px;
  color: var(--dsw-alias-label-secondary);
}
.cth-ctx-percent {
  font-size: 18px;
  line-height: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.cth-ctx-figures {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cth-tilde {
  font-size: 12px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
  margin-right: 1px;
}
.cth-slash {
  margin: 0 2px;
  font-weight: 400;
  color: var(--dsw-alias-label-tertiary);
}

/* Occupancy bar: full content width × 2px, so the fill matches the displayed percent. */
.cth-ctx-bar {
  display: flex;
  gap: 0;
  width: 100%;
  max-width: 100%;
  height: 2px;
  margin-top: 4px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--cth-bar-track);
  overflow: hidden;
}
.cth-ctx-seg {
  flex: none;
  height: 100%;
  border-radius: 1px;
}
.cth-ctx-seg-system {
  background: var(--cth-bar-system);
}
.cth-ctx-seg-tools {
  background: var(--cth-bar-tools);
}
.cth-ctx-seg-messages {
  background: var(--cth-bar-messages);
}
.cth-ctx-seg-other,
.cth-ctx-seg-total {
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 65%, transparent);
}

/* Third figure: 对话消息 value 13px, right-aligned with the total/window pair */
.cth-msg-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
  margin-top: 6px;
}
.cth-msg {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.cth-msg-swatch {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--cth-bar-messages);
}
.cth-msg-value {
  margin-left: auto;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cth-msg-percent {
  margin-left: 2px;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cth-msg-line[data-missing] .cth-msg-value {
  font-size: 13px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}
/* Retained compaction snapshot: same-level detail under 对话消息, never a bar
   segment. Its dot uses the warning token so it cannot be mistaken for the
   blue messages dot; the figures keep the messages row's type scale. */
.cth-snapshot-line {
  margin-top: 2px;
}
.cth-snapshot-swatch {
  background: var(--dsw-alias-state-warn-primary);
}
.cth-snapshot-line[data-missing] .cth-msg-percent {
  font-size: 13px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}

/* ---- Quiet reference line + ZONE 3 action row ---- */
.cth-compression {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  margin-top: 9px;
  font-size: 12px;
  line-height: 18px;
}
.cth-compression-label {
  flex: none;
  color: var(--dsw-alias-label-secondary);
}
.cth-compression-value {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.cth-compression-part {
  white-space: normal;
  overflow-wrap: anywhere;
}
.cth-compression-sep {
  white-space: pre;
}
.cth-compression[data-none] .cth-compression-value,
.cth-compression[data-missing] .cth-compression-value {
  color: var(--dsw-alias-label-secondary);
  font-weight: 400;
}
.cth-handoff-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);
}
.cth-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--cth-tone) 16%, transparent);
  border-radius: calc(var(--dsw-radius-sm) + 2px);
  background: color-mix(in srgb, var(--cth-tone) 6%, transparent);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms var(--ds-ease-in-out), border-color 120ms var(--ds-ease-in-out);
}
.cth-action-btn svg {
  width: 14px;
  height: 14px;
  flex: none;
  color: var(--cth-tone-ink);
}
@media (hover: hover) {
  .cth-action-btn:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--cth-tone) 24%, transparent);
    background: color-mix(in srgb, var(--cth-tone) 10%, transparent);
  }
}
.cth-action-btn:active:not(:disabled) {
  background: color-mix(in srgb, var(--cth-tone) 14%, transparent);
}
.cth-action-btn:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.cth-action-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.cth-feedback {
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.cth-feedback-ok {
  color: var(--dsw-alias-label-secondary);
}
.cth-feedback-error {
  padding-left: 6px;
  border-left: 2px solid var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.cth-handoff-reason-inline {
  flex: 0 1 auto;
  max-width: 100%;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.cth-loading {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

/* ---- Alert strip: score LEADS (19px/600) then status (14px/500), not a chip ---- */
.cth-alert-dock {
  box-sizing: border-box;
  width: calc(
    100% -
    var(--dsh-composer-side-clearance, 16px) -
    var(--dsh-composer-side-clearance, 16px) -
    var(--dsh-composer-dock-inset, 8px) -
    var(--dsh-composer-dock-inset, 8px) -
    var(--dsh-composer-dock-inset, 8px) -
    var(--dsh-composer-dock-inset, 8px)
  );
  margin: 0 auto;
}
.cth-alert-bar {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: calc(var(--dsh-composer-card-max-width, 816px) - 4 * var(--dsh-composer-dock-inset, 8px));
  min-height: 36px;
  margin: 0 auto;
  padding: 4px 4px 4px 10px;
  border: 0;
  --dsw-elevation-stroke-color: var(--cth-tone-ink);
  border-radius: var(--dsw-radius-md);
  box-shadow: var(--dsw-elevation-panel);
  animation: cth-strip-in 150ms var(--ds-ease-in-out);
}
.cth-alert-bar::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  border-radius: inherit;
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  content: '';
  pointer-events: none;
}
@keyframes cth-strip-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.cth-alert-announce {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
}
.cth-alert-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  corner-shape: round;
  background: color-mix(in srgb, var(--cth-tone) var(--cth-tone-soft), transparent);
  color: var(--cth-tone-ink);
}
.cth-alert-icon svg {
  width: 14px;
  height: 14px;
}
.cth-strip-score {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  flex: none;
  white-space: nowrap;
}
.cth-strip-score-label {
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.cth-strip-score-value {
  font-size: 19px;
  line-height: 24px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.cth-strip-sep {
  flex: none;
  margin: 0 1px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.cth-alert-status {
  min-width: 0;
  overflow: hidden;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cth-alert-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: none;
}
.cth-alert-actions .cth-feedback,
.cth-alert-actions .cth-handoff-reason-inline {
  flex: 0 1 auto;
  max-width: 100%;
}
/* R4: while the panel is open the alert strip steps aside entirely — the panel
   carries score, status, handoff and close. visibility:hidden keeps the strip's
   36px footprint so the composer never jumps; the strip returns on close. */
html:has(.cth-panel) .cth-alert-dock {
  visibility: hidden;
}
@media (max-width: 560px) {
  .cth-alert-bar {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .cth-alert-announce {
    flex: 1 1 100%;
  }
  .cth-alert-actions {
    flex: 1 1 100%;
    justify-content: flex-end;
  }
}

/* ---- Narrow widths + reduced motion ---- */
@media (max-width: 359px) {
  .cth-panel {
    padding-inline: 10px;
    --cth-score-size: 36px;
    --cth-score-line: 38px;
  }
  .cth-verdict {
    margin-inline: -10px;
    padding-inline: 10px;
  }
  .cth-verdict-label {
    letter-spacing: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cth-pill,
  .cth-panel,
  .cth-pill .cth-ring-fill,
  .cth-verdict,
  .cth-icon-btn,
  .cth-action-btn,
  .cth-alert-bar {
    transition: none;
    animation: none;
  }
  .cth-ring-fill {
    transition: none;
  }
}

    `

    // The moved switch lives on the plugin's own configuration page, outside the
    // composer slot, so it carries its own scoped styles.
    const SETTINGS_CSS = `
.cth-settings {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 0;
}
.cth-settings .cth-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  min-height: 32px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms var(--ds-ease-in-out);
}
@media (hover: hover) {
  .cth-settings .cth-setting-row:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.cth-settings .cth-setting-row:disabled {
  opacity: 0.65;
  cursor: default;
}
.cth-settings .cth-setting-row:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.cth-settings .cth-setting-label {
  min-width: 0;
}
.cth-settings .cth-switch {
  position: relative;
  flex: none;
  width: 32px;
  height: 18px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-interactive-bg-hover);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2);
  transition: background-color 120ms var(--ds-ease-in-out);
}
.cth-settings .cth-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-label-secondary);
  transition: transform 120ms var(--ds-ease-in-out), background-color 120ms var(--ds-ease-in-out);
}
.cth-settings .cth-setting-row[aria-checked='true'] .cth-switch {
  background: var(--dsw-alias-brand-primary);
  box-shadow: none;
}
.cth-settings .cth-setting-row[aria-checked='true'] .cth-switch-thumb {
  transform: translateX(14px);
  background: var(--dsw-alias-bg-base);
}
.cth-settings .cth-settings-desc,
.cth-settings .cth-settings-muted,
.cth-settings .cth-settings-error,
.cth-settings .cth-settings-success {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
}
.cth-settings .cth-settings-desc,
.cth-settings .cth-settings-muted {
  color: var(--dsw-alias-label-secondary);
}
.cth-settings .cth-settings-error {
  color: var(--dsw-alias-state-error-primary);
}
.cth-settings .cth-settings-success {
  color: var(--dsw-alias-state-success-primary);
}
@media (prefers-reduced-motion: reduce) {
  .cth-settings .cth-setting-row,
  .cth-settings .cth-switch,
  .cth-settings .cth-switch-thumb {
    transition: none;
    animation: none;
  }
}
    `

    // Rendered only while the "hide built-in context meter" setting is on.
    // DSH's own ContextMeter (ui-conversation) is the only direct <span> child
    // of the composer dock that owns a dialog trigger; plugin entries live
    // inside display:contents slot anchors. The aria-label rules also cover a
    // breakdown panel that was already open when the setting changed.
    const HIDE_BUILTIN_METER_CSS = `
[data-composer-dock] > span:not([data-context-health-pill]):has(> button[aria-haspopup='dialog']),
[data-composer-dock] button[aria-label^='上下文已用 '],
[data-composer-dock] button[aria-label$=' of context used'],
[role='dialog'][aria-label='上下文已用'],
[role='dialog'][aria-label='of context used'] {
  display: none !important;
}
    `

    // ---------------------------------------------------------------------
    // Pure model derivation (defensive against absent/malformed projections)
    // ---------------------------------------------------------------------

    const ZERO_COUNTS = Object.freeze({
      completedCompactions: 0,
      failedCompactions: 0,
      prunedToolResults: 0,
      compactionShadowedTokens: 0,
      prunedTokens: 0,
      prunedRemovedTokens: 0,
    })
    const HEALTH_FIELDS = Object.freeze([
      'completedCompactions',
      'failedCompactions',
      'prunedToolResults',
      'compactionShadowedTokens',
      'prunedTokens',
      'prunedRemovedTokens',
    ])

    function isRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    function safeCount(value) {
      return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
    }

    function nonNegativeNumber(value) {
      return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
    }

    function positiveNumber(value) {
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
    }

    function normalizeHealth(value) {
      if (!isRecord(value)) return null
      for (const field of HEALTH_FIELDS) {
        if (!Object.prototype.hasOwnProperty.call(value, field)) return null
      }
      return {
        completedCompactions: safeCount(value.completedCompactions),
        failedCompactions: safeCount(value.failedCompactions),
        prunedToolResults: safeCount(value.prunedToolResults),
        compactionShadowedTokens: safeCount(value.compactionShadowedTokens),
        prunedTokens: safeCount(value.prunedTokens),
        prunedRemovedTokens: safeCount(value.prunedRemovedTokens),
      }
    }

    function normalizeBreakdown(value) {
      if (!isRecord(value)) return null
      const systemTokens = nonNegativeNumber(value.systemTokens)
      const toolsTokens = nonNegativeNumber(value.toolsTokens)
      const messageTokens = nonNegativeNumber(value.messageTokens)
      if (systemTokens === null || toolsTokens === null || messageTokens === null) return null
      return { systemTokens, toolsTokens, messageTokens }
    }

    /**
     * Normalize the `contextSnapshots` wire view. Missing or malformed data
     * (an older cached projection, a host without the new unit, or a damaged
     * entry) returns null so the panel shows — instead of a fabricated 0.
     */
    function normalizeSnapshots(value) {
      if (!isRecord(value) || !Array.isArray(value.snapshots)) return null
      const snapshots = []
      let tokens = 0
      for (const entry of value.snapshots) {
        if (!isRecord(entry)) return null
        const seq = entry.seq
        const count = entry.tokens
        if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) return null
        if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return null
        const safe = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(count))
        tokens = Math.min(Number.MAX_SAFE_INTEGER, tokens + safe)
        snapshots.push({ seq, tokens: safe })
      }
      return { snapshots, tokens }
    }

    // ---------------------------------------------------------------------
    // Cumulative-risk health model (0–100 health; only worsens)
    // ---------------------------------------------------------------------
    //
    // The score is a single global Weibull/stretched-exponential survival curve
    // of a cumulative, unbounded raw risk:
    //
    //   health = 100 × exp(−(rawRisk / RISK_SCALE) ^ RISK_SHAPE)
    //
    // There is no piecewise linear region and no max(0, …) clamp. RISK_SCALE
    // and RISK_SHAPE are the only global curve parameters.
    //
    // Inputs:
    //   - completed whole-span compactions (cumulative, incl. inherited):
    //     0/1/2/3/4/5 → 0/15/30/63/120/140, then +20 per extra round.
    //   - removed old tool-output text: linear in the net heuristic tokens
    //     actually removed (the middle cut from each pruned tool result),
    //     capped at 25 once one full window has been removed cumulatively.
    //   - failed compactions are display-only and never contribute.
    //
    // Occupancy, session peak, and context-window pressure are display-only.
    // They are deliberately NOT part of the health score: reaching a full
    // window or a high occupancy is a capacity/cost condition, not evidence
    // that model quality has degraded.
    //
    // Bands remain 健康 ≥80 / 留意 60–79 / 警戒 26–59 / 新会话 ≤25.
    //
    // Monotonicity (fixed window): completed compaction counts and removed
    // token totals are non-decreasing, so raw risk only grows and health never
    // rises. A model/window switch re-prices the removal ratio.
    const HEALTH_SCORE_MIN = Object.freeze({ healthy: 80, watch: 60, alert: 26 })
    /** Display-only conservative peak after any whole-span compaction. */
    const PEAK_DISPLAY_FLOOR = 69
    /** Raw cumulative points by completed whole-span compaction count (0..5). */
    const COMPACTION_POINTS_BY_COUNT = Object.freeze([0, 15, 30, 63, 120, 140])
    const COMPACTION_EXTRA_POINTS = 20
    /**
     * Linear pruning weight: raw risk points per 1% of the context window
     * removed from old tool-output text. The evidence's primary unit is the
     * pre-deletion context: 0.20 points per 1% removed (15 / 72.9% median
     * compaction, CompactionBench). The plugin can cheaply use the model window,
     * so this is the window-unit reference at roughly 80% prompt occupancy:
     * 0.20 / 0.8 = 0.25. It is an evidence-guided prior, not a performance law.
     */
    const PRUNE_RISK_PER_WINDOW_PERCENT = 0.25
    /** One full window of cumulative removed text reaches the old 25 ceiling. */
    const PRUNE_RISK_CAP = 25
    /** Global curve: health = 100 × exp(−(raw / scale) ^ shape). */
    const RISK_SCALE = 60
    const RISK_SHAPE = 5 / 3

    /** Cumulative whole-span compaction points; no upper cap, failed rounds excluded. */
    function compactionPoints(count) {
      const safe = safeCount(count)
      const last = COMPACTION_POINTS_BY_COUNT.length - 1
      if (safe <= last) return COMPACTION_POINTS_BY_COUNT[safe]
      return COMPACTION_POINTS_BY_COUNT[last] + (safe - last) * COMPACTION_EXTRA_POINTS
    }

    /**
     * Linear tool-output pruning points from the net removed token mass,
     * expressed as a percentage of the current context window, capped at 25.
     */
    function prunePoints(removedTokens, contextWindow) {
      if (typeof removedTokens !== 'number' || !Number.isFinite(removedTokens) || removedTokens <= 0) return 0
      if (typeof contextWindow !== 'number' || !Number.isFinite(contextWindow) || contextWindow <= 0) return null
      const windowPercent = (removedTokens / contextWindow) * 100
      return Math.min(PRUNE_RISK_CAP, windowPercent * PRUNE_RISK_PER_WINDOW_PERCENT)
    }

    /**
     * Global stretched-exponential health curve. No piecewise regions and no
     * max clamp; for any practical finite rawRisk the score stays positive.
     */
    function healthForRawRisk(rawRisk) {
      if (typeof rawRisk !== 'number' || !Number.isFinite(rawRisk) || rawRisk <= 0) return 100
      return 100 * Math.exp(-Math.pow(rawRisk / RISK_SCALE, RISK_SHAPE))
    }

    /** Effective deduction is simply 100 − health; it approaches 100, never exceeds it. */
    function effectiveRiskPoints(rawRisk) {
      return 100 - healthForRawRisk(rawRisk)
    }

    /**
     * The integer shown to people: round normally, but never claim a perfect
     * 100 before the score has actually reached 100 (99.7 → 99, 100 → 100).
     */
    function displayScore(score) {
      if (typeof score !== 'number' || !Number.isFinite(score)) return null
      const clamped = Math.min(100, Math.max(0, score))
      const rounded = Math.round(clamped)
      if (clamped < 100 && rounded === 100) return 99
      return rounded
    }

    function formatScoreValue(score) {
      const value = displayScore(score)
      return value === null ? '—' : String(value)
    }

    /** Integer health score → level. 100–80 healthy, 79–60 watch, 59–26 alert, ≤25 new session. */
    function levelForScore(score) {
      if (score >= HEALTH_SCORE_MIN.healthy) return 0
      if (score >= HEALTH_SCORE_MIN.watch) return 1
      if (score >= HEALTH_SCORE_MIN.alert) return 2
      return 3
    }

    function normalizePeak(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      if (value <= 0) return null
      return Math.min(100, Math.max(1, Math.round(value)))
    }

    function peakStorageKey(sessionId) {
      return PEAK_STORAGE_PREFIX + String(sessionId === null || sessionId === undefined ? 'default' : sessionId)
    }

    /** Read the persisted high-water for a session; memory and storage are merged. */
    function readStoredPeak(sessionId) {
      if (sessionId === null || sessionId === undefined) return null
      let stored = null
      try {
        if (typeof localStorage !== 'undefined') stored = normalizePeak(Number(localStorage.getItem(peakStorageKey(sessionId))))
      } catch (_error) {
        stored = null
      }
      const memory = normalizePeak(peakMemory.get(String(sessionId)))
      return Math.max(stored ?? 0, memory ?? 0) || null
    }

    /** Persist only increases; notify both surfaces so every model sees the same peak. */
    function writeStoredPeak(sessionId, value) {
      // Never persist before the slot provides a real session id: a "default"
      // key could leak one session's peak into the next one.
      if (sessionId === null || sessionId === undefined) return
      const next = normalizePeak(value)
      if (next === null) return
      const key = String(sessionId)
      const previous = readStoredPeak(sessionId)
      if (previous !== null && next <= previous) return
      peakMemory.set(key, next)
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(peakStorageKey(sessionId), String(next))
      } catch (_error) {
        // Blocked storage: the in-memory high-water still keeps the current page monotonic.
      }
      peakListeners.forEach((listener) => {
        try { listener() } catch (_error) { /* a dead listener must not break persistence */ }
      })
    }

    /** Subscribe to high-water changes and return the stored value for this session. */
    function usePeakPercent(sessionId) {
      const [, setTick] = React.useState(0)
      React.useEffect(() => {
        const listener = () => setTick((value) => value + 1)
        peakListeners.add(listener)
        return () => { peakListeners.delete(listener) }
      }, [])
      return readStoredPeak(sessionId)
    }

    /**
     * Derive everything the surfaces display from the projection values plus
     * the persisted diagnostic peak.
     *
     * Occupancy uses `projectedTokens ?? pressureTokens`; when both are absent
     * and all three breakdown figures are valid, it falls back to their sum.
     * Window unknown/non-positive means no current percentage.
     *
     * The health score is compaction rounds + linear removed-token pruning.
     * Occupancy and peak are display-only. The window is needed only to turn
     * removed tokens into a percentage for the pruning term; if it is missing
     * while removed tokens exist, the score stays unrated rather than guessing.
     */
    function deriveModel(healthRaw, pressureRaw, breakdownRaw, storedPeakRaw, snapshotsRaw) {
      const health = normalizeHealth(healthRaw)
      const hasHealth = health !== null
      const counts = health ?? ZERO_COUNTS

      const pressure = isRecord(pressureRaw) ? pressureRaw : null
      const breakdown = normalizeBreakdown(breakdownRaw)
      const snapshots = normalizeSnapshots(snapshotsRaw)
      const contextWindow = pressure === null ? null : positiveNumber(pressure.contextWindow)
      const projectedTokens = pressure === null ? null : nonNegativeNumber(pressure.projectedTokens)
      const pressureTokens = pressure === null ? null : nonNegativeNumber(pressure.pressureTokens)

      let used = null
      let source = null
      if (projectedTokens !== null) {
        used = projectedTokens
        source = 'projected'
      } else if (pressureTokens !== null) {
        used = pressureTokens
        source = 'pressure'
      } else if (breakdown !== null) {
        used = breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens
        source = 'breakdown'
      }

      let percent = null
      if (used !== null && contextWindow !== null) {
        const rounded = Math.min(100, Math.round((used / contextWindow) * 100))
        percent = Number.isFinite(rounded) && rounded >= 0 ? rounded : null
      }

      const approximate = source === 'projected' || source === 'breakdown'
      const breakdownTotal = breakdown === null
        ? null
        : breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens
      const messagesPercent = breakdown === null || contextWindow === null
        ? null
        : Math.min(100, Math.round((breakdown.messageTokens / contextWindow) * 100))

      // Current retained compaction snapshots: a subset of conversation
      // messages. Missing/malformed snapshot projection stays null (—), while
      // a valid empty list is a real 0%. One decimal keeps small snapshots
      // meaningful; the share is display-only and never enters the bar.
      const snapshotTokens = snapshots === null ? null : snapshots.tokens
      let snapshotPercent = null
      if (snapshotTokens !== null && contextWindow !== null) {
        const rounded = percentOneDecimal(snapshotTokens, contextWindow)
        snapshotPercent = rounded === null ? null : Math.min(100, rounded)
      }

      // Share of the current window represented by the cumulative tokens
      // actually removed by pruning. Only meaningful once pruning exists and
      // only when the window is known; otherwise the old copy stays as-is.
      const prunedRemovedPercent = hasHealth && contextWindow !== null && counts.prunedToolResults > 0
        ? percentOneDecimal(counts.prunedRemovedTokens, contextWindow)
        : null

      // Display-only high-water occupancy: current reading, persisted peak,
      // and the conservative floor implied by any completed compaction.
      const storedPeak = normalizePeak(storedPeakRaw)
      const peaks = []
      if (percent !== null) peaks.push(percent)
      if (storedPeak !== null) peaks.push(storedPeak)
      if (hasHealth && counts.completedCompactions > 0) peaks.push(PEAK_DISPLAY_FLOOR)
      const peakPercent = peaks.length > 0 ? Math.max(...peaks) : null

      const compaction = hasHealth ? compactionPoints(counts.completedCompactions) : null
      const prune = hasHealth ? prunePoints(counts.prunedRemovedTokens, contextWindow) : null
      const rawRiskPoints = (compaction ?? 0) + (prune ?? 0)
      const riskPoints = effectiveRiskPoints(rawRiskPoints)
      // No hard clamp: the score is 100 minus the bounded effective deduction.
      const scoreCandidate = healthForRawRisk(rawRiskPoints)
      const displayCandidate = displayScore(scoreCandidate)
      // The removed-token term cannot be priced without a window; do not guess.
      const riskIncomplete = hasHealth && prune === null && counts.prunedRemovedTokens > 0
      const statusKnown = hasHealth && !riskIncomplete
      const score = statusKnown ? scoreCandidate : null
      // Rate the same integer people see, so the label can never contradict the score.
      const level = statusKnown ? levelForScore(displayCandidate) : 0
      const scorePartial = false

      // "First frame": no health unit and no occupancy source yet.
      const ready = hasHealth || used !== null || breakdown !== null || storedPeak !== null

      return {
        health: counts,
        hasHealth,
        breakdown,
        breakdownTotal,
        contextWindow,
        used,
        source,
        percent,
        peakPercent,
        approximate,
        messages: breakdown === null ? null : breakdown.messageTokens,
        messagesPercent,
        snapshots,
        snapshotTokens,
        snapshotPercent,
        prunedRemovedPercent,
        compactionPoints: compaction,
        prunePoints: prune,
        rawRiskPoints,
        riskPoints,
        score,
        scorePartial,
        level,
        statusKnown,
        ready,
      }
    }

    function useHealthModel(useProjection, sessionId) {
      const health = useProjection('contextHealth')
      const pressure = useProjection('contextPressure')
      const breakdown = useProjection('contextBreakdown')
      const snapshots = useProjection('contextSnapshots')
      const storedPeak = usePeakPercent(sessionId)
      const model = deriveModel(health, pressure, breakdown, storedPeak, snapshots)
      React.useEffect(() => {
        if (model.peakPercent !== null && (storedPeak === null || model.peakPercent > storedPeak)) {
          writeStoredPeak(sessionId, model.peakPercent)
        }
      }, [model.peakPercent, sessionId, storedPeak])
      return model
    }

    // ---------------------------------------------------------------------
    // Formatting and compact copy helpers
    // ---------------------------------------------------------------------

    function groupDigits(value) {
      const n = Math.max(0, Math.round(Number(value) || 0))
      return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }

    /** Compact token reading: 2.5K, 523K, 1M (never "1000K"). */
    function compactTokens(value) {
      const n = Math.max(0, Math.round(Number(value) || 0))
      if (n < 1_000) return String(n)
      if (n < 1_000_000) {
        const k = n / 1_000
        const text = k >= 100 ? String(Math.round(k)) : String(Math.round(k * 10) / 10)
        return text === '1000' ? '1M' : text + 'K'
      }
      const m = n / 1_000_000
      return (m >= 100 ? String(Math.round(m)) : String(Math.round(m * 10) / 10)) + 'M'
    }

    /**
     * Percentage with one decimal, rounded half up. Returns null when the
     * operands cannot produce a finite non-negative share.
     */
    function percentOneDecimal(tokens, contextWindow) {
      if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens < 0) return null
      if (typeof contextWindow !== 'number' || !Number.isFinite(contextWindow) || contextWindow <= 0) return null
      const value = (tokens / contextWindow) * 100
      if (!Number.isFinite(value)) return null
      return Math.round(value * 10 + Number.EPSILON) / 10
    }

    /** Fixed one-decimal percentage text used by the compression copy. */
    function formatPercent1(value) {
      return value.toFixed(1)
    }

    /** Visible percentage; `~` marks projected/fallback estimates. */
    function percentText(model) {
      if (model.percent === null) return '—'
      return (model.approximate && model.percent > 0 ? '~' : '') + model.percent + '%'
    }

    function usageTextParts(model) {
      const used = model.used === null
        ? '—'
        : (model.approximate && model.used > 0 ? '~' : '') + compactTokens(model.used)
      const window = model.contextWindow === null ? '—' : compactTokens(model.contextWindow)
      return { used, window }
    }

    /** "~606K / 1M"; "— / —" when both sides are unknown (keeps the hero stable). */
    function usageFigures(model) {
      const parts = usageTextParts(model)
      return parts.used + ' / ' + parts.window
    }

    /** Raw grouped "used / window" hover title, with labels; omitted when both are unknown. */
    function figuresTitle(model, t) {
      if (model.used === null && model.contextWindow === null) return undefined
      return t('panel.figuresTitle', {
        used: model.used === null ? '—' : groupDigits(model.used),
        window: model.contextWindow === null ? '—' : groupDigits(model.contextWindow),
      })
    }

    /** Conversation-message component from the breakdown; "—" when the breakdown is unavailable. */
    function messagesText(model) {
      if (model.messages === null) return '—'
      return model.messages === 0 ? '0' : '~' + compactTokens(model.messages)
    }

    /** Message hover title: compact + exact raw count; omitted when unknown. */
    function messagesTitle(model, t) {
      if (model.messages === null) return undefined
      return t(model.messagesPercent === null ? 'panel.messagesTitle' : 'panel.messagesTitlePercent', {
        compact: compactTokens(model.messages),
        raw: groupDigits(model.messages),
        percent: model.messagesPercent === null ? '—' : model.messagesPercent,
      })
    }

    /** Snapshot token reading: "—" when the projection is absent; "~0" for a real empty list. */
    function snapshotText(model) {
      if (model.snapshotTokens === null) return '—'
      return '~' + compactTokens(model.snapshotTokens)
    }

    /**
     * Snapshot share of the window: "—" when unknown, "0%" for no snapshot,
     * otherwise one decimal (e.g. 0.7%), so small retained snapshots show up.
     */
    function snapshotPercentText(model) {
      if (model.snapshotPercent === null) return '—'
      if (model.snapshotTokens === 0) return '0%'
      return formatPercent1(model.snapshotPercent) + '%'
    }

    /** Snapshot hover title: compact + exact raw count; omitted when unknown. */
    function snapshotTitle(model, t) {
      if (model.snapshotTokens === null) return undefined
      const percent = model.snapshotPercent === null
        ? '—'
        : snapshotPercentText(model).replace('%', '')
      return t(model.snapshotPercent === null ? 'panel.snapshotTitle' : 'panel.snapshotTitlePercent', {
        compact: compactTokens(model.snapshotTokens),
        raw: groupDigits(model.snapshotTokens),
        percent,
      })
    }

    /** One-decimal pruning share from a model; null when absent or unknown. */
    function prunedRemovedShare(model) {
      const value = model === null || model === undefined ? null : model.prunedRemovedPercent
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    }

    /** Health score text; a leading ≤ marks an upper bound when data is incomplete. */
    function scoreText(model) {
      if (model.score === null) return '—'
      return (model.scorePartial ? '≤' : '') + formatScoreValue(model.score)
    }

    function scoreTitle(model, t) {
      if (model.score === null) return t('panel.scoreUnrated')
      const percent = prunedRemovedShare(model)
      const key = model.scorePartial
        ? (percent === null ? 'score.titlePartial' : 'score.titlePartialWindow')
        : (percent === null ? 'score.title' : 'score.titleWindow')
      const params = {
        score: formatScoreValue(model.score),
        compaction: model.health.completedCompactions,
        prune: model.health.prunedToolResults,
      }
      if (percent !== null) params.percent = formatPercent1(percent)
      return t(key, params)
    }

    function statusText(model, t) {
      return model.statusKnown ? t('status.' + model.level) : t('status.unknown')
    }

    /** One merged "compression" value: whole-span rounds + removed old tool outputs (+ failures). */
    function compressionValue(model, t) {
      if (!model.hasHealth) return '—'
      const parts = []
      const { completedCompactions, prunedToolResults, failedCompactions } = model.health
      if (completedCompactions > 0) parts.push(t('compress.full', { count: completedCompactions }))
      if (prunedToolResults > 0) {
        // The window share belongs to the pruning clause and only appears when
        // the window is known; without it the old wording is kept verbatim.
        const percent = prunedRemovedShare(model)
        parts.push(percent === null
          ? t('compress.removed', { count: prunedToolResults })
          : t('compress.removedWindow', { count: prunedToolResults, percent: formatPercent1(percent) }))
      }
      if (failedCompactions > 0) parts.push(t('compress.failed', { count: failedCompactions }))
      return parts.length > 0 ? parts.join(' · ') : t('compress.none')
    }

    /**
     * Detail/title form. Failed counts already carry their visible
     * "（不计入）" / "(not counted)" qualifier inside compressionValue, so no
     * extra note is appended (and nothing is duplicated).
     */
    function compressionFull(model, t) {
      if (!model.hasHealth) return t('panel.unratedCompression')
      return compressionValue(model, t)
    }

    /** Token mass reported as "used" but not covered by the heuristic breakdown. */
    function otherTokens(model) {
      if (model.used === null || model.breakdownTotal === null) return 0
      return Math.max(0, model.used - model.breakdownTotal)
    }

    /** Hidden composition detail for the bar's hover title; the visible row is intentionally gone. */
    function compositionTitle(model, t) {
      const b = model.breakdown
      if (b === null || model.breakdownTotal === null || model.breakdownTotal === 0) return undefined
      const other = otherTokens(model)
      return t(other > 0 ? 'panel.compositionTitleOther' : 'panel.compositionTitle', {
        system: groupDigits(b.systemTokens),
        tools: groupDigits(b.toolsTokens),
        messages: groupDigits(b.messageTokens),
        other: groupDigits(other),
      })
    }

    /**
     * Bar segments: the fill length is the displayed occupancy percentage. Parts
     * are token shares of the larger of `used` and the heuristic breakdown, so
     * "used" = system + tools + messages + other. The residual ("other") is the
     * provider-reported prompt mass not covered by the heuristic breakdown; it
     * must not be absorbed into the messages segment.
     */
    function barSegments(model) {
      if (model.percent === null || model.percent <= 0) return []
      const fill = Math.min(100, model.percent)
      const b = model.breakdown
      if (b !== null && model.breakdownTotal !== null && model.breakdownTotal > 0 && model.used !== null && model.used > 0) {
        const denom = Math.max(model.used, model.breakdownTotal)
        const parts = [
          { key: 'system', className: 'cth-ctx-seg-system', width: fill * b.systemTokens / denom },
          { key: 'tools', className: 'cth-ctx-seg-tools', width: fill * b.toolsTokens / denom },
          { key: 'messages', className: 'cth-ctx-seg-messages', width: fill * b.messageTokens / denom },
        ]
        const other = otherTokens(model)
        if (other > 0) {
          parts.push({ key: 'other', className: 'cth-ctx-seg-other', width: fill * other / denom })
        }
        return parts.filter((segment) => segment.width > 0)
      }
      return [{ key: 'total', className: 'cth-ctx-seg-total', width: fill }]
    }

    /** Exact raw token figures for the occupancy row's hover title; omitted when both are unknown. */
    function occupancyTitle(model) {
      const usedText = model.used === null ? '—' : groupDigits(model.used)
      const windowText = model.contextWindow === null ? '—' : groupDigits(model.contextWindow)
      return usedText === '—' && windowText === '—' ? undefined : usedText + ' / ' + windowText
    }

    // ---------------------------------------------------------------------
    // Pill reading and aria text
    // ---------------------------------------------------------------------

    function buildPillParts(model, t, showPercent) {
      const parts = [{ text: t('pill.label'), className: 'cth-label' }]
      if (!model.ready) {
        parts.push({ text: t('pill.loading'), className: 'cth-loading-text' })
        return parts
      }
      parts.push({ text: statusText(model, t), className: 'cth-status' })
      // The health score is always on the pill face (the ring is its fill too);
      // occupancy percentage is still opt-in, and counts/failures stay in the
      // panel/title.
      if (model.score !== null) {
        parts.push({ text: scoreText(model) + t('pill.scoreSuffix'), className: 'cth-pill-score', noSep: true })
      }
      if (showPercent) {
        parts.push({ text: t('pill.percentPrefix') + percentText(model), className: 'cth-percent' })
      }
      return parts
    }

    function buildPillAria(model, t, open) {
      const parts = [t('a11y.contextHealth')]
      if (!model.ready) {
        parts.push(t('a11y.loading'))
        parts.push(t(open ? 'a11y.closePanel' : 'a11y.openPanel'))
        return parts.join(t('a11y.sep'))
      }
      parts.push(t('a11y.status', { status: statusText(model, t) }))
      if (model.score === null) {
        parts.push(t('a11y.scoreUnknown'))
      } else if (model.scorePartial) {
        parts.push(t('a11y.scorePartial', { score: formatScoreValue(model.score) }))
      } else {
        parts.push(t('a11y.score', { score: formatScoreValue(model.score) }))
      }
      // Full information stays available to hover/screen readers, including
      // the diagnostic high-water occupancy (display-only, never scored).
      if (model.percent === null) {
        parts.push(t('a11y.occupancyUnknown'))
      } else if (model.source === 'breakdown') {
        parts.push(t('a11y.occupancyEstimated', { percent: model.percent + '%' }))
      } else if (model.approximate) {
        parts.push(t('a11y.occupancyApprox', { percent: model.percent + '%' }))
      } else {
        parts.push(t('a11y.occupancy', { percent: model.percent + '%' }))
      }
      if (model.peakPercent !== null && (model.percent === null || model.peakPercent > model.percent)) {
        parts.push(t('a11y.peakOccupancy', { percent: model.peakPercent }))
      }
      if (model.used !== null || model.contextWindow !== null) {
        const usage = usageTextParts(model)
        parts.push(t('a11y.usage', { used: usage.used, window: usage.window }))
      }
      if (model.messages !== null) {
        parts.push(t(model.messagesPercent === null ? 'a11y.messages' : 'a11y.messagesPercent', {
          messages: messagesText(model),
          percent: model.messagesPercent === null ? '—' : model.messagesPercent,
        }))
      }
      parts.push(t('a11y.compression', { value: compressionFull(model, t) }))
      parts.push(t(open ? 'a11y.closePanel' : 'a11y.openPanel'))
      return parts.join(t('a11y.sep'))
    }

    function readingNodes(parts) {
      const nodes = []
      parts.forEach((part, index) => {
        if (index > 0 && !part.noSep) {
          nodes.push(h('span', { key: 'sep-' + index, className: 'cth-sep', 'aria-hidden': true }, '·'))
        }
        nodes.push(h('span', { key: 'part-' + index, className: 'cth-part ' + part.className }, part.text))
      })
      return nodes
    }

    // ---------------------------------------------------------------------
    // Small inline icons (currentColor; decorative, aria-hidden)
    // ---------------------------------------------------------------------

    const RING_RADIUS = 5.5
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

    function HealthRing({ percent }) {
      const known = percent !== null
      const fill = known ? Math.max(0, Math.min(100, percent)) : 0
      return h('svg', { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': true, focusable: false },
        h('circle', { className: 'cth-ring-track', cx: 7, cy: 7, r: RING_RADIUS }),
        known
          ? h('circle', {
            className: 'cth-ring-fill',
            cx: 7,
            cy: 7,
            r: RING_RADIUS,
            strokeDasharray: `${RING_CIRCUMFERENCE * fill / 100} ${RING_CIRCUMFERENCE}`,
            transform: 'rotate(-90 7 7)',
          })
          : null)
    }

    function AlertIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: false },
        h('path', { d: 'M8 2.1 14.1 13H1.9L8 2.1Z', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M8 6.2v3.1', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 8, cy: 11.1, r: 0.85, fill: 'currentColor' }))
    }

    function CloseIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: false },
        h('path', { d: 'M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function InsertIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: false },
        h('path', { d: 'M8 2.2v7.2M5.2 6.8 8 9.6l2.8-2.8M3 12.8h10', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    // ---------------------------------------------------------------------
    // Handoff action: captureInsertion() → insertText() synchronously.
    // Never invokes the submit action; disabled unless the input phase is
    // `plain`. Renders only the button plus transient reason/feedback.
    // ---------------------------------------------------------------------

    function HandoffAction({ t, useInput, inputActions, sessionId }) {
      const phase = useInput((state) => (state && typeof state.phase === 'string' ? state.phase : 'unavailable'))
      const [feedback, setFeedback] = React.useState(null)
      const reasonId = 'cth-handoff-reason-' + (String(React.useId()).replace(/[^\w-]/g, '') || '0')

      // A phase or session change invalidates feedback from the previous state.
      React.useEffect(() => {
        setFeedback(null)
      }, [phase, sessionId, t])

      const unavailable = inputActions === null
        || inputActions === undefined
        || typeof inputActions.captureInsertion !== 'function'
        || typeof inputActions.insertText !== 'function'
      const busy = phase !== 'plain'
      const disabled = unavailable || busy
      const reason = unavailable ? t('handoff.unavailable') : busy ? t('handoff.busy') : ''

      const insert = React.useCallback(() => {
        if (disabled || unavailable) return
        let next
        try {
          // Capture and insert are one synchronous pair: nothing asynchronous
          // may sit between them, or the draft revision guard would reject it.
          const prompt = t('handoff.prompt')
          const span = inputActions.captureInsertion()
          const accepted = inputActions.insertText(prompt, span)
          next = accepted === true
            ? { kind: 'ok', text: t('handoff.inserted') }
            : { kind: 'error', text: t('handoff.failed') }
        } catch (_error) {
          next = { kind: 'error', text: t('handoff.failed') }
        }
        setFeedback(next)
      }, [disabled, unavailable, inputActions, t])

      const button = h('button', {
        type: 'button',
        className: 'cth-action-btn',
        disabled,
        title: disabled ? reason : t('a11y.handoff'),
        'aria-describedby': disabled ? reasonId : undefined,
        'aria-label': t('a11y.handoff'),
        onClick: insert,
        'data-context-health-handoff': '',
      }, h(InsertIcon), h('span', null, t('handoff.button')))

      const reasonNode = disabled
        ? h('span', { id: reasonId, className: 'cth-handoff-reason-inline', 'data-handoff-reason': '' }, reason)
        : null

      const feedbackNode = feedback === null
        ? null
        : h('span', {
          className: 'cth-feedback ' + (feedback.kind === 'error' ? 'cth-feedback-error' : 'cth-feedback-ok'),
          role: feedback.kind === 'error' ? 'alert' : 'status',
          'data-handoff-feedback': feedback.kind,
        }, feedback.text)

      return h(React.Fragment, null, button, reasonNode, feedbackNode)
    }

    // ---------------------------------------------------------------------
    // Panel builders (compact health view)
    // ---------------------------------------------------------------------

    /** Split a leading `~` into a quiet span; the rest keeps the figure's weight. */
    function approxNodes(text) {
      if (typeof text !== 'string' || !text.startsWith('~')) return text
      return [h('span', { key: 'tilde', className: 'cth-tilde' }, '~'), text.slice(1)]
    }

    /** none = counts arrived and all zero; missing = health projection absent; present = anything to show. */
    function compressionState(model) {
      if (!model.hasHealth) return 'missing'
      const { completedCompactions, prunedToolResults, failedCompactions } = model.health
      return completedCompactions + prunedToolResults + failedCompactions === 0 ? 'none' : 'present'
    }

    function compressionNodes(model, t) {
      const value = compressionValue(model, t)
      if (compressionState(model) !== 'present') return value
      const nodes = []
      value.split(' · ').forEach((clause, index) => {
        if (index > 0) nodes.push(h('span', { key: 'sep-' + index, className: 'cth-compression-sep' }, ' · '))
        nodes.push(h('span', { key: 'clause-' + index, className: 'cth-compression-part' }, clause))
      })
      return nodes
    }

    function compressionRow(model, t) {
      const state = compressionState(model)
      const attrs = {
        key: 'compression',
        className: 'cth-compression',
        title: compressionFull(model, t),
        'data-cth-compression': state,
      }
      if (state === 'none') attrs['data-none'] = ''
      if (state === 'missing') attrs['data-missing'] = ''
      return h('div', attrs,
        h('span', { className: 'cth-compression-label' }, t('panel.compressionLabel')),
        h('span', { className: 'cth-compression-value' }, compressionNodes(model, t)))
    }

    /** Verdict band: the health score is the first fixation and the status sits with it. */
    function verdictNode(model, t, seat) {
      const hasScore = model.score !== null
      const scoreNodes = []
      if (hasScore) {
        if (model.scorePartial) scoreNodes.push(h('span', { key: 'le', className: 'cth-score-le', 'aria-hidden': true }, '≤'))
        scoreNodes.push(h('span', { key: 'num', className: 'cth-score-num' }, formatScoreValue(model.score)))
        scoreNodes.push(h('span', { key: 'unit', className: 'cth-score-unit' }, '/100'))
      } else {
        scoreNodes.push(h('span', { key: 'none', className: 'cth-score-num cth-score-none' }, '—'))
      }
      const status = model.ready ? statusText(model, t) : t('panel.loading')
      const dot = model.ready ? h('span', { className: 'cth-verdict-dot', 'aria-hidden': true }) : null
      const scoreAria = hasScore
        ? t(model.scorePartial ? 'a11y.scorePartial' : 'a11y.score', { score: formatScoreValue(model.score) })
        : t('panel.scoreUnrated')
      return h('div', {
        key: 'verdict',
        className: 'cth-verdict',
        title: model.ready ? scoreTitle(model, t) : undefined,
        'data-cth-verdict': '',
      },
      h('div', { className: 'cth-verdict-top' },
        h('span', { className: 'cth-verdict-heading' },
          h('span', { className: 'cth-verdict-label' }, t('panel.scoreLabel'))),
        h('div', { className: 'cth-head-actions' },
          h('button', {
            type: 'button',
            className: 'cth-icon-btn',
            'aria-label': t('panel.close'),
            title: t('panel.close'),
            onClick: seat.onClose,
            'data-context-health-close': '',
          }, h(CloseIcon)))),
      h('div', { className: 'cth-verdict-main' },
        h('span', {
          className: 'cth-verdict-score',
          'aria-label': scoreAria,
          'data-cth-score': hasScore ? formatScoreValue(model.score) : '',
          'data-cth-score-partial': model.scorePartial ? 'true' : 'false',
          'data-score': hasScore ? 'rated' : 'unrated',
        }, scoreNodes),
          h('span', { className: 'cth-verdict-status' }, dot, status)))
    }

    function barNode(model, t) {
      if (model.percent === null) return null
      const b = model.breakdown
      const hasBreakdown = b !== null && model.breakdownTotal !== null && model.breakdownTotal > 0
      const other = otherTokens(model)
      const title = compositionTitle(model, t) ?? occupancyTitle(model)
      const aria = hasBreakdown
        ? t(other > 0 ? 'panel.barAriaOther' : 'panel.barAria', {
          percent: model.percent,
          system: compactTokens(b.systemTokens),
          tools: compactTokens(b.toolsTokens),
          messages: compactTokens(b.messageTokens),
          other: compactTokens(other),
        })
        : t('panel.barAriaSimple', { percent: model.percent })
      return h('div', {
        key: 'bar',
        className: 'cth-ctx-bar',
        role: 'img',
        'aria-label': aria,
        title,
        'data-cth-bar': '',
      }, barSegments(model).map((segment) => h('span', {
        key: segment.key,
        className: 'cth-ctx-seg ' + segment.className,
        style: { width: segment.width + '%' },
      })))
    }

    /** Evidence zone: occupancy %, used/window, the quiet 2px bar, then the messages figure. */
    function ctxNode(model, t) {
      const parts = usageTextParts(model)
      const figuresHover = figuresTitle(model, t)
      const hasMessages = model.messages !== null
      const hasSnapshots = model.snapshotTokens !== null
      const snapshotPercent = snapshotPercentText(model)
      return h('div', { key: 'ctx', className: 'cth-ctx', 'data-cth-usage': '' },
        h('div', { className: 'cth-ctx-line' },
          h('span', { className: 'cth-ctx-left' },
            h('span', { className: 'cth-ctx-label' }, t('panel.usageLabel')),
            h('span', {
              className: 'cth-ctx-percent',
              title: t('panel.percentTitle', {
                current: model.percent === null ? '—' : model.percent + '%',
                peak: model.peakPercent === null ? '—' : model.peakPercent + '%',
              }),
              'data-cth-percent': model.percent === null ? '' : String(model.percent),
            }, approxNodes(percentText(model)))),
          h('span', { className: 'cth-ctx-figures', title: figuresHover, 'data-cth-figures': '' },
            approxNodes(parts.used),
            h('span', { className: 'cth-slash', 'aria-hidden': true }, '/'),
            parts.window)),
        barNode(model, t),
        h('div', { className: 'cth-msg-line', 'data-missing': hasMessages ? undefined : '' },
          h('span', {
            className: 'cth-msg',
            title: messagesTitle(model, t),
            'data-cth-messages': '',
          },
          hasMessages ? h('span', { className: 'cth-msg-swatch', 'aria-hidden': true }) : null,
          h('span', null, t('panel.messagesLabel')),
          model.messagesPercent === null
            ? null
            : h('span', {
              className: 'cth-msg-percent',
              'data-cth-message-percent': String(model.messagesPercent),
            }, model.messagesPercent + '%')),
          h('span', { className: 'cth-msg-value' }, messagesText(model))),
        // Subset detail of conversation messages: the compaction snapshot
        // currently retained in the surface. It is intentionally not a bar
        // segment; the warn-tinted dot separates it from the blue messages dot.
        h('div', {
          className: 'cth-msg-line cth-snapshot-line',
          'data-missing': hasSnapshots ? undefined : '',
          'data-cth-snapshot-line': '',
        },
          h('span', {
            className: 'cth-msg cth-snapshot',
            title: snapshotTitle(model, t),
            'data-cth-snapshot': '',
          },
          hasSnapshots ? h('span', { className: 'cth-msg-swatch cth-snapshot-swatch', 'aria-hidden': true }) : null,
          h('span', null, t('panel.snapshotLabel')),
          h('span', {
            className: 'cth-msg-percent cth-snapshot-percent',
            'data-cth-snapshot-percent': model.snapshotPercent === null ? '' : String(model.snapshotPercent),
          }, snapshotPercent),
          h('span', {
            className: 'cth-msg-value cth-snapshot-value',
            'data-cth-snapshot-tokens': model.snapshotTokens === null ? '' : String(model.snapshotTokens),
          }, snapshotText(model)))))
    }

    function renderHealthBody(model, t, seat) {
      const rows = [verdictNode(model, t, seat)]
      if (model.ready) {
        rows.push(ctxNode(model, t))
        rows.push(compressionRow(model, t))
      }
      rows.push(h('div', { key: 'handoff', className: 'cth-handoff-row' },
        h(HandoffAction, seat.handoffProps)))
      return rows
    }

    function renderPanel(model, t, seat) {
      const head = h('h2', { key: 'title', className: 'cth-sr', id: seat.titleId }, t('panel.title'))
      return h('div', {
        ref: seat.panelRef,
        id: seat.panelId,
        className: 'cth-panel',
        role: 'dialog',
        tabIndex: -1,
        'aria-labelledby': seat.titleId,
        'data-context-health-panel': '',
        'data-cth-level': model.level,
        'data-cth-state': model.ready ? 'ready' : 'loading',
        'data-cth-status': model.ready ? (model.statusKnown ? 'rated' : 'unrated') : 'loading',
        'data-cth-view': 'health',
        style: { positionAnchor: seat.anchorName },
      }, head, h('div', { key: 'body', className: 'cth-panel-body' }, renderHealthBody(model, t, seat)))
    }

    // ---------------------------------------------------------------------
    // plugins.row.config — the plugin's own settings page
    // (Plugins → the row → Configure).
    // ---------------------------------------------------------------------

    const SETTING_ROWS = [
      {
        field: 'showPercent',
        labelKey: 'settings.showPercent',
        descriptionKey: 'settings.description',
        dataAttribute: 'data-context-health-setting-show-percent',
      },
      {
        field: 'hideBuiltinContextMeter',
        labelKey: 'settings.hideBuiltinMeter',
        descriptionKey: 'settings.hideBuiltinMeterDescription',
        dataAttribute: 'data-context-health-setting-hide-builtin-meter',
      },
    ]

    /** One native switch row backed by a Host config field. */
    function ContextHealthSettingSwitch({ t, form, state, field, labelKey, descriptionKey, dataAttribute }) {
      const [saving, setSaving] = React.useState(false)
      const [message, setMessage] = React.useState(null)
      const rawId = String(React.useId()).replace(/[^\w-]/g, '') || '0'
      const descriptionId = 'cth-settings-desc-' + field + '-' + rawId
      const readOnlyId = 'cth-settings-readonly-' + field + '-' + rawId
      const messageId = 'cth-settings-msg-' + field + '-' + rawId
      const checked = !!(state && state.status === 'ready' && state.value && state.value[field] === true)

      const onToggle = async () => {
        if (saving || !state.writable) return
        setSaving(true)
        setMessage(null)
        try {
          const accepted = await form.mutate(
            [{ op: 'set', path: [field], value: !checked }],
            state.revision,
          )
          setMessage({
            kind: accepted ? 'success' : 'error',
            text: accepted ? t('settings.saved') : t('settings.saveFailed'),
          })
        } catch (error) {
          const detail = error && typeof error.message === 'string' && error.message
            ? ': ' + error.message
            : ''
          setMessage({ kind: 'error', text: t('settings.saveError') + detail })
        } finally {
          setSaving(false)
        }
      }

      const labelNode = h('span', { className: 'cth-setting-label' }, t(labelKey))
      const switchNode = h('span', { className: 'cth-switch', 'aria-hidden': true },
        h('span', { className: 'cth-switch-thumb' }))
      const describedBy = [descriptionId, state.writable ? null : readOnlyId, message ? messageId : null]
        .filter(Boolean)
        .join(' ')
      const buttonProps = {
        type: 'button',
        role: 'switch',
        'aria-checked': checked,
        className: 'cth-setting-row',
        disabled: saving || !state.writable,
        onClick: onToggle,
        'aria-describedby': describedBy,
      }
      buttonProps[dataAttribute] = ''
      // The label and visual track belong to one native switch button;
      // Enter/Space activate it and the accessible name comes from the label.
      return h(React.Fragment, { key: field },
        h('button', buttonProps, labelNode, switchNode),
        h('p', { className: 'cth-settings-desc', id: descriptionId }, t(descriptionKey)),
        state.writable ? null : h('p', { className: 'cth-settings-error', id: readOnlyId }, t('settings.readOnly')),
        message
          ? h('p', {
            id: messageId,
            className: message.kind === 'error' ? 'cth-settings-error' : 'cth-settings-success',
            role: message.kind === 'error' ? 'alert' : 'status',
            'aria-live': 'polite',
          }, message.text)
          : null,
        saving
          ? h('p', { className: 'cth-settings-muted', role: 'status', 'aria-live': 'polite' }, t('settings.saving'))
          : null)
    }

    function ContextHealthSettings({ t, view, form }) {
      const state = form && form.state

      if (view === 'summary') {
        return h('span', null, t('settings.showPercent'), ' · ', t('settings.hideBuiltinMeter'))
      }

      const style = h('style', null, SETTINGS_CSS)
      if (!form || !state || state.status === 'loading') {
        return h('div', { className: 'cth-settings' },
          style,
          h('p', { className: 'cth-settings-muted', role: 'status', 'aria-live': 'polite' }, t('settings.pending')))
      }
      if (state.status !== 'ready') {
        return h('div', { className: 'cth-settings' },
          style,
          h('p', { className: 'cth-settings-muted', role: 'status', 'aria-live': 'polite' }, t('settings.unavailable')))
      }

      // Each switch owns its saving/message state and mutates exactly one
      // Host config field.
      return h('div', { className: 'cth-settings', 'data-context-health-settings-page': '' },
        style,
        SETTING_ROWS.map(row => h(ContextHealthSettingSwitch, {
          key: row.field,
          t,
          form,
          state,
          field: row.field,
          labelKey: row.labelKey,
          descriptionKey: row.descriptionKey,
          dataAttribute: row.dataAttribute,
        })))
    }

    // ---------------------------------------------------------------------
    // conversation.composer.dock — session-input pill + compact panel
    // (the hero home does not render this slot)
    // ---------------------------------------------------------------------

    function ContextHealthPill({ useProjection, useDocumentPortal, useInput, inputActions, sessionId, t, configForm }) {
      const model = useHealthModel(useProjection, sessionId)
      const showPercent = useShowPercent(configForm)
      const hideBuiltinMeter = useHideBuiltinMeter(configForm)
      const [open, setOpen] = React.useState(false)
      const rootRef = React.useRef(null)
      const triggerRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const Portal = useDocumentPortal()

      const rawId = String(React.useId())
      const safeId = rawId.replace(/[^\w-]/g, '') || '0'
      const anchorName = '--cth-anchor-' + safeId
      const panelId = 'cth-panel-' + safeId
      const titleId = 'cth-title-' + safeId

      // A session switch closes the panel.
      React.useEffect(() => {
        setOpen(false)
      }, [sessionId])

      // Move focus into the dialog while it is open. The portaled panel lives at
      // the end of <body>, outside the trigger's tab order; Escape/close return
      // focus to the pill. Outside clicks do not move focus back.
      React.useEffect(() => {
        if (!open) return
        const panel = panelRef.current
        if (panel && typeof panel.focus === 'function') panel.focus()
      }, [open])

      const closeAndFocus = React.useCallback(() => {
        setOpen(false)
        if (triggerRef.current && typeof triggerRef.current.focus === 'function') {
          triggerRef.current.focus()
        }
      }, [])

      const closeOnEscape = React.useCallback((event) => {
        if (event.key === 'Escape') closeAndFocus()
      }, [closeAndFocus])

      // Outside pointerdown or click closes; the portaled panel counts as inside.
      // This path does NOT move focus back to the pill: the user's click target
      // keeps focus. Only Escape and the close button call closeAndFocus.
      React.useEffect(() => {
        if (!open) return undefined
        const onOutside = (event) => {
          const target = event.target
          if (!(target instanceof Node)) return
          if (rootRef.current && rootRef.current.contains(target)) return
          if (panelRef.current && panelRef.current.contains(target)) return
          setOpen(false)
        }
        document.addEventListener('pointerdown', onOutside, true)
        document.addEventListener('click', onOutside, true)
        return () => {
          document.removeEventListener('pointerdown', onOutside, true)
          document.removeEventListener('click', onOutside, true)
        }
      }, [open])

      const toggleOpen = React.useCallback(() => {
        setOpen((value) => !value)
      }, [])

      const parts = buildPillParts(model, t, showPercent)
      const ariaLabel = buildPillAria(model, t, open)

      const trigger = h('button', {
        ref: triggerRef,
        type: 'button',
        className: 'cth-pill',
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': panelId,
        'aria-label': ariaLabel,
        // No native `title` here: it duplicated the full reading as a browser
        // tooltip on hover. The full reading stays in aria-label for screen
        // readers; panel-internal tooltips are separate and remain.
        onClick: toggleOpen,
        'data-cth-pill': '',
      },
      h(HealthRing, { percent: model.score }),
      h('span', { className: 'cth-reading' }, readingNodes(parts)))

      const panel = open
        ? h(Portal, { key: 'panel', onKeyDown: closeOnEscape }, renderPanel(model, t, {
          panelRef,
          panelId,
          titleId,
          anchorName,
          onClose: closeAndFocus,
          handoffProps: { t, useInput, inputActions, sessionId },
        }))
        : null

      return h('span', {
        ref: rootRef,
        className: 'cth-anchor',
        style: { anchorName },
        'data-context-health-pill': '',
        'data-cth-level': model.level,
        'data-cth-state': model.ready ? 'ready' : 'loading',
        'data-cth-status': model.ready ? (model.statusKnown ? 'rated' : 'unrated') : 'loading',
        'data-cth-show-percent': showPercent ? 'true' : 'false',
      },
      h('style', { key: 'style' }, CSS),
      hideBuiltinMeter ? h('style', { key: 'hide-builtin-meter' }, HIDE_BUILTIN_METER_CSS) : null,
      trigger,
      panel)
    }

    // ---------------------------------------------------------------------
    // conversation.input.dock — alert strip at level 2+: status + weight score
    // + handoff + dismiss. Dismissal lasts until the level/status changes; it
    // is not persisted (a refresh re-evaluates the current level).
    // ---------------------------------------------------------------------

    function ContextHealthAlert({ useProjection, useInput, inputActions, sessionId, t }) {
      const model = useHealthModel(useProjection, sessionId)
      const [dismissedLevel, setDismissedLevel] = React.useState(null)
      const seenRef = React.useRef({ level: model.level, sessionId })

      React.useEffect(() => {
        if (seenRef.current.level !== model.level || seenRef.current.sessionId !== sessionId) {
          seenRef.current = { level: model.level, sessionId }
          setDismissedLevel(null)
        }
      }, [model.level, sessionId])

      // Only a rated level 2/3 shows the strip; unrated / waiting never alerts.
      if (!model.ready || !model.statusKnown || model.level < 2 || dismissedLevel === model.level) return null

      return h('div', {
        className: 'cth-alert-dock',
        'data-context-health-alert': '',
        'data-cth-level': model.level,
        'data-cth-state': 'ready',
        'data-cth-status': 'rated',
      },
      h('style', { key: 'style' }, CSS),
      h('div', { className: 'cth-alert-bar' },
        h('span', { className: 'cth-alert-announce', role: 'status', 'aria-live': 'polite' },
          h('span', { className: 'cth-alert-icon', 'aria-hidden': true }, h(AlertIcon)),
          h('span', {
            className: 'cth-strip-score',
            title: scoreTitle(model, t),
            'aria-label': model.score === null
              ? t('panel.scoreUnrated')
              : t(model.scorePartial ? 'a11y.scorePartial' : 'a11y.score', { score: formatScoreValue(model.score) }),
          },
          h('span', { className: 'cth-strip-score-label' }, t('panel.scoreLabel')),
          h('span', { className: 'cth-strip-score-value' }, scoreText(model))),
          h('span', { className: 'cth-strip-sep', 'aria-hidden': true }, '·'),
          h('span', {
            className: 'cth-alert-status',
            title: t('alert.status', { status: statusText(model, t) }),
          }, statusText(model, t))),
        h('div', { className: 'cth-alert-actions' },
          h(HandoffAction, { key: 'handoff', t, useInput, inputActions, sessionId }),
          h('button', {
            key: 'dismiss',
            type: 'button',
            className: 'cth-icon-btn',
            'aria-label': t('a11y.dismissAlert'),
            title: t('a11y.dismissAlert'),
            onClick: () => { setDismissedLevel(model.level) },
            'data-context-health-dismiss': '',
          }, h(CloseIcon)))))
    }

    // ---------------------------------------------------------------------
    // Module entry: locale dictionaries + pill, alert, and plugin-settings slots.
    // `slots.inject` and `slots.register` are effect-owned by the calling fiber,
    // so no extra ctx.effect wrapper is needed; only locale.register needs one.
    // ---------------------------------------------------------------------

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'context-health: dictionaries')
        clearLegacyShowPercent()
        const configForm = ctx.configForms.get(CONFIG_NAMESPACE)

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'context-health-pill',
          order: 10,
          locale: NS,
          inject: () => ({ configForm }),
        }, ContextHealthPill))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: 'context-health-alert',
          order: 30,
          locale: NS,
        }, ContextHealthAlert))

        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: ROW_CONFIG_KEY,
          locale: NS,
        }, ContextHealthSettings))
      },
    }
  },
})
