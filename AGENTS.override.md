# RSSHub Fork 维护指南

`origin` 指向本 fork，`upstream` 指向 `DIYgod/RSSHub`。`master` 是开发和发布基线。涉及路由开发、审查或同步时，读取上游 [AGENTS.md](AGENTS.md) 和仓库的 [路由开发技能](.agents/skills/rsshub-route-dev/SKILL.md)。

## 仓库差异与维护

### 发布与运维

| 文件 | 功能 | 维护 | 备注 |
| --- | --- | --- | --- |
| [`.github/workflows/docs.yml`](.github/workflows/docs.yml) | 生成路由文档数据并发布文档站 | 保留此发布入口。文档数据结构或站点构建流程变化时，验证数据导入和 Pages 子路径。 | 站点源码来自 `RSSNext/rsshub-docs`，发布到 GitHub Pages。 |
| [`.github/workflows/image.yml`](.github/workflows/image.yml) | 构建并发布多架构容器镜像 | 保留此发布入口。Dockerfile 或构建流程变化时，验证两个标签均覆盖 `linux/amd64` 和 `linux/arm64`。 | GHCR 镜像路径由 `github.repository` 派生，标签为 `latest` 和 `chromium-bundled`。 |
| [`scripts/patch-docs.cjs`](scripts/patch-docs.cjs) | 适配 Pages 子路径下的导航和资源路径 | 随 `docs.yml` 维护。站点源码结构变化时，验证补丁和构建产物中的链接。 | 由 `docs.yml` 传入 `DOCS_BASE`。 |

两个工作流均在 `master` 推送命中各自路径过滤规则时触发，并检出触发提交。上游工作流定义随源码同步，默认在 fork 的 GitHub Actions 设置中禁用。

### 开发维护工具

| 文件 | 功能 | 维护 | 备注 |
| --- | --- | --- | --- |
| [`.agents/skills/rsshub-route-dev/`](.agents/skills/rsshub-route-dev/SKILL.md) | 路由开发指引与审计工具 | 上游更新路由注册、通用参数、类型或源码启动方式时，复核指引和审计行为。 | 验收命令见[验证与运行交接](.agents/skills/rsshub-route-dev/references/verification-and-operations.md)。 |

### 路由与订阅契约

| 情况 | 判定 | 维护 | 备注 |
| --- | --- | --- | --- |
| fork 新增路由 | 新建或扩展命名空间，提供新的订阅入口。 | 上游提供相近路由时，比较路径、参数和内容范围，再决定是否整合。 | 检查注册路径冲突和订阅语义重复。 |
| fork 修改既有路由 | 沿用上游路径，调整实现、参数、默认行为或输出。 | 按路由和共享接口整合上游修复，保留仍需维护的 fork 行为。 | 按变更检查默认值、条目链接与 GUID、正文、发布时间和排序。 |
| fork 替换或移除既有路由 | 有意替换路径、改变订阅语义或撤销入口。 | 遵循既定兼容策略，评估上游修复是否适用于替代路由。 | 有替代入口时记录路径和参数映射。 |
| 上游更新尚未同步 | 源码与提交记录表明差异来自同步进度。 | 随选定的上游基线纳入更新，并检查受影响的 fork 调用方。 | 以实际源码和行为确认已吸收的改动。 |

### 配置与依赖

运行时配置、依赖清单、锁文件和通用构建配置以上游为基线。同步时检查依赖变更对运行和发布的影响，以及 [lib/config.ts](lib/config.ts) 中 fork 路由依赖的变量名、默认值和启用条件。

## Git 与上游同步

- 同步上游时，以选定的 `upstream/master` 提交为基线变基 fork 自有提交，保留上游原始提交及 SHA。历史汇总提交中仍需维护的 fork 改动归入相关提交或单独提交。同步结果应包含目标上游提交，并保留已确认的 fork 定制。
- 使用约定式原子提交，默认使用英文标题和正文。路由改动按命名空间组织，独立的发布工作流改动单独提交。

## 路由开发与验收

在 `lib/routes/` 中开发。先检查已有入口及共享模块的调用方，变更公开订阅前评估兼容性。路由行为变更通过源码实例验证受影响的示例路径、参数分支和既有订阅，并按需执行类型、格式或路由审计检查。静态审查按任务范围取证。
