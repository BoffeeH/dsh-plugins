window.__ModuleLoader__.load({
  id: '@local/dsh-agent-live',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'agentLive'
    const TAB_ID = '@local/dsh-agent-live'
    const TAB_KIND = 'agent-live'
    const THEME_IDS = ['naruto', 'owl', 'rabbit']
    const DEFAULT_THEME = 'naruto'

    const zh = {
      'tab.title': '智能体直播',
      'guide.title': '智能体直播',
      'guide.description': '查看这个对话里所有智能体的直播画面和任务',
      'loading': '加载中…',
      'error': '连接失败',
      'empty': '当前对话里还没有智能体',
      'agent.main': '主代理',
      'agent.subagent': '子代理',
      'theme.label': '主题',
      'theme.naruto': '火影',
      'theme.owl': '猫头鹰',
      'theme.rabbit': '兔子',
      'settings.title': '主题',
      'settings.description': '选择智能体直播使用的主题。修改后自动保存并立即生效。',
      'settings.pending': '正在读取设置…如果长时间没有出现，请刷新页面。',
      'settings.summary': '当前主题：{theme}',
      'saving': '正在保存…',
      'saved': '已保存',
      'saveFailed': '保存被拒绝，请重试。',
      'saveError': '保存失败',
      'readOnly': '当前配置是只读的。',
      'unavailable': '当前无法编辑这项设置；请确认插件已启用，然后重试。',
      'status.live': '直播中',
      'status.off': '下播',
      'summary.waiting': '还没有任务',
      'summary.pending': '正在想标题…',
      'summary.failed': '标题没想好，稍后再试',
      'summary.unavailable': '暂时没有标题',
      'stat.live-elapsed': '已播 {time}',
      'stat.off-elapsed': '用时 {time}',
      'stat.step': '{step} 步',
      'phase.waiting': '待命',
      'phase.prepare': '准备中',
      'phase.read': '读文件',
      'phase.searchfile': '搜文件',
      'phase.web': '搜网页',
      'phase.image': '看图',
      'phase.debug': '查Bug',
      'phase.code': '写代码',
      'phase.fix': '修Bug',
      'phase.verify': '验收',
      'phase.command': '执行中',
      'phase.plan': '列计划',
      'phase.delegate': '派任务',
      'phase.done': '已完成',
      'phase.other': '处理中',
      'work.answer': '回答',
      'work.code': '代码工程',
      'work.terminal': '终端任务',
      'work.web': '资料检索',
      'work.doc': '文档阅读',
      'work.docEdit': '文档编辑',
      'work.search': '资料查找',
      'work.image': '素材处理',
      'work.other': '工作台',
      'work.plan': '规划',
      'work.fix': '排查修复',
      'work.verify': '验收检查',
    }

    const en = {
      'tab.title': 'Agent live',
      'guide.title': 'Agent live',
      'guide.description': 'See every agent in this conversation and what it was asked to do',
      'loading': 'Loading…',
      'error': 'Connection failed',
      'empty': 'No agents yet in this conversation',
      'agent.main': 'Main agent',
      'agent.subagent': 'Subagent',
      'theme.label': 'Theme',
      'theme.naruto': 'Naruto',
      'theme.owl': 'Owls',
      'theme.rabbit': 'Rabbits',
      'settings.title': 'Theme',
      'settings.description': 'Choose the theme used by Agent live. Changes save automatically and apply immediately.',
      'settings.pending': 'Loading settings… If this does not appear, refresh the page.',
      'settings.summary': 'Current theme: {theme}',
      'saving': 'Saving…',
      'saved': 'Saved',
      'saveFailed': 'The save was rejected. Please try again.',
      'saveError': 'Save failed',
      'readOnly': 'This configuration is read-only.',
      'unavailable': 'These settings are unavailable right now. Make sure the plugin is enabled and try again.',
      'status.live': 'LIVE',
      'status.off': 'Off',
      'summary.waiting': 'No task yet',
      'summary.pending': 'Thinking of a title…',
      'summary.failed': 'Title is not ready yet',
      'summary.unavailable': 'No title yet',
      'stat.live-elapsed': 'Live {time}',
      'stat.off-elapsed': 'Took {time}',
      'stat.step': 'Step {step}',
      'phase.waiting': 'Idle',
      'phase.prepare': 'Preparing',
      'phase.read': 'Reading file',
      'phase.searchfile': 'Searching files',
      'phase.web': 'Searching web',
      'phase.image': 'Viewing image',
      'phase.debug': 'Debugging',
      'phase.code': 'Writing code',
      'phase.fix': 'Fixing',
      'phase.verify': 'Verifying',
      'phase.command': 'Running',
      'phase.plan': 'Planning',
      'phase.delegate': 'Delegating',
      'phase.done': 'Done',
      'phase.other': 'Working',
      'work.answer': 'Answer',
      'work.code': 'Engineering',
      'work.terminal': 'Terminal',
      'work.web': 'Research',
      'work.doc': 'Documents',
      'work.docEdit': 'Editing docs',
      'work.search': 'Search',
      'work.image': 'Assets',
      'work.other': 'Workbench',
      'work.plan': 'Planning',
      'work.fix': 'Debugging',
      'work.verify': 'Verification',
    }

    const CSS = `
      .agl-root {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        box-sizing: border-box;
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
      }
      .agl-list {
        flex: 1;
        min-height: 0;
        width: 100%;
        min-width: 0;
        overflow: auto;
        padding: 12px 12px 20px;
        display: grid;
        grid-template-columns: repeat(auto-fill, 256px);
        gap: 18px 12px;
        max-width: 816px;
        margin: 0 auto;
        align-items: start;
        align-content: start;
        justify-content: center;
        box-sizing: border-box;
      }
      .agl-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        margin: 0;
        padding: 0;
        background: transparent;
        border: 0;
      }
      .agl-window {
        position: relative;
        width: 100%;
        aspect-ratio: 16 / 9;
        border-radius: 12px;
        overflow: hidden;
        background: #d5dee8;
        box-shadow: 0 8px 24px rgba(15, 23, 42, .14), inset 0 0 0 1px rgba(15, 23, 42, .08);
        isolation: isolate;
      }
      .agl-console {
        position: absolute;
        inset: 0;
        z-index: 0;
        overflow: hidden;
        color: #0f172a;
        background:
          radial-gradient(120% 140% at 100% 0%, rgba(245, 158, 11, .15) 0%, rgba(245, 158, 11, 0) 56%),
          radial-gradient(110% 130% at 0% 100%, rgba(20, 184, 166, .10) 0%, rgba(20, 184, 166, 0) 56%),
          linear-gradient(135deg, #c0ccda 0%, #d9e2ec 55%, #e7ecf2 100%);
      }
      .agl-console::before {
        content: "";
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-image:
          linear-gradient(rgba(15, 23, 42, .055) 1px, transparent 1px),
          linear-gradient(90deg, rgba(15, 23, 42, .055) 1px, transparent 1px);
        background-size: 20px 20px;
        -webkit-mask-image: radial-gradient(120% 120% at 30% 20%, #000 35%, transparent 100%);
        mask-image: radial-gradient(120% 120% at 30% 20%, #000 35%, transparent 100%);
      }
      .agl-console-body {
        position: absolute;
        left: 14px;
        top: 12px;
        right: 62px;
        bottom: 32px;
        z-index: 2;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 5px;
        min-width: 0;
        padding-left: 11px;
        border-left: 2px solid rgba(122, 62, 8, .55);
        box-sizing: border-box;
      }
      .agl-console-kicker {
        display: flex;
        align-items: center;
        gap: 5px;
        color: #7a3e08;
        font-size: 10px;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: .12em;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .agl-console-dot {
        width: 5px;
        height: 5px;
        flex: none;
        border-radius: 50%;
        background: #b45309;
        box-shadow: 0 0 8px rgba(180, 83, 9, .35);
      }
      .agl-console-label {
        display: -webkit-box;
        color: #0f172a;
        font-family: inherit;
        font-size: 16px;
        font-weight: 650;
        line-height: 1.3;
        overflow-wrap: anywhere;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .agl-console-label.is-mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
        font-size: 14.5px;
        font-weight: 600;
        letter-spacing: -.01em;
      }
      .agl-console-stat {
        display: flex;
        align-items: center;
        gap: 5px;
        min-height: 13px;
        color: #334155;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.2;
        white-space: nowrap;
      }
      .agl-console-stat .add { color: #065f46; }
      .agl-console-stat .del { color: #991b1b; }
      .agl-console-stat .sep { color: rgba(51, 65, 85, .35); }
      .agl-console-bar {
        display: flex;
        width: 150px;
        max-width: 100%;
        height: 3px;
        margin-top: 2px;
        border-radius: 99px;
        background: rgba(15, 23, 42, .12);
        overflow: hidden;
      }
      .agl-console-bar .add { display: block; height: 100%; background: #059669; }
      .agl-console-bar .del { display: block; height: 100%; background: #dc2626; }
      .agl-console-answer {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .agl-console-answer-head {
        color: #0f172a;
        font-family: inherit;
        font-weight: 700;
        line-height: 1.1;
        letter-spacing: .01em;
        overflow-wrap: anywhere;
      }
      .agl-console-answer-head.is-short { font-size: 32px; }
      .agl-console-answer-head.is-mid { font-size: 23px; }
      .agl-console-answer-head.is-long {
        display: -webkit-box;
        font-size: 15px;
        line-height: 1.28;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .agl-console-answer-tail {
        display: -webkit-box;
        color: #475569;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.35;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .agl-owner {
        position: absolute;
        top: 46px;
        right: 8px;
        z-index: 3;
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .agl-owner-avatar {
        width: 40px;
        height: 40px;
        flex: none;
        display: block;
        box-sizing: border-box;
        border: 2px solid rgba(255, 255, 255, .92);
        border-radius: 50%;
        object-fit: cover;
        object-position: 50% 28%;
        background: #1a2230;
        box-shadow: 0 0 0 1px rgba(6, 8, 12, .30), 0 3px 12px rgba(0, 0, 0, .38);
      }
      .agl-owner-avatar.is-main { border-color: #d7a63a; }
      .agl-owner-initial {
        width: 40px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        border: 2px solid rgba(255, 255, 255, .92);
        border-radius: 50%;
        background: #253249;
        color: #fff;
        font-size: 16px;
        font-weight: 600;
        box-shadow: 0 0 0 1px rgba(6, 8, 12, .30), 0 3px 12px rgba(0, 0, 0, .38);
      }
      .agl-owner-initial.is-main { border-color: #d7a63a; }
      .agl-window::after {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 1;
        background:
          linear-gradient(180deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0) 70%, rgba(15, 23, 42, .06) 88%, rgba(15, 23, 42, .12) 100%);
        pointer-events: none;
      }
      .agl-live-badge {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 22px;
        padding: 0 8px;
        box-sizing: border-box;
        border-radius: 999px;
        background: #0c8241;
        color: #fff;
        font-size: 11px;
        font-weight: 700;
        line-height: 1;
        letter-spacing: .02em;
        white-space: nowrap;
        box-shadow: 0 2px 8px rgba(0, 0, 0, .28);
      }
      .agl-live-badge.is-off {
        background: rgba(22, 26, 34, .72);
        color: rgba(255, 255, 255, .86);
        border: 1px solid rgba(255, 255, 255, .2);
      }
      .agl-live-dot {
        width: 6px;
        height: 6px;
        flex: none;
        border-radius: 50%;
        background: currentColor;
      }
      .agl-live-dot.is-off {
        opacity: .55;
      }
      .agl-hud {
        position: absolute;
        left: 10px;
        right: 8px;
        bottom: 8px;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
      }
      .agl-runtime {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        padding: 3px 7px;
        border-radius: 6px;
        background: rgba(10, 14, 22, .78);
        color: rgba(255, 255, 255, .92);
        font-size: 11px;
        font-weight: 650;
        line-height: 1;
        letter-spacing: .01em;
        white-space: nowrap;
        backdrop-filter: blur(3px);
      }
      .agl-runtime > span {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .agl-clock {
        width: 12px;
        height: 12px;
        flex: none;
        display: block;
      }
      .agl-phase {
        flex: none;
        max-width: 48%;
        margin-left: auto;
        padding: 3px 7px;
        border-radius: 6px;
        background: rgba(10, 14, 22, .84);
        color: #fff;
        font-size: 11px;
        font-weight: 650;
        line-height: 1.1;
        letter-spacing: .01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        backdrop-filter: blur(3px);
      }
      .agl-caption {
        display: block;
        min-width: 0;
        padding: 0 1px;
      }
      .agl-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 600;
        line-height: 1.5;
        letter-spacing: .005em;
        overflow-wrap: anywhere;
        text-wrap: pretty;
      }
      .agl-title.is-placeholder {
        color: var(--dsw-alias-label-secondary);
        font-weight: 500;
      }
      .agl-character-name {
        display: inline;
        margin-right: 5px;
        color: var(--dsw-alias-label-secondary);
        font-family: inherit;
        font-size: 13px;
        font-weight: 400;
        line-height: inherit;
        letter-spacing: 0;
        white-space: nowrap;
      }
      .agl-empty {
        grid-column: 1 / -1;
        padding: 18px 6px;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        text-align: center;
      }
      .agl-error {
        margin: 10px 12px 0;
        padding: 7px 9px;
        border: 1px solid var(--dsw-alias-state-error-primary);
        border-radius: 8px;
        color: var(--dsw-alias-state-error-primary);
        font-size: 12px;
        overflow-wrap: anywhere;
      }
    `

    function formatElapsed(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return ''
      const sec = Math.floor(ms / 1000)
      const h = Math.floor(sec / 3600)
      const m = Math.floor((sec % 3600) / 60)
      const s = sec % 60
      if (h > 0) {
        return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
      }
      return m + ':' + String(s).padStart(2, '0')
    }

    function normalizeTheme(value) {
      const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
      return THEME_IDS.indexOf(normalized) >= 0 ? normalized : DEFAULT_THEME
    }

    function ClockIcon() {
      return h('svg', {
        className: 'agl-clock',
        viewBox: '0 0 16 16',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('circle', { cx: 8, cy: 8, r: 6.1, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', {
          d: 'M8 4.5 V8.2 L10.5 9.7',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function fallbackInitial(name) {
      const text = Array.from(String(name || '')).slice(0, 1).join('')
      return text || '?'
    }

    function formatAnswer(raw) {
      let text = String(raw || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/[*_#>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (!text) return null
      // Only turn "等于" into "=" inside an arithmetic-looking expression.
      // "相当于..." must stay untouched.
      text = text.replace(/^等于\s*(?=\d)/, '= ')
      text = text.replace(/([0-9)）])\s*等于\s*(?=[0-9(（])/g, '$1=')

      // Split sentences/clauses while protecting decimals, thousands separators
      // and percentages (0.3, 1,000, 18.6%, 1,286.50).
      const parts = []
      let current = ''
      const chars = Array.from(text)
      const push = () => {
        const part = current.trim()
        if (part) parts.push(part)
        current = ''
      }
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]
        const prev = i > 0 ? chars[i - 1] : ''
        const next = i + 1 < chars.length ? chars[i + 1] : ''
        if (ch === '。' || ch === '！' || ch === '？' || ch === '；' || ch === '!' || ch === '?' || ch === ';') {
          push()
          continue
        }
        if (ch === '，') {
          push()
          continue
        }
        if (ch === ',') {
          if (/[0-9]/.test(prev) && /[0-9]/.test(next)) {
            current += ch
            continue
          }
          push()
          continue
        }
        if (ch === '.') {
          if (/[0-9]/.test(prev) && /[0-9]/.test(next)) {
            current += ch
            continue
          }
          if (next === '.' || prev === '.') {
            current += ch
            continue
          }
          push()
          continue
        }
        current += ch
      }
      push()

      let head = parts[0] || text
      let tail = parts[1] || ''
      if (/^[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(head)) head = '= ' + head
      let headClass = 'is-long'
      const headLength = Array.from(head).length
      if (headLength <= 3) headClass = 'is-short'
      else if (headLength <= 9) headClass = 'is-mid'
      return { head, tail, headClass }
    }

    const WORK_CATEGORY_KEYS = {
      code: 'work.code',
      terminal: 'work.terminal',
      web: 'work.web',
      doc: 'work.doc',
      search: 'work.search',
      image: 'work.image',
      answer: 'work.answer',
    }

    function WorkConsole({ work, phaseKey, phase, live, t }) {
      const kind = work && typeof work.kind === 'string' ? work.kind : ''
      const op = work && typeof work.op === 'string' ? work.op : ''
      const workLabel = work && typeof work.label === 'string' ? work.label.trim() : ''
      const stat = work && typeof work.stat === 'string' ? work.stat.trim() : ''
      const added = work && Number.isFinite(work.added) ? work.added : 0
      const deleted = work && Number.isFinite(work.deleted) ? work.deleted : 0
      const hasDiff = added > 0 || deleted > 0
      const diffTotal = added + deleted
      const answer = work && work.kind === 'answer' && typeof work.answer === 'string' ? work.answer : ''
      const formattedAnswer = answer ? formatAnswer(answer) : null
      const isMono = kind === 'code' || kind === 'doc' || kind === 'search'

      let categoryKey = 'work.other'
      if (kind === 'doc' && (op === 'edit' || op === 'write')) categoryKey = 'work.docEdit'
      else if (kind && WORK_CATEGORY_KEYS[kind]) categoryKey = WORK_CATEGORY_KEYS[kind]
      else if (phaseKey === 'plan' || phaseKey === 'delegate') categoryKey = 'work.plan'
      else if (phaseKey === 'debug' || phaseKey === 'fix') categoryKey = 'work.fix'
      else if (phaseKey === 'verify') categoryKey = 'work.verify'
      const category = t(categoryKey)
      const label = workLabel || (formattedAnswer ? '' : phase)

      return h('div', { className: 'agl-console', 'aria-hidden': 'true' },
        h('div', { className: 'agl-console-body' },
          h('div', { className: 'agl-console-kicker' },
            h('span', { className: 'agl-console-dot' }),
            category,
          ),
          formattedAnswer
            ? h('div', { className: 'agl-console-answer' },
              h('div', { className: 'agl-console-answer-head ' + formattedAnswer.headClass }, formattedAnswer.head),
              formattedAnswer.tail ? h('div', { className: 'agl-console-answer-tail' }, formattedAnswer.tail) : null,
            )
            : h('div', { className: 'agl-console-label' + (isMono ? ' is-mono' : '') }, label),
          !formattedAnswer && (hasDiff || stat)
            ? h('div', { className: 'agl-console-stat' },
              hasDiff
                ? h(React.Fragment, null,
                  added > 0 ? h('span', { className: 'add' }, '+' + added) : null,
                  added > 0 && deleted > 0 ? h('span', { className: 'sep' }, '·') : null,
                  deleted > 0 ? h('span', { className: 'del' }, '−' + deleted) : null,
                )
                : stat,
            )
            : null,
          !formattedAnswer && hasDiff && diffTotal > 0
            ? h('div', { className: 'agl-console-bar' },
              h('span', { className: 'add', style: { width: (added / diffTotal * 100).toFixed(1) + '%' } }),
              h('span', { className: 'del', style: { width: (deleted / diffTotal * 100).toFixed(1) + '%' } }),
            )
            : null,
        ),
      )
    }

    function renderAgent(agent, t) {
      if (!agent || !agent.id) return null
      const isMain = agent.role === 'main'
      const name = typeof agent.name === 'string' && agent.name
        ? agent.name
        : (isMain ? t('agent.main') : t('agent.subagent'))
      const live = !!agent.live
      const summaryState = agent.summaryState || 'waiting'
      const summaryReady = summaryState === 'ready' && typeof agent.summary === 'string' && agent.summary
      const summaryKey = summaryState === 'ready' ? 'summary.unavailable' : summaryState
      const title = summaryReady ? agent.summary : t('summary.' + summaryKey)

      const phaseKey = agent.phaseKey || 'waiting'
      const rawPhase = t('phase.' + phaseKey)
      const phase = typeof rawPhase === 'string' && rawPhase && rawPhase.indexOf('phase.') !== 0
        ? rawPhase
        : t('phase.other')

      const hasElapsed = typeof agent.elapsedMs === 'number' && Number.isFinite(agent.elapsedMs) && agent.elapsedMs >= 0
      const stepCount = Number.isFinite(agent.stepCount) && agent.stepCount > 0 ? agent.stepCount : 0
      const runtimeParts = []
      if (hasElapsed) {
        runtimeParts.push(t(live ? 'stat.live-elapsed' : 'stat.off-elapsed', { time: formatElapsed(agent.elapsedMs) }))
      }
      if (stepCount > 0) runtimeParts.push(t('stat.step', { step: stepCount }))
      const hasRuntime = runtimeParts.length > 0

      const imageSrc = typeof agent.avatarUrl === 'string' && agent.avatarUrl ? agent.avatarUrl : ''
      const initial = fallbackInitial(name)
      const cardClass = 'agl-card' + (live ? ' is-live' : ' is-off') + (isMain ? ' is-main' : '')
      const ariaLabel = name + (isMain ? ' ' + t('agent.main') : '') + ' — ' + title
      const ownerAvatar = imageSrc
        ? h('img', {
          className: 'agl-owner-avatar' + (isMain ? ' is-main' : ''),
          src: imageSrc,
          alt: '',
          'aria-hidden': 'true',
          draggable: false,
        })
        : h('span', {
          className: 'agl-owner-initial' + (isMain ? ' is-main' : ''),
          'aria-hidden': 'true',
        }, initial)

      return h('article', {
        className: cardClass,
        key: agent.id,
        role: 'listitem',
        'aria-label': ariaLabel,
      },
        h('div', { className: 'agl-window' },
          h(WorkConsole, { work: agent.work, phaseKey, phase, live, t }),
          h('div', { className: 'agl-live-badge' + (live ? '' : ' is-off') },
            h('span', { className: 'agl-live-dot' + (live ? '' : ' is-off'), 'aria-hidden': 'true' }),
            h('span', null, live ? t('status.live') : t('status.off')),
          ),
          h('div', { className: 'agl-owner' },
            ownerAvatar,
          ),
          h('div', { className: 'agl-hud' },
            hasRuntime
              ? h('div', { className: 'agl-runtime' },
                hasElapsed ? ClockIcon() : null,
                h('span', null, runtimeParts.join(' · ')),
              )
              : null,
            h('div', { className: 'agl-phase' }, phase),
          ),
        ),
        h('div', { className: 'agl-caption' },
          h('h3', { className: 'agl-title' + (summaryReady ? '' : ' is-placeholder'), title },
            h('span', { className: 'agl-character-name' }, name),
            title,
          ),
        ),
      )
    }

    function AgentLivePanel(props) {
      const sessionId = props.sessionId
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')

      React.useEffect(() => {
        if (!sessionId) return undefined
        let cancelled = false
        let inFlight = false
        const controller = new AbortController()

        const load = async () => {
          if (inFlight || cancelled) return
          inFlight = true
          try {
            const response = await fetch(
              '/dsh-agent-live/state?session=' + encodeURIComponent(sessionId),
              { method: 'GET', cache: 'no-store', signal: controller.signal },
            )
            const payload = await response.json().catch(() => null)
            if (cancelled) return
            if (!response.ok || !payload || payload.ok === false) {
              const message = payload && payload.error ? String(payload.error) : ('HTTP ' + response.status)
              setError(message)
              if (payload && Array.isArray(payload.agents)) setState(payload)
              return
            }
            setState(payload)
            setError('')
          } catch (err) {
            if (!cancelled && err && err.name !== 'AbortError') {
              setError(String(err.message || err))
            }
          } finally {
            inFlight = false
          }
        }

        load()
        const timer = setInterval(load, 1000)
        return () => {
          cancelled = true
          clearInterval(timer)
          controller.abort()
        }
      }, [sessionId])

      const agents = state && Array.isArray(state.agents) ? state.agents : []
      const theme = normalizeTheme(state && state.theme)
      const children = []
      children.push(h('style', { key: 'style' }, CSS))
      if (error) {
        children.push(h('div', { className: 'agl-error', key: 'err' }, t('error') + ' · ' + error))
      }
      if (!state) {
        children.push(h('div', { className: 'agl-list', key: 'list' },
          h('div', { className: 'agl-empty', key: 'loading' }, t('loading')),
        ))
      } else if (agents.length === 0) {
        children.push(h('div', { className: 'agl-list', key: 'list' },
          h('div', { className: 'agl-empty', key: 'empty' }, t('empty')),
        ))
      } else {
        // The host already sorts cards (main first, responsibility groups
        // internally ordered by activity) — no group labels are shown.
        const items = agents.map((agent) => renderAgent(agent, t)).filter(Boolean)
        children.push(h('div', { className: 'agl-list', key: 'list', role: 'list' },
          items,
        ))
      }

      return h('section', { className: 'agl-root', 'data-agent-live': '', 'data-theme': theme }, children)
    }

    const SETTINGS_CSS = `
      .agl-settings { display: flex; flex-direction: column; gap: 6px; padding: 12px 0; }
      .agl-settings label { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 500; }
      .agl-settings select { padding: 6px 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; }
      .agl-settings select:disabled { opacity: 0.65; }
      .agl-settings p { margin: 0; font-size: 12px; }
      .agl-settings .agl-settings-muted { color: var(--dsw-alias-label-secondary); }
      .agl-settings .agl-settings-error { color: var(--dsw-alias-state-error-primary); }
      .agl-settings .agl-settings-success { color: var(--dsw-alias-state-success-primary); }
    `

    function AgentLiveSettings(props) {
      const { t, view, form } = props
      const selectId = React.useId()
      const descriptionId = selectId + '-description'
      const readOnlyId = selectId + '-readonly'
      const messageId = selectId + '-message'
      const [saving, setSaving] = React.useState(false)
      const [message, setMessage] = React.useState(null)
      const state = form && form.state
      const value = normalizeTheme(state && state.status === 'ready' && state.value
        ? state.value.theme
        : DEFAULT_THEME)

      if (view === 'summary') {
        return h('span', null, t('settings.summary', { theme: t('theme.' + value) }))
      }

      const style = h('style', null, SETTINGS_CSS)
      if (!form || !state) {
        return h('div', { className: 'agl-settings' },
          style,
          h('p', { className: 'agl-settings-muted', role: 'status', 'aria-live': 'polite' }, t('settings.pending')))
      }
      if (state.status === 'loading') {
        return h('div', { className: 'agl-settings' },
          style,
          h('p', { className: 'agl-settings-muted', role: 'status', 'aria-live': 'polite' }, t('settings.pending')))
      }
      if (state.status !== 'ready') {
        return h('div', { className: 'agl-settings' },
          style,
          h('p', { className: 'agl-settings-muted', role: 'status', 'aria-live': 'polite' }, t('unavailable')))
      }

      const describedBy = [descriptionId, state.writable ? null : readOnlyId, message ? messageId : null]
        .filter(Boolean)
        .join(' ')

      const onChange = async (event) => {
        const next = normalizeTheme(event.target.value)
        if (saving) return
        setSaving(true)
        setMessage(null)
        try {
          const accepted = await form.mutate(
            [{ op: 'set', path: ['theme'], value: next }],
            state.revision,
          )
          setMessage({
            kind: accepted ? 'success' : 'error',
            text: accepted ? t('saved') : t('saveFailed'),
          })
        } catch (error) {
          const detail = error && typeof error.message === 'string' && error.message
            ? ': ' + error.message
            : ''
          setMessage({ kind: 'error', text: t('saveError') + detail })
        } finally {
          setSaving(false)
        }
      }

      return h('div', { className: 'agl-settings' },
        style,
        h('label', { htmlFor: selectId }, t('settings.title')),
        h('select', {
          id: selectId,
          value,
          disabled: saving || !state.writable,
          'aria-describedby': describedBy,
          onChange,
        }, THEME_IDS.map((id) => h('option', { key: id, value: id }, t('theme.' + id)))),
        h('p', { id: descriptionId, className: 'agl-settings-muted' }, t('settings.description')),
        state.writable ? null : h('p', { id: readOnlyId, className: 'agl-settings-error' }, t('readOnly')),
        message
          ? h('p', {
            id: messageId,
            className: message.kind === 'error' ? 'agl-settings-error' : 'agl-settings-success',
            role: message.kind === 'error' ? 'alert' : 'status',
            'aria-live': 'polite',
          }, message.text)
          : null,
        saving
          ? h('p', { className: 'agl-settings-muted', role: 'status', 'aria-live': 'polite' }, t('saving'))
          : null)
    }

    return {
      inject: ['slots', 'sidebarRight', 'sidebarRightTabs', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)

        ctx.effect(() => ctx.locale.register(NS, {
          zh,
          en,
          ja: en,
          es: en,
          fr: en,
          de: en,
          ru: en,
          pt: en,
        }), 'agent-live: dictionaries')

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          title: () => t('tab.title'),
          guide: [{
            id: 'agent-live',
            order: 60,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
          }],
        }), 'agent-live: tab type')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
          inject: () => ({ t }),
        }, AgentLivePanel)), 'agent-live: tab body')

        ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: '@local/dsh-agent-live#dsh-agent-live',
          locale: NS,
        }, AgentLiveSettings)), 'agent-live: settings page')

        ctx.effect(() => {
          const opened = new Set()
          const timers = new Set()

          const openWhenReady = (sessionId, attempt) => {
            if (!sessionId || opened.has(sessionId)) return
            const handle = setTimeout(() => {
              timers.delete(handle)
              if (ctx.sidebarRight.mounted.getSnapshot() !== sessionId) return
              try {
                ctx.sidebarRight.openTab(TAB_KIND)
                opened.add(sessionId)
              } catch (err) {
                if (attempt < 8) openWhenReady(sessionId, attempt + 1)
              }
            }, attempt === 0 ? 80 : 250)
            timers.add(handle)
          }

          const unsubscribe = ctx.sidebarRight.mounted.subscribe(() => {
            const id = ctx.sidebarRight.mounted.getSnapshot()
            if (id) openWhenReady(id, 0)
          })
          const initial = ctx.sidebarRight.mounted.getSnapshot()
          if (initial) openWhenReady(initial, 0)

          return () => {
            if (typeof unsubscribe === 'function') unsubscribe()
            for (const handle of timers) clearTimeout(handle)
            timers.clear()
          }
        }, 'agent-live: auto open')
      },
    }
  },
})
