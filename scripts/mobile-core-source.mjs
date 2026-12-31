import { readdirSync, readFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'

export const mobileCoreRoot = resolve(import.meta.dirname, '../packages/mobile-core/src')

// Consumers pin imports such as @mobile-core/theme and @mobile-core/components/MobileAction.vue.
// Categories and private modules in the source tree do not change those public module IDs.
const modules = new Set(['api', 'composables', 'stores', 'types', 'utils'])
function moduleId(path) {
  const [area] = path.split('/')
  const name = posix.basename(path)
  if (area === 'styles') return 'styles/' + name
  if (area === 'components') {
    const entry = /^index\.u?vue$/.test(name) ? posix.basename(posix.dirname(path)) + posix.extname(name) : name
    return 'components/' + entry
  }
  if (modules.has(area) || /^assets\/icons\/[^/.]+(?:\.ts)?$/.test(path)) return name
  return path
}

export function mobileCoreFiles(root = mobileCoreRoot) {
  const files = new Map()
  const names = new Map()
  function visit(folder) {
    for (const item of readdirSync(join(root, folder), { withFileTypes: true })) {
      // Opt-in runtime assets are staged separately, outside the import tree.
      if (!folder && item.name === 'static' && item.isDirectory()) continue
      const path = posix.join(folder, item.name)
      if (item.isDirectory()) {
        visit(path)
        continue
      }
      if (!item.isFile()) throw Error('Unexpected entry in mobile-core: ' + path)
      const id = moduleId(path)
      const key = id.toLowerCase()
      if (names.has(key)) throw Error('Duplicate mobile-core module ' + id + ': ' + names.get(key) + ', ' + path)
      names.set(key, path)
      files.set(id, path)
    }
  }
  visit('')
  return files
}

const reference = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|@(?:use|import|forward)\s+|\bsrc\s*=\s*|new URL\(\s*|url\(\s*)(['"])(\.\.?\/[^'"\r\n]+)\2/g

// Rebase relative Vue, TS, asset and Sass imports when staging a consumer.
// Style entry names stay stable when the authored Sass partials change folders.
export function readMobileCore(path, root = mobileCoreRoot) {
  const data = readFileSync(join(root, path))
  const id = moduleId(path)
  if (!/\.(?:[cm]?[jt]s|u?vue|uts|s?css)$/.test(path)) return data
  const text = data.toString('utf8').replace(reference, (original, start, quote, specifier, offset, source) => {
    // Runtime URLs are relative to a page, server or worker. Only import.meta.url
    // identifies a source asset that moves with the importing module.
    if (start.startsWith('new URL') && !/^\s*,\s*import\.meta\.url\s*\)/.test(source.slice(offset + original.length))) {
      return original
    }
    const file = specifier.split(/[?#]/, 1)[0]
    const target = moduleId(posix.join(posix.dirname(path), file))
    const link = posix.relative(posix.dirname(id), target)
    return start + quote + (link.startsWith('.') ? link : './' + link) + specifier.slice(file.length) + quote
  })
  return Buffer.from(text)
}

// Test and export tools that compile a single module should see the same
// relative imports as H5, WeChat and Vapor, without preparing an entire app.
let sources
function resolveModule(id) {
  sources ??= mobileCoreFiles()
  const path = sources.get(posix.normalize(id))
  if (!path) throw Error('Unknown mobile-core module: ' + id)
  return path
}

export function coreSourcePath(id) {
  return join(mobileCoreRoot, resolveModule(id))
}

export function coreSource(id) {
  return readMobileCore(resolveModule(id)).toString('utf8')
}

// Sass tools compile the authored files, including their relative imports.
export function coreStylePaths() {
  const root = join(mobileCoreRoot, 'styles')
  return [root, ...readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(root, entry.name))]
}
