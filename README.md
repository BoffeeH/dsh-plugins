# DSH 插件

这里存放四个本地 DeepSeek Harness（DSH）插件：

- `dsh-agent-live`：右侧栏智能体直播卡片。
- `dsh-context-health`：输入框下方的上下文健康提醒。
- `dsh-turn-notify`：任务结束时的微信通知。
- `dsh-config-sync`：个人配置同步。读取 `BoffeeH/dsh-config` 的 `Config/sync.json`，对比并恢复插件与设置。

四个子目录都是独立的 DSH 插件包。使用时分别安装，不要直接安装这个父目录。

## DSH 插件索引

在 DSH 的「插件」页面打开实验性的自定义插件索引后，在「发现」里添加这个仓库地址即可搜索并安装这些插件：

`https://github.com/BoffeeH/dsh-plugins`

配置数据仓库（Config）：`https://github.com/BoffeeH/dsh-config`
