# 上游对齐基线

本文件是「与上游对齐」这一个动作的唯一事实来源：维护任务读它来判断有没有增量。

- 上游仓库：https://github.com/obra/superpowers
- **已对齐的上游 tag：v7.0.2**（commit `22f0b46`）
- 本仓库发布版本：**v0.3.5**（2026-11-22 发布）；**v0.3.6** 已备版本，待合并后打 tag
- `package.json` 版本：**0.3.6**
- 建立基线：2026-10-02（2026-10-03 / 10-04 / 10-11 复核与推进）

## 对齐方式（重放规则）

以上游该 tag 的 `skills/` 树为底，重放 DSH 适配：

1. 去掉命名空间前缀：`superpowers:<skill>` → `<skill>`
2. `executing-plans` 保留 `**Note:** On the DeepSeek Harness ...` 段；`using-superpowers` 保留
   「Invoking skills on DSH」段并指向 `references/dsh-tools.md`
3. 删除上游按 harness 分发的 references（`claude-code` / `codex` / `gemini` / `hermes` /
   `pi` / `antigravity` / `muse`-tools.md），只保留 `dsh-tools.md`
4. 上游新增的技能与脚本一并纳入，并补进 README 技能表
5. 脚本可执行位与上游一致（`100755`）——POSIX 上 `./task-brief` 之类的直接调用依赖它，Windows 无影响但不要丢
6. Windows 上技能脚本经 Git Bash 调用（`sh scripts/x`）：裸 `bash` 会落到未装发行版的 WSL 桩，裸路径也没有 shebang —— 见 `references/dsh-tools.md`
7. 完成后 `node scripts/check.mjs` 必须 0 失败

## 变更记录

| 日期 | 上游 tag | 本仓库版本 | 备注 |
| --- | --- | --- | --- |
| 2026-10-02 | v6.4.2 | 0.2.0 | 首次建立基线（自 v6.3.0 对齐至 v6.4.2） |
| 2026-10-03 | v6.4.2 | 0.2.1 | 上游无新 tag（v6.4.2 即 upstream/main tip），无对齐动作；0.2.1 仅为本仓库修复的版本准备，未打 tag |
| 2026-10-11 | v7.0.0 | 0.3.0 | 上游发布 v7.0.0（brainstorming 重建、Windows hook 修复、Antigravity manifest）；对齐 8 个技能文件、去前缀 4 处、修 6 个脚本可执行位；版本准备 0.3.0 并清理历史 tarball（只留最新）；手册改为「版本更新周必须打包 + 打 tag + 发 Release」，并新增「发布产物」断言 |
| 2026-10-11 (2) | v7.0.0 | 0.3.1 | 补 Windows 技能脚本调用约定（`sh`/Git Bash）；自检新增「技能脚本」「文本整洁」两项断言（后者抓到 README 里被误写的退格符）；8 个 helper 语法通过、`task-start`/`task-done` 端到端实测跑通 |
| 2026-10-11 (3) | v7.0.0 | 0.3.2 | 修正 `bash` 失败原因的描述：WSL 已安装、默认发行版是无 bash 的 `docker-desktop`（并非"未安装发行版"）；补 `wsl --set-default Ubuntu` 修法与取舍说明（作者指出后复核更正） |
| 2026-11-15 | v7.0.2 | 0.3.4 | 上游发布 v7.0.2（brainstorming 调优、harness 引导修复、SDD helper 修复）：同步 13 改 / 1 增（`scripts/sdd-repo`）/ 5 删（`systematic-debugging` 历史测试文档），重放去前缀 22 处与 `executing-plans` 的 DSH Note 块；自检新增「脚本清单覆盖率」断言，修掉上游新增 helper 被漏检的盲区（8 → 9 个脚本受检）；v0.3.3 已发布 |
| 2026-10-04 | v6.4.2 | 0.2.1 | 上游无变化（`v6.4.2..upstream/main` = 0 提交）；同步发布事实：v0.2.1 已于 2026-10-03 发布，tag → `b56932a` |
| 2026-11-22 | v7.0.2 | 0.3.5 | 上游无新 tag（`v7.0.2..upstream/main` = 0 提交）；本轮纯仓库维护走 patch 位：修 `package.json` description 的技能基线漂移（v7.0.1 → v7.0.2）、修 README 英文移植说明的拼接损坏、把边界段与手册第 5 步对齐（打 tag 必发 Release）、自检新增「包描述基线」与「`SKILL.md` 链接完整性」两项断言、删除 v0.3.3 遗留的 `.release-notes-033.md` |
| 2026-11-29 | v7.0.2 | 0.3.5 | 上游无新 tag（`v7.0.2..upstream/main` = 0 提交），`skills/` 未动；本轮只加固自检与维护链路，**不升版、不打 tag**（改动全在 `scripts/` / `test/` / README，不在 `files` 打包面内，升版产物与 0.3.5 运行时内容一致）：`package.json` 挤行（`"homepage"…,  "license"…` 同行，JSON 合法故 14 项断言全绿）修好并补「规范化排版」断言；新增「README 技能表覆盖（双语）」「frontmatter 单行标量」断言；4f 链接完整性从只扫 `SKILL.md` 扩到 `skills/**/*.md`（剥离围栏与行内 code 后 7 文件 21 条全可达）；修 `node:test` 输出解析（实际是 `ℹ pass N`，原正则只认 TAP `# pass N`，断言数恒 undefined）；新增 `test/check-assertions.test.mjs` 当自检自身的回归测试；`weekly-maintenance.ps1` 的 prompt 去掉「不要自动发 Release」，与手册第 5 步对齐 |
| 2026-12-06 | v7.0.2 | 0.3.6 | 上游无新 tag（`v7.0.2..upstream/main` = 0 提交，tip 仍是 `22f0b46`），`skills/` 未动；本轮修的是**发布产物本身**：Windows 上裸 `npm pack` 打出的 tarball 里 73 个文本文件是 CRLF（`sh` 下 `[ "$a" = "b" ]` 的比较值带 `\r` 恒假）、9 个 shebang 脚本是 644（POSIX 上 `./task-brief` 直接 Permission denied），与重放规则第 5 条「脚本可执行位 100755」相悖且自 0.3.0 起一直存在；新增 `scripts/pack.mjs`（npm pack → 归一 EOL/权限 → 压平 gzip 头 → 写回并删旧包，同一输入两次打包 SHA256 一致）与共享模块 `scripts/tar.mjs`（检查与打包共用同一份 tar 判据，避免各写一份再漂），自检新增「打包内容」「README 版本引用」两项断言（18 → 20 项）；修 README 双语 6 处硬编码版本号漂移，headless 安装示例不再写成裸包名（那是 npm 上 LayneChai 的 0.1.0 / 技能基线 v6.3.0），维护手册第 5 步改指 `node scripts/pack.mjs`、第 4 步示例 tag 去掉过期的 v6.4.2 |