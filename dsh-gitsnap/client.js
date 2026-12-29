window.__ModuleLoader__.load({
  id: '@local/dsh-gitsnap',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'gitsnapDsh'
    const API_BASE = '/gitsnap-dsh'
    const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' }
    const ACCEPT_HEADERS = { Accept: 'application/json' }

    const zh = {
      'panel.title': 'GitSnap 快照',
      'panel.tab': '快照',
      'main.subtitle': '为 projects 下的 Git 项目生成并保存 GitSnap 快照。项目路径由你核对/修改，不要求工作区在项目目录里；版本号、标题、发布说明由模型按内置规则生成。',
      'badge.on': '已开启',
      'badge.off': '已关闭',
      'loading.state': '正在读取当前项目…',
      'error.loadTitle': '读取项目状态失败',
      'error.loadText': '暂时读不到当前项目。请确认 DSH 正常运行后重试。',
      'action.retry': '重试',
      'action.refresh': '刷新项目',
      'action.refreshing': '正在刷新…',
      'settings.title': '运行设置',
      'settings.enabled': '启用 GitSnap 快照',
      'settings.enabledHint': '关闭后不会创建快照或改写说明；本页仍可打开以重新开启。',
      'settings.auto': '本对话自动存快照',
      'settings.autoHint': '只对当前这个对话生效：开启后，当前对话每轮主代理任务完成且实际改动了 projects 下的项目时，自动用模型生成版本号、标题、发布说明并存快照。每个对话默认关闭，互不影响。',
      'settings.autoNote': '每个对话独立设置、默认关闭。手动模式不会自动调用模型：需要时点表单里的「生成内容」，核对后再保存；只在本对话开启后，才会在每轮主代理任务完成且实际改动了 projects 下的项目时自动生成并保存快照，额外消耗 token。',
      'settings.root': '项目根目录',
      'settings.rootPlaceholder': 'D:\\Tools\\projects\\',
      'settings.rootHint': '只允许这个目录下的直接子项目；默认 D:\\Tools\\projects\\。换电脑时请改成那台电脑上的路径。',
      'settings.saveRoot': '保存路径',
      'settings.saving': '正在保存…',
      'settings.saved': '项目根目录已保存。',
      'settings.failed': '保存设置失败',
      'settings.invalidRoot': '请填写项目根目录。',
      'project.title': '本次项目',
      'project.choose': '从列表选择项目',
      'project.selectHint': '项目根目录下所有 Git 项目；没有未提交改动的项目也能查看和修改已有快照的说明。',
      'project.choosePlaceholder': '选择项目…',
      'project.pathLabel': '项目路径',
      'project.pathPlaceholder': '例如 D:\\Tools\\projects\\claimPulse',
      'project.loadPath': '载入路径',
      'project.autoDetect': '自动识别',
      'project.pathHint': '直接填写 projects 根目录下的直接项目路径（需已有 Git 节点），不要求当前工作区在该项目内。默认按本次对话提到的项目、其次最近有活动的项目自动识别。',
      'project.snapshotCount': '{count} 条快照',
      'project.noSnapshot': '暂无快照',
      'project.selectedBy.requested': '已载入你指定的项目路径。',
      'project.selectedBy.session': '已根据本次对话提到的项目自动识别；可以直接修改上面的路径。',
      'project.selectedBy.touched': '已选择本次对话实际改过的项目；可以直接修改上面的路径。',
      'project.selectedBy.recent': '本次对话还没有明确提到项目，默认选择最近有活动的项目；请核对，也可以直接修改路径。',
      'project.touched': '本次对话改过',
      'project.dirtyBadge': '有未提交改动',
      'project.cleanBadge': '工作区干净',
      'project.eligible': '可存快照',
      'project.cannot': '暂不可存',
      'project.notEligible': '不会更新',
      'project.path': '项目路径',
      'project.branch': '当前分支',
      'project.detached': '临时查看（游离 HEAD）',
      'project.changes': '未提交改动',
      'project.changesCount': '{count} 项',
      'project.clean': '工作区干净',
      'project.head': 'HEAD',
      'project.changedFiles': '将被存入本次快照的改动',
      'project.moreChanges': '另有 {count} 项改动未显示。',
      'project.blocked': '暂时不能存快照',
      'project.editBlocked': '暂时不能修改说明',
      'project.metadataWarning': '说明文件警告',
      'project.cwd': '当前对话目录',
      'project.root': '项目根目录设置',
      'project.outsideHint': '只有项目根目录内的直接子项目，且已经是一个有 Git 节点的 Git 项目，才会被更新。其他目录不会被读取或写入 Git。',
      'change.added': '新增',
      'change.modified': '修改',
      'change.deleted': '删除',
      'change.renamed': '重命名',
      'change.copied': '复制',
      'change.conflict': '冲突',
      'change.typechange': '类型',
      'change.changed': '变更',
      'field.version': '版本号',
      'field.versionPlaceholder': '例如 v1.2.3',
      'field.versionHint': '由模型按口径判断：不兼容改第一位；新功能升第二位；修复、样式、文档、杂务升第三位；一轮混改取最高档。第三位为 0 时省略不显示，例如 v3.2.0 显示为 v3.2。',
      'field.versionSuggest': '下一版本建议',
      'suggest.patch': '修复 / 杂务 → {version}',
      'suggest.minor': '新功能 → {version}',
      'suggest.major': '不兼容 → {version}',
      'field.title': '标题',
      'field.titlePlaceholder': '修复导出列错位',
      'field.titleHint': '必填，最多 20 个字（标点、数字、字母也计入）；直接写本次整体改动的摘要，不要项目名、版本号或“前缀：”冒号前缀。',
      'field.body': '发布说明',
      'field.bodyPlaceholder': '按分类使用独立编号：feat: 单独一行，其下从 1. 开始；有 fix: 就另起一行并重新从 1. 编号。每条正文最多 25 个字，一条只写一个用户可感知的改动线索。',
      'field.bodyHint': '给未来的自己快速回溯改动：每条正文最多 25 个字（标点、数字、字母也计入，不含“1. ”编号），写核心结果，不写实现细节、空话，不编造。每个分类的编号都从 1. 开始连续递增，不使用 “- ” 等无序符号。纯样式/观感优化按主题合并（通常 3–4 条，如表格排版、筛选弹窗、取值展示、视觉降噪各一条），不要每个微调点单列。同一个新功能的入口、档位、选中后的重算结果、跨页共用与持久保持只写一条（如倍数口径三档切换不要拆成“新增切换/重算倍数/状态保持”），不要拆成多条。',
      'field.naturalPrompt': '自然需求提示语',
      'field.naturalPromptPlaceholder': '默认汇总上一版快照之后你在当前对话发送的全部消息，按时间顺序原样保留，可直接修改。',
      'field.naturalPromptHint': '自动汇总上一版快照之后你在当前对话发送的全部直接消息（按时间顺序原样保留，图片以 [图片] 占位）；不包含系统提示、助手回复或工具输出，可手动修改。',
      'field.naturalPromptNone': '上一版快照之后，当前对话没有可直接填入的用户消息；请手动填写。',
      'field.agentPrompt': 'AGENT 提示语',
      'field.agentPromptPlaceholder': '选填，默认不填；可填写给开发方的精准提示语原文。',
      'field.agentPromptHint': '默认不填。创建快照前填写的会同时进入提交说明和 JSON（影响哈希）；快照创建后再改只改 JSON，不改哈希。',
      'field.note': '备注',
      'field.notePlaceholder': '选填，默认不填。',
      'field.noteHint': '默认不填。创建快照前填写的会同时进入提交说明和 JSON（影响哈希）；快照创建后再改只改 JSON，不改哈希。',
      'field.optional': '选填',
      'action.fillPrompt': '填入本轮消息',
      'form.title.new': '存快照',
      'form.title.edit': '修改快照说明',
      'form.desc.new': '版本号、标题、发布说明由模型按内置规则生成。手动模式不会自动调用模型；点「生成内容」填入表单后，由你核对确认，再存为 Git 提交并写入 .gitsnap/snapshots.json。',
      'form.desc.edit': '只更新 .gitsnap/snapshots.json，不改 Git 提交、不改历史，快照哈希保持不变。',
      'form.editingHash': '正在修改 {hash}',
      'form.submit.new': '确认并存快照',
      'form.submit.edit': '保存说明（不改哈希）',
      'form.working.new': '正在存快照…',
      'form.working.edit': '正在保存说明…',
      'form.cancelEdit': '取消修改',
      'form.required': '请填写版本号、标题、发布说明和自然需求提示语。',
      'form.requiredEdit': '请填写标题。',
      'form.generating': '正在用模型生成版本号、标题和发布说明…',
      'form.generatingShort': '生成中…',
      'form.generate': '生成内容',
      'form.regenerate': '重新生成',
      'form.generateTitle': '点这里才会调用模型，生成版本号、标题和发布说明（会消耗 token）',
      'form.regenerateTitle': '重新调用模型生成并覆盖版本号、标题和发布说明（会消耗 token）',
      'form.generated': '已由模型 {model} 生成，请核对后确认保存；也可以直接修改框内内容。',
      'form.generatedCached': '已复用同一改动的模型生成结果；请核对后确认保存，或点「重新生成」。',
      'form.genFailed': '模型生成失败',
      'form.needsInfo': '模型需要更多信息',
      'form.autoHint': '本对话的自动快照已开启；如果本轮自动保存没有处理，也可以点「生成内容」填入表单后手动确认。',
      'form.draftHint': '已填写的内容会自动保存在本机；切走再回来会直接恢复，不需要重新生成或再消耗 token。',
      'form.draftRestored': '已恢复上次填写的内容，没有重新调用模型；核对后可直接存快照，或点「重新生成」。',
      'form.noForm': '当前没有需要新建快照的改动；可以在下面修改已有快照的说明。',
      'notice.snapshotSuccess': '快照已保存',
      'notice.snapshotSuccessText': '已生成 {hash}。版本号、标题、发布说明、自然需求提示语已写入提交说明和 .gitsnap/snapshots.json。',
      'notice.gitignoreAppended': '同时把 .gitsnap/ 加入了 .gitignore，并随本次快照一起提交。',
      'notice.metadataSuccess': '说明已保存',
      'notice.metadataSuccessText': '只更新了 .gitsnap/snapshots.json；Git 提交与哈希 {hash} 均未改变。',
      'notice.snapshotFailed': '快照保存失败',
      'notice.metadataFailed': '说明保存失败',
      'auto.title': '自动快照状态',
      'auto.running': '正在自动生成版本号、标题、发布说明并保存快照…',
      'auto.saved': '已自动保存',
      'auto.skipped': '未自动保存',
      'auto.error': '自动保存失败',
      'auto.needsInfo': '模型需要确认',
      'auto.generatedBy': '模型',
      'recent.title': '最近快照',
      'recent.count': '显示最近 {count} 条',
      'recent.empty': '这个项目还没有快照。',
      'recent.untitled': '未命名快照',
      'recent.edit': '修改说明',
      'recent.editing': '正在修改',
      'recent.editDisabled': '当前不能修改快照说明',
      'recent.meta.json': 'JSON 说明（优先显示）',
      'recent.meta.jsonShort': 'JSON 说明',
      'recent.meta.git': 'Git 兜底（JSON 里没有对应哈希）',
      'recent.meta.gitShort': 'Git 兜底',
      'recent.note': '说明可以修改而不改哈希：这里只写 .gitsnap/snapshots.json。若 JSON 对不上哈希，GitSnap 会兜底显示 Git 提交里的原始说明。',
      'recent.unknownDate': '时间未知',
      'footer.note': '项目路径可以自己修改；版本号、标题、发布说明由模型按内置规则生成。存快照 = 在当前分支提交全部未提交改动；改说明 = 只改项目内的 JSON。',
    }

    const en = {
      'panel.title': 'GitSnap snapshots',
      'panel.tab': 'Snapshots',
      'main.subtitle': 'Generate and save GitSnap snapshots for Git projects under the projects root. You can review/edit the project path yourself; the workspace does not need to be inside the project. Version, title and release notes are generated by the model from built-in rules.',
      'badge.on': 'On',
      'badge.off': 'Off',
      'loading.state': 'Reading the current project…',
      'error.loadTitle': 'Could not read project status',
      'error.loadText': 'The current project is unavailable. Make sure DSH is running and try again.',
      'action.retry': 'Retry',
      'action.refresh': 'Refresh project',
      'action.refreshing': 'Refreshing…',
      'settings.title': 'Runtime settings',
      'settings.enabled': 'Enable GitSnap snapshots',
      'settings.enabledHint': 'When off, no snapshot is created and no description is rewritten. This page stays available so you can turn it back on.',
      'settings.auto': 'Auto-snapshot in this conversation',
      'settings.autoHint': 'Applies only to this conversation. When on, after every main-agent turn here that actually changed a project under projectsRoot, the model generates version, title and release notes and saves a snapshot automatically. Every conversation is off by default and independent.',
      'settings.autoNote': 'Auto-snapshot is a separate, off-by-default setting for each conversation. In manual mode the model is never called by itself: click “Generate content” in the form, review, then save. Only with this conversation switched on will a completed main-agent turn that actually changed a project under projectsRoot generate and save a snapshot, consuming extra tokens.',
      'settings.root': 'Projects root',
      'settings.rootPlaceholder': 'D:\\Tools\\projects\\',
      'settings.rootHint': 'Only direct child projects of this directory are eligible. Default: D:\\Tools\\projects\\. Change it to the path on another computer.',
      'settings.saveRoot': 'Save path',
      'settings.saving': 'Saving…',
      'settings.saved': 'Projects root saved.',
      'settings.failed': 'Could not save settings',
      'settings.invalidRoot': 'Enter the projects root.',
      'project.title': 'Project',
      'project.choose': 'Choose from list',
      'project.selectHint': 'Every Git project directly under projectsRoot. Clean projects can still be opened to view or edit existing snapshot descriptions.',
      'project.choosePlaceholder': 'Choose a project…',
      'project.pathLabel': 'Project path',
      'project.pathPlaceholder': 'e.g. D:\\Tools\\projects\\claimPulse',
      'project.loadPath': 'Load path',
      'project.autoDetect': 'Auto-detect',
      'project.pathHint': 'Type a direct child project under projectsRoot (it must be a Git project with a commit). The conversation workspace does not need to be inside it. By default the plugin uses a project mentioned in this conversation, then the most recently active project.',
      'project.snapshotCount': '{count} snapshot(s)',
      'project.noSnapshot': 'No snapshots yet',
      'project.selectedBy.requested': 'Loaded the project path you specified.',
      'project.selectedBy.session': 'Auto-detected from a project mentioned in this conversation. You can edit the path above.',
      'project.selectedBy.touched': 'Selected a project this conversation actually changed. You can edit the path above.',
      'project.selectedBy.recent': 'No project was named in this conversation yet, so the most recently active project is selected. Please verify or edit the path.',
      'project.touched': 'Changed in this chat',
      'project.dirtyBadge': 'Uncommitted changes',
      'project.cleanBadge': 'Working tree clean',
      'project.eligible': 'Ready to snapshot',
      'project.cannot': 'Cannot snapshot yet',
      'project.notEligible': 'Will not update',
      'project.path': 'Project path',
      'project.branch': 'Current branch',
      'project.detached': 'Temporary view (detached HEAD)',
      'project.changes': 'Uncommitted changes',
      'project.changesCount': '{count} item(s)',
      'project.clean': 'Working tree clean',
      'project.head': 'HEAD',
      'project.changedFiles': 'Changes that will enter this snapshot',
      'project.moreChanges': '{count} more changed item(s) not shown.',
      'project.blocked': 'Snapshot is paused',
      'project.editBlocked': 'Description editing is paused',
      'project.metadataWarning': 'Metadata warning',
      'project.cwd': 'Session directory',
      'project.root': 'Projects root setting',
      'project.outsideHint': 'Only a direct child project under the configured root that is a Git project with at least one Git node is updated. Other directories are never read or written through Git.',
      'change.added': 'Added',
      'change.modified': 'Modified',
      'change.deleted': 'Deleted',
      'change.renamed': 'Renamed',
      'change.copied': 'Copied',
      'change.conflict': 'Conflict',
      'change.typechange': 'Type',
      'change.changed': 'Changed',
      'field.version': 'Version',
      'field.versionPlaceholder': 'e.g. v1.2.3',
      'field.versionHint': 'The model applies these rules: breaking → first number; new feature → second; fixes, styles, docs and chores → third; mixed round → highest applicable. A zero third counter is omitted: v3.2.0 displays as v3.2.',
      'field.versionSuggest': 'Next version ideas',
      'suggest.patch': 'Fix / chore → {version}',
      'suggest.minor': 'New feature → {version}',
      'suggest.major': 'Breaking → {version}',
      'field.title': 'Title',
      'field.titlePlaceholder': 'Fix export column order',
      'field.titleHint': 'Required, at most 20 characters (including punctuation, digits and Latin letters). Summarize the overall change directly; no project name, version, or “prefix:” colon prefix.',
      'field.body': 'Release notes',
      'field.bodyPlaceholder': 'Use an independently numbered list per category: feat: on its own line with items starting at 1.; a fix: section restarts at 1. Each item body is at most 25 characters and states one user-visible change clue.',
      'field.bodyHint': 'For quick future recall, each item body is at most 25 characters (punctuation, digits and letters count; the “1. ” marker does not). Write the core result, omit implementation detail and empty phrases, never invent changes. Number items 1., 2., … within each category, restart at 1. for the next category, and do not use “- ” bullets. Group pure style/visual polish by theme: usually 3–4 items such as table layout, filter/modal, value display and visual noise reduction; do not list every tiny tweak. Group one new feature into one item: its entry, options, recalculated results, shared state and persistence are sides of the same feature (e.g. a three-mode multiplier switch is not separate “switch / recalc / persist” items).',
      'field.naturalPrompt': 'Natural request prompt',
      'field.naturalPromptPlaceholder': 'All messages you sent in this conversation after the previous snapshot are collected in chronological order and kept verbatim; you can edit them.',
      'field.naturalPromptHint': 'Automatically collects every direct human message you sent in this conversation after the previous snapshot, in chronological order and verbatim (images appear as [图片]); system notices, assistant replies and tool output are excluded. You can edit it.',
      'field.naturalPromptNone': 'No direct human message was sent in this conversation after the previous snapshot; type the prompt here.',
      'field.agentPrompt': 'Agent prompt',
      'field.agentPromptPlaceholder': 'Optional; empty by default. The precise prompt sent to the developer can be filled in here.',
      'field.agentPromptHint': 'Empty by default. Filled before creating a snapshot → goes into both the commit message and JSON (affects the hash). Added/changed later → JSON only, hash unchanged.',
      'field.note': 'Note',
      'field.notePlaceholder': 'Optional; empty by default.',
      'field.noteHint': 'Empty by default. Filled before creating a snapshot → goes into both the commit message and JSON (affects the hash). Added/changed later → JSON only, hash unchanged.',
      'field.optional': 'Optional',
      'action.fillPrompt': 'Fill this round’s messages',
      'form.title.new': 'Create snapshot',
      'form.title.edit': 'Edit snapshot description',
      'form.desc.new': 'Version, title and release notes are generated by the model from the built-in rules. Manual mode never calls the model by itself: click “Generate content” to fill the form, review it, then save it as a Git commit and in .gitsnap/snapshots.json.',
      'form.desc.edit': 'Only updates .gitsnap/snapshots.json. The Git commit and history stay untouched, so the snapshot hash does not change.',
      'form.editingHash': 'Editing {hash}',
      'form.submit.new': 'Confirm and save snapshot',
      'form.submit.edit': 'Save description (hash unchanged)',
      'form.working.new': 'Creating snapshot…',
      'form.working.edit': 'Saving description…',
      'form.cancelEdit': 'Cancel editing',
      'form.required': 'Fill in the version, title, release notes and natural prompt.',
      'form.requiredEdit': 'Fill in the title.',
      'form.generating': 'Generating version, title and release notes with the model…',
      'form.generatingShort': 'Generating…',
      'form.generate': 'Generate content',
      'form.regenerate': 'Regenerate',
      'form.generateTitle': 'Click to call the model and generate the version, title and release notes (uses tokens)',
      'form.regenerateTitle': 'Call the model again and overwrite the version, title and release notes (uses tokens)',
      'form.generated': 'Generated by {model}. Review before saving; you can edit the fields directly.',
      'form.generatedCached': 'Reused the model result for these exact changes. Review before saving, or click “Regenerate”.',
      'form.genFailed': 'Model generation failed',
      'form.needsInfo': 'The model needs more information',
      'form.autoHint': 'Auto-snapshot is on for this conversation. If this turn was not saved automatically, you can still click “Generate content” to fill the form and confirm manually.',
      'form.draftHint': 'Filled fields are saved on this computer. Leaving and returning restores them directly, without regenerating or using more tokens.',
      'form.draftRestored': 'Restored the fields you filled last time without calling the model again. Review and save the snapshot, or click “Regenerate”.',
      'form.noForm': 'There are no changes that need a new snapshot right now. You can still edit the description of an existing snapshot below.',
      'notice.snapshotSuccess': 'Snapshot saved',
      'notice.snapshotSuccessText': 'Created {hash}. Version, title, release notes and natural prompt were written to both the commit message and .gitsnap/snapshots.json.',
      'notice.gitignoreAppended': 'Also added .gitsnap/ to .gitignore and included that change in this snapshot.',
      'notice.metadataSuccess': 'Description saved',
      'notice.metadataSuccessText': 'Only .gitsnap/snapshots.json changed; the Git commit and hash {hash} are unchanged.',
      'notice.snapshotFailed': 'Could not save the snapshot',
      'notice.metadataFailed': 'Could not save the description',
      'auto.title': 'Automatic snapshot status',
      'auto.running': 'Generating version, title and release notes and saving the snapshot automatically…',
      'auto.saved': 'Saved automatically',
      'auto.skipped': 'Not saved automatically',
      'auto.error': 'Automatic save failed',
      'auto.needsInfo': 'The model needs confirmation',
      'auto.generatedBy': 'Model',
      'recent.title': 'Recent snapshots',
      'recent.count': 'Latest {count}',
      'recent.empty': 'This project has no snapshots yet.',
      'recent.untitled': 'Untitled snapshot',
      'recent.edit': 'Edit description',
      'recent.editing': 'Editing',
      'recent.editDisabled': 'Description editing is currently unavailable',
      'recent.meta.json': 'JSON description (preferred)',
      'recent.meta.jsonShort': 'JSON',
      'recent.meta.git': 'Git fallback (no JSON entry for this hash)',
      'recent.meta.gitShort': 'Git fallback',
      'recent.note': 'Descriptions can be edited without changing a hash: only .gitsnap/snapshots.json changes here. When JSON has no matching hash, GitSnap falls back to the original fields in the Git commit.',
      'recent.unknownDate': 'Unknown time',
      'footer.note': 'You can edit the project path yourself. Version, title and release notes are generated by the model from built-in rules. Creating a snapshot commits all current uncommitted changes on the current branch; editing a description only changes JSON inside the project.',
    }

    const CSS = `
      .gsd-main-page {
        height: 100%;
        min-height: 0;
        overflow: auto;
        box-sizing: border-box;
        padding: 24px clamp(16px, 4vw, 48px) 40px;
      }
      .gsd-main-inner {
        max-width: 1000px;
        min-width: 0;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .gsd-main-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 4px;
      }
      .gsd-main-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 22px;
        font-weight: 600;
        line-height: 1.3;
        letter-spacing: 0;
      }
      .gsd-main-subtitle {
        margin: 6px 0 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.6;
        max-width: 760px;
      }
      .gsd-state-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex: none;
        height: 26px;
        padding: 0 11px;
        margin-top: 2px;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: 999px;
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-1);
      }
      .gsd-state-badge.is-on {
        color: var(--dsw-alias-state-success-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent);
      }
      .gsd-state-badge.is-off {
        color: var(--dsw-alias-state-warn-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
      }
      .gsd-state-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
      .gsd-card {
        min-width: 0;
        padding: 16px 18px;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: var(--dsw-radius-lg, 12px);
        background: var(--dsw-alias-bg-layer-1);
        box-sizing: border-box;
      }
      .gsd-card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .gsd-card-heading {
        min-width: 0;
      }
      .gsd-card-title {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 15px;
        font-weight: 600;
        line-height: 1.45;
      }
      .gsd-card-sub {
        margin: 5px 0 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12.5px;
        line-height: 1.6;
      }
      .gsd-project-heading {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 8px;
        min-width: 0;
      }
      .gsd-project-name {
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        overflow-wrap: anywhere;
      }
      .gsd-project-badge {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 5px;
        height: 24px;
        padding: 0 9px;
        border-radius: 999px;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
      }
      .gsd-project-badge.is-ready {
        color: var(--dsw-alias-state-success-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent);
      }
      .gsd-project-badge.is-warn {
        color: var(--dsw-alias-state-warn-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
      }
      .gsd-toggle-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        padding-bottom: 14px;
        margin-bottom: 14px;
        border-bottom: 0.5px solid var(--dsw-alias-border-l2);
      }
      .gsd-toggle-row.is-last {
        padding-bottom: 0;
        margin-bottom: 10px;
        border-bottom: 0;
      }
      .gsd-toggle-copy {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
      }
      .gsd-toggle-label {
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.45;
      }
      .gsd-toggle-help {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.55;
      }
      .gsd-switch {
        position: relative;
        display: inline-flex;
        flex: none;
        width: 36px;
        height: 20px;
        margin-top: 1px;
      }
      .gsd-switch-input {
        position: absolute;
        inset: 0;
        z-index: 1;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }
      .gsd-switch-input:disabled {
        cursor: default;
      }
      .gsd-switch-track {
        position: absolute;
        inset: 0;
        box-sizing: border-box;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: 999px;
        background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
        transition: background-color 120ms ease, border-color 120ms ease;
      }
      .gsd-switch-thumb {
        position: absolute;
        top: 3px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-1));
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
        transition: transform 140ms ease, background-color 120ms ease;
      }
      .gsd-switch-input:checked + .gsd-switch-track {
        border-color: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64));
        background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64));
      }
      .gsd-switch-input:checked + .gsd-switch-track .gsd-switch-thumb {
        transform: translateX(18px);
        background: var(--dsw-alias-label-primary-inverted, #ffffff);
      }
      .gsd-switch-input:focus-visible + .gsd-switch-track {
        outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary, #0b5e64));
        outline-offset: 2px;
      }
      .gsd-switch-input:disabled + .gsd-switch-track {
        opacity: 0.55;
      }
      .gsd-root-form {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .gsd-label {
        display: block;
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.45;
      }
      .gsd-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px 12px;
      }
      .gsd-root-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .gsd-root-input {
        flex: 1 1 260px;
        min-width: 0;
      }
      .gsd-input,
      .gsd-textarea {
        width: 100%;
        box-sizing: border-box;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: var(--dsw-radius-md, 8px);
        outline: none;
        background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-1));
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 1.5;
        transition: border-color 120ms ease, box-shadow 120ms ease;
      }
      .gsd-input {
        height: 36px;
        padding: 0 11px;
      }
      .gsd-textarea {
        min-height: 84px;
        padding: 9px 11px;
        resize: vertical;
      }
      .gsd-input::placeholder,
      .gsd-textarea::placeholder {
        color: var(--dsw-alias-label-secondary);
        opacity: 0.72;
      }
      .gsd-input:focus,
      .gsd-textarea:focus {
        border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 20%, transparent);
      }
      .gsd-input:disabled,
      .gsd-textarea:disabled {
        opacity: 0.62;
        cursor: default;
      }
      .gsd-hint {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.55;
      }
      .gsd-mono {
        font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .gsd-facts {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px 24px;
        margin: 0;
      }
      .gsd-fact {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .gsd-fact dt {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.45;
      }
      .gsd-fact dd {
        margin: 0;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .gsd-facts-wide {
        grid-template-columns: 1fr;
      }
      .gsd-changes {
        margin-top: 14px;
        padding-top: 12px;
        border-top: 0.5px solid var(--dsw-alias-border-l2);
      }
      .gsd-changes-title {
        margin: 0 0 7px;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.45;
      }
      .gsd-change-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .gsd-change-row {
        display: flex;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
        font-size: 12.5px;
        line-height: 1.55;
      }
      .gsd-change-badge {
        flex: none;
        min-width: 32px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
      }
      .gsd-change-file {
        min-width: 0;
        color: var(--dsw-alias-label-primary);
        font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .gsd-inline-note {
        display: flex;
        flex-direction: column;
        gap: 3px;
        margin-top: 12px;
        padding: 9px 11px;
        border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent);
        border-radius: var(--dsw-radius-md, 8px);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        line-height: 1.55;
      }
      .gsd-inline-note.is-danger {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent);
      }
      .gsd-inline-note strong {
        font-weight: 600;
        font-size: 12.5px;
      }
      .gsd-see-root {
        margin-top: 10px;
      }
      .gsd-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      .gsd-fields {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .gsd-suggestions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 1px;
      }
      .gsd-suggestions-label {
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      .gsd-suggestion {
        appearance: none;
        height: 26px;
        padding: 0 9px;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: var(--dsw-radius-sm, 6px);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease;
      }
      .gsd-suggestion:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
        border-color: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
      }
      .gsd-suggestion:focus-visible,
      .gsd-btn:focus-visible {
        outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary, #0b5e64));
        outline-offset: 2px;
      }
      .gsd-suggestion:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .gsd-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 34px;
        padding: 0 14px;
        box-sizing: border-box;
        border: 0.5px solid transparent;
        border-radius: var(--dsw-radius-md, 8px);
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        line-height: 1.2;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease, opacity 120ms ease;
      }
      .gsd-btn:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .gsd-btn-primary {
        color: var(--dsw-alias-label-primary-inverted, #ffffff);
        background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64));
        border-color: transparent;
      }
      .gsd-btn-primary:hover:not(:disabled) {
        background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary, #0b5e64));
      }
      .gsd-btn-secondary {
        color: var(--dsw-alias-label-primary);
        background: transparent;
        border-color: var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
      }
      .gsd-btn-secondary:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
      }
      .gsd-form-head {
        flex-wrap: wrap;
      }
      .gsd-btn.gsd-generate-btn {
        flex: none;
        color: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64));
        border-color: color-mix(in srgb, var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64)) 38%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64)) 7%, transparent);
      }
      .gsd-btn.gsd-generate-btn:hover:not(:disabled) {
        background: color-mix(in srgb, var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #0b5e64)) 13%, transparent);
      }
      .gsd-btn-ghost {
        padding: 0 8px;
        color: var(--dsw-alias-label-secondary);
        background: transparent;
        border-color: transparent;
      }
      .gsd-btn-ghost:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
      }
      .gsd-btn-sm {
        height: 28px;
        padding: 0 10px;
        border-radius: var(--dsw-radius-sm, 6px);
        font-size: 12px;
      }
      .gsd-btn-xs {
        height: 26px;
        font-size: 12px;
      }
      .gsd-form-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 16px;
      }
      .gsd-form-hint {
        margin: 10px 0 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.55;
      }
      .gsd-required {
        color: var(--dsw-alias-state-error-primary);
        margin-left: 2px;
      }
      .gsd-edit-chip {
        display: inline-flex;
        align-items: center;
        flex: none;
        height: 22px;
        padding: 0 8px;
        margin-left: 8px;
        border-radius: 999px;
        color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 10%, transparent);
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
      }
      .gsd-notice {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 10px 12px;
        border-radius: var(--dsw-radius-md, 8px);
        border: 0.5px solid transparent;
        font-size: 12.5px;
        line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .gsd-notice + .gsd-notice {
        margin-top: 8px;
      }
      .gsd-notice-title {
        color: var(--dsw-alias-label-primary);
        font-weight: 600;
        font-size: 12.5px;
      }
      .gsd-notice-text {
        margin: 0;
        color: var(--dsw-alias-label-primary);
      }
      .gsd-notice.is-success {
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
      }
      .gsd-notice.is-error {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
      }
      .gsd-notice.is-info {
        border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 28%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 7%, transparent);
      }
      .gsd-notice.is-warn {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
      }
      .gsd-notice.is-success .gsd-notice-title {
        color: var(--dsw-alias-state-success-primary);
      }
      .gsd-notice.is-error .gsd-notice-title {
        color: var(--dsw-alias-state-error-primary);
      }
      .gsd-notice.is-info .gsd-notice-title {
        color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
      }
      .gsd-notice.is-warn .gsd-notice-title {
        color: var(--dsw-alias-state-warn-primary);
      }
      .gsd-form-notice {
        margin-top: 14px;
      }
      .gsd-settings-notice {
        margin-top: 10px;
      }
      .gsd-loading-card {
        display: flex;
        align-items: center;
        gap: 10px;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.5;
      }
      .gsd-error-card {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, var(--dsw-alias-border-l4, var(--dsw-alias-border-l2)));
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 4%, var(--dsw-alias-bg-layer-1));
      }
      .gsd-error-actions {
        margin-top: 12px;
      }
      .gsd-spinner {
        width: 14px;
        height: 14px;
        flex: none;
        animation: gsd-spin 900ms linear infinite;
      }
      @keyframes gsd-spin {
        to { transform: rotate(360deg); }
      }
      .gsd-recent-head {
        align-items: baseline;
      }
      .gsd-snapshot-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
      }
      .gsd-snapshot-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 8px;
        margin: 0 -8px;
        border-top: 0.5px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-sm, 6px);
      }
      .gsd-snapshot-row:first-child {
        border-top-color: transparent;
      }
      .gsd-snapshot-row.is-editing {
        border-top-color: transparent;
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 7%, transparent);
      }
      .gsd-snapshot-main {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .gsd-snapshot-title-line {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 7px;
        min-width: 0;
      }
      .gsd-version-chip {
        display: inline-flex;
        align-items: center;
        flex: none;
        height: 21px;
        padding: 0 7px;
        border-radius: 5px;
        color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 10%, transparent);
        font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1;
      }
      .gsd-snapshot-title {
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .gsd-snapshot-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        line-height: 1.5;
      }
      .gsd-meta-sep {
        opacity: 0.55;
      }
      .gsd-source-badge {
        display: inline-flex;
        align-items: center;
        height: 19px;
        padding: 0 6px;
        border-radius: 4px;
        font-size: 11px;
        line-height: 1;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
      }
      .gsd-source-badge.is-json {
        color: var(--dsw-alias-state-success-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 25%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent);
      }
      .gsd-empty {
        padding: 8px 0 2px;
        color: var(--dsw-alias-label-secondary);
        font-size: 13px;
        line-height: 1.55;
      }
      .gsd-recent-note {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 0.5px solid var(--dsw-alias-border-l2);
      }
      .gsd-footer-note {
        margin: 2px 2px 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 11.5px;
        line-height: 1.55;
      }
      .gsd-optional {
        margin-left: 4px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        font-weight: 400;
      }
      .gsd-project-badges {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 6px;
      }
      .gsd-select-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px 10px;
        margin-bottom: 12px;
        padding-bottom: 12px;
        border-bottom: 0.5px solid var(--dsw-alias-border-l2);
      }
      .gsd-select-label {
        flex: none;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 1.45;
      }
      .gsd-select-wrap {
        flex: 1 1 240px;
        min-width: 0;
      }
      .gsd-select {
        width: 100%;
        height: 36px;
        padding: 0 10px;
        box-sizing: border-box;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        border-radius: var(--dsw-radius-md, 8px);
        outline: none;
        background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-1));
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 1.4;
      }
      .gsd-select:focus {
        border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 20%, transparent);
      }
      .gsd-select:disabled {
        opacity: 0.62;
        cursor: default;
      }
      .gsd-select-hint {
        flex: 1 1 100%;
      }
      .gsd-path-editor {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 12px;
        padding-bottom: 12px;
        border-bottom: 0.5px solid var(--dsw-alias-border-l2);
      }
      .gsd-path-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        min-width: 0;
      }
      .gsd-path-input {
        flex: 1 1 320px;
        min-width: 0;
      }
      .gsd-path-editor .gsd-hint {
        margin: 0;
      }
      .gsd-path-editor .gsd-btn {
        flex: none;
      }
      .gsd-tag-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
      }
      .gsd-tag {
        display: inline-flex;
        align-items: center;
        height: 21px;
        padding: 0 8px;
        border-radius: 999px;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
        font-size: 11.5px;
        line-height: 1;
        white-space: nowrap;
      }
      .gsd-tag.is-touched {
        color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64));
        border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 26%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #0b5e64)) 8%, transparent);
      }
      .gsd-tag.is-dirty {
        color: var(--dsw-alias-state-warn-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
      }
      .gsd-auto-list {
        display: flex;
        flex-direction: column;
      }
      .gsd-auto-row {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 9px 0;
        border-top: 0.5px solid var(--dsw-alias-border-l2);
        min-width: 0;
      }
      .gsd-auto-row:first-child {
        border-top: 0;
        padding-top: 0;
      }
      .gsd-auto-row:last-child {
        padding-bottom: 0;
      }
      .gsd-auto-badge {
        flex: none;
        display: inline-flex;
        align-items: center;
        height: 22px;
        padding: 0 8px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2));
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
      }
      .gsd-auto-badge.is-saved {
        color: var(--dsw-alias-state-success-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
      }
      .gsd-auto-badge.is-error {
        color: var(--dsw-alias-state-error-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
      }
      .gsd-auto-badge.is-warn {
        color: var(--dsw-alias-state-warn-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent);
      }
      .gsd-auto-main {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .gsd-auto-project {
        color: var(--dsw-alias-label-primary);
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .gsd-auto-message {
        margin: 0;
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .gsd-auto-running {
        display: flex;
        align-items: center;
        gap: 9px;
        color: var(--dsw-alias-label-primary);
        font-size: 13px;
        line-height: 1.55;
      }
      .gsd-page-notice {
        flex: none;
      }
      @media (max-width: 720px) {
        .gsd-main-page {
          padding: 16px 14px 28px;
        }
        .gsd-main-head {
          flex-direction: column;
          gap: 8px;
        }
        .gsd-facts {
          grid-template-columns: 1fr;
        }
        .gsd-snapshot-row {
          align-items: flex-start;
          flex-direction: column;
          gap: 8px;
        }
        .gsd-snapshot-row .gsd-btn {
          align-self: flex-end;
        }
        .gsd-root-row {
          align-items: stretch;
          flex-direction: column;
        }
        .gsd-form-actions {
          justify-content: stretch;
        }
        .gsd-form-actions .gsd-btn {
          flex: 1 1 auto;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .gsd-spinner { animation-duration: 2s; }
        .gsd-switch-track, .gsd-switch-thumb, .gsd-btn, .gsd-suggestion { transition: none; }
      }
    `

    function fallbackT(key, vars) {
      let text = zh[key] || en[key] || key
      if (vars && typeof vars === 'object') {
        for (const name of Object.keys(vars)) text = text.replaceAll(`{${name}}`, String(vars[name]))
      }
      return text
    }

    function errorText(error, t) {
      if (!error) return t('error.loadText')
      const message = typeof error.message === 'string' ? error.message.trim() : ''
      if (!message) return t('error.loadText')
      if (/failed to fetch|networkerror|load failed|fetch failed/i.test(message)) {
        return t('error.loadText')
      }
      return message
    }

    function readCurrentSessionId() {
      try {
        const raw = window.localStorage.getItem('dsh.sessions.current')
        if (!raw) return ''
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && typeof parsed.sessionId === 'string') return parsed.sessionId
        if (typeof parsed === 'string') return parsed
      } catch {
        // The Host can still choose the most recent live Session.
      }
      return ''
    }

    async function requestJson(path, options) {
      const init = Object.assign({ method: 'GET', cache: 'no-store', credentials: 'same-origin' }, options || {})
      const response = await fetch(API_BASE + path, init)
      const text = await response.text()
      let payload = null
      try {
        payload = text ? JSON.parse(text) : null
      } catch {
        payload = null
      }
      if (!response.ok) {
        const error = new Error((payload && payload.error) || text.trim() || `HTTP ${response.status}`)
        error.code = payload && payload.code
        error.status = response.status
        throw error
      }
      if (!payload || payload.ok !== true) {
        const error = new Error((payload && payload.error) || 'INVALID_RESPONSE')
        error.code = payload && payload.code
        throw error
      }
      return payload
    }

    function formatDate(iso, t) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return t('recent.unknownDate')
      let locale = 'zh-CN'
      try {
        if (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) {
          locale = document.documentElement.lang
        }
      } catch {}
      try {
        return new Intl.DateTimeFormat(locale, {
          month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(date)
      } catch {
        return date.toLocaleString()
      }
    }

    function statusLabel(code, t) {
      const value = String(code || '')
      if (value === '??' || value === 'A' || value === 'AM') return t('change.added')
      if (value.includes('U') || value === 'AA' || value === 'DD') return t('change.conflict')
      if (value.includes('R')) return t('change.renamed')
      if (value.includes('C')) return t('change.copied')
      if (value.includes('D')) return t('change.deleted')
      if (value.includes('T')) return t('change.typechange')
      if (value.includes('M')) return t('change.modified')
      return t('change.changed')
    }

    function Spinner() {
      return h('svg', {
        className: 'gsd-spinner', viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
        h('circle', { cx: 8, cy: 8, r: 5.5, stroke: 'currentColor', strokeOpacity: 0.25, strokeWidth: 2 }),
        h('path', { d: 'M8 2.5A5.5 5.5 0 0 1 13.5 8', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
      )
    }

    function Notice(props) {
      if (!props.notice) return null
      const kind = ['success', 'info', 'warn', 'error'].includes(props.notice.kind) ? props.notice.kind : 'error'
      return h('div', {
        className: `gsd-notice is-${kind}${props.extraClass ? ` ${props.extraClass}` : ''}`,
        role: kind === 'error' ? 'alert' : 'status',
      },
        props.notice.title ? h('div', { className: 'gsd-notice-title' }, props.notice.title) : null,
        props.notice.text ? h('p', { className: 'gsd-notice-text' }, props.notice.text) : null,
      )
    }

    function emptyForm() {
      return { version: '', title: '', body: '', naturalPrompt: '', agentPrompt: '', note: '' }
    }

    const PROJECT_PATH_STORAGE_PREFIX = 'gitsnapDsh.projectPath.'

    function shortVersionLabel(value) {
      return String(value || '').trim().replace(/^v(\d+\.\d+)\.0$/i, 'v$1')
    }

    function readStoredProjectPath(sessionId) {
      try {
        if (typeof localStorage === 'undefined') return ''
        return localStorage.getItem(PROJECT_PATH_STORAGE_PREFIX + sessionId) || ''
      } catch {
        return ''
      }
    }

    function writeStoredProjectPath(sessionId, value) {
      try {
        if (typeof localStorage === 'undefined') return
        if (value) localStorage.setItem(PROJECT_PATH_STORAGE_PREFIX + sessionId, value)
        else localStorage.removeItem(PROJECT_PATH_STORAGE_PREFIX + sessionId)
      } catch {}
    }

    const DRAFT_STORAGE_PREFIX = 'gitsnapDsh.draft.'

    function draftStorageKey(sessionId, projectPath) {
      return `${DRAFT_STORAGE_PREFIX}${sessionId}|${String(projectPath || '').toLowerCase()}`
    }

    function draftHasContent(form, naturalTouched) {
      return Boolean(
        form.version.trim() || form.title.trim() || form.body.trim()
        || form.agentPrompt.trim() || form.note.trim() || naturalTouched,
      )
    }

    function readStoredDraft(sessionId, projectPath) {
      try {
        if (typeof localStorage === 'undefined' || !sessionId || !projectPath) return null
        const raw = localStorage.getItem(draftStorageKey(sessionId, projectPath))
        if (!raw) return null
        const parsed = JSON.parse(raw)
        if (!parsed || parsed.schema !== 1 || !parsed.form || typeof parsed.form !== 'object') return null
        const form = emptyForm()
        for (const field of Object.keys(form)) {
          if (typeof parsed.form[field] === 'string') form[field] = parsed.form[field]
        }
        if (form.version) form.version = shortVersionLabel(form.version)
        const naturalTouched = parsed.naturalTouched === true
        if (!draftHasContent(form, naturalTouched)) return null
        return {
          form,
          naturalTouched,
          promptAuto: naturalTouched && typeof parsed.promptAuto === 'string' ? parsed.promptAuto : '',
        }
      } catch {
        return null
      }
    }

    function writeStoredDraft(sessionId, projectPath, form, naturalTouched, promptAuto) {
      try {
        if (typeof localStorage === 'undefined' || !sessionId || !projectPath) return
        const storedForm = { ...form }
        // The automatic natural prompt is still available from Session state;
        // only keep an explicitly edited prompt in browser storage.
        if (!naturalTouched) storedForm.naturalPrompt = ''
        localStorage.setItem(draftStorageKey(sessionId, projectPath), JSON.stringify({
          schema: 1,
          savedAt: Date.now(),
          form: storedForm,
          naturalTouched: Boolean(naturalTouched),
          promptAuto: naturalTouched ? String(promptAuto || '') : '',
        }))
      } catch {}
    }

    function clearStoredDraft(sessionId, projectPath) {
      try {
        if (typeof localStorage === 'undefined' || !sessionId || !projectPath) return
        localStorage.removeItem(draftStorageKey(sessionId, projectPath))
      } catch {}
    }

    function GitSnapView(props) {
      const t = typeof props.t === 'function' ? props.t : fallbackT
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : String(props.sessionId || '')
      const [state, setState] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState('')
      const [busy, setBusy] = useState('')
      const [form, setForm] = useState(emptyForm)
      const [editing, setEditing] = useState(null)
      const [selectedPath, setSelectedPath] = useState('')
      const [pathDraft, setPathDraft] = useState('')
      const [rootInput, setRootInput] = useState('')
      const [rootDirty, setRootDirty] = useState(false)
      const [pageNotice, setPageNotice] = useState(null)
      const [formNotice, setFormNotice] = useState(null)
      const [genNotice, setGenNotice] = useState(null)
      const [settingsNotice, setSettingsNotice] = useState(null)
      const formRef = useRef(null)
      const ui = useRef({
        state: null,
        sessionId,
        editingHash: null,
        naturalTouched: false,
        promptAuto: '',
        rootDirty: false,
        selectedPath: '',
        requestedPath: '',
        pathEditing: false,
        generationSeq: 0,
        draftProjectPath: '',
      }).current
      ui.sessionId = sessionId

      function applyStoredDraft(projectPath, latestPrompt) {
        const draft = readStoredDraft(sessionId, projectPath)
        ui.draftProjectPath = projectPath
        if (!draft) {
          ui.naturalTouched = false
          ui.promptAuto = latestPrompt || ''
          setForm({ ...emptyForm(), naturalPrompt: ui.promptAuto })
          setGenNotice(null)
          return false
        }
        ui.naturalTouched = draft.naturalTouched
        ui.promptAuto = draft.naturalTouched ? (draft.promptAuto || latestPrompt || '') : (latestPrompt || '')
        setForm({
          ...draft.form,
          naturalPrompt: draft.naturalTouched ? draft.form.naturalPrompt : (latestPrompt || ''),
        })
        const hasDraftFields = Boolean(
          draft.form.version || draft.form.title || draft.form.body
          || draft.form.agentPrompt || draft.form.note,
        )
        setGenNotice(hasDraftFields ? { kind: 'info', text: t('form.draftRestored') } : null)
        return true
      }

      async function loadState(options) {
        const opts = options || {}
        const quiet = Boolean(opts.quiet)
        const targetSession = sessionId
        const rawTarget = opts.projectPath !== undefined ? opts.projectPath : (ui.requestedPath || '')
        const target = String(rawTarget || '').trim()
        const explicitTarget = target !== ''
        if (!quiet) setBusy('state')
        try {
          const query = new URLSearchParams()
          if (targetSession) query.set('sessionId', targetSession)
          if (target) query.set('projectPath', target)
          const suffix = query.toString() ? `?${query.toString()}` : ''
          const payload = await requestJson(`/state${suffix}`, { method: 'GET', headers: ACCEPT_HEADERS })
          if (ui.sessionId !== targetSession) return
          const next = payload.state
          const previousProject = ui.state && ui.state.project ? ui.state.project : null
          const nextPath = next.selectedProjectPath || (next.project && next.project.eligible ? next.project.path : '') || ''
          const nextProject = next.project
          const projectIsClean = Boolean(
            nextPath && nextProject && nextProject.eligible && nextProject.code === 'ok' && nextProject.dirty === false,
          )
          const sameAsPrevious = Boolean(
            nextPath && previousProject && String(previousProject.path || '').toLowerCase() === nextPath.toLowerCase(),
          )
          const wasDirty = Boolean(sameAsPrevious && previousProject && previousProject.dirty)
          if (projectIsClean) clearStoredDraft(targetSession, nextPath)
          setState(next)
          ui.state = next
          setLoadError('')
          if (!ui.rootDirty) setRootInput(next.settings.projectsRoot)
          if (explicitTarget && nextPath) {
            ui.requestedPath = nextPath
            writeStoredProjectPath(targetSession, nextPath)
          }
          if (!ui.pathEditing) {
            if (nextPath) setPathDraft(nextPath)
            else if (explicitTarget) setPathDraft(target)
            else setPathDraft('')
          }
          if (nextPath !== ui.draftProjectPath || (projectIsClean && wasDirty && !ui.editingHash)) {
            ui.editingHash = null
            ui.naturalTouched = false
            ui.generationSeq += 1
            setEditing(null)
            setFormNotice(null)
            setGenNotice(null)
            setPageNotice(null)
            applyStoredDraft(nextPath, next.latestPrompt || '')
          } else if (!ui.editingHash && !ui.naturalTouched) {
            const oldAuto = ui.promptAuto
            ui.promptAuto = next.latestPrompt || ''
            setForm(prev => {
              if (!prev.naturalPrompt || prev.naturalPrompt === oldAuto) return { ...prev, naturalPrompt: ui.promptAuto }
              return prev
            })
          }
          ui.selectedPath = nextPath
          setSelectedPath(nextPath)
        } catch (error) {
          if (ui.sessionId === targetSession) setLoadError(errorText(error, t))
        } finally {
          if (!quiet && ui.sessionId === targetSession) setBusy('')
          if (ui.sessionId === targetSession) setLoading(false)
        }
      }

      async function requestGeneration(force) {
        const current = ui.state
        const project = current && current.project
        if (busy || !current || !project || !project.eligible || !project.canSnapshot || ui.editingHash) return
        const seq = ++ui.generationSeq
        setBusy('generating')
        setGenNotice(null)
        setFormNotice(null)
        try {
          const payload = await requestJson('/generate', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify({ sessionId, projectPath: project.path, force: Boolean(force) }),
          })
          if (ui.generationSeq !== seq || ui.sessionId !== sessionId) return
          const result = payload.result || {}
          if (!ui.naturalTouched && typeof result.naturalPrompt === 'string') {
            ui.promptAuto = result.naturalPrompt
            setForm(prev => ({ ...prev, naturalPrompt: result.naturalPrompt }))
          }
          if (result.needsInfo) {
            setGenNotice({ kind: 'warn', title: t('form.needsInfo'), text: result.question || '' })
            return
          }
          const metadata = result.metadata || {}
          if (ui.editingHash) return
          setForm(prev => ({
            ...prev,
            version: typeof metadata.version === 'string' ? metadata.version : prev.version,
            title: typeof metadata.title === 'string' ? metadata.title : prev.title,
            body: typeof metadata.body === 'string' ? metadata.body : prev.body,
          }))
          const modelName = result.route && result.route.model ? result.route.model : t('auto.generatedBy')
          setGenNotice({
            kind: 'info',
            text: result.cached ? t('form.generatedCached') : t('form.generated', { model: modelName }),
          })
        } catch (error) {
          if (ui.generationSeq !== seq) return
          setGenNotice({ kind: 'error', title: t('form.genFailed'), text: errorText(error, t) })
        } finally {
          if (ui.generationSeq === seq) setBusy('')
        }
      }

      useEffect(() => {
        const storedPath = readStoredProjectPath(sessionId)
        ui.sessionId = sessionId
        ui.state = null
        ui.editingHash = null
        ui.naturalTouched = false
        ui.promptAuto = ''
        ui.rootDirty = false
        ui.selectedPath = ''
        ui.requestedPath = storedPath
        ui.pathEditing = false
        ui.draftProjectPath = ''
        ui.generationSeq += 1
        setState(null)
        setSelectedPath('')
        setPathDraft(storedPath)
        setEditing(null)
        setRootInput('')
        setRootDirty(false)
        setLoading(true)
        setLoadError('')
        setBusy('')
        setPageNotice(null)
        setFormNotice(null)
        setGenNotice(null)
        setSettingsNotice(null)
        setForm(emptyForm())
        void loadState({ quiet: true })
        return () => { ui.generationSeq += 1 }
      }, [sessionId])

      useEffect(() => {
        const auto = state && state.auto
        const shouldPoll = Boolean(auto && auto.running) || Boolean(state && state.settings.autoSnapshot)
        if (!shouldPoll || busy !== '') return
        const timer = setTimeout(() => { void loadState({ quiet: true }) }, auto && auto.running ? 1500 : 5000)
        return () => clearTimeout(timer)
      }, [state && state.auto && state.auto.running, state && state.serverTime, busy, state && state.settings.autoSnapshot])

      useEffect(() => {
        if (!state || loading || editing) return
        const project = state.project
        if (!project || !project.eligible || project.code !== 'ok' || !project.dirty) return
        if (!selectedPath || String(project.path).toLowerCase() !== String(selectedPath).toLowerCase()) return
        if (String(ui.draftProjectPath).toLowerCase() !== String(project.path).toLowerCase()) return
        if (!draftHasContent(form, ui.naturalTouched)) {
          clearStoredDraft(sessionId, project.path)
          return
        }
        writeStoredDraft(sessionId, project.path, form, ui.naturalTouched, ui.promptAuto)
      }, [
        form, sessionId, selectedPath, editing, loading,
        state && state.project && state.project.path,
        state && state.project && state.project.dirty,
        state && state.project && state.project.eligible,
        state && state.project && state.project.code,
      ])

      async function handleSelectProject(nextPath) {
        if (!nextPath || busy) return
        ui.selectedPath = nextPath
        ui.requestedPath = nextPath
        ui.pathEditing = false
        ui.draftProjectPath = ''
        writeStoredProjectPath(sessionId, nextPath)
        setPathDraft(nextPath)
        ui.editingHash = null
        ui.naturalTouched = false
        ui.generationSeq += 1
        ui.promptAuto = ''
        setEditing(null)
        setSelectedPath(nextPath)
        setForm(emptyForm())
        setFormNotice(null)
        setGenNotice(null)
        setPageNotice(null)
        await loadState({ projectPath: nextPath })
      }

      function updatePathDraft(value) {
        ui.pathEditing = true
        setPathDraft(value)
      }

      async function handleLoadPath() {
        if (busy) return
        const target = pathDraft.trim()
        ui.pathEditing = false
        ui.requestedPath = target
        if (!target) writeStoredProjectPath(sessionId, '')
        if (target !== ui.selectedPath) {
          ui.editingHash = null
          ui.naturalTouched = false
          ui.draftProjectPath = ''
          ui.generationSeq += 1
          ui.promptAuto = ''
          setEditing(null)
          setForm(emptyForm())
          setFormNotice(null)
          setGenNotice(null)
          setPageNotice(null)
        }
        await loadState({ projectPath: target })
      }

      async function handleAutoDetect() {
        if (busy) return
        ui.pathEditing = false
        ui.requestedPath = ''
        writeStoredProjectPath(sessionId, '')
        ui.selectedPath = ''
        ui.editingHash = null
        ui.naturalTouched = false
        ui.draftProjectPath = ''
        ui.generationSeq += 1
        ui.promptAuto = ''
        setPathDraft('')
        setSelectedPath('')
        setEditing(null)
        setForm(emptyForm())
        setFormNotice(null)
        setGenNotice(null)
        setPageNotice(null)
        await loadState({ projectPath: '' })
      }

      function updateField(field, value) {
        setForm(prev => ({ ...prev, [field]: value }))
        if (field === 'naturalPrompt') ui.naturalTouched = true
        setFormNotice(null)
      }

      function updateRoot(value) {
        setRootInput(value)
        const dirty = value !== (state ? state.settings.projectsRoot : '')
        ui.rootDirty = dirty
        setRootDirty(dirty)
        setSettingsNotice(null)
      }

      function fillPrompt() {
        const prompt = state && typeof state.latestPrompt === 'string' ? state.latestPrompt : ''
        if (!prompt) return
        ui.naturalTouched = true
        ui.promptAuto = prompt
        setForm(prev => ({ ...prev, naturalPrompt: prompt }))
        setFormNotice(null)
      }

      function beginEdit(snapshot) {
        if (busy) return
        ui.editingHash = snapshot.hash
        ui.naturalTouched = true
        ui.generationSeq += 1
        setEditing({ hash: snapshot.hash, shortHash: snapshot.shortHash })
        setForm({
          version: snapshot.version || '',
          title: snapshot.title || '',
          body: snapshot.body || '',
          naturalPrompt: snapshot.naturalPrompt || '',
          agentPrompt: snapshot.agentPrompt || '',
          note: snapshot.note || '',
        })
        setFormNotice(null)
        setGenNotice(null)
        setPageNotice(null)
        if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
          formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }

      function cancelEdit() {
        ui.editingHash = null
        ui.generationSeq += 1
        const projectPath = state && state.project ? state.project.path : ''
        const prompt = state && typeof state.latestPrompt === 'string' ? state.latestPrompt : ''
        setEditing(null)
        setFormNotice(null)
        setGenNotice(null)
        applyStoredDraft(projectPath, prompt)
      }

      async function handleSaveRoot(event) {
        event.preventDefault()
        if (busy || !state) return
        const value = rootInput.trim()
        if (!value) {
          setSettingsNotice({ kind: 'error', title: t('settings.failed'), text: t('settings.invalidRoot') })
          return
        }
        setBusy('settings')
        setSettingsNotice(null)
        try {
          await requestJson('/settings', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify({ projectsRoot: rootInput }),
          })
          ui.rootDirty = false
          ui.requestedPath = ''
          ui.pathEditing = false
          ui.selectedPath = ''
          ui.editingHash = null
          ui.naturalTouched = false
          ui.draftProjectPath = ''
          writeStoredProjectPath(sessionId, '')
          setPathDraft('')
          setSelectedPath('')
          setEditing(null)
          setForm(emptyForm())
          setFormNotice(null)
          setGenNotice(null)
          setPageNotice(null)
          setRootDirty(false)
          await loadState({ quiet: true, projectPath: '' })
          setSettingsNotice({ kind: 'success', text: t('settings.saved') })
        } catch (error) {
          setSettingsNotice({ kind: 'error', title: t('settings.failed'), text: errorText(error, t) })
        } finally {
          setBusy('')
        }
      }

      async function toggleSetting(field, checked) {
        if (busy || !state) return
        setBusy('enabled')
        setSettingsNotice(null)
        const optimistic = { ...state, settings: { ...state.settings, [field]: checked } }
        setState(optimistic)
        ui.state = optimistic
        try {
          await requestJson('/settings', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(field === 'autoSnapshot' ? { autoSnapshot: checked, sessionId } : { [field]: checked }),
          })
          await loadState({ quiet: true })
        } catch (error) {
          setSettingsNotice({ kind: 'error', title: t('settings.failed'), text: errorText(error, t) })
          await loadState({ quiet: true })
        } finally {
          setBusy('')
        }
      }

      async function handleSaveForm(event) {
        event.preventDefault()
        if (busy || !state) return
        const isEdit = Boolean(editing)
        const project = state.project
        const autoBusy = Boolean(state.auto && state.auto.running)
        if (autoBusy) return
        const allowed = Boolean(state.settings.enabled && project && project.eligible && project.code === 'ok'
          && (isEdit ? project.canEditMetadata : project.canSnapshot))
        if (!allowed) return
        if (isEdit) {
          if (!form.title.trim()) {
            setFormNotice({ kind: 'error', title: t('notice.metadataFailed'), text: t('form.requiredEdit') })
            return
          }
        } else if (!form.version.trim() || !form.title.trim() || !form.body.trim() || !form.naturalPrompt.trim()) {
          setFormNotice({ kind: 'error', title: t('notice.snapshotFailed'), text: t('form.required') })
          return
        }
        setBusy(isEdit ? 'metadata' : 'snapshot')
        setFormNotice(null)
        const body = {
          sessionId,
          projectPath: project.path,
          version: form.version,
          title: form.title,
          body: form.body,
          naturalPrompt: form.naturalPrompt,
          agentPrompt: form.agentPrompt,
          note: form.note,
          ...(isEdit ? { hash: editing.hash } : {}),
        }
        try {
          const payload = await requestJson(isEdit ? '/metadata' : '/snapshot', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(body),
          })
          const next = payload.state
          if (next) {
            const nextPath = next.selectedProjectPath || (next.project && next.project.eligible ? next.project.path : '') || ''
            setState(next)
            ui.state = next
            ui.selectedPath = nextPath
            setSelectedPath(nextPath)
            ui.pathEditing = false
            setPathDraft(nextPath)
            if (nextPath) {
              ui.requestedPath = nextPath
              writeStoredProjectPath(sessionId, nextPath)
            }
            if (!ui.rootDirty) setRootInput(next.settings.projectsRoot)
          } else {
            await loadState({ quiet: true })
          }
          if (isEdit) {
            setGenNotice(null)
            setFormNotice({
              kind: 'success',
              title: t('notice.metadataSuccess'),
              text: t('notice.metadataSuccessText', { hash: payload.result.shortHash }),
            })
          } else {
            const prompt = next && typeof next.latestPrompt === 'string' ? next.latestPrompt : ''
            clearStoredDraft(sessionId, project.path)
            ui.editingHash = null
            ui.naturalTouched = false
            ui.promptAuto = prompt
            ui.generationSeq += 1
            ui.draftProjectPath = project.path
            setEditing(null)
            setGenNotice(null)
            setFormNotice(null)
            setForm({ ...emptyForm(), naturalPrompt: prompt })
            let text = t('notice.snapshotSuccessText', { hash: payload.result.shortHash })
            if (payload.result.appendedGitignore) text += ' ' + t('notice.gitignoreAppended')
            setPageNotice({ kind: 'success', title: t('notice.snapshotSuccess'), text })
          }
        } catch (error) {
          setFormNotice({
            kind: 'error',
            title: t(isEdit ? 'notice.metadataFailed' : 'notice.snapshotFailed'),
            text: errorText(error, t),
          })
          void loadState({ quiet: true })
        } finally {
          setBusy('')
        }
      }

      const enabled = Boolean(state && state.settings.enabled)
      const autoSnapshot = Boolean(state && state.settings.autoSnapshot)
      const project = state ? state.project : null
      const eligible = Boolean(project && project.eligible && project.code === 'ok')
      const candidates = state && Array.isArray(state.candidates) ? state.candidates : []
      const auto = state && state.auto ? state.auto : null
      const canCreate = Boolean(enabled && eligible && project.canSnapshot)
      const canEdit = Boolean(enabled && eligible && project.canEditMetadata)
      const editingNow = Boolean(editing)
      const autoBusy = Boolean(auto && auto.running)
      const generationBusy = busy === 'generating'
      const saving = busy === 'snapshot' || busy === 'metadata'
      const formDisabled = busy !== '' || autoBusy
      const showForm = Boolean(eligible && (editingNow || (project.canSnapshot && !autoBusy)))
      const latestPrompt = state && typeof state.latestPrompt === 'string' ? state.latestPrompt : ''
      const submitDisabled = formDisabled || (editingNow ? !canEdit : !canCreate)
      const formHeading = editingNow ? t('form.title.edit') : t('form.title.new')
      const formDescription = editingNow ? t('form.desc.edit') : t('form.desc.new')
      const submitLabel = editingNow ? t('form.submit.edit') : t('form.submit.new')
      const workingLabel = editingNow ? t('form.working.edit') : t('form.working.new')
      const metadataStarted = Boolean(form.version.trim() || form.title.trim() || form.body.trim())
      const generationLabel = metadataStarted ? t('form.regenerate') : t('form.generate')

      const header = h('header', { key: 'header', className: 'gsd-main-head' },
        h('div', { className: 'gsd-main-heading' },
          h('h1', { className: 'gsd-main-title' }, t('panel.title')),
          h('p', { className: 'gsd-main-subtitle' }, t('main.subtitle')),
        ),
        state
          ? h('span', { className: `gsd-state-badge ${enabled ? 'is-on' : 'is-off'}` },
              h('span', { className: 'gsd-state-dot' }),
              enabled ? t('badge.on') : t('badge.off'),
            )
          : null,
      )

      if (!state && loading) {
        return h('div', { className: 'gsd-main-page', 'data-gsd-main': '' },
          h('style', null, CSS),
          h('div', { className: 'gsd-main-inner' },
            header,
            h('section', { key: 'loading', className: 'gsd-card gsd-loading-card', role: 'status', 'aria-live': 'polite' },
              Spinner(), h('span', null, t('loading.state')),
            ),
          ),
        )
      }

      if (!state && !loading) {
        return h('div', { className: 'gsd-main-page', 'data-gsd-main': '' },
          h('style', null, CSS),
          h('div', { className: 'gsd-main-inner' },
            header,
            h('section', { key: 'load-error', className: 'gsd-card gsd-error-card', role: 'alert' },
              h('div', { className: 'gsd-notice-title' }, t('error.loadTitle')),
              h('p', { className: 'gsd-notice-text' }, loadError || t('error.loadText')),
              h('div', { className: 'gsd-error-actions' },
                h('button', {
                  type: 'button', className: 'gsd-btn gsd-btn-secondary',
                  onClick: () => { setLoading(true); setLoadError(''); void loadState() },
                }, t('action.retry')),
              ),
            ),
          ),
        )
      }

      const nodes = []
      nodes.push(header)

      if (pageNotice) nodes.push(h(Notice, { key: 'page-notice', notice: pageNotice, extraClass: 'gsd-page-notice' }))

      if (loadError) {
        nodes.push(h('div', { key: 'load-error', className: 'gsd-notice is-error', role: 'alert' },
          h('div', { className: 'gsd-notice-title' }, t('error.loadTitle')),
          h('p', { className: 'gsd-notice-text' }, loadError),
          h('div', { className: 'gsd-error-actions' },
            h('button', {
              type: 'button', className: 'gsd-btn gsd-btn-secondary gsd-btn-sm',
              disabled: busy !== '',
              onClick: () => { setLoadError(''); void loadState() },
            }, t('action.retry')),
          ),
        ))
      }

      // ---- Runtime settings ----
      nodes.push(h('section', { key: 'settings', className: 'gsd-card gsd-settings-card' },
        h('div', { className: 'gsd-card-head' },
          h('div', { className: 'gsd-card-heading' },
            h('h2', { className: 'gsd-card-title' }, t('settings.title')),
          ),
        ),
        h('div', { className: 'gsd-toggle-row' },
          h('div', { className: 'gsd-toggle-copy' },
            h('div', { className: 'gsd-toggle-label' }, t('settings.enabled')),
            h('div', { className: 'gsd-toggle-help' }, t('settings.enabledHint')),
          ),
          h('label', { className: 'gsd-switch' },
            h('input', {
              type: 'checkbox', className: 'gsd-switch-input', checked: enabled,
              disabled: busy !== '', 'aria-label': t('settings.enabled'),
              onChange: event => { void toggleSetting('enabled', event.target.checked) },
            }),
            h('span', { className: 'gsd-switch-track' }, h('span', { className: 'gsd-switch-thumb' })),
          ),
        ),
        h('div', { className: 'gsd-toggle-row is-last' },
          h('div', { className: 'gsd-toggle-copy' },
            h('div', { className: 'gsd-toggle-label' }, t('settings.auto')),
            h('div', { className: 'gsd-toggle-help' }, t('settings.autoHint')),
          ),
          h('label', { className: 'gsd-switch' },
            h('input', {
              type: 'checkbox', className: 'gsd-switch-input', checked: autoSnapshot,
              disabled: busy !== '', 'aria-label': t('settings.auto'),
              onChange: event => { void toggleSetting('autoSnapshot', event.target.checked) },
            }),
            h('span', { className: 'gsd-switch-track' }, h('span', { className: 'gsd-switch-thumb' })),
          ),
        ),
        h('p', { className: 'gsd-hint', style: { marginBottom: '12px' } }, t('settings.autoNote')),
        h('form', { className: 'gsd-root-form', onSubmit: handleSaveRoot },
          h('label', { className: 'gsd-label', htmlFor: 'gsd-projects-root' }, t('settings.root')),
          h('div', { className: 'gsd-root-row' },
            h('input', {
              id: 'gsd-projects-root', className: 'gsd-input gsd-root-input', type: 'text',
              value: rootInput, placeholder: t('settings.rootPlaceholder'), disabled: busy !== '',
              spellCheck: false, autoComplete: 'off', onChange: event => updateRoot(event.target.value),
            }),
            h('button', {
              type: 'submit', className: 'gsd-btn gsd-btn-secondary',
              disabled: busy !== '' || !rootDirty,
            }, busy === 'settings' ? t('settings.saving') : t('settings.saveRoot')),
          ),
          h('p', { className: 'gsd-hint' }, t('settings.rootHint')),
        ),
        h(Notice, { notice: settingsNotice, extraClass: 'gsd-settings-notice' }),
      ))

      // ---- Automatic snapshot status ----
      if (auto && (auto.running || (auto.results && auto.results.length))) {
        const autoRows = (auto.results || []).map((result, index) => {
          let badge = { cls: 'is-warn', label: t('auto.skipped') }
          if (result.status === 'saved') badge = { cls: 'is-saved', label: t('auto.saved') }
          else if (result.status === 'error') badge = { cls: 'is-error', label: t('auto.error') }
          else if (result.status === 'needs-info') badge = { cls: 'is-warn', label: t('auto.needsInfo') }
          const heading = result.name || t('project.title')
          const summary = result.status === 'saved'
            ? [result.version, result.title, result.shortHash].filter(Boolean).join(' · ')
            : ''
          return h('div', { className: 'gsd-auto-row', key: `${result.projectPath || 'auto'}:${index}` },
            h('span', { className: `gsd-auto-badge ${badge.cls}` }, badge.label),
            h('div', { className: 'gsd-auto-main' },
              h('div', { className: 'gsd-auto-project' }, heading),
              summary ? h('p', { className: 'gsd-auto-message' }, summary) : null,
              result.message ? h('p', { className: 'gsd-auto-message' }, result.message) : null,
              result.status === 'saved' && result.model && result.model.model
                ? h('p', { className: 'gsd-auto-message' }, `${t('auto.generatedBy')} ${result.model.model}`)
                : null,
            ),
          )
        })
        nodes.push(h('section', { key: 'auto', className: 'gsd-card gsd-auto-card' },
          h('div', { className: 'gsd-card-head' },
            h('div', { className: 'gsd-card-heading' },
              h('h2', { className: 'gsd-card-title' }, t('auto.title')),
            ),
          ),
          auto.running
            ? h('div', { className: 'gsd-auto-running', role: 'status', 'aria-live': 'polite' },
                Spinner(), h('span', null, t('auto.running')),
              )
            : null,
          autoRows.length ? h('div', { className: 'gsd-auto-list' }, autoRows) : null,
        ))
      }

      // ---- Project selection and status ----
      const selectedBy = state && state.selectedBy ? state.selectedBy : ''
      const pathEditor = state.session && candidates.length > 0
        ? h('div', { className: 'gsd-path-editor' },
            h('label', { className: 'gsd-label', htmlFor: 'gsd-project-path' }, t('project.pathLabel')),
            h('div', { className: 'gsd-path-row' },
              h('input', {
                id: 'gsd-project-path', className: 'gsd-input gsd-path-input', type: 'text',
                value: pathDraft, placeholder: t('project.pathPlaceholder'),
                disabled: busy !== '' || autoBusy, spellCheck: false, autoComplete: 'off',
                onChange: event => updatePathDraft(event.target.value),
                onKeyDown: event => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void handleLoadPath()
                  }
                },
              }),
              h('button', {
                type: 'button', className: 'gsd-btn gsd-btn-secondary',
                disabled: busy !== '' || autoBusy, onClick: () => { void handleLoadPath() },
              }, t('project.loadPath')),
              h('button', {
                type: 'button', className: 'gsd-btn gsd-btn-ghost',
                disabled: busy !== '' || autoBusy, onClick: () => { void handleAutoDetect() },
              }, t('project.autoDetect')),
            ),
            h('p', { className: 'gsd-hint' }, t('project.pathHint')),
            selectedBy && selectedBy !== 'requested'
              ? h('p', { className: 'gsd-hint gsd-path-source' }, t(`project.selectedBy.${selectedBy}`))
              : null,
          )
        : null
      const pathCandidateLabel = candidate => {
        const flags = []
        if (candidate.touched) flags.push(t('project.touched'))
        if (candidate.dirty) flags.push(t('project.dirtyBadge'))
        if (!flags.length) flags.push(t('project.cleanBadge'))
        flags.push(candidate.snapshotCount
          ? t('project.snapshotCount', { count: candidate.snapshotCount })
          : t('project.noSnapshot'))
        return `${candidate.name} — ${flags.join(' · ')}`
      }
      const selector = candidates.length
        ? h('div', { className: 'gsd-select-row' },
            h('label', { className: 'gsd-select-label', htmlFor: 'gsd-project-select' }, t('project.choose')),
            h('div', { className: 'gsd-select-wrap' },
              h('select', {
                id: 'gsd-project-select', className: 'gsd-select', value: selectedPath || '',
                disabled: busy !== '' || autoBusy, 'aria-label': t('project.choose'),
                onChange: event => { void handleSelectProject(event.target.value) },
              },
                h('option', { value: '', key: '__placeholder__', disabled: true }, t('project.choosePlaceholder')),
                candidates.map(candidate => h('option', { value: candidate.path, key: candidate.path }, pathCandidateLabel(candidate))),
              ),
            ),
            h('p', { className: 'gsd-hint gsd-select-hint' }, t('project.selectHint')),
          )
        : null
      if (!eligible) {
        const details = []
        if (state.session && state.session.cwd) {
          details.push(h('div', { className: 'gsd-fact', key: 'cwd' },
            h('dt', null, t('project.cwd')),
            h('dd', { className: 'gsd-mono' }, state.session.cwd),
          ))
        }
        details.push(h('div', { className: 'gsd-fact', key: 'root' },
          h('dt', null, t('project.root')),
          h('dd', { className: 'gsd-mono' }, state.settings.projectsRoot),
        ))
        nodes.push(h('section', { key: 'project', className: 'gsd-card gsd-project-card' },
          h('div', { className: 'gsd-card-head gsd-project-head' },
            h('div', { className: 'gsd-card-heading' },
              h('h2', { className: 'gsd-card-title' }, t('project.title')),
            ),
            h('span', { className: 'gsd-project-badge' }, t('project.notEligible')),
          ),
          pathEditor,
          selector,
          h('div', { className: 'gsd-inline-note' },
            h('strong', null, t('project.notEligible')),
            h('span', null, (project && project.message) || t('error.loadText')),
          ),
          h('dl', { className: 'gsd-facts gsd-facts-wide gsd-see-root' }, details),
        ))
      } else {
        const branchText = project.detached ? t('project.detached') : (project.branch || t('project.detached'))
        const changeText = project.dirty ? t('project.changesCount', { count: project.changeCount }) : t('project.clean')
        const badgeText = !enabled ? t('badge.off') : (project.canSnapshot ? t('project.eligible') : t('project.cannot'))
        const badgeClass = project.canSnapshot ? 'is-ready' : 'is-warn'
        const projectTags = []
        if (project.touched) projectTags.push(h('span', { className: 'gsd-tag is-touched', key: 'touched' }, t('project.touched')))
        if (project.dirty) projectTags.push(h('span', { className: 'gsd-tag is-dirty', key: 'dirty' }, t('project.dirtyBadge')))
        if (!project.dirty) projectTags.push(h('span', { className: 'gsd-tag', key: 'clean' }, t('project.cleanBadge')))
        const projectFacts = [
          h('div', { className: 'gsd-fact', key: 'path' },
            h('dt', null, t('project.path')),
            h('dd', { className: 'gsd-mono' }, project.path),
          ),
          h('div', { className: 'gsd-fact', key: 'branch' },
            h('dt', null, t('project.branch')),
            h('dd', null, branchText),
          ),
          h('div', { className: 'gsd-fact', key: 'changes' },
            h('dt', null, t('project.changes')),
            h('dd', null, changeText),
          ),
          h('div', { className: 'gsd-fact', key: 'head' },
            h('dt', null, t('project.head')),
            h('dd', { className: 'gsd-mono' }, String(project.head || '').slice(0, 10)),
          ),
        ]
        const changeRows = project.changes && project.changes.length
          ? h('div', { className: 'gsd-changes' },
              h('p', { className: 'gsd-changes-title' }, t('project.changedFiles')),
              h('ul', { className: 'gsd-change-list' },
                project.changes.map((change, index) => h('li', { className: 'gsd-change-row', key: `${change.file}:${index}` },
                  h('span', { className: 'gsd-change-badge' }, statusLabel(change.status, t)),
                  h('span', { className: 'gsd-change-file' }, change.originalFile ? `${change.originalFile} → ${change.file}` : change.file),
                )),
              ),
              project.changesTruncated
                ? h('p', { className: 'gsd-hint', style: { marginTop: '6px' } }, t('project.moreChanges', { count: project.changeCount - project.changes.length }))
                : null,
            )
          : null
        nodes.push(h('section', { key: 'project', className: 'gsd-card gsd-project-card' },
          h('div', { className: 'gsd-card-head gsd-project-head' },
            h('div', { className: 'gsd-card-heading gsd-project-heading' },
              h('h2', { className: 'gsd-card-title' }, t('project.title')),
              h('span', { className: 'gsd-project-name' }, project.name),
            ),
            h('div', { className: 'gsd-project-badges' },
              h('span', { className: `gsd-project-badge ${badgeClass}` }, badgeText),
            ),
          ),
          pathEditor,
          selector,
          h('dl', { className: 'gsd-facts' }, projectFacts),
          projectTags.length ? h('div', { className: 'gsd-tag-row' }, projectTags) : null,
          project.metadataWarning
            ? h('div', { className: 'gsd-inline-note is-danger' },
                h('strong', null, t('project.metadataWarning')),
                h('span', null, project.metadataWarning),
              )
            : null,
          changeRows,
          project.blockedReason && !project.canSnapshot
            ? h('div', { className: 'gsd-inline-note' },
                h('strong', null, t('project.blocked')),
                h('span', null, project.blockedReason),
              )
            : null,
        ))

        // ---- Create / edit form ----
        if (showForm) {
          const requiredMark = h('span', { className: 'gsd-required', 'aria-hidden': 'true' }, '*')
          const optionalMark = h('span', { className: 'gsd-optional' }, t('field.optional'))
          const blockedHint = editingNow
            ? (!canEdit ? (project.editBlockedReason || '') : '')
            : (!canCreate ? (project.blockedReason || '') : '')
          const formNode = h('section', { key: 'form', ref: formRef, className: 'gsd-card gsd-form-card' },
            h('div', { className: 'gsd-card-head gsd-form-head' },
              h('div', { className: 'gsd-card-heading' },
                h('h2', { className: 'gsd-card-title' },
                  formHeading,
                  editingNow
                    ? h('span', { className: 'gsd-edit-chip', title: editing.hash }, t('form.editingHash', { hash: editing.shortHash }))
                    : null,
                ),
                h('p', { className: 'gsd-card-sub' }, formDescription),
                !editingNow && autoSnapshot
                  ? h('p', { className: 'gsd-hint', style: { marginTop: '5px' } }, t('form.autoHint'))
                  : null,
                !editingNow
                  ? h('p', { className: 'gsd-hint', style: { marginTop: '5px' } }, t('form.draftHint'))
                  : null,
              ),
              !editingNow
                ? h('button', {
                    type: 'button',
                    id: 'gsd-generate-content',
                    className: 'gsd-btn gsd-btn-secondary gsd-generate-btn',
                    disabled: formDisabled || !canCreate,
                    title: t(metadataStarted ? 'form.regenerateTitle' : 'form.generateTitle'),
                    onClick: () => { void requestGeneration(metadataStarted) },
                  }, generationBusy ? t('form.generatingShort') : generationLabel)
                : null,
            ),
            generationBusy
              ? h('div', { className: 'gsd-notice is-info gsd-form-notice', role: 'status', 'aria-live': 'polite' },
                  h('div', { className: 'gsd-auto-running' }, Spinner(), h('span', null, t('form.generating'))),
                )
              : null,
            h('form', { className: 'gsd-form', onSubmit: handleSaveForm, noValidate: true },
              h('div', { className: 'gsd-fields' },
                h('div', { className: 'gsd-field' },
                  h('label', { className: 'gsd-label', htmlFor: 'gsd-version' }, t('field.version'), requiredMark),
                  h('input', {
                    id: 'gsd-version', className: 'gsd-input', type: 'text', value: form.version,
                    maxLength: 80, placeholder: t('field.versionPlaceholder'), disabled: formDisabled,
                    autoComplete: 'off', spellCheck: false,
                    onChange: event => updateField('version', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, t('field.versionHint')),
                ),
                h('div', { className: 'gsd-field' },
                  h('label', { className: 'gsd-label', htmlFor: 'gsd-title' }, t('field.title'), requiredMark),
                  h('input', {
                    id: 'gsd-title', className: 'gsd-input', type: 'text', value: form.title,
                    maxLength: 20, placeholder: t('field.titlePlaceholder'), disabled: formDisabled,
                    autoComplete: 'off', spellCheck: false,
                    onChange: event => updateField('title', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, t('field.titleHint')),
                ),
                h('div', { className: 'gsd-field' },
                  h('label', { className: 'gsd-label', htmlFor: 'gsd-body' }, t('field.body'), editingNow ? null : requiredMark),
                  h('textarea', {
                    id: 'gsd-body', className: 'gsd-textarea', rows: 5, value: form.body,
                    placeholder: t('field.bodyPlaceholder'), disabled: formDisabled,
                    onChange: event => updateField('body', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, t('field.bodyHint')),
                ),
                h('div', { className: 'gsd-field' },
                  h('div', { className: 'gsd-label-row' },
                    h('label', { className: 'gsd-label', htmlFor: 'gsd-natural-prompt' }, t('field.naturalPrompt'), editingNow ? null : requiredMark),
                    h('button', {
                      type: 'button', className: 'gsd-btn gsd-btn-ghost gsd-btn-xs',
                      disabled: formDisabled || !latestPrompt,
                      onClick: fillPrompt,
                    }, t('action.fillPrompt')),
                  ),
                  h('textarea', {
                    id: 'gsd-natural-prompt', className: 'gsd-textarea', rows: 6, value: form.naturalPrompt,
                    placeholder: t('field.naturalPromptPlaceholder'), disabled: formDisabled,
                    onChange: event => updateField('naturalPrompt', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, latestPrompt ? t('field.naturalPromptHint') : t('field.naturalPromptNone')),
                ),
                h('div', { className: 'gsd-field' },
                  h('label', { className: 'gsd-label', htmlFor: 'gsd-agent-prompt' }, t('field.agentPrompt'), optionalMark),
                  h('textarea', {
                    id: 'gsd-agent-prompt', className: 'gsd-textarea', rows: 3, value: form.agentPrompt,
                    placeholder: t('field.agentPromptPlaceholder'), disabled: formDisabled,
                    onChange: event => updateField('agentPrompt', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, t('field.agentPromptHint')),
                ),
                h('div', { className: 'gsd-field' },
                  h('label', { className: 'gsd-label', htmlFor: 'gsd-note' }, t('field.note'), optionalMark),
                  h('textarea', {
                    id: 'gsd-note', className: 'gsd-textarea', rows: 3, value: form.note,
                    placeholder: t('field.notePlaceholder'), disabled: formDisabled,
                    onChange: event => updateField('note', event.target.value),
                  }),
                  h('p', { className: 'gsd-hint' }, t('field.noteHint')),
                ),
              ),
              h(Notice, { notice: genNotice, extraClass: 'gsd-form-notice' }),
              h(Notice, { notice: formNotice, extraClass: 'gsd-form-notice' }),
              blockedHint ? h('p', { className: 'gsd-form-hint' }, blockedHint) : null,
              h('div', { className: 'gsd-form-actions' },
                editingNow
                  ? h('button', {
                      type: 'button', className: 'gsd-btn gsd-btn-secondary', disabled: busy !== '', onClick: cancelEdit,
                    }, t('form.cancelEdit'))
                  : h('button', {
                      type: 'button', className: 'gsd-btn gsd-btn-secondary', disabled: busy !== '',
                      onClick: () => { void loadState() },
                    }, busy === 'state' ? t('action.refreshing') : t('action.refresh')),
                h('button', { type: 'submit', className: 'gsd-btn gsd-btn-primary', disabled: submitDisabled },
                  saving ? Spinner() : null,
                  h('span', null, saving ? workingLabel : submitLabel),
                ),
              ),
            ),
          )
          nodes.push(formNode)
        }

        // ---- Recent snapshots ----
        const snapshots = project.snapshots || []
        const snapshotRows = snapshots.length
          ? h('ul', { className: 'gsd-snapshot-list' },
              snapshots.map(snapshot => {
                const isEditing = Boolean(editing && editing.hash === snapshot.hash)
                const editDisabled = busy !== '' || autoBusy || !canEdit
                const sourceLabel = snapshot.hasOverlay ? t('recent.meta.json') : t('recent.meta.git')
                return h('li', { className: `gsd-snapshot-row${isEditing ? ' is-editing' : ''}`, key: snapshot.hash },
                  h('div', { className: 'gsd-snapshot-main' },
                    h('div', { className: 'gsd-snapshot-title-line' },
                      snapshot.version ? h('span', { className: 'gsd-version-chip' }, snapshot.version) : null,
                      h('span', { className: 'gsd-snapshot-title' }, snapshot.title || t('recent.untitled')),
                    ),
                    h('div', { className: 'gsd-snapshot-meta' },
                      h('span', null, formatDate(snapshot.date, t)),
                      h('span', { className: 'gsd-meta-sep', 'aria-hidden': 'true' }, '·'),
                      h('span', { className: 'gsd-mono', title: snapshot.hash }, snapshot.shortHash),
                      h('span', { className: 'gsd-meta-sep', 'aria-hidden': 'true' }, '·'),
                      h('span', {
                        className: `gsd-source-badge ${snapshot.hasOverlay ? 'is-json' : ''}`,
                        title: sourceLabel,
                      }, snapshot.hasOverlay ? t('recent.meta.jsonShort') : t('recent.meta.gitShort')),
                    ),
                  ),
                  h('button', {
                    type: 'button', className: 'gsd-btn gsd-btn-secondary gsd-btn-sm',
                    disabled: editDisabled, title: editDisabled ? t('recent.editDisabled') : t('recent.edit'),
                    onClick: () => beginEdit(snapshot),
                  }, isEditing ? t('recent.editing') : t('recent.edit')),
                )
              }),
            )
          : h('div', { className: 'gsd-empty' }, t('recent.empty'))
        nodes.push(h('section', { key: 'recent', className: 'gsd-card gsd-recent-card' },
          h('div', { className: 'gsd-card-head gsd-recent-head' },
            h('div', { className: 'gsd-card-heading' },
              h('h2', { className: 'gsd-card-title' }, t('recent.title')),
            ),
            h('span', { className: 'gsd-card-sub' }, t('recent.count', { count: project.totalSnapshotCount || snapshots.length })),
          ),
          snapshotRows,
          h('p', { className: 'gsd-hint gsd-recent-note' }, t('recent.note')),
        ))
      }

      nodes.push(h('p', { key: 'footer', className: 'gsd-footer-note' }, t('footer.note')))

      return h('div', {
        className: 'gsd-main-page',
        'data-gsd-main': '',
        'data-gsd-enabled': enabled ? '1' : '0',
        'data-gsd-auto': autoSnapshot ? '1' : '0',
        'data-gsd-eligible': eligible ? '1' : '0',
        'aria-busy': busy !== '' || loading ? 'true' : 'false',
      },
        h('style', null, CSS),
        h('div', { className: 'gsd-main-inner' }, nodes),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-gitsnap: dictionaries')
        ctx.effect(() => ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'gitsnap',
          order: 40,
          label: () => ctx.locale.bind(NS)('panel.tab'),
          locale: NS,
        }, GitSnapView)), 'dsh-gitsnap: conversation view')
      },
    }
  },
})
