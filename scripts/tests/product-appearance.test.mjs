import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'

const host = 'https://workspace.example'
const key = 'art.mobile.product-appearance.v1'
const compiled = new Map()
function realm(storage, app, origin = host, shell = 'https://workspace.artsi.invalid') {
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
    './workspace-delivery': { packageOrigin: shell },
    './android-back': {
      bindAndroidFrameBack(fn) { window.back = fn; return () => { delete window.back } },
      createAndroidBackHandler(close) { return close }
    }
  }
  function load(name) {
    if (modules[name]) return modules[name]
    if (name === './theme') return load('./theme-presets')
    if (!compiled.has(name)) {
      const source = coreSource(name + '.ts')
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

test('a separately authenticated child gets back navigation without reading or editing the host appearance', async () => {
  const parent = realm(new Map(), 'workspace', host, host)
  const child = realm(new Map(), 'driver', 'https://driver.example', host)
  child.window.parent = parent.window
  const frame = { src: child.window.location.href, contentWindow: child.window, getClientRects: () => [{}] }
  child.window.postMessage = data => child.window.dispatch('message', { data, source: parent.window, origin: host })
  parent.window.postMessage = data => parent.window.dispatch('message', { data, source: child.window, origin: child.window.location.origin })
  let closed = false
  parent.load('./workspace-display').useWorkspaceDisplay(() => frame, () => 'indigo', () => { closed = true }, () => false)
  parent.display.update({ scale: 135 })
  child.load('./workspace-display').receiveWorkspaceDisplay(child.display)
  await vue.nextTick()
  assert.equal(child.display.hosted, false)
  assert.equal(child.display.settings.scale, 0)
  parent.window.postMessage({ type: 'mobile-display-edit-v1', changes: { scale: 90 } })
  assert.equal(parent.display.settings.scale, 135)
  assert.equal(parent.window.back(true), true)
  assert.equal(closed, true)
})

test('only the connected packaged workspace can send Android Back to the visible frame', () => {
  const parent = realm(new Map(), 'workspace', host, host)
  const child = realm(new Map(), 'mdm', 'https://mdm.example', host)
  const frame = { src: child.window.location.href, contentWindow: child.window, getClientRects: () => [{}] }
  child.window.parent = parent.window
  const message = (to, source, data, origin = source.location.origin) =>
    to.dispatch('message', { data, source, origin })
  let closed = 0, history = 0
  parent.window.history = { back() { history++ } }
  parent.window.postMessage = (data, target) => {
    assert.equal(target, host)
    message(parent.window, child.window, data)
  }
  child.window.postMessage = (data, target) => {
    assert.equal(target, child.window.location.origin)
    message(child.window, parent.window, data)
  }
  parent.load('./workspace-display').useWorkspaceDisplay(() => frame, () => 'indigo', () => closed++)
  assert.equal(parent.window.back(true), true)
  assert.equal(history, 1)
  child.load('./workspace-display').receiveWorkspaceDisplay(child.display)
  message(child.window, parent.window, 'mobile-frame-back-v1', 'https://fake.example')
  message(parent.window, child.window, 'mobile-frame-close-v1', 'https://fake.example')
  message(parent.window, {}, 'mobile-frame-close-v1', child.window.location.origin)
  assert.equal(closed, 0)
  assert.equal(parent.window.back(true), true)
  assert.equal(closed, 1)
  assert.equal(history, 1)
  frame.getClientRects = () => []
  assert.equal(parent.window.back(true), false)
})

const uid = '12345678-abcd-4567-89ab-123456789abc'
test('foreground refreshes reuse a recent successful read and never suppress edits, user changes or a retry', async t => {
  let now = 1_000_000
  t.mock.method(Date, 'now', () => now)
  const device = realm(new Map(), 'workspace')
  const api = device.load('./appearance-preference')
  const calls = []
  let offline = false
  function account(id) {
    return {
      scope: 'https://example.supabase.co', userId: id,
      async read() {
        calls.push(id)
        if (offline) throw Error('offline')
        return { id, user_metadata: {} }
      },
      async write(change) { return { id, user_metadata: api.appearanceUpdate(change).data } }
    }
  }
  api.connectAppearanceAccount(account(uid))
  await api.refreshAppearance()
  device.window.dispatch('focus')
  device.window.dispatch('visibilitychange')
  await api.refreshAppearance('foreground')
  assert.deepEqual(calls, [uid])
  const release = api.pauseForegroundAppearance()
  now += 90_000
  device.window.dispatch('focus')
  await api.refreshAppearance('foreground')
  assert.equal(calls.length, 1)
  assert.equal(await api.selectAppearanceMode('dark'), true)
  assert.equal(calls.length, 2)
  release()
  now += 60_001
  offline = true
  await api.refreshAppearance('foreground')
  offline = false
  await api.refreshAppearance('foreground')
  assert.equal(calls.length, 4)
  await api.refreshAppearance()
  assert.equal(calls.length, 5)
  const other = '11111111-abcd-4567-89ab-123456789abc'
  api.connectAppearanceAccount(account(other))
  await api.refreshAppearance('foreground')
  assert.equal(calls.at(-1), other)
  assert.equal(calls.length, 6)
})

function signIn(device, metadata, id = uid, scope = 'https://example.supabase.co') {
  const api = device.load('./appearance-preference')
  const requests = []
  const account = {
    scope, requests, online: true,
    async read() {
      if (!account.online) throw new Error('offline')
      return { id, user_metadata: structuredClone(metadata) }
    },
    async write(change) {
      const { data } = api.appearanceUpdate(change)
      requests.push(data)
      Object.assign(metadata, data)
      return account.read()
    }
  }
  api.connectAppearanceAccount(account)
  return account
}

test('a separate installation restores all settings, then changes only edited fields', async () => {
  const metadata = { mobile_appearance_v1: 'dark', nickname: 'unchanged' }
  const a = realm(new Map(), 'workspace')
  const account = signIn(a, metadata)
  await a.appearance.refreshAppearance()
  assert.equal(a.appearance.mode.value, 'dark')
  assert.equal(account.requests.length, 0)
  a.display.update({ glass:'极致', motion:'淡入', presetColor:'#0066cc', dock:'固定', font:'衬线体',
    scale:125, color:'#a02b72', icons:'填充', style:'柔和', black:'纯黑' })
  await a.appearance.refreshAppearance()
  assert.deepEqual(metadata.mobile_display_v1, { ...a.display.settings })
  assert.deepEqual(Object.keys(account.requests[0]), ['mobile_display_v1'])
  const b = realm(new Map(), 'driver')
  const other = signIn(b, metadata)
  await b.appearance.refreshAppearance()
  assert.deepEqual({ ...b.display.settings }, { ...a.display.settings })
  assert.equal(other.requests.length, 0)
  b.display.update({ dock:'悬浮' })
  await b.appearance.selectMode('light')
  a.display.update({ glass:'无' })
  await a.appearance.refreshAppearance()
  assert.equal(a.display.settings.dock, '悬浮')
  assert.equal(a.appearance.mode.value, 'light')
  await b.appearance.refreshAppearance()
  assert.equal(b.display.settings.glass, '无')
  assert.equal(metadata.nickname, 'unchanged')
})

test('tabs share only the same project and account, including reload and logout', async () => {
  const storage = new Map()
  const cloud = {}
  const a = realm(storage, 'workspace')
  const b = realm(storage, 'driver')
  const other = realm(storage, 'fishing')
  const account = signIn(a, cloud)
  const sibling = signIn(b, cloud)
  const fish = signIn(other, {}, uid, 'https://fishing.supabase.co')
  await Promise.all([a, b, other].map(device => device.appearance.refreshAppearance()))
  a.display.update({ glass: '极致', scale: 105, dock: '固定', presetColor: '#0066cc' })
  await a.appearance.selectMode('dark')
  const changed = a.writes.find(k => k.endsWith(':display'))
  assert.ok(changed)
  for (const device of [b, other]) device.window.dispatch('storage', { key: changed })
  assert.equal(b.display.settings.scale, 105)
  assert.equal(b.appearance.mode.value, 'dark')
  assert.equal(other.display.settings.scale, 0)
  assert.equal(other.appearance.mode.value, 'auto')
  assert.equal(sibling.requests.length + fish.requests.length, 0)
  assert.equal(storage.has(key), false)
  assert.equal(storage.has('workspace'), false)
  const previous = account.requests.length
  const nextId = '11111111-abcd-4567-89ab-123456789abc'
  const next = signIn(b, {}, nextId)
  assert.equal(b.appearance.mode.value, 'auto')
  assert.equal(b.display.settings.scale, 0)
  assert.equal(b.load('./theme-presets').productPreset.value, undefined)
  await b.appearance.refreshAppearance()
  b.window.dispatch('storage', { key: changed })
  b.window.dispatch('pageshow')
  assert.equal(b.display.settings.scale, 0)
  assert.equal(next.requests.length, 0)
  b.display.update({ dock: '固定' })
  await b.appearance.refreshAppearance()
  b.load('./appearance-preference').connectAppearanceAccount(null)
  assert.equal(b.display.settings.dock, '悬浮')
  assert.equal(account.requests.length, previous)
  const again = realm(storage, 'workspace')
  assert.equal(again.appearance.mode.value, 'auto')
  signIn(again, cloud)
  await again.appearance.refreshAppearance()
  assert.equal(again.display.settings.scale, 105)
  assert.equal(again.appearance.mode.value, 'dark')
})

test('guest preferences never seed an account and unresolved edits stay private', async () => {
  const storage = new Map()
  const device = realm(storage, 'workspace')
  device.display.update({ scale: 130 })
  await device.appearance.selectMode('dark')
  const cloud = {}
  const account = signIn(device, cloud)
  device.display.update({ black: '纯黑' })
  await device.appearance.refreshAppearance()
  assert.equal(account.requests.length, 1)
  assert.equal(cloud.mobile_display_v1.black, '纯黑')
  assert.equal(cloud.mobile_display_v1.scale, 0)
  assert.equal(device.appearance.mode.value, 'auto')
  device.load('./appearance-preference').connectAppearanceAccount(null)
  assert.equal(device.display.settings.black, '标准')
  assert.equal(device.display.settings.scale, 130)
  assert.equal(device.appearance.mode.value, 'dark')
})

test('a known session restores only its own offline cache and rejects mismatched profile responses', async () => {
  const storage = new Map()
  const device = realm(storage, 'workspace')
  const account = signIn(device, { mobile_appearance_v1: 'dark', mobile_display_v1: { scale: 120 } })
  await device.appearance.refreshAppearance()
  const offline = realm(storage, 'workspace')
  const api = offline.load('./appearance-preference')
  account.online = false
  api.connectAppearanceAccount({ ...account, userId: uid })
  assert.equal(offline.display.settings.scale, 120)
  assert.equal(offline.appearance.mode.value, 'dark')
  await offline.appearance.refreshAppearance()
  account.online = true
  api.connectAppearanceAccount({ ...account, userId: '11111111-abcd-4567-89ab-123456789abc' })
  await offline.appearance.refreshAppearance()
  assert.equal(offline.display.settings.scale, 0)
  assert.equal(offline.appearance.mode.value, 'auto')
  assert.equal(account.requests.length, 0)
})

test('offline changes belong only to the verified project and account and survive a restart', async () => {
  const storage = new Map()
  const first = realm(storage, 'fishing')
  const metadata = {}
  const account = signIn(first, metadata)
  await first.appearance.refreshAppearance()
  account.online = false
  first.display.update({ motion:'淡入', color:'#004422' })
  assert.equal(await first.appearance.selectMode('dark'), false)
  const second = realm(storage, 'fishing')
  const other = signIn(second, {}, uid, 'https://other.supabase.co')
  await second.appearance.refreshAppearance()
  assert.equal(other.requests.length, 0)
  assert.equal(second.display.settings.color, '')
  assert.equal(second.appearance.mode.value, 'auto')
  const returning = realm(storage, 'fishing')
  signIn(returning, metadata)
  await returning.appearance.refreshAppearance()
  assert.equal(metadata.mobile_display_v1.motion, '淡入')
  assert.equal(metadata.mobile_appearance_v1, 'dark')
  assert.equal(returning.display.settings.color, '#004422')
})

test('late responses cannot repaint another account or forward arbitrary metadata', async () => {
  const device = realm(new Map(), 'workspace')
  const first = signIn(device, {})
  await device.appearance.refreshAppearance()
  let release
  first.read = () => new Promise(resolve => { release = resolve })
  device.display.update({ glass: '极致' })
  const previous = device.appearance.refreshAppearance()
  const account = signIn(device, { mobile_display_v1: { glass:'无', scale:700, color:'url(evil)' } },
    '11111111-abcd-4567-89ab-123456789abc')
  await device.appearance.refreshAppearance()
  release({ id: uid, user_metadata: { mobile_appearance_v1: 'dark' } })
  await previous
  assert.equal(device.display.settings.glass, '无')
  assert.equal(device.display.settings.color, '')
  assert.equal(device.display.settings.scale, 0)
  assert.equal(first.requests.length + account.requests.length, 0)
})
