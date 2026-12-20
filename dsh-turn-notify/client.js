window.__ModuleLoader__.load({
  id: '@local/dsh-turn-notify',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'turnNotify'
    const ROW_CONFIG_KEY = '@local/dsh-turn-notify#dsh-turn-notify'
    const IDLE_CHOICES = [20, 30, 60, 120, 180, 300]

    const zh = {
      'settings.title': '空闲等待时间',
      'settings.description': '电脑连续没有键盘或鼠标输入达到这个时间，并且另一个对话刚好结束时，才会发微信提醒。修改后自动保存，立即生效。',
      'option.seconds': '{seconds} 秒',
      'option.minutes.1': '1 分钟',
      'option.minutes.2': '2 分钟',
      'option.minutes.3': '3 分钟',
      'option.minutes.5': '5 分钟',
      'loading': '正在读取设置…',
      'settings.pending': '正在读取设置…如果长时间没有出现，请刷新页面。',
      'saving': '正在保存…',
      'unavailable': '当前无法编辑这项设置；请确认插件已启用，然后重试。',
      'readOnly': '当前配置是只读的。',
      'saved': '已保存',
      'saveFailed': '保存被拒绝，请重试。',
      'saveError': '保存失败',
      'summary': '空闲等待时间：{value}',
    }

    const en = {
      'settings.title': 'Idle wait time',
      'settings.description': 'Send a WeChat alert only after your PC has had no keyboard or mouse input for this long and another chat finishes. Changes save automatically and apply immediately.',
      'option.seconds': '{seconds} s',
      'option.minutes.1': '1 minute',
      'option.minutes.2': '2 minutes',
      'option.minutes.3': '3 minutes',
      'option.minutes.5': '5 minutes',
      'loading': 'Loading settings…',
      'settings.pending': 'Loading settings… If this does not appear, refresh the page.',
      'saving': 'Saving…',
      'unavailable': 'These settings are unavailable right now. Make sure the plugin is enabled and try again.',
      'readOnly': 'This configuration is read-only.',
      'saved': 'Saved',
      'saveFailed': 'The save was rejected. Please try again.',
      'saveError': 'Save failed',
      'summary': 'Idle wait time: {value}',
    }

    const styles = `
      .dtn-settings { display: flex; flex-direction: column; gap: 6px; padding: 12px 0; }
      .dtn-settings label { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 500; }
      .dtn-settings select { padding: 6px 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; }
      .dtn-settings select:disabled { opacity: 0.65; }
      .dtn-settings p { margin: 0; font-size: 12px; }
      .dtn-settings .dtn-muted { color: var(--dsw-alias-label-secondary); }
      .dtn-settings .dtn-error { color: var(--dsw-alias-state-error-primary); }
      .dtn-settings .dtn-success { color: var(--dsw-alias-state-success-primary); }
    `

    function formatChoice(seconds, t) {
      if (seconds === 60) return t('option.minutes.1')
      if (seconds === 120) return t('option.minutes.2')
      if (seconds === 180) return t('option.minutes.3')
      if (seconds === 300) return t('option.minutes.5')
      return t('option.seconds', { seconds: String(seconds) })
    }

    function TurnNotifySettings(props) {
      const { t, view, form } = props
      const selectId = React.useId()
      const descriptionId = selectId + '-description'
      const readOnlyId = selectId + '-readonly'
      const messageId = selectId + '-message'
      const [saving, setSaving] = React.useState(false)
      const [message, setMessage] = React.useState(null)
      const state = form && form.state
      const value = state && state.status === 'ready'
        ? Number(state.value && state.value.idleSeconds)
        : NaN
      const hasValue = Number.isFinite(value) && value > 0

      if (view === 'summary') {
        return h('span', null, hasValue
          ? t('summary', { value: formatChoice(value, t) })
          : t('settings.title'))
      }

      const style = h('style', null, styles)

      if (!form || !state) {
        return h('div', { className: 'dtn-settings' },
          style,
          h('p', { className: 'dtn-muted', role: 'status', 'aria-live': 'polite' }, t('settings.pending')))
      }

      if (state.status === 'loading') {
        return h('div', { className: 'dtn-settings' },
          style,
          h('p', { className: 'dtn-muted', role: 'status', 'aria-live': 'polite' }, t('settings.pending')))
      }

      if (state.status !== 'ready' || !hasValue) {
        return h('div', { className: 'dtn-settings' },
          style,
          h('p', { className: 'dtn-muted', role: 'status', 'aria-live': 'polite' }, t('unavailable')))
      }

      const choices = IDLE_CHOICES.slice()
      if (!choices.includes(value)) choices.push(value)
      choices.sort((left, right) => left - right)
      const describedBy = [descriptionId, state.writable ? null : readOnlyId, message ? messageId : null]
        .filter(Boolean)
        .join(' ')

      const onChange = async (event) => {
        const next = Number(event.target.value)
        if (!Number.isFinite(next) || saving) return
        setSaving(true)
        setMessage(null)
        try {
          const accepted = await form.mutate(
            [{ op: 'set', path: ['idleSeconds'], value: next }],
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

      return h('div', { className: 'dtn-settings' },
        style,
        h('label', { htmlFor: selectId }, t('settings.title')),
        h('select', {
          id: selectId,
          value: String(value),
          disabled: saving || !state.writable,
          'aria-describedby': describedBy,
          onChange,
        }, choices.map((seconds) => h('option', { key: seconds, value: String(seconds) }, formatChoice(seconds, t)))),
        h('p', { id: descriptionId, className: 'dtn-muted' }, t('settings.description')),
        state.writable ? null : h('p', { id: readOnlyId, className: 'dtn-error' }, t('readOnly')),
        message
          ? h('p', {
            id: messageId,
            className: message.kind === 'error' ? 'dtn-error' : 'dtn-success',
            role: message.kind === 'error' ? 'alert' : 'status',
            'aria-live': 'polite',
          }, message.text)
          : null,
        saving
          ? h('p', { className: 'dtn-muted', role: 'status', 'aria-live': 'polite' }, t('saving'))
          : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'turn-notify: settings dictionaries')
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: ROW_CONFIG_KEY,
          locale: NS,
        }, TurnNotifySettings))
      },
    }
  },
})
