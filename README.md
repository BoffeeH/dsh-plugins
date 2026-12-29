# DSH 插件

这里存放六个本地 DeepSeek Harness（DSH）插件：

- `dsh-agent-live`：右侧栏智能体直播卡片。
- `dsh-context-health`：输入框下方的上下文健康提醒。
- `dsh-turn-notify`：任务结束时的微信通知。
- `dsh-quick-switch`：快捷切换。用快捷键回到最近活跃的聊天，在当前工作区聊天和工作区之间切换。
- `dsh-gitsnap`：GitSnap 快照。在对话顶栏的「快照」页签为 Git 项目生成并保存 GitSnap 兼容快照。
- `dsh-config-sync`：个人配置同步。读取 `BoffeeH/dsh-config` 的 `Config/sync.json`，对比并恢复已启用的插件与设置（含同步器自身）。

六个子目录都是独立的 DSH 插件包。使用时分别安装，不要直接安装这个父目录。

## DSH 插件索引

在 DSH 的「插件」页面打开实验性的自定义插件索引后，在「发现」里添加这个仓库地址即可搜索并安装这些插件：

`https://github.com/BoffeeH/dsh-plugins`

配置数据仓库（Config）：`https://github.com/BoffeeH/dsh-config`
