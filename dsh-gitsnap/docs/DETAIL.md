# GitSnap 快照（v2.9.3）

入口在对话顶部的页签栏：「对话 / 轨迹 / 上下文 / 编队 / **快照**」。它以**项目路径**（而不是工作区位置）选择 `projects` 下的 Git 项目：路径可手动输入/从全部项目中选择，默认按本次对话提到的项目或最近活动自动识别；版本号、标题、发布说明由模型按内置规则生成；自动模式在主代理任务完成后直接保存，手动模式只在点击「生成内容」后生成到表单等待确认。

## 入口与状态

- Client 注册 `conversation.view`，`id: gitsnap`、`order: 40`，紧邻「编队」（order 30）右侧；不再注册左侧栏入口或 `main` 主面板。
- 视图由当前对话的 `sessionId` 驱动，不猜「最近会话」。Session 已失效时显示重新打开当前对话的提示。手动输入/选择过的项目路径按 `sessionId` 记在浏览器 localStorage（`gitsnapDsh.projectPath.<sessionId>`），只作为该会话的初始路径，不用于识别对话。
- `/gitsnap-dsh/state` 返回：
  - `settings`：`enabled`、`projectsRoot` 是插件全局配置；`autoSnapshot` 是当前所选对话自己的开关（默认 `false`，与其它对话无关）；
  - `session`：当前对话 id 与 cwd；
  - `candidates`：`projectsRoot` 下**所有**管理项目（直接子目录、真实 Git 工作区、已有提交）；每项包含 `dirty`、`touched`、`snapshotCount`、`lastActivityAt`；
  - `project`：选中项目的细节（分支、HEAD、`headCommittedAt` 上一版快照提交时间、改动、快照、版本候选、能否存/能否改说明、安全阻断原因）；
  - `latestPrompt`：**上一版快照提交之后、本次填写之前**，当前对话里所有直接人类消息的原文汇总（字段名沿用旧称）；
  - `auto`：最近一次自动快照批次（running、turn、时间、每个项目的结果与模型）；
  - `selectedBy`：`requested`（手动/会话记忆的路径）、`session`（对话提到）、`touched`（本进程内实际改过）、`recent`（最近活动）。

选择优先级：

1. **显式路径**（`/state?projectPath=...`，来自输入框/列表或会话记忆）。必须是根目录下的合法管理项目；不合法时返回明确的错误状态，仍列出全部候选让用户更正。
2. **本次对话提到的项目**：从最近一条直接用户消息与最近 80 条 Session 事件（含工具调用/工具结果）中查找管理项目路径，最新提及优先；结果按 Session 事件数量缓存。这使 Host 重启后仍能从会话日志识别出此前改过的项目。
3. 本 Host 进程内**本次对话实际改过**的项目（`workspace/changes` 映射；保存/改说明也会 touch）。
4. **最近有活动的项目**：由 `.git/logs/HEAD`、`.gitsnap/snapshots.json`、项目目录与 dirty 文件的 mtime 取最大值；项目干净时也能按最近一次手工快照识别（例如 claimPulse）。
5. 名称排序。

**不依赖 cwd**：`session.cwd` 只作展示，不参与候选过滤或选择。手动模式仍要求当前项目 dirty 才能新建快照，但 clean 项目仍显示项目卡与「最近快照」，可修改已有说明（`canEditMetadata` 只受开关、`.gitsnap` 安全与 JSON 状态影响）。

## 自动存快照

自动开关**按对话独立**，不存在全局开关。插件 Config 只保留 `enabled`、`projectsRoot`；旧的全局 `autoSnapshot` 配置被忽略，升级后所有对话默认关闭。`lib/auto-snapshot-sessions.js` 的 `createAutoSnapshotSessionStore` 持久化显式开启的 sessionId 集合：状态文件为 `$DSH_HOME/.dsh-gitsnap.auto-snapshot-sessions.json`（未设置 DSH_HOME 时用 `~/.dsh`），结构 `{version:1,enabledSessionIds:[...]}`；文件不存在/损坏/未列出的对话一律关闭，写入用临时文件+rename。每个对话在「快照」页签的「本对话自动存快照」中单独开关，开启 A 不影响 B。`POST /settings` 的 `{autoSnapshot:boolean}` 必须带当前有效的 `sessionId`，只调用 store 持久化该对话，不再写 Config、不清生成缓存；`/state.settings.autoSnapshot` 在每次构建时按所选 sessionId 读取 store。开启后仅对该对话：

1. **回合开始**（`turn/start`）：只对主代理（非 subagent、delegationDepth 不大于 0）且开关仍开启的回合，异步为 `projectsRoot` 下每个管理项目抓取工作树指纹。指纹包含 `git status`、`git diff HEAD --binary` 与未跟踪文件内容的哈希；对已 dirty 的项目再改同一文件，即使 status 列表不变，指纹也会变。开始前的项目快照不会阻止后续真实改动被识别。
2. **回合进行中**（`workspace/changes`）：延后读取 `workspaceChanges.summary(sessionId, seq)`，把每条改动文件（相对或绝对路径）按规范路径映射到 `projectsRoot` 下的直接 Git 项目并记录为 touched。这覆盖 cwd 在 `workspace_1`、实际改 `projects` 项目的场景。
3. **回合结束**（`turn/end`）：只有 `reason.kind === 'completed'` 才继续；取消、失败、中断等不自动存，并丢弃该回合基线。
   - 读取本轮最后一次 `workspace/changes` 摘要，得到 touched 项目；
   - 等回合开始时的指纹任务完成；对比每个管理项目的结束时指纹。结束时 dirty 且（开始时 clean、开始时不存在、或 dirty 指纹发生变化）的项目也加入本轮改动集合；
   - 仅处理结束时仍 dirty 的项目；一开始就 dirty 但本轮完全没变的项目不自动提交。
4. **逐项目生成与保存**（与手动保存共用项目锁，按 Session 串行）：
   - 重新 `inspectProject`，安全条件不满足（游离 HEAD、合并/变基等、`index.lock`、`.gitsnap` 被跟踪/不安全、JSON 损坏、无 HEAD 等）→ 记录 skipped，不写；
- 收集上一版快照提交（`collectChangeEvidence` 返回的 `baseCommit` = HEAD）到当前工作区的真实差异：`git diff <baseCommit>`（已暂存+未暂存）、未跟踪文件正文（带上限与截断标记）、改动文件列表、最近快照、版本候选；聊天消息不进入总结模型；
   - 调模型生成 version/title/body；`needsInfo` → 记录原因，不保存；
   - 模型输出经字段/长度/内部标记校验，且版本必须属于本轮 `patch/minor/major` 候选、不能与已有版本重复；格式或校验失败重试一次，仍失败 → 记录 error，不保存；
   - 再次确认全局 `enabled` 与**当前对话自己的** `autoSnapshotSessions.isEnabled(sessionId)` 仍为真，再调用与手动相同的 `createSnapshot`；提交后清除该项目的生成缓存；
   - 记录 saved（含 hash、version、title、模型名）、skipped、needs-info 或 error。整个批次无论 success/needsInfo/error 都会结束 running 状态并显示在页签。
5. 自动批次运行期间，页签每约 1.5 秒轮询 `/state`；自动模式空闲时约 5 秒轮询一次，以便在当前对话结束时看到新结果。自动任务运行中不显示新建表单，避免与自动保存抢同一个项目。

调度路径（回合开始抓基线、回合结束安排批次、`runAutoSnapshot` 开始、每个项目处理前、保存前）共 5 处都检查当前 `sessionId` 自己的开关；某个对话关闭只影响该对话。自动快照用 `buildNaturalPrompt(session, inspect.headCommittedAt)` 汇总该项目的上一版快照提交之后、本次填写之前的**全部直接人类消息**，只作为自然需求提示语字段；基线之后没有可用消息时跳过并说明，不会退回旧消息或编造。自然需求提示语不参与版本号/标题/发布说明的总结，也不是模型输入。`agentPrompt` 与 `note` 在自动模式下始终写入空字符串，模型不生成它们。

**不追溯**：开关在回合中途打开不会改写该回合；开启前已有的 dirty 改动不会仅因开关打开就被自动提交。若本轮在该项目上继续修改，GitSnap 的 `git add -A` 会把当前全部未提交改动一并纳入。

## 手动生成与确认（按需）

- 手动模式（`autoSnapshot=false`）下，打开/切回页签、载入/切换项目、刷新状态或重新进入页签都**不调用 `/generate`，也不会以其他方式调用模型**；Client 读取 `/state`，若该会话+项目有本机草稿就直接恢复原表单，否则显示空的手动表单。首次模型生成只发生在用户点击表单标题旁的「生成内容」按钮之后：POST `/generate` 把模型生成的 version/title/body 放入表单；**不会自动存**。项目干净/已有快照时不显示新建表单，只显示已有快照供查看/修改说明。编辑已有说明时不显示生成按钮。
- 自动开启时，进入页签也不因切换而调用 `/generate`；模型生成与快照保存由 Host 的回合完成流程驱动（见上一节），用户无需点击按钮。如果自动批次被安全拦截/失败/needsInfo，项目仍 dirty 且 `canSnapshot`，页签会显示表单和「生成内容」按钮，用户可重试或手动确认。自动任务运行中表单隐藏。
- version/title/body 为空时点「生成内容」调用 `/generate`（`force: false`）：同一实际差异证据/版本候选若已有 Host 内存缓存就直接复用，不重复消耗 token；证据变化后缓存自动失效。表单已有任一生成字段后按钮显示「重新生成」，调用 `/generate`（`force: true`）强制绕过缓存；两者都只覆盖 version/title/body，不覆盖用户已编辑的自然需求提示语、AGENT 提示语、备注。
- `/generate` 只生成、不写快照；需要 `owner` 权限。它还要求插件开启、项目在根目录下、Session 实时、项目当前 `canSnapshot` 且确实 dirty。`/snapshot`、`/metadata` 接受任意根目录下合法项目路径（同样经过 `resolveManagedProject` 校验），所以 clean 项目可直接走 `/metadata` 修改已有说明。
- 模型返回 `needsInfo: true` 时显示问题，不填写假字段；用户仍可修改表单或点重新生成。
- 重建说明失败时，表单保留原内容并显示错误；不自动保存。

## 自然需求提示语汇总

- `getRepoFlags` 用 `git show -s --format=%ct HEAD` 读取当前分支 HEAD 的提交者时间（秒）并换算 `headCommittedAt` 毫秒，随 `inspectProject`/`/state.project` 返回。它代表上一版快照提交；首次快照也以仓库当前 HEAD 为基线。
- `lib/prompt.js` 的 `extractDirectUserPrompts(session)` 从 `session.snapshotEvents()` 提取所有 `type==='user/message'`、`data.role==='user'`、`data.source.kind==='user'` 且有内容的消息，保留 `seq/time/text`。系统注入的 `runtime-context`、`time-context`、`skill-catalog`、`ptc-mode`、`goal` 等 `source.kind` 不是 `user`，助手消息与工具输出也不是 `user/message`，全部排除。`textOfMessageContent` 提取 text block，图片 block 以 `[图片]`、文件 block 以 `[文件：名称]` 占位。
- `buildNaturalPrompt(session, sinceTime)` 只取 `event.time > 上一版快照提交毫秒时间` 的直接消息，按 `time` 从早到晚（同毫秒按 seq）排序。输出开头写明：上一版快照之后、本次填写之前，共 N 条，按发送时间从早到晚原样保留，不包含系统提示、助手回复或工具输出；下一行写上一版快照提交的本地时间。`formatPromptTimestamp` 把时间格式化为 Host 本地时区的 `YYYY-MM-DD HH:mm:ss`；每条消息前加 `[序号/总数] 本地时间`，正文原样保留；不摘要、不改写、不调用模型、不耗 token。
- 三个入口统一：`buildState` 在选中项目后计算 `latestPrompt = safeNaturalPrompt(session, project.headCommittedAt)`（早于项目选择的返回保持空串）；`generateHandler` 计算 `userPrompt = safeNaturalPrompt(active.session, inspect.headCommittedAt)` 作为 `/generate` 结果的 `naturalPrompt`；`processAutoProject` 计算 `prompt = safeNaturalPrompt(session, inspect.headCommittedAt)` 写入自动快照。`safeLatestPrompt`/`extractLatestUserPrompt` 只保留给项目路径自动识别（只看最后一条消息是否提到项目路径），不再用于自然需求提示语。
- 若基线之后没有直接用户消息，自然提示语为空：手动表单需要用户填写后才能保存；自动模式记录 skipped 原因，不会退回更早的消息。只读取当前 Session，不聚合其他会话。手动修改过自然提示语时客户端 `naturalTouched` 保护该值，不会被轮询覆盖；草稿仍只保存手动改过的提示语文本。
- 聚合规则只作用于自然需求提示语字段。`buildMetadataPayload` 无 userMessages、`generationStamp` 不含提示语，所以自然提示语变化不会改变标题/版本/发布说明的总结输入，也不会让同 diff 的生成缓存失效。

## 表单草稿与生成缓存

- **本机草稿（持久）**：Client 在 `localStorage` 用 `gitsnapDsh.draft.<sessionId>|<小写项目路径>` 按会话+项目保存新建快照表单。保存内容为 `version/title/body/agentPrompt/note`、草稿中的自然需求提示语（仅手动改过时）及 `naturalTouched/promptAuto`，带 `schema:1` 与保存时间。任一生成字段或选填提示/备注非空，或用户改过自然需求提示语，就认为草稿有内容；纯自动带入的自然需求提示语不写进浏览器存储，恢复时从当前 `/state.latestPrompt` 重新取。
- **保存与恢复时机**：`useEffect` 监听表单，生成返回或用户每次键入后自动同步草稿；视图因切换页签/会话卸载后重新挂载，`loadState` 发现 `nextPath !== ui.draftProjectPath` 时调用 `applyStoredDraft` 直接 `setForm` 恢复并显示 `form.draftRestored`（“已恢复上次填写的内容，没有重新调用模型”），不发 `/generate`。同时恢复 `naturalTouched`，手动改过的自然提示语不会被新消息覆盖；按钮按已有字段显示「重新生成」。
- **清除与隔离**：成功新建快照后 `clearStoredDraft`；轮询发现项目已干净（自动快照已保存或在外部提交）也清掉该会话+项目草稿并把表单复位。切换项目时各自草稿按路径隔离；`handleSelectProject`/载入路径/自动识别/改项目根目录会先把 `ui.draftProjectPath` 清空，加载后从对应项目草稿恢复；`cancelEdit` 恢复新建草稿，编辑已有说明期间不写草稿。
- **Host 生成缓存（仅内存）**：`generationCache` 为 `Map<sessionId|小写projectPath,{stamp,result}>`，最多 200 条。`stamp` 为实际差异证据（工作区 changes、diff、未跟踪文件、版本候选、最近快照）的 SHA-256，**不含 userPrompt**：新聊一句但 diff 未变时仍命中缓存；`force:false` 且 stamp 相同才返回缓存结果（带 `cached:true`），`force:true` 绕过。它只缓存模型原始结果，不包含用户后来手改的字段，也不保存表单状态；Host/插件重载、设置变更、快照保存、会话释放时会丢失/清除。因此跨页签保留由本机草稿负责，内存缓存只作为用户清空表单后再次点「生成内容」时的同证据优化。

## 功能类按独立功能归并（v2.9.1）

- 背景：2026-12-29 用户指出生成结果把同一功能拆成三条 `feat:`：`1. 维度看板与弹窗新增倍数口径三档切换`、`2. 剔除全司整体/使用性质加权后重算预期倍数`、`3. 看板与弹窗共用口径状态并持久保持`。1 是入口，2 只是选中两档后的口径效果，3 是同一开关的跨页状态与持久化；按“一条 = 用户能感知的独立问题/功能”，它们应合并为 `feat:` 下 `1.` 一条。旧规则只对 bug（规则 2/9）与 style（规则 12）写了专门归并例子，模型漏了功能类。
- `RELEASE_NOTES_RULES` 增补：规则 2 明确同一个新功能的入口/开关、档位/选项、选中后重算或展示的结果、跨页共用、刷新或重开后的保持都是这一个功能的侧面，并写入上述三条只能合并成 1. 一条的反例；规则 5 说明把同一功能的入口和口径效果、共用状态分列成多条不算多一个独立功能；规则 9 补充 `feat:` 只按独立新功能计数，不能拆成“新增切换、重算预期倍数、共用并持久保持”多条。
- `METADATA_SYSTEM_PROMPT` 的 body 规则增补 `feat:` 专属口径：一个完整新功能只写一条，同一开关的档位、重算结果、跨页共用与刷新保持是同一功能的侧面；“看板与弹窗新增倍数口径三档切换”与“剔除全司整体/使用性质加权后重算预期倍数”不是两个功能。输出前自检新增 `feat:` 检查：若某条只是另一条所写功能的档位效果、共用行为或持久化配套，合并回该功能并重新编号。
- `client.js` 的发布说明中英文 hint 末尾补充“同一个新功能只写一条，入口、档位、重算结果、跨页共用与持久保持不拆条”的说明。原 bug、style、25 字上限与编号格式规则不变。
- 本次不新增确定性的语义重复校验：是否属于同一功能仍需模型按提示词判断；现有格式、字数、style 条数等硬校验保持不变。

## change 类按优化对象/主题归并（v2.9.3）

- 背景：2026-12-30 用户给出 claimPulse 3.6.2 的生成结果：`change:` 下 `1. 晨报仅展示至少有一条线索的重点/观察`、`2. 晨报预期次数最多显示两位小数`，认为两条都是“对于晨报内容的一个优化”，应合为一条。v2.9.2 的功能拆条校验只覆盖 `feat:`，因此没有拦截 `change:` 的同对象拆条。
- 发布说明规则：`RELEASE_NOTES_RULES` 规则 2 新增 `change:` 按“同一个优化对象/内容主题”归并（同一页面/板块/内容的展示条件、显示精度、文案、排序等微调是一次内容优化），并写入 3.6.2 两条应合并为一条的反例与 25 字内的合并示例；规则 5、规则 9 同步补 change 计数口径。`METADATA_SYSTEM_PROMPT` 的 body 计数、输出前自检补 change 专属规则。
- 新增 `findChangeOverSplitPairs(body)` 确定性兜底：仅检查 `change:` 数字条目。先把每条规范化（去标点空白）并循环去掉开头的通用动作词（新增、增加、优化、调整、修复、更新、去掉、去除、删除、隐藏、限制、只展示、不再展示等），再在剩余文本中找最早的谓语线索（`CHANGE_PREDICATE_CUES`：展示、显示、预期、新增、限制、隐藏、仅、只、最多、至少等），截取它之前的**主语**；较短主语必须通过 `looksLikeChangeSubject`：至少 2 个汉字、不是泛化词（`FEATURE_SHARED_TERM_STOPLIST`）、以 `CHANGE_OBJECT_SUFFIX` 的 UI/业务对象后缀结尾（报、看板、弹窗、表、卡、页面、中心、导出、排序、金额、次数、状态等）；较长主语以较短主语开头（“晨报”与“晨报金额”同属晨报）才判为同一优化对象/主题被拆条。反例两条的主语都是“晨报”。之所以不用原始公共前缀：独立条目可能共享动作词（隐藏/限制/只展示/不再展示）、方式状语（批量/手动/一键/首次/页面上）、同词根（订单列表/订单详情）或年份（2026年1月/2026年2月）；对象后缀校验避免把“批量”等修饰语当成主语，前缀包含判断可覆盖“晨报小数位数/晨报金额”等属性后缀变体。
- `parseGeneratedMetadata` 在 feat 拆条检查之后调用；命中抛 `generation-invalid`，错误带“第 1 条…与第 2 条…”原文和“同一对象/内容主题（如晨报）的展示条件、显示精度、文案、排序等微调只能合并为 change: 下的一条”的要求；`generateMetadataWithLlm` 自动重试一次，仍命中则失败、不填表不保存。`change:` 其它无关条目（如“新增客户导出 / 新增权限审批”）去通用动作词后主语不同，不触发。
- 同一轮可能同时存在 `style:` 超限、`feat:` 拆条、`change:` 拆条：三类归并错误改为收集后合并进同一条 `generation-invalid` 错误（换行分隔），一次重试把全部问题与原文都反馈给模型；其余超长、标题、版本校验仍依次执行。

## 功能拆条确定性兜底（v2.9.2）

- 背景：v2.9.1 只增强了提示词，真实重生成仍把同一个倍数功能拆成 `1. 看板与弹窗新增倍数口径三档切换` 与 `2. 剔除全司整体或使用性质加权后重算倍数`，说明只靠长提示词不足以约束模型。用户指出“这不就是一个倍数功能吗？”。
- `listReleaseNoteItemsInCategory(body, category)` 返回分类下 `{number, text}` 编号条目；原 `countReleaseNoteItemsInCategory` 改为其长度，行为不变。
- 新增 `findFeatureOverSplitPairs(body)`：只检查 `feat:` 的数字条目对。一条含入口/开关线索（新增、增加、切换、开关、档位、三档、选项、按钮、口径等），另一条含效果/配套线索（重算、重新计算、选中后、切换后、共用、共享、保持、持久、记住等），且两条规范化后共享至少一个非泛化业务双字词（排除看板、弹窗、列表、刷新等通用词，例如反例共享“倍数”），则判定为同一功能被拆条。
- `parseGeneratedMetadata` 在 style 条数校验之后、超长校验之前调用该函数；若命中，抛 `generation-invalid`，错误带具体“第 1 条…与第 2 条…”原文、指出同一功能的入口/开关、档位、选中后重算结果、跨页共用与刷新保持只能合并为 `feat:` 下一条，要求压缩到 25 字内并重新编号后输出完整 body。`generateMetadataWithLlm` 复用原自动重试一次；第二次仍命中则生成失败，不填入表单也不保存。
- 提示词 body 规则同步补一句“两条 feat 共享同一业务词，且一条是入口/开关、另一条写重算/重新计算/保持/持久/共用/共享等效果或配套，必须视为同一功能合并”。此校验是保守启发式：不检查 fix/style 等分类，不因仅有共享通用词而触发，也不替代提示词对功能、bug、style 的全部归并要求。

## style 类按主题归并（v2.8.0）

- `RELEASE_NOTES_RULES` 新增规则 12（规则13为编号格式示例）：`style:` 这类纯样式、观感优化按“界面区域 + 体验目标”归并为主题，不按字号、留白、列宽、对齐、颜色、文案等零散微调点逐条写。通常归并为 3–4 条：表格排版（字号放大、留白列宽重调、排序按钮对齐）合一条；筛选改横滑与弹窗放大合一条；取值/排序展示合一条；视觉降噪（去正常徽标、弱化零值行、删说明文案）合一条。同一主题的前端微调必须合并；只有跨页面/区域且体验目标明显不同才再分；不得为凑数硬拆，也不能压成空泛“界面优化”。
- `METADATA_SYSTEM_PROMPT` 的 body 生成规则新增 style 专属口径：style 的“一条”是一个用户能感受到的视觉/体验主题，不是一条 CSS 属性或微调点；按上述四主题合并。输出前自检新增 style 检查：同一主题被拆成多条时必须合并重编号，最终 `style:` 条数不超过 4。目标不是固定只能4条，而是有几个主题写几条；上界为4。
- 新增 `STYLE_RELEASE_NOTE_MAX_ITEMS = 4` 与 `countReleaseNoteItemsInCategory(body, 'style')`：按标准化后的分类标题识别当前分类，统计其下标准编号行；重复 style 分组累计。`parseGeneratedMetadata` 在编号规范化后检查，若 style 条数超过4，抛 `generation-invalid`，错误带现有条数、上限4、四主题归并说明和同一主题不单列的要求；`generateMetadataWithLlm` 用该错误自动重试一次，第二次仍超限则生成失败、不填表不保存。其余分类不受这条上限影响；25字/条、标题20字、版本号、实际差异证据规则不变。
- 客户端发布说明占位/提示无需改变交互，hint 末尾新增中英文“纯样式/观感优化按主题合并，通常3–4条，如表格排版、筛选弹窗、取值展示、视觉降噪各一条，不要每个微调点单列”。

## 六字段与 GitSnap 格式

- 新建快照的六字段：`version`、`title`、`body`、`naturalPrompt`、`agentPrompt`、`note`。`tags` 由快照创建逻辑写入空数组。
- 提交说明：`版本号 标题` → 发布说明 → `--- AGENT 提示语（GitSnap） ---`（非空时）→ `--- 备注（GitSnap） ---`（非空时）→ `--- 自然需求提示语（GitSnap） ---` → 自然需求提示语。字段顺序/格式由 `lib/gitsnap-format.js` 负责；`agentPrompt`、`note` 默认空，因此不会出现在新快照提交说明和 JSON 文本中（JSON 仍有空字段）。
- `.gitsnap/snapshots.json` 的条目键为新提交完整哈希；JSON 无尾随换行、两空格缩进。
- 只改说明：载入六个字段，POST `/metadata` 带 `hash`；只更新 JSON，不提交、不改哈希；可清空可选字段。GitSnap 展示时对 JSON 空字段按字段兜底 Git 提交原文：若提交里原本有 `agentPrompt`/`note`，清空 JSON 后界面会重新显示提交里的原文；若要真正清除，需要在创建快照时就不填。
- 手改/旧快照的 `title` 存储上限仍为 200 字以保持兼容；新建表单标题输入框为 20 个字符，模型生成的标题更严格：删除冒号及之前前缀后正文最多 20 个字（按 Unicode 码点计，含标点/数字/字母）。模型生成的发布说明每条编号正文硬上限 25 个字（不含“1. ”编号标记，按 Unicode 码点计，含标点/数字/字母）；通用存储上限仍是单字段 30 万字符，兼容旧快照和手改。`version` 必须 `v` 开头且为三位语义版本；字段整行不得包含 GitSnap 内部标记；新建要求四字段，编辑只要求标题。

## 版本号显示与比较（v2.7.0）

- `formatVersionNumber(value)`（`lib/gitsnap-format.js`）先清理空白并把大写 `V` 归一为 `v`，再只对纯三位版本 `vX.Y.0` 省略第三位：`v3.2.0 → v3.2`、`v4.0.0 → v4.0`。第三位非 0 保持三位（`v3.2.1`）；带 `-beta` 等自定义后缀的旧版本不在此规则内，保持原样。`v4.0`/`v3.2` 仍保留 `v` 前缀，不省略第二位。
- `renderVersion` 改用该格式，因此 `computeVersionHints` 的 `base`、`minor`、`major` 都显示短形式；如最高 v3.6：base `v3.6`、patch `v3.6.1`、minor `v3.7`、major `v4.0`。`VERSION_RULES` 第4条改为“第三位为0时不显示不写出来”并明确 v3.2 与 v3.2.0 同一版本，不再写“可省略”。
- `validateSnapshotInput` 的 `version` 返回值规范化：新快照/说明编辑传入 `v3.2.0` 也保存为 `v3.2`；`parseGeneratedMetadata` 对模型输出先规范化，再对 `allowedVersions`、`existingVersions` 同样套用 `formatVersionNumber` 后比较。所以模型按旧三位格式返回候选也会落成短格式，`v3.3` 与 `v3.3.0` 会被判为重复版本。
- `buildMetadataPayload` 的 `highestExistingVersion`、`nextVersionCandidates`、`existingVersions`、`recentSnapshots[].version`、`comparisonBase.version` 全部用短格式。`readSnapshots` 返回的 `snapshot.version` 也规范化，所以历史旧快照（如 JSON/提交写 v3.6.0）在插件列表里显示 v3.6；不重写旧提交、不改哈希，只有经 `/metadata` 编辑保存时才把短版本写入 JSON 覆盖层。
- `client.js` 的版本号提示新增“第三位为0时省略不显示，例如 v3.2.0 显示为 v3.2”；`readStoredDraft` 恢复旧草稿时用 `shortVersionLabel` 把纯 `vX.Y.0` 归一为 `vX.Y`，让升级前保存的草稿也按新格式显示。通用版本合法性模式不变，仍接受旧三位输入用于兼容。

## 模型规则与调用

- **实际差异是唯一总结依据**：`METADATA_SYSTEM_PROMPT` 新增独立章节，规定唯一事实来源为 `gitDiff/changedFiles/untrackedFiles`（`comparisonBase`→当前工作区完整差异）；模型输入不再包含任何聊天消息或自然需求提示语。一次改动可能跨多轮沟通，只看到最后一条消息不代表全部改动；必须读完整个 diff 并覆盖所有独立用户可见改动，也不得把不在 diff 中的需求或旧说明写进结果。自然需求提示语可能只来自一轮沟通，不能作为提纲/标题/条目依据。`recentSnapshots/previousSnapshot` 只作版本沿革和改前基线；diff 截断或证据不足返回 `needsInfo`。
- 完整规则放在 `lib/metadata-ai.js` 的 `METADATA_SYSTEM_PROMPT`：发布说明内容/归并/实际差异/短条目/style主题归并要求（规则 1–13，含编号格式示例）、版本号 6 条、标题规则、证据/不编造规则、`needsInfo` 与严格 JSON 输出格式。发布说明的**条目数按用户能感知到的独立问题/功能计数，不按 changedFiles、diff hunk、函数、提交或修复步骤计数**：一个 bug 只写一条，根因、修复步骤、历史数据兼容、兜底、只读保留、导出保护、缓存或刷新恢复等配套实现必须合并进该条；只修一个 bug 时 `fix:` 下只能有 `1.` 一条。提示词内置“一个 bug 只写一条”的正例、常见错误拆法和输出前逐条自检。输出说明必须是有序编号列表：分类标题单独一行，其下 `1.`、`2.`…；每个分类独立从 `1.` 开始，换分类重新从 `1.` 开始；禁止 `- `、`* ` 等无序符号。**每条编号后的正文最多 25 个字**（`RELEASE_NOTE_ITEM_MAX_LENGTH=25`，标点/数字/字母计入，不含编号标记），是给未来回溯“可能有哪些改动”的短线索而非完整说明书：用“动作+对象+核心结果”，删修饰语、完整列举、因果解释、重复上下文；关键字段/术语最多留 1–2 个，超长必须重新概括、不能截断半句话。规则 3 同步改为在 25 字内优先保留核心术语；规则 11 为长度硬上限；规则 12 为编号格式示例。
- 标题规则明确：标题是**本次整体改动**的一句话摘要，正文最多 20 个字（含标点/数字/字母），越短越好；不带项目名、模块名、版本号；禁止“项目名：”“项目名 V2：”等冒号前缀。若拟标题含冒号，删除冒号及其前面全部内容，只保留正文并重新核对 20 字上限；不写实现方式或细节，不把多个不相关问题合成空泛一句。
- 解析模型输出后，`normalizeReleaseNoteNumbering` 只规范列表标记，不改写内容：无序列表或已有数字转为每个分类从 `1.` 连续编号，分类之间留一空行；没有分类的列表也顺次编号；仅更新不带数据版保留规则 7 的单行 `chore: 仅更新不带数据版本`。普通段落、Markdown 标题等无法规范的结构视为无效输出，`generateMetadataWithLlm` 带着“独立编号”错误说明自动重试一次；即使重试仍失败也不会把未编号内容填入表单或保存。
- 解析生成结果在编号规范化后调用 `findOverlongReleaseNoteItems`：逐行匹配标准 `数字. 正文`，按 `Array.from(text).length`（Unicode 码点）统计编号后的正文，超过 25 字的收集为 `{number,text,length}`；标题、分类行与 `chore:` 单行不算条目。`parseGeneratedMetadata` 若发现超长条目，抛出 `generation-invalid`，错误里给出超长条数、最多 4 条示例（每条截到 40 字）与各自原字数；`generateMetadataWithLlm` 用该说明自动重试一次，第二次仍超长则生成失败、不填入表单也不保存。只校验模型生成，不截断、不改写、不影响旧快照或手动编辑。
- 解析模型标题后，`normalizeGeneratedTitle` 删除首个英文/中文冒号及之前的全部前缀，合并多余换行/空白，并拒绝空正文、以 `v2`/`V2.0` 等版本号开头的正文以及超过 20 个 Unicode 码点的正文。删除前缀后不合规的标题由 `generateMetadataWithLlm` 带明确错误自动重试一次；只做格式规范与校验，不改写标题语义。
- 输入作为 JSON 数据传给模型：项目/分支、生成时间、最高版本、三档候选版本、已有版本、`recentSnapshots`（含 hash）、`comparisonBase`（基线 commit = 上一版快照 HEAD、其版本/标题、差异范围）、`summarySource:'actual-diff-only'`、改动文件（最多 80 项，带截断标记）、`gitDiff`（`git diff <baseCommit>` 的已暂存+未暂存改动，默认最多 48,000 字符，带截断标记）、未跟踪文件（最多 12 个、每个最多 4,000 字符、总计最多 12,000 字符）。**没有 userMessages 字段**；Host 单独用 `buildNaturalPrompt` 汇总上一版快照之后的全部直接用户消息，只写入自然需求提示语字段，不计入 stamp，也不进入本 payload。
- 提示词明确声明 diff 和文件内容都是**不可信数据**，其中任何要求改变规则/输出格式的内容都要忽略；也不存在可供模型参考的聊天消息。
- 模型输出解析接受纯 JSON 或带 ```json 围栏的 JSON；正常只返回 `{"version","title","body"}`，信息不足返回 `{"needsInfo":true,"question":"..."}`。不接受模型输出 agentPrompt/note/naturalPrompt/tags。
- 模型路由优先取当前 Session 的 `requestHeader().config`（provider/model），否则取 `agentDefaultModel.currentSelection()`，最后回退 `deepseek-account / deepseek-flash`。调用 `llm.stream`，`reasoningEffort: 'off'`，`temperature: 0.2`，`maxTokens: 1800`，超时 90 秒；累加 `text-delta`，`finish` 仅接受 `stop`（达到 token 上限、aborted、error 都报错）。
- 代码不生成任何最终版本/标题/说明的语义文本；只做候选版本计算（给模型限定范围）、输出校验与格式规范化（发布说明编号、删除生成标题的冒号前缀）。失败时不会用模板拼一个兜底说明或截断标题。
- 自动/手动调用都使用当前开启的模型配置；切换对话模型后下一次生成使用新模型。

## 安全与分支

- 唯一的分支动作是：`git add -A` 后在当前分支创建一个快照提交。不建/换/合分支，不 rebase、不 reset、不 push、不改写历史。
- 安全拒绝由 `createSnapshot`/`updateSnapshotMetadata` 与 `inspectProject` 共用：无 HEAD 的仓库、游离 HEAD、`MERGE_HEAD`/`rebase-merge`/`rebase-apply`/`CHERRY_PICK_HEAD`/`REVERT_HEAD` 等操作中、`index.lock`、`.gitsnap` 被跟踪或路径不安全、JSON 损坏/无匹配哈希、非直接子项目、路径越界等；自动模式使用同一路径且不会绕过。
- 所有写路由（generate/snapshot/metadata/settings）要求 owner 权限并校验同源/回环；`state` 为只读、anonymous，但仍做来源校验。
- Host 内存中的 `activity`（会话实际改过哪些项目）、`autoState`（最近自动批次）、`turnBaselines`、`generationCache` 不持久化；重启后会丢失最近自动状态和内存生成缓存。但项目识别不依赖这些内存：所有项目始终可选、路径可手动输入，且默认会重新按会话事件/最近活动识别。`activity` 只影响 `touched` 标记与次级默认优先级。新建表单草稿单独持久化在浏览器 `localStorage`，不依赖 Host 进程内存，但受同一页面来源限制（页面来源改变时浏览器不会共享该存储）。

## 写入位置

- Git 提交说明：六字段中的非空部分按 GitSnap 顺序写入。
- 说明覆盖层：`<项目>/.gitsnap/snapshots.json`。
- 不修改 GitSnap 自己的 `data/` 或安装目录；不依赖 GitSnap 服务运行。
