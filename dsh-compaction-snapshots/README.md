# 保留式上下文压缩

`@local/dsh-compaction-snapshots` 是 DSH 内置 `@deepseek-ai/dsh-compaction-basic`
0.3.0-rc.3 的快照保留分支。它沿用原生的摘要提示词、模型路由、token 估算、
checkpoint 格式、工具调用配对校验与压缩事务日志，只改变压缩范围及快照策略。

## 挂载方式

- 顶层插件 `@local/dsh-compaction-snapshots` 只是设置载体：作为 Host 服务
  `compactionSnapshotsPolicy` 提供两项设置，自身不做压缩。
- `cordis.patch.yml` 覆盖 DSH Web App 的五个预设（standard、chat、ptc、
  minimal、cordis）：每个预设的 `config.plugins` 完整重述，只把 compaction 组内
  的 `compaction-basic` 行替换成 `@local/dsh-compaction-snapshots/engine`；同组的
  `command-compact` 和 `tool-result-pruner` 原样保留。
- 这样每个 Agent 的隔离压缩组里只有新的 `SnapshotCompactionEngine`。不要只禁用
  Host 顶层的 `compaction-basic`：Web App 原本就禁用它，真正运行的是各预设内
  的嵌套实例。
- DSH 升级后需运行 `scripts/gen-cordis-patch.mjs` 重新生成预设覆盖，并比较上游
  `dsh-compaction-basic` 的压缩内部实现。

## 行为

- 首次压缩：按原生方式压缩旧对话，生成第一份上下文内快照 S1。
- 后续压缩：只选择并总结最后一份快照之后的新对话；S1…Sk 是只读背景，不进入
  被替换范围。摘要器能看到旧快照帮助理解上下文，但输出只写新增摘要。
- 快照按时间顺序留在上下文中：每份带说明，冲突时较新快照和后续原话优先；旧摘要
  中未被推翻的事实继续有效。
- 自动压力压缩、上下文超限恢复、模型切换压缩和手动 `/compact` 都走同一引擎。
- `compactRegion()` 在产生任何归档副作用之前完成范围、锁定、活动轮次和快照
  保护检查；包含受保护快照的范围会被拒绝。
- 原生预压缩注入检查点（`compact-checkpoint`）会被识别为快照；旧式只读摘要
  （如 `spine-fold` / `spine-checkpoint`）不算此类快照。

## 设置

插件设置页（插件 → 保留式上下文压缩 → 配置）有两个数值，保存在 Host 插件配置中，
由所有预设内的压缩引擎共同读取：

| 设置 | 默认 | 含义 |
| --- | ---: | --- |
| `maxSnapshots` | 5 | 最多保留的快照数，最小 2。准备生成第 6 份前，先把最老的两份相邻快照合并为一份历史归档摘要，再压缩新对话生成新快照。 |
| `maxSnapshotTokens` | 10000 | 单份快照的 token 上限（DSH 固定估算口径，包含摘要外框），最小 256。模型输出超限时先附上上一稿要求它重写得更短；连续 3 次仍超限则本次不落盘。 |

上下文压力高时只压缩非快照的普通上下文；不会因为上下文接近满而合并或删除
快照。上下文健康分的计分暂未改动。

## 失败语义（注意数量上限的归档）

- 普通新快照的模型失败、超时、取消、输出含图像、被截断、超限或不比原范围小：
  按原生事务写入失败，原对话和已有快照保留。
- **数量上限的归档是一个独立、先提交的原生事务**：当已有 `maxSnapshots` 份且
  需要生成新快照时，先把最老两份快照合并为归档摘要。若归档成功但随后新快照
  生成失败，旧的两份快照已经被它们自己的归档摘要替代，当前对话未被替换。
  这是有意的分步事务；手动 `/compact` 不会把该后台归档当作命令成功结果。
- 归档合并本身也产生一次成功的 `compaction/end`，后续调整健康分计分时需要区分
  普通快照与历史归档合并。
- 达到上限时若没有相邻的旧快照可合并，或合并后数量没有下降，会报错并停止。

## 继承

fork/分叉会话完整复制父会话到分叉点的事件前缀，模型看到父会话当时有效的快照；
分叉时不会重新生成摘要。已有 checkpoint 自然作为最早的 S1…Sk 保护，`maxSnapshots`
也作用于继承来的快照数量。若把上限调低，会连续合并最老的相邻对直到数量低于
上限后再生成新快照。

## 限制

- `engine.js` 是随 DSH 0.3.0-rc.3 内置后端的分支；DSH 升级到改动压缩内部 API 的
  版本时需要重新同步上游并复核测试。预设覆盖复制自当次安装的 Web App 声明，
  不自动合并未来官方预设变化；`scripts/gen-cordis-patch.mjs` 用于重新生成。
- `maxSnapshotTokens` 与健康分中的删除量都使用 DSH 的固定字符密度估算
  （约 4 字符/token 加消息/块开销），不是供应商真实分词后的计费 token。
- 快照是摘要，不是无损备份；保留 S1…Sk 可以避免旧摘要被反复重写，但不能
  恢复每份摘要生成时已经丢弃的细节。
- `runtime.js` 只为本插件目录内的 `@deepseek-ai/*` 和 `zod` 请求提供指向已安装
  DSH 运行时的 ESM 解析回退，不接管其他插件的解析。

## 验证

纯策略测试（普通 Node）：

```powershell
node --test test/snapshot-policy.test.mjs
```

引擎和内存会话集成测试（使用桌面 DSH 运行时 Node）：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& "$env:DSH_NODE_EXECUTABLE" --test test/engine.test.mjs
```

脚本均不访问真实会话。安装并通过 `plugin_manager` 重载后，还应确认日志中的
`snapshot compaction policy ready` 与 `snapshot-preserving compaction backend active`
来自当前 profile。
