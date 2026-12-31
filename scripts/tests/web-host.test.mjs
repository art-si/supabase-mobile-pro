import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const read = name => coreSource(name + '.ts')

test('the raw shared sources expose no shell SDK imports to vue-tsc', () => {
  // vue-tsc reads all these imports before Uni handles conditional comments.
  for (const name of ['platform', 'android-back', 'app-back', 'android-window']) {
    for (const ref of ts.preProcessFile(read(name)).importedFiles)
      assert.doesNotMatch(ref.fileName, /^@capacitor\//, name)
  }
})

function launch(host, framed = false) {
  const window = { Capacitor: host }
  window.self = window
  window.top = framed ? {} : window
  let changeTheme, launchApp
  const modules = {
    '@dcloudio/uni-app': { onLaunch(fn) { launchApp = fn } },
    './root-back': { bindWebViewBackReset() {} },
    './appearance-preference': { useAppearancePreference: () => ({ isDark: {} }) },
    vue: { watch(_source, fn, options) { assert.equal(options.immediate, true); changeTheme = fn } }
  }
  function load(name) {
    if (modules[name]) return modules[name]
    assert.match(name, /^\.\//)
    const source = preprocess(read(name.slice(2)), { H5: true }, { type: 'js' })
    const { outputText } = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
    } })
    const api = {}
    Function('window', 'exports', 'require', outputText)(window, api, load)
    return modules[name] = api
  }
  load('./app-back').useAppBack()
  load('./android-window').useAndroidWindowTheme()
  launchApp()
  return changeTheme
}

test('browsers, iOS, embedded pages and hosts without the plugins keep their own navigation and bars', () => {
  const host = { getPlatform: () => 'android', registerPlugin: () => assert.fail('unexpected host call') }
  assert.equal(launch(), undefined)
  assert.equal(launch({ ...host, getPlatform: () => 'ios' }), undefined)
  assert.equal(launch(host, true), undefined)
  assert.equal(launch({ ...host, isPluginAvailable: () => false }), undefined)
})

test('the top-level host supplies its own back listener, window theme and system bars', async () => {
  const events = []
  const changeTheme = launch({
    getPlatform: () => 'android',
    Plugins: {
      App: { async addListener(name, listener) { events.push([name, typeof listener]) } },
      SystemBars: { async setStyle({ style }) { events.push(style) } }
    },
    registerPlugin(name) {
      assert.equal(name, 'MobileWindowTheme')
      return { async apply({ dark }) { events.push(dark) } }
    }
  })
  await changeTheme(true)
  await changeTheme(false)
  assert.deepEqual(events, [['backButton', 'function'], true, 'DARK', false, 'LIGHT'])
})
