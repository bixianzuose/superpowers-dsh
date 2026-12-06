#!/usr/bin/env node
// 仓库自检：技能树完整性 + DSH 移植不变量 + hook 可用性。
// 退出码 0 = 全部通过；非 0 = 有失败项（失败项打印在 FAIL 行）。
// 这是维护任务与人工改动的共同验收入口，不依赖任何第三方包。
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
// tar 判据与 scripts/pack.mjs 共用一份：打包认为归一了、自检认为没归一这类漂移，
// 只能靠两边同源消除。
import { readEntries, isShellScript } from './tar.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const warnings = []
const passes = []
const bad = (m) => failures.push(m)
const warn = (m) => warnings.push(m)
const ok = (m) => passes.push(m)

const TEXT_EXT = new Set(['.md', '.mjs', '.cjs', '.js', '.json', '.yml', '.yaml', '.sh', '.ts', '.html', '.dot', '.txt'])
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name)
  if (e.isDirectory()) return e.name === '.git' || e.name === 'node_modules' ? [] : walk(p)
  return [p]
})

// ---- 1. 技能树 ----
const EXPECTED_SKILLS = 15
const skillsDir = join(root, 'skills')
const dirs = readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
if (dirs.length !== EXPECTED_SKILLS) bad(`skills/ 下目录数 ${dirs.length}，期望 ${EXPECTED_SKILLS}`)
for (const d of dirs) {
  const file = join(skillsDir, d, 'SKILL.md')
  if (!existsSync(file)) { bad(`${d}: 缺 SKILL.md`); continue }
  const text = readFileSync(file, 'utf8')
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!front) { bad(`${d}: 缺 YAML frontmatter`); continue }
  const name = /(?:^|\n)name:[ \t]*(.+)/.exec(front[1])?.[1]?.trim()
  const desc = /(?:^|\n)description:[ \t]*(.+)/.exec(front[1])?.[1]?.trim()
  if (!name) bad(`${d}: frontmatter 缺 name`)
  else if (name !== d) bad(`${d}: frontmatter name="${name}" 与目录名不符`)
  if (!desc || desc.length < 20) bad(`${d}: description 缺失或过短`)
}
ok(`技能树：${dirs.length} 个技能，frontmatter 齐备`)

// ---- 1b. README 技能表覆盖 ----
// 上游新增/改名技能时，state.md 的重放规则要求「新技能补进 README」——没有断言就会漏。
// 两份 README 各自独立校验（英文版不是中文版的镜像，历史上漂过）。
for (const readme of ['README.md', 'README.en.md']) {
  const file = join(root, readme)
  if (!existsSync(file)) { bad(`${readme} 缺失`); continue }
  const text = readFileSync(file, 'utf8')
  const undocumented = dirs.filter((d) => !text.includes(`\`${d}\``))
  if (undocumented.length) bad(`${readme} 未登记技能：${undocumented.join(', ')}`)
  else ok(`README 覆盖：${readme} 登记全部 ${dirs.length} 个技能`)
}

// ---- 1c. frontmatter 只允许单行标量 ----
// lib/index.js 的 parseFrontmatter 只认 `key: value` 单行形式（/^([A-Za-z][\w-]*):\s*(.*)$/），
// 遇到 YAML 块标量（`description: |` / `>`）会把 "|" 当成值 ⇒ 技能描述在提供者列表里变成一根竖线。
// 上游随时可能改用块标量，必须在同步时当场发现，而不是让它静默坏掉。
const blockScalars = []
for (const d of dirs) {
  const file = join(skillsDir, d, 'SKILL.md')
  if (!existsSync(file)) continue
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))?.[1]
  if (!front) continue
  for (const m of front.matchAll(/^([A-Za-z][\w-]*):[ \t]*([|>][+-]?)[ \t]*$/gm)) blockScalars.push(`${d}: ${m[1]}: ${m[2]}`)
  // 普通多行 plain scalar（`description: one line` + 缩进续行）同样会被解析器静默丢掉后半截。
  for (const m of front.matchAll(/^([A-Za-z][\w-]*):.*\n([ \t]+\S[^\n]*)/gm)) blockScalars.push(`${d}: ${m[1]} 续行 "${m[2].trim().slice(0, 40)}"`)
}
if (blockScalars.length) bad(`frontmatter 使用块标量/多行值，提供者解析器只支持单行标量（会静默把 "|" 当值）：${blockScalars.join('; ')}`)
else ok('frontmatter 字段：全部单行标量（与 lib/ 解析器契约一致）')

// ---- 1d. README 里出现的版本号必须等于 package.json ----
// 2026-12-06 实测：README 里 6 处硬编码版本号（tarball 文件名示例 4 处、"不是本仓库的 X" 2 处）
// 在 0.3.5 → 0.3.6 时全部漂了，用户照着复制装到的是旧包。版本号散落在文档里就会漂，
// 漂了要有人当场发现——这条断言就是那个人。
{
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
  const drift = []
  for (const readme of ['README.md', 'README.en.md']) {
    const file = join(root, readme)
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const patterns = [
      /superpowers-dsh-(\d+\.\d+\.\d+)\.tgz/g,
      /(?:不是本仓库的|not this repo's)\s*(\d+\.\d+\.\d+)/g
    ]
    for (const re of patterns) {
      for (const m of text.matchAll(re)) {
        if (m[1] !== version) drift.push(`${readme}: ${m[0]}`)
      }
    }
  }
  if (drift.length) bad(`README 里的版本号与 package.json ${version} 不一致：${drift.join('; ')}`)
  else ok('README 版本引用：tarball 文件名与 npm 包版本说明均与 package.json 一致')
}

// ---- 2. 不变量：无命名空间前缀 / 无冲突标记 ----
const scoped = ['skills', 'hooks']
let prefixHits = 0
let conflictHits = 0
for (const sub of scoped) {
  for (const f of walk(join(root, sub))) {
    if (!TEXT_EXT.has(extname(f))) continue
    const t = readFileSync(f, 'utf8')
    if (/superpowers:[a-z]/.test(t)) { bad(`${f.replace(root + '\\', '')}: 残留命名空间前缀 superpowers:`); prefixHits++ }
    if (/^(<<<<<<<|>>>>>>>)/m.test(t)) { bad(`${f.replace(root + '\\', '')}: 残留合并冲突标记`); conflictHits++ }
  }
}
if (!prefixHits) ok('不变量：无 superpowers: 命名空间前缀残留')
if (!conflictHits) ok('不变量：无合并冲突标记')

// ---- 3. hook ----
const hooksJson = join(root, 'hooks', 'hooks.json')
if (!existsSync(hooksJson)) bad('hooks/hooks.json 缺失')
else {
  try {
    const cfg = JSON.parse(readFileSync(hooksJson, 'utf8'))
    if (!cfg.hooks?.SessionStart?.length) bad('hooks.json 未声明 SessionStart')
    else ok('hook 配置：SessionStart 已声明')
  } catch (e) { bad(`hooks.json 不是合法 JSON: ${e.message}`) }
}
const hookScript = join(root, 'hooks', 'session-start.mjs')
if (!existsSync(hookScript)) bad('hooks/session-start.mjs 缺失')
else {
  try {
    const out = execFileSync(process.execPath, [hookScript], { encoding: 'utf8', timeout: 20000 })
    const payload = JSON.parse(out)
    const ctx = payload?.hookSpecificOutput?.additionalContext
    if (typeof ctx !== 'string' || ctx.length < 1000) bad(`hook 输出异常：additionalContext 长度 ${ctx?.length ?? 'null'}`)
    else if (!ctx.includes('<EXTREMELY-IMPORTANT>')) bad('hook 输出缺少 <EXTREMELY-IMPORTANT> 包装')
    else ok(`hook 可执行：注入 ${ctx.length} 字符`)
  } catch (e) { bad(`hook 执行失败: ${e.message}`) }
}

// ---- 4. 包清单 ----
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
for (const need of ['lib', 'skills', 'hooks']) {
  if (!pkg.files?.includes(need)) bad(`package.json files 缺 "${need}"（打包会漏）`)
}
if (!/^\d+\.\d+\.\d+$/.test(pkg.version ?? '')) bad(`package.json version 不是语义化版本: ${pkg.version}`)
if (!pkg.dsh?.bundle?.patch) bad('package.json 缺 dsh.bundle.patch（不会成为 profile 层）')
ok(`包清单：${pkg.name}@${pkg.version}`)

// ---- 4b. 版本一致性 ----
// state.md 必须记录当前 package.json 的版本，并单独记录「已发布版本」。
// 2026-10-11 修正：原断言要求「发布版本 == package.json.version」，在「版本已准备但未发布」的
// 窗口期必然误报（package.json 已备到 0.3.0，而最近发布的是 0.2.1），故拆成两行分别校验。
const stateFile = join(root, '.maintenance', 'state.md')
if (!existsSync(stateFile)) bad('.maintenance/state.md 缺失')
else {
  const stateText = readFileSync(stateFile, 'utf8')
  const released = /本仓库发布版本：\*\*v?([\d.]+)\*\*/.exec(stateText)?.[1]
  const inPkgJson = /`package\.json` 版本：\*\*v?([\d.]+)\*\*/.exec(stateText)?.[1]
  if (!released) bad('state.md 缺「本仓库发布版本」记录')
  else if (!inPkgJson) bad('state.md 缺「package.json 版本」记录')
  else if (inPkgJson !== pkg.version) bad(`state.md 记录的 package.json 版本 ${inPkgJson} 与实际 ${pkg.version} 不一致`)
  else ok(`版本一致：package.json ${pkg.version}（已发布 v${released}）`)
}
// 4b-2. 包描述里的技能基线与基线真源一致
// package.json 的 description 里写死了「skills baseline vX.Y.Z」。它不在任何断言覆盖内，
// 2026-11-22 实测已漂移：state.md 已到 v7.0.2，description 还停在 v7.0.1。
// 取 state.md 作为基线真源（它就是「上游对齐」的唯一事实来源）。
if (existsSync(stateFile)) {
  const stateBaseline = /已对齐的上游 tag：v?([\d.]+)/.exec(readFileSync(stateFile, 'utf8'))?.[1]
  const descBaseline = /skills baseline v(\d+\.\d+\.\d+)/.exec(pkg.description ?? '')?.[1]
  if (!stateBaseline) bad('.maintenance/state.md 缺「已对齐的上游 tag」记录')
  else if (!descBaseline) bad('package.json description 未声明技能基线（"skills baseline vX.Y.Z"）')
  else if (descBaseline !== stateBaseline) bad(`package.json description 的技能基线 v${descBaseline} 与 state.md 基线 v${stateBaseline} 不一致`)
  else ok(`包描述基线：description 技能基线 v${descBaseline} 与 state.md 一致`)
}

// ---- 4b-3. package.json 规范化格式 ----
// JSON 合法不等于格式健康：2026-11-29 实测第 25 行是两个字段挤在一起的
// "<homepage>…,  <license>…"，diff 里看不出、review 抓不到，直到有人手改那一块。
// 规则：文件内容（EOL 归一后）必须等于 JSON.stringify(parsed, null, 2) + 换行。
{
  // 带 BOM 的文件 JSON.parse 能过，但逐字节比对必然不等——先剥 BOM 再比，避免把 BOM 误判成排版错误。
  const pkgRaw = readFileSync(join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, '')
  const canonical = `${JSON.stringify(pkg, null, 2)}\n`
  if (pkgRaw.replace(/\r\n/g, '\n') !== canonical) bad('package.json 排版不规范（应等于 JSON.stringify(…, null, 2)，常见成因：字段挤在同一行 / 多余缩进）')
  else ok('package.json：排版规范（2 空格缩进、一行一字段）')
}

// ---- 4c. 发布产物 ----
// 仓库只保留当前版本的 tarball（发布走 GitHub Release 附件，历史包不该堆在 git 里）。
const tgzs = readdirSync(root).filter((f) => /^superpowers-dsh-\d+\.\d+\.\d+\.tgz$/.test(f))
if (tgzs.length === 0) bad('仓库缺少当前版本的 tarball（Release 附件需要它）')
else if (tgzs.length > 1) bad(`仓库内有 ${tgzs.length} 个 tarball，只应保留最新版：${tgzs.join(', ')}`)
else if (!tgzs[0].includes(`-${pkg.version}.tgz`)) bad(`tarball ${tgzs[0]} 与 package.json 版本 ${pkg.version} 不一致`)
else ok(`发布产物：${tgzs[0]}（仅此一份）`)

// ---- 4c-2. 发布产物内容规约（EOL / 可执行位）----
// 4c 只校验了 tarball 的文件名。2026-12-06 实测 superpowers-dsh-0.3.5.tgz 的内情：
//   · 83 个条目 mode 全是 644，含 9 个 shell shebang 脚本 ⇒ POSIX 用户 `./task-brief` 直接 Permission denied
//   · 73 个文本文件是 CRLF（打包机 core.autocrlf=true）⇒ sh 里 `if [ "$a" = "b" ]` 的比较值带 \r，恒假
// 两种都是「发布物坏了、仓库里看不出来」的类型（git index 全是 LF、模式 100755 也对），
// 只有解包检查才拦得住。打包走 scripts/pack.mjs（它在压缩后重写条目的 EOL 与权限）。
if (tgzs.length === 1) {
  const tgzPath = join(root, tgzs[0])
  let entries = null
  try { entries = readEntries(gunzipSync(readFileSync(tgzPath))) } catch (e) { bad(`${tgzs[0]} 解包失败: ${e.message}`) }
  if (entries) {
    const crlfInTgz = entries
      .filter((e) => TEXT_EXT.has(extname(e.name)) && e.body.includes(0x0d))
      .map((e) => e.name)
    // 只对 shell 家族断言可执行位：它们是「可以直接 ./x 执行」的那一类（上游 100755）。
    // node 脚本（hooks/session-start.mjs、check.mjs、render-graphs.js）一律按 `node x` 调用，
    // 可执行位不影响使用，上游自己也保持 100644 —— 一起断言只会制造假红。
    const noExec = entries
      .filter((e) => isShellScript(e.body) && (e.mode & 0o111) === 0)
      .map((e) => e.name)
    if (crlfInTgz.length) bad(`${tgzs[0]} 内有 ${crlfInTgz.length} 个文本文件是 CRLF（打包前请用 scripts/pack.mjs，或在 POSIX 打包）：${crlfInTgz.slice(0, 6).join(', ')}${crlfInTgz.length > 6 ? ' …' : ''}`)
    if (noExec.length) bad(`${tgzs[0]} 内 ${noExec.length} 个 shebang 脚本没有可执行位（mode 644）：${noExec.join(', ')}`)
    if (!crlfInTgz.length && !noExec.length) ok(`打包内容：${entries.length} 个条目，文本全 LF、${entries.filter((e) => isShellScript(e.body)).length} 个 shell 脚本带可执行位`)
  }
}
// 工作区 EOL 只告警：autocrlf=true 的老克隆在重新 checkout 前必然是 CRLF，不该让自检判死。
{
  const crlfWorktree = []
  for (const f of walk(root)) {
    const rel = f.slice(root.length + 1).split('\\').join('/')
    if (rel.startsWith('.git/') || rel.startsWith('node_modules/')) continue
    if (!TEXT_EXT.has(extname(f))) continue
    if (readFileSync(f).includes(0x0d)) crlfWorktree.push(rel)
  }
  // 只是告警：发布物由 scripts/pack.mjs 归一为 LF，工作区 CRLF 不影响 tarball；
  // 彻底归一要重新 checkout 全树，属于需要人拍板的动作，不在这里替用户做。
  if (crlfWorktree.length) warn(`工作区有 ${crlfWorktree.length} 个文本文件是 CRLF（core.autocrlf=true 造成；tarball 由 scripts/pack.mjs 归一，不受影响）`)
  else ok('工作区 EOL：全部文本文件为 LF')
}
// ---- 4d. 技能脚本可执行性 ----
// 技能正文用 `bash scripts/<name>` 或裸路径调用这些 helper。Windows 上没有 shebang，
// 且 PATH 里的 bash 可能是不含发行版的 WSL 桩，所以这里校验：能找到 Git Bash 就逐个做
// 语法检查；找不到只告警（环境问题不该让自检判死，手册要靠退出码判断仓库健康状况）。
function findBash() {
  if (process.platform !== 'win32') return 'bash'
  for (const c of ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files\\Git\\usr\\bin\\bash.exe']) {
    if (existsSync(c)) return c
  }
  return null
}
const bashHelpers = [
  'skills/brainstorming/scripts/start-server.sh',
  'skills/brainstorming/scripts/stop-server.sh',
  'skills/executing-plans/scripts/task-start',
  'skills/executing-plans/scripts/task-done',
  'skills/subagent-driven-development/scripts/sdd-repo',
  'skills/subagent-driven-development/scripts/sdd-workspace',
  'skills/subagent-driven-development/scripts/task-brief',
  'skills/subagent-driven-development/scripts/review-package',
  'skills/systematic-debugging/find-polluter.sh'
]
// 清单覆盖率：skills/ 下每个 bash shebang 脚本都必须登记 —— 上游新增脚本时清单容易漏改，
// 漏了就等于新脚本静默逃过语法检查（2026-11-15 同步 v7.0.2 时 sdd-repo 就是这样漏的）。
const bashShebangs = walk(skillsDir)
  .filter((f) => {
    const buf = readFileSync(f)
    if (buf[0] !== 0x23 || buf[1] !== 0x21) return false
    const line = buf.toString('utf8', 0, Math.min(buf.length, 80)).split('\n')[0]
    return /(?:^|\/)(?:env\s+)?(?:ba|da)?sh\b/.test(line)
  })
  .map((f) => f.slice(root.length + 1).split('\\').join('/'))
const missingFromList = bashShebangs.filter((f) => !bashHelpers.includes(f))
const staleInList = bashHelpers.filter((f) => !bashShebangs.includes(f))
if (missingFromList.length) bad(`bash 脚本未登记进语法检查清单：${missingFromList.join(', ')}`)
else if (staleInList.length) bad(`语法检查清单登记了不存在或非 bash 脚本：${staleInList.join(', ')}`)
else ok(`脚本清单：${bashShebangs.length} 个 bash 脚本全部登记`)
const bash = findBash()
if (!bash) {
  warn('未找到可用的 bash —— Windows 上技能脚本需要 Git Bash；技能正文里的 `bash scripts/x` 应改用 `sh scripts/x` 或 Git Bash 绝对路径')
} else {
  let broken = 0
  for (const rel of bashHelpers) {
    const file = join(root, ...rel.split('/'))
    if (!existsSync(file)) { bad(`${rel} 缺失`); broken++; continue }
    try {
      execFileSync(bash, ['-n', file], { encoding: 'utf8', timeout: 20000 })
    } catch (e) {
      bad(`${rel} 语法检查失败: ${String(e.stderr || e.message).split('\n')[0]}`)
      broken++
    }
  }
  if (!broken) ok(`技能脚本：${bashHelpers.length} 个 bash helper 语法通过（${bash === 'bash' ? 'PATH 上的 bash' : 'Git Bash'}）`)
}
// ---- 4e. 文本整洁（不可见字符）----
// 控制字符写进文件后 diff 里看不见，肉眼 review 抓不到：
// 2026-10-11 实测——用 PowerShell 双引号字符串写 `` `brainstorming` `` 时，`` `b `` 被转义成退格符(0x08)，
// README 里留下了 "rainstorming"。
const textExts = new Set(['.md', '.mjs', '.js', '.cjs', '.json', '.yml', '.yaml', '.sh'])
const strayControl = []
const walkText = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) { walkText(full); continue }
    if (!textExts.has(extname(entry.name))) continue
    const buf = readFileSync(full)
    for (let i = 0; i < buf.length; i++) {
      const b = buf[i]
      if (b < 0x09 || b === 0x0b || b === 0x0c || (b >= 0x0e && b < 0x20)) {
        strayControl.push(`${full.slice(root.length + 1)} @${i} (0x${b.toString(16)})`)
        break
      }
    }
  }
}
walkText(root)
if (strayControl.length) bad(`文本文件含控制字符：${strayControl.join('; ')}`)
else ok('文本整洁：无控制字符（退格 / 响铃等）')
// ---- 5. 提供者契约（回归测试）----
// list() 的发现过程必须按 frontmatter 大小计费，而不是按技能正文大小；
// 这是 profile 启动成本与 issue #3（renderer 启动超时）直接相关的回归面。
const testFile = join(root, 'test', 'provider.test.mjs')
if (!existsSync(testFile)) bad('test/provider.test.mjs 缺失（提供者契约回归测试）')
else {
  try {
    const out = execFileSync(process.execPath, [testFile], {
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --no-warnings`.trim() }
    })
    // node:test 的 TAP 报告给 "# pass N"，spec 报告给 "ℹ pass N" —— 两种都要认，
    // 否则数字永远是 undefined，断言就等于没测（只靠退出码兜底）。
    const passLine = /^(?:#|ℹ)\s*pass (\d+)$/m.exec(out)?.[1]
    const failLine = /^(?:#|ℹ)\s*fail (\d+)$/m.exec(out)?.[1]
    if (failLine !== undefined && failLine !== '0') bad(`提供者契约测试失败 ${failLine} 项（见 node ${testFile} 输出）`)
    else ok(`提供者契约：list() 有界读取 + get() 正文完整${passLine ? `（${passLine} 项断言）` : ''}`)
  } catch (e) {
    const detail = `${e.stdout ?? ''}${e.stderr ?? ''}`
      .split('\n')
      .map((line) => (line.length > 160 ? `${line.slice(0, 160)}…` : line))
      .slice(-6)
      .join(' | ')
    bad(`提供者契约测试未通过: ${detail || e.message}`)
  }
}

// ---- 4f. 链接完整性（skills/ 下全部 Markdown）----
// 同步上游时最容易留下的伤是断链：整树 checkout 会保留已删文件，references 被裁掉后
// 正文里的相对链接就指向空气。2026-11-29 之前只扫 skills/*/SKILL.md（18 条），
// 而 agent 真正会顺着读下去的 references/ 一条都没测。
// 扫全仓前必须先剥掉**围栏代码块**与**行内 code span**：anthropic-best-practices.md 里
// 那些 FORMS.md / OOXML.md 是示例目录树的正文，剥掉后全仓实测 0 断链（不剥会 15 条假红）。
// 围栏要按「长度配对」剥：示例里常出现 ```` 包住 ``` 的嵌套写法，简单的非贪婪配对会配错。
function stripCode(text) {
  const kept = []
  let fence = null
  for (const line of text.split('\n')) {
    // CommonMark：围栏缩进 ≤3 空格；闭合围栏不允许带 info string，且长度不短于开启围栏。
    // 示例文件里 4 空格缩进的 ```bash 属于「围栏内的内容」，不能当围栏边界（否则整块被过早切断/漏掉）。
    // 引用块里的围栏（`> \`\`\``）在渲染上同样是代码块，先去掉引用前缀再判断。
    // 缩进 ≥4 空格的行不当围栏：那是缩进代码块或列表续行，列表里嵌的链接是真实内容，误剥会吞掉真断链。
    const probe = line.replace(/^(?:[ \t]*>[ \t]?)+/, '')
    const open = /^ {0,3}(`{3,}|~{3,})([^`]*)\r?$/.exec(probe)
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*\r?$/.exec(probe)
      if (close && close[1][0] === fence.ch && close[1].length >= fence.n) fence = null
      continue
    }
    if (open) { fence = { ch: open[1][0], n: open[1].length }; continue }
    kept.push(line)
  }
  // 未闭合的围栏会把文件剩余部分整段吞掉（断链就此静默逃检）——必须喊出来，不能默默算过。
  return { body: stripInlineCode(kept.join('\n')), unclosed: fence !== null }
}
// 行内 code span 的反引号可以成串（``a \`b\` c``），必须按「同长度反引号配对」剥；
// 只按单个反引号配对时，双反引号 span 里的链接目标会被当成真链接扫（假红）。
function stripInlineCode(text) {
  return text.replace(/(`+)(?!`)([\s\S]*?)\1(?!`)/g, '')
}
let linkChecked = 0
let linkFiles = 0
const brokenLinks = []
for (const file of walk(skillsDir)) {
  if (extname(file) !== '.md') continue
  const rel = file.slice(root.length + 1).split('\\').join('/')
  const { body: text, unclosed } = stripCode(readFileSync(file, 'utf8'))
  if (unclosed) warn(`${rel}: 存在未闭合的代码围栏，其后内容未参与链接检查`)
  let found = false
  // 目标可以写成 <带 空格.md>（CommonMark 允许），不加分支会把 "<my" 当成目标扫出必然断链。
  for (const m of text.matchAll(/\[[^\]]*\]\((?:<([^>]*)>|([^)\s]+))\)/g)) {
    let target = m[1] ?? m[2]
    if (/^(?:https?:|mailto:|#)/.test(target)) continue
    target = target.split('#')[0]
    if (!target) continue
    linkChecked++
    found = true
    if (!existsSync(join(dirname(file), target))) brokenLinks.push(`${rel} -> ${target}`)
  }
  if (found) linkFiles++
}
if (brokenLinks.length) bad(`skills/ 下 Markdown 相对链接断链：${brokenLinks.join('; ')}`)
else ok(`链接完整性：${linkFiles} 个 Markdown 文件共 ${linkChecked} 条相对链接均可达`)

// ---- 输出 ----
for (const p of passes) console.log(`PASS  ${p}`)
for (const w of warnings) console.log(`WARN  ${w}`)
for (const f of failures) console.log(`FAIL  ${f}`)
console.log(`\n${passes.length} passed, ${failures.length} failed${warnings.length ? `, ${warnings.length} warning(s)` : ''}`)
process.exit(failures.length ? 1 : 0)