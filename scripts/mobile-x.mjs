import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  closeSync,
  cpSync,
  existsSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  writeSync
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { prepareXProject } from './mobile-x-project.mjs'

class MixedMapBindingsError extends Error {}

export function verifyOutput(platform, directory, nativePlugins = []) {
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
    for (const source of sources) {
      const code = readFileSync(source, 'utf8')
      for (const match of code.matchAll(/\bbundleKey["']?\s*:\s*["']([\w$-]+)["']/g)) bundles.add(match[1])
    }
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
      if (plugin === 'mobile-pro-credentials')
        ensure(nativeSource + (platform === 'app-ios' ? 'SecureItems.swift' : 'SecureItems.java'))
      if (plugin === 'mobile-pro-links' && platform === 'app-ios') ensure(nativeSource + 'ExternalLinks.swift')
      if (plugin === 'mobile-pro-glass') {
        ensure(nativeSource + 'GlassEffect.java')
        ensure(nativeSource + 'GlassWave.java')
        ensure(nativeSource + 'GlassWash.java')
        ensure(nativeSource + 'GlassDockShadow.java')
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
  if (platform === 'app-harmony' && existsSync(join(project, 'uni_modules/uni-map-amap')))
    nativePlugins.push('uni-map-amap')
  let views
  try {
    views = verifyOutput(platform, out, nativePlugins)
  } catch (error) {
    // HBuilderX can emit foreign imports or incomplete map bindings. Recompile
    // once in a fresh project and never publish the mixed build as usable.
    if (!retryMixedMap || !(error instanceof MixedMapBindingsError)) throw error
    console.warn(error.message + '. Retrying in a fresh project.')
    return runMobileX(applicationRoot, args, false)
  }
  if (platform === 'app-harmony' && nativePlugins.includes('mobile-pro-harmony')) stageHarmonyDock(out)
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
}
