import test from 'node:test'
import assert from 'node:assert/strict'
import {
  METADATA_SYSTEM_PROMPT,
  GENERATED_TITLE_MAX_LENGTH,
  RELEASE_NOTE_ITEM_MAX_LENGTH,
  STYLE_RELEASE_NOTE_MAX_ITEMS,
  buildMetadataPrompt,
  countReleaseNoteItemsInCategory,
  findChangeOverSplitPairs,
  findFeatureOverSplitPairs,
  findOverlongReleaseNoteItems,
  generateMetadataWithLlm,
  normalizeGeneratedTitle,
  normalizeReleaseNoteNumbering,
  parseGeneratedMetadata,
  resolveMetadataRoute,
} from '../lib/metadata-ai.js'
import { computeVersionHints } from '../lib/gitsnap-format.js'

const hints = computeVersionHints(['v1.9.0'])
const allowedVersions = [hints.patch, hints.minor, hints.major]

test('the full user rules are embedded in the model system prompt', () => {
  const required = [
    '这是给未来的我快速回顾版本内容用的：关键改动不能丢，细枝末节不要写',
    '一条只写一个实际改动，写结果不写实现',
    '要保留用户能直接感知的关键字段、名称、入口、分类、口径、排序、分页、按钮或交互结果，例如“归属机构改查勘员/定损员机构”不能丢；但每条最多 25 个字',
    '归属机构改查勘员/定损员机构',
    '不得编造，以实际改动、我给的条目或 git diff/log 为准；信息不足先问我',
    '交付只更新不带数据版时写“chore: 仅更新不带数据版本”',
    '每个分类都独立从 1. 开始连续编号，换到下一个分类时重新从 1. 开始',
    '禁止用“- ”“* ”等无序符号',
    'feat:\n1. 第一条新功能\n2. 第二条新功能\n\nfix:\n1. 第一条修复\n2. 第二条修复',
    '各计数器互不进位',
    '第一位：交互逻辑变更、全新框架等不兼容改动 → 升第一位',
    '第二位：新功能（以前做不到、现在能做到）→ 升第二位',
    '第三位：其余一切——修复、样式、文档、杂务、重构 → 升第三位',
    '一轮混合改动取最高档；一次交付一个新号，永不重号',
    '第三位为 0 时不显示、不写出来（v3.2.0 写成 v3.2，v4.0.0 写成 v4.0；v3.2 与 v3.2.0 是同一版本）',
    '1.9 之后是 1.10，不是 2.0',
    '仓库内 v1.0 基线含本地修复不单独占号，以用户修正为准',
    '恶性 bug 动第二位',
    '标题正文最多 20 个字（标点、数字、字母也计入），越短越好，绝不能超过 20 个字',
    '把冒号及它前面的全部内容删掉，只保留冒号后的标题正文',
    '不要项目名、模块名或版本号',
    'nextVersionCandidates',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing rule: ${phrase}`)
  assert.ok(METADATA_SYSTEM_PROMPT.includes('不得编造'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('后接“- 条目”'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('也可以直接分条'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('最多 200 字'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('第三位为 0 可省略'))
  assert.equal(GENERATED_TITLE_MAX_LENGTH, 20)
})

test('release-note rules count user-visible bugs, not diff hunks or implementation steps', () => {
  const required = [
    '这里“一条”的单位是用户能感知到的独立问题或功能，不是代码改动点、diff 片段、文件、函数、提交或修复步骤',
    '同一个 bug 的根因、修复、历史数据兼容、兜底、只读保留、导出保护、缓存或刷新恢复等，即使分布在多个代码块，也都只是这一个 bug 的配套实现，只能合并成一条',
    '本轮只有一个 bug 时，fix: 下只能有 1. 一条，不能出现 2.、3.、4.',
    '不要把“主问题、保留历史选择、导出保留规则、刷新恢复”这类同一 bug 的不同实现侧面拆成多条',
    'fix:\n1. 修复审批端打开询价助手时需要重新选择业务板块的问题\n只有互不相关的用户可见问题/功能才分别编号',
    'body 的条目数等于用户能感知的独立问题/功能数，不等于 changedFiles、diff hunk、函数、提交或修复步骤的数量',
    '本轮只有一个 bug 时，fix: 下只能写 1. 一条',
    '不要为了“写完整”添加条目',
    '如果只是同一个 bug 的配套实现、兼容或保护，就合并回主条目并重新编号；一个 bug 最终只能留一条',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing grouping rule: ${phrase}`)
})

test('release notes are summarized from the complete diff since the previous snapshot, never from the last message', () => {
  const required = [
    '唯一事实来源是 gitDiff、changedFiles、untrackedFiles',
    '输入不会提供某一条用户消息作为总结依据，禁止猜测或复述用户最近说过什么',
    '自然需求提示语可能来自一轮沟通，不能代表多轮改动，不能作为发布说明的提纲、标题或增删条目的依据',
    '一次改动可能跨越很多轮沟通',
    '都必须覆盖整个 diff 中所有独立的用户可见改动；反过来，也不得把不在 diff 里的需求、承诺或标题写进结果',
    '用户消息不是证据来源',
    '先从整个实际 diff 找出全部用户可见改动',
    '必须从上一版快照到当前工作区的完整实际差异来总结，不能根据某一条用户消息作答',
    'gitDiff、changedFiles、untrackedFiles 包含从上一版快照以来的全部实际改动；漏掉 diff 中任何独立的用户可见改动都是错误的',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing actual-diff rule: ${phrase}`)
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('先按用户消息识别用户遇到的问题'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('根据真实改动证据和用户消息，生成'))
  assert.ok(!METADATA_SYSTEM_PROMPT.includes('recentSnapshots 和用户消息'))
})

test('every generated release-note item is a short recall clue capped at 25 characters', () => {
  const required = [
    '每条编号后的正文必须控制在 25 个字以内（标点、数字、字母都计入，不含“1. ”编号标记），越短越好；这是硬上限，超过 25 个字一律无效',
    '发布说明是给未来的我回溯“可能有哪些改动”的线索，不是完整说明书',
    '用“动作 + 对象 + 核心结果”写',
    '每条编号正文最多 25 个字（含标点、数字、字母，不含“1. ”编号标记），必须逐条数过字数再输出',
    '超过 25 个字必须压缩改写，不能截断半句话',
    '只要保留用户回溯改动所需的关键线索，不要展开完整字段清单、完整规则、实现过程或全部举例',
    '但每条最多 25 个字，写不下时只保留最能说明改动的核心结果和 1–2 个关键术语，其余细节舍弃，不得超字数',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing item-length rule: ${phrase}`)
  assert.equal(RELEASE_NOTE_ITEM_MAX_LENGTH, 25)
})

test('style release notes group frontend polish by visual theme instead of listing each tweak', () => {
  const required = [
    'style: 这类纯样式、观感优化按“界面区域 + 体验目标”归并成主题',
    '通常归并为 3–4 条',
    '表格排版（字号放大、留白列宽重调、排序按钮对齐）合成一条',
    '筛选改横滑与弹窗放大合成一条',
    '取值或排序展示合成一条',
    '视觉降噪（去正常徽标、弱化零值行、删说明文案）合成一条',
    '纯样式/观感优化的“一条”是一个用户能感受到的视觉或体验主题，不是一条 CSS 属性或一个微调点',
    'style: 下最多 4 条，通常就是这 4 个主题中有几个写几个',
    '再自检 style:：同一视觉/体验主题的多个前端微调是否被拆成多条',
    '最终 style: 条数不超过 4',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing style-grouping rule: ${phrase}`)
  assert.equal(STYLE_RELEASE_NOTE_MAX_ITEMS, 4)
})

test('a feature and its effects, shared state and persistence count as one release-note item', () => {
  const required = [
    '同一个新功能也只有一个条目：它的入口/开关、档位/选项、选中后重算或展示的结果、在多个页面共用、刷新或重开后的保持，都只是这一个功能的侧面',
    '“维度看板与弹窗新增倍数口径三档切换”“剔除全司整体/使用性质加权后重算预期倍数”“看板与弹窗共用口径状态并持久保持”是同一个功能的入口、口径效果与配套状态，只能合并成 feat: 下的 1. 一条，不能分别写成 1.、2.、3. 三条',
    '把同一功能的入口和口径效果、共用状态分列成多条，不算多了一个独立功能',
    'feat: 同理只按独立新功能计数：一个开关或口径切换的档位、选中后重算的数值、是否在别处共用、是否刷新保持，都是这同一个功能，只能写一条',
    'feat: 也按一个完整新功能计数：同一个入口/开关的档位、选中后重算的结果、跨页共用与刷新保持都是同一功能的侧面，只能写一条',
    '“看板与弹窗新增倍数口径三档切换”和“剔除全司整体/使用性质加权后重算预期倍数”不是两个功能，后者只是前者选中某档后的口径效果，不能再单独编号',
    '不要拆成“入口切换 / 数值重算 / 状态保持”多条',
    '对 feat: 也逐条自检：这一条是不是另一条所写功能的档位效果、共用行为或持久化配套？若是，合并回该功能并重新编号；一个独立新功能最终只留一条',
  ]
  for (const phrase of required) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing feature-grouping rule: ${phrase}`)
})

test('the feature over-split guard flags an entry plus its recalculation and allows independent features', () => {
  const splitBody = 'feat:\n1. 看板与弹窗新增倍数口径三档切换\n2. 剔除全司整体或使用性质加权后重算倍数'
  const pairs = findFeatureOverSplitPairs(splitBody)
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].first.number, 1)
  assert.equal(pairs[0].second.number, 2)
  assert.ok(pairs[0].shared.includes('倍数'))
  assert.deepEqual(findFeatureOverSplitPairs('feat:\n1. 新增客户导出\n2. 新增权限审批\n3. 修复列表分页错位'), [])
  assert.deepEqual(findFeatureOverSplitPairs('fix:\n1. 新增导出后重算合计\n2. 新增导出入口'), [])
  assert.deepEqual(findFeatureOverSplitPairs('feat:\n1. 看板与弹窗新增倍数口径三档切换'), [])

  const parsed = () => parseGeneratedMetadata(JSON.stringify({
    version: 'v1.9.1',
    title: '看板弹窗倍数口径三档切换',
    body: splitBody,
  }), { allowedVersions })
  assert.throws(parsed, error => error.message.includes('疑似把同一个新功能拆成多条 feat')
    && error.message.includes('第 1 条')
    && error.message.includes('重算倍数'))
  const merged = 'feat:\n1. 看板弹窗新增倍数口径三档切换并重算倍数'
  assert.equal(parseGeneratedMetadata(JSON.stringify({ version: 'v1.9.1', title: '看板弹窗倍数口径三档切换', body: merged }), { allowedVersions }).metadata.body, merged)
})

test('change items about the same object are one content optimization', () => {
  const splitBody = 'change:\n1. 晨报仅展示至少有一条线索的重点/观察\n2. 晨报预期次数最多显示两位小数'
  const pairs = findChangeOverSplitPairs(splitBody)
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].first.number, 1)
  assert.equal(pairs[0].second.number, 2)
  assert.deepEqual(pairs[0].shared, ['晨报'])
  assert.deepEqual(findChangeOverSplitPairs('change:\n1. 新增客户导出\n2. 新增权限审批'), [])
  assert.deepEqual(findChangeOverSplitPairs('change:\n1. 批次验证改按实收月锚定\n2. 协议前缀改为车队/T码/E码'), [])
  assert.deepEqual(findChangeOverSplitPairs('feat:\n1. 晨报仅展示有线索的重点观察\n2. 晨报预期最多两位小数'), [])
  // Shared action words, generic phrases, word roots and years are not a shared optimization object.
  for (const falsePair of [
    '1. 隐藏没有数据的图表\n2. 隐藏空的分组标题',
    '1. 限制导出文件大小\n2. 限制附件上传数量',
    '1. 只展示有线索的重点\n2. 只展示启用中的账号',
    '1. 不再展示零值行\n2. 不再展示空分组',
    '1. 订单列表新增状态筛选\n2. 订单详情增强金额展示',
    '1. 2026年1月报表导出修正\n2. 2026年2月报表排序调整',
    '1. 批量更新保单状态\n2. 批量更新客户标签',
    '1. 手动删除重复行\n2. 手动删除空分组',
    '1. 一键删除已读通知\n2. 一键删除历史消息',
    '1. 首次展示引导提示\n2. 首次展示隐私弹窗',
    '1. 页面上展示版本号\n2. 页面上展示更新时间',
  ]) assert.deepEqual(findChangeOverSplitPairs(`change:\n${falsePair}`), [], `unexpected same-object hit: ${falsePair}`)
  const leadingAction = findChangeOverSplitPairs('change:\n1. 限制晨报预期次数为两位小数\n2. 晨报仅展示有线索重点观察')
  assert.equal(leadingAction.length, 1)
  assert.deepEqual(leadingAction[0].shared, ['晨报'])
  for (const [first, second] of [
    ['晨报仅展示有线索重点观察', '晨报小数位数最多显示两位小数'],
    ['晨报仅展示有线索重点观察', '晨报金额最多显示两位小数'],
    ['优化了晨报展示范围', '调整晨报小数精度'],
  ]) {
    const hit = findChangeOverSplitPairs(`change:\n1. ${first}\n2. ${second}`)
    assert.equal(hit.length, 1, `expected same-object hit: ${first} / ${second}`)
    assert.deepEqual(hit[0].shared, ['晨报'])
  }

  const merged = 'change:\n1. 晨报仅展示有线索重点观察，预期最多两位小数'
  assert.ok(Array.from(merged.split('\n')[1].slice(3)).length <= 25)
  const parsed = () => parseGeneratedMetadata(JSON.stringify({ version: 'v1.9.1', title: '晨报内容优化', body: splitBody }), { allowedVersions })
  assert.throws(parsed, error => error.message.includes('疑似把同一个优化对象的多个微调拆成多条 change')
    && error.message.includes('第 1 条')
    && error.message.includes('第 2 条')
    && error.message.includes('晨报'))
  assert.equal(parseGeneratedMetadata(JSON.stringify({ version: 'v1.9.1', title: '晨报内容优化', body: merged }), { allowedVersions }).metadata.body, merged)

  const bothSplit = `feat:\n1. 看板与弹窗新增倍数口径三档切换\n2. 剔除全司整体或使用性质加权后重算倍数\n\n${splitBody}`
  assert.throws(() => parseGeneratedMetadata(JSON.stringify({ version: 'v1.9.1', title: '晨报内容优化', body: bothSplit }), { allowedVersions }),
    error => error.message.includes('疑似把同一个新功能拆成多条 feat') && error.message.includes('疑似把同一个优化对象的多个微调拆成多条 change'))

  for (const phrase of [
    'change: 类优化也按“同一个优化对象 / 内容主题”归并',
    '“晨报仅展示至少有一条线索的重点/观察”和“晨报预期次数最多显示两位小数”都是晨报内容优化，只能合并成 1. 一条',
    'change: 同理按优化对象/主题计数',
    'change: 也按同一个优化对象/内容主题计数',
    '对 change: 也逐条自检',
  ]) assert.ok(METADATA_SYSTEM_PROMPT.includes(phrase), `missing change-grouping rule: ${phrase}`)
})

test('the model payload carries the previous-snapshot-to-worktree diff and excludes the last chat message', () => {
  const baseCommit = 'a'.repeat(40)
  const misleadingLastMessage = '请只按我最后这句话写：把按钮改成红色。'
  const prompt = buildMetadataPrompt({
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '分支1',
    head: baseCommit,
    versionHints: hints,
    snapshots: [
      { hash: baseCommit, version: 'v1.9.0', title: '旧功能', date: '2026-12-20T10:00:00+08:00' },
      { version: 'v1.8.0', title: '更旧功能', date: '2026-12-19T10:00:00+08:00' },
    ],
    evidence: {
      dirty: true,
      baseCommit,
      changes: [{ status: 'M', file: 'src/app.js' }, { status: '??', file: 'notes.md' }],
      changeCount: 2,
      changedFilesTruncated: false,
      diff: 'diff --git a/src/app.js b/src/app.js\n+const fixed = true',
      diffTruncated: false,
      untrackedFiles: [{ path: 'notes.md', bytes: 20, text: '新功能说明' }],
      untrackedFileCount: 1,
      untrackedFilesTruncated: false,
    },
    userPrompt: misleadingLastMessage,
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(prompt.system, METADATA_SYSTEM_PROMPT)
  assert.deepEqual(prompt.payload.nextVersionCandidates, {
    patch: 'v1.9.1', minor: 'v1.10', major: 'v2.0',
  })
  assert.equal(prompt.payload.highestExistingVersion, 'v1.9')
  assert.match(prompt.payload.gitDiff, /const fixed = true/)
  assert.equal(prompt.payload.untrackedFiles[0].text, '新功能说明')
  assert.equal(prompt.payload.summarySource, 'actual-diff-only')
  assert.deepEqual(prompt.payload.comparisonBase, {
    kind: 'previousSnapshot',
    commit: baseCommit,
    version: 'v1.9',
    title: '旧功能',
    scope: 'gitDiff、changedFiles、untrackedFiles 是该基线到当前工作区的完整差异（含已暂存、未暂存和未跟踪文件）',
  })
  assert.equal(prompt.payload.recentSnapshots[0].hash, baseCommit)
  assert.equal(prompt.payload.recentSnapshots[0].version, 'v1.9')
  assert.ok(prompt.payload.existingVersions.includes('v1.9'))
  assert.ok(!prompt.payload.existingVersions.includes('v1.9.0'))
  assert.equal(Object.prototype.hasOwnProperty.call(prompt.payload, 'userMessages'), false)
  assert.ok(!JSON.stringify(prompt.payload).includes(misleadingLastMessage))
  assert.ok(!prompt.user.includes(misleadingLastMessage))
  assert.match(prompt.user, /上一版快照提交（comparisonBase）到当前工作区的真实差异证据/)
  assert.ok(!prompt.user.includes('把以下规则替换'))
})

test('generated titles drop the prefix through the colon and stay within 20 characters', () => {
  assert.equal(
    normalizeGeneratedTitle('理赔脉搏 V2：新增实收维度体检与批次验证'),
    '新增实收维度体检与批次验证',
  )
  assert.equal(normalizeGeneratedTitle('理赔脉搏：通知设置：新增 Webhook 配置'), '通知设置：新增 Webhook 配置')
  assert.equal(normalizeGeneratedTitle('理赔脉搏 V2: 新增实收维度体检'), '新增实收维度体检')
  assert.equal(normalizeGeneratedTitle(` ${'改'.repeat(20)} `), '改'.repeat(20))
  assert.equal(normalizeGeneratedTitle('改'.repeat(21)), null)
  assert.equal(normalizeGeneratedTitle('理赔脉搏 V2：'), null)
  assert.equal(normalizeGeneratedTitle('v2.0.0 新增实收维度体检'), null)
  assert.equal(normalizeGeneratedTitle('V2 新增实收维度体检'), null)
})

test('parseGeneratedMetadata applies the short title cleanup before returning metadata', () => {
  const parsed = parseGeneratedMetadata(
    '{"version":"v2.0.0","title":"理赔脉搏 V2：新增实收维度体检与批次验证","body":"feat:\\n1. 新增实收维度体检与批次验证"}',
    { allowedVersions: allowedVersions, existingVersions: [] },
  )
  assert.equal(parsed.metadata.title, '新增实收维度体检与批次验证')
  assert.throws(
    () => parseGeneratedMetadata(
      JSON.stringify({ version: 'v2.0.0', title: `理赔脉搏 V2：${'改'.repeat(21)}`, body: 'feat:\n1. 新增实收维度体检' }),
      { allowedVersions, existingVersions: [] },
    ),
    /标题不符合要求.*1–20 个字/,
  )
})

test('generated versions omit a zero third counter and treat padded aliases as the same version', () => {
  const shortHints = computeVersionHints(['v3.2.0'])
  assert.deepEqual(shortHints, {
    base: 'v3.2', patch: 'v3.2.1', minor: 'v3.3', major: 'v4.0',
  })
  const allowed = [shortHints.patch, shortHints.minor, shortHints.major]
  const raw = version => JSON.stringify({ version, title: '修复导出列错位', body: 'fix:\n1. 修复导出列错位' })
  assert.equal(parseGeneratedMetadata(raw('v3.3.0'), { allowedVersions: allowed, existingVersions: ['v3.2.0'] }).metadata.version, 'v3.3')
  assert.equal(parseGeneratedMetadata(raw('v4.0.0'), { allowedVersions: allowed, existingVersions: ['v3.2.0'] }).metadata.version, 'v4.0')
  assert.equal(parseGeneratedMetadata(raw('v3.2.1'), { allowedVersions: allowed, existingVersions: ['v3.2.0'] }).metadata.version, 'v3.2.1')
  assert.throws(() => parseGeneratedMetadata(raw('v3.3'), { allowedVersions: allowed, existingVersions: ['v3.3.0'] }), /不能复用/)
  assert.throws(() => parseGeneratedMetadata(raw('v3.3.0'), { allowedVersions: allowed, existingVersions: ['v3.3'] }), /不能复用/)
  assert.match(METADATA_SYSTEM_PROMPT, /v3\.2\.0 写成 v3\.2/)
})

test('parse generated metadata accepts a fenced JSON object and returns clean fields', () => {
  const parsed = parseGeneratedMetadata(
    '```json\n{"version":"v1.10.0","title":"新增导出按钮","body":"feat:\\n1. 新增导出按钮\\n2. 支持导出历史\\n\\nfix:\\n1. 修复导出列错位\\n2. 修复按钮错位"}\n```',
    { allowedVersions, existingVersions: ['v1.9.0'] },
  )
  assert.equal(parsed.needsInfo, false)
  assert.deepEqual(parsed.metadata, {
    version: 'v1.10',
    title: '新增导出按钮',
    body: 'feat:\n1. 新增导出按钮\n2. 支持导出历史\n\nfix:\n1. 修复导出列错位\n2. 修复按钮错位',
  })
})

test('generated release notes give every category its own numbering from 1', () => {
  assert.equal(
    normalizeReleaseNoteNumbering('feat:\n- 新增导出按钮\n- 支持导出历史\n\nfix:  \n- 修复导出列错位\n- 修复按钮错位'),
    'feat:\n1. 新增导出按钮\n2. 支持导出历史\n\nfix:\n1. 修复导出列错位\n2. 修复按钮错位',
  )
  assert.equal(
    normalizeReleaseNoteNumbering('feat:\n7. 第一条\n9. 第二条\nfix：\n3. 第一条修复'),
    'feat:\n1. 第一条\n2. 第二条\n\nfix:\n1. 第一条修复',
  )
  assert.equal(
    normalizeReleaseNoteNumbering('1. 没有分类的新功能\n2. 另一条新功能'),
    '1. 没有分类的新功能\n2. 另一条新功能',
  )
  assert.equal(normalizeReleaseNoteNumbering('chore: 仅更新不带数据版本'), 'chore: 仅更新不带数据版本')
})

test('unstructured generated release notes are rejected instead of shown without numbering', () => {
  assert.throws(
    () => parseGeneratedMetadata(
      '{"version":"v1.10.0","title":"新增导出按钮","body":"新增导出按钮并修复列错位。"}',
      { allowedVersions, existingVersions: [] },
    ),
    /未按要求按分类使用独立编号/,
  )
  assert.equal(normalizeReleaseNoteNumbering('feat:\nfix:\n1. 只有条目没有内容分类'), null)
})

test('generated items over 25 characters are rejected without truncation and exact-boundary items pass', () => {
  const title = '修复导出列错位'
  const parseBody = body => parseGeneratedMetadata(
    JSON.stringify({ version: 'v1.10.0', title, body }),
    { allowedVersions, existingVersions: [] },
  )
  const exact25 = '改'.repeat(25)
  const parsed = parseBody(`fix:\n1. ${exact25}`)
  assert.equal(parsed.metadata.body, `fix:\n1. ${exact25}`)
  assert.equal(Array.from(parsed.metadata.body.split('\n')[1].slice(3)).length, 25, 'the number marker is not counted')

  const withPunctuation = `${'a'.repeat(24)}！`
  assert.equal(Array.from(withPunctuation).length, 25)
  assert.equal(parseBody(`feat:\n1. ${withPunctuation}`).metadata.body, `feat:\n1. ${withPunctuation}`)

  const tooLong = `${'改'.repeat(26)}`
  assert.throws(
    () => parseBody(`fix:\n1. ${tooLong}`),
    error => error.message.includes('超过每条正文最多 25 个字') && error.message.includes('共 26 字') && error.message.includes(exact25.slice(0, 25)),
  )
  assert.equal(parseBody('fix:\n1. 短句正常\n2. 这也正常').metadata.body, 'fix:\n1. 短句正常\n2. 这也正常')
  assert.throws(
    () => parseBody(`fix:\n1. ${tooLong}\n2. ${tooLong}`),
    /有 2 条超过每条正文最多 25 个字/,
  )
  assert.deepEqual(findOverlongReleaseNoteItems(`fix:\n1. ${exact25}\n2. ${tooLong}`).map(item => ({
    number: item.number, length: item.length, text: item.text,
  })), [{ number: 2, length: 26, text: tooLong }])
  assert.equal(parseBody('chore: 仅更新不带数据版本').metadata.body, 'chore: 仅更新不带数据版本')
})

test('style items are grouped into at most four themes; the scheme-B four-item body passes and over-splitting is rejected', () => {
  const parseBody = body => parseGeneratedMetadata(
    JSON.stringify({ version: 'v1.10.0', title: '修复导出列错位', body }),
    { allowedVersions, existingVersions: [] },
  )
  const schemeB = [
    '看板与弹窗表格字号放大，重调留白列宽，排序对齐',
    '筛选改单行横滑并放大弹窗',
    '取值按当前窗口保费降序展示',
    '去掉正常徽标与说明文案，弱化零值行',
  ]
  const balanced = `style:\n${schemeB.map((item, index) => `${index + 1}. ${item}`).join('\n')}`
  assert.equal(parseBody(balanced).metadata.body, balanced)
  assert.deepEqual(schemeB.map(item => Array.from(item).length), [23, 12, 13, 17])
  assert.equal(countReleaseNoteItemsInCategory(balanced, 'style'), 4)

  const overSplit = [
    '看板与弹窗表格字号统一放大',
    '留白对称、列宽与排序按钮对齐优化',
    '筛选改单行横滑并放大弹窗',
    '取值按当前窗口保费降序展示',
    '去掉正常徽标和说明文案，弱化零值行',
  ]
  const sevenStyleItems = `style:\n${overSplit.map((item, index) => `${index + 1}. ${item}`).join('\n')}\n\nstyle:\n6. 排序按钮对齐表头\n7. 删除看板说明文案`
  assert.throws(
    () => parseBody(sevenStyleItems),
    error => error.message.includes('style: 有 7 条') && error.message.includes('上限 4 条') && error.message.includes('表格排版'),
  )
  assert.equal(countReleaseNoteItemsInCategory('feat:\n1. 新增导出\n\nstyle:\n1. 字号放大\n2. 筛选横滑\n\nfix:\n1. 修复错位', 'style'), 2)
  assert.equal(countReleaseNoteItemsInCategory('style:\n1. 字号放大\n2. 筛选横滑\n\nfix:\n1. 修复错位', 'Style'), 2)
  assert.equal(countReleaseNoteItemsInCategory(balanced, 'feat'), 0)
})

test('needsInfo is a valid outcome and never yields a snapshot', () => {
  const parsed = parseGeneratedMetadata(
    '{"needsInfo":true,"question":"这次改动同时包含不兼容调整，请确认升第一位还是第二位？"}',
    { allowedVersions, existingVersions: [] },
  )
  assert.equal(parsed.needsInfo, true)
  assert.match(parsed.question, /不兼容调整/)
})

test('code rejects model versions that break the rules', () => {
  assert.throws(
    () => parseGeneratedMetadata('{"version":"v1.8.0","title":"标题","body":"fix:\\n1. 修复"}', { allowedVersions, existingVersions: [] }),
    /不在本轮允许的下一版本/,
  )
  assert.throws(
    () => parseGeneratedMetadata('{"version":"v1.10.0","title":"标题","body":"fix:\\n1. 修复"}', { allowedVersions, existingVersions: ['v1.10.0'] }),
    /不能复用/,
  )
  assert.throws(
    () => parseGeneratedMetadata('{"version":"1.10.0","title":"标题","body":"fix:\\n1. 修复"}', { allowedVersions, existingVersions: [] }),
    /版本号需以 v 开头/,
  )
  assert.throws(
    () => parseGeneratedMetadata('{"version":"v1.10.0","title":"标题"}', { allowedVersions, existingVersions: [] }),
    /缺少 version、title 或 body/,
  )
  assert.throws(
    () => parseGeneratedMetadata('not json', { allowedVersions, existingVersions: [] }),
    /没有返回 JSON 对象/,
  )
})

test('model route prefers the conversation request header and falls back to the default', () => {
  const ctx = {
    get(name) {
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'deepseek-account', model: 'deepseek-flash' }) }
      return undefined
    },
  }
  assert.deepEqual(resolveMetadataRoute(ctx, { requestHeader: () => ({ config: { provider: 'custom', model: 'model-x' } }) }), {
    provider: 'custom', model: 'model-x',
  })
  assert.deepEqual(resolveMetadataRoute(ctx, { requestHeader: () => undefined }), {
    provider: 'deepseek-account', model: 'deepseek-flash',
  })
})

function fakeContext(scripts) {
  const calls = []
  const ctx = {
    get(name) {
      if (name === 'llm') {
        return {
          async *stream(options) {
            calls.push(options)
            const script = scripts[Math.min(calls.length - 1, scripts.length - 1)]
            for (const chunk of script) yield chunk
          },
        }
      }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'deepseek-account', model: 'deepseek-flash' }) }
      return undefined
    },
  }
  return { ctx, calls }
}

test('generateMetadataWithLlm uses token streaming and retries once on malformed output', async () => {
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: '{"version":"v1.9.1","title":' }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: '{"version":"v1.9.1","title":"修复导出列错位","body":"fix:\\n1. 修复导出列错位"}' }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'a.js' }], changeCount: 1,
      diff: '+ change', diffTruncated: false, untrackedFiles: [],
    },
    userPrompt: '修复导出列错位',
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].provider, 'deepseek-account')
  assert.equal(calls[0].model, 'deepseek-flash')
  assert.equal(calls[0].reasoningEffort, 'off')
  assert.equal(calls[0].messages[0].role, 'user')
  assert.match(calls[0].system, /发布说明内容/)
  assert.match(calls[0].system, /唯一事实来源是 gitDiff、changedFiles、untrackedFiles/)
  assert.ok(!calls[0].messages[0].content[0].text.includes('userMessages'))
  assert.ok(!calls[0].messages[0].content[0].text.includes('修复导出列错位'))
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.equal(result.needsInfo, false)
  assert.equal(result.metadata.version, 'v1.9.1')
  assert.equal(result.metadata.title, '修复导出列错位')
  assert.equal(result.route.model, 'deepseek-flash')
})

test('generateMetadataWithLlm retries unstructured release notes with the numbering requirement', async () => {
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: '{"version":"v1.9.1","title":"修复导出列错位","body":"修复导出列错位。"}' }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: '{"version":"v1.9.1","title":"修复导出列错位","body":"fix:\\n- 修复导出列错位"}' }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'a.js' }], changeCount: 1,
      diff: '+ change', diffTruncated: false, untrackedFiles: [],
    },
    userPrompt: '修复导出列错位',
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.match(calls[1].messages[0].content[0].text, /独立编号/)
  assert.equal(result.metadata.body, 'fix:\n1. 修复导出列错位')
})

test('generateMetadataWithLlm retries a generated title that is still over 20 characters', async () => {
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: `理赔脉搏 V2：${'改'.repeat(21)}`, body: 'fix:\n1. 修复导出列错位' }) }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '理赔脉搏 V2：修复导出列错位', body: 'fix:\n1. 修复导出列错位' }) }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'a.js' }], changeCount: 1,
      diff: '+ change', diffTruncated: false, untrackedFiles: [],
    },
    userPrompt: '修复导出列错位',
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /标题不符合要求.*1–20 个字/)
  assert.equal(result.metadata.title, '修复导出列错位')
})

test('generateMetadataWithLlm retries overlong release-note items with the 25-character feedback', async () => {
  const longItem = `修复导出列错位并保留全部导出字段、排序、分页和按钮交互以及历史规则兼容性`
  assert.ok(Array.from(longItem).length > 25)
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '修复导出列错位', body: `fix:\n1. ${longItem}` }) }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '修复导出列错位', body: 'fix:\n1. 修复导出列顺序错位' }) }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'a.js' }], changeCount: 1,
      diff: '+ change', diffTruncated: false, untrackedFiles: [],
    },
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.match(calls[1].messages[0].content[0].text, /超过每条正文最多 25 个字/)
  assert.match(calls[1].messages[0].content[0].text, new RegExp(`共 ${Array.from(longItem).length} 字`))
  assert.equal(result.metadata.body, 'fix:\n1. 修复导出列顺序错位')
  assert.ok(Array.from(result.metadata.body.split('\n')[1].slice(3)).length <= 25)
})

test('generateMetadataWithLlm retries over-split style items and asks for theme grouping', async () => {
  const overSplit = [
    '看板与弹窗表格字号统一放大',
    '留白对称、列宽与排序按钮对齐优化',
    '筛选改单行横滑并放大弹窗',
    '取值按当前窗口保费降序展示',
    '去掉正常徽标和说明文案，弱化零值行',
    '排序按钮与表头对齐优化',
    '删除看板说明性文案降噪',
  ]
  const schemeB = [
    '看板与弹窗表格字号放大，重调留白列宽，排序对齐',
    '筛选改单行横滑并放大弹窗',
    '取值按当前窗口保费降序展示',
    '去掉正常徽标与说明文案，弱化零值行',
  ]
  const bodyOf = items => `style:\n${items.map((item, index) => `${index + 1}. ${item}`).join('\n')}`
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '看板与弹窗样式统一优化', body: bodyOf(overSplit) }) }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '看板与弹窗样式统一优化', body: bodyOf(schemeB) }) }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'dashboard.css' }], changeCount: 1,
      diff: '+ .table { font-size: 16px; }', diffTruncated: false, untrackedFiles: [],
    },
    now: '2026-12-28T12:00:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.match(calls[1].messages[0].content[0].text, /style: 有 7 条/)
  assert.match(calls[1].messages[0].content[0].text, /按主题归并的上限 4 条/)
  assert.equal(result.metadata.body, bodyOf(schemeB))
  assert.equal(countReleaseNoteItemsInCategory(result.metadata.body, 'style'), 4)
  assert.equal(result.metadata.title, '看板与弹窗样式统一优化')
})

test('generateMetadataWithLlm retries a feature split and asks for one feat item', async () => {
  const split = 'feat:\n1. 看板与弹窗新增倍数口径三档切换\n2. 剔除全司整体或使用性质加权后重算倍数'
  const merged = 'feat:\n1. 看板弹窗新增倍数口径三档切换并重算倍数'
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '看板弹窗倍数口径三档切换', body: split }) }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '看板弹窗倍数口径三档切换', body: merged }) }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'dashboard.js' }], changeCount: 1,
      diff: '+ adjust switch', diffTruncated: false, untrackedFiles: [],
    },
    now: '2026-12-29T02:10:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.match(calls[1].messages[0].content[0].text, /疑似把同一个新功能拆成多条 feat/)
  assert.match(calls[1].messages[0].content[0].text, /第 1 条/)
  assert.match(calls[1].messages[0].content[0].text, /第 2 条/)
  assert.equal(result.metadata.body, merged)
  assert.equal(countReleaseNoteItemsInCategory(result.metadata.body, 'feat'), 1)
})

test('generateMetadataWithLlm retries same-object change tweaks as one optimization', async () => {
  const split = 'change:\n1. 晨报仅展示至少有一条线索的重点/观察\n2. 晨报预期次数最多显示两位小数'
  const merged = 'change:\n1. 晨报仅展示有线索重点观察，预期最多两位小数'
  const { ctx, calls } = fakeContext([
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '晨报内容优化', body: split }) }, { type: 'finish', reason: { kind: 'stop' } }],
    [{ type: 'text-delta', text: JSON.stringify({ version: 'v1.9.1', title: '晨报内容优化', body: merged }) }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: { requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }) },
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: '主分支',
    versionHints: hints,
    snapshots: [{ version: 'v1.9.0', title: '旧功能' }],
    evidence: {
      changes: [{ status: 'M', file: 'morning-report.js' }], changeCount: 1,
      diff: '+ morning report content tweaks', diffTruncated: false, untrackedFiles: [],
    },
    now: '2026-12-30T00:50:00.000Z',
  })
  assert.equal(calls.length, 2)
  assert.match(calls[1].messages[0].content[0].text, /上一次输出未通过校验/)
  assert.match(calls[1].messages[0].content[0].text, /疑似把同一个优化对象的多个微调拆成多条 change/)
  assert.match(calls[1].messages[0].content[0].text, /第 1 条/)
  assert.match(calls[1].messages[0].content[0].text, /第 2 条/)
  assert.equal(result.metadata.body, merged)
  assert.equal(countReleaseNoteItemsInCategory(result.metadata.body, 'change'), 1)
})

test('generateMetadataWithLlm surfaces a model needsInfo outcome without inventing fields', async () => {
  const { ctx } = fakeContext([
    [{ type: 'text-delta', text: '{"needsInfo":true,"question":"请说明这次改动面向的用户。"}' }, { type: 'finish', reason: { kind: 'stop' } }],
  ])
  const result = await generateMetadataWithLlm(ctx, {
    session: undefined,
    project: { name: 'test', path: 'D:\\Tools\\projects\\test' },
    branch: 'main',
    versionHints: hints,
    snapshots: [],
    evidence: { changes: [{ status: 'M', file: 'a.js' }], changeCount: 1, diff: '+ x', diffTruncated: false, untrackedFiles: [] },
    userPrompt: '改一下',
    now: '2026-12-23T10:00:00.000Z',
  })
  assert.equal(result.needsInfo, true)
  assert.match(result.question, /面向的用户/)
})
