// ustar 子集读写 + 发布产物规约化（打包与自检共用）。
//
// 为什么要有这个模块：scripts/pack.mjs 在打包后重写条目（文本转 LF、shell 补 0o755），
// scripts/check.mjs 解包断言「包里的文本是 LF、shebang 脚本有可执行位」。这两半必须用
// **同一套判据**才不会互相漂：pack 认为归一了、check 认为没归一，或者反过来放过真缺陷。
// 2026-12-06 之前两边各写一份正则与 tar 解析，靠人眼对齐——这里收成一份。
//
// 只用 Node 内置（零运行时依赖）。npm 产出的是普通文件（typeflag '0'）与目录，够用。
import { gzipSync } from 'node:zlib'

export const TEXT_EXT = new Set(['.md', '.mjs', '.cjs', '.js', '.json', '.yml', '.yaml', '.sh', '.ts', '.html', '.dot', '.txt'])

export const extOf = (p) => {
  const i = p.lastIndexOf('.')
  return i < 0 ? '' : p.slice(i).toLowerCase()
}

// shell 家族的 shebang（#!/bin/sh / #!/usr/bin/env bash / dash）。判据只取第一行。
export const isShellScript = (body) => body[0] === 0x23 && body[1] === 0x21 &&
  /(?:^|\/)(?:env\s+)?(?:ba|da)?sh\b/.test(body.toString('utf8', 0, Math.min(body.length, 80)).split('\n')[0])

const splitName = (name) => {
  if (Buffer.byteLength(name) <= 100) return { name, prefix: '' }
  for (let i = name.length - 1; i > 0; i--) {
    if (name[i] !== '/') continue
    const prefix = name.slice(0, i)
    const rest = name.slice(i + 1)
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100) return { name: rest, prefix }
  }
  throw new Error('路径过长，ustar 放不下: ' + name)
}

export function readEntries(buf) {
  const entries = []
  for (let off = 0; off + 512 <= buf.length;) {
    const h = buf.subarray(off, off + 512)
    if (h.every((b) => b === 0)) { off += 512; continue }
    const field = (start, len) => h.toString('utf8', start, start + len).replace(/\0[\s\S]*$/, '').trim()
    const prefix = field(345, 155)
    const name = field(0, 100)
    const size = parseInt(field(124, 12) || '0', 8)
    const mode = parseInt(field(100, 8) || '0', 8)
    const mtime = parseInt(field(136, 12) || '0', 8)
    const flag = String.fromCharCode(h[156])
    const typeflag = flag === '\0' ? '0' : flag
    if (!Number.isFinite(size) || size < 0) break
    entries.push({
      name: prefix ? `${prefix}/${name}` : name,
      mode,
      mtime,
      typeflag,
      body: Buffer.from(buf.subarray(off + 512, off + 512 + size))
    })
    off += 512 + Math.ceil(size / 512) * 512
  }
  return entries
}

const octal = (value, len) => `${value.toString(8).padStart(len - 1, '0')}\0`

const header = ({ name, mode, mtime, size, typeflag }) => {
  const { name: short, prefix } = splitName(name)
  const h = Buffer.alloc(512)
  h.write(short, 0, 100, 'utf8')
  h.write(octal(mode, 8), 100, 8, 'ascii')
  h.write(octal(0, 8), 108, 8, 'ascii')
  h.write(octal(0, 8), 116, 8, 'ascii')
  h.write(octal(size, 12), 124, 12, 'ascii')
  h.write(octal(mtime, 12), 136, 12, 'ascii')
  h.write('        ', 148, 8, 'ascii') // 校验和先填空格再算
  h.write(typeflag, 156, 1, 'ascii')
  h.write('ustar\0', 257, 6, 'ascii')
  h.write('00', 263, 2, 'ascii')
  h.write('root', 265, 32, 'ascii')
  h.write('root', 297, 32, 'ascii')
  if (prefix) h.write(prefix, 345, 155, 'utf8')
  let sum = 0
  for (const b of h) sum += b
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return h
}

export function writeTar(entries) {
  const chunks = []
  for (const e of entries) {
    chunks.push(header({ ...e, size: e.body.length }))
    chunks.push(e.body)
    const pad = (512 - (e.body.length % 512)) % 512
    if (pad) chunks.push(Buffer.alloc(pad))
  }
  chunks.push(Buffer.alloc(1024))
  return Buffer.concat(chunks)
}

// 发布产物规约化：TEXT_EXT 的 CRLF 转 LF；shell shebang 脚本补可执行位。
// 返回新数组 + 改动清单（供打包脚本打印、供自检解释失败原因）。
export function normalizeEntries(entries) {
  const changes = { eol: [], exec: [] }
  const out = entries.map((e) => {
    if (e.typeflag !== '0') return e
    let body = e.body
    if (TEXT_EXT.has(extOf(e.name)) && body.includes(0x0d)) {
      body = Buffer.from(body.toString('utf8').replace(/\r\n/g, '\n'))
      changes.eol.push(e.name)
    }
    let mode = e.mode || 0o644
    if (isShellScript(body) && (mode & 0o111) === 0) {
      mode = 0o755
      changes.exec.push(e.name)
    }
    return { ...e, body, mode }
  })
  return { entries: out, changes }
}

// gzip 头里的 mtime / 名字会让同一份内容两次打包字节不同（0.3.5 实测两次 pack 差 172 字节），
// 于是「发布产物的 SHA256」只能当一次性的读，不能当校验基准。压平 MTIME 后产物可复现。
export const gzipStable = (tar) => {
  const gz = gzipSync(tar, { level: 9 })
  gz.writeUInt32LE(0, 4) // MTIME
  if (gz[3] & 0x08) throw new Error('gzip 头带 FNAME 标志，无法压平')
  return gz
}