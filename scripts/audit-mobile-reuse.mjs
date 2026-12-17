// Inventory exact implementation matches. Shared business meaning still
// needs review, especially for route handlers and per-app permissions.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '../modules')
const matches = new Map()
const apps = []
const printer = ts.createPrinter({ removeComments: true })

function add(kind, content, app, path) {
  const hash = createHash('sha256').update(kind + '\n' + content).digest('hex')
  if (!matches.has(hash)) matches.set(hash, { kind, lines: content.split('\n').length, paths: new Map() })
  matches.get(hash).paths.set(app, path)
}

function inspect(file, app, name) {
  const text = readFileSync(file, 'utf8').replaceAll('\r', '').trim()
  if (text && !['main.ts', 'uni.scss'].includes(name)) add('文件', text, app, name)
  if (!/\.(ts|js|vue)$/.test(name)) return
  const script = name.endsWith('.vue') ? text.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)?.[1] : text
  if (!script) return
  const parsed = ts.createSourceFile(name, script, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.body && node.name && node.name.text !== 'createApp') {
      const code = printer.printNode(ts.EmitHint.Unspecified, node, parsed)
      if (code.split('\n').length >= 6) add('函数', code, app, name + '#' + node.name.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
}

function scan(dir, base, app) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!['_mobile-core', 'uni_modules', 'static', 'vendor', 'node_modules'].includes(entry.name)) scan(path, base, app)
    } else if (entry.isFile() && /\.(vue|ts|js|scss)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      inspect(path, app, relative(base, path))
    }
  }
}

for (const entry of readdirSync(root).sort()) {
  const base = join(root, entry, 'src')
  if (!entry.startsWith('supabase-mobile-') || !existsSync(base)) continue
  const app = entry.slice('supabase-mobile-'.length)
  apps.push(app)
  scan(base, base, app)
}
const repeated = [...matches.values()].filter(item => item.paths.size > 1).sort((a, b) => b.lines - a.lines)
console.log(`已扫描 ${apps.length} 个应用，发现 ${repeated.length} 组需要复核的相同文件或函数。`)
for (const { kind, lines, paths } of repeated) {
  console.log(`${kind}（${lines} 行） ` + [...paths].map(([app, name]) => app + '/' + name).join('  '))
}
