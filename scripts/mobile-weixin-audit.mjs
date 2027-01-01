import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { posix, resolve } from 'node:path'
import { readMobilePageManifest } from './mobile-pages.mjs'
import { lazyComponentPath, packageOwner, pageManifest } from './mobile-weixin-packages.mjs'

// Counts the local build tree. DevTools may report a different upload size.
export function readBuildFiles(directory) {
  const files = new Map()
  function walk(relative = '') {
    for (const entry of readdirSync(resolve(directory, relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) throw new Error(`Build must not contain a symlink: ${name}`)
      if (entry.isDirectory()) walk(name)
      else if (entry.isFile()) files.set(name, readFileSync(resolve(directory, name)))
    }
  }
  walk()
  return files
}

export function auditMiniapp(files, sourceManifest, options = {}) {
  const issues = []
  const rawApp = files.get('app.json')
  if (!rawApp) throw new Error('Missing app.json; build the mini program first')
  const built = pageManifest(JSON.parse(rawApp.toString()))
  const source = pageManifest(sourceManifest)
  for (const path of ['app.js', 'app.wxss'])
    if (!files.has(path)) issues.push(`Missing app artifact: ${path}`)
  if (JSON.stringify([...built.routes].sort()) !== JSON.stringify([...source.routes].sort()))
    issues.push('Built page routes differ from src/pages.json')
  if (built.main[0] !== source.main[0]) issues.push('Launch page changed')
  if (JSON.stringify([...built.roots].sort()) !== JSON.stringify([...source.roots].sort()))
    issues.push('Built subpackage roots differ from src/pages.json')
  if (JSON.stringify([...built.main].sort()) !== JSON.stringify([...source.main].sort()))
    issues.push('Built main pages differ from src/pages.json')

  const packageSizes = new Map(['__APP__', ...built.roots].map((root) => [root, 0]))
  const digest = createHash('sha256')
  let references = 0
  let compilerPageAnchors = 0
  function checkReference(from, specifier, extensions = [''], compilerAnchor = false) {
    // Local files can only establish local ownership. Report unverified external references.
    if (/^[a-z]+:/i.test(specifier) || specifier.includes('{{')) {
      issues.push(`Unsupported dependency: ${from}`)
      return
    }
    const target = posix.normalize(
      specifier.startsWith('/') ? specifier.slice(1) : posix.join(posix.dirname(from), specifier)
    )
    const found = extensions.map((ext) => `${target}${ext}`).find((path) => files.has(path))
    if (!found) {
      issues.push(`Missing dependency: ${from} -> ${specifier}`)
      return
    }
    references++
    if (compilerAnchor && built.routes.includes(found.replace(/\.js$/, ''))) {
      compilerPageAnchors++
      return
    }
    const sourceOwner = packageOwner(from, built.roots)
    const targetOwner = packageOwner(found, built.roots)
    if (targetOwner !== '__APP__' && sourceOwner !== targetOwner)
      issues.push(`Illegal cross-package dependency: ${from} -> ${found}`)
  }
  for (const [path, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    const owner = packageOwner(path, built.roots)
    packageSizes.set(owner, packageSizes.get(owner) + bytes.length)
    digest.update(path).update('\0').update(bytes).update('\0')
    if (path.endsWith('.js')) {
      const code = bytes.toString()
      // uni-mp-vite/pagesJson injects `if (!Math) { import(page) }` to emit page
      // entries. Production minifies it to this unreachable anchor, optionally
      // projecting the exported namespace of a page. Only
      // declared page entries in this guard are exempt from runtime ownership;
      // still check their existence. An ordinary app.js require is NOT exempt.
      const anchors =
        path === 'app.js'
          ? [
              ...code.matchAll(
                /(?:^|;)Math\|\|\((?:Promise\.resolve\(\)\.then\(\(\)=>require\("[^"]+"\)\)(?:\.then\(([a-zA-Z_$][\w$]*)=>\1\.[\w$]+_exports\))?,?)+\);/g
              )
            ]
          : []
      for (const match of code.matchAll(/\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g)) {
        const isAnchor = anchors.some(
          (anchor) => match.index >= anchor.index && match.index < anchor.index + anchor[0].length
        )
        checkReference(path, match[2], ['', '.js', '/index.js'], isAnchor)
      }
      for (const match of code.matchAll(lazyComponentPath)) checkReference(path, match[3])
    } else if (path.endsWith('.wxss')) {
      for (const match of bytes.toString().matchAll(/@import\s+(['"])([^'"]+)\1/g))
        checkReference(path, match[2])
    } else if (path.endsWith('.wxml')) {
      for (const match of bytes
        .toString()
        .matchAll(/<(?:import|include|wxs)\b[^>]*\bsrc=(['"])([^'"]+)\1/g))
        checkReference(path, match[2])
    } else if (path.endsWith('.json')) {
      const config = JSON.parse(bytes.toString())
      for (const target of Object.values(config.usingComponents ?? {}))
        for (const ext of ['.js', '.json', '.wxml']) checkReference(path, `${target}${ext}`)
    }
  }
  for (const route of built.routes)
    for (const ext of ['.js', '.json', '.wxml'])
      if (!files.has(`${route}${ext}`)) issues.push(`Missing page artifact: ${route}${ext}`)
  const totalBytes = [...packageSizes.values()].reduce((sum, size) => sum + size, 0)
  const packageBudget = options.packageBudget ?? 2 * 1024 * 1024
  for (const [root, size] of packageSizes)
    if (size > packageBudget) issues.push(`${root} exceeds the local raw-file budget`)
  if (totalBytes > (options.totalBudget ?? Infinity))
    issues.push('Total exceeds the local raw-file budget')
  const css = files.get('app.wxss')?.toString() ?? ''
  const fontFaces = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map((match) => ({
    family: match[0].match(/font-family\s*:\s*([^;]+)/)?.[1] ?? 'unknown',
    bytes: Buffer.byteLength(match[0])
  }))
  return {
    measurement: 'raw-build-files-not-wechat-upload-size',
    passed: issues.length === 0,
    files: files.size,
    routes: built.routes.length,
    mainPages: built.main,
    packageBudget,
    totalBytes,
    packages: Object.fromEntries(packageSizes),
    references,
    compilerPageAnchors,
    sha256: digest.digest('hex'),
    fontFaces,
    largestFiles: [...files]
      .map(([path, bytes]) => ({ path, bytes: bytes.length }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 12),
    issues
  }
}

/** Verify files in place. Consumers can then check their own capabilities and assets. */
export function verifyWeixinBuild(appRoot, directory, options) {
  const source = readMobilePageManifest(resolve(appRoot, 'src'))
  const files = readBuildFiles(directory)
  const result = auditMiniapp(files, source, options)
  if (!result.passed) throw new Error(result.issues.join('\n'))
  return { files, pages: pageManifest(source).routes, packages: result.packages }
}
