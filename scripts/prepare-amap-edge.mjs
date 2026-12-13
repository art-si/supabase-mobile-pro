import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

const root = realpathSync(process.cwd())
let directory = root
for (const part of ['supabase', 'functions', '_shared', 'mobile-pro']) {
  directory = join(directory, part)
  const entry = lstatSync(directory, { throwIfNoEntry: false })
  if (entry && !entry.isDirectory()) throw new Error('不是 Edge 项目中的普通目录：' + directory)
  if (!entry) {
    if (part === 'supabase' || part === 'functions') throw new Error('请在含 supabase/functions 的应用目录执行。')
    mkdirSync(directory)
  }
}
for (const file of ['amap.ts', 'amap-static.ts', 'amap-js.ts']) {
  const source = resolve(import.meta.dirname, '../packages/mobile-server', file)
  const target = join(directory, file)
  const existing = lstatSync(target, { throwIfNoEntry: false })
  if (existing && (!existing.isFile() || existing.nlink > 1)) throw new Error('不会覆盖非普通文件：' + target)
  const content = readFileSync(source)
  if (!existing || !content.equals(readFileSync(target))) writeFileSync(target, content)
}
console.log('已从 Pro 准备 Supabase Edge 的高德查询、静态图与地图代理适配器。')
