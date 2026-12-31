import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { mobileCoreFiles, mobileCoreRoot as sourceDirectory, readMobileCore } from './mobile-core-source.mjs'

const fontLicense = resolve(sourceDirectory, '../assets/fonts/NotoSansSC-OFL.txt')
const iconLicense = resolve(sourceDirectory, '../assets/fonts/BootstrapIcons-MIT.txt')
const generatedMarker = '.mobile-pro-generated'
const markerText = 'Generated from supabase-mobile-pro/packages/mobile-core/src.'

function ensureLocalDirectory(path) {
  mkdirSync(path, { recursive: true })
  if (!lstatSync(path).isDirectory()) throw new Error(`不是应用内普通目录：${path}`)
}

function writeIfChanged(from, to, sourcePath) {
  const stat = lstatSync(to, { throwIfNoEntry: false })
  if (stat && (!stat.isFile() || stat.nlink > 1)) throw new Error(`不会覆盖非普通文件：${to}`)
  // Resolve kit types and render helpers from the same pnpm peer tree. The
  // consumer may be outside the checkout or pin a different Vue patch.
  const contents = basename(from) === 'web-glass-vue.ts'
    ? Buffer.from('export * from ' + JSON.stringify(relative(dirname(to), from.slice(0, -3)).split(sep).join('/')) + '\n')
    : sourcePath ? readMobileCore(sourcePath) : readFileSync(from)
  if (!existsSync(to) || !contents.equals(readFileSync(to))) writeFileSync(to, contents)
}

function fileTree(files) {
  const root = new Map()
  for (const [id, path] of files) {
    const parts = id.split('/')
    const name = parts.pop()
    let entries = root
    for (const part of parts) {
      if (!entries.has(part)) entries.set(part, new Map())
      entries = entries.get(part)
    }
    entries.set(name, path)
  }
  return root
}

function syncDirectory(expected, target) {
  mkdirSync(target, { recursive: true })

  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.name === generatedMarker) continue
    // Only descend into checked directories created for build output. Unlink symlinks.
    const original = expected.get(entry.name)
    if (!original || (original instanceof Map) !== entry.isDirectory() || entry.isSymbolicLink()) {
      rmSync(join(target, entry.name), { force: true, recursive: entry.isDirectory() })
    }
  }

  for (const [name, path] of expected) {
    const to = join(target, name)
    if (path instanceof Map) {
      syncDirectory(path, to)
    } else {
      writeIfChanged(join(sourceDirectory, path), to, path)
    }
  }
}

function ensureGeneratedDirectory(directory) {
  ensureLocalDirectory(directory)
  const marker = join(directory, generatedMarker)
  const mark = lstatSync(marker, { throwIfNoEntry: false })
  if (mark) {
    if (!mark.isFile() || readFileSync(marker, 'utf8').trim() !== markerText) {
      throw new Error(`不能确认生成目录归属，不会覆盖：${directory}`)
    }
  } else {
    if (readdirSync(directory).length > 0) {
      throw new Error(`${directory} 已存在手动保存的文件。请先移走这些文件再构建。`)
    }
    writeFileSync(marker, markerText + '\n', { flag: 'wx' })
  }
}

const iconGroups = new Set(['app-icons', 'auth-icons'])
export const generatedIcons = 'mobile-core'

export function prepareMobileIcons(appSource, groups = []) {
  if (!Array.isArray(groups) || groups.some(name => !iconGroups.has(name))) {
    throw Error('mobile-x.json 的 sharedIcons 仅支持 app-icons 和 auth-icons')
  }
  const root = join(appSource, 'static')
  const output = join(root, generatedIcons)
  if (!groups.length && !existsSync(join(output, generatedMarker))) return
  ensureLocalDirectory(root)
  ensureGeneratedDirectory(output)
  const files = new Map()
  function collect(folder) {
    for (const item of readdirSync(join(sourceDirectory, 'static', folder), { withFileTypes: true })) {
      const id = folder + '/' + item.name
      if (item.isDirectory()) collect(id)
      else if (item.isFile() && item.name.endsWith('.png')) files.set(id, 'static/' + id)
      else throw Error('非预期的公共图标文件 ' + id)
    }
  }
  for (const name of new Set(groups)) collect(name)
  if (files.size) files.set('RemixIcon-LICENSE.txt', 'static/RemixIcon-LICENSE.txt')
  syncDirectory(fileTree(files), output)
}

export function prepareMobileCore(applicationRoot) {
  const appSource = join(realpathSync(applicationRoot), 'src')
  if (!lstatSync(appSource).isDirectory()) throw Error(appSource + ' 必须是项目中的目录。')
  const directory = join(appSource, '_mobile-core')
  ensureGeneratedDirectory(directory)
  const config = join(applicationRoot, 'mobile-x.json')
  const recipe = existsSync(config) ? JSON.parse(readFileSync(config, 'utf8').replace(/^\uFEFF/, '')) : {}
  prepareMobileIcons(appSource, recipe.sharedIcons)
  const staticRoot = join(appSource, 'static')
  const staticFonts = join(staticRoot, 'fonts')
  ensureLocalDirectory(staticRoot)
  ensureLocalDirectory(staticFonts)
  syncDirectory(fileTree(mobileCoreFiles()), directory)
  writeIfChanged(fontLicense, join(staticFonts, 'NotoSansSC-OFL.txt'))
  writeIfChanged(iconLicense, join(staticFonts, 'BootstrapIcons-MIT.txt'))
  return directory
}
