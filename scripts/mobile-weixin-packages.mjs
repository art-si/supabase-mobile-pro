import { posix } from 'node:path'

// In addition to require(), Uni emits lazy component paths in the compiled JS.
export const lazyComponentPath = /(=>\s*)(['"])((?:\.{1,2}\/|\/)[^'"]+\.js)\2/g

function safePath(value) {
  if (
    typeof value !== 'string' ||
    !value ||
    /[:?#\0]/.test(value) ||
    value.includes('\\') ||
    value.startsWith('/') ||
    value.split('/').some((part) => !part || part === '.' || part === '..')
  )
    throw new Error(`Invalid package path: ${String(value)}`)
  return value
}

export function pageManifest(manifest) {
  const packages = manifest.subPackages ?? manifest.subpackages ?? []
  const roots = packages.map((entry) => safePath(entry.root))
  if (new Set(roots).size !== roots.length) throw new Error('Duplicate subpackage root')
  for (const root of roots)
    if (roots.some((other) => root !== other && root.startsWith(`${other}/`)))
      throw new Error('Nested subpackage roots are not supported')
  if (packages.some((entry) => entry.independent))
    throw new Error('Independent subpackages require a separate dependency audit')
  const main = (manifest.pages ?? []).map((page) => safePath(page.path ?? page))
  const routes = [
    ...main,
    ...packages.flatMap((entry) =>
      entry.pages.map((page) => `${entry.root}/${safePath(page.path ?? page)}`)
    )
  ]
  if (!main.length) throw new Error('Main package needs a launch page')
  if (new Set(routes).size !== routes.length) throw new Error('Duplicate page route')
  if (main.some((page) => roots.some((root) => page.startsWith(`${root}/`))))
    throw new Error('Main page is inside a subpackage')
  for (const item of manifest.tabBar?.list ?? [])
    if (!main.includes(item.pagePath)) throw new Error('Tab page must stay in the main package')
  return { roots, main, routes }
}

export function packageOwner(path, roots) {
  return roots.find((root) => path.startsWith(`${root}/`)) ?? '__APP__'
}

const artifact = /\.(?:js|json|wxml|wxss|css)$/
const stem = (path) => path.replace(artifact, '')
const absolute = (path, ref) => posix.resolve('/', posix.dirname(path), ref).slice(1)

function hasLocalResources(files, id) {
  const template = files.get(id + '.wxml') ?? ''
  if (/<(?:import|include|wxs)\b/i.test(template)) return true
  // A literal src="icons/mark.png" is relative even without a leading "./".
  for (const [, src] of template.matchAll(/\ssrc\s*=\s*["']([^"']+)["']/gi)) {
    if (!/^(?:\/|\{\{|[a-z][\w+.-]*:)/i.test(src.trim())) return true
  }
  return ['.wxss', '.css'].some(ext => /@import\b|url\s*\(/i.test(files.get(id + ext) ?? ''))
}

// Uni emits both require("../lib.js") and lazy component factories () => "../Widget.js".
// Keep their targets in sync with usingComponents, without rewriting arbitrary text.
function visitReferences(path, code, visit) {
  if (path.endsWith('.js')) {
    const replace = (_, prefix, quote, ref) => prefix + quote + visit(ref) + quote
    return code
      .replace(/(\brequire\s*\(\s*)(['"])((?:\.{1,2}\/|\/)[^'"]+)\2/g, replace)
      .replace(lazyComponentPath, replace)
  }
  if (path.endsWith('.json')) {
    const config = JSON.parse(code)
    let changed = false
    for (const [name, ref] of Object.entries(config.usingComponents ?? {})) {
      // Native plugins and npm component IDs are resolved by the host.
      if (!/^(?:\.{1,2}\/|\/)/.test(ref)) continue
      const next = visit(ref)
      if (next !== ref) {
        config.usingComponents[name] = next
        changed = true
      }
    }
    if (changed) return JSON.stringify(config, null, 2)
  }
  return code
}

// Resolve ownership from the compiled graph, after platform directives have removed
// unused imports. Components reached from the main bundle or two subpackages stay shared.
export function placeMiniappComponents(files) {
  const { roots } = pageManifest(JSON.parse(files.get('app.json')))
  const owners = new Map()
  const references = new Map()
  for (const [path, code] of files) {
    if (!/^(?:_mobile-core\/)?components\/.+\.json$/.test(path) || !JSON.parse(code).component)
      continue
    const id = stem(path)
    // Keep source maps and templates with their own relative resources in place.
    if (files.has(id + '.js.map') || hasLocalResources(files, id)) continue
    owners.set(id, new Set())
  }
  for (const [path, code] of files) {
    if (!/\.(?:json|js)$/.test(path)) continue
    const from = stem(path)
    visitReferences(path, code, (ref) => {
      const target = stem(absolute(path, ref))
      if (owners.has(target)) {
        if (!references.has(from)) references.set(from, new Set())
        references.get(from).add(target)
      }
      return ref
    })
  }
  function mark(from, owner) {
    for (const id of references.get(from) ?? []) {
      const uses = owners.get(id)
      if (uses.has(owner)) continue
      uses.add(owner)
      mark(id, owner)
    }
  }
  for (const from of references.keys())
    if (!owners.has(from)) mark(from, packageOwner(from, roots))
  for (const [id, uses] of owners)
    if (!uses.size) mark(id, '__APP__')

  function destination(path) {
    const uses = owners.get(stem(path))
    if (uses?.size !== 1 || uses.has('__APP__')) return path
    return [...uses][0] + '/' + path
  }
  const changes = new Map()
  for (const [path, code] of files) {
    if (!artifact.test(path)) continue
    const next = destination(path)
    if (next !== path && files.has(next)) throw new Error('Component output collision: ' + next)
    if (next === path && !references.has(stem(path))) continue
    const content = visitReferences(path, code, (ref) => {
      const original = absolute(path, ref)
      const target = destination(original)
      if (next === path && target === original) return ref
      if (ref.startsWith('/')) return '/' + target
      const relative = posix.relative(posix.dirname(next), target)
      return relative.startsWith('.') ? relative : './' + relative
    })
    if (path !== next || code !== content) changes.set(path, { fileName: next, content })
  }
  return changes
}

/** @returns {import('vite').Plugin} */
export function miniappComponents() {
  return {
    name: 'mobile-weixin-subpackage-components',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const files = new Map()
        for (const [path, item] of Object.entries(bundle))
          if (artifact.test(path) || path.endsWith('.js.map'))
            files.set(path, item.type === 'chunk' ? item.code : Buffer.from(item.source).toString())
        const changes = placeMiniappComponents(files)
        for (const item of Object.values(bundle)) {
          if (item.type !== 'chunk') continue
          for (const imports of [item.imports, item.dynamicImports])
            for (const [i, path] of imports.entries())
              if (changes.has(path)) imports[i] = changes.get(path).fileName
        }
        for (const [path, { fileName, content }] of changes) {
          const item = bundle[path]
          if (item.type === 'chunk') item.code = content
          else item.source = content
          if (path === fileName) continue
          item.fileName = fileName
          bundle[fileName] = item
          delete bundle[path]
        }
      }
    }
  }
}
