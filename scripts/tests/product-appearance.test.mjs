import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'

const host = 'https://workspace.example'
const key = 'art.mobile.product-appearance.v1'
const compiled = new Map()
function realm(storage, app, origin = host) {
  const events = new Map()
  const writes = []
  const window = {
    location: new URL(origin),
    addEventListener(name, fn) { events.set(name, [...events.get(name) || [], fn]) },
    dispatch(name, event) { for (const fn of events.get(name) || []) fn(event) }
  }
  window.parent = window
  const document = {
    hidden: false, addEventListener: window.addEventListener,
    documentElement: { style: {}, classList: { toggle() {} } }
  }
  const uni = {
    getStorageSync: k => structuredClone(storage.get(k)),
    setStorageSync(k, value) {
      writes.push(k)
      storage.set(k, structuredClone(value))
    }
  }
  const modules = {
    vue: { ...vue, inject: () => app, onBeforeUnmount() {} },
    './system-appearance': { systemIsDark: () => false, watchSystemTheme() {} },
    './workspace-delivery': { packageOrigin: host }
  }
  function load(name) {
    if (modules[name]) return modules[name]
    if (name === './theme') return load('./theme-presets')
    if (!compiled.has(name)) {
      const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
        .replaceAll('import.meta.env.', 'env.')
      const js = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
      }).outputText
      compiled.set(name, new Function('exports', 'require', 'uni', 'window', 'document', 'env', js))
    }
    const out = modules[name] = {}
    compiled.get(name)(out, load, uni, window, document, { VITE_MOBILE_WORKSPACE_ORIGIN: host })
    return out
  }
  const product = load('./product-appearance')
  product.installProductAppearance(app)
  const display = load('./display-settings').displayForStorage(app)
  const appearance = load('./appearance-preference').useAppearancePreference()
  return { load, window, writes, display, appearance, product }
}

test('a previous app choice migrates once, edits merge across tabs and pageshow restores all settings', async () => {
  const storage = new Map([['fishing', { glass: '极致', motion: '淡入' }], ['hub', { glass: '无' }]])
  realm(storage, 'blank')
  storage.set('defaults', { motion: '滑动' })
  realm(storage, 'defaults')
  assert.equal(storage.has(key), false)
  const fish = realm(storage, 'fishing')
  const hub = realm(storage, 'hub')
  assert.equal(hub.display.settings.glass, '极致')
  assert.equal(hub.display.settings.motion, '淡入')
  await fish.appearance.selectMode('dark')
  fish.display.update({ scale: 120, style: '柔和', black: '纯黑', color: '#ABCDEF', font: '等宽体' })
  // Hub has not received a storage event yet. Its edit must keep the latest scale.
  hub.display.update({ dock: '固定', icons: '填充', presetColor: '#0066cc' })
  assert.equal(hub.display.settings.scale, 120)
  const count = fish.writes.length
  fish.window.dispatch('pageshow', { persisted: true })
  assert.deepEqual(fish.display.settings, hub.display.settings)
  assert.equal(fish.writes.length, count)
  assert.equal(fish.load('./theme-presets').productPreset.value, 'ocean')
  assert.equal(hub.appearance.mode.value, 'dark')
  const reopened = realm(storage, 'another')
  assert.deepEqual(reopened.display.settings, fish.display.settings)
  assert.equal(reopened.appearance.mode.value, 'dark')
  await hub.appearance.selectMode('light')
  hub.display.update({ color: '', presetColor: '#c14b13', motion: '滑动' })
  fish.window.dispatch('storage', { key })
  assert.equal(fish.appearance.mode.value, 'light')
  assert.equal(fish.display.settings.motion, '滑动')
  assert.equal(fish.load('./theme-presets').productPreset.value, undefined)
  assert.equal(fish.display.settings.presetColor, '#c14b13')
})

test('a single runtime shares live settings, but standalone glass and unrelated storage stay independent', () => {
  const env = realm(new Map(), 'workspace')
  env.product.installProductAppearance('module')
  env.product.installProductAppearance('module')
  const { displayForStorage } = env.load('./display-settings')
  const module = displayForStorage('module')
  module.update({ glass: '无', font: '衬线体' })
  assert.equal(env.display.settings.glass, '无')
  assert.equal(env.writes.filter(k => k === key).length, 1)
  assert.equal(displayForStorage('unregistered').settings.glass, '标准')
  env.display.update({ motion: '淡入' })
  assert.equal(module.settings.motion, '淡入')
  assert.equal(module.settings.font, '衬线体')
})

test('only the current child can edit the host, a snapshot never echoes and messages contain no session data', async () => {
  const hub = realm(new Map(), 'hub')
  const child = realm(new Map(), 'child', 'https://app.example')
  child.display.update({ dock: '悬浮', scale: 130 })
  child.writes.length = 0
  const received = [], sent = []
  const frame = { src: child.window.location.href, contentWindow: child.window }
  child.window.parent = hub.window
  const message = (target, source, data, origin = source.location.origin) =>
    target.dispatch('message', { source, origin, data })
  child.window.postMessage = (data, target) => {
    assert.equal(target, child.window.location.origin)
    received.push(data)
    message(child.window, hub.window, data)
  }
  hub.window.postMessage = (data, target) => {
    assert.equal(target, host)
    sent.push(data)
    message(hub.window, child.window, data)
  }
  hub.display.update({ dock: '固定' })
  hub.load('./workspace-display').useWorkspaceDisplay(() => frame, () => 'indigo')
  child.load('./workspace-display').receiveWorkspaceDisplay(child.display)
  assert.equal(child.display.settings.dock, '固定')
  child.window.dispatch('focus')
  assert.equal(child.display.settings.scale, 0)
  assert.equal(sent.length, 1)
  child.display.update({ glass: '极致', motion: '淡入' })
  await child.appearance.selectMode('dark')
  await vue.nextTick()
  assert.equal(hub.display.settings.glass, '极致')
  assert.equal(hub.display.settings.dock, '固定')
  assert.equal(hub.appearance.mode.value, 'dark')
  assert.equal(sent.length, 3)
  assert.deepEqual(Object.keys(sent.at(-1)).sort(), ['mode', 'type'])
  assert.deepEqual(sent[1].changes, { glass: '极致', motion: '淡入' })
  assert.equal(received.length, 2)
  const fake = structuredClone(sent[1])
  fake.changes.glass = '无'
  message(hub.window, {}, fake, child.window.location.origin)
  message(hub.window, child.window, fake, 'https://wrong.example')
  message(hub.window, child.window, { ...fake, changes: { glass: '无', arbitrary: 'bad' } })
  fake.changes.presetColor = 'url(bad)'
  message(hub.window, child.window, fake)
  assert.equal(hub.display.settings.glass, '极致')
  assert.deepEqual(child.writes, [])
})

test('a direct handoff is only a starting value, and a later user choice survives a stale URL', async () => {
  const storage = new Map()
  const direct = realm(storage, 'driver')
  direct.product.applyLaunchAppearance(direct.display, { dock: '固定' }, '#5145bf', 'dark')
  assert.equal(direct.appearance.mode.value, 'dark')
  const hub = realm(storage, 'hub')
  hub.display.update({ presetColor: '#0066cc', dock: '悬浮' })
  await hub.appearance.selectMode('light')
  direct.window.dispatch('pageshow')
  assert.equal(direct.appearance.mode.value, 'light')
  assert.equal(direct.load('./theme-presets').productPreset.value, 'ocean')
  direct.product.applyLaunchAppearance(direct.display, { dock: '固定' }, '#5145bf', 'dark')
  assert.equal(direct.display.settings.dock, '悬浮')
  assert.equal(direct.appearance.mode.value, 'light')
})
