// Build a relocatable uni_modules component from the same sources used by the apps.
// Explicit entry points keep developer galleries, backends and business routes out.
import { cpSync, mkdtempSync, renameSync, rmSync, readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, posix, dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { compile } from 'sass'
import { normalizeMobileCss } from './mobile-runtime.mjs'
import { coreSource, mobileCoreFiles } from './mobile-core-source.mjs'
import { prepareNativeTemplate, prepareTabBarMotion } from './mobile-x-project.mjs'

const core = fileURLToPath(new URL('../packages/mobile-core/', import.meta.url))
const src = join(core, 'src')
const modules = mobileCoreFiles()
const kit = join(core, 'glass-kit')
const spec = JSON.parse(readFileSync(join(kit, 'package.json'), 'utf8'))
const components = [
  'Workspace', 'TopBar', 'BottomNav', 'AppearanceSettings', 'Segmented', 'Search', 'Action',
  'Checkbox', 'Field', 'Select', 'BottomSheet', 'PickerTrigger', 'Icon', 'GlassActionButton',
  'GlassAccordion', 'GlassButtonGroup', 'GlassBadge', 'GlassCard', 'GlassCardLight', 'GlassCarousel',
  'GlassCounter', 'GlassDateReel', 'GlassIcon', 'GlassMenu', 'GlassSearch', 'GlassSetting',
  'GlassSlider', 'GlassSwitch', 'GlassToast', 'GlassToolbar', 'GlassWaveLayer'
]
const tag = n => 'lg-' + n.replace(/^Glass/, 'Glass-').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
const publicNames = new Map(components.map(n => ['components/Mobile' + n + '.vue', tag(n)]))
const imports = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|@(?:use|forward|import)\s+)(['"])([^'"\r\n]+)\2/g
const external = /^(?:vue|@dcloudio\/uni-app|@wot-ui\/ui\/components\/wd-root-portal\/wd-root-portal.vue|@thegw\/liquidglass-vue(?:\/style.css)?|sass:list)$/
function original(file) {
  const source = coreSource(file)
  if (file === 'vendor/liquid-glass/glass-tab-bar-motion.ts') return prepareTabBarMotion(source)
  if (file === 'components/MobileTopBar.vue') {
    return source.replace("uni.reLaunch({ url: props.backFallback || '/pages/home/index' })",
      'if (props.backFallback) uni.reLaunch({ url: props.backFallback })')
  }
  if (file === 'components/MobileWorkspace.vue') {
    // A standalone component must not subscribe to the Pro host's postMessage channel.
    return source.replace(/^import \{ receiveWorkspaceDisplay \}.*$/m, '')
      .replace(/^if \(display && workspaceAppearance\) receiveWorkspaceDisplay\(display\).*$/m, '')
      // The standalone host opts into scaled header metrics using the
      // same page class as its exported glass controls stylesheet.
      .replace(/let trackTitle = classes\.includes\('workspace-hub'\)\s*\/\/ #ifdef APP-HARMONY\s*trackTitle \|\|= [^\r\n]+\s*\/\/ #endif/,
        "const trackTitle = classes.includes('lg-page')")
  }
  if (file === 'styles/workspace.scss') return source.replace(/^@forward '\.\/transport'.*$/m, '')
  return source
}
function target(file, native) {
  const name = publicNames.get(file)
  const path = name ? 'components/' + name + '/' + name + '.vue' : 'lib/' + file
  return native ? path.replace(/\.vue$/, '.uvue') : path
}
function vapor(source, file) {
  const code = prepareNativeTemplate(source, file)
  if (/defineOptions\(\{\s*options:/.test(code))
    return code.replace(/defineOptions\(\{\s*options:/, "defineOptions({ styleIsolation: 'app-and-page', options:")
  if (/defineOptions\(\{/.test(code)) return code.replace(/defineOptions\(\{/, "defineOptions({ styleIsolation: 'app', ")
  if (/<script\b[^>]*\bsetup\b[^>]*>/.test(code))
    return code.replace(/<script\b[^>]*\bsetup\b[^>]*>/, "$&\ndefineOptions({ styleIsolation: 'app' })")
  return "<script setup lang=\"ts\">\ndefineOptions({ styleIsolation: 'app' })\n</script>\n" + code
}
function dependency(parent, name) {
  const file = name.startsWith('@mobile-core/') ? name.slice(13) : posix.join(posix.dirname(parent), name)
  if (/^\.\.|^\/|\\/.test(file)) throw Error('Non-local reference ' + name)
  for (const path of [file, file + '.ts', file + '.scss', file + '/index.ts']) {
    if (modules.has(path)) return path
  }
  throw Error('Cannot resolve ' + name + ' from ' + parent)
}

// Apply the Pro layout conversion at export time. No PostCSS hooks run on
// the consumer's own styles. Keep OS-specific guards for HBuilderX.
function nativeSheet(folder) {
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  const css = compile(join(folder, 'index.scss')).css
  const guards = [], result = []
  let start = 0
  const native = new Set(['APP', 'APP && VUE3-VAPOR', 'VUE3-VAPOR'])
  const web = new Set(['H5', 'WEB', 'MP', 'MP-WEIXIN'])
  for (const match of css.matchAll(/\/\*\s*#(ifdef|ifndef|endif)\s*([^*]*?)\s*\*\//g)) {
    if (!guards.includes(false)) result.push(css.slice(start, match.index))
    const [, flag, name] = match
    const keep = flag === 'endif' ? guards.pop()
      : native.has(name) ? flag === 'ifdef' : web.has(name) ? flag === 'ifndef' : null
    if (flag !== 'endif') guards.push(keep)
    if (keep === null && !guards.includes(false)) result.push(match[0])
    if (keep === undefined) throw Error('Unexpected stylesheet #endif')
    start = match.index + match[0].length
  }
  if (guards.length) throw Error('Unclosed platform guard')
  result.push(css.slice(start))
  const from = join(folder, 'native.css')
  const output = postcss([normalizeMobileCss(folder, true)]).process(result.join(''), { from })
  const root = output.root
  root.walkAtRules('font-face', rule => rule.walkDecls(decl => {
    if (!['font-family', 'src'].includes(decl.prop)) decl.remove()
  }))
  writeFileSync(from, root.toString())
}

export function exportLiquidGlass(base) {
  if (!/^[a-zA-Z0-9]{2,}-[a-zA-Z0-9]+$/.test(spec.id) || /^(?:uni|dcloud)-/i.test(spec.id))
    throw Error('Invalid DCloud id')
  const parent = resolve(base, 'uni_modules')
  const targetFolder = join(parent, spec.id)
  if (existsSync(targetFolder)) throw Error('Choose an empty output location: ' + targetFolder)
  mkdirSync(parent, {recursive:true})
  const temp = mkdtempSync(join(parent, '.liquid-glass-'))
  try {
    const result = assemble(temp)
    renameSync(temp, targetFolder)
    return { ...result, folder:targetFolder }
  } catch (error) {
    rmSync(temp, {recursive:true, force:true})
    throw error
  }
}

function assemble(folder) {
  const files = new Map()
  function emit(file, native = false) {
    const to = target(file, native)
    if (files.has(to)) return
    files.set(to, '')
    const source = original(file)
    const code = native && file.endsWith('.vue') ? vapor(source, file) : source
    const output = code.replace(imports, (whole, lead, quote, name) => {
      if (external.test(name)) return whole
      if (!name.startsWith('.') && !name.startsWith('@mobile-core/') && name !== 'typography')
        throw Error('Unexpected dependency ' + name + ' in ' + file)
      const found = dependency(file, name)
      emit(found, native)
      let path = posix.relative(posix.dirname(to), target(found, native))
      if (!posix.extname(name)) path = path.replace(/\.(?:ts|scss)$/, '')
      if (!path.startsWith('.')) path = './' + path
      return lead + quote + path + quote
    })
    if (/(@mobile-core\/|VITE_MOBILE_WORKSPACE|\.supabase\.co|diaoyouji|fishing-page|dyj\.|MobileGlassExamples|MobileGlassGallery|\.p12\b|BEGIN PRIVATE KEY)/i.test(output))
      throw Error('Application-specific reference in ' + file)
    files.set(to, output)
  }
  for (const entry of publicNames.keys()) { emit(entry); emit(entry, true) }
  for (const sheet of ['actions', 'icons', 'workspace', 'grouped-list', 'spacing']) emit('styles/' + sheet + '.scss')
  emit('install-glass.ts')
  for (const [path, text] of files) {
    const output = join(folder, path)
    mkdirSync(dirname(output), {recursive:true})
    writeFileSync(output, text)
  }
  for (const file of ['package.json', 'readme.md', 'changelog.md', 'index.ts', 'index.scss'])
    copyFileSync(join(kit, file), join(folder, file))
  for (const file of ['LICENSE', 'LICENSE.vue.txt'])
    copyFileSync(join(src, 'vendor/liquid-glass', file), join(folder, 'lib/vendor/liquid-glass', file))
  copyFileSync(join(core, 'assets/fonts/BootstrapIcons-MIT.txt'), join(folder, 'BootstrapIcons-MIT.txt'))
  mkdirSync(join(folder, 'lib/assets/images'), { recursive: true })
  copyFileSync(join(src, 'assets/images/assistant-spark.png'), join(folder, 'lib/assets/images/assistant-spark.png'))
  writeFileSync(join(folder, 'vite.mjs'), readFileSync(join(kit, 'vite.mjs'), 'utf8')
    .replace('@mobile-core/vendor/liquid-glass/engine', 'virtual:lg-engine'))
  nativeSheet(folder)
  return { folder, components: [...publicNames.values()], files: files.size + 11 }
}

// Only the test project registers every entry. Normal hosts tree-shake
// unused controls and never ship the development harness.
function probeEntries(source, names) {
  const imports = names.map((name, i) =>
    "import Entry" + i + " from './uni_modules/" + spec.id + "/components/" + name + "/" + name + ".uvue'")
  const register = names.map((name, i) => "  app.component('probe-" + name + "', Entry" + i + ")")
  return imports.join('\n') + '\n' + source.replace('  return { app }', register.join('\n') + '\n  return { app }')
}

export function exportExample(directory, platform, probe = false) {
  if (!['h5', 'app-harmony'].includes(platform)) throw Error('Unknown example target')
  const root = resolve(directory)
  if (existsSync(root)) throw Error('Example directory must be new: ' + root)
  const example = join(kit, 'example')
  if (platform === 'h5') {
    cpSync(example, root, {recursive:true})
    return exportLiquidGlass(join(root, 'src'))
  }
  const result = exportLiquidGlass(root)
  mkdirSync(join(root, 'pages/index'), {recursive:true})
  for (const file of ['App.vue', 'pages/index/index.vue', 'pages.json', 'main.ts', 'manifest.json']) {
    let source = readFileSync(join(example, 'src', file), 'utf8').replaceAll(".vue'", ".uvue'")
    if (probe && file === 'main.ts') source = probeEntries(source, result.components)
    if (file === 'App.vue') source = source.replace('index.scss', 'native.css')
    if (file === 'manifest.json') source = JSON.stringify({
      ...JSON.parse(source), versionCode:1, 'uni-app-x':{ styleIsolationVersion:'2', vapor:true },
      uniStatistics:{enable:false}
    }, null, 2) + '\n'
    writeFileSync(join(root, file.replace(/\.vue$/, '.uvue')), source)
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Usage: node scripts/export-liquid-glass.mjs <output> [app-harmony|h5] [--probe]')
  console.log(JSON.stringify(process.argv[3] ? exportExample(process.argv[2], process.argv[3], process.argv[4] === '--probe') : exportLiquidGlass(process.argv[2])))
}
