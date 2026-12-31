#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedMobileProRoot, loadMobilePro, resolveMobileProRoot } from './consumer.mjs'

const applicationRoot = process.cwd()
const [command, ...args] = process.argv.slice(2)

if (command === 'cap') {
  throw new Error('请使用 Vapor 构建原生应用：mobile-pro x build <app-android|app-harmony|app-ios>。')
}

const platformRoot = resolve(import.meta.dirname, '..')
if (command === 'x') {
  const driver = resolve(resolveMobileProRoot(applicationRoot), 'scripts/mobile-x.mjs')
  const { runMobileX } = await import(pathToFileURL(driver).href)
  await runMobileX(applicationRoot, args)
} else if (command === 'design') {
  const { describeMobileDesign, linkMobileDesign } = await import('./mobile-design.mjs')
  if (args.length && !(args.length === 1 && args[0] === '--link')) {
    throw new Error('用法：mobile-pro design [--link]')
  }
  if (args[0] === '--link') linkMobileDesign(platformRoot, applicationRoot)
  console.log(describeMobileDesign(platformRoot))
} else if (command === 'init') {
  const [target, option, source] = args
  if (args.length !== 3 || option !== '--pro') {
    throw new Error('用法：mobile-pro init <新目录> --pro <固定包地址或 file: 路径>')
  }
  const { scaffoldMobileApp } = await import('./mobile-scaffold.mjs')
  console.log(scaffoldMobileApp(platformRoot, target, source))
} else if (command === 'check-scaffold') {
  if (args.length) throw new Error('用法：mobile-pro check-scaffold')
  const { checkMobileScaffold } = await import('./mobile-scaffold.mjs')
  const { pkg, pages } = checkMobileScaffold(applicationRoot)
  console.log(pkg.name + '：Pro 依赖、Vapor 配置和 ' + pages.length + ' 个页面通过检查。')
} else if (command === 'prepare' || command === 'typecheck') {
  const { prepareMobileCore } = await loadMobilePro(applicationRoot)
  prepareMobileCore(applicationRoot)
}

const tools = {
  uni: ['@dcloudio/vite-plugin-uni', 'uni'],
  vite: ['vite', 'vite'],
  typecheck: ['vue-tsc', 'vue-tsc']
}

if (!['design', 'init', 'check-scaffold', 'prepare', 'x'].includes(command)) {
  if (!Object.hasOwn(tools, command)) {
    throw new Error('用法：mobile-pro <design|init|check-scaffold|prepare|uni|vite|typecheck|x> [参数]')
  }
  const [name, bin] = tools[command]
  const require = createRequire(resolve(installedMobileProRoot(applicationRoot), 'package.json'))
  const manifestFile = require.resolve(`${name}/package.json`)
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
  const entry = resolve(dirname(manifestFile), manifest.bin[bin])
  process.argv = [process.execPath, entry, ...args]
  await import(pathToFileURL(entry).href)
}
