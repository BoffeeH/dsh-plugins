window.__ModuleLoader__.load({
  id: '@local/dsh-quick-switch',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useId, useState } = React
    const h = React.createElement

    /** Package name, also the `plugins.bundle.config` key on the Plugins page. */
    const PKG = '@local/dsh-quick-switch'
    /** Loader row id; also the settings namespace exposed to the browser. */
    const ENTRY_ID = 'dsh-quick-switch'
    const NS = 'quickSwitch'
    /** Browser-local sidebar view state, written by dsh-client-ui-workspace. */
    const SIDEBAR_VIEW_STORE_KEY = 'dsh.workspace.view.v5'
    /** The flat-list account inside dsh-client-ui-workspace's view store. */
    const FLAT_SESSION_ORDER_KEY = '__flat_session_order__'
    const NOTICE_HOLD_MS = 3000
    const COMMAND_ORDER = [
      'quickSwitch.returnToChat',
      'quickSwitch.previousChat',
      'quickSwitch.nextChat',
      'quickSwitch.previousWorkspace',
      'quickSwitch.nextWorkspace',
    ]

    const zh = {
      'cmd.returnToChat': '回到最近活跃的聊天',
      'cmd.previousChat': '上一个聊天',
      'cmd.nextChat': '下一个聊天',
      'cmd.previousWorkspace': '上一个工作区',
      'cmd.nextWorkspace': '下一个工作区',
      'settings.title': '快捷切换',
      'settings.description': '用键盘在聊天和工作区之间跳转，改动即时生效。',
      'settings.cycle.title': '循环切换',
      'settings.cycle.description': '开启后，在第一个或最后一个聊天 / 工作区继续切换会从另一端绕回；关闭时停在最上端或最下端。默认关闭。',
      'settings.boundaryNotice.title': '到边界时提示',
      'settings.boundaryNotice.description': '默认开启。关闭循环切换时，到达最上端或最下端会短暂提示，而不会切换。',
      'settings.boundaryNotice.inactive': '当前循环切换已开启，此项暂不生效。',
      'settings.shortcuts.title': '快捷键',
      'settings.shortcuts.description': '下面是在 DSH 快捷键设置中，当前分配给这五条命令的键位。',
      'settings.shortcuts.hint': '在「设置 → 通用 → 编辑快捷键」中可改键；搜索「聊天」「工作区」或「快捷切换」即可找到它们。',
      'settings.command': '命令',
      'settings.currentKeys': '当前键位',
      'settings.unassigned': '未绑定',
      'settings.reset': '恢复默认',
      'settings.resetFor': '恢复默认：{name}',
      'settings.loading': '正在读取设置…',
      'settings.unavailable': '暂时读不到这个插件的设置。请确认插件已启用并稍后重试。',
      'settings.readOnly': '当前配置为只读，无法在这里修改设置。',
      'settings.saving': '正在保存…',
      'settings.saved': '设置已保存',
      'settings.resetDone': '已恢复默认',
      'settings.saveFailed': '保存失败，请重试。',
      'notice.noChat': '还没有聊天',
      'notice.noWorkspace': '还没有工作区',
      'notice.noWorkspaceForChat': '当前聊天不在任何工作区中',
      'notice.noChatsInWorkspace': '当前工作区没有可切换的聊天',
      'notice.firstChat': '已经是第一个聊天',
      'notice.lastChat': '已经是最后一个聊天',
      'notice.firstWorkspace': '已经是第一个工作区',
      'notice.lastWorkspace': '已经是最后一个工作区',
      'notice.switchFailed': '切换失败，请重试',
      'notice.notReady': '聊天数据还在加载，请稍后再试',
    }

    const en = {
      'cmd.returnToChat': 'Return to last active chat',
      'cmd.previousChat': 'Previous chat',
      'cmd.nextChat': 'Next chat',
      'cmd.previousWorkspace': 'Previous workspace',
      'cmd.nextWorkspace': 'Next workspace',
      'settings.title': 'Quick switch',
      'settings.description': 'Move between chats and workspaces from the keyboard. Changes apply immediately.',
      'settings.cycle.title': 'Cycle switching',
      'settings.cycle.description': 'When on, going past the first or last chat or workspace wraps to the other end. When off, navigation stops at the top or bottom. Off by default.',
      'settings.boundaryNotice.title': 'Notify at the ends',
      'settings.boundaryNotice.description': 'On by default. When cycling is off, show a brief notice at the first or last item instead of switching.',
      'settings.boundaryNotice.inactive': 'Cycle switching is on, so this option has no effect right now.',
      'settings.shortcuts.title': 'Keyboard shortcuts',
      'settings.shortcuts.description': 'The keys currently assigned to these five commands in DSH keyboard shortcuts.',
      'settings.shortcuts.hint': 'Change them in Settings → General → Edit shortcuts; search “chat”, “workspace”, or “quick switch” to find them.',
      'settings.command': 'Command',
      'settings.currentKeys': 'Current keys',
      'settings.unassigned': 'Not assigned',
      'settings.reset': 'Reset to default',
      'settings.resetFor': 'Reset to default: {name}',
      'settings.loading': 'Reading settings…',
      'settings.unavailable': 'These settings are not available right now. Make sure the plugin is on and try again.',
      'settings.readOnly': 'The current configuration is read-only, so settings cannot be changed here.',
      'settings.saving': 'Saving…',
      'settings.saved': 'Settings saved',
      'settings.resetDone': 'Defaults restored',
      'settings.saveFailed': 'Could not save. Try again.',
      'notice.noChat': 'There is no chat yet',
      'notice.noWorkspace': 'There is no workspace yet',
      'notice.noWorkspaceForChat': 'The current chat is not in any workspace',
      'notice.noChatsInWorkspace': 'There is no chat to switch to in this workspace',
      'notice.firstChat': 'Already at the first chat',
      'notice.lastChat': 'Already at the last chat',
      'notice.firstWorkspace': 'Already at the first workspace',
      'notice.lastWorkspace': 'Already at the last workspace',
      'notice.switchFailed': 'Could not switch. Try again.',
      'notice.notReady': 'Chats are still loading. Try again in a moment.',
    }

    const CSS = `
.dsh-quick-switch {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
}
.dsh-quick-switch-head { display: flex; flex-direction: column; gap: 4px; }
.dsh-quick-switch-title {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}
.dsh-quick-switch-lead {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-rows { display: flex; flex-direction: column; }
.dsh-quick-switch-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-quick-switch-row:first-child { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dsh-quick-switch-rowText {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 24px;
}
.dsh-quick-switch-rowTitle {
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
.dsh-quick-switch-rowDesc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-rowControl { display: flex; align-items: center; gap: 10px; flex: none; }
.dsh-quick-switch-switch {
  box-sizing: border-box;
  position: relative;
  flex: 0 0 auto;
  width: 36px;
  height: 20px;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
  cursor: pointer;
}
.dsh-quick-switch-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.dsh-quick-switch-switch:disabled { cursor: default; opacity: 0.5; }
.dsh-quick-switch-switch[aria-disabled='true'] { cursor: default; opacity: 0.6; }
.dsh-quick-switch-switch:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));
  outline-offset: 2px;
}
.dsh-quick-switch-thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-switch-thumb, #ffffff);
  transition: transform 120ms ease;
}
.dsh-quick-switch-switch[aria-checked='true'] .dsh-quick-switch-thumb {
  transform: translateX(16px);
  background: var(--dsw-alias-label-primary-foreground, #ffffff);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-quick-switch-thumb { transition: none; }
}
.dsh-quick-switch-reset {
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-quick-switch-reset:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-quick-switch-reset:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));
  outline-offset: 2px;
}
.dsh-quick-switch-reset:disabled { cursor: default; opacity: 0.5; }
.dsh-quick-switch-reset[aria-disabled='true'] { cursor: default; opacity: 0.5; }
.dsh-quick-switch-shortcutsSection { display: flex; flex-direction: column; gap: 8px; }
.dsh-quick-switch-shortcuts {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-1, transparent);
}
.dsh-quick-switch-shortcuts th,
.dsh-quick-switch-shortcuts td {
  padding: 8px 12px;
  text-align: left;
  vertical-align: middle;
}
.dsh-quick-switch-shortcuts thead th {
  background: var(--dsw-alias-bg-layer-2, transparent);
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-shortcuts thead th:last-child { text-align: right; }
.dsh-quick-switch-shortcuts tbody th,
.dsh-quick-switch-shortcuts tbody td {
  border-top: 0.5px solid var(--dsw-alias-border-l1, var(--dsw-alias-border-l2));
  padding-top: 10px;
  padding-bottom: 10px;
}
.dsh-quick-switch-shortcutName {
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--dsw-alias-label-primary);
}
.dsh-quick-switch-shortcutKeys { text-align: right !important; white-space: nowrap; }
.dsh-quick-switch-keycaps {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 26px;
  max-width: 100%;
  box-sizing: border-box;
  padding: 2px 10px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base)));
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 20px;
}
.dsh-quick-switch-kbd {
  font: inherit;
  font-size: 12px;
  line-height: 20px;
  color: inherit;
  white-space: nowrap;
}
.dsh-quick-switch-plus { font-size: 12px; line-height: 20px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.dsh-quick-switch-unassigned {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 26px;
  padding: 0 12px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base)));
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
}
.dsh-quick-switch-hint {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-note {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-state {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-state-error-primary, var(--dsw-alias-label-secondary));
}
.dsh-quick-switch-loading {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-quick-switch-feedback { margin: 0; font-size: 12px; line-height: 18px; }
.dsh-quick-switch-feedback.ok {
  color: var(--dsw-alias-label-primary);
  color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 48%, var(--dsw-alias-label-primary));
}
.dsh-quick-switch-feedback.error { color: var(--dsw-alias-state-error-primary); }
.dsh-quick-switch-notice {
  position: fixed;
  top: 40px;
  left: 50%;
  z-index: 1100;
  pointer-events: none;
  display: flex;
  align-items: center;
  width: max-content;
  max-width: min(640px, calc(100vw - 48px));
  padding: 12px 16px;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-toast-bg, var(--dsw-alias-bg-overlay));
  color: var(--dsw-alias-toast-label, var(--dsw-alias-label-primary));
  box-shadow: var(--dsw-shadow-lv3, 0 8px 24px rgba(0, 0, 0, 0.18));
  font-size: 14px;
  line-height: 22px;
  transform: translateX(-50%);
  animation: dsh-quick-switch-notice-in 160ms ease-out;
}
@keyframes dsh-quick-switch-notice-in {
  from { opacity: 0; transform: translate(-50%, -6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-quick-switch-notice { animation: none; }
}
@media (max-width: 520px) {
  .dsh-quick-switch-row { align-items: flex-start; }
  .dsh-quick-switch-rowText { padding-right: 8px; }
  .dsh-quick-switch-shortcuts th,
  .dsh-quick-switch-shortcuts td { padding-left: 8px; padding-right: 8px; }
  .dsh-quick-switch-keycaps { padding-left: 8px; padding-right: 8px; }
}
`

    // ---- Pure ordering and lookup helpers ---------------------------------

    /** The Session the main view currently retains, or undefined. */
    function mainViewRow(sessions) {
      let found
      for (const row of Object.values(sessions.byId)) {
        if ((row.retainedBy && row.retainedBy.mainView ? row.retainedBy.mainView : 0) > 0) found = row
      }
      return found
    }

    /** Walk a subagent/side conversation up to the top-level chat the sidebar shows. */
    function topLevelRow(sessions, id) {
      let row = id === undefined ? undefined : sessions.byId[id]
      const seen = new Set()
      while (row !== undefined && (row.origin === 'subagent' || row.origin === 'side')
        && row.parentId !== undefined && !seen.has(row.id)) {
        seen.add(row.id)
        const parent = sessions.byId[row.parentId]
        if (parent === undefined) break
        row = parent
      }
      return row
    }

    function orderByRecency(ids, byId) {
      return ids.flatMap((id) => {
        const row = byId[id]
        return row === undefined ? [] : [{ id, rank: row.updatedAt }]
      }).sort((a, b) => {
        if (a.rank !== b.rank) return b.rank - a.rank
        return a.id < b.id ? -1 : 1
      }).map(entry => entry.id)
    }

    /**
     * The same projection the Workspace sidebar uses for manual order, copied
     * from dsh-client-ui-workspace's `reconcileManualOrder`. Saved relative
     * positions win; newly seen pinned rows lead; the rest follow by recency.
     */
    function reconcileManualOrder(memberIds, savedOrder, byId, state) {
      const members = new Map(memberIds.map(id => [id, id]))
      const included = new Set()
      const ordered = []
      for (const key of savedOrder === undefined ? [] : savedOrder) {
        const id = members.get(key)
        if (id === undefined || included.has(key)) continue
        ordered.push(id)
        included.add(key)
      }
      const archived = new Set(state.archivedSessionIds === undefined ? [] : state.archivedSessionIds)
      const pins = []
      for (const sessionId of state.pinnedSessionIds === undefined ? [] : state.pinnedSessionIds) {
        const id = members.get(sessionId)
        if (id === undefined || included.has(id) || archived.has(id) || byId[id] === undefined) continue
        pins.push(id)
        included.add(id)
      }
      const ordinary = []
      const archives = []
      for (const id of orderByRecency([...members.values()].filter(id => !included.has(id)), byId)) {
        if (archived.has(id)) archives.push(id)
        else ordinary.push(id)
      }
      return [...pins, ...ordered, ...ordinary, ...archives]
    }

    /**
     * Read the sidebar's browser-local view preferences (grouping mode, order
     * mode and saved manual orders). Missing, foreign, or unreadable data
     * falls back to the sidebar defaults: workspace groups in recency order.
     * This key belongs to dsh-client-ui-workspace and only affects which
     * target is chosen; a future key bump silently degrades to those defaults.
     */
    function readSidebarPrefs() {
      const fallback = { groupBy: 'workspace', orderBy: 'updated', sessionOrderByAccount: {} }
      try {
        if (typeof window === 'undefined' || window.localStorage === undefined) return fallback
        const raw = window.localStorage.getItem(SIDEBAR_VIEW_STORE_KEY)
        if (raw === null || typeof raw !== 'string') return fallback
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback
        const accounts = {}
        if (parsed.sessionOrderByAccount !== null && typeof parsed.sessionOrderByAccount === 'object') {
          for (const [key, value] of Object.entries(parsed.sessionOrderByAccount)) {
            if (Array.isArray(value)) accounts[key] = value.filter(item => typeof item === 'string')
          }
        }
        return {
          groupBy: parsed.groupBy === 'flat' ? 'flat' : 'workspace',
          orderBy: parsed.orderBy === 'manual' ? 'manual' : 'updated',
          sessionOrderByAccount: accounts,
        }
      } catch (_error) {
        return fallback
      }
    }

    /** Apply the sidebar's order mode, then its blank/pin sectioning. */
    function arrangeChats(ids, accountKey, prefs, sessions, workspaces) {
      const archived = new Set(workspaces.archivedSessionIds === undefined ? [] : workspaces.archivedSessionIds)
      const pinned = new Set(workspaces.pinnedSessionIds === undefined ? [] : workspaces.pinnedSessionIds)
      const base = prefs.orderBy === 'manual'
        ? reconcileManualOrder(ids, prefs.sessionOrderByAccount[accountKey], sessions.byId, workspaces)
        : orderByRecency(ids, sessions.byId)
      const blank = base.filter(id => sessions.byId[id] !== undefined && sessions.byId[id].blank === true)
      const rest = base.filter(id => sessions.byId[id] === undefined || sessions.byId[id].blank !== true)
      const leading = rest.filter(id => pinned.has(id) && !archived.has(id))
      const ordinary = rest.filter(id => !(pinned.has(id) && !archived.has(id)))
      return [...blank, ...leading, ...ordinary]
    }

    /**
     * The chats of one workspace in the order the sidebar shows them: the
     * selected blank first, then pinned chats, then the rest; archived,
     * subagent, side, and hidden blank chats are left out. It mirrors the
     * sidebar's per-workspace order (`orderedWorkspaces` + `deriveGroups`),
     * and in the flat view follows the flat list's order narrowed to this
     * workspace's members. The workspace order mode and saved manual order
     * are the sidebar's own.
     */
    function visibleChats(workspace, sessions, workspaces, currentTopId) {
      const archived = new Set(workspaces.archivedSessionIds === undefined ? [] : workspaces.archivedSessionIds)
      const currentBlankId = currentTopId !== undefined
        && sessions.byId[currentTopId] !== undefined && sessions.byId[currentTopId].blank === true
        ? currentTopId : undefined
      const isVisible = (id) => {
        const row = sessions.byId[id]
        if (row === undefined || archived.has(id)) return false
        if (row.origin === 'subagent' || row.origin === 'side') return false
        if (row.blank && id !== currentBlankId) return false
        return true
      }
      const prefs = readSidebarPrefs()
      if (prefs.groupBy === 'flat') {
        const members = new Set(workspace.sessionIds)
        return arrangeChats(sessions.ids.filter(id => members.has(id) && isVisible(id)),
          FLAT_SESSION_ORDER_KEY, prefs, sessions, workspaces)
      }
      return arrangeChats(workspace.sessionIds.filter(isVisible), workspace.workspaceId, prefs, sessions, workspaces)
    }

    /** The most recently active non-blank chat in one workspace, or undefined. */
    function mostRecentChatInWorkspace(workspace, sessions, workspaces, currentTopId) {
      const chats = visibleChats(workspace, sessions, workspaces, currentTopId)
      let best
      for (const id of chats) {
        const row = sessions.byId[id]
        if (row === undefined || row.blank) continue
        if (best === undefined || row.updatedAt > best.updatedAt) best = row
      }
      return best
    }

    /** Most recently active ordinary chat across every workspace (and ungrouped). */
    function mostRecentEligibleChat(sessions, workspaces, includeBlank) {
      const archived = new Set(workspaces.archivedSessionIds === undefined ? [] : workspaces.archivedSessionIds)
      let best
      for (const row of Object.values(sessions.byId)) {
        if (archived.has(row.id)) continue
        if (row.origin === 'subagent' || row.origin === 'side') continue
        if (!includeBlank && row.blank) continue
        if (best === undefined || row.updatedAt > best.updatedAt
          || (row.updatedAt === best.updatedAt && row.id < best.id)) best = row
      }
      return best
    }

    /** Anchor for current-workspace/current-chat operations: the main view, else the most recent chat. */
    function anchorRow(sessions, workspaces) {
      const main = mainViewRow(sessions)
      if (main !== undefined) return topLevelRow(sessions, main.id)
      const recent = mostRecentEligibleChat(sessions, workspaces, false)
        ?? mostRecentEligibleChat(sessions, workspaces, true)
      return recent === undefined ? undefined : topLevelRow(sessions, recent.id)
    }

    // ---- Browser UI helpers ------------------------------------------------

    function createNoticeStore() {
      let notice = null
      let seq = 0
      const listeners = new Set()
      const emit = () => { for (const listener of [...listeners]) listener() }
      return {
        getSnapshot: () => notice,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        show: (text, tone) => {
          seq += 1
          notice = { text, tone: tone === 'error' ? 'error' : 'info', seq }
          emit()
        },
        dismiss: (targetSeq) => {
          if (notice === null || notice.seq !== targetSeq) return
          notice = null
          emit()
        },
      }
    }

    function NoticeOverlay(props) {
      const notice = props.useNotice(value => value)
      useEffect(() => {
        if (notice === null) return undefined
        const seq = notice.seq
        const timer = setTimeout(() => { props.dismiss(seq) }, NOTICE_HOLD_MS)
        return () => { clearTimeout(timer) }
      }, [notice, props.dismiss])
      if (notice === null) return null
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', {
          key: notice.seq,
          className: 'dsh-quick-switch-notice',
          role: notice.tone === 'error' ? 'alert' : 'status',
          'aria-live': notice.tone === 'error' ? 'assertive' : 'polite',
          'aria-atomic': 'true',
        }, notice.text))
    }

    function ToggleRow(props) {
      const { field, title, description, checked, disabled, busy, resetLabel, showReset, onToggle, onReset, idPrefix } = props
      const titleId = idPrefix + '-title'
      const descId = idPrefix + '-desc'
      return h('div', { className: 'dsh-quick-switch-row' },
        h('div', { className: 'dsh-quick-switch-rowText' },
          h('div', { className: 'dsh-quick-switch-rowTitle', id: titleId }, title),
          h('div', { className: 'dsh-quick-switch-rowDesc', id: descId }, description)),
        h('div', { className: 'dsh-quick-switch-rowControl' },
          showReset
            ? h('button', {
              type: 'button',
              className: 'dsh-quick-switch-reset',
              disabled,
              'aria-disabled': disabled || busy || undefined,
              'aria-label': resetLabel,
              onClick: () => { if (!busy) onReset() },
            }, props.resetText)
            : null,
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': checked,
            'aria-labelledby': titleId,
            'aria-describedby': descId,
            'aria-disabled': disabled || busy || undefined,
            'aria-busy': busy || undefined,
            className: 'dsh-quick-switch-switch',
            disabled,
            onClick: () => { if (!busy) onToggle(!checked) },
          }, h('span', { className: 'dsh-quick-switch-thumb' }))))
    }

    function SettingsPanel(props) {
      const { t, useSettings, useShortcuts, save, unset } = props
      const snapshot = useSettings(value => value)
      const catalog = useShortcuts(rows => rows)
      const [pending, setPending] = useState(null)
      const [feedback, setFeedback] = useState(null)
      const idPrefix = 'dsh-quick-switch-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')

      useEffect(() => {
        if (feedback === null || feedback.tone !== 'success') return undefined
        const timer = setTimeout(() => { setFeedback(null) }, 2400)
        return () => { clearTimeout(timer) }
      }, [feedback])

      const applyChange = useCallback(async (field, next) => {
        if (pending !== null) return
        setPending(field)
        setFeedback(null)
        let accepted = false
        try {
          accepted = await save(field, next)
        } catch (error) {
          console.warn('[quick-switch] setting save failed:', error)
        }
        setPending(null)
        setFeedback(accepted === true
          ? { tone: 'success', key: 'settings.saved' }
          : { tone: 'error', key: 'settings.saveFailed' })
      }, [pending, save])

      const resetField = useCallback(async (field) => {
        if (pending !== null) return
        setPending(field)
        setFeedback(null)
        let accepted = false
        try {
          accepted = await unset(field)
        } catch (error) {
          console.warn('[quick-switch] setting reset failed:', error)
        }
        setPending(null)
        setFeedback(accepted === true
          ? { tone: 'success', key: 'settings.resetDone' }
          : { tone: 'error', key: 'settings.saveFailed' })
      }, [pending, unset])

      const status = snapshot === undefined || snapshot === null ? 'loading' : snapshot.status
      const ready = status === 'ready' && snapshot.value !== null && typeof snapshot.value === 'object'
      const value = ready ? snapshot.value : {}
      const writable = ready && snapshot.writable === true
      const user = ready && snapshot.user !== null && typeof snapshot.user === 'object' ? snapshot.user : null
      const overridden = (field) => user !== null && Object.prototype.hasOwnProperty.call(user, field)
      const rows = [
        { field: 'cycle', titleKey: 'settings.cycle.title', descKey: 'settings.cycle.description' },
        { field: 'boundaryNotice', titleKey: 'settings.boundaryNotice.title', descKey: 'settings.boundaryNotice.description' },
      ]

      let settingsBlock
      if (status === 'loading') {
        settingsBlock = h('p', { className: 'dsh-quick-switch-loading' }, t('settings.loading'))
      } else if (!ready) {
        settingsBlock = h('p', { className: 'dsh-quick-switch-state', role: 'status' }, t('settings.unavailable'))
      } else {
        settingsBlock = h(React.Fragment, null,
          rows.map((row) => {
            const title = t(row.titleKey)
            const inactive = row.field === 'boundaryNotice' && value.cycle === true
            return h(ToggleRow, {
              key: row.field,
              field: row.field,
              idPrefix: idPrefix + '-' + row.field,
              title,
              description: t(row.descKey) + (inactive ? ' ' + t('settings.boundaryNotice.inactive') : ''),
              checked: row.field === 'boundaryNotice' ? value.boundaryNotice !== false : value.cycle === true,
              disabled: !writable || (pending !== null && pending !== row.field),
              busy: pending === row.field,
              showReset: overridden(row.field),
              resetText: t('settings.reset'),
              resetLabel: t('settings.resetFor', { name: title }),
              onToggle: (next) => { void applyChange(row.field, next) },
              onReset: () => { void resetField(row.field) },
            })
          }),
          writable ? null : h('p', { className: 'dsh-quick-switch-note' }, t('settings.readOnly')))
      }

      const shortcutRows = COMMAND_ORDER.map((id) => {
        const entry = Array.isArray(catalog) ? catalog.find(candidate => candidate.id === id) : undefined
        const keys = entry !== undefined && Array.isArray(entry.keys) ? entry.keys : []
        return { id, label: entry !== undefined && typeof entry.label === 'string' ? entry.label : t('cmd.' + id.slice('quickSwitch.'.length)), keys }
      }).map((row) => h('tr', { className: 'dsh-quick-switch-shortcutRow', key: row.id },
        h('th', { scope: 'row', className: 'dsh-quick-switch-shortcutName' }, row.label),
        h('td', { className: 'dsh-quick-switch-shortcutKeys' },
          row.keys.length === 0
            ? h('span', { className: 'dsh-quick-switch-unassigned' }, t('settings.unassigned'))
            : h('span', { className: 'dsh-quick-switch-keycaps' },
              row.keys.map((key, index) => key === '+'
                ? h('span', { className: 'dsh-quick-switch-plus', key: 'plus-' + index }, '+')
                : h('kbd', { className: 'dsh-quick-switch-kbd', key: index + '-' + key }, key))))))

      const shortcutsHeadingId = idPrefix + '-shortcuts'

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dsh-quick-switch' },
          h('div', { className: 'dsh-quick-switch-head' },
            h('h4', { className: 'dsh-quick-switch-title' }, t('settings.title')),
            h('p', { className: 'dsh-quick-switch-lead' }, t('settings.description'))),
          h('div', { className: 'dsh-quick-switch-rows' }, settingsBlock),
          pending !== null
            ? h('p', {
              className: 'dsh-quick-switch-feedback',
              role: 'status',
              'aria-live': 'polite',
            }, t('settings.saving'))
            : feedback === null
              ? null
              : h('p', {
                className: 'dsh-quick-switch-feedback ' + (feedback.tone === 'success' ? 'ok' : 'error'),
                role: feedback.tone === 'success' ? 'status' : 'alert',
              }, t(feedback.key)),
          h('div', { className: 'dsh-quick-switch-shortcutsSection' },
            h('h4', { className: 'dsh-quick-switch-title', id: shortcutsHeadingId }, t('settings.shortcuts.title')),
            h('p', { className: 'dsh-quick-switch-lead' }, t('settings.shortcuts.description')),
            h('table', { className: 'dsh-quick-switch-shortcuts', 'aria-labelledby': shortcutsHeadingId },
              h('thead', null,
                h('tr', null,
                  h('th', { scope: 'col' }, t('settings.command')),
                  h('th', { scope: 'col', className: 'dsh-quick-switch-shortcutKeys' }, t('settings.currentKeys')))),
              h('tbody', null, shortcutRows)),
            h('p', { className: 'dsh-quick-switch-hint' }, t('settings.shortcuts.hint')))))
    }

    // ---- Shortcut commands and navigation ----------------------------------

    function cloneBinding(binding) {
      return { code: binding.code, modifiers: binding.modifiers.slice() }
    }

    /**
     * Bind Windows and macOS defaults. Desktop Linux is left unbound because
     * the host reserves arrow combinations there (and Web Linux admits only a
     * short allowlist); the commands remain assignable in shortcut settings.
     * Web defaults add the extra modifier the host requires for browser input.
     */
    function defaultsFor(desktop, web) {
      const result = {
        'desktop:macos': cloneBinding(desktop),
        'desktop:windows': cloneBinding(desktop),
      }
      if (web !== undefined) {
        result['web:macos'] = cloneBinding(web)
        result['web:windows'] = cloneBinding(web)
      }
      return result
    }

    const COMMAND_DEFS = [
      {
        id: 'quickSwitch.returnToChat',
        labelKey: 'cmd.returnToChat',
        aliases: ['return to chat', 'back to chat', 'last active chat', '回到聊天', '最近活跃的聊天',
          '切换聊天', 'switch chat', '快捷切换', 'quick switch'],
        defaults: defaultsFor({ code: 'KeyH', modifiers: ['alt'] }, { code: 'KeyH', modifiers: ['primary', 'alt'] }),
        action: 'return',
      },
      {
        id: 'quickSwitch.previousChat',
        labelKey: 'cmd.previousChat',
        aliases: ['previous chat', 'previous session', 'prev chat', '上一个聊天',
          '切换聊天', 'switch chat', '快捷切换', 'quick switch'],
        defaults: defaultsFor({ code: 'ArrowUp', modifiers: ['alt'] }, { code: 'ArrowUp', modifiers: ['primary', 'alt'] }),
        action: 'previousChat',
      },
      {
        id: 'quickSwitch.nextChat',
        labelKey: 'cmd.nextChat',
        aliases: ['next chat', 'next session', '下一个聊天',
          '切换聊天', 'switch chat', '快捷切换', 'quick switch'],
        defaults: defaultsFor({ code: 'ArrowDown', modifiers: ['alt'] }, { code: 'ArrowDown', modifiers: ['primary', 'alt'] }),
        action: 'nextChat',
      },
      {
        id: 'quickSwitch.previousWorkspace',
        labelKey: 'cmd.previousWorkspace',
        aliases: ['previous workspace', 'prev workspace', '上一个工作区',
          '切换工作区', 'switch workspace', '快捷切换', 'quick switch'],
        defaults: defaultsFor({ code: 'ArrowUp', modifiers: ['primary', 'alt'] }, { code: 'ArrowUp', modifiers: ['primary', 'alt', 'shift'] }),
        action: 'previousWorkspace',
      },
      {
        id: 'quickSwitch.nextWorkspace',
        labelKey: 'cmd.nextWorkspace',
        aliases: ['next workspace', '下一个工作区',
          '切换工作区', 'switch workspace', '快捷切换', 'quick switch'],
        defaults: defaultsFor({ code: 'ArrowDown', modifiers: ['primary', 'alt'] }, { code: 'ArrowDown', modifiers: ['primary', 'alt', 'shift'] }),
        action: 'nextWorkspace',
      },
    ]

    const settingsOf = (form) => {
      let value = {}
      try {
        const snapshot = form.getSnapshot()
        if (snapshot !== null && snapshot !== undefined && snapshot.value !== null && typeof snapshot.value === 'object') {
          value = snapshot.value
        }
      } catch (_error) {
        value = {}
      }
      return { cycle: value.cycle === true, boundaryNotice: value.boundaryNotice !== false }
    }

    function resolveCommand(action, context, deps) {
      const { t } = deps
      const modal = context === null || context === undefined || context.modal === undefined ? null : context.modal
      if (modal !== null && modal !== 'sidebar') {
        return { status: 'blocked', reason: t('settings.title') }
      }
      if (context !== null && context !== undefined && context.region === 'terminal') {
        return { status: 'pass' }
      }
      return {
        status: 'handled',
        run: () => {
          try {
            switch (action) {
              case 'return': deps.returnToChat(); break
              case 'previousChat': deps.switchChat(-1); break
              case 'nextChat': deps.switchChat(1); break
              case 'previousWorkspace': deps.switchWorkspace(-1); break
              case 'nextWorkspace': deps.switchWorkspace(1); break
              default: break
            }
          } catch (error) {
            console.warn('[quick-switch] shortcut action failed:', error)
            deps.notify(t('notice.switchFailed'), 'error')
          }
        },
      }
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'quick-switch: dictionaries')
      const t = ctx.locale.bind(NS)
      const settings = ctx.configForms.get(ENTRY_ID)
      const notices = createNoticeStore()

      const notify = (text, tone) => { notices.show(text, tone === 'error' ? 'error' : 'info') }

      // Focus the composer of the chat that is actually on screen. The
      // conversation may still be mounting after openSession, so call the
      // public SessionInput.focus() until the editor really owns focus, while
      // never stealing focus after another chat, plugin page, or dialog opens.
      const focusComposer = (sessionId) => {
        const conversation = ctx.get('conversation')
        const layout = ctx.get('layout')
        if (conversation === undefined || typeof window === 'undefined') return
        const started = Date.now()
        let attempts = 0
        let timer
        const visible = () => {
          const main = mainViewRow(ctx.sessions.list.getSnapshot())
          if (main === undefined || main.id !== sessionId) return false
          if (layout !== undefined && layout.panelInfo !== undefined
            && layout.panelInfo.getSnapshot().activePanelId !== null) return false
          if (typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]') !== null) return false
          return true
        }
        const attempt = () => {
          timer = undefined
          if (attempts >= 28 || Date.now() - started > 1600) return
          if (!visible()) return
          const before = typeof document === 'undefined' ? null : document.activeElement
          const beforeInComposer = before !== null && before !== undefined
            && (before.isContentEditable === true
              || (typeof before.closest === 'function' && before.closest('[data-input-scroll]') !== null))
          // After the first try, a user who has moved focus to another
          // control (sidebar row, toolbar, modal, ...) keeps it.
          if (attempts > 0 && before !== null && before !== undefined
            && before !== document.body && !beforeInComposer) return
          attempts += 1
          const binding = ctx.sessions.binding(sessionId)
          if (binding !== undefined) {
            try {
              const input = conversation.input.for(binding.ctx)
              input.focus()
              const active = document.activeElement
              const nowInComposer = active !== null && active !== undefined
                && (active.isContentEditable === true
                  || (typeof active.closest === 'function' && active.closest('[data-input-scroll]') !== null))
              // On a chat switch an old editor may still be the active element
              // for a frame; retry unless focus actually moved, or a previous
              // attempt already gave the newly mounted editor a chance.
              if (nowInComposer && (active !== before || attempts > 1)) return
            } catch (error) {
              if (attempts >= 28) console.warn('[quick-switch] composer focus failed:', error)
            }
          }
          timer = setTimeout(attempt, attempts < 3 ? 0 : 40)
        }
        timer = setTimeout(attempt, 0)
      }

      const returnToChat = () => {
        const sessions = ctx.sessions.list.getSnapshot()
        const workspaces = ctx.workspaces.list.getSnapshot()
        if (sessions.phase !== 'ready' || workspaces.phase !== 'ready') {
          notify(t('notice.notReady'))
          return
        }
        const main = mainViewRow(sessions)
        let targetId = main === undefined ? undefined : main.id
        if (targetId === undefined) {
          const recent = mostRecentEligibleChat(sessions, workspaces, false)
            ?? mostRecentEligibleChat(sessions, workspaces, true)
          targetId = recent === undefined ? undefined : recent.id
        }
        if (targetId === undefined) {
          notify(t('notice.noChat'))
          return
        }
        ctx.uiWorkspace.openSession(targetId)
        focusComposer(targetId)
      }

      const switchChat = (direction) => {
        const sessions = ctx.sessions.list.getSnapshot()
        const workspaces = ctx.workspaces.list.getSnapshot()
        if (sessions.phase !== 'ready' || workspaces.phase !== 'ready') {
          notify(t('notice.notReady'))
          return
        }
        const anchor = anchorRow(sessions, workspaces)
        if (anchor === undefined) {
          notify(t('notice.noChat'))
          return
        }
        const workspace = workspaces.items.find(item => item.sessionIds.includes(anchor.id))
        if (workspace === undefined) {
          notify(t('notice.noWorkspaceForChat'))
          return
        }
        const chats = visibleChats(workspace, sessions, workspaces, anchor.id)
        if (chats.length === 0) {
          notify(t('notice.noChatsInWorkspace'))
          return
        }
        const flags = settingsOf(settings)
        const currentIndex = chats.indexOf(anchor.id)
        let targetIndex
        if (currentIndex === -1) {
          targetIndex = direction > 0 ? 0 : chats.length - 1
        } else {
          targetIndex = currentIndex + direction
          if (targetIndex < 0 || targetIndex >= chats.length) {
            if (flags.cycle) {
              targetIndex = (targetIndex + chats.length) % chats.length
            } else {
              if (flags.boundaryNotice) notify(t(direction > 0 ? 'notice.lastChat' : 'notice.firstChat'))
              return
            }
          }
        }
        const targetId = chats[targetIndex]
        ctx.uiWorkspace.openSession(targetId)
        focusComposer(targetId)
      }

      const switchWorkspace = (direction) => {
        const sessions = ctx.sessions.list.getSnapshot()
        const workspaces = ctx.workspaces.list.getSnapshot()
        if (sessions.phase !== 'ready' || workspaces.phase !== 'ready') {
          notify(t('notice.notReady'))
          return
        }
        const items = workspaces.items
        if (items.length === 0) {
          notify(t('notice.noWorkspace'))
          return
        }
        const anchor = anchorRow(sessions, workspaces)
        const currentIndex = anchor === undefined
          ? -1
          : items.findIndex(item => item.sessionIds.includes(anchor.id))
        const flags = settingsOf(settings)
        let targetIndex
        if (currentIndex === -1) {
          targetIndex = direction > 0 ? 0 : items.length - 1
        } else {
          targetIndex = currentIndex + direction
          if (targetIndex < 0 || targetIndex >= items.length) {
            if (flags.cycle) {
              targetIndex = (targetIndex + items.length) % items.length
            } else {
              if (flags.boundaryNotice) notify(t(direction > 0 ? 'notice.lastWorkspace' : 'notice.firstWorkspace'))
              return
            }
          }
        }
        // With a single workspace, wrapping with cycle on lands on the same
        // workspace: do nothing rather than opening some other chat there.
        if (currentIndex !== -1 && targetIndex === currentIndex) return
        const target = items[targetIndex]
        if (target === undefined) return
        const targetChat = mostRecentChatInWorkspace(target, sessions, workspaces, anchor === undefined ? undefined : anchor.id)
        if (targetChat !== undefined) {
          ctx.uiWorkspace.openSession(targetChat.id)
          focusComposer(targetChat.id)
          return
        }
        // No visible chat in the target workspace: reuse or create a blank
        // chat through the same Workspace flow the New Chat action uses.
        let opening
        try {
          opening = ctx.uiWorkspace.openWorkspace(target.workspaceId)
        } catch (error) {
          console.warn('[quick-switch] opening a blank chat failed:', error)
          notify(t('notice.switchFailed'), 'error')
          return
        }
        void Promise.resolve(opening).then(() => {
          // A later navigation may have superseded this one; only focus when
          // the main view landed on a blank in the requested workspace (the
          // only result this flow should produce), never a chat the user or
          // another shortcut opened in the meantime.
          const now = ctx.sessions.list.getSnapshot()
          const main = mainViewRow(now)
          if (main === undefined) return
          const owner = ctx.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(main.id))
          if (owner !== undefined && owner.workspaceId === target.workspaceId
            && main.blank === true) focusComposer(main.id)
        }).catch((error) => {
          console.warn('[quick-switch] opening a blank chat failed:', error)
          notify(t('notice.switchFailed'), 'error')
        })
      }

      const deps = { t, notify, returnToChat, switchChat, switchWorkspace }

      for (const definition of COMMAND_DEFS) {
        ctx.effect(() => ctx.shortcuts.register({
          id: definition.id,
          label: () => t(definition.labelKey),
          aliases: definition.aliases,
          defaults: definition.defaults,
          regions: ['page', 'editable'],
          modals: ['sidebar'],
          resolve: (context) => resolveCommand(definition.action, context, deps),
        }), 'quick-switch: ' + definition.id)
      }

      // Settings live on this bundle's own Plugins page, not in a sidebar or
      // right panel. The form uses the same ConfigForm the host Settings pages
      // use, so writes go through the profile config editor and stay live.
      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config',
        key: PKG,
        locale: NS,
        inject: () => ({
          hooks: { settings, shortcuts: ctx.shortcuts.catalog },
          save: (field, value) => settings.set(field, value),
          unset: (field) => settings.unset(field),
        }),
      }, SettingsPanel))

      // Transient boundary/error feedback; the host's floating layer is
      // click-through and outside every column.
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'quick-switch.notice',
        order: 50,
        inject: () => ({ hooks: { notice: notices }, dismiss: (seq) => { notices.dismiss(seq) } }),
      }, NoticeOverlay))
    }

    return { inject: ['slots', 'locale', 'shortcuts', 'sessions', 'workspaces', 'uiWorkspace', 'conversation', 'configForms', 'layout'], apply }
  },
})
