/**
 * @local/dsh-compaction-snapshots — Web client half.
 *
 * Adds the plugin's own settings page under Plugins → Configure. The Host
 * owns and persists both values; this module only reads the shared config
 * form and submits integer mutations.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-compaction-snapshots',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'compactionSnapshots'
    const CONFIG_NAMESPACE = 'dsh-compaction-snapshots'
    const ROW_CONFIG_KEY = '@local/dsh-compaction-snapshots#dsh-compaction-snapshots'
    const DEFAULTS = Object.freeze({ maxSnapshots: 5, maxSnapshotTokens: 10000 })

    const zh = {
      'settings.maxSnapshots': '最多保留快照数',
      'settings.maxSnapshotsDescription': '达到这个数量后，再要生成新快照前，会先把最老的两份快照合并成一份历史归档摘要。默认 5，最小 2。',
      'settings.maxSnapshotTokens': '单份快照 token 上限',
      'settings.maxSnapshotTokensDescription': '按 DSH 的固定估算口径计算，包含摘要外框。超过上限时会让模型重写得更短；仍超过则本次不写入新快照。默认 10000。',
      'settings.save': '保存',
      'settings.saving': '正在保存…',
      'settings.saved': '已保存',
      'settings.invalid': '请输入范围内的整数。',
      'settings.saveFailed': '保存被拒绝，请重试。',
      'settings.saveError': '保存失败',
      'settings.readOnly': '当前配置是只读的。',
      'settings.loading': '正在读取设置…',
      'settings.unavailable': '当前无法读取这项设置。',
      'settings.summary': '最多 {snapshots} 份 · 每份 ≤ {tokens} token',
    }

    const en = {
      'settings.maxSnapshots': 'Maximum retained snapshots',
      'settings.maxSnapshotsDescription': 'Before a new snapshot would exceed this count, the oldest two snapshots are consolidated into one older-history archive. Default 5; minimum 2.',
      'settings.maxSnapshotTokens': 'Per-snapshot token limit',
      'settings.maxSnapshotTokensDescription': 'Uses DSH’s fixed estimate, including summary framing. An over-limit draft is rewritten shorter by the model; if it still exceeds the limit, the new snapshot is not written. Default 10000.',
      'settings.save': 'Save',
      'settings.saving': 'Saving…',
      'settings.saved': 'Saved',
      'settings.invalid': 'Enter an integer in the allowed range.',
      'settings.saveFailed': 'Save was rejected. Try again.',
      'settings.saveError': 'Save failed',
      'settings.readOnly': 'This configuration is read-only.',
      'settings.loading': 'Loading settings…',
      'settings.unavailable': 'These settings are unavailable right now.',
      'settings.summary': 'Up to {snapshots} snapshots · ≤ {tokens} tokens each',
    }

    const CSS = `
.cths-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px 0;
  max-width: 640px;
}
.cths-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cths-label {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}
.cths-desc, .cths-msg {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.cths-control {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}
.cths-input {
  width: 132px;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.cths-input:focus-visible, .cths-button:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.cths-input:disabled, .cths-button:disabled {
  opacity: 0.65;
  cursor: default;
}
.cths-button {
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.cths-error {
  color: var(--dsw-alias-state-error-primary);
}
.cths-success {
  color: var(--dsw-alias-state-success-primary);
}
`

    function messageOf(t, key, values) {
      let text = t(key)
      if (values) {
        for (const [name, value] of Object.entries(values)) {
          text = text.split('{' + name + '}').join(String(value))
        }
      }
      return text
    }

    function SettingNumber({ t, form, state, field, labelKey, descriptionKey, min, max, defaultValue }) {
      const configured = state && state.status === 'ready' && state.value
        ? Number(state.value[field])
        : defaultValue
      const current = Number.isFinite(configured) && configured > 0 ? configured : defaultValue
      const [draft, setDraft] = React.useState(String(current))
      const [saving, setSaving] = React.useState(false)
      const [message, setMessage] = React.useState(null)
      const rawId = String(React.useId()).replace(/[^\w-]/g, '') || '0'
      const inputId = 'cths-' + field + '-' + rawId
      const descId = inputId + '-desc'
      const messageId = inputId + '-message'

      React.useEffect(() => {
        setDraft(String(current))
      }, [current])

      const parsed = Number(draft)
      const valid = draft.trim() !== '' && Number.isInteger(parsed) && parsed >= min && parsed <= max
      const readOnly = !state || state.writable !== true

      const save = async () => {
        if (saving || readOnly) return
        if (!valid) {
          setMessage({ kind: 'error', text: t('settings.invalid') })
          return
        }
        setSaving(true)
        setMessage(null)
        try {
          const accepted = await form.mutate(
            [{ op: 'set', path: [field], value: parsed }],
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

      return h('div', { className: 'cths-row', 'data-snapshot-setting': field },
        h('label', { htmlFor: inputId, className: 'cths-label' }, t(labelKey)),
        h('p', { id: descId, className: 'cths-desc' }, t(descriptionKey)),
        h('div', { className: 'cths-control' },
          h('input', {
            id: inputId,
            className: 'cths-input',
            type: 'number',
            inputMode: 'numeric',
            min,
            max,
            step: 1,
            value: draft,
            disabled: saving || readOnly,
            'aria-describedby': [descId, message ? messageId : null].filter(Boolean).join(' '),
            'aria-invalid': valid ? undefined : 'true',
            onChange: (event) => setDraft(event.target.value),
          }),
          h('button', {
            type: 'button',
            className: 'cths-button',
            disabled: saving || readOnly || !valid,
            onClick: save,
          }, saving ? t('settings.saving') : t('settings.save'))),
        readOnly ? h('p', { className: 'cths-desc' }, t('settings.readOnly')) : null,
        message
          ? h('p', {
            id: messageId,
            className: 'cths-msg ' + (message.kind === 'error' ? 'cths-error' : 'cths-success'),
            role: message.kind === 'error' ? 'alert' : 'status',
            'aria-live': 'polite',
          }, message.text)
          : null)
    }

    function SnapshotSettings({ t, view, form }) {
      const state = form && form.state
      if (view === 'summary') {
        const value = state && state.status === 'ready' && state.value ? state.value : DEFAULTS
        return h('span', null, messageOf(t, 'settings.summary', {
          snapshots: value.maxSnapshots ?? DEFAULTS.maxSnapshots,
          tokens: value.maxSnapshotTokens ?? DEFAULTS.maxSnapshotTokens,
        }))
      }
      const style = h('style', null, CSS)
      if (!form || !state || state.status === 'loading') {
        return h('div', { className: 'cths-settings' }, style,
          h('p', { className: 'cths-msg', role: 'status', 'aria-live': 'polite' }, t('settings.loading')))
      }
      if (state.status !== 'ready') {
        return h('div', { className: 'cths-settings' }, style,
          h('p', { className: 'cths-msg', role: 'status', 'aria-live': 'polite' }, t('settings.unavailable')))
      }
      return h('div', { className: 'cths-settings', 'data-snapshot-settings-page': '' }, style,
        h(SettingNumber, {
          t, form, state,
          field: 'maxSnapshots',
          labelKey: 'settings.maxSnapshots',
          descriptionKey: 'settings.maxSnapshotsDescription',
          min: 2,
          max: 100,
          defaultValue: DEFAULTS.maxSnapshots,
        }),
        h(SettingNumber, {
          t, form, state,
          field: 'maxSnapshotTokens',
          labelKey: 'settings.maxSnapshotTokens',
          descriptionKey: 'settings.maxSnapshotTokensDescription',
          min: 256,
          max: 1000000,
          defaultValue: DEFAULTS.maxSnapshotTokens,
        }))
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'compaction-snapshots: dictionaries')
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: ROW_CONFIG_KEY,
          locale: NS,
        }, SnapshotSettings))
      },
    }
  },
})
