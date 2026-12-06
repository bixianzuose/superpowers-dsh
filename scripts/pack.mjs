#!/usr/bin/env node
// 打包发布产物：npm pack → 规约化（文本转 LF、shell 脚本补可执行位）→ 写回仓库根目录。
//
// 为什么不用裸 `npm pack`：
//   1. 权限。npm 打出的每个条目 mode 都是 644，shebang 脚本丢了可执行位，
//      POSIX 用户 `./scripts/task-brief` 直接 Permission denied。
//   2. EOL。打包机的 core.autocrlf=true 会把工作区文件变成 CRLF，npm 原样打进包里；
//      而 git index 里是 LF —— 于是「仓库里看不出来、发布物是坏的」。CRLF 对 shell 脚本
//      是硬伤：`if [ "$1" = "--help" ]` 的比较值带着 \r，恒假，脚本会走进错误分支。
//   3. 可复现。gzip 头带 mtime，同一份内容两次打包字节不同，SHA256 没法当校验基准。
// 三项都在 scripts/check.mjs 的 4c-2 有断言，本脚本是让它变绿的那一半；
// 判据（TEXT_EXT / shell shebang / tar 读写）放在 scripts/tar.mjs，两边共用一份。
//
// 用法：
//   node scripts/pack.mjs            # 产出 superpowers-dsh-<version>.tgz，并删掉其它旧包
//   node scripts/pack.mjs --dry-run  # 只报告会改动什么，不落盘
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdtempSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { readEntries, writeTar, normalizeEntries, gzipStable } from './tar.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dryRun = process.argv.includes('--dry-run')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const work = mkdtempSync(join(tmpdir(), 'spdsh-pack-'))
try {
  // npm 的三种调用方式在本机都不能用：
  //   · execFile('npm.cmd') → Node 24 EINVAL（.cmd 不能直接当可执行文件）
  //   · execFile('npm', …, {shell:true}) → DEP0190，且实测在本机仍失败
  //   · execFile(cmd.exe, ['/d','/s','/c','npm pack …']) → 退出码 0xFFFF0006（cmd 拿不到控制台/参数被吞）
  // 稳的做法是绕开 shim，直接用同一个 node 跑 npm 自己的 CLI 入口（纯 argv 传递，无 shell）。
  const npmCli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  const packed = execFileSync(process.execPath, [npmCli, 'pack', '--pack-destination', work, '--silent'], {
    cwd: root, encoding: 'utf8', timeout: 180000
  }).trim().split(/\r?\n/).pop()
  const entries = readEntries(gunzipSync(readFileSync(join(work, packed))))
  const { entries: fixed, changes } = normalizeEntries(entries)
  const outName = `${pkg.name}-${pkg.version}.tgz`
  console.log(`npm pack: ${entries.length} 个条目（${packed}）`)
  console.log(`  EOL 归一为 LF：${changes.eol.length} 个文本文件`)
  console.log(`  补可执行位：${changes.exec.length} 个 shell 脚本`)
  if (dryRun) {
    console.log('  --dry-run：未落盘')
  } else {
    writeFileSync(join(root, outName), gzipStable(writeTar(fixed)))
    // 仓库只保留当前版本一份 tarball（check.mjs 的 4c 断言）
    for (const f of readdirSync(root)) {
      if (/^superpowers-dsh-\d+\.\d+\.\d+\.tgz$/.test(f) && f !== outName) {
        unlinkSync(join(root, f))
        console.log(`  删除旧包 ${f}`)
      }
    }
    console.log(`写出 ${outName}（${readFileSync(join(root, outName)).length} 字节）`)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
