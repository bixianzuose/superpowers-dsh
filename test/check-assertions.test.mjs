// 自检断言自身的回归测试（meta-test）。
//
// Why this exists: check.mjs 是维护任务的唯一验收入口，但它自己的断言没有被测过——
// 2026-11-29 实测 "homepage": "...",  "license": "MIT" 挤在同一行，JSON 合法、
// 14 项断言全绿，格式已经坏了却没人知道。断链扫描同理：只扫 skills/*/SKILL.md（18 条），
// references/ 下真正被 agent 读到的相对链接一条都没测。
//
// 纪律：把仓库整棵树复制进临时目录，对副本施加一处**会真实发生的坏改动**，再跑 check.mjs，
// 断言它必须失败且失败信息指向那一处；并用「干净副本必须通过」当对照，
// 防止「断言永远失败」式的假绿。
//
// Run: node test/check-assertions.test.mjs
// （node 24 上 `node --test test/` 会把目录当模块解析，报 Cannot find module …\test）
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, readFileSync } from 'node:fs'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join, dirname, relative, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const SKIP = ['.git', 'node_modules', join('.maintenance', 'logs'), join('.maintenance', 'reports')]

async function withRepoCopy(run) {
  const root = await mkdtemp(join(tmpdir(), 'spdsh-check-'))
  try {
    cpSync(repoRoot, root, {
      recursive: true,
      filter: (src) => {
        const rel = relative(repoRoot, src)
        return rel === '' || !SKIP.includes(rel)
      }
    })
    return await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

// 跑 check.mjs，返回 {code, output}。断言失败时 check 退出码 1，execFileSync 会抛。
function runCheck(root) {
  try {
    const out = execFileSync(process.execPath, [join(root, 'scripts', 'check.mjs')], {
      encoding: 'utf8',
      timeout: 120000,
      cwd: root
    })
    return { code: 0, output: out }
  } catch (error) {
    return { code: error.status ?? 1, output: `${error.stdout ?? ''}${error.stderr ?? ''}` }
  }
}

const read = (root, rel) => readFileSync(join(root, rel), 'utf8')
const append = async (root, rel, text) => writeFile(join(root, rel), read(root, rel) + text, 'utf8')

test('a pristine copy of the repo passes (control for every mutation below)', async () => {
  await withRepoCopy(async (root) => {
    const { code, output } = runCheck(root)
    assert.equal(code, 0, `clean tree must pass, got:\n${output}`)
  })
})

test('a broken link in a references file fails the check', async () => {
  await withRepoCopy(async (root) => {
    await append(root, 'skills/writing-skills/references/anthropic-best-practices.md', '\n\n[gone](does-not-exist-forms.md)\n')
    const { code, output } = runCheck(root)
    assert.equal(code, 1, 'a broken link reachable by the agent must fail')
    assert.match(output, /does-not-exist-forms\.md/, 'failure must name the missing target')
  })
})

test('links inside fenced code blocks are not treated as real links', async () => {
  await withRepoCopy(async (root) => {
    // 负例的负例：示例目录树里的假链接不该把自检拉红（anthropic-best-practices.md 里就是这种）。
    await append(
      root,
      'skills/writing-skills/references/anthropic-best-practices.md',
      '\n\n\`\`\`markdown\n[example](imaginary.md)\n\`\`\`\n'
    )
    const { code, output } = runCheck(root)
    assert.equal(code, 0, `fenced examples must be ignored, got:\n${output}`)
  })
})

test('links inside double-backtick code spans are not treated as real links', async () => {
  await withRepoCopy(async (root) => {
    // 双反引号 span 里可以再写单反引号；只按单反引号配对会把 span 内容当正文扫。
    await append(root, 'skills/writing-skills/references/anthropic-best-practices.md', '\n\n``use `inline` here, plus [x](imaginary-span.md)``\n')
    const { code, output } = runCheck(root)
    assert.equal(code, 0, `code-span content must be ignored, got:\n${output}`)
  })
})

test('links inside blockquoted fences are not treated as real links', async () => {
  await withRepoCopy(async (root) => {
    await append(root, 'skills/writing-skills/references/anthropic-best-practices.md', '\n\n> ```markdown\n> [example](imaginary-quoted.md)\n> ```\n')
    const { code, output } = runCheck(root)
    assert.equal(code, 0, `quoted fences are code too, got:\n${output}`)
  })
})

test('an angle-bracketed link target keeps its spaces and resolves', async () => {
  await withRepoCopy(async (root) => {
    await writeFile(join(root, 'skills/brainstorming/spaced target.md'), 'x\n', 'utf8')
    await append(root, 'skills/brainstorming/SKILL.md', '\n\n[spaced](<spaced target.md>)\n')
    const { code, output } = runCheck(root)
    assert.equal(code, 0, `<target with spaces> must resolve, got:\n${output}`)
  })
})

test('a plain multi-line frontmatter value fails (continuation lines are silently dropped)', async () => {
  await withRepoCopy(async (root) => {
    const file = 'skills/brainstorming/SKILL.md'
    const text = read(root, file).replace(/^description:.*$/m, 'description: first line\n  continued here')
    await writeFile(join(root, file), text, 'utf8')
    const { code, output } = runCheck(root)
    assert.equal(code, 1, 'continuation lines are dropped by the provider parser; they must fail the check')
    assert.match(output, /续行|块标量/)
  })
})

test('a broken link in a SKILL.md still fails (no regression)', async () => {
  await withRepoCopy(async (root) => {
    await append(root, 'skills/brainstorming/SKILL.md', '\n\n[missing](nope-reference.md)\n')
    const { code, output } = runCheck(root)
    assert.equal(code, 1)
    assert.match(output, /nope-reference\.md/)
  })
})

test('a multi-line frontmatter value fails — the provider parser is scalar-only', async () => {
  await withRepoCopy(async (root) => {
    const file = 'skills/brainstorming/SKILL.md'
    const text = read(root, file).replace(/^description:.*$/m, 'description: |\n  first line\n  second line')
    await writeFile(join(root, file), text, 'utf8')
    const { code, output } = runCheck(root)
    assert.equal(code, 1, 'lib/index.js cannot parse block scalars; frontmatter must stay scalar')
    assert.match(output, /块标量|多行/, 'failure must explain the scalar-only constraint')
  })
})

for (const readme of ['README.md', 'README.en.md']) {
  test(`a skill missing from ${readme} fails the check`, async () => {
    await withRepoCopy(async (root) => {
      const text = read(root, readme).split('`brainstorming`').join('`brainstorming-renamed`')
      await writeFile(join(root, readme), text, 'utf8')
      const { code, output } = runCheck(root)
      assert.equal(code, 1, `${readme} documents the skill set; a missing row must fail`)
      assert.match(output, /brainstorming/, 'failure must name the undocumented skill')
    })
  })
}

test('package.json in non-canonical formatting fails, canonical formatting passes', async () => {
  await withRepoCopy(async (root) => {
    const file = join(root, 'package.json')
    const raw = read(root, 'package.json')
    const parsed = JSON.parse(raw)
    const eol = raw.includes('\r\n') ? '\r\n' : '\n'

    // 两侧同一行的写法：JSON 合法、字段没丢，只有排版坏了。
    const squashed = raw.replace(/"homepage": ([^\n]*),\r?\n\s*"license"/, '"homepage": $1, "license"')
    assert.notEqual(squashed, raw, 'fixture must actually change the layout')
    await writeFile(file, squashed, 'utf8')
    const bad = runCheck(root)
    assert.equal(bad.code, 1, `squashed lines must fail, got:\n${bad.output}`)
    assert.match(bad.output, /package\.json/)

    // 规范格式（与当前文件的 EOL 一致）必须通过，否则断言就是误报机器。
    const canonical = JSON.stringify(parsed, null, 2).split('\n').join(eol) + eol
    await writeFile(file, canonical, 'utf8')
    const good = runCheck(root)
    assert.equal(good.code, 0, `canonical formatting must pass, got:\n${good.output}`)
  })
})
