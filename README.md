<div align="center">

[English](README.en.md) | **简体中文**

</div>

<div align="center">

![superpowers-dsh](static/home.png)

</div>

# superpowers-dsh

为 **DeepSeek Harness (DSH)** 打造的 Superpowers 插件包：把
[obra/superpowers](https://github.com/obra/superpowers) 的核心技能
（Claude-Code 技能库：TDD、调试、规划、协作模式）移植到 DSH 的 Cordis
插件架构上。

本仓库是 [LayneChai/superpowers-dsh](https://github.com/LayneChai/superpowers-dsh) 的 fork：技能内容已同步到上游 **obra/superpowers v7.0.2**（`brainstorming` 调优、harness 引导修复、SDD 辅助脚本修复），DSH 移植改动全部保留。

插件会向 `ctx.skills` 注册表的 **host 层** 注册一个技能提供者，因此每个
agent preset 的作用域链都会合并这些技能。技能正文随包分发
（`skills/<name>/SKILL.md`），通过 `import.meta.url` 定位——这是包的
组装事实，不需要任何用户配置。

## 在 DeepSeek Harness 中安装与使用

这是 DeepSeek Harness 的**插件包**。安装后会把下面的 15 个技能注册进
host 技能注册表，你 profile 里的每个 agent 会话都能在技能目录中看到它们，
并可用 `skill` 工具加载。

### 最简单：一条命令

不需要先全局安装 `dsh`，在任意目录执行：

```sh
npx @deepseek-ai/dsh plugin --profile web add github:bixianzuose/superpowers-dsh
```

装完后重启 `npx @deepseek-ai/dsh web`（或 `dsh web`），刷新浏览器即可。

### 最推荐：直接让 DeepSeek Harness 帮你安装

打开 DeepSeek Harness（Web 界面），新建对话，把下面这句话发给它：

```
帮我安装这个链接里边的插件：https://github.com/bixianzuose/superpowers-dsh
```

Agent 会自动完成安装（`dsh plugin --profile web add` → 重启 profile →
验证技能注册），无需你手动敲任何命令。装完后你可以在对话里让它运行
`dsh --profile web --dump-config`，确认输出里有 `superpowers-dsh` 行。

### 关于 npm 上的 `superpowers-dsh`

npm 上的 `superpowers-dsh` 是**上游移植作者 LayneChai 发布的包**（0.1.0，技能基线 v6.3.0）。本 fork 未发布 npm 包，两者不同步：

```sh
# 这条命令装到的是 LayneChai 的 0.1.0，不是本仓库的 0.3.6
dsh plugin --profile web add superpowers-dsh
```

要装本 fork，用上面的 GitHub 方式或下面的 tarball / 本地文件夹方式。

> 必须用 `dsh plugin` 形式——直接 `npm install superpowers-dsh` 只会把包当
> 普通库装到当前目录，**不会**注册进任何 DeepSeek Harness profile，技能
> 永远不会被加载。

### 从 GitHub 安装

```sh
# 任意目录下执行
dsh plugin --profile web add https://github.com/bixianzuose/superpowers-dsh.git
```

### 从 tarball 或本地文件夹安装

```sh
# tarball（例如仓库根目录的 superpowers-dsh-0.3.6.tgz）
dsh plugin --profile web add C:\路径\to\superpowers-dsh-0.3.6.tgz

# 或解压后的插件文件夹（pnpm 以链接方式安装，改完重启即生效）
dsh plugin --profile web add C:\路径\to\superpowers-dsh
```

### 重启并验证

bundle 层在 profile 启动时挂载，所以需要**重启 profile**（停掉后重新运行
`dsh web` / `npx @deepseek-ai/dsh web`，再刷新浏览器）。确认层已组合：

```sh
dsh --profile web --dump-config     # 必须出现 `superpowers-dsh` 行
```

之后技能会出现在 agent 技能目录中（`using-superpowers` 是入口技能），
可以用 `skill` 工具加载。

安装成功后的界面如下：

![安装成功截图](static/install-success.png)

### 在其他 profile（headless / tui / 自定义）中使用

把 `--profile` 指向你实际运行的 profile：

```sh
dsh plugin --profile headless add https://github.com/bixianzuose/superpowers-dsh.git
dsh --profile headless --dump-config
```

（别写成裸包名：那样装的是 npm 上 LayneChai 的 0.1.0，技能基线停在 v6.3.0。）

### 卸载

```sh
dsh plugin --profile web remove superpowers-dsh
# 卸载后同样需要重启 profile
```

### 注意事项

- 国内用户可以把 npm 镜像设为 npmmirror 加快下载（只影响包下载速度；
  用 GitHub 形式安装时拉的是仓库，与镜像无关）：
  `npm config set registry https://registry.npmmirror.com`
- 从文件夹或 `file:` 规格安装的插件是链接安装（不是复制）：修改该文件夹后，
  下次重启 profile 生效
- 使用者**不需要 npm 账号，也不需要 2FA**——安装只是普通的包下载

## 版本与兼容性

| 本插件 | 技能基线（上游 obra/superpowers） | 面向的 DSH | 说明 |
| --- | --- | --- | --- |
| **0.3.6**（本仓库，待发布） | v7.0.2 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 修发布产物：Windows 上打出的 tarball 有 73 个文本文件是 CRLF（shell 脚本里 `[ "$a" = "b" ]` 的比较值带 \r 恒假）、9 个 shebang 脚本没有可执行位（POSIX `./task-brief` 直接 Permission denied）；新增 `scripts/pack.mjs` 在打包后归一 EOL/权限并压平 gzip 头（产物可复现），tar 判据收进 `scripts/tar.mjs` 供打包与自检共用；自检新增「打包内容」与「README 版本引用」两项断言（18 → 20 项）；修 README 里 6 处硬编码版本号漂移，headless 安装示例不再指向 npm 上 LayneChai 的 0.1.0 |
| **0.3.5**（本仓库，已发布） | v7.0.2 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 纯仓库维护：修 `package.json` description 的技能基线漂移（曾停在 v7.0.1）、修 README 英文移植说明的拼接损坏、边界段与手册第 5 步对齐（打了 tag 必须发 Release）；自检新增「包描述基线」与「`SKILL.md` 链接完整性」两项断言，删除 v0.3.3 遗留的发布说明 |
| **0.3.4**（本仓库，已发布） | v7.0.2 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 对齐上游 v7.0.2（`brainstorming` 调优、harness 引导修复、SDD helper 修复）；自检新增「脚本清单覆盖率」断言（上游新增 `sdd-repo` 曾被漏检） |
| **0.3.3**（本仓库，已发布） | v7.0.1 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 对齐上游 v7.0.1（writing-skills 与 subagent-driven-development 拆进 references/）；修复整体同步漏删的旧路径文件与一处跨技能断链 |
| **0.3.2**（本仓库，已发布） | v7.0.0 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 修正 Windows 上 `bash` 失败原因的说明（默认 WSL 发行版可能是没有 bash 的 `docker-desktop`），并补上第二种修法 |
| **0.3.1**（本仓库，已发布） | v7.0.0 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 补 Windows 技能脚本调用约定（裸 `bash` 会落到未装发行版的 WSL 桩，改用 `sh` / Git Bash）；自检新增「技能脚本」与「文本整洁」检查 |
| **0.3.0**（本仓库，已发布） | v7.0.0 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 对齐上游 v7.0.0（`brainstorming` 重建）；修 6 个脚本丢失的可执行位 |
| **0.2.1**（本仓库，已发布） | v6.4.2 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 修 `list()` 启动期读取整份技能正文；补回被误删的 `writing-skills/examples/CLAUDE_MD_TESTING.md` |
| **0.2.0**（本仓库，GitHub 安装） | v6.4.2 | DSH ≥ 0.2.0-rc.2（含 Desktop 版） | 15 个技能 + `SessionStart` hook，可用 `dsh-hooks-claude-code` 桥接自动唤起 |
| 0.1.0（npm 上的 `superpowers-dsh`，LayneChai 发布） | v6.3.0 | 早期 DSH | 无 hook、技能数较少；npm 包与本 fork **不同步** |

已知限制与现状（对应仓库 issue）：

- **旧会话看不到新技能**：技能提供者在 **profile 启动时**注册。插件是在会话进行中安装的，则该会话的技能目录已定，需要**重启 profile 并新开一个会话**才能看到（报告 issue #5）。
- **DSH Desktop 启动超时（issue #3）**：报告者用的是 0.1.0，且 30 秒超时是渲染进程未上报启动健康，本仓库无法在本地复现多插件组合下的该现象。可在自己的机器上先做两步定性：
  1. `dsh --profile web --dump-config` 确认只加载了预期插件；
  2. 用本仓库的 `scripts/check.mjs` 与本包的 `test/provider.test.mjs` 验证提供者本身正常（见下）。
  启动期开销已实测：`list()` 只读每个技能 frontmatter 区域（≤16 KB/技能），不会把技能正文读进内存。
- **版本支持信息**：本仓库跟随上游技能基线，DSH 侧只依赖 `ctx.skills` 的提供者协议（`registerProvider` / `list` / `get`），不锁定 DSH 具体版本；若 `dsh --profile <p> --dump-config` 里能看到 `superpowers-dsh` 行，说明层已组合。

自检（零依赖，改完任何东西都建议跑一遍）：

```sh
node scripts/check.mjs        # 技能树 + 移植不变量 + hook + 包清单 + 提供者契约
node test/provider.test.mjs   # 单独跑提供者契约回归测试
```

## 技能列表

| 技能 | 用途 |
| --- | --- |
| `using-superpowers` | 如何查找和使用技能；入口技能 |
| `diagnosing-superpowers` | 复盘一次会话为什么走歪（重复劳动、计划被忽略、耗时与花费异常），并生成给上游维护者的报告 |
| `brainstorming` | 通过协作对话把想法变成设计；新项目、新规划一律先走这一关 |
| `writing-plans` | 根据规格编写全面的实施计划 |
| `executing-plans` | 在当前会话内自己按计划执行（原生执行：任务台账 + 收尾一次整体评审） |
| `subagent-driven-development` | 每个任务派发全新子代理并评审 |
| `dispatching-parallel-agents` | 把独立工作扇出到并行代理 |
| `systematic-debugging` | 先找根因的调试纪律 |
| `test-driven-development` | RED-GREEN-REFACTOR 实施循环 |
| `verification-before-completion` | 声称成功前先拿出证据 |
| `requesting-code-review` | 合并前获得严格评审 |
| `receiving-code-review` | 核实反馈，而不是盲目照做 |
| `finishing-a-development-branch` | 安全地整合已完成的工作 |
| `using-git-worktrees` | 功能开发的隔离工作区 |
| `writing-skills` | 以 TDD 方式编写并验证新技能 |

## 工作原理

- **Bundle 层** —— `cordis.patch.yml` 在 dsh-base 层之上插入一行
  （`- id: superpowers-dsh, name: superpowers-dsh`）。后面的层（profile 的
  `cordis.patch.yml`、`--patch` 叠加）仍可按 id 定位这一行。
- **提供者** —— `lib/index.js` 调用 `ctx.skills.registerProvider(...)`，
  注册一个提供者：
  - `list()` 扫描包内 `skills/` 目录，把每个 `<name>/SKILL.md` 作为候选，
    从 YAML frontmatter 解析出 `name`、`description`、`whenToUse`。
  - `get()` 按需读取候选技能正文，返回完整技能定义，`resourceBase` 指向
    技能所在目录，使相对引用（脚本、提示模板）可以正确解析。
- **零运行时依赖** —— 插件只使用 Node 内置模块，消费注入的 `ctx.skills`
  服务接口。

## 让技能自动唤起（可选）

上游在 Claude Code 上靠 `SessionStart` hook 把 `using-superpowers` 全文注入会话上下文；
插件本身只注册技能目录，**默认不会自动唤起**（模型要先看到目录，再自己决定调 `skill`）。
DSH 带 Claude Code hooks 桥，把下面这段加进 profile 的 `cordis.patch.yml` 就能拿到与上游一致的行为：

```yaml
- insert:
    - id: hooks-claude-code
      name: '@deepseek-ai/dsh-hooks-claude-code'
      config:
        configPath: <本包路径>/hooks/hooks.json
        pluginRoot: <本包路径>
```

```sh
dsh plugin --profile <你的 profile> add @deepseek-ai/dsh-hooks-claude-code@0.2.0-rc.2
```

两点注意：patch 条目必须写成 `insert:` 形式（非 insert 的条目要有 `id` 去改已有行，只有 `name` 会被跳过）；
`hooks/session-start.mjs` 是 Node 实现（全平台可跑，不依赖 bash），输出 `hookSpecificOutput.additionalContext`。

## 移植说明（对比上游 obra/superpowers）

- 去掉了命名空间前缀：`superpowers:brainstorming` → `brainstorming`
  （DSH 技能用裸名称寻址）。
- `using-superpowers` 现在介绍 DSH 的 `skill` 工具，并指向
  `skills/using-superpowers/references/dsh-tools.md`——完整的
  Claude-Code → DSH 工具映射（`pwsh`、`subagent`、`workflow`、`goal` ...）。
- 子代理引用映射到 DSH 的 `subagent` / `subagent_fork` 工具。
- `brainstorming` 的视觉伴侣补充了 Windows 说明：Node 服务
  （`scripts/server.cjs`）全平台可跑；`.sh` 辅助脚本仅限 bash。
- **技能基线：obra/superpowers v7.0.2。** v7.0.1 把 `writing-skills` 与 `subagent-driven-development` 的大文件拆进 `references/`；v7.0.2 调整 `brainstorming`、修 harness 引导与 `subagent-driven-development` 的辅助脚本（新增 `scripts/sdd-repo`，删掉 `systematic-debugging` 下 5 个历史测试文档）。上一版（v6.4.2）把 `executing-plans`
  重写为"原生执行"（任务台账、`task-start` / `task-done` 脚本、收尾整体评审），
  并新增 `diagnosing-superpowers`；本包同步后重放了全部 DSH 适配（去前缀、
  subagent / subagent_fork 说明、指向 dsh-tools.md）。
- v7.0.0 重建了 `brainstorming`（按项目类型分流、新增 `builder-check-prompt.md`、删除 `spec-document-reviewer-prompt.md`），并修了 Windows 下的 hook 调用；本包同步后重放了 DSH 适配（去前缀 4 处、脚本可执行位对齐上游 `100755`）。
- 上游按 harness 分发的工具参考（Claude Code / Codex / Pi / Antigravity /
  Hermes / Muse）未随包分发，本包只带 DSH 映射 `references/dsh-tools.md`。

## 每周自动维护

本仓库自带一套自维护流程，每周由本机计划任务触发一次，也可以手动跑：

- `scripts/check.mjs` —— 零依赖自检（20 项）：技能树完整性、README 技能表覆盖（双语各一遍）、frontmatter 只含单行标量、命名空间前缀残留、冲突标记、hook 可执行性、包清单、版本与发布产物一致性、包描述里的技能基线、`package.json` 规范化排版、脚本清单覆盖率、技能脚本语法、文本控制字符、`skills/` 下全部 Markdown 的链接完整性（剥掉围栏代码块、引用块围栏与行内 code span 后再扫，含 `<带 空格.md>` 目标）、提供者契约回归测试。
  改动前后都该跑，退出码 0 才算过（维护任务把它当作 TDD 的测试入口）。
- `scripts/pack.mjs` —— 打包发布产物：`npm pack` 之后在压缩包里重写条目（文本转 LF、shell 脚本补 0o755），再写回仓库根目录并删掉旧包。**发布周用它代替裸 `npm pack`**，否则 Windows 上打出的包 73 个文本文件是 CRLF、9 个 shebang 脚本没有可执行位（4c-2 断言会拦下这两种）。`--dry-run` 只报告不落盘。
- `test/provider.test.mjs` —— 提供者契约回归测试（`node:test`，无依赖）：`list()` 必须按 frontmatter 大小计费而不是技能正文大小，`get()` 必须返回完整正文与目录资源基。
- `test/check-assertions.test.mjs` —— 自检自身的回归测试（14 例）：把整棵树复制到临时目录、施加一处真实会发生的坏改动（断链、围栏/引用围栏/行内 code span 里的假链接、多行 frontmatter、README 漏登记技能、README 里硬编码版本号漂移、tarball 条目变回 CRLF 或丢可执行位、`package.json` 挤行），断言 `check.mjs` 必须失败并指向那一处；并用「干净副本必须通过」当对照，防止断言退化成误报机器。手动跑：`node test/check-assertions.test.mjs`——**不要挂进 check.mjs**，它自己会复制整树再跑 check，挂进去就递归了。
- `.maintenance/weekly-task.md` —— 维护手册，执行 agent 的唯一依据：体检 → 处理 PR/issue → 修 bug → 与上游对齐 → 出报告。
- `.maintenance/state.md` —— 上游对齐基线（当前 v7.0.2），维护任务据此判断有没有增量。
- `scripts/weekly-maintenance.ps1` —— 驱动脚本，用 headless dsh 跑维护手册；日志落 `.maintenance/logs/`（已 gitignore），
  报告落 `.maintenance/reports/`。
- 计划任务名：`superpowers-dsh-weekly-maintenance`（每周日 **10:00**，Asia/Shanghai，由 DSH 计划任务触发）。
  Windows 上同名 schtasks 条目只是同一脚本的手动驱动，**当前处于 Disabled**，不要把它当触发器。

手动跑一次：

```powershell
pwsh -File scripts/weekly-maintenance.ps1
```

边界：维护任务只在分支上动手并开 PR，**不直接 push main、不引入运行时依赖**。
版本更新的周按手册第 5 步走完整条发布链（升版本 → `node scripts/pack.mjs` → 仓库只留最新 tgz → 合并后打 tag + 发 Release，
**打了 tag 必须发 Release**）；没有版本更新的周不动版本号、不打 tag。合并上游新 tag 后更新 `.maintenance/state.md` 的基线。

## 与上游同步

本仓库已配置三个 remote：`origin`（本 fork）、`source`（LayneChai 的移植仓库）、
`upstream`（obra/superpowers）。下次同步上游新版：

```sh
git fetch upstream --tags
git diff --stat v7.0.2 <新 tag> -- skills    # 先看改动面
```

然后以上游新 tag 为底重放 DSH 适配：去掉 `superpowers:` 命名空间前缀、
补 `**Note:** On the DeepSeek Harness ...` 说明、裁掉非 DSH 的 references。
`vendor` 分支保留着上一轮的合并过程（v6.3.0 基准 → 0.1.0 移植态 → v6.4.2 合并），
可作为下次同步的模板。

## 添加自己的技能

往包里放一个新的 `skills/<kebab-name>/SKILL.md` 即可——它必须以 YAML
frontmatter 开头（`name` + `description`，可选 `whenToUse`）。无需改任何
代码：`list()` 会自动发现它。

## 许可证

MIT。技能内容改编自
[obra/superpowers](https://github.com/obra/superpowers)（MIT），© Jesse Vincent
及贡献者。
