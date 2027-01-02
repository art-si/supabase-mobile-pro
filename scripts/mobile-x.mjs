import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  closeSync,
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  writeSync
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { prepareXProject } from './mobile-x-project.mjs'
import { nativeTextProfile, textFonts } from './mobile-text.mjs'

class MixedMapBindingsError extends Error {}

// Vapor can finish with all bytecode present but only the first level of
// static files. Runtime URLs (including theme-specific icons) then fail.
// Read only public artwork and fonts from this exact generated project.
export function completeNativeAssets(project, output, textProfile) {
  const source = join(project, 'static')
  const target = join(output, 'static')
  const restored = []
  const stat = path => lstatSync(path, { throwIfNoEntry: false })
  function directory(path) {
    const entry = stat(path)
    if (entry && !entry.isDirectory()) throw Error('Expected a local asset directory: ' + path)
    return !!entry
  }
  function visit(from, to, folder) {
    if (!directory(from)) return
    directory(to)
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      if (!folder && (entry.isDirectory() || !['favicon.svg', 'login-atlas.png', 'smis-auth-art.svg'].includes(entry.name))) continue
      const src = join(from, entry.name)
      const dest = join(to, entry.name)
      if (entry.isDirectory()) {
        visit(src, dest, folder + '/' + entry.name)
        continue
      }
      if (!/\.(png|webp|svg|jpe?g|gif|ttf|woff2?|otf)$/i.test(entry.name) &&
          !(folder === 'fonts' && /(?:LICENSE|OFL|MIT)\.txt$/i.test(entry.name)) &&
          !(['web-menu-icons', 'mobile-core'].includes(folder) && entry.name === 'RemixIcon-LICENSE.txt')) continue
      if (!entry.isFile() || !stat(src).size) throw Error('Invalid native asset: ' + src)
      const built = stat(dest)
      if (built) {
        if (!built.isFile() || !built.size) throw Error('Invalid native output: ' + dest)
        // A stale font can be nonempty and still map current icon codes to other glyphs.
        if (folder === 'fonts' && /^(?:mobile-pro-icons|wd-icons|(?:pro|tms)-sc-\d{3})\.ttf$/.test(entry.name) &&
            !readFileSync(src).equals(readFileSync(dest)))
          throw Error('Native font differs from the generated project: ' + entry.name)
        continue
      }
      mkdirSync(to, { recursive: true })
      copyFileSync(src, dest, constants.COPYFILE_EXCL)
      restored.push(folder ? folder + '/' + entry.name : entry.name)
    }
  }
  if (textProfile) {
    if (!directory(source) || !directory(join(source, 'fonts'))) throw Error('Missing native fonts directory')
    for (const name of ['mobile-pro-icons.ttf', 'wd-icons.ttf', ...textFonts(textProfile)]) {
      if (!stat(join(source, 'fonts', name))?.isFile()) throw Error('Missing native font: ' + name)
    }
  }
  if (!directory(source)) return restored
  directory(target)
  visit(source, target, '')
  for (const folder of ['app-icons', 'auth-icons', 'brand', 'business-icons', 'fonts', 'map', 'medals', 'mobile-core', 'web-menu-icons'])
    visit(join(source, folder), join(target, folder), folder)
  // Restore native-only brand layers without copying unrelated app files.
  if (directory(join(source, 'app'))) {
    directory(join(target, 'app'))
    visit(join(source, 'app', 'brand'), join(target, 'app', 'brand'), 'app/brand')
  }
  return restored
}

export { completeNativeAssets as completeHarmonyAssets }

export function verifyOutput(platform, directory, nativePlugins = [], textProfile) {
  const ensure = (name) => {
    const file = statSync(join(directory, name), { throwIfNoEntry: false })
    if (!file?.isFile() || !file.size)
      throw Error('The compiler did not produce ' + name + ' in ' + directory)
  }
  if (platform === 'web') {
    ensure('index.html')
    const html = readFileSync(join(directory, 'index.html'), 'utf8')
    const entry = html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1]
    if (!entry || /^https?:/.test(entry)) throw Error('Expected a local compiled Web entry')
    ensure(entry.replace(/^\.?\//, ''))
  } else if (platform === 'mp-weixin') {
    ensure('app.json')
    ensure('app.js')
    const app = JSON.parse(readFileSync(join(directory, 'app.json'), 'utf8'))
    const pages = [
      ...app.pages,
      ...(app.subPackages || app.subpackages || []).flatMap((p) =>
        p.pages.map((name) => p.root.replace(/\/$/, '') + '/' + name)
      )
    ]
    for (const page of pages) for (const ext of ['js', 'wxml', 'json']) ensure(page + '.' + ext)
  } else {
    for (const name of ['manifest.json', 'app-config.js', 'app-service.js']) ensure(name)
    const native = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))['uni-app-x']
    if (native?.vapor !== true) throw Error('Native output does not declare Vapor: ' + directory)
    // Vapor bytecode resolves each compiled page and component by its bundleKey at runtime.
    const sources = [join(directory, 'app-service.js')]
    const harmony = platform === 'app-harmony'
    if (harmony) {
      for (const file of ['app-config.ets', 'app-service.ets', 'dynamic.ets']) ensure('import/' + file)
      const assets = join(directory, 'assets')
      for (const entry of readdirSync(assets, { recursive: true })) {
        if (entry.endsWith('.js')) sources.push(join(assets, entry))
      }
    }
    const bundles = new Set()
    // Local files alone are insufficient if the app's startup hook was omitted.
    // Android bundles the hook into app-service, Harmony can emit a separate JS module.
    const fonts = new Map()
    if (textProfile) {
      fonts.set('Mobile Pro Icons', 'mobile-pro-icons.ttf')
      fonts.set('wd-icons', 'wd-icons.ttf')
      if (textProfile === 'tms-sc') fonts.set('TmsSC', 'tms-sc-')
      if (textProfile === 'harmony') fonts.set('ProSC', 'pro-sc-')
    }
    for (const source of sources) {
      const code = readFileSync(source, 'utf8')
      for (const match of code.matchAll(/\bbundleKey["']?\s*:\s*["']([\w$-]+)["']/g)) bundles.add(match[1])
      if (fonts.size && code.includes('loadFontFace')) {
        for (const [call] of code.matchAll(/\bloadFontFace\s*\(\s*\{[^{}]*\}/g)) {
          const family = call.match(/\bfamily["']?\s*:\s*["']([^"']+)["']/)?.[1]
          const file = fonts.get(family)
          if (file && call.includes('/static/fonts/' + file)) fonts.delete(family)
        }
      }
    }
    if (fonts.size) throw Error('Missing native font registration: ' + [...fonts.keys()].join(', '))
    if (!bundles.size) throw Error('No Vapor view bytecode references in ' + directory)
    for (const key of bundles) {
      ensure('bytes/' + key + (platform === 'app-android' ? '.cpp.bytes' : '.bytes'))
      ensure('bytes/' + key + '.style.bytes')
      if (platform === 'app-android') ensure('bytes/' + key + '.kt.bytes')
    }
    for (const plugin of nativePlugins) {
      const prefix = 'uni_modules/' + plugin + '/utssdk/' + platform + '/'
      if (platform === 'app-harmony') {
        ensure(prefix + 'index.ets')
        if (plugin === 'uni-map-amap') {
          const source = readFileSync(join(directory, prefix, 'index.ets'), 'utf8')
          if (/\bfrom\s*['"]@uni_modules\/uni-map-tencent['"]/.test(source))
            throw new MixedMapBindingsError('HarmonyOS AMap output incorrectly imports uni-map-tencent in ' + directory)
          // Some local exports retain the failure handlers but omit their
          // definitions. Catch that before passing a broken HAR to DevEco.
          for (const symbol of ['MapContextFailImpl', 'getErrcode']) {
            if (new RegExp('\\b' + symbol + '\\s*\\(').test(source) &&
                !new RegExp('(?:\\b(?:class|function|let|const|var)\\s+|\\bimport\\s*\\{[^}]*\\b)' + symbol + '\\b').test(source))
              throw new MixedMapBindingsError('HarmonyOS AMap output missing ' + symbol + ' in ' + directory)
          }
        }
        continue
      }
      const nativeSource = prefix + 'src/'
      ensure(nativeSource + (platform === 'app-ios' ? 'index.swift' : 'index.kt'))
      if (plugin === 'uni-map-amap' && platform === 'app-android') {
        const kotlin = readFileSync(join(directory, nativeSource, 'index.kt'), 'utf8')
        if (/\bimport\s+uts\.sdk\.modules\.uniMapTencent\b/.test(kotlin))
          throw new MixedMapBindingsError('Android AMap output incorrectly imports uni-map-tencent in ' + directory)
        // A successful UTS export can omit unierror.uts while keeping its
        // call sites. Reject it before staging or spending a Gradle build.
        for (const [symbol, kind] of [['MapContextFailImpl', 'class'], ['getErrcode', 'fun']]) {
          if (new RegExp('\\b' + symbol + '\\s*\\(').test(kotlin) &&
              !new RegExp('\\b' + kind + '\\s+' + symbol + '\\b').test(kotlin) &&
              !new RegExp('^\\s*import\\s+[\\w.]+\\.' + symbol + '\\s*;?\\s*$', 'm').test(kotlin))
            throw new MixedMapBindingsError('Android AMap output missing ' + symbol + ' in ' + directory)
        }
      }
      if (plugin === 'mobile-pro-credentials')
        ensure(nativeSource + (platform === 'app-ios' ? 'SecureItems.swift' : 'SecureItems.java'))
      if (plugin === 'mobile-pro-links' && platform === 'app-ios') ensure(nativeSource + 'ExternalLinks.swift')
      if (plugin === 'mobile-pro-glass') {
        ensure(nativeSource + 'GlassEffect.java')
        ensure(nativeSource + 'GlassWave.java')
        ensure(nativeSource + 'GlassWash.java')
        ensure(nativeSource + 'GlassInputSurface.java')
        ensure(nativeSource + 'GlassBadgeSurface.java')
        ensure(nativeSource + 'GlassCardLight.java')
        ensure(nativeSource + 'GlassCheckSurface.java')
        ensure(nativeSource + 'GlassDockShadow.java')
        ensure(nativeSource + 'GlassTabSlide.java')
        ensure(nativeSource + 'GlassSheetFocus.java')
        ensure(nativeSource + 'GlassRimSurface.java')
      }
    }
    return { target: 'bytecode', bundles: bundles.size }
  }
}

// HBuilderX can exit successfully after dropping a selector. These messages
// don't carry a WARNING prefix, and some releases decorate lines with a BOM.
export function readNativeCssDiagnostics(log) {
  const lines = log.replace(/\u001b\[[0-9;]*m/g, '').replace(/[\uFEFF\u200B]/g, '').split(/\r?\n/)
  const diagnostics = []
  for (const [index, line] of lines.entries()) {
    const match = line.match(/\[plugin:uni:app-uvue-css\]\s*(?:(WARNING|ERROR)[:：]\s*|(Invalid selector\b))(.*)/i)
    if (!match) continue
    const location = /^\s*at\s+(.+?:\d+(?::\d+)?)\s*$/.exec(lines[index + 1] || '')
    diagnostics.push({
      kind: match[1]?.toLowerCase() ?? 'selector',
      message: ((match[2] ?? '') + match[3]).trim(),
      location: location?.[1] ?? 'unknown'
    })
  }
  return diagnostics
}

export function verifyCompilerDiagnostics(log) {
  const plain = log.replace(/\u001b\[[0-9;]*m/g, '').replace(/\uFEFF/g, '')
  const failure = /\[plugin:[^\]]+\]\s+(?:ERROR\s*:|\[parse-css-font\]\s+Missing required font-size)|条件编译失败\s*[:：]|conditional compilation failed\s*:/i
  const error = plain.split(/\r?\n/).find((line) => failure.test(line))
  if (error) throw Error('The uni-app x compiler reported an error: ' + error.trim())
}

export function readCompilerMode(log, platform) {
  const banner = log
    .split(/\r?\n/)
    .find(
      (line) => /(?:Compiler version|编译器版本)[:：]/i.test(line) && line.includes('uni-app x')
    )
  const version = banner?.match(/[:：]\s*(\d+(?:\.\d+)+)/)?.[1]
  const mode = /蒸汽模式|\bvapor\b/i.test(banner ?? '')
    ? 'Vapor'
    : /\bVDOM/i.test(banner ?? '')
      ? 'VDOM'
      // Mini Programs use the host's WXML renderer, not an App Vapor engine.
      // New compilers therefore omit an App rendering-mode suffix entirely.
      : platform === 'mp-weixin' ? 'MiniProgram' : undefined
  if (!version || !mode)
    throw Error('Could not verify the uni-app x compiler version and rendering mode in its output.')
  if ((platform === 'web' || platform.startsWith('app-')) && mode !== 'Vapor')
    throw Error('The ' + platform + ' build used ' + mode + '. Vapor is required.')
  return { version, mode }
}

async function runCompiler(node, args, options, log) {
  const descriptor = openSync(log, 'wx')
  async function copy(stream, terminal) {
    for await (const bytes of stream) {
      writeSync(descriptor, bytes)
      terminal.write(bytes)
    }
  }
  try {
    const child = spawn(node, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    const results = await Promise.allSettled([
      once(child, 'close'),
      copy(child.stdout, process.stdout),
      copy(child.stderr, process.stderr)
    ])
    for (const result of results) if (result.status === 'rejected') throw result.reason
    const [status, signal] = results[0].value
    if (status !== 0)
      throw Error('HBuilderX exited with ' + (signal ?? 'status ' + status) + '. See ' + log)
  } finally {
    closeSync(descriptor)
  }
}

// HBuilderX emits the local Harmony module as a HAR. Give that module its
// own CMake target so DevEco builds the host's ABIs from the pinned source.
// Direct UTS consumers without this export keep the equivalent ArkTS worker.
export function stageHarmonyDock(directory) {
  const plugin = join(directory, 'uni_modules/mobile-pro-harmony')
  const source = join(import.meta.dirname, '../packages/mobile-core/native/harmony-dock')
  const worker = join(plugin, 'utssdk/app-harmony/HarmonyDock.ets')
  const profilePath = join(plugin, 'build-profile.json5')
  const packagePath = join(plugin, 'oh-package.json5')
  const profile = JSON.parse(readFileSync(profilePath, 'utf8'))
  const pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
  const before = readFileSync(worker, 'utf8')
  const after = before.replace("from './DockLens.ets'", "from './DockNative.ets'")
  if (before === after || profile.buildOption?.externalNativeOptions)
    throw Error('Unexpected Harmony dock module layout in ' + plugin)
  const cpp = join(plugin, 'src/main/cpp')
  cpSync(join(source, 'cpp'), cpp, { recursive: true, force: false, errorOnExist: true })
  cpSync(join(source, 'DockNative.ets'), join(dirname(worker), 'DockNative.ets'))
  profile.buildOption ??= {}
  // HARs default to arm64 even when the enclosing entry targets x86_64.
  // Provide both variants in the module, leaving the host's own filters alone.
  profile.buildOption.externalNativeOptions = {
    path: './src/main/cpp/CMakeLists.txt', abiFilters: ['arm64-v8a', 'x86_64']
  }
  pkg.dependencies ??= {}
  pkg.dependencies['libmobile_pro_dock.so'] = 'file:./src/main/cpp/types/libmobile_pro_dock'
  writeFileSync(profilePath, JSON.stringify(profile, null, 2) + '\n')
  writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n')
  writeFileSync(worker, after)
}

export async function runMobileX(applicationRoot, args, retryMixedMap = true) {
  const [operation, platform, ...extra] = args
  const testMiniProgram = extra.length === 1 && extra[0] === '--test-mini-program'
  if (!['prepare', 'build'].includes(operation) || (extra.length && !testMiniProgram))
    throw Error(
      'Usage: mobile-pro x <prepare|build> <web|mp-weixin|app-android|app-ios|app-harmony> [--test-mini-program]'
    )
  if (operation === 'prepare') {
    console.log(prepareXProject(applicationRoot, platform, { testMiniProgram }))
    return
  }
  if (!process.env.HBUILDERX_ROOT)
    throw Error('Set HBUILDERX_ROOT to the local HBuilderX installation.')
  const hx = resolve(process.env.HBUILDERX_ROOT)
  const compiler = join(hx, 'plugins', 'uniapp-cli-vite')
  const bin = join(compiler, 'node_modules', '@dcloudio', 'vite-plugin-uni', 'bin', 'uni.js')
  const node = join(hx, 'plugins', 'node', process.platform === 'win32' ? 'node.exe' : 'node')
  if (!existsSync(node) || !existsSync(bin))
    throw Error('HBuilderX must contain its Node runtime and uniapp-cli-vite compiler plugin.')
  const project = prepareXProject(applicationRoot, platform, { testMiniProgram })
  const textProfile = nativeTextProfile(
    JSON.parse(readFileSync(join(applicationRoot, 'mobile-x.json'), 'utf8').replace(/^\uFEFF/, '')),
    platform.replace(/^app-/, '')
  )
  const out = join(project, 'unpackage', 'dist', 'build', platform)
  const env = {
    ...process.env,
    HX_APP_ROOT: hx,
    MOBILE_PRO_ROOT: resolve(import.meta.dirname, '..'),
    MOBILE_X_PROJECT: project,
    UNI_INPUT_DIR: project,
    UNI_OUTPUT_DIR: out,
    VITE_ROOT_DIR: project
  }
  // Native API keys have already been placed in their platform manifests.
  // They are never inputs to the Vite client.
  delete env.AMAP_ANDROID_API_KEY
  delete env.AMAP_HARMONY_API_KEY
  if (platform.startsWith('app-')) {
    env.UNI_APP_X_VAPOR = 'true'
    env.UNI_APP_X_DOM2 = 'true'
    env.UNI_APP_PLATFORM = platform.slice('app-'.length)
    // Export native resources locally. The signed application is built and run with its platform SDK.
    env.UNI_UTS_COMPILER_TYPE = 'local'
    env.UNI_APP_X_VAPOR_RENDER_TARGET = 'bytecode'
    env.UNI_APP_X_UVUE_SCRIPT_ENGINE = 'js'
  }
  const log = join(dirname(project), basename(project) + '-' + platform + '.log')
  await runCompiler(
    node,
    [
      bin,
      'build',
      '-p',
      platform === 'web' ? 'h5' : platform,
      '--config',
      join(project, 'vite.config.ts')
    ],
    { cwd: compiler, env },
    log
  )
  const compilerLog = readFileSync(log, 'utf8')
  const engine = readCompilerMode(compilerLog, platform)
  const nativePlugins = ['mobile-pro-credentials', 'mobile-pro-links', 'mobile-pro-location', 'mobile-pro-harmony', 'mobile-pro-glass'].filter(
    (name) => platform.startsWith('app-') && existsSync(join(project, 'uni_modules', name))
  )
  if (['app-android', 'app-harmony'].includes(platform) && existsSync(join(project, 'uni_modules/uni-map-amap')))
    nativePlugins.push('uni-map-amap')
  let views
  try {
    views = verifyOutput(platform, out, nativePlugins, textProfile)
  } catch (error) {
    // HBuilderX can emit foreign imports or incomplete map bindings. Recompile
    // once in a fresh project and never publish the mixed build as usable.
    if (!retryMixedMap || !(error instanceof MixedMapBindingsError)) throw error
    console.warn(error.message + '. Retrying in a fresh project.')
    return runMobileX(applicationRoot, args, false)
  }
  if (platform === 'app-android' || platform === 'app-harmony') {
    const restored = completeNativeAssets(project, out, textProfile)
    if (restored.length) console.log('Restored missing ' + platform + ' artwork and fonts: ' + restored.length)
  }
  if (platform === 'app-harmony') {
    if (nativePlugins.includes('mobile-pro-harmony')) stageHarmonyDock(out)
  }
  const nativeManifest = platform.startsWith('app-')
    ? JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'))['uni-app-x']
    : undefined
  const report = {
    platform,
    project,
    directory: out,
    compiler: engine,
    views,
    ...(platform.startsWith('app-') ? { cssDiagnostics: readNativeCssDiagnostics(compilerLog) } : {}),
    ...(nativeManifest ? { compilerRuleVersion: nativeManifest.compilerRuleVersion, nativePlugins } : {}),
    log,
    testMiniProgram,
    deviceVerified: false
  }
  const name = platform + (testMiniProgram ? '-fixture' : '') + '-last-build.json'
  verifyCompilerDiagnostics(compilerLog)
  writeFileSync(join(dirname(project), name), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ ...report, cssDiagnostics: report.cssDiagnostics?.length }))
  return report
}
