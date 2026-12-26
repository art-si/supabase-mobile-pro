import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { loadConfigFromFile } from 'vite'
import { fileURLToPath } from 'node:url'
import { prepareNativeTemplate, prepareXProject } from '../mobile-x-project.mjs'
import { createMobileViteConfig, normalizeMobileCss, prepareWebVaporRuntime } from '../mobile-runtime.mjs'
import { readCompilerMode, readNativeCssDiagnostics, stageHarmonyDock, verifyCompilerDiagnostics, verifyOutput } from '../mobile-x.mjs'

const platform = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

test('opted-in native panels get one non-interactive light before the card contents', () => {
  const source = '<script setup lang="ts">const items = [1]</script><template>' +
    '<view class="panel stack"><text>A</text></view>' +
    '<MobileAction class="account panel" variant="card"><!-- #ifdef APP -->\n<view/>\n<!-- #endif --></MobileAction>' +
    '<view class="panel" data-glass-skip><text>B</text></view>' +
    '<view class="panel" :data-surface="style"><text>C</text></view>' +
    '<view v-for="id in items"><view class="panel"><text>D</text></view></view>' +
    '<view class="panel"><MobileGlassCardLight /></view>' +
    '<view class="panel mobile-list-card"><text>E</text></view>' +
    '<MobileAction class="panel" variant="row"><text>F</text></MobileAction>' +
    '<view class="panel"><template #action><text>G</text></template></view>' +
    '<view class="panel-title"><text>H</text></view></template>'
  const generate = value => prepareNativeTemplate(source, 'Panel.vue', value)
  assert.doesNotMatch(generate(), /MobileGlassPanelLight/)
  const output = generate('panel')
  assert.deepEqual(parse(output).errors, [])
  assert.equal(output.match(/import MobileGlassPanelLight from/g).length, 1)
  assert.equal(output.match(/<MobileGlassPanelLight \/>/g).length, 2)
  assert.match(output, /class="panel stack"><MobileGlassPanelLight \/>\n<text>A/)
  assert.match(output, /variant="card"><MobileGlassPanelLight \/>\n<!-- #ifdef APP -->/)
})

test('native CJK faces follow the opted-in text roles without touching H5, controls or icon families', async () => {
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  const source = [
    '.headline { font-weight: 700; }',
    '.reading { --book-title-size: var(--mobile-type-title); --book-title-weight: 600; --custom-title-weight: 600; }',
    '.chapter { font-size: var(--mobile-header-title-size); font-weight: var(--book-title-weight); }',
    '.chapter-title { line-height: 1.25; font-size: var(--mobile-header-title-size); font-weight: var(--book-title-weight); }',
    '.custom-title { font-size: 24px; font-weight: var(--custom-title-weight); }',
    '.tracked { font-size: var(--book-title-size); }',
    '.tracked { letter-spacing: 1px; }',
    '.fold-native__label { font-weight: 600; }',
    '.bottom-nav__label { font-weight: 600; }',
    '.menu-label { font-weight: 500; }',
    '.headline, .menu-label { font-size: var(--mobile-type-name, 14px); }',
    '.menu-label, .caption { font-size: var(--mobile-type-label, 13px); }',
    '.custom { font-family: Custom; font-weight: 700; }',
    '.mobile-icon { font-weight: 700; }',
    '.field__input { font-weight: 700; }',
    '.variable { font-weight: var(--tone, 600); }'
  ].join('\n')
  const css = async (native, face, file = '_mobile-core/components/labels.uvue') =>
    (await postcss([normalizeMobileCss(platform, native, face)]).process(source, { from: join(platform, file) })).css
  const harmony = await css(true, 'harmony')
  assert.equal((harmony.match(/ProSC700/g) ?? []).length, 5)
  assert.match(harmony, /\.chapter-title [^}]*transform: translateY\(0.5px\)/)
  assert.doesNotMatch(harmony, /\.chapter [^}]*transform/)
  assert.match(harmony, /\.chapter [^}]*font-weight: var\(--book-title-weight\); font-family: ProSC700/)
  assert.doesNotMatch(harmony, /\.custom-title [^}]*font-family/)
  assert.equal((harmony.match(/ProSC500/g) ?? []).length, 1)
  assert.equal((harmony.match(/ProSC400/g) ?? []).length, 1)
  assert.match(harmony, /\.menu-label \{ font-weight: 500; font-family: ProSC500/)
  assert.doesNotMatch(harmony, /\.menu-label, \.caption [^}]*font-family/)
  assert.match(harmony, /\.caption [^}]*font-family: ProSC400/)
  assert.match(harmony, /\.custom [^}]*font-family: Custom/)
  assert.doesNotMatch(await css(true, 'harmony', '_wot/components/wd-icon/wd-icon.uvue'), /ProSC/)
  const android = await css(true, 'android')
  assert.match(android, /\.chapter-title [^}]*transform: translateY\(0.5px\)/)
  assert.match(android, /\.menu-label, \.caption [^}]*letter-spacing: var\(--mobile-type-label-advance, 0px\)/)
  assert.doesNotMatch(android, /\.tracked [^}]*-advance/)
  assert.doesNotMatch(harmony, /-advance/)
  assert.match(android, /--book-title-weight: 700; --custom-title-weight: 600;/)
  assert.match(android, /\.chapter [^}]*font-weight: var\(--book-title-weight\)/)
  assert.match(android, /\.fold-native__label \{ font-weight: 700;/)
  assert.match(android, /\.bottom-nav__label \{ font-weight: 700;/)
  assert.doesNotMatch(android, /ProSC/)
  assert.equal(await css(true), source)
  assert.equal(await css(false, 'harmony'), source)
})

test('Harmony HAR exports the native dock kernel without changing host ABIs or replacing dependencies', t => {
  const output = mkdtempSync(join(tmpdir(), 'mobile-harmony-optics-'))
  t.after(() => rmSync(output, { recursive: true, force: true }))
  const module = join(output, 'uni_modules/mobile-pro-harmony')
  const bridge = join(module, 'utssdk/app-harmony')
  mkdirSync(bridge, { recursive: true })
  const profile = join(module, 'build-profile.json5')
  const manifest = join(module, 'oh-package.json5')
  const worker = join(bridge, 'HarmonyDock.ets')
  writeFileSync(profile, JSON.stringify({ buildOption: { arkOptions: { obfuscation: {} } } }))
  writeFileSync(manifest, JSON.stringify({ dependencies: { example: '1.0.0' } }))
  writeFileSync(worker, readFileSync(join(platform, 'packages/mobile-core/uni_modules/mobile-pro-harmony/utssdk/app-harmony/HarmonyDock.ets')))
  stageHarmonyDock(output)
  const build = JSON.parse(readFileSync(profile, 'utf8')).buildOption
  assert.deepEqual(build.arkOptions, { obfuscation: {} })
  assert.deepEqual(build.externalNativeOptions, {
    path: './src/main/cpp/CMakeLists.txt', abiFilters: ['arm64-v8a', 'x86_64']
  })
  const deps = JSON.parse(readFileSync(manifest, 'utf8')).dependencies
  assert.equal(deps.example, '1.0.0')
  assert.equal(deps['libmobile_pro_dock.so'], 'file:./src/main/cpp/types/libmobile_pro_dock')
  assert.match(readFileSync(worker, 'utf8'), /from '\.\/DockNative\.ets'/)
  assert.match(readFileSync(join(bridge, 'DockNative.ets'), 'utf8'), /from 'libmobile_pro_dock\.so'/)
  for (const file of ['CMakeLists.txt', 'DockLens.h', 'WorkspaceWash.h', 'DockModule.cpp', 'types/libmobile_pro_dock/Index.d.ts'])
    assert.ok(existsSync(join(module, 'src/main/cpp', file)))
  assert.throws(() => stageHarmonyDock(output), /Unexpected Harmony dock module layout/)
})

test('native CSS diagnostics include silent selector drops and preserve source locations', () => {
  const output = [
    'DEPRECATION WARNING [legacy-js-api]',
    '\u200b\uFEFF[plugin:uni:app-uvue-css] Invalid selector ".card .title".\u200b',
    'at App.uvue:23:1',
    '\x1b[33m[plugin:uni:app-uvue-css] WARNING: unknown property\x1b[0m',
    'at _mobile-core/components/Field.uvue:9:3',
    '[plugin:uni:app-uvue-css] ERROR: unsupported value'
  ]
  assert.deepEqual(readNativeCssDiagnostics(output.join('\r\n')), [
    { kind: 'selector', location: 'App.uvue:23:1', message: 'Invalid selector ".card .title".' },
    { kind: 'warning', location: '_mobile-core/components/Field.uvue:9:3', message: 'unknown property' },
    { kind: 'error', location: 'unknown', message: 'unsupported value' }
  ])
})

test('native declarations keep edge order, compound values, theme scope and Web behavior', async () => {
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  const source = [
    '.field { padding-inline: var(--left, 8px) calc(2px + 10px); margin-block: 2px; word-break: break-word; }',
    '.field:focus-visible { outline: solid; }',
    '.rtl { direction: rtl; inset-inline-start: 10px; inset: 0 2px auto; }',
    '.wot-theme-dark .wd-root-portal { color: white; }',
    '.wd-popup :deep(.wd-popup__close) { overflow-y: auto; height: 44px; }'
  ].join('\n')
  const css = async native => (await postcss([normalizeMobileCss(platform, native)])
    .process(source, { from: join(platform, '_wot/components/wd-popup/wd-popup.vue') })).css
  assert.equal(await css(false), source)
  const output = await css(true)
  assert.match(output, /padding-left: var\(--left, 8px\); padding-right: calc\(2px \+ 10px\)/)
  assert.match(output, /margin-top: 2px; margin-bottom: 2px; word-break: break-all/)
  assert.match(output, /right: 10px; top: 0; right: 2px; bottom: auto; left: 2px/)
  assert.match(output, /\.wot-theme-dark\.wd-root-portal/)
  assert.match(output, /\.wd-popup__close .*height: 44px/)
  assert.doesNotMatch(output, /:focus-visible|overflow-y|\.wd-popup\s/)
})

test('native line limits leave explicit values and unrelated text intact', () => {
  const source = '<template><text class="mobile-native-directory-tile-label">One</text>' +
    '<text class="mobile-icon-picker__name" :max-lines="3">Two</text><text>Three</text></template>'
  assert.equal(prepareNativeTemplate(source, 'Labels.vue'), source.replace('<text ', '<text :max-lines="2" '))
})

test('Vapor derives the same primary and secondary materials as web without overriding explicit choices', () => {
  const input = '<template><MobileAction class="primary compact">Save</MobileAction>' +
    '<mobile-action class="acme-secondary-action">Retry</mobile-action>' +
    '<MobileAction class="primary" :glass-material="material" />' +
    '<MobileAction class="secondary" v-bind="options" />' +
    '<MobileAction class="primary" tone="danger" />' +
    '<MobileAction class="secondary" variant="row" />' +
    '<MobileAction class="primary" data-glass-skip />' +
    '<MobileAction class="secondary" :tone="tone" /></template>'
  const output = prepareNativeTemplate(input, 'Material.vue')
  assert.match(output, /glass-material="tinted" class="primary compact"/)
  assert.match(output, /glass-material="clear" class="acme-secondary-action"/)
  assert.equal(output.match(/ glass-material=/g).length, 2)
})

test('Vapor follows reactive primary and secondary classes on compound buttons', () => {
  const input = `<template><MobileAction class="grow" :class="following ? 'secondary' : 'primary'"><text>Follow</text></MobileAction></template>`
  const output = prepareNativeTemplate(input, 'Follow.vue')
  assert.match(output, /nativeActionMaterial as __mobileProActionMaterial/)
  assert.ok(output.includes(`:glass-material="__mobileProActionMaterial([&quot;grow&quot;, (following ? 'secondary' : 'primary')])"`))
  const explicit = prepareNativeTemplate(input.replace('class="grow"', 'glass-material="clear"'), 'Explicit.vue')
  assert.doesNotMatch(explicit, /__mobileProActionMaterial/)
})

test('Vapor action text follows static and bound tone props', () => {
  const input = '<script setup lang="ts">const tone = "danger"</script><template>' +
    '<MobileAction variant="auth" tone="primary">Submit</MobileAction>' +
    '<MobileAction :tone="tone">Remove</MobileAction></template>'
  const output = prepareNativeTemplate(input, 'Actions.vue')
  assert.match(output, /mobile-action__label--primary">Submit/)
  assert.match(output, /__mobileProActionLabelClasses\(.*\(tone\)\).*Remove/)
})

test('HBuilder native launches enable native CSS and URL compatibility', async (t) => {
  const project = mkdtempSync(join(tmpdir(), 'mobile-pro-hbuilder-'))
  const plugin = join(project, 'node_modules/@dcloudio/vite-plugin-uni')
  mkdirSync(plugin, { recursive: true })
  writeFileSync(join(plugin, 'index.js'), "module.exports = () => ({ name: 'fixture-uni' })\n")
  const names = ['MOBILE_X_PROJECT', 'UNI_CLI_CONTEXT', 'UNI_PLATFORM', 'UNI_APP_PLATFORM']
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]))
  t.after(() => {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name]
      else process.env[name] = previous[name]
    }
    rmSync(project, { recursive: true, force: true })
  })
  process.env.MOBILE_X_PROJECT = project
  process.env.UNI_CLI_CONTEXT = project
  delete process.env.UNI_APP_PLATFORM
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  for (const target of ['app-harmony', 'app-android', 'app-ios', 'h5']) {
    process.env.UNI_PLATFORM = target
    const config = createMobileViteConfig(project)
    for (const lang of ['scss', 'sass']) {
      const options = config.css.preprocessorOptions[lang]
      assert.ok(options.silenceDeprecations.includes('legacy-js-api'))
      assert.equal(options.logger, undefined)
    }
    const native = target !== 'h5'
    assert.equal(config.plugins.some((entry) => entry?.name === 'mobile-native-url-polyfill'), native)
    const result = await postcss(config.css.postcss.plugins)
      .process('.row { display: inline-flex }', { from: join(project, 'App.uvue') })
    assert.equal(result.root.first.first.value, native ? 'flex' : 'inline-flex')
  }
})

test('native styles keep readable sizes and flex direction without rewriting web typography', async () => {
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  const source = ':root, page { --ink: #172033 } .row { display: inline-flex; font: inherit; font-size: max(24rpx, 13px, .8125rem) } .large { font-size: 1.25rem } .dynamic { font-size: var(--title) } .hint { font-size: var(--mobile-type-label, max(12px, .8125rem)) }'
  const run = async (native) => (await postcss([normalizeMobileCss(platform, native)])
    .process(source, { from: join(platform, 'App.uvue') })).root
  const native = await run(true)
  assert.deepEqual(native.nodes[0].selectors, ['page'])
  const styles = Object.fromEntries(native.nodes[1].nodes.map(({ prop, value }) => [prop, value]))
  assert.deepEqual(styles, { display: 'flex', 'flex-direction': 'row', 'font-size': '13px' })
  assert.equal(native.nodes[2].first.value, '20px')
  assert.equal(native.nodes[3].first.value, 'var(--title)')
  assert.equal(native.nodes[4].first.value, 'var(--mobile-type-label, 13px)')
  const web = await run(false)
  assert.deepEqual(web.nodes[0].selectors, [':root', 'page'])
  assert.equal(web.nodes[1].last.value, 'max(24rpx, 13px, .8125rem)')
  const placeholder = '.uni-input-placeholder { top: auto !important; color: gray }'
  const vendorFile = join(platform, 'node_modules/@dcloudio/uni-h5/style/vapor/input.css')
  const fix = await postcss([normalizeMobileCss(platform, false)]).process(placeholder, { from: vendorFile })
  assert.equal(fix.root.first.last.prop, 'transform')
  assert.equal(fix.root.first.last.value, 'none')
  const nativeVendor = await postcss([normalizeMobileCss(platform, true)]).process(placeholder, { from: vendorFile })
  assert.equal(nativeVendor.css, placeholder)
  const authored = await postcss([normalizeMobileCss(platform, false)]).process(placeholder, { from: join(platform, 'Field.uvue') })
  assert.equal(authored.css, placeholder)
  const form = '.otp { flex: 3 1 max(128px, 8rem); min-height: max(52px, 3.25rem) } .hint { flex-basis: 9rem } .fluid { flex: 1 1 50% } .profile { flex: 1 1 calc(56px + var(--fishing-gap) + 8rem) }'
  const layouts = async (native) => (await postcss([normalizeMobileCss(platform, native)])
    .process(form, { from: join(platform, 'Login.uvue') })).root
  const controls = await layouts(true)
  assert.equal(controls.nodes[0].first.value, '3 1 128px')
  assert.equal(controls.nodes[0].last.value, '52px')
  assert.equal(controls.nodes[1].first.value, '144px')
  assert.equal(controls.nodes[2].first.value, '1 1 50%')
  assert.equal(controls.nodes[3].first.value, '1 1 calc(56px + var(--fishing-gap) + 128px)')
  assert.equal((await layouts(false)).toString(), form)
  const flow = '.copy { display: block; text-align: start } .icon { display: inline-block } .rtl { direction: rtl; text-align: start; align-self: end }'
  const runFlow = async native => (await postcss([normalizeMobileCss(platform, native)])
    .process(flow, { from: join(platform, 'Content.uvue') })).root
  const blocks = await runFlow(true)
  assert.deepEqual(blocks.nodes[0].nodes.map(node => node.value), ['flex', 'column', 'left'])
  assert.deepEqual(blocks.nodes[1].nodes.map(node => node.value), ['flex', 'column'])
  assert.deepEqual(blocks.nodes[2].nodes.map(node => node.value), ['rtl', 'right', 'flex-end'])
  assert.equal((await runFlow(false)).toString(), flow)
})

test('Web Vapor uses its running SDK input rules and retains the legacy detached-page guard', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-web-vapor-css-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const sdk = join(root, '@dcloudio/uni-h5')
  const runtime = join(sdk, 'dist-x-vapor/uni-h5.es.js')
  const source = 'export const sdk = true'
  assert.equal(prepareWebVaporRuntime(source, runtime), undefined)
  const legacy = 'function useResizeSensorReset(rootRef) {\n  return () => {\n    const { firstElementChild, lastElementChild } = rootRef.value;'
  assert.match(prepareWebVaporRuntime(legacy, runtime), /if \(\!rootRef\.value\?\.firstElementChild/)
  const styles = join(sdk, 'style/vapor')
  mkdirSync(styles, { recursive: true })
  for (const name of ['input', 'textarea']) writeFileSync(join(styles, name + '.css'), '/* SDK style fixture */')
  const transformed = prepareWebVaporRuntime(source, runtime)
  for (const name of ['input', 'textarea']) assert.ok(transformed.includes('import ' + JSON.stringify(join(styles, name + '.css').split(sep).join('/'))))
  assert.ok(transformed.endsWith(source))
  assert.equal(prepareWebVaporRuntime(source, join(sdk, 'unrelated.js')), undefined)
})

test('a native release contains bytecode for every referenced view', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mobile-pro-vapor-output-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['manifest.json', 'app-config.js', 'app-service.js']) {
    writeFileSync(join(dir, name), '{}')
  }
  assert.throws(() => verifyOutput('app-android', dir), /does not declare Vapor/)
  writeFileSync(join(dir, 'manifest.json'), '{"uni-app-x":{"vapor":true}}')
  assert.throws(() => verifyOutput('app-android', dir), /No Vapor view bytecode/)
  writeFileSync(join(dir, 'app-service.js'), 'use({bundleKey:"Login"});use({"bundleKey":"Home"})')
  mkdirSync(join(dir, 'bytes'))
  for (const key of ['Login', 'Home']) {
    for (const kind of ['cpp', 'style', 'kt']) {
      const file = join(dir, 'bytes', key + '.' + kind + '.bytes')
      writeFileSync(file, key === 'Home' && kind === 'kt' ? '' : 'payload')
    }
  }
  assert.throws(() => verifyOutput('app-android', dir), /Home\.kt\.bytes/)
  writeFileSync(join(dir, 'bytes/Home.kt.bytes'), 'payload')
  assert.deepEqual(verifyOutput('app-android', dir), { target: 'bytecode', bundles: 2 })
  const glass = join(dir, 'uni_modules/mobile-pro-glass/utssdk/app-android/src')
  mkdirSync(glass, { recursive: true })
  for (const name of ['index.kt', 'GlassEffect.java']) writeFileSync(join(glass, name), 'source')
  assert.throws(() => verifyOutput('app-android', dir, ['mobile-pro-glass']), /GlassWave\.java/)
  writeFileSync(join(glass, 'GlassWave.java'), 'source')
  assert.throws(() => verifyOutput('app-android', dir, ['mobile-pro-glass']), /GlassWash\.java/)
  writeFileSync(join(glass, 'GlassWash.java'), 'source')
  assert.throws(() => verifyOutput('app-android', dir, ['mobile-pro-glass']), /GlassDockShadow\.java/)
  writeFileSync(join(glass, 'GlassDockShadow.java'), 'source')
  assert.doesNotThrow(() => verifyOutput('app-android', dir, ['mobile-pro-glass']))
  assert.throws(() => verifyOutput('app-ios', dir), /Login\.bytes/)
  for (const key of ['Login', 'Home']) writeFileSync(join(dir, 'bytes', key + '.bytes'), 'iOS view')
  assert.deepEqual(verifyOutput('app-ios', dir), { target: 'bytecode', bundles: 2 })
  assert.throws(() => verifyOutput('app-ios', dir, ['mobile-pro-links']), /mobile-pro-links.*index\.swift/)
  mkdirSync(join(dir, 'import'))
  for (const file of ['app-config.ets', 'app-service.ets', 'dynamic.ets'])
    writeFileSync(join(dir, 'import', file), 'export {}')
  mkdirSync(join(dir, 'assets/pages/home'), { recursive: true })
  writeFileSync(join(dir, 'assets/pages/home/index.js'), 'use({bundleKey:"Home"})')
  writeFileSync(join(dir, 'app-service.js'), 'use({bundleKey:"Login"})')
  assert.deepEqual(verifyOutput('app-harmony', dir), { target: 'bytecode', bundles: 2 })
  assert.throws(() => verifyOutput('app-harmony', dir, ['mobile-pro-links']), /mobile-pro-links.*index\.ets/)
  const amap = join(dir, 'uni_modules/uni-map-amap/utssdk/app-harmony')
  mkdirSync(amap, { recursive: true })
  writeFileSync(join(amap, 'index.ets'), 'import { Bounds } from "@uni_modules/uni-map-tencent";')
  assert.throws(() => verifyOutput('app-harmony', dir, ['uni-map-amap']), /incorrectly imports uni-map-tencent/)
  const handler = 'const error = new MapContextFailImpl(getErrcode(code));'
  writeFileSync(join(amap, 'index.ets'), handler)
  assert.throws(() => verifyOutput('app-harmony', dir, ['uni-map-amap']), /missing MapContextFailImpl/)
  writeFileSync(join(amap, 'index.ets'), 'class MapContextFailImpl {}\n' + handler)
  assert.throws(() => verifyOutput('app-harmony', dir, ['uni-map-amap']), /missing getErrcode/)
  writeFileSync(join(amap, 'index.ets'), "import { MapContextFailImpl, getErrcode } from '../errors';\n" + handler)
  assert.doesNotThrow(() => verifyOutput('app-harmony', dir, ['uni-map-amap']))
  writeFileSync(join(amap, 'index.ets'), "import { Bounds } from '../interface';")
  assert.doesNotThrow(() => verifyOutput('app-harmony', dir, ['uni-map-amap']))
})

test('web and native builds require an explicit Vapor compiler banner', () => {
  const native = '编译器版本：5.34（uni-app x）蒸汽模式'
  const web = 'Compiler version: 5.34（uni-app x）VDOM模式'
  for (const target of ['web', 'app-android', 'app-ios', 'app-harmony']) {
    assert.deepEqual(readCompilerMode(native, target), { version: '5.34', mode: 'Vapor' })
    assert.throws(() => readCompilerMode(web, target), /Vapor is required/)
    assert.throws(() => readCompilerMode('Build complete. Project name: Vapor', target), /verify/)
  }
  assert.deepEqual(readCompilerMode(web, 'mp-weixin'), { version: '5.34', mode: 'VDOM' })
  const miniProgram = 'Compiler version: 5.38（uni-app x）'
  assert.deepEqual(readCompilerMode(miniProgram, 'mp-weixin'), { version: '5.38', mode: 'MiniProgram' })
  for (const target of ['web', 'app-android', 'app-ios', 'app-harmony']) {
    assert.throws(() => readCompilerMode(miniProgram, target), /verify/)
  }
})

test('compiler errors cannot be treated as successful native builds', () => {
  assert.doesNotThrow(() => verifyCompilerDiagnostics('[plugin:uni:app-uvue-css] WARNING: unused property'))
  assert.throws(() => verifyCompilerDiagnostics('条件编译失败: #ifdef/#ifndef 缺少配对的 #endif\nDONE Build complete.'), /条件编译失败/)
  assert.throws(() => verifyCompilerDiagnostics('[plugin:uni:app-uvue-css] [parse-css-font] Missing required font-size.'), /Missing required font-size/)
  assert.throws(
    () => verifyCompilerDiagnostics('\uFEFF\u001b[31m[plugin:uni:app-uvue-css] ERROR: display grid is unsupported\u001b[0m'),
    /compiler reported an error.*display grid/
  )
})

test('app sources, public Pages output, and production WeChat identity are preserved', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-x-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (name, data) => {
    const file = join(root, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data))
  }
  const recipe = { platforms: ['web', 'mp-weixin', 'app-android', 'app-harmony'], harmonyLocation: true, harmonySystemText: true, harmonyServices: true,
    nativeLinks: ['app-harmony'],
    manifest: { 'app-harmony': { distribute: { bundleName: 'io.mobilepro.test' } } } }
  write('mobile-x.json', recipe)
  write('package.json', { private: true, type: 'module' })
  write('src/pages.json', { pages: [{ path: 'pages/login' }] })
  write('src/manifest.json', {
    versionCode: '7',
    'mp-weixin': { appid: 'fixture-original-id', setting: { urlCheck: true } }
  })
  write(
    'src/pages/login.vue',
    "<script setup>import MobileLogin from '@mobile-core/components/MobileLogin.vue'</script>\n<template><MobileLogin /></template>"
  )
  write('index.html', '<script type="module" src="/src/main.ts"></script>')
  write('vite.config.ts', 'export default () => ({ define: { stagedProject: process.env.MOBILE_X_PROJECT } })')
  write('src/components/ClassConsumer.vue', '<script setup lang="ts">const title = "Title"</script><template><text class="mobile-row__label">{{ title }}</text></template>')
  write('src/components/Isolated.vue', '<script setup>defineOptions({ styleIsolation: "isolated" })</script><template><view /></template>')
  write(
    'src/pages/actions.vue',
    '<template><MobileAction>查看 {{ count }} 项<view /></MobileAction><text>回复<text>{{ name }}</text>：</text></template>'
  )
  write('docs/index.html', 'public entry')
  const nativePermissions = { module: { requestPermissions: [{ name: 'ohos.permission.CAMERA' }] } }
  write('harmony-configs/entry/src/main/module.json5', nativePermissions)
  write('harmony-configs/entry/src/main/resources/base/element/permissions.json', {
    string: [{ name: 'camera_reason', value: 'Capture a selected image' }]
  })
  symlinkSync(
    realpathSync(join(platform, 'node_modules')),
    join(root, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir'
  )
  for (const testMiniProgram of [false, true]) {
    const project = prepareXProject(root, 'mp-weixin', { testMiniProgram })
    assert.equal(existsSync(join(project, '_mobile-core/vendor/liquid-glass/engine.ts')), false)
    assert.equal(existsSync(join(project, '_mobile-core/web-glass-track-2d.ts')), false)
    assert.equal(existsSync(join(project, '.vapor')), false)
    const manifest = JSON.parse(readFileSync(join(project, 'manifest.json'), 'utf8'))
    assert.equal(manifest['uni-app-x'].vapor, true)
    assert.equal(
      manifest['mp-weixin'].appid,
      testMiniProgram ? 'touristappid' : 'fixture-original-id'
    )
    assert.equal(manifest['mp-weixin'].setting.urlCheck, true)
    assert.match(
      readFileSync(join(project, 'pages/login.uvue'), 'utf8'),
      /\.\.\/_mobile-core\/components\/MobileLogin\.uvue/
    )
  }
  assert.throws(() => prepareXProject(root, 'app-ios'), /Unsupported application target/)
  const web = prepareXProject(root, 'web')
  assert.equal(existsSync(join(web, '.vapor')), true)
  assert.equal(JSON.parse(readFileSync(join(web, 'manifest.json'), 'utf8'))['uni-app-x'].styleIsolationVersion, '2')
  assert.match(readFileSync(join(web, 'components/ClassConsumer.uvue'), 'utf8'), /styleIsolation: 'app'/)
  assert.match(readFileSync(join(web, 'components/Isolated.uvue'), 'utf8'), /styleIsolation: "isolated"/)
  const dialog = readFileSync(join(web, '_mobile-core/components/MobileConfirmDialog.uvue'), 'utf8')
  for (const scss of [dialog, readFileSync(join(web, '_mobile-core/styles/workspace.scss'), 'utf8')]) {
    assert.ok(scss.includes("@media not all and #{'((prefers-reduced-transparency: reduce) or (prefers-contrast: more) or (forced-colors: active))'}"))
  }
  assert.ok(dialog.includes("import MobileProWdPopup from '@wot-ui/ui/components/wd-popup/wd-popup.vue'"))
  assert.match(dialog, /<MobileProWdPopup\b/)
  const native = prepareXProject(root, 'app-android')
  const harmony = prepareXProject(root, 'app-harmony')
  for (const project of [web, native, harmony]) {
    const wave = join(project, '_mobile-core/vendor/liquid-glass')
    assert.equal(existsSync(join(wave, 'glass-wave-model.ts')), true)
    assert.equal(existsSync(join(wave, 'LICENSE')), true)
    assert.equal(existsSync(join(wave, 'glass-wave-renderer.ts')), project === web)
    const tabModel = join(wave, 'glass-tab-bar-motion.ts')
    assert.equal(existsSync(tabModel), true)
    if (project !== web) {
      const source = readFileSync(tabModel, 'utf8')
      assert.match(source, /from '..\/..\/native-dock-spring'/)
      assert.doesNotMatch(source, /from '.\/engine'/)
    }
  }
  for (const file of ['web-glass.ts', 'web-glass-track.ts', 'web-glass-track-2d.ts', 'web-glass-popup.ts', 'web-glass-provider.ts', 'web-glass-carousel.ts', 'vendor/liquid-glass/glass-accordion.ts', 'vendor/liquid-glass/glass-carousel.ts', 'vendor/liquid-glass/glass-counter.ts', 'vendor/liquid-glass/glass-popup.ts', 'vendor/liquid-glass/controls/glass/runtime.ts', 'vendor/liquid-glass/glass-sweep.ts', 'vendor/liquid-glass/engine.ts']) {
    for (const dir of [web, native, harmony]) {
      assert.equal(existsSync(join(dir, '_mobile-core', file)), dir === web, file)
    }
  }
  const bridge = '_mobile-core/glass-bridge.ts'
  const lens = 'uni_modules/mobile-pro-glass/utssdk/app-android/GlassEffect.java'
  assert.ok(existsSync(join(native, lens)))
  const shader = readFileSync(join(native, lens), 'utf8')
  assert.match(shader, /float4 tabFace\(float2 p\)/)
  assert.doesNotMatch(shader, /MOBILE_PRO_TAB_FACE|textureLod/)
  assert.ok(existsSync(join(native, lens.replace('GlassEffect.java', 'GlassWave.java'))))
  assert.ok(existsSync(join(native, lens.replace('GlassEffect.java', 'GlassWash.java'))))
  assert.ok(existsSync(join(native, lens.replace('GlassEffect.java', 'GlassDockShadow.java'))))
  assert.match(readFileSync(join(native, bridge), 'utf8'), /updateGlassDockShadow/)
  assert.match(readFileSync(join(native, bridge), 'utf8'), /updateGlassWash/)
  assert.match(readFileSync(join(native, bridge), 'utf8'), /updateGlassWave/)
  assert.match(readFileSync(join(native, bridge), 'utf8'), /from '@\/uni_modules\/mobile-pro-glass'/)
  const visuals = '_mobile-core/harmony-visual-bridge.ts'
  assert.match(readFileSync(join(harmony, visuals), 'utf8'), /from '\.\/harmony-services'/)
  assert.doesNotMatch(readFileSync(join(web, visuals), 'utf8'), /harmony-services/)
  write('mobile-x.json', { ...recipe, nativeGlass:false, nativeTypography:'noto-sc' })
  const androidWithoutGlass = prepareXProject(root, 'app-android')
  write('mobile-x.json', recipe)
  assert.match(readFileSync(join(androidWithoutGlass, bridge), 'utf8'), /function updateGlassWash/)
  assert.match(readFileSync(join(androidWithoutGlass, bridge), 'utf8'), /function updateGlassDockShadow/)
  for (const target of [web, harmony, androidWithoutGlass]) {
    assert.equal(existsSync(join(target, lens)), false)
    assert.doesNotMatch(readFileSync(join(target, bridge), 'utf8'), /uni_modules\/mobile-pro-glass/)
  }
  const previousProject = process.env.MOBILE_X_PROJECT
  try {
    for (const config of [
      'export default { define: { stagedProject: process.env.MOBILE_X_PROJECT } }',
      'export default () => ({ define: { stagedProject: process.env.MOBILE_X_PROJECT } })'
    ]) {
      write('vite.config.ts', config)
      delete process.env.MOBILE_X_PROJECT
      const loaded = await loadConfigFromFile(
        { command: 'serve', mode: 'development' }, join(harmony, 'vite.config.ts')
      )
      assert.equal(loaded.config.define.stagedProject, harmony)
    }
  } finally {
    if (previousProject === undefined) delete process.env.MOBILE_X_PROJECT
    else process.env.MOBILE_X_PROJECT = previousProject
  }
  assert.deepEqual(JSON.parse(readFileSync(join(harmony, 'harmony-configs/entry/src/main/module.json5'), 'utf8')), nativePermissions)
  assert.ok(existsSync(join(harmony, 'harmony-configs/entry/src/main/resources/base/element/permissions.json')))
  assert.equal(existsSync(join(web, 'harmony-configs')), false)
  assert.equal(existsSync(join(native, 'harmony-configs')), false)
  // Only native Wot loading should delegate to the shared Vapor spinner.
  const wotLoading = '_wot/components/wd-loading/wd-loading.vue'
  const webLoading = readFileSync(join(web, wotLoading), 'utf8')
  assert.match(webLoading, /@use '\.\/index\.scss'/)
  assert.doesNotMatch(webLoading, /MobileLoadingStatus/)
  for (const staged of [native, harmony]) {
    const iconPath = '_wot/components/wd-icon/'
    const icons = readFileSync(join(staged, iconPath, 'glyphs.ts'), 'utf8')
    const glyphs = JSON.parse(icons.slice(icons.indexOf(' = ') + 3))
    assert.ok(Object.keys(glyphs).length >= 300)
    assert.equal(glyphs.expand, '\ue809')
    assert.deepEqual(readFileSync(join(staged, 'static/fonts/wd-icons.ttf')), readFileSync(join(staged, iconPath, 'iconfont.ttf')))
    assert.match(readFileSync(join(staged, iconPath, 'wd-icon.vue'), 'utf8'), /<text v-else[\s\S]+{{ glyph }}/)
    assert.match(readFileSync(join(web, iconPath, 'wd-icon.vue'), 'utf8'), /@use '\.\/index.scss'/)
    const stagedLoading = readFileSync(join(staged, wotLoading), 'utf8')
    assert.match(stagedLoading, /MobileLoadingStatus\.uvue/)
    assert.match(stagedLoading, /<MobileLoadingStatus[^>]*indicator-only/)
    assert.match(stagedLoading, /props\.size.*addUnit\(props\.size\)/)
  }
  // Optional third-party props and slot functions must not escape the native bool contract.
  for (const staged of [native, harmony]) {
    for (const component of ['wd-popup', 'wd-button']) {
      const path = join(staged, '_wot/components', component, component + '.vue')
      const { descriptor } = parse(readFileSync(path, 'utf8'), { filename: path })
      const conditions = []
      function visit(node) {
        for (const prop of node.props ?? []) {
          if (prop.type === 7 && ['if', 'else-if', 'show'].includes(prop.name)) conditions.push(prop.exp.content)
        }
        for (const child of node.children ?? []) visit(child)
      }
      visit(descriptor.template.ast)
      assert.ok(conditions.length, component + ' must exercise conditional rendering')
      for (const condition of conditions) assert.ok(condition.trim().startsWith('!!('), component + ': ' + condition)
    }
  }
  assert.equal(JSON.parse(readFileSync(join(harmony, 'manifest.json'), 'utf8'))['uni-app-x'].vapor, true)
  assert.equal(JSON.parse(readFileSync(join(harmony, 'manifest.json'), 'utf8'))['uni-app-x'].styleIsolationVersion, '2')
  assert.ok(existsSync(join(harmony, 'uni_modules/mobile-pro-links/utssdk/app-harmony/index.uts')))
  assert.ok(!existsSync(join(native, 'uni_modules/mobile-pro-links')))
  assert.match(readFileSync(join(harmony, 'uni_modules/mobile-pro-location/utssdk/app-harmony/module.json5'), 'utf8'), /ohos\.permission\.LOCATION/)
  assert.match(readFileSync(join(native, 'components/ClassConsumer.uvue'), 'utf8'), /styleIsolation: 'app'/)
  assert.match(readFileSync(join(native, 'components/Isolated.uvue'), 'utf8'), /styleIsolation: "isolated"/)
  const nativeText = readFileSync(join(harmony, '_mobile-core/harmony-type-roles.ts'), 'utf8')
  assert.match(nativeText, /"title": \[\s*20,\s*18\s*\]/)
  assert.match(nativeText, /"body": \[\s*16,\s*16\s*\]/)
  assert.match(nativeText, /"label": \[\s*13,\s*13\s*\]/)
  assert.match(nativeText, /harmonyNarrowTextWidth = 360/)
  assert.match(readFileSync(join(harmony, 'harmony-configs/AppScope/resources/base/profile/mobile_text.json'), 'utf8'), /followSystem/)
  assert.ok(existsSync(join(harmony, 'uni_modules/mobile-pro-harmony/utssdk/app-harmony/HarmonyJson.ets')))
  assert.ok(!existsSync(join(web, 'uni_modules/mobile-pro-harmony')))
  const actions = readFileSync(join(native, 'pages/actions.uvue'), 'utf8')
  assert.ok(actions.includes('<MobileAction><text class="mobile-action__label">查看 {{ count }} 项</text><view /></MobileAction>'))
  assert.ok(actions.includes('<text><text>回复</text><text>{{ name }}</text><text>：</text></text>'))
  const faces = [400, 500, 700].map(weight => 'pro-sc-' + weight + '.ttf')
  for (const target of [web, androidWithoutGlass, harmony]) {
    for (const face of faces) assert.ok(!existsSync(join(target, 'static/fonts', face)))
  }
  write('mobile-x.json', { ...recipe, nativeTypography: 'noto-sc' })
  const optedIn = prepareXProject(root, 'app-harmony')
  for (const face of faces) {
    assert.deepEqual(readFileSync(join(optedIn, 'static/fonts', face)),
      readFileSync(join(platform, 'packages/mobile-core/assets/fonts', face)))
  }
  assert.throws(() => prepareXProject(root, 'app-android', { testMiniProgram: true }), /only valid/)
  write('src/components/Chooser.vue', "<script setup>import Chooser from '@mobile-core/components/MobileApplicationChooser.vue'</script>\n<template><Chooser /></template>")
  const linkPlugin = 'uni_modules/mobile-pro-links/utssdk/app-android/index.uts'
  assert.ok(!existsSync(join(prepareXProject(root, 'app-android'), linkPlugin)), 'an explicit platform list wins')
  write('mobile-x.json', { ...recipe, nativeLinks: undefined })
  assert.ok(existsSync(join(prepareXProject(root, 'app-android'), linkPlugin)), 'the shared chooser requires native link handling')
  write('mobile-x.json', { ...recipe, manifest: { 'uni-app-x': { vapor: false } } })
  assert.throws(() => prepareXProject(root, 'app-android'), /require Vapor/)
  assert.equal(readFileSync(join(root, 'docs/index.html'), 'utf8'), 'public entry')
  assert.match(readFileSync(join(root, 'src/pages/login.vue'), 'utf8'), /@mobile-core\//)
})

test('Vapor projects static scoped child styles onto their actual nodes only', () => {
  const template = '<template><view class="facts"><view><text class="label">A</text></view></view><text class="label">B</text></template>'
  const style = '.facts > view { flex:1 }\n.facts > view text { color:red }\n.active .label { color:blue }'
  const output = prepareNativeTemplate(template + '<style scoped>' + style + '</style>', 'Facts.vue')
  const result = parse(output, { filename: 'Facts.vue' })
  assert.deepEqual(result.errors, [])
  assert.match(result.descriptor.template.content, /<view class="mobile-local-([a-f0-9]+)-0"><text class="label mobile-local-\1-1">A/)
  assert.ok(output.includes('<text class="label">B</text>'))
  assert.match(result.descriptor.styles[0].content, /\.mobile-local-[a-f0-9]+-1 \{ color:red \}/)
  const browserOnly = template + '<style scoped>/* #ifndef APP && VUE3-VAPOR */\n' + style + '\n/* #endif */</style>'
  assert.equal(prepareNativeTemplate(browserOnly, 'Facts.vue'), browserOnly)
  assert.ok(output.includes('.active .label { color:blue }'))
  const unscoped = template + '<style>' + style + '</style>'
  assert.equal(prepareNativeTemplate(unscoped, 'Facts.vue'), unscoped)
})

test('Vapor normalizes implicit grid and physical borders without guessing explicit column sizes', async () => {
  const require = createRequire(import.meta.url)
  const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
  const css = 'page { min-height:100% } .card { display:grid; place-items:center; border-block:1px solid var(--line) } .cols { display:grid; grid-template-columns:1fr 1fr } .stack { display:grid; gap:4px 8px; row-gap:6px }'
  const render = native => postcss([normalizeMobileCss(platform, native)]).process(css, { from: join(platform, 'Test.uvue') })
  assert.equal((await render(false)).css, css)
  const result = (await render(true)).root.nodes.map(rule => Object.fromEntries(rule.nodes.map(n => [n.prop, n.value])))
  assert.deepEqual(result[0], { flex:'1' })
  assert.equal(result[1].display, 'flex')
  assert.equal(result[1]['flex-direction'], 'column')
  assert.equal(result[1]['align-items'], 'center')
  assert.equal(result[1]['justify-content'], 'center')
  assert.equal(result[1]['border-top'], result[1]['border-bottom'])
  assert.equal(result[1]['border-bottom'], '1px solid var(--line)')
  assert.equal(result[2].display, 'grid')
  assert.equal(result[3]['align-items'], 'stretch')
  assert.equal(result[3].gap, '4px 8px')
  assert.equal(result[3]['row-gap'], '6px')
})
