import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  statSync,
  writeFileSync,
  writeSync
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { prepareXProject } from './mobile-x-project.mjs'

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
    // Vapor bytecode resolves each compiled page and component by its bundleKey at runtime.
    const service = readFileSync(join(directory, 'app-service.js'), 'utf8')
    const bundles = new Set(
      Array.from(service.matchAll(/\b(?:bundleKey["']?\s*:\s*)["']([\w$-]+)["']/g), (m) => m[1])
    )
    if (!bundles.size) throw Error('No Vapor view bytecode references in ' + directory)
    for (const key of bundles) {
      ensure('bytes/' + key + (platform === 'app-ios' ? '.bytes' : '.cpp.bytes'))
      ensure('bytes/' + key + '.style.bytes')
      if (platform === 'app-android') ensure('bytes/' + key + '.kt.bytes')
    }
    for (const plugin of nativePlugins) {
      const prefix = 'uni_modules/' + plugin + '/utssdk/' + platform + '/src/'
      ensure(prefix + (platform === 'app-ios' ? 'index.swift' : 'index.kt'))
      if (plugin === 'mobile-pro-credentials')
        ensure(prefix + (platform === 'app-ios' ? 'SecureItems.swift' : 'SecureItems.java'))
      if (plugin === 'mobile-pro-links' && platform === 'app-ios') ensure(prefix + 'ExternalLinks.swift')
    }
    return { target: 'bytecode', bundles: bundles.size }
  }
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
      : undefined
  if (!version || !mode)
    throw Error('Could not verify the uni-app x compiler version and rendering mode in its output.')
  if (platform.startsWith('app-') && mode !== 'Vapor')
    throw Error('The native build used ' + mode + '. Vapor is required.')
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

export async function runMobileX(applicationRoot, args) {
  const [operation, platform, ...extra] = args
  const testMiniProgram = extra.length === 1 && extra[0] === '--test-mini-program'
  if (!['prepare', 'build'].includes(operation) || (extra.length && !testMiniProgram))
    throw Error(
      'Usage: mobile-pro x <prepare|build> <web|mp-weixin|app-android|app-ios> [--test-mini-program]'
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
    env.UNI_APP_PLATFORM = platform.slice('app-'.length)
    // Export native resources locally. The signed application is built and run with its platform SDK.
    env.UNI_UTS_COMPILER_TYPE = 'local'
    env.UNI_APP_X_DOM2 = 'true'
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
  const engine = readCompilerMode(readFileSync(log, 'utf8'), platform)
  const nativePlugins = ['mobile-pro-credentials', 'mobile-pro-links'].filter(
    (name) => platform.startsWith('app-') && existsSync(join(project, 'uni_modules', name))
  )
  const views = verifyOutput(platform, out, nativePlugins)
  const nativeManifest = platform.startsWith('app-')
    ? JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'))['uni-app-x']
    : undefined
  const report = {
    platform,
    project,
    directory: out,
    compiler: engine,
    views,
    ...(nativeManifest ? { compilerRuleVersion: nativeManifest.compilerRuleVersion, nativePlugins } : {}),
    log,
    testMiniProgram,
    deviceVerified: false
  }
  const name = platform + (testMiniProgram ? '-fixture' : '') + '-last-build.json'
  writeFileSync(join(dirname(project), name), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report))
}
