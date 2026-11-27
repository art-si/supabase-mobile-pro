import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'
import { compileString, sassNull } from 'sass'
import { importWebWotComponents, prepareWotForX } from './mobile-x-wot.mjs'

const platformRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sharedRoot = join(platformRoot, 'packages/mobile-core/src')
const sourceExtensions = new Set(['.vue', '.uvue', '.uts', '.ts', '.js', '.mjs', '.scss', '.css'])
const targets = new Set(['web', 'mp-weixin', 'app-android', 'app-ios', 'app-harmony'])
const childrenOf = (root, path) => path === root || path.startsWith(root + sep)
const slash = (name) => name.split(sep).join('/')
const xName = (name) => name.replace(/\.vue$/, '.uvue')
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n')

// Explicit text spans preserve inline styling in mixed text and render compound actions' labels
// in a native view. Keep interpolation, conditional branches, and existing text spans intact.
function wrapNativeTextRuns(source, filename) {
  if (!/<(?:MobileAction|mobile-action|text)\b/.test(source)) return source
  const { descriptor } = parse(source, { filename })
  const spans = []
  function visit(node, wrap = false, action = false) {
    let run
    for (const child of node.children ?? []) {
      const text = child.type === 2 || child.type === 5 // Vue TEXT and INTERPOLATION
      if (wrap && text) {
        if (run) run.end = child.loc.end.offset
        else {
          run = { start: child.loc.start.offset, end: child.loc.end.offset, action }
          spans.push(run)
        }
      } else {
        run = undefined
        const compoundAction = child.tag === 'MobileAction' || child.tag === 'mobile-action'
        const mixedText = child.tag === 'text' && child.children.some((part) => part.type === 1)
        const sameAction = compoundAction || (action && child.tag === 'template')
        visit(child, sameAction || mixedText || (wrap && child.tag === 'template'), sameAction)
      }
    }
  }
  if (descriptor.template?.ast) visit(descriptor.template.ast)
  for (const { start, end, action } of spans.reverse()) {
    const label = source.slice(start, end)
    const opening = action ? '<text class="mobile-action__label">' : '<text>'
    if (label.trim()) source = source.slice(0, start) + opening + label + '</text>' + source.slice(end)
  }
  return source
}

function findModule(stem) {
  for (const file of [
    stem,
    stem + '.ts',
    stem + '.uts',
    stem + '.js',
    stem + '.json',
    join(stem, 'index.ts')
  ]) {
    if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) return file
  }
  throw Error('Shared external source not found: ' + stem)
}

function makeManifest(source, recipe, platform) {
  if (recipe.manifest?.['uni-app-x']?.vapor === false) {
    throw Error('Native uni-app x applications require Vapor.')
  }
  const manifest = {
    name: source.name,
    appid: source.appid,
    description: source.description,
    versionName: source.versionName,
    versionCode: Number(source.versionCode),
    locale: source.locale,
    fallbackLocale: source.fallbackLocale,
    ...recipe.manifest,
    // These apps author global theme and layout rules in App.vue. H5 v2 scopes them to App alone.
    'uni-app-x': { styleIsolationVersion: platform === 'web' ? '1' : '2', ...recipe.manifest?.['uni-app-x'], vapor: true },
    web: { ...source.h5, ...recipe.manifest?.web },
    'mp-weixin': { ...source['mp-weixin'], ...recipe.manifest?.['mp-weixin'] },
    uniStatistics: recipe.manifest?.uniStatistics ?? source.uniStatistics
  }
  if (!Number.isSafeInteger(manifest.versionCode) || manifest.versionCode < 1)
    throw Error('Invalid application versionCode')
  return manifest
}

export function prepareXProject(applicationRoot, platform, { testMiniProgram = false } = {}) {
  const root = realpathSync(applicationRoot)
  const src = join(root, 'src')
  const recipe = readJson(join(root, 'mobile-x.json'))
  if (!targets.has(platform) || !recipe.platforms.includes(platform))
    throw Error('Unsupported application target: ' + platform)
  if (testMiniProgram && platform !== 'mp-weixin')
    throw Error('The tourist test identity is only valid for a WeChat simulator project.')
  const parent = join(root, 'dist', 'uni-app-x')
  mkdirSync(parent, { recursive: true })
  const project = mkdtempSync(join(parent, 'project-'))
  const externalRoots = (recipe.clientSourceRoots || []).map((name) => {
    const directory = realpathSync(resolve(root, name))
    if (directory === root || isAbsolute(name) || !childrenOf(root, directory))
      throw Error('Invalid client source root: ' + name)
    return directory
  })
  const written = new Set()

  function outputFor(file) {
    if (childrenOf(sharedRoot, file))
      return join(project, '_mobile-core', xName(relative(sharedRoot, file)))
    if (childrenOf(src, file)) return join(project, xName(relative(src, file)))
    if (externalRoots.some((directory) => childrenOf(directory, file)))
      return join(project, '_external', xName(relative(root, file)))
    throw Error('Client import leaves the declared source roots: ' + relative(root, file))
  }

  function convert(file, target, code) {
    return code.replace(
      /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|@(?:use|import|forward)\s+|\bsrc\s*=\s*)(['"])([^'"\n]+)\2/g,
      (original, start, quote, name) => {
        let ref
        if (name.startsWith('@mobile-core/'))
          ref = resolve(sharedRoot, name.slice('@mobile-core/'.length))
        else if (name.startsWith('@/')) ref = resolve(src, name.slice(2))
        else if (name.startsWith('.')) ref = resolve(dirname(file), name)
        else return original
        const external = !childrenOf(sharedRoot, ref) && !childrenOf(src, ref)
        if (external) {
          if (!externalRoots.some((dir) => childrenOf(dir, ref)))
            throw Error('Undeclared external import in ' + relative(root, file) + ': ' + name)
          ref = findModule(ref)
          emit(ref)
        }
        let link = slash(relative(dirname(target), outputFor(ref)))
        if (!extname(name) && external) link = link.replace(/\.(ts|js|uts)$/, '')
        if (!link.startsWith('.')) link = './' + link
        return start + quote + link + quote
      }
    )
  }

  function emit(file) {
    if (written.has(file)) return
    written.add(file)
    const target = outputFor(file)
    if (existsSync(target)) throw Error('Two sources would generate ' + relative(project, target))
    mkdirSync(dirname(target), { recursive: true })
    if (sourceExtensions.has(extname(file))) {
      let source = readFileSync(file, 'utf8')
      if (platform.startsWith('app-') && /\.u?vue$/.test(file))
        source = wrapNativeTextRuns(source, file)
      if (
        file.endsWith('.vue') &&
        /\bstyleIsolation:\s*['"](?:shared|apply-shared)['"]/.test(source)
      ) {
        // uni-app x 2.0 reads this at the top level. Keep the WeChat-specific options as well.
        const page = childrenOf(join(src, 'pages'), file)
        source = source.replace(
          /\bdefineOptions\(\{\s*(?=options:)/,
          "defineOptions({ styleIsolation: '" + (page ? 'app' : 'app-and-page') + "', "
        )
      } else if (platform.startsWith('app-') && file.endsWith('.vue') && file !== join(src, 'App.vue')
        && !childrenOf(join(src, 'pages'), file) && !/\bstyleIsolation\s*:/.test(source)) {
        // Classic apps use their App stylesheet in authored components. In Vapor 2.0 a component
        // defaults to isolated, so a shared class on one of its descendants would otherwise be lost.
        if (/\bdefineOptions\s*\(\s*\{/.test(source)) {
          source = source.replace(/\bdefineOptions\s*\(\s*\{/, "defineOptions({ styleIsolation: 'app', ")
        } else if (/<script\b[^>]*\bsetup\b[^>]*>/.test(source)) {
          source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/, "$&\ndefineOptions({ styleIsolation: 'app' })\n")
        } else if (!/<script\b/.test(source)) {
          source = "<script setup lang=\"ts\">\ndefineOptions({ styleIsolation: 'app' })\n</script>\n" + source
        }
      }
      if (platform === 'web' && /\.u?vue$/.test(file)) {
        source = importWebWotComponents(source, file, parse)
        if (childrenOf(join(src, 'pages'), file)) {
          source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/, tag =>
            tag + "\nimport { useWebVaporPageLifecycle } from '@mobile-core/web-vapor-page'\nuseWebVaporPageLifecycle()\n"
          )
        }
      }
      writeFileSync(target, convert(file, target, source))
    } else copyFileSync(file, target)
  }

  function copyTree(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name)
      if (directory === src && ['_mobile-core', 'manifest.json'].includes(entry.name)) continue
      if (entry.isSymbolicLink())
        throw Error('Check symbolic link before staging application source: ' + file)
      if (entry.isDirectory()) copyTree(file)
      else if (entry.isFile()) emit(file)
    }
  }

  copyTree(src)
  copyTree(sharedRoot)
  if (platform === 'app-harmony' && recipe.harmonyLocation) {
    const plugin = 'mobile-pro-location'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
  }
  if (platform.startsWith('app-') && recipe.nativeLinks) {
    const plugin = 'mobile-pro-links'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
  }
  if (platform.startsWith('app-') && recipe.nativeCredentials) {
    const module = realpathSync(resolve(src, recipe.nativeCredentials.module))
    const implementation = realpathSync(resolve(root, recipe.nativeCredentials.implementation))
    if (!childrenOf(src, module) || !childrenOf(join(root, 'x'), implementation))
      throw Error('Invalid native credential module')
    const plugin = 'mobile-pro-credentials'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
    const target = outputFor(module)
    writeFileSync(target, convert(module, target, readFileSync(implementation, 'utf8')))
  }
  const manifest = makeManifest(readJson(join(src, 'manifest.json')), recipe, platform)
  if (testMiniProgram) {
    manifest['mp-weixin'].appid = 'touristappid'
    manifest.uniStatistics = { enable: false }
  }
  if (platform === 'app-harmony' && recipe.harmonyServices) {
    const plugin = 'mobile-pro-harmony'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), { recursive: true, force: false, errorOnExist: true })
    const sizes = {}
    compileString("@use 'typography'; $_: collect-roles(typography.$roles);", {
      loadPaths: [join(sharedRoot, 'styles')],
      functions: { 'collect-roles($roles)': ([roles]) => {
        for (const [role, pair] of roles.assertMap().contents) {
          sizes[role.assertString().text] = pair.asList.first().assertNumber().value
        }
        return sassNull
      } }
    })
    writeFileSync(join(project, '_mobile-core/harmony-type-roles.ts'),
      'export const harmonyTypeRoles: Readonly<Record<string, number>> = ' + JSON.stringify(sizes, null, 2) + '\n')
  }
  if (platform === 'app-harmony' && recipe.harmonySystemText) {
    const scope = join(project, 'harmony-configs', 'AppScope')
    const appConfig = join(scope, 'app.json5')
    const profiles = join(scope, 'resources', 'base', 'profile')
    // Hosts that supply their own AppScope retain control of their app configuration.
    if (!existsSync(appConfig)) {
      const bundleName = manifest['app-harmony']?.distribute?.bundleName
      if (!bundleName) throw Error('Configure the Harmony bundle name before enabling system text scaling.')
      mkdirSync(profiles, { recursive: true })
      writeJson(appConfig, { app: {
        bundleName,
        versionName: manifest.versionName,
        versionCode: manifest.versionCode,
        icon: '$media:layered_image',
        label: '$string:app_name',
        configuration: '$profile:mobile_text'
      } })
      writeJson(join(profiles, 'mobile_text.json'), { configuration: { fontSizeScale: 'followSystem' } })
    }
  }
  writeJson(join(project, 'manifest.json'), manifest)
  // HBuilderX selects the Web Vapor compiler and its Vue runtime before loading Vite.
  if (platform === 'web') writeFileSync(join(project, '.vapor'), '')
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  writeFileSync(
    join(project, 'index.html'),
    html.replace(/(["'])\/src\/(main\.(?:ts|js|uts))\1/, '$1/$2$1')
  )
  // Run each application's own Vite hooks, including its public environment checks and first paint.
  const hostConfig = slash(relative(project, join(root, 'vite.config.ts')))
  writeFileSync(
    join(project, 'vite.config.ts'),
    'export { default } from ' + JSON.stringify(hostConfig) + '\n'
  )
  const licenses = join(project, 'static', 'fonts')
  mkdirSync(licenses, { recursive: true })
  if (platform.startsWith('app-')) {
    copyFileSync(join(sharedRoot, '../assets/fonts/mobile-pro-icons.ttf'), join(licenses, 'mobile-pro-icons.ttf'))
  }
  for (const name of ['NotoSansSC-OFL.txt', 'BootstrapIcons-MIT.txt']) {
    copyFileSync(join(sharedRoot, '../assets/fonts', name), join(licenses, name))
  }
  const modules = realpathSync(join(root, 'node_modules'))
  symlinkSync(
    modules,
    join(project, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir'
  )
  prepareWotForX(project, root, platform)
  return project
}
