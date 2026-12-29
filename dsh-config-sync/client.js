window.__ModuleLoader__.load({
  id: '@local/dsh-config-sync',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'configSync'
    const API_BASE = '/dsh-config-sync'
    const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' }
    const ACCEPT_HEADERS = { Accept: 'application/json' }
    const STATUS_KEYS = {
      idle: 'status.idle',
      synced: 'status.synced',
      differences: 'status.differences',
      conflict: 'status.conflict',
      error: 'status.error',
    }
    const PLUGIN_KINDS = ['plugin-install', 'plugin-version', 'plugin-enabled', 'plugin-cloud-missing']

    const zh = {
      'panel.title': '个人配置同步',
      'main.subtitle': '在新电脑上恢复插件和设置，比较本机和云端配置的差异，或把本机当前配置保存到云端。',
      'repo.connected': '已连接配置地址：',
      'repo.unknown': '未设置配置地址',
      'status.idle': '未同步',
      'status.synced': '已同步',
      'status.differences': '有差异',
      'status.conflict': '有冲突',
      'status.error': '云端配置无法访问',
      'hint.initial': '点“检查差异”，看看这台电脑和云端配置哪里不一样。',
      'hint.readOnly': '检查只读取和比较，不会改动这台电脑；选好之后还要再确认一次才会应用。',
      'action.check': '检查差异',
      'action.restore': '从云端恢复',
      'action.advanced': '高级设置',
      'action.retry': '重试',
      'action.apply': '应用选择',
      'action.applyLocalAll': '全部用本机',
      'action.applyRemoteAll': '全部用云端配置',
      'action.upload': '保存到云端',
      'action.uploadTitle': '把本机当前配置保存到云端；需要 Git 推送权限',
      'action.uploadNeedCheck': '先检查差异；有本机差异时才能保存到云端',
      'action.save': '保存',
      'action.checkTitle': '读取云端配置并比较，不会改动这台电脑',
      'action.restoreTitle': '第一次在新电脑上恢复时使用；同样只读取和比较，确认后才应用',
      'loading.state': '正在读取同步状态…',
      'loading.check': '正在检查差异…',
      'loading.apply': '正在应用…',
      'loading.upload': '正在保存到云端…',
      'loading.save': '正在保存…',
      'error.title': '云端配置无法访问',
      'error.fallback': '暂时读不到云端配置里的同步内容。',
      'error.hint': '请检查网络，或确认配置地址；私有配置暂不支持。',
      'error.loadTitle': '读取同步状态失败',
      'error.loadHint': '请稍后重试；如果一直失败，可以刷新页面再试。',
      'error.checkTitle': '检查没有完成',
      'error.checkHint': '请检查网络，或确认配置地址后再重试。',
      'error.network': '网络连接失败',
      'error.invalidResponse': '返回的内容看不懂',
      'state.loadFailed': '读取同步状态失败：{detail}',
      'state.loadFailedGeneric': '读取同步状态失败，请重试。',
      'check.failed': '检查差异失败：{detail}',
      'check.failedGeneric': '检查差异失败，请稍后重试。',
      'check.timeout': '检查超时了，请稍后重试。',
      'live.found': '检查完成，发现 {count} 项差异。',
      'live.upToDate': '检查完成，已是最新。',
      'live.applyPartial': '有 {count} 项没有应用成功，请查看结果。',
      'live.uploaded': '已保存本机配置到云端。',
      'diff.title': '本机和云端配置的设置不一样，请选择保留哪一个',
      'diff.subtitle': '差异项默认保留本机；只有选为“用云端配置”的项目才会应用。',
      'diff.tableAria': '{group} 差异对比',
      'diff.col.item': '设置项',
      'diff.col.local': '本机（这台电脑）',
      'diff.col.remote': '云端配置',
      'diff.col.choice': '选择',
      'diff.local': '用本机',
      'diff.remote': '用云端配置',
      'diff.unset': '未设置',
      'diff.untitled': '未命名项目',
      'diff.fallbackGroup': '其他设置',
      'diff.groupCount': '{count} 项',
      'diff.choiceGroupAria': '{title}：选择保留哪一个',
      'diff.choiceAria': '{title}：{action}',
      'diff.clearChoice': '再次点击可取消选择',
      'diff.needChoice': '先选择要保留哪一项',
      'diff.needRemote': '至少选一项“用云端配置”后才能应用选择',
      'diff.selectionSummary': '已选择用云端配置的 {remote} 项、保留本机的 {local} 项、未处理 {unhandled} 项。',
      'diff.cloudMissingHint': '保存到云端时添加',
      'diff.cloudMissingSummary': '另有 {count} 个已安装的插件仅本机有，点“保存到云端”会加入云端清单。',
      'diff.upToDate': '已是最新，没有需要处理的差异。',
      'confirm.title': '确认应用选择',
      'confirm.description': '应用后，下面这些选择会写入这台电脑；未处理的项目保持本机现状。',
      'confirm.stat.remote': '已选择用云端配置的 {count} 项',
      'confirm.stat.local': '保留本机的 {count} 项',
      'confirm.stat.unhandled': '未处理 {count} 项',
      'confirm.pluginOps': '涉及插件：',
      'confirm.install': '安装插件 {count} 个',
      'confirm.update': '更新插件 {count} 个',
      'confirm.enable': '开启/关闭插件 {count} 个',
      'confirm.backup': '应用前会自动备份当前配置。',
      'confirm.noRestart': '不会自动重启 DSH。',
      'confirm.effect': '部分设置可能需要刷新页面或重启 DSH 后生效。',
      'confirm.apply': '确认应用',
      'confirm.cancel': '再看看',
      'confirm.applying': '正在应用…',
      'confirm.applyFailed': '应用失败：{detail}',
      'confirm.applyFailedGeneric': '应用失败，请重试。',
      'confirm.uploadTitle': '确认保存本机配置到云端',
      'confirm.uploadDescription': '将把本机当前配置保存到云端；云端配置里多出的插件及对应设置会按本机快照移除。',
      'confirm.uploadChanges': '本机与云端配置有 {count} 项不同；保存会按本机当前已有的值整体写入，不按上面逐项的“保留本机/用云端配置”选择。',
      'confirm.uploadNoDiff': '当前没有检测到设置差异；如果本机有新增插件，保存会把它们加入云端配置。',
      'confirm.uploadTip1': '保存到云端需要这台电脑有 GitHub 推送权限（Git 凭据）。',
      'confirm.uploadTip2': '不会保存密钥、登录态、会话、附件或插件本地账本。',
      'confirm.uploadTip3': '自建插件的代码不会自动发布；保存时会把版本和来源对应到插件来源中该版本的内容。云端配置里多出的插件及对应设置会按本机快照移除。',
      'confirm.uploadTip4': '保存前会从云端重新读取最新内容，避免覆盖别人刚提交的改动。',
      'confirm.upload': '保存到云端',
      'confirm.uploading': '正在保存到云端…',
      'confirm.uploadFailed': '保存失败：{detail}',
      'confirm.uploadFailedGeneric': '保存失败，请重试。',
      'result.title': '应用结果',
      'result.titleLast': '上次应用结果',
      'result.failures': '未完成的项目',
      'result.notices': '提示',
      'result.failureFallback': '未完成的项目',
      'result.synced': '已同步',
      'result.remaining': '还有 {count} 项差异需要处理，请继续选择。',
      'result.fallbackSummary': '已应用 {applied} 项，本机保留 {keptLocal} 项，未处理 {unhandled} 项。',
      'advanced.title': '高级设置',
      'advanced.repoUrl': '配置地址',
      'advanced.branch': '分支',
      'advanced.pluginRepo': '插件来源地址',
      'advanced.pluginRepoHelp': '这里只显示。自建插件的版本、提交和目录写在 Config/sync.json 里；保存到云端时会按本机版本更新来源，恢复时从该来源安装。',
      'advanced.syncAgents': '同步全局 AGENTS.md',
      'advanced.syncAgentsHelp': '关闭时不会比较或写入全局 AGENTS.md；工作区里的 AGENTS.md 不同步。',
      'advanced.syncAgentsUnavailable': '云端配置里还没有全局 AGENTS.md；先放入内容后才会出现差异。',
      'advanced.note': '检查是只读的；点“保存到云端”并确认后，才会把本机配置保存到云端。',
      'advanced.saved': '已保存',
      'advanced.savedRecheck': '已保存，请重新检查差异',
      'advanced.saveFailed': '保存失败：{detail}',
      'advanced.saveFailedGeneric': '保存失败，请重试。',
      'advanced.repoPlaceholder': 'https://github.com/…',
      'advanced.branchPlaceholder': 'main',
    }

    const en = {
      'panel.title': 'Personal config sync',
      'main.subtitle': 'Restore plugins and settings on a new computer, compare this computer with the cloud configuration, or save this computer’s current configuration to the cloud.',
      'repo.connected': 'Connected config address: ',
      'repo.unknown': 'No config address set',
      'status.idle': 'Not synced',
      'status.synced': 'Synced',
      'status.differences': 'Differences',
      'status.conflict': 'Conflicts',
      'status.error': 'Cloud configuration unavailable',
      'hint.initial': 'Click “Check differences” to see what differs between this computer and the cloud configuration.',
      'hint.readOnly': 'Checking only reads and compares; nothing on this computer changes until you confirm.',
      'action.check': 'Check differences',
      'action.restore': 'Restore from cloud',
      'action.advanced': 'Advanced settings',
      'action.retry': 'Retry',
      'action.apply': 'Apply selections',
      'action.applyLocalAll': 'Use local for all',
      'action.applyRemoteAll': 'Use cloud config for all',
      'action.upload': 'Save to cloud',
      'action.uploadTitle': 'Save this computer’s current configuration to the cloud. Git push access is required.',
      'action.uploadNeedCheck': 'Check differences first; save is available once local differences exist.',
      'action.save': 'Save',
      'action.checkTitle': 'Read the cloud configuration and compare; nothing is changed',
      'action.restoreTitle': 'For first-time restore on a new computer. It only reads and compares; you confirm before anything is applied.',
      'loading.state': 'Loading sync status…',
      'loading.check': 'Checking for differences…',
      'loading.apply': 'Applying…',
      'loading.upload': 'Saving to cloud…',
      'loading.save': 'Saving…',
      'error.title': 'Cloud configuration unavailable',
      'error.fallback': 'Could not read the sync content from the cloud configuration.',
      'error.hint': 'Check your network or the config address. Private configuration is not supported in this first version.',
      'error.loadTitle': 'Could not load sync status',
      'error.loadHint': 'Try again in a moment. If it keeps failing, refresh the page.',
      'error.checkTitle': 'Check did not finish',
      'error.checkHint': 'Check your network or the config address, then try again.',
      'error.network': 'Network request failed',
      'error.invalidResponse': 'Unexpected response from the server',
      'state.loadFailed': 'Could not load sync status: {detail}',
      'state.loadFailedGeneric': 'Could not load sync status. Please try again.',
      'check.failed': 'Could not check for differences: {detail}',
      'check.failedGeneric': 'Could not check for differences. Please try again.',
      'check.timeout': 'The check timed out. Please try again in a moment.',
      'live.found': 'Check complete: {count} to review.',
      'live.upToDate': 'Check complete: everything is up to date.',
      'live.applyPartial': '{count} items were not applied; see the result below.',
      'live.uploaded': 'Saved local configuration to the cloud.',
      'diff.title': 'This computer and the cloud configuration differ. Choose which to keep.',
      'diff.subtitle': 'Differences default to keeping this computer. Only items selected to use the cloud configuration are applied.',
      'diff.tableAria': '{group} differences',
      'diff.col.item': 'Setting',
      'diff.col.local': 'This computer (local)',
      'diff.col.remote': 'Cloud configuration',
      'diff.col.choice': 'Choose',
      'diff.local': 'Use local',
      'diff.remote': 'Use cloud configuration',
      'diff.unset': 'Not set',
      'diff.untitled': 'Untitled item',
      'diff.fallbackGroup': 'Other settings',
      'diff.groupCount': '{count} total',
      'diff.choiceGroupAria': '{title}: choose which to keep',
      'diff.choiceAria': '{title}: {action}',
      'diff.clearChoice': 'Click again to clear this choice',
      'diff.needChoice': 'Choose at least one item first',
      'diff.needRemote': 'Choose at least one item to use the cloud configuration first',
      'diff.selectionSummary': 'From cloud configuration: {remote}; kept local: {local}; not handled: {unhandled}.',
      'diff.cloudMissingHint': 'Added when saving to cloud',
      'diff.cloudMissingSummary': '{count} installed plugin(s) exist only on this computer; “Save to cloud” adds them to the cloud snapshot.',
      'diff.upToDate': 'Everything is up to date. No differences to handle.',
      'confirm.title': 'Confirm selections',
      'confirm.description': 'These choices will be written to this computer. Items you do not handle stay as they are.',
      'confirm.stat.remote': 'Selected from cloud: {count}',
      'confirm.stat.local': 'Kept local: {count}',
      'confirm.stat.unhandled': 'Not handled: {count}',
      'confirm.pluginOps': 'Plugin actions:',
      'confirm.install': 'Plugins to install: {count}',
      'confirm.update': 'Plugins to update: {count}',
      'confirm.enable': 'Plugins to turn on/off: {count}',
      'confirm.backup': 'Your current configuration is backed up automatically before applying.',
      'confirm.noRestart': 'DSH will not restart automatically.',
      'confirm.effect': 'Some settings may need a page refresh or a DSH restart to take effect.',
      'confirm.apply': 'Apply now',
      'confirm.cancel': 'Not yet',
      'confirm.applying': 'Applying…',
      'confirm.applyFailed': 'Apply failed: {detail}',
      'confirm.applyFailedGeneric': 'Apply failed. Please try again.',
      'confirm.uploadTitle': 'Confirm saving local configuration to the cloud',
      'confirm.uploadDescription': 'This computer’s current configuration will be saved to the cloud. Plugins and their settings that exist only in the cloud configuration are removed to match this computer’s snapshot.',
      'confirm.uploadChanges': '{count} items differ between this computer and the cloud configuration; save writes local values as a whole, not the per-row choices above.',
      'confirm.uploadNoDiff': 'No setting differences were detected; if this computer has newly installed plugins, save adds them to the cloud configuration.',
      'confirm.uploadTip1': 'Saving to the cloud needs GitHub push access (Git credentials).',
      'confirm.uploadTip2': 'Keys, login state, sessions, attachments and plugin local ledgers are never saved.',
      'confirm.uploadTip3': 'Self-built plugin code is not published automatically; save resolves each version to matching plugin source content. Plugins and their settings that exist only in the cloud configuration are removed to match this computer.',
      'confirm.uploadTip4': 'Before saving, the cloud configuration is read again to avoid overwriting a concurrent change.',
      'confirm.upload': 'Save to cloud',
      'confirm.uploading': 'Saving to cloud…',
      'confirm.uploadFailed': 'Save failed: {detail}',
      'confirm.uploadFailedGeneric': 'Save failed. Please try again.',
      'result.title': 'Apply result',
      'result.titleLast': 'Last apply result',
      'result.failures': 'Items not applied',
      'result.notices': 'Notes',
      'result.failureFallback': 'Unfinished item',
      'result.synced': 'Synced',
      'result.remaining': '{count} remaining. Choose what to keep.',
      'result.fallbackSummary': 'Applied {applied}, kept {keptLocal} local, not handled: {unhandled}.',
      'advanced.title': 'Advanced settings',
      'advanced.repoUrl': 'Config address',
      'advanced.branch': 'Branch',
      'advanced.pluginRepo': 'Plugin source address',
      'advanced.pluginRepoHelp': 'Display only. Each self-built plugin’s version, commit and directory live in Config/sync.json; saving updates the source to match this computer’s version, and restores install from that source.',
      'advanced.syncAgents': 'Sync global AGENTS.md',
      'advanced.syncAgentsHelp': 'When off, the global AGENTS.md is neither compared nor written. AGENTS.md files inside workspaces are not synced.',
      'advanced.syncAgentsUnavailable': 'The cloud configuration has no global AGENTS.md yet. Differences will appear once you add one.',
      'advanced.note': 'Checking is read-only. Only after you click “Save to cloud” and confirm is the local configuration saved to the cloud.',
      'advanced.saved': 'Saved',
      'advanced.savedRecheck': 'Saved. Please check for differences again.',
      'advanced.saveFailed': 'Save failed: {detail}',
      'advanced.saveFailedGeneric': 'Save failed. Please try again.',
      'advanced.repoPlaceholder': 'https://github.com/…',
      'advanced.branchPlaceholder': 'main',
    }

    const CSS = `
      .dcs-root {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.5;
      }
      .dcs-root *,
      .dcs-root *::before,
      .dcs-root *::after {
        box-sizing: border-box;
      }
      .dcs-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      /* ---- Standalone main-column page + sidebar entry ---- */
      .dcs-main-page {
        height: 100%;
        min-height: 0;
        overflow: auto;
        box-sizing: border-box;
        padding: 24px clamp(16px, 4vw, 48px) 32px;
      }
      .dcs-main-inner {
        max-width: 980px;
        min-width: 0;
        margin: 0 auto;
      }
      .dcs-main-head {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 18px;
      }
      .dcs-main-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 20px;
        font-weight: 500;
        line-height: 28px;
      }
      .dcs-main-subtitle {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.55;
      }
      .dcs-sidebar-icon {
        display: block;
        flex: none;
      }
      .dcs-sidebar-icon.dcs-is-active {
        stroke-width: 1.5;
      }

      .dcs-card {
        min-width: 0;
        padding: 16px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-1);
      }

      /* ---- Status card ---- */
      .dcs-status-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .dcs-status-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px 14px;
        min-width: 0;
      }
      .dcs-repo {
        display: flex;
        flex: 1 1 260px;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 2px 4px;
        min-width: 0;
      }
      .dcs-repo-label {
        flex: none;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.5;
        white-space: nowrap;
      }
      .dcs-repo-url {
        min-width: 0;
        color: var(--dsw-alias-label-primary);
        font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
        font-size: 12.5px;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .dcs-repo-url.dcs-is-empty {
        color: var(--dsw-alias-label-secondary);
        font-family: inherit;
        font-size: 13px;
      }
      .dcs-badge {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 6px;
        height: 24px;
        padding: 0 10px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: 999px;
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-interactive-bg-hover);
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
      }
      .dcs-status-dot {
        width: 6px;
        height: 6px;
        flex: none;
        border-radius: 50%;
        background: currentColor;
      }
      .dcs-badge-synced {
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent);
        color: var(--dsw-alias-state-success-primary);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
      }
      .dcs-badge-differences {
        border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, transparent);
        color: var(--dsw-alias-state-business-primary);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
      }
      .dcs-badge-conflict {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent);
        color: var(--dsw-alias-state-warn-label);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
      }
      .dcs-badge-error {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent);
        color: var(--dsw-alias-state-error-primary);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
      }
      .dcs-hint {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.55;
      }
      .dcs-note {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dcs-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .dcs-advanced-toggle {
        margin-left: auto;
      }
      .dcs-chevron {
        width: 14px;
        height: 14px;
        flex: none;
        transition: transform 140ms var(--ds-ease-in-out);
      }
      .dcs-chevron.dcs-is-open {
        transform: rotate(180deg);
      }

      /* ---- Buttons ---- */
      .dcs-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 34px;
        padding: 0 14px;
        border: 0.5px solid transparent;
        border-radius: var(--dsw-radius-md);
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        line-height: 1.2;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 120ms var(--ds-ease-in-out), border-color 120ms var(--ds-ease-in-out), color 120ms var(--ds-ease-in-out);
      }
      .dcs-btn:focus-visible {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 2px;
      }
      .dcs-btn:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .dcs-btn-primary {
        color: var(--dsw-alias-label-primary-inverted);
        background: var(--dsw-alias-button-primary-fill);
        border-color: transparent;
      }
      .dcs-btn-secondary {
        color: var(--dsw-alias-label-primary);
        background: transparent;
        border-color: var(--dsw-alias-border-l4);
      }
      .dcs-btn-ghost {
        padding: 0 10px;
        color: var(--dsw-alias-label-secondary);
        background: transparent;
        border-color: transparent;
      }
      .dcs-btn-sm {
        height: 30px;
        padding: 0 11px;
        border-radius: var(--dsw-radius-sm);
        font-size: 12.5px;
      }
      @media (hover: hover) {
        .dcs-btn-primary:hover:not(:disabled) {
          background: var(--dsw-alias-button-primary-hover);
        }
        .dcs-btn-secondary:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover);
        }
        .dcs-btn-ghost:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover);
          color: var(--dsw-alias-label-primary);
        }
      }
      .dcs-spinner {
        width: 14px;
        height: 14px;
        flex: none;
        border: 2px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        animation: dcs-spin 700ms linear infinite;
      }
      @keyframes dcs-spin {
        to { transform: rotate(360deg); }
      }

      /* ---- Advanced settings ---- */
      .dcs-advanced {
        margin-top: 2px;
        padding-top: 14px;
        border-top: 0.5px solid var(--dsw-alias-border-l3);
      }
      .dcs-advanced-form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .dcs-advanced-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.8fr) minmax(140px, 1fr);
        gap: 10px 12px;
        align-items: start;
      }
      .dcs-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      .dcs-field-label {
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.4;
      }
      .dcs-input {
        width: 100%;
        height: 36px;
        padding: 0 11px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-md);
        outline: none;
        background: var(--dsw-alias-bg-layer-3);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 1.4;
        transition: border-color 120ms var(--ds-ease-in-out), box-shadow 120ms var(--ds-ease-in-out);
      }
      .dcs-input::placeholder {
        color: var(--dsw-alias-label-secondary);
        opacity: 0.7;
      }
      .dcs-input:focus {
        border-color: var(--dsw-alias-state-business-primary);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 20%, transparent);
      }
      .dcs-input:disabled {
        opacity: 0.6;
        cursor: default;
      }
      .dcs-advanced-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 10px;
      }
      .dcs-advanced-message {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-advanced-message.dcs-is-success {
        color: var(--dsw-alias-state-success-primary);
      }
      .dcs-advanced-message.dcs-is-error {
        color: var(--dsw-alias-state-error-primary);
      }
      .dcs-advanced-note {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dcs-field-help {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dcs-input-readonly {
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        cursor: default;
      }
      .dcs-input-readonly:focus {
        border-color: var(--dsw-alias-border-l4);
        box-shadow: none;
      }
      .dcs-toggle-field {
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 0;
      }
      .dcs-toggle-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
        min-width: 0;
        cursor: pointer;
      }
      .dcs-toggle-text {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
      }
      .dcs-toggle-label {
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.45;
      }
      .dcs-toggle-help {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .dcs-switch {
        position: relative;
        display: inline-flex;
        flex: none;
        width: 36px;
        height: 20px;
      }
      .dcs-switch-input {
        position: absolute;
        inset: 0;
        z-index: 1;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }
      .dcs-switch-input:disabled {
        cursor: default;
      }
      .dcs-switch-track {
        position: absolute;
        inset: 0;
        box-sizing: border-box;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: 999px;
        background: var(--dsw-alias-interactive-bg-hover);
        transition: background-color 120ms var(--ds-ease-in-out), border-color 120ms var(--ds-ease-in-out);
      }
      .dcs-switch-thumb {
        position: absolute;
        top: 3px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--dsw-alias-bg-layer-3);
        box-shadow: var(--dsw-shadow-lv1);
        transition: transform 140ms var(--ds-ease-in-out), background-color 120ms var(--ds-ease-in-out);
      }
      .dcs-switch-input:checked + .dcs-switch-track {
        border-color: var(--dsw-alias-button-primary-fill);
        background: var(--dsw-alias-button-primary-fill);
      }
      .dcs-switch-input:checked + .dcs-switch-track .dcs-switch-thumb {
        transform: translateX(18px);
        background: var(--dsw-alias-label-primary-inverted);
      }
      .dcs-switch-input:focus-visible + .dcs-switch-track {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 2px;
      }
      .dcs-switch-input:disabled + .dcs-switch-track {
        opacity: 0.55;
      }
      .dcs-toggle-note {
        margin: 0;
        padding: 7px 10px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 26%, transparent);
        border-radius: var(--dsw-radius-sm);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 1.5;
      }

      /* ---- Error / loading / result ---- */
      .dcs-loading-card {
        display: flex;
        align-items: center;
        gap: 9px;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.5;
      }
      .dcs-error-card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, var(--dsw-alias-border-l4));
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 4%, var(--dsw-alias-bg-layer-1));
      }
      .dcs-error-head {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .dcs-error-icon {
        width: 18px;
        height: 18px;
        flex: none;
        color: var(--dsw-alias-state-error-primary);
      }
      .dcs-error-title {
        margin: 0;
        color: var(--dsw-alias-state-error-primary);
        font-size: 14px;
        font-weight: 600;
        line-height: 1.4;
      }
      .dcs-error-body {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .dcs-error-message {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .dcs-error-detail {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .dcs-error-hint {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-error-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 2px;
      }
      .dcs-result-card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, var(--dsw-alias-border-l4));
      }
      .dcs-result-card.dcs-is-partial {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, var(--dsw-alias-border-l4));
      }
      .dcs-result-head {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .dcs-result-icon {
        width: 18px;
        height: 18px;
        flex: none;
        color: var(--dsw-alias-state-success-primary);
      }
      .dcs-result-card.dcs-is-partial .dcs-result-icon {
        color: var(--dsw-alias-state-warn-primary);
      }
      .dcs-result-title {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.4;
      }
      .dcs-result-summary {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .dcs-result-block {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .dcs-result-subtitle {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        font-weight: 600;
        line-height: 1.4;
      }
      .dcs-failure-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .dcs-failure-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 8px 10px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent);
        border-radius: var(--dsw-radius-sm);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent);
      }
      .dcs-failure-title {
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        font-weight: 600;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }
      .dcs-failure-message {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .dcs-notice-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
        padding-left: 18px;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-remaining {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 9px 12px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 26%, transparent);
        border-radius: var(--dsw-radius-md);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 7%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-remaining-dot {
        width: 7px;
        height: 7px;
        flex: none;
        margin-top: 6px;
        border-radius: 50%;
        background: var(--dsw-alias-state-business-primary);
      }
      .dcs-done-card {
        display: flex;
        align-items: center;
        gap: 10px;
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, var(--dsw-alias-border-l4));
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 4%, var(--dsw-alias-bg-layer-1));
      }
      .dcs-done-icon {
        width: 20px;
        height: 20px;
        flex: none;
        color: var(--dsw-alias-state-success-primary);
      }
      .dcs-done-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.5;
      }
      .dcs-done-title {
        font-size: 13.5px;
        font-weight: 600;
      }

      /* ---- Difference table ---- */
      .dcs-diff {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
      }
      .dcs-diff-head {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .dcs-diff-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 15px;
        font-weight: 600;
        line-height: 1.45;
      }
      .dcs-diff-subtitle {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-group {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }
      .dcs-group-head {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .dcs-group-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.4;
      }
      .dcs-group-count {
        display: inline-flex;
        align-items: center;
        height: 20px;
        padding: 0 7px;
        border-radius: 999px;
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
      }
      .dcs-table-wrap {
        overflow-x: auto;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-md);
        background: var(--dsw-alias-bg-layer-3);
        scrollbar-width: thin;
      }
      .dcs-table {
        width: 100%;
        min-width: 760px;
        border-collapse: separate;
        border-spacing: 0;
        table-layout: fixed;
        font-size: 13px;
      }
      .dcs-col-item { width: 27%; }
      .dcs-col-local { width: 22%; }
      .dcs-col-remote { width: 22%; }
      .dcs-col-choice { width: 29%; }
      .dcs-table thead th {
        padding: 9px 12px;
        border-bottom: 0.5px solid var(--dsw-alias-border-l3);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        font-weight: 500;
        line-height: 1.45;
        text-align: left;
        overflow-wrap: anywhere;
      }
      .dcs-table tbody th,
      .dcs-table tbody td {
        padding: 11px 12px;
        border-top: 0.5px solid var(--dsw-alias-border-l3);
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 400;
        line-height: 1.5;
        text-align: left;
        vertical-align: top;
        overflow-wrap: anywhere;
      }
      .dcs-table tbody tr:first-child th,
      .dcs-table tbody tr:first-child td {
        border-top: 0;
      }
      .dcs-row.dcs-is-selected {
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 7%, transparent);
      }
      .dcs-row-title {
        display: block;
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }
      .dcs-row-sub {
        display: block;
        margin-top: 3px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }
      .dcs-value {
        display: inline;
        color: var(--dsw-alias-label-primary);
      }
      .dcs-value.dcs-is-unset {
        color: var(--dsw-alias-label-secondary);
      }
      .dcs-cloud-missing-hint {
        display: inline-block;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.4;
      }
      .dcs-choice-group {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .dcs-choice {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 28px;
        padding: 3px 10px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-sm);
        background: transparent;
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.3;
        text-align: center;
        overflow-wrap: anywhere;
        cursor: pointer;
        transition: background-color 120ms var(--ds-ease-in-out), border-color 120ms var(--ds-ease-in-out), color 120ms var(--ds-ease-in-out);
      }
      .dcs-choice:focus-visible {
        outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        outline-offset: 2px;
      }
      .dcs-choice:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .dcs-choice[aria-pressed='true'] {
        border-color: var(--dsw-alias-button-primary-fill);
        background: var(--dsw-alias-button-primary-fill);
        color: var(--dsw-alias-label-primary-inverted);
      }
      @media (hover: hover) {
        .dcs-choice:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover);
        }
        .dcs-choice[aria-pressed='true']:hover:not(:disabled) {
          border-color: var(--dsw-alias-button-primary-hover);
          background: var(--dsw-alias-button-primary-hover);
        }
      }
      .dcs-diff-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px 14px;
        padding-top: 2px;
      }
      .dcs-selection-summary {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.5;
      }
      .dcs-selection-summary-wrap {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .dcs-selection-summary-info {
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
      }
      .dcs-footer-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }

      /* ---- Confirmation modal ---- */
      .dcs-modal-overlay {
        position: fixed;
        inset: 0;
        z-index: 1200;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: var(--dsw-alias-bg-mask-3);
        animation: dcs-fade-in 140ms var(--ds-ease-in-out);
      }
      .dcs-modal {
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: min(460px, 100%);
        max-height: calc(100dvh - 40px);
        overflow-y: auto;
        padding: 20px;
        border: 0.5px solid var(--dsw-alias-border-l4);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-3);
        color: var(--dsw-alias-label-primary);
        box-shadow: var(--dsw-shadow-lv3);
        font-size: 13px;
        line-height: 1.5;
        animation: dcs-modal-in 160ms var(--ds-ease-in-out);
      }
      .dcs-modal:focus {
        outline: none;
      }
      .dcs-modal-head {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .dcs-modal-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 16px;
        font-weight: 600;
        line-height: 1.4;
      }
      .dcs-modal-desc {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.55;
      }
      .dcs-confirm-stats {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding: 10px 12px;
        border: 0.5px solid var(--dsw-alias-border-l3);
        border-radius: var(--dsw-radius-md);
        background: var(--dsw-alias-bg-layer-2);
        list-style: none;
      }
      .dcs-confirm-stat {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.45;
      }
      .dcs-stat-dot {
        width: 7px;
        height: 7px;
        flex: none;
        border-radius: 50%;
        background: var(--dsw-alias-state-idle-primary);
      }
      .dcs-stat-dot.dcs-is-remote { background: var(--dsw-alias-state-business-primary); }
      .dcs-stat-dot.dcs-is-local { background: var(--dsw-alias-label-secondary); }
      .dcs-stat-dot.dcs-is-unhandled { background: var(--dsw-alias-state-warn-primary); }
      .dcs-confirm-plugins {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .dcs-confirm-plugins-label {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.4;
      }
      .dcs-chip {
        display: inline-flex;
        align-items: center;
        min-height: 22px;
        padding: 2px 8px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 1.35;
      }
      .dcs-confirm-tips {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
        padding: 10px 12px 10px 28px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 26%, transparent);
        border-radius: var(--dsw-radius-md);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        line-height: 1.55;
      }
      .dcs-confirm-tips li {
        overflow-wrap: anywhere;
      }
      .dcs-modal-error {
        margin: 0;
        padding: 8px 10px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent);
        border-radius: var(--dsw-radius-sm);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
        color: var(--dsw-alias-state-error-primary);
        font-size: 12.5px;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .dcs-modal-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 2px;
      }
      @keyframes dcs-fade-in {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes dcs-modal-in {
        from { opacity: 0; transform: translateY(6px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* ---- Narrow screens ---- */
      @media (max-width: 640px) {
        .dcs-advanced-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .dcs-card {
          padding: 14px;
        }
      }
      @media (max-width: 520px) {
        .dcs-advanced-toggle {
          margin-left: 0;
        }
        .dcs-modal-overlay {
          padding: 12px;
        }
        .dcs-modal {
          padding: 16px;
          max-height: calc(100dvh - 24px);
        }
        .dcs-modal-actions > .dcs-btn {
          flex: 1 1 auto;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .dcs-spinner {
          animation: none;
        }
        .dcs-modal-overlay,
        .dcs-modal {
          animation: none;
        }
        .dcs-chevron,
        .dcs-btn,
        .dcs-choice,
        .dcs-input,
        .dcs-switch-track,
        .dcs-switch-thumb {
          transition: none;
        }
      }
    `

    // ---------------------------------------------------------------------
    // Small presentation helpers
    // ---------------------------------------------------------------------

    function fallbackTranslate(key, params) {
      const language = (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang)
        || (typeof navigator !== 'undefined' && navigator.language)
        || 'zh'
      const dictionary = String(language).toLowerCase().startsWith('en') ? en : zh
      let text = dictionary[key] ?? zh[key] ?? en[key] ?? key
      if (params && typeof params === 'object') {
        text = String(text).replace(/\{(\w+)\}/g, (match, name) => (
          params[name] !== undefined && params[name] !== null ? String(params[name]) : match
        ))
      }
      return text
    }

    function ChevronIcon(props) {
      return h('svg', {
        className: 'dcs-chevron' + (props.open ? ' dcs-is-open' : ''),
        viewBox: '0 0 16 16',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', {
          d: 'M4 6.2 8 10.2 12 6.2',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function CheckCircleIcon(props) {
      return h('svg', {
        className: props.className,
        viewBox: '0 0 20 20',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('circle', { cx: 10, cy: 10, r: 8.4, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', {
          d: 'M6.1 10.2 8.7 12.8 13.9 7.5',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function AlertTriangleIcon(props) {
      return h('svg', {
        className: props.className,
        viewBox: '0 0 20 20',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', {
          d: 'M10 2.9 17.3 15.7 H2.7 Z',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M10 7.5 V11.2',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 10, cy: 13.5, r: 0.95, fill: 'currentColor' }),
      )
    }

    // ---------------------------------------------------------------------
    // Pure data helpers
    // ---------------------------------------------------------------------

    function textOf(value) {
      return typeof value === 'string' ? value.trim() : ''
    }

    function isAbortError(error) {
      return Boolean(error) && (error.name === 'AbortError' || error.code === 20)
    }

    function rowKey(row) {
      return String(row.id)
    }

    function isUsableRow(row) {
      return Boolean(row) && typeof row === 'object' && row.id !== undefined && row.id !== null && String(row.id) !== ''
    }

    function visibleGroups(state) {
      const raw = state && Array.isArray(state.groups) ? state.groups : []
      const groups = []
      for (let index = 0; index < raw.length; index += 1) {
        const group = raw[index]
        if (!group || typeof group !== 'object' || !Array.isArray(group.rows)) continue
        const rows = group.rows.filter(isUsableRow)
        if (rows.length === 0) continue
        const id = group.id !== undefined && group.id !== null && String(group.id) !== ''
          ? String(group.id)
          : 'group-' + index
        groups.push({ id, title: group.title, rows })
      }
      return groups
    }

    function flattenRows(groups) {
      const rows = []
      for (const group of groups) {
        for (const row of group.rows) rows.push(row)
      }
      return rows
    }

    function isActionableRow(row) {
      return Boolean(row) && row.actionable !== false
    }

    function summarizeSelection(rows, choices) {
      let remote = 0
      let local = 0
      let unhandled = 0
      let pendingCloud = 0
      let install = 0
      let update = 0
      let enable = 0
      for (const row of rows) {
        if (!isActionableRow(row)) {
          pendingCloud += 1
          continue
        }
        const value = choices[rowKey(row)]
        if (value === 'remote') {
          remote += 1
          if (row.kind === 'plugin-install') install += 1
          else if (row.kind === 'plugin-version') update += 1
          else if (row.kind === 'plugin-enabled') enable += 1
        } else if (value === 'local') {
          local += 1
        } else {
          unhandled += 1
        }
      }
      return { remote, local, unhandled, total: rows.length, install, update, enable, pendingCloud }
    }

    // Every visible difference starts on the safe choice: keep this computer.
    // A row only needs an explicit choice once the user switches it to cloud.
    function localChoicesForState(state) {
      const choices = {}
      for (const row of flattenRows(visibleGroups(state))) {
        if (isActionableRow(row)) choices[rowKey(row)] = 'local'
      }
      return choices
    }

    function valueDisplay(value, t) {
      if (typeof value === 'string') {
        const trimmed = value.trim()
        return trimmed ? { text: trimmed, unset: false } : { text: t('diff.unset'), unset: true }
      }
      if (typeof value === 'number' && Number.isFinite(value)) {
        return { text: String(value), unset: false }
      }
      if (typeof value === 'boolean') {
        return { text: String(value), unset: false }
      }
      return { text: t('diff.unset'), unset: true }
    }

    function normalizeResult(raw) {
      if (!raw || typeof raw !== 'object') return null
      const count = (value) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0)
      const failures = []
      if (Array.isArray(raw.failures)) {
        for (const item of raw.failures) {
          if (!item || typeof item !== 'object') continue
          const title = textOf(item.title)
          const message = textOf(item.message)
          if (title || message) failures.push({ title, message })
        }
      }
      const notices = []
      if (Array.isArray(raw.notices)) {
        for (const item of raw.notices) {
          if (typeof item === 'string' && item.trim()) notices.push(item.trim())
        }
      }
      return {
        summary: textOf(raw.summary),
        applied: count(raw.applied),
        keptLocal: count(raw.keptLocal),
        unhandled: count(raw.unhandled),
        installed: count(raw.installed),
        updated: count(raw.updated),
        disabled: count(raw.disabled),
        failures,
        notices,
      }
    }

    function normalizeState(raw) {
      if (!raw || typeof raw !== 'object') return null
      const groups = Array.isArray(raw.groups) ? raw.groups : []
      let status = ''
      if (typeof raw.status === 'string' && STATUS_KEYS[raw.status]) {
        status = raw.status
      } else if (raw.ok === false) {
        status = 'error'
      } else if (groups.length > 0) {
        status = 'differences'
      } else {
        status = 'idle'
      }
      return {
        ok: raw.ok !== false,
        repoUrl: typeof raw.repoUrl === 'string' ? raw.repoUrl.trim() : '',
        branch: typeof raw.branch === 'string' ? raw.branch.trim() : '',
        configPath: typeof raw.configPath === 'string' ? raw.configPath : undefined,
        status,
        message: textOf(raw.message) || null,
        error: textOf(raw.error) || null,
        checkedAt: typeof raw.checkedAt === 'string' && raw.checkedAt ? raw.checkedAt : null,
        repoGeneratedAt: typeof raw.repoGeneratedAt === 'string' && raw.repoGeneratedAt ? raw.repoGeneratedAt : null,
        pluginRepoUrl: typeof raw.pluginRepoUrl === 'string' ? raw.pluginRepoUrl.trim() : '',
        syncGlobalAgents: raw.syncGlobalAgents === true,
        globalAgentsAvailable: typeof raw.globalAgentsAvailable === 'boolean' ? raw.globalAgentsAvailable : null,
        groups,
        lastResult: normalizeResult(raw.lastResult),
      }
    }

    function looksLikeState(value) {
      if (!value || typeof value !== 'object') return false
      return typeof value.status === 'string'
        || Array.isArray(value.groups)
        || typeof value.repoUrl === 'string'
        || typeof value.branch === 'string'
        || typeof value.checkedAt === 'string'
        || Object.prototype.hasOwnProperty.call(value, 'lastResult')
    }

    // Accept either a bare state payload or `{ ok, state }`; the Host contract
    // returns a bare state for GET/check and a wrapper for apply/settings.
    function unwrapState(payload) {
      if (!payload || typeof payload !== 'object') return null
      if (looksLikeState(payload)) return payload
      if (looksLikeState(payload.state)) return payload.state
      return null
    }

    function payloadMessage(payload) {
      if (!payload || typeof payload !== 'object') return ''
      const direct = textOf(payload.error) || textOf(payload.message)
      if (direct) return direct
      if (payload.state && typeof payload.state === 'object') {
        return textOf(payload.state.error) || textOf(payload.state.message)
      }
      return ''
    }

    function makeShapeError(detail) {
      const error = new Error(detail || 'INVALID_RESPONSE')
      error.code = 'INVALID_RESPONSE'
      return error
    }

    function errorDetail(error, t) {
      if (!error) return ''
      const message = typeof error.message === 'string' ? error.message.trim() : ''
      if (error.code === 'INVALID_RESPONSE') {
        return message && message !== 'INVALID_RESPONSE' ? message : t('error.invalidResponse')
      }
      if (!message) return ''
      if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(message)) {
        return t('error.network')
      }
      return message
    }

    function resultSummaryText(result, t) {
      if (result && result.summary) return result.summary
      return t('result.fallbackSummary', {
        applied: result ? result.applied : 0,
        keptLocal: result ? result.keptLocal : 0,
        unhandled: result ? result.unhandled : 0,
      })
    }

    function jsonPost(body) {
      return { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) }
    }

    async function apiRequest(path, options) {
      const init = Object.assign({ method: 'GET', cache: 'no-store', credentials: 'same-origin' }, options || {})
      const response = await fetch(API_BASE + path, init)
      let payload = null
      let parsed = true
      try {
        payload = await response.json()
      } catch (error) {
        parsed = false
      }
      if (!response.ok) {
        const detail = payloadMessage(payload) || ('HTTP ' + response.status)
        const error = new Error(detail)
        error.status = response.status
        error.payload = payload
        throw error
      }
      if (!parsed || !payload || typeof payload !== 'object') {
        throw makeShapeError('')
      }
      return payload
    }

    // When the repository URL or branch changed, an old diff no longer applies:
    // show the "not checked yet" view, unless the Host already reported an error.
    function mergeSettingsState(oldState, returnedRaw, repoUrl, branch, syncGlobalAgents, changed) {
      const returned = returnedRaw && typeof returnedRaw === 'object' ? returnedRaw : {}
      const normalizedReturned = normalizeState(returned) || {}
      const next = Object.assign({}, oldState || {}, returned, {
        repoUrl: textOf(returned.repoUrl) || repoUrl,
        branch: textOf(returned.branch) || branch,
        syncGlobalAgents: typeof returned.syncGlobalAgents === 'boolean'
          ? returned.syncGlobalAgents
          : syncGlobalAgents === true,
      })
      if (changed && normalizedReturned.status !== 'error') {
        next.status = 'idle'
        next.message = null
        next.error = null
        next.checkedAt = null
        next.repoGeneratedAt = null
        next.groups = []
        next.lastResult = null
      } else {
        next.status = normalizedReturned.status || 'idle'
        next.message = normalizedReturned.message || null
        next.error = normalizedReturned.error || null
        next.checkedAt = normalizedReturned.checkedAt || null
        next.repoGeneratedAt = normalizedReturned.repoGeneratedAt || null
        next.groups = Array.isArray(returned.groups) ? returned.groups : []
        next.lastResult = normalizeResult(returned.lastResult)
      }
      return normalizeState(next) || next
    }

    // ---------------------------------------------------------------------
    // Error card (shared by load / check / repository errors)
    // ---------------------------------------------------------------------

    function ErrorCard(props) {
      const { t, title, message, detail, hint, retrying, retryLoadingLabel, busy, onRetry } = props
      return h('div', { className: 'dcs-card dcs-error-card', 'data-dcs-error': '' },
        h('div', { className: 'dcs-error-head' },
          h(AlertTriangleIcon, { className: 'dcs-error-icon' }),
          h('h3', { className: 'dcs-error-title' }, title),
        ),
        (message || detail)
          ? h('div', { className: 'dcs-error-body', role: 'alert' },
            message ? h('p', { className: 'dcs-error-message' }, message) : null,
            detail ? h('p', { className: 'dcs-error-detail' }, detail) : null,
          )
          : null,
        hint ? h('p', { className: 'dcs-error-hint' }, hint) : null,
        h('div', { className: 'dcs-error-actions' },
          h('button', {
            type: 'button',
            className: 'dcs-btn dcs-btn-primary',
            disabled: busy || retrying,
            onClick: onRetry,
            'data-dcs-action': 'retry',
          },
          retrying ? h('span', { className: 'dcs-spinner', 'aria-hidden': 'true' }) : null,
          h('span', null, retrying ? retryLoadingLabel : t('action.retry')),
          ),
        ),
      )
    }

    // ---------------------------------------------------------------------
    // Main panel
    // ---------------------------------------------------------------------

    function ConfigSyncPage(props) {
      const t = typeof props.t === 'function' ? props.t : fallbackTranslate
      const tRef = React.useRef(t)
      tRef.current = t

      const rawId = String(React.useId()).replace(/[^\w-]/g, '')
      const baseId = 'dcs-' + (rawId || '0')
      const repoInputId = baseId + '-repo-url'
      const branchInputId = baseId + '-branch'
      const pluginRepoInputId = baseId + '-plugin-repo'
      const pluginRepoHelpId = baseId + '-plugin-repo-help'
      const syncToggleId = baseId + '-sync-agents'
      const syncAgentsHelpId = baseId + '-sync-agents-help'
      const advancedPanelId = baseId + '-advanced'
      const diffTitleId = baseId + '-diff-title'
      const confirmTitleId = baseId + '-confirm-title'
      const confirmDescId = baseId + '-confirm-desc'

      const [state, setState] = React.useState(null)
      const [loadingState, setLoadingState] = React.useState(true)
      const [loadError, setLoadError] = React.useState(null)
      const [checkError, setCheckError] = React.useState(null)
      const [checkAction, setCheckAction] = React.useState(null)
      const [choices, setChoices] = React.useState({})
      const [advancedOpen, setAdvancedOpen] = React.useState(false)
      const [repoDraft, setRepoDraft] = React.useState('')
      const [branchDraft, setBranchDraft] = React.useState('')
      const [syncAgentsDraft, setSyncAgentsDraft] = React.useState(false)
      const [savingSettings, setSavingSettings] = React.useState(false)
      const [settingsMessage, setSettingsMessage] = React.useState(null)
      const [result, setResult] = React.useState(null)
      const [confirmOpen, setConfirmOpen] = React.useState(false)
      const [confirmKind, setConfirmKind] = React.useState('apply')
      const [applying, setApplying] = React.useState(false)
      const [applyError, setApplyError] = React.useState(null)
      const [liveMessage, setLiveMessage] = React.useState('')

      const aliveRef = React.useRef(true)
      const loadSeqRef = React.useRef(0)
      const controllersRef = React.useRef(new Set())
      const applyingRef = React.useRef(false)
      const dialogRef = React.useRef(null)
      const cancelButtonRef = React.useRef(null)
      const applyButtonRef = React.useRef(null)

      const request = React.useCallback(async (path, options) => {
        const { timeoutMs, ...init } = options || {}
        const controller = new AbortController()
        controllersRef.current.add(controller)
        let timedOut = false
        const timer = typeof timeoutMs === 'number'
          ? setTimeout(() => {
            timedOut = true
            try {
              controller.abort()
            } catch (error) {
              // The request already settled.
            }
          }, timeoutMs)
          : null
        try {
          return await apiRequest(path, Object.assign({}, init, { signal: controller.signal }))
        } catch (error) {
          if (timedOut) {
            const timeoutError = new Error('timeout')
            timeoutError.code = 'timeout'
            throw timeoutError
          }
          throw error
        } finally {
          if (timer) clearTimeout(timer)
          controllersRef.current.delete(controller)
        }
      }, [])

      const loadState = React.useCallback(async () => {
        const seq = loadSeqRef.current + 1
        loadSeqRef.current = seq
        const isActive = () => aliveRef.current && seq === loadSeqRef.current
        const translate = tRef.current
        setLoadingState(true)
        setLoadError(null)
        setCheckError(null)
        setLiveMessage('')
        try {
          const payload = await request('/state', { method: 'GET', headers: ACCEPT_HEADERS })
          if (!isActive()) return
          const raw = unwrapState(payload)
          const next = raw ? normalizeState(raw) : null
          if (!next) throw makeShapeError(payloadMessage(payload))
          setState(next)
          setResult(null)
          setChoices(localChoicesForState(next))
          const count = flattenRows(visibleGroups(next)).length
          if (next.status === 'error') setLiveMessage('')
          else if (count > 0) setLiveMessage(translate('live.found', { count }))
          else if (next.status === 'synced') setLiveMessage(translate('live.upToDate'))
          else setLiveMessage('')
        } catch (error) {
          if (!isActive() || isAbortError(error)) return
          const detail = errorDetail(error, translate)
          setLoadError(detail ? translate('state.loadFailed', { detail }) : translate('state.loadFailedGeneric'))
          setLiveMessage('')
        } finally {
          if (isActive()) setLoadingState(false)
        }
      }, [request])

      // Initial load only: GET state, never an automatic check.
      React.useEffect(() => {
        aliveRef.current = true
        loadState()
        return () => {
          aliveRef.current = false
          for (const controller of controllersRef.current) {
            try {
              controller.abort()
            } catch (error) {
              // The request already settled; nothing to abort.
            }
          }
          controllersRef.current.clear()
        }
      }, [loadState])

      const stateRepoUrl = state && typeof state.repoUrl === 'string' ? state.repoUrl : ''
      const stateBranch = state && typeof state.branch === 'string' ? state.branch : ''
      const stateSyncGlobalAgents = state && state.syncGlobalAgents === true
      React.useEffect(() => {
        setRepoDraft(stateRepoUrl)
        setBranchDraft(stateBranch)
      }, [stateRepoUrl, stateBranch])
      React.useEffect(() => {
        setSyncAgentsDraft(stateSyncGlobalAgents)
      }, [stateSyncGlobalAgents])

      React.useEffect(() => {
        applyingRef.current = applying
      }, [applying])

      const closeConfirm = React.useCallback(() => {
        setConfirmOpen(false)
        setApplyError(null)
        setConfirmKind('apply')
      }, [])

      // Modal keyboard handling: Esc closes, Tab stays inside the dialog, and
      // focus returns to the control that opened it.
      React.useEffect(() => {
        if (!confirmOpen || typeof document === 'undefined') return undefined
        const previous = document.activeElement
        const handleKeyDown = (event) => {
          if (event.key === 'Escape' || event.key === 'Esc') {
            if (applyingRef.current) return
            event.preventDefault()
            event.stopPropagation()
            closeConfirm()
            return
          }
          if (event.key !== 'Tab') return
          const dialog = dialogRef.current
          if (!dialog) return
          const focusable = dialog.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )
          if (focusable.length === 0) {
            event.preventDefault()
            dialog.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const active = document.activeElement
          if (!dialog.contains(active)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && active === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', handleKeyDown)
        const focusTimer = setTimeout(() => {
          if (cancelButtonRef.current && !cancelButtonRef.current.disabled) cancelButtonRef.current.focus()
          else if (dialogRef.current) dialogRef.current.focus()
        }, 0)
        return () => {
          document.removeEventListener('keydown', handleKeyDown)
          clearTimeout(focusTimer)
          const tag = previous && typeof previous.tagName === 'string' ? previous.tagName : ''
          const previousIsControl = previous
            && typeof previous.focus === 'function'
            && (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA'
              || (typeof previous.hasAttribute === 'function' && previous.hasAttribute('tabindex')))
          const target = previousIsControl && document.contains(previous)
            ? previous
            : applyButtonRef.current
          if (target && typeof target.focus === 'function' && document.contains(target)) {
            try {
              target.focus()
            } catch (error) {
              // The trigger was removed while the dialog was open.
            }
          }
        }
      }, [confirmOpen, closeConfirm])

      // ---- Derived view state ----
      const groups = visibleGroups(state)
      const rows = flattenRows(groups)
      const rowCount = rows.length
      const checking = checkAction !== null
      const busy = checking || applying || savingSettings
      const stats = summarizeSelection(rows, choices)
      const baseStatus = state && STATUS_KEYS[state.status] ? state.status : 'idle'
      const effectiveStatus = checkError || loadError ? 'error' : baseStatus
      const hasStateError = Boolean(state && state.status === 'error')

      // ---- Interaction handlers ----
      const toggleAdvanced = () => {
        if (busy) return
        setSettingsMessage(null)
        setAdvancedOpen((open) => !open)
      }

      const onRepoDraftChange = (event) => {
        setRepoDraft(event.target.value)
        if (settingsMessage) setSettingsMessage(null)
      }

      const onBranchDraftChange = (event) => {
        setBranchDraft(event.target.value)
        if (settingsMessage) setSettingsMessage(null)
      }

      const onSyncAgentsChange = (event) => {
        setSyncAgentsDraft(event.target.checked === true)
        if (settingsMessage) setSettingsMessage(null)
      }

      const choose = (key, value) => {
        if (busy) return
        setChoices((previous) => {
          const next = Object.assign({}, previous)
          if (next[key] === value) delete next[key]
          else next[key] = value
          return next
        })
      }

      const chooseAll = (value) => {
        if (busy) return
        const next = {}
        for (const row of rows) {
          if (isActionableRow(row)) next[rowKey(row)] = value
        }
        setChoices(next)
      }

      const openConfirm = () => {
        if (busy || stats.remote === 0) return
        setApplyError(null)
        setConfirmKind('apply')
        setConfirmOpen(true)
      }

      const openUploadConfirm = () => {
        if (busy) return
        setApplyError(null)
        setConfirmKind('upload')
        setConfirmOpen(true)
      }

      const onCancelConfirm = () => {
        if (applyingRef.current) return
        closeConfirm()
      }

      const runCheck = async (kind) => {
        if (checking || applying || savingSettings) return
        setCheckAction(kind === 'restore' ? 'restore' : 'check')
        setConfirmOpen(false)
        setApplyError(null)
        setLiveMessage(t('loading.check'))
        try {
          const payload = await request('/check', Object.assign(jsonPost({}), { timeoutMs: 30_000 }))
          if (!aliveRef.current) return
          const raw = unwrapState(payload)
          const next = raw ? normalizeState(raw) : null
          if (!next) throw makeShapeError(payloadMessage(payload))
          setState(next)
          setCheckError(null)
          setLoadError(null)
          setChoices(localChoicesForState(next))
          setResult(null)
          const count = flattenRows(visibleGroups(next)).length
          if (next.status === 'error') setLiveMessage('')
          else if (count > 0) setLiveMessage(t('live.found', { count }))
          else if (next.status === 'synced') setLiveMessage(t('live.upToDate'))
          else setLiveMessage('')
        } catch (error) {
          if (!aliveRef.current || isAbortError(error)) return
          if (error && error.code === 'timeout') {
            setCheckError(t('check.timeout'))
            setLiveMessage('')
            return
          }
          const detail = errorDetail(error, t)
          setCheckError(detail ? t('check.failed', { detail }) : t('check.failedGeneric'))
          setLiveMessage('')
        } finally {
          if (aliveRef.current) setCheckAction(null)
        }
      }

      const onConfirmApply = async () => {
        if (applyingRef.current || applying || !confirmOpen) return
        const uploadMode = confirmKind === 'upload'
        const sentChoices = {}
        if (!uploadMode) {
          for (const row of rows) {
            if (!isActionableRow(row)) continue
            const key = rowKey(row)
            if (choices[key] === 'local' || choices[key] === 'remote') sentChoices[key] = choices[key]
          }
          if (Object.keys(sentChoices).length === 0) return
        }
        const statsAtApply = summarizeSelection(rows, choices)
        applyingRef.current = true
        setApplying(true)
        setApplyError(null)
        setLiveMessage(uploadMode ? t('loading.upload') : t('loading.apply'))
        try {
          const payload = uploadMode
            ? await request('/upload', jsonPost({ confirm: true }))
            : await request('/apply', jsonPost({ choices: sentChoices }))
          if (!aliveRef.current) return
          if (!payload || payload.ok === false) {
            const rawState = unwrapState(payload)
            const knownState = rawState ? normalizeState(rawState) : null
            if (knownState) setState(knownState)
            const detail = payloadMessage(payload)
            setApplyError(uploadMode
              ? (detail ? t('confirm.uploadFailed', { detail }) : t('confirm.uploadFailedGeneric'))
              : (detail ? t('confirm.applyFailed', { detail }) : t('confirm.applyFailedGeneric')))
            setLiveMessage('')
            return
          }
          if (uploadMode) {
            const uploadedState = normalizeState(unwrapState(payload))
            if (!uploadedState) throw makeShapeError(payloadMessage(payload))
            setState(uploadedState)
            setChoices(localChoicesForState(uploadedState))
            setResult(null)
            setConfirmOpen(false)
            setConfirmKind('apply')
            setApplyError(null)
            setCheckError(null)
            setLoadError(null)
            setLiveMessage(uploadedState.message || t('live.uploaded'))
            return
          }
          let nextState = normalizeState(unwrapState(payload))
          if (!nextState) {
            // The contract always returns the resulting state; refresh it as a
            // fallback rather than guessing the remaining rows.
            try {
              const fresh = await request('/state', { method: 'GET', headers: ACCEPT_HEADERS })
              nextState = normalizeState(unwrapState(fresh))
            } catch (error) {
              if (!aliveRef.current || isAbortError(error)) return
              nextState = null
            }
          }
          if (!aliveRef.current) return
          const fallbackResult = normalizeResult({
            summary: '',
            applied: statsAtApply.remote,
            keptLocal: statsAtApply.local,
            unhandled: statsAtApply.unhandled,
            failures: [],
            notices: [],
          })
          const nextResult = normalizeResult(payload.result)
            || (nextState ? nextState.lastResult : null)
            || fallbackResult
          if (nextState) setState(nextState)
          setResult(nextResult)
          setChoices(localChoicesForState(nextState))
          setConfirmOpen(false)
          setApplyError(null)
          setCheckError(null)
          setLoadError(null)
          const summary = nextResult && nextResult.summary
            ? nextResult.summary
            : t('result.fallbackSummary', {
              applied: nextResult ? nextResult.applied : 0,
              keptLocal: nextResult ? nextResult.keptLocal : 0,
              unhandled: nextResult ? nextResult.unhandled : 0,
            })
          const partial = nextResult && nextResult.failures.length > 0
            ? ' ' + t('live.applyPartial', { count: nextResult.failures.length })
            : ''
          setLiveMessage(summary + partial)
        } catch (error) {
          if (!aliveRef.current || isAbortError(error)) return
          const detail = errorDetail(error, t)
          setApplyError(uploadMode
            ? (detail ? t('confirm.uploadFailed', { detail }) : t('confirm.uploadFailedGeneric'))
            : (detail ? t('confirm.applyFailed', { detail }) : t('confirm.applyFailedGeneric')))
          setLiveMessage('')
          if (error && error.payload) {
            const rawState = unwrapState(error.payload)
            const knownState = rawState ? normalizeState(rawState) : null
            if (knownState) setState(knownState)
          }
        } finally {
          applyingRef.current = false
          if (aliveRef.current) setApplying(false)
        }
      }

      const onSaveSettings = async (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busy) return
        const url = repoDraft.trim()
        const branch = branchDraft.trim()
        if (!url || !branch) return
        const syncGlobalAgents = syncAgentsDraft === true
        setSavingSettings(true)
        setSettingsMessage(null)
        setLiveMessage(t('loading.save'))
        try {
          const payload = await request('/settings', jsonPost({ repoUrl: url, branch, syncGlobalAgents }))
          if (!aliveRef.current) return
          if (!payload || payload.ok === false) {
            const detail = payloadMessage(payload)
            setSettingsMessage({
              kind: 'error',
              text: detail ? t('advanced.saveFailed', { detail }) : t('advanced.saveFailedGeneric'),
            })
            setLiveMessage('')
            return
          }
          const oldUrl = state && typeof state.repoUrl === 'string' ? state.repoUrl : ''
          const oldBranch = state && typeof state.branch === 'string' ? state.branch : ''
          const oldSyncGlobalAgents = state && state.syncGlobalAgents === true
          const changed = url !== oldUrl || branch !== oldBranch || syncGlobalAgents !== oldSyncGlobalAgents
          const returned = payload.state && typeof payload.state === 'object' ? payload.state : {}
          const next = mergeSettingsState(state, returned, url, branch, syncGlobalAgents, changed)
          setState(next)
          setChoices(localChoicesForState(next))
          setResult(null)
          setCheckError(null)
          setLoadError(null)
          setConfirmOpen(false)
          setApplyError(null)
          setRepoDraft(next.repoUrl)
          setBranchDraft(next.branch)
          setSyncAgentsDraft(next.syncGlobalAgents === true)
          setSettingsMessage({ kind: 'success', text: changed ? t('advanced.savedRecheck') : t('advanced.saved') })
          setLiveMessage('')
        } catch (error) {
          if (!aliveRef.current || isAbortError(error)) return
          const detail = errorDetail(error, t)
          setSettingsMessage({
            kind: 'error',
            text: detail ? t('advanced.saveFailed', { detail }) : t('advanced.saveFailedGeneric'),
          })
          setLiveMessage('')
        } finally {
          if (aliveRef.current) setSavingSettings(false)
        }
      }

      // ---- Error card selection ----
      let errorCard = null
      if (loadError) {
        errorCard = h(ErrorCard, {
          key: 'load-error',
          t,
          title: t('error.loadTitle'),
          message: loadError,
          detail: '',
          hint: t('error.loadHint'),
          retrying: loadingState,
          retryLoadingLabel: t('loading.state'),
          busy,
          onRetry: loadState,
        })
      } else if (checkError) {
        errorCard = h(ErrorCard, {
          key: 'check-error',
          t,
          title: t('error.checkTitle'),
          message: checkError,
          detail: '',
          hint: t('error.checkHint'),
          retrying: checking,
          retryLoadingLabel: t('loading.check'),
          busy,
          onRetry: () => runCheck('check'),
        })
      } else if (hasStateError) {
        const mainMessage = state.message || state.error || t('error.fallback')
        const detail = state.message && state.error && state.error !== state.message ? state.error : ''
        errorCard = h(ErrorCard, {
          key: 'state-error',
          t,
          title: t('error.title'),
          message: mainMessage,
          detail,
          hint: state.message ? '' : t('error.hint'),
          retrying: checking,
          retryLoadingLabel: t('loading.check'),
          busy,
          onRetry: () => runCheck('check'),
        })
      }
      const hasError = Boolean(errorCard)

      const localResult = result
      const lastResult = state && state.lastResult ? state.lastResult : null
      const shownResult = localResult || (hasError ? null : lastResult)
      const resultIsLocal = Boolean(localResult)
      const resultFailures = shownResult ? shownResult.failures : []
      const hasDiff = rowCount > 0
      const showResult = Boolean(shownResult)
      const showHint = !hasError && baseStatus === 'idle' && !hasDiff && !shownResult
      const showDiff = !hasError && hasDiff
      const showAllSynced = !hasError && !hasDiff && Boolean(shownResult) && resultFailures.length === 0
      const showUpToDate = !hasError
        && !hasDiff
        && Boolean(state)
        && (baseStatus !== 'idle' || showAllSynced)
        && resultFailures.length === 0
      const showRemaining = showDiff && Boolean(shownResult)
      const statusLabel = t(STATUS_KEYS[effectiveStatus] || 'status.idle')
      const repoText = state ? state.repoUrl : ''
      const pluginRepoText = state && typeof state.pluginRepoUrl === 'string' ? state.pluginRepoUrl : ''
      const syncUnavailable = Boolean(state && state.globalAgentsAvailable === false && syncAgentsDraft)

      // ---- Pieces ----
      const spinner = h('span', { className: 'dcs-spinner', 'aria-hidden': 'true' })

      const loadingCard = h('div', {
        className: 'dcs-card dcs-loading-card',
        key: 'loading',
        role: 'status',
        'aria-live': 'polite',
        'data-dcs-loading': '',
      },
      spinner,
      h('span', null, t('loading.state')),
      )

      const advancedNode = advancedOpen
        ? h('div', { className: 'dcs-advanced', id: advancedPanelId, key: 'advanced', 'data-dcs-advanced': '' },
          h('form', {
            className: 'dcs-advanced-form',
            noValidate: true,
            'aria-label': t('advanced.title'),
            onSubmit: onSaveSettings,
          },
          h('div', { className: 'dcs-advanced-grid' },
            h('div', { className: 'dcs-field' },
              h('label', { className: 'dcs-field-label', htmlFor: repoInputId }, t('advanced.repoUrl')),
              h('input', {
                id: repoInputId,
                className: 'dcs-input',
                type: 'text',
                inputMode: 'url',
                autoComplete: 'off',
                spellCheck: false,
                placeholder: t('advanced.repoPlaceholder'),
                value: repoDraft,
                disabled: busy,
                onChange: onRepoDraftChange,
              }),
            ),
            h('div', { className: 'dcs-field' },
              h('label', { className: 'dcs-field-label', htmlFor: branchInputId }, t('advanced.branch')),
              h('input', {
                id: branchInputId,
                className: 'dcs-input',
                type: 'text',
                autoComplete: 'off',
                spellCheck: false,
                placeholder: t('advanced.branchPlaceholder'),
                value: branchDraft,
                disabled: busy,
                onChange: onBranchDraftChange,
              }),
            ),
          ),
          h('div', { className: 'dcs-field' },
            h('label', { className: 'dcs-field-label', htmlFor: pluginRepoInputId }, t('advanced.pluginRepo')),
            h('input', {
              id: pluginRepoInputId,
              className: 'dcs-input dcs-input-readonly',
              type: 'text',
              autoComplete: 'off',
              spellCheck: false,
              readOnly: true,
              placeholder: t('diff.unset'),
              value: pluginRepoText,
              'aria-describedby': pluginRepoHelpId,
              'data-dcs-plugin-repo': '',
            }),
            h('p', { className: 'dcs-field-help', id: pluginRepoHelpId }, t('advanced.pluginRepoHelp')),
          ),
          h('div', { className: 'dcs-toggle-field' },
            h('label', { className: 'dcs-toggle-row', htmlFor: syncToggleId },
              h('span', { className: 'dcs-toggle-text' },
                h('span', { className: 'dcs-toggle-label' }, t('advanced.syncAgents')),
                h('span', { className: 'dcs-toggle-help', id: syncAgentsHelpId }, t('advanced.syncAgentsHelp')),
              ),
              h('span', { className: 'dcs-switch' },
                h('input', {
                  id: syncToggleId,
                  className: 'dcs-switch-input',
                  type: 'checkbox',
                  checked: syncAgentsDraft,
                  disabled: busy,
                  onChange: onSyncAgentsChange,
                  'aria-describedby': syncAgentsHelpId,
                  'data-dcs-action': 'sync-agents',
                }),
                h('span', { className: 'dcs-switch-track', 'aria-hidden': 'true' },
                  h('span', { className: 'dcs-switch-thumb' }),
                ),
              ),
            ),
            syncUnavailable
              ? h('p', {
                className: 'dcs-toggle-note',
                role: 'status',
                'aria-live': 'polite',
                'data-dcs-sync-agents-note': '',
              }, t('advanced.syncAgentsUnavailable'))
              : null,
          ),
          h('div', { className: 'dcs-advanced-footer' },
            h('button', {
              type: 'submit',
              className: 'dcs-btn dcs-btn-primary',
              disabled: busy || repoDraft.trim() === '' || branchDraft.trim() === '',
              'data-dcs-action': 'save',
            },
            savingSettings ? spinner : null,
            h('span', null, savingSettings ? t('loading.save') : t('action.save')),
            ),
            settingsMessage
              ? h('p', {
                className: 'dcs-advanced-message ' + (settingsMessage.kind === 'error' ? 'dcs-is-error' : 'dcs-is-success'),
                role: settingsMessage.kind === 'error' ? 'alert' : 'status',
                'aria-live': 'polite',
              }, settingsMessage.text)
              : null,
          ),
          h('p', { className: 'dcs-advanced-note' }, t('advanced.note')),
          ),
        )
        : null

      const statusCard = h('div', {
        className: 'dcs-card dcs-status-card',
        key: 'status',
        'aria-busy': busy ? 'true' : undefined,
      },
      h('div', { className: 'dcs-status-head' },
        h('div', { className: 'dcs-repo' },
          h('span', { className: 'dcs-repo-label' }, t('repo.connected')),
          h('span', {
            className: 'dcs-repo-url' + (repoText ? '' : ' dcs-is-empty'),
            title: repoText || undefined,
          }, repoText || t('repo.unknown')),
        ),
        h('span', {
          className: 'dcs-badge dcs-badge-' + effectiveStatus,
          'data-dcs-status-badge': effectiveStatus,
        },
        h('span', { className: 'dcs-status-dot', 'aria-hidden': 'true' }),
        h('span', null, statusLabel),
        ),
      ),
      showHint ? h('p', { className: 'dcs-hint' }, t('hint.initial')) : null,
      h('div', { className: 'dcs-actions' },
        h('button', {
          type: 'button',
          className: 'dcs-btn dcs-btn-primary',
          disabled: busy,
          title: t('action.checkTitle'),
          onClick: () => runCheck('check'),
          'data-dcs-action': 'check',
        },
        checkAction === 'check' ? spinner : null,
        h('span', null, checkAction === 'check' ? t('loading.check') : t('action.check')),
        ),
        h('button', {
          type: 'button',
          className: 'dcs-btn dcs-btn-secondary',
          disabled: busy,
          title: t('action.restoreTitle'),
          onClick: () => runCheck('restore'),
          'data-dcs-action': 'restore',
        },
        checkAction === 'restore' ? spinner : null,
        h('span', null, checkAction === 'restore' ? t('loading.check') : t('action.restore')),
        ),
        h('button', {
          type: 'button',
          className: 'dcs-btn dcs-btn-secondary',
          disabled: busy,
          title: t('action.uploadTitle'),
          onClick: openUploadConfirm,
          'data-dcs-action': 'upload',
        }, t('action.upload')),
        h('button', {
          type: 'button',
          className: 'dcs-btn dcs-btn-ghost dcs-advanced-toggle',
          disabled: busy,
          'aria-expanded': advancedOpen,
          'aria-controls': advancedOpen ? advancedPanelId : undefined,
          onClick: toggleAdvanced,
          'data-dcs-action': 'advanced',
        },
        h('span', null, t('action.advanced')),
        h(ChevronIcon, { open: advancedOpen }),
        ),
      ),
      h('p', { className: 'dcs-note' }, t('hint.readOnly')),
      advancedNode,
      )

      const doneCard = showUpToDate
        ? h('div', { className: 'dcs-card dcs-done-card', key: 'done', 'data-dcs-up-to-date': '' },
          h(CheckCircleIcon, { className: 'dcs-done-icon' }),
          h('div', { className: 'dcs-done-text' },
            showAllSynced ? h('strong', { className: 'dcs-done-title' }, t('result.synced')) : null,
            h('span', null, t('diff.upToDate')),
          ),
        )
        : null

      const resultCard = showResult
        ? h('section', {
          className: 'dcs-card dcs-result-card' + (resultFailures.length > 0 ? ' dcs-is-partial' : ''),
          key: 'result',
          'data-dcs-result': '',
        },
        h('div', { className: 'dcs-result-head' },
          resultFailures.length > 0
            ? h(AlertTriangleIcon, { className: 'dcs-result-icon' })
            : h(CheckCircleIcon, { className: 'dcs-result-icon' }),
          h('h3', { className: 'dcs-result-title' }, resultIsLocal ? t('result.title') : t('result.titleLast')),
        ),
        h('p', { className: 'dcs-result-summary' }, resultSummaryText(shownResult, t)),
        resultFailures.length > 0
          ? h('div', { className: 'dcs-result-block' },
            h('h4', { className: 'dcs-result-subtitle' }, t('result.failures')),
            h('ul', { className: 'dcs-failure-list' },
              resultFailures.map((failure, index) => h('li', { className: 'dcs-failure-item', key: 'failure-' + index },
                h('span', { className: 'dcs-failure-title' }, failure.title || t('result.failureFallback')),
                failure.message ? h('span', { className: 'dcs-failure-message' }, failure.message) : null,
              )),
            ),
          )
          : null,
        shownResult.notices.length > 0
          ? h('div', { className: 'dcs-result-block' },
            h('h4', { className: 'dcs-result-subtitle' }, t('result.notices')),
            h('ul', { className: 'dcs-notice-list' },
              shownResult.notices.map((notice, index) => h('li', { key: 'notice-' + index }, notice)),
            ),
          )
          : null,
        )
        : null

      const remainingNode = showRemaining
        ? h('div', { className: 'dcs-remaining', key: 'remaining', 'data-dcs-remaining': '' },
          h('span', { className: 'dcs-remaining-dot', 'aria-hidden': 'true' }),
          h('span', null, t('result.remaining', { count: rowCount })),
        )
        : null

      const diffRowsFor = (group) => group.rows.map((row) => {
        const key = rowKey(row)
        const selected = choices[key] === 'local' || choices[key] === 'remote' ? choices[key] : null
        const labels = row.choiceLabels && typeof row.choiceLabels === 'object' ? row.choiceLabels : {}
        const localLabel = textOf(labels.local) || t('diff.local')
        const remoteLabel = textOf(labels.remote) || t('diff.remote')
        const title = textOf(row.title) || t('diff.untitled')
        const subtitle = textOf(row.subtitle)
        const localValue = valueDisplay(row.local, t)
        const remoteValue = valueDisplay(row.remote, t)
        const isPlugin = PLUGIN_KINDS.indexOf(row.kind) >= 0
        return h('tr', {
          key: key,
          className: 'dcs-row' + (selected ? ' dcs-is-selected' : '') + (isPlugin ? ' dcs-is-plugin' : ''),
          'data-dcs-row': key,
          'data-kind': typeof row.kind === 'string' ? row.kind : 'setting',
        },
        h('th', { scope: 'row', className: 'dcs-cell-item' },
          h('span', { className: 'dcs-row-title' }, title),
          subtitle ? h('span', { className: 'dcs-row-sub' }, subtitle) : null,
        ),
        h('td', { className: 'dcs-cell-value dcs-cell-local' },
          h('span', { className: 'dcs-value' + (localValue.unset ? ' dcs-is-unset' : '') }, localValue.text),
        ),
        h('td', { className: 'dcs-cell-value dcs-cell-remote' },
          h('span', { className: 'dcs-value' + (remoteValue.unset ? ' dcs-is-unset' : '') }, remoteValue.text),
        ),
        h('td', { className: 'dcs-cell-choice' },
          isActionableRow(row)
            ? h('div', {
              className: 'dcs-choice-group',
              role: 'group',
              'aria-label': t('diff.choiceGroupAria', { title }),
            },
            h('button', {
              type: 'button',
              className: 'dcs-choice',
              'aria-pressed': selected === 'local',
              'aria-label': t('diff.choiceAria', { title, action: localLabel }),
              title: selected === 'local' ? t('diff.clearChoice') : undefined,
              disabled: busy,
              'data-dcs-choice': 'local',
              'data-dcs-row': key,
              onClick: () => choose(key, 'local'),
            }, localLabel),
            h('button', {
              type: 'button',
              className: 'dcs-choice',
              'aria-pressed': selected === 'remote',
              'aria-label': t('diff.choiceAria', { title, action: remoteLabel }),
              title: selected === 'remote' ? t('diff.clearChoice') : undefined,
              disabled: busy,
              'data-dcs-choice': 'remote',
              'data-dcs-row': key,
              onClick: () => choose(key, 'remote'),
            }, remoteLabel),
            )
            : h('span', {
              className: 'dcs-cloud-missing-hint',
              'data-dcs-cloud-missing': '',
            }, t('diff.cloudMissingHint')),
        ),
        )
      })

      const groupNodes = groups.map((group) => {
        const groupTitle = textOf(group.title) || t('diff.fallbackGroup')
        return h('div', { className: 'dcs-group', key: group.id },
          h('div', { className: 'dcs-group-head' },
            h('h4', { className: 'dcs-group-title' }, groupTitle),
            h('span', { className: 'dcs-group-count' }, t('diff.groupCount', { count: group.rows.length })),
          ),
          h('div', { className: 'dcs-table-wrap' },
            h('table', {
              className: 'dcs-table',
              'aria-label': t('diff.tableAria', { group: groupTitle }),
            },
            h('thead', null,
              h('tr', null,
                h('th', { scope: 'col', className: 'dcs-col-item' }, t('diff.col.item')),
                h('th', { scope: 'col', className: 'dcs-col-local' }, t('diff.col.local')),
                h('th', { scope: 'col', className: 'dcs-col-remote' }, t('diff.col.remote')),
                h('th', { scope: 'col', className: 'dcs-col-choice' }, t('diff.col.choice')),
              ),
            ),
            h('tbody', null, diffRowsFor(group)),
            ),
          ),
        )
      })

      const diffSection = showDiff
        ? h('section', {
          className: 'dcs-diff',
          key: 'diff',
          'aria-labelledby': diffTitleId,
          'data-dcs-diff': '',
        },
        h('div', { className: 'dcs-diff-head' },
          h('h3', { className: 'dcs-diff-title', id: diffTitleId }, t('diff.title')),
          h('p', { className: 'dcs-diff-subtitle' }, t('diff.subtitle')),
        ),
        groupNodes,
        h('div', { className: 'dcs-diff-footer' },
          h('div', { className: 'dcs-selection-summary-wrap' },
            h('p', { className: 'dcs-selection-summary' }, t('diff.selectionSummary', {
              remote: stats.remote,
              local: stats.local,
              unhandled: stats.unhandled,
            })),
            stats.pendingCloud > 0
              ? h('p', { className: 'dcs-selection-summary dcs-selection-summary-info' },
                t('diff.cloudMissingSummary', { count: stats.pendingCloud }))
              : null,
          ),
          h('div', { className: 'dcs-footer-actions' },
            h('button', {
              type: 'button',
              className: 'dcs-btn dcs-btn-secondary',
              disabled: busy,
              onClick: () => chooseAll('local'),
              'data-dcs-action': 'apply-all-local',
            }, t('action.applyLocalAll')),
            h('button', {
              type: 'button',
              className: 'dcs-btn dcs-btn-secondary',
              disabled: busy,
              onClick: () => chooseAll('remote'),
              'data-dcs-action': 'apply-all-remote',
            }, t('action.applyRemoteAll')),
            h('button', {
              type: 'button',
              className: 'dcs-btn dcs-btn-primary',
              ref: applyButtonRef,
              disabled: busy || stats.remote === 0,
              title: stats.remote === 0 ? t('diff.needRemote') : undefined,
              onClick: openConfirm,
              'data-dcs-action': 'apply',
            }, t('action.apply')),
          ),
        ),
        )
        : null

      const pluginOps = []
      if (stats.install > 0) pluginOps.push({ key: 'install', text: t('confirm.install', { count: stats.install }) })
      if (stats.update > 0) pluginOps.push({ key: 'update', text: t('confirm.update', { count: stats.update }) })
      if (stats.enable > 0) pluginOps.push({ key: 'enable', text: t('confirm.enable', { count: stats.enable }) })
      const modalIsUpload = confirmKind === 'upload'

      const modalNode = confirmOpen
        ? h('div', {
          className: 'dcs-modal-overlay',
          key: 'confirm-modal',
          'data-dcs-modal': '',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && !applyingRef.current) closeConfirm()
          },
        },
        h('div', {
          className: 'dcs-modal',
          ref: dialogRef,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': confirmTitleId,
          'aria-describedby': confirmDescId,
          tabIndex: -1,
          'data-dcs-confirm': '',
        },
        h('div', { className: 'dcs-modal-head' },
          h('h3', { className: 'dcs-modal-title', id: confirmTitleId }, t(modalIsUpload ? 'confirm.uploadTitle' : 'confirm.title')),
          h('p', { className: 'dcs-modal-desc', id: confirmDescId }, t(modalIsUpload ? 'confirm.uploadDescription' : 'confirm.description')),
        ),
        modalIsUpload
          ? h('p', { className: 'dcs-modal-desc' }, rowCount > 0
            ? t('confirm.uploadChanges', { count: rowCount })
            : t('confirm.uploadNoDiff'))
          : h('ul', { className: 'dcs-confirm-stats' },
            h('li', { className: 'dcs-confirm-stat' },
              h('span', { className: 'dcs-stat-dot dcs-is-remote', 'aria-hidden': 'true' }),
              h('span', null, t('confirm.stat.remote', { count: stats.remote })),
            ),
            h('li', { className: 'dcs-confirm-stat' },
              h('span', { className: 'dcs-stat-dot dcs-is-local', 'aria-hidden': 'true' }),
              h('span', null, t('confirm.stat.local', { count: stats.local })),
            ),
            h('li', { className: 'dcs-confirm-stat' },
              h('span', { className: 'dcs-stat-dot dcs-is-unhandled', 'aria-hidden': 'true' }),
              h('span', null, t('confirm.stat.unhandled', { count: stats.unhandled })),
            ),
          ),
        !modalIsUpload && pluginOps.length > 0
          ? h('div', { className: 'dcs-confirm-plugins' },
            h('span', { className: 'dcs-confirm-plugins-label' }, t('confirm.pluginOps')),
            pluginOps.map((op) => h('span', { className: 'dcs-chip', key: op.key }, op.text)),
          )
          : null,
        modalIsUpload
          ? h('ul', { className: 'dcs-confirm-tips' },
            h('li', null, t('confirm.uploadTip1')),
            h('li', null, t('confirm.uploadTip2')),
            h('li', null, t('confirm.uploadTip3')),
            h('li', null, t('confirm.uploadTip4')),
          )
          : h('ul', { className: 'dcs-confirm-tips' },
            h('li', null, t('confirm.backup')),
            h('li', null, t('confirm.noRestart')),
            h('li', null, t('confirm.effect')),
          ),
        applyError
          ? h('p', { className: 'dcs-modal-error', role: 'alert' }, applyError)
          : null,
        h('div', { className: 'dcs-modal-actions' },
          h('button', {
            type: 'button',
            className: 'dcs-btn dcs-btn-secondary',
            ref: cancelButtonRef,
            disabled: applying,
            onClick: onCancelConfirm,
            'data-dcs-action': 'confirm-cancel',
          }, t('confirm.cancel')),
          h('button', {
            type: 'button',
            className: 'dcs-btn dcs-btn-primary',
        disabled: applying || (!modalIsUpload && stats.remote === 0),
            onClick: onConfirmApply,
            'data-dcs-action': modalIsUpload ? 'confirm-upload' : 'confirm-apply',
          },
          applying ? spinner : null,
          h('span', null, applying
            ? t(modalIsUpload ? 'confirm.uploading' : 'confirm.applying')
            : t(modalIsUpload ? 'confirm.upload' : 'confirm.apply')),
          ),
        ),
        ),
        )
        : null

      // ---- Assemble ----
      const children = [
        h('style', { key: 'style' }, CSS),
        h('div', {
          key: 'live',
          className: 'dcs-sr-only',
          role: 'status',
          'aria-live': 'polite',
          'aria-atomic': 'true',
        }, liveMessage),
      ]

      if (!state && loadingState) {
        children.push(loadingCard)
      } else if (!state) {
        children.push(errorCard || h(ErrorCard, {
          key: 'fallback-error',
          t,
          title: t('error.loadTitle'),
          message: loadError || t('state.loadFailedGeneric'),
          detail: '',
          hint: t('error.loadHint'),
          retrying: false,
          retryLoadingLabel: t('loading.state'),
          busy,
          onRetry: loadState,
        }))
      } else {
        children.push(statusCard)
        if (errorCard) children.push(errorCard)
        if (resultCard) children.push(resultCard)
        if (remainingNode) children.push(remainingNode)
        if (doneCard) children.push(doneCard)
        if (diffSection) children.push(diffSection)
      }

      if (modalNode) children.push(modalNode)

      return h('section', {
        className: 'dcs-root',
        'aria-label': t('panel.title'),
        'aria-busy': busy && !confirmOpen ? 'true' : undefined,
        'data-dcs-root': '',
        'data-dcs-status': state ? effectiveStatus : (loadingState ? 'loading' : 'error'),
      }, children)
    }

    // `plugins.bundle.config` renders the compact summary (`view: 'summary'`)
    // and the full page (`view: 'page'`). This plugin only implements the page;
    // the list row already has its own description, so the summary is empty.
    function ConfigSyncPanel(props) {
      if (props && props.view === 'summary') return null
      return h(ConfigSyncPage, props)
    }

    // Sidebar quick entry: compact circular-arrows glyph. The host supplies
    // the square edge and selection state; strokes follow currentColor.
    function SyncSidebarIcon(props) {
      const size = typeof props.size === 'number' && Number.isFinite(props.size) && props.size > 0
        ? props.size
        : 16
      return h('svg', {
        className: 'dcs-sidebar-icon' + (props.active ? ' dcs-is-active' : ''),
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', { d: 'M2 8a6 6 0 0 1 6-6 6.5 6.5 0 0 1 4.5 1.83L14 5.33' }),
        h('path', { d: 'M14 2v3.33h-3.33' }),
        h('path', { d: 'M14 8a6 6 0 0 1-6 6 6.5 6.5 0 0 1-4.5-1.83L2 10.67' }),
        h('path', { d: 'M5.33 10.67H2v3.33' }),
      )
    }

    // Standalone page opened from the sidebar entry (`main` slot). The plugin
    // detail page keeps using ConfigSyncPage directly, without this heading.
    function ConfigSyncMainPage(props) {
      const t = typeof props.t === 'function' ? props.t : fallbackTranslate
      return h('div', { className: 'dcs-main-page', 'data-dcs-main-page': '' },
        h('div', { className: 'dcs-main-inner' },
          h('header', { className: 'dcs-main-head' },
            h('h1', { className: 'dcs-main-title' }, t('panel.title')),
            h('p', { className: 'dcs-main-subtitle' }, t('main.subtitle')),
          ),
          h(ConfigSyncPage, { t }),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'config-sync: dictionaries')
        ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: '@local/dsh-config-sync',
          locale: NS,
        }, ConfigSyncPanel)), 'config-sync: bundle config')

        // Sidebar quick entry + standalone main page. Optional on older builds
        // where the layout service is absent: the bundle config entry remains.
        if (typeof ctx.inject === 'function') {
          ctx.inject(['layout'], (pageCtx) => {
            const stopMain = pageCtx.slots.inject('main', () => pageCtx.slots.register({
              name: 'main',
              key: 'dsh-config-sync',
              locale: NS,
            }, ConfigSyncMainPage))
            const stopSidebar = pageCtx.slots.inject('sidebar.panellist', () => pageCtx.slots.register({
              name: 'sidebar.panellist',
              id: 'dsh-config-sync',
              order: 30,
              label: () => pageCtx.locale.bind(NS)('panel.title'),
              locale: NS,
            }, SyncSidebarIcon))
            return () => {
              stopSidebar()
              stopMain()
            }
          })
        }
      },
    }
  },
})
