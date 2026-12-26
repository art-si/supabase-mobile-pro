import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { computed, ref, shallowRef, watch } from 'vue'
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

function compile(source) {
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
}

test('ordinary tab icons stay at 20px with or without an action and artwork respects the fixed dock', () => {
  const nav = readFileSync(new URL('../../packages/mobile-core/src/components/MobileBottomNav.vue', import.meta.url), 'utf8')
  const source = nav.slice(nav.indexOf('const floating ='), nav.indexOf('const index = computed'))
  const props = { liquid: true, items: [{ key: 'tasks' }, { key: 'mine' }] }
  const display = ref({ settings: { dock: '悬浮' } }).value
  for (const mixed of [false, true]) {
    if (mixed) props.items.push({ key: 'assistant', action: true, iconOnly: true })
    const api = {}
    runInNewContext(compile(source + '\nexport { itemIconSize, artworkStyle }'), { exports: api, props, display, computed })
    for (const mode of ['悬浮', '固定']) {
      display.settings.dock = mode
      assert.equal(api.itemIconSize(props.items[0]), 20)
      assert.equal(api.itemIconSize({ iconSize: 18 }), 18)
      assert.equal(api.artworkStyle({ iconSize: 28 }).width, mode === '固定' ? '20px' : '28px')
    }
  }
})

// Let the next tap, page hide or timer run before the browser update callback.
function browserHarness(mode = 'normal') {
  const source = readFileSync(new URL('../../packages/mobile-core/src/web-tab-transition.ts', import.meta.url), 'utf8')
  const nav = readFileSync(new URL('../../packages/mobile-core/src/components/MobileBottomNav.vue', import.meta.url), 'utf8')
  const go = nav.match(/function go\(item:[\s\S]*?\n\}/)[0]
    .replace(/\/\/ #(?:ifdef (?:APP .*|MP-WEIXIN)|ifndef H5)\r?\n[\s\S]*?\/\/ #endif/g, '')
  const updates = [], events = [], timers = new Set()
  const props = { items: ['A', 'B', 'C', 'assistant'].map(key => ({ key, action: key === 'assistant' })), active: 'A', inPlace: true }
  const documentElement = { dataset: {}, style: { removeProperty() {}, setProperty() {} } }
  const listeners = {}
  const root = {
    dataset: {}, querySelector() { return null },
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: type => { delete listeners[type] },
    removeAttribute: () => { delete root.dataset.mobileTabEnter },
  }
  let mounted
  const document = { documentElement, getElementById: () => ({ closest: () => root }), startViewTransition(update) {
    if (mode === 'throw') throw Error('capture unavailable')
    updates.push(update)
    const ready = mode === 'skip' ? Promise.reject(Error('skipped')) : Promise.resolve()
    return { skipTransition() {}, ready, finished: mode === 'skip' ? Promise.resolve() : new Promise(() => {}) }
  } }
  if (mode === 'missing') delete document.startViewTransition
  const api = {}
  const hooks = {
    nextTick: fn => fn(), onMounted: fn => { mounted = fn },
    onPageShow() {}, onPageHide() {}, onBeforeUnmount() {}, watch() {}
  }
  runInNewContext(compile(source + '\nexport ' + go), {
    exports: api, require: () => hooks, document, props, display: { settings: { motion: '滑动' } },
    dock: { barId: 'dock', suppressClick: () => false }, resetRootBack() {},
    index: { get value() { return props.items.findIndex(item => item.key === props.active) } },
    emit(event, key) {
      events.push(key)
      if (event === 'navigate') props.active = key
    },
    matchMedia: () => ({ matches: mode === 'reduce' }),
    setTimeout: (fn, delay) => { fn.delay = delay; timers.add(fn); return fn }, clearTimeout: fn => timers.delete(fn),
  })
  api.useTabArrival(() => props.active, 'dock')
  return {
    events, timers, updates, documentElement, root, arrive: mounted,
    entered: () => listeners.animationend?.({animationName:'mobile-tab-in'}),
    tap: key => api.go(props.items.find(item => item.key === key)),
    timeout: () => { for (const fn of [...timers]) fn() },
  }
}

test('retapping the current tab or invoking an action cancels an uncommitted browser capture', () => {
  for (const last of ['A', 'assistant']) {
    const { tap, updates, events, timers, documentElement } = browserHarness()
    tap('B')
    tap(last)
    updates[0]()
    assert.deepEqual(events, last === 'A' ? [] : ['assistant'])
    assert.equal(timers.size, 0)
    assert.deepEqual(documentElement.dataset, {})
  }
})

test('superseded browser captures cannot navigate or clear the last transition', () => {
  const { tap, updates, events, timeout } = browserHarness()
  tap('B')
  tap('B')
  tap('C')
  assert.equal(updates.length, 2)
  updates[0]()
  updates[1]()
  timeout()
  assert.deepEqual(events, ['C'])
})

test('slow or unavailable browser capture still navigates exactly once', () => {
  for (const mode of ['normal', 'throw', 'reduce']) {
    const { tap, updates, events, timers, timeout } = browserHarness(mode)
    tap('B')
    timeout()
    updates[0]?.()
    timeout() // abandoned destination
    assert.deepEqual(events, ['B'])
    assert.equal(timers.size, 0)
  }
})

test('a failed snapshot still slides the live page once, in both directions', async () => {
  for (const mode of ['throw', 'missing', 'skip', 'timeout']) {
    const { tap, updates, events, timers, timeout, documentElement, root, arrive, entered } = browserHarness(mode)
    for (const [i, key] of ['B','A'].entries()) {
      tap(key)
      if (mode === 'timeout') timeout()
      await Promise.resolve()
      await Promise.resolve()
      updates[i]?.()
      arrive()
      assert.equal(documentElement.dataset.mobileTabTurn, i ? 'previous' : 'next', mode)
      assert.equal(root.dataset.mobileTabEnter, '', mode)
      entered()
      assert.deepEqual(root.dataset, {})
      assert.deepEqual(documentElement.dataset, {})
      assert.equal(timers.size, 0)
    }
    assert.deepEqual(events, ['B','A'])
  }
})

test('a slow first screenshot cannot hold navigation for the duration of the slide', () => {
  const { tap, timers, updates, events, timeout, root, arrive, entered } = browserHarness()
  tap('B')
  assert.equal(timers.size, 1)
  assert.ok([...timers][0].delay <= 100)
  timeout()
  arrive()
  updates[0]()
  assert.equal(root.dataset.mobileTabEnter, '')
  assert.deepEqual(events, ['B'])
  entered()
  assert.equal(timers.size, 0)
})

test('slow arrival retains motion after capture is released without repeating navigation', () => {
  const { tap, updates, events, timeout, root, arrive, entered } = browserHarness()
  tap('B')
  updates[0]()
  timeout()
  arrive()
  assert.equal(root.dataset.mobileTabEnter, '')
  entered()
  assert.deepEqual(events, ['B'])
})

// Run the native branch with deterministic renderer frames. No real timers,
// window or device storage are needed to exercise cached page lifecycles.
function harness(weixin = false) {
  const callbacks = {}
  const tasks = new Set()
  const settings = { motion: '滑动' }
  const schedule = fn => { tasks.add(fn); return fn }
  const hooks = {
    provide: (key, value) => { callbacks[key] = value },
    onShow: fn => { callbacks.show = fn },
    onHide: fn => { callbacks.hide = fn },
    onMounted: fn => { callbacks.mount = fn },
    onBeforeUnmount: fn => { callbacks.unmount = fn },
  }
  const modules = {
    vue: { computed, ref, shallowRef, watch, ...hooks },
    '@dcloudio/uni-app': hooks,
    './display-settings': { useDisplaySettings: () => ({ settings }) },
    './system-insets': { getWindowInfo: () => ({ windowWidth: 393 }) },
  }
  let now = 0
  for (const name of ['frame-scheduler', 'native-motion']) {
    const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
    const exports = {}
    // DCloud supplies false for inactive targets. Missing identifiers cause
    // the standalone preprocessor to discard the entire composite condition.
    const target = { MP_WEIXIN: weixin, APP: !weixin, VUE3_VAPOR: !weixin }
    runInNewContext(compile(preprocess(source, target, { type: 'js' })), {
      exports, require: id => modules[id], setTimeout: schedule, clearTimeout: fn => tasks.delete(fn),
      Date: { now: () => now },
    })
    modules['./' + name] = exports
  }
  function frame() {
    for (const task of [...tasks]) { tasks.delete(task); task() }
  }
  return { ...modules['./native-motion'], callbacks, settings, frame, tasks, expire: () => { now += 2600 } }
}

test('WeChat honors reduced motion in the view and keeps slide and fade fallbacks', () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, settings } = harness(true)
  const tab = ref('feed')
  const panels = useTabPanels(() => tab.value, ['feed', 'mine'])
  callbacks.mount()
  tap('mine', 1, false, 'feed')
  tab.value = 'mine'
  assert.equal(panels.value.mine.style.transform, 'var(--mobile-tab-position, translateX(393px))')
  assert.equal(panels.value.feed.style.opacity, 'var(--mobile-tab-old, 1)')
  settings.motion = '淡入'
  tap('feed', -1, false, 'mine')
  tab.value = 'feed'
  assert.equal(panels.value.feed.style.opacity, 'var(--mobile-tab-new, 0)')
  assert.equal(panels.value.mine.style.opacity, 'var(--mobile-tab-old, 1)')
  callbacks.hide()
  assert.equal(panels.value.mine.visible, false)
})

test('a native tab enters one width, can reverse immediately and clears styles after settling', () => {
  const { rememberNativeTab: tap, useSceneMotion, callbacks, frame, tasks } = harness()
  const tab = ref('first')
  const style = useSceneMotion(() => tab.value)
  callbacks.mount()
  assert.equal(style.value.transform, undefined)
  tap('last', 4)
  tab.value = 'last'
  assert.equal(style.value.transform, 'translateX(393px)')
  assert.equal(style.value.transitionDuration, '0ms')
  frame()
  tap('first', -4)
  tab.value = 'first'
  assert.equal(style.value.transform, 'translateX(-393px)')
  frame()
  frame()
  assert.equal(style.value.transitionDuration, '300ms')
  assert.equal(style.value.transform, 'translateX(0px)')
  frame()
  assert.equal(style.value.transform, undefined)
  assert.equal(tasks.size, 0)
})

test('only a matching native destination consumes the tap, respects fade and cancels on hide', () => {
  const { rememberNativeTab: tap, useSceneMotion, callbacks, settings, tasks, frame, expire } = harness()
  settings.motion = '淡入'
  tap('mine', 1)
  const style = useSceneMotion(() => 'mine')
  assert.equal(style.value.opacity, 0)
  assert.equal(tasks.size, 0)
  callbacks.mount()
  frame()
  frame()
  assert.equal(style.value.transitionDuration, '220ms')
  callbacks.hide()
  assert.equal(tasks.size, 0)
  for (const args of [['other', 1], ['mine', 0], ['mine', 1, true]]) {
    tap(...args)
    callbacks.show()
    assert.equal(style.value.opacity, undefined)
  }
  tap('mine', 1)
  expire()
  callbacks.show()
  assert.equal(style.value.opacity, undefined)
  tap('mine', 1)
  callbacks.show()
  assert.equal(style.value.opacity, 0)
  callbacks.unmount()
  assert.equal(tasks.size, 0)
})

test('in-place native panels travel together and release the outgoing page on reversal or hide', () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, frame, tasks } = harness()
  const tab = ref('feed')
  const offsets = { feed: 900, spots: 72, mine: 0 }
  const panels = useTabPanels(() => tab.value, Object.keys(offsets), { scroll: key => offsets[key] })
  callbacks.mount()
  tap('mine', 3, false, 'feed')
  tab.value = 'mine'
  assert.equal(panels.value.feed.visible, true)
  assert.equal(panels.value.feed.style.pointerEvents, 'none')
  assert.equal(panels.value.feed.style.top, '-900px')
  assert.equal(panels.value.feed.style.transform, 'translateX(0px)')
  assert.equal(panels.value.mine.style.transform, 'translateX(393px)')
  assert.equal(panels.value.spots.visible, false)
  frame()
  frame()
  assert.equal(panels.value.feed.style.transform, 'translateX(-393px)')
  assert.equal(panels.value.mine.style.transform, 'translateX(0px)')
  assert.equal(panels.value.feed.style.transitionDuration, '300ms')
  tap('spots', -2, false, 'mine')
  tab.value = 'spots'
  assert.equal(panels.value.feed.visible, false)
  assert.equal(panels.value.mine.style.top, '72px')
  assert.equal(panels.value.spots.style.transform, 'translateX(-393px)')
  callbacks.hide()
  assert.equal(panels.value.mine.visible, false)
  assert.equal(panels.value.spots.style.transform, undefined)
  assert.equal(tasks.size, 0)
})

test('native panels cross-fade only local siblings, and reduced motion skips both layers', () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, frame, settings, tasks } = harness()
  settings.motion = '淡入'
  const tab = ref('feed')
  const panels = useTabPanels(() => tab.value, ['feed', 'mine'])
  callbacks.mount()
  tap('mine', 1, false, 'feed')
  tab.value = 'mine'
  assert.equal(panels.value.feed.style.opacity, 1)
  assert.equal(panels.value.mine.style.opacity, 0)
  frame()
  frame()
  assert.equal(panels.value.feed.style.opacity, 0)
  assert.equal(panels.value.mine.style.opacity, 1)
  assert.equal(panels.value.mine.style.transitionDuration, '220ms')
  frame()
  assert.equal(panels.value.feed.visible, false)
  tap('feed', -1, false, 'reports')
  tab.value = 'feed'
  assert.equal(panels.value.mine.visible, false)
  tap('mine', 1, true, 'feed')
  tab.value = 'mine'
  assert.equal(panels.value.feed.visible, false)
  assert.equal(panels.value.mine.style.opacity, undefined)
  assert.equal(tasks.size, 0)
})

test('the departing header remembers the outgoing brand and shares both body frames', () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, frame, settings, departingTabHeader, useDepartingHeader } = harness()
  const tab = ref('feed')
  const panels = useTabPanels(() => tab.value, ['feed', 'mine'], { header: true })
  const exit = callbacks[departingTabHeader]
  let title = '钓友集'
  const old = useDepartingHeader(exit, () => title)
  callbacks.mount()
  tap('mine', 1, false, 'feed')
  tab.value = 'mine'
  title = '我的'
  assert.equal(old.value, '钓友集')
  assert.equal(exit.value.pointerEvents, 'none')
  assert.deepEqual(exit.value, panels.value.feed.style)
  frame()
  frame()
  assert.equal(old.value, '钓友集')
  assert.equal(exit.value.transform, 'translateX(-393px)')
  assert.deepEqual(exit.value, panels.value.feed.style)
  settings.motion = '淡入'
  tap('feed', -1, false, 'mine')
  tab.value = 'feed'
  title = '钓友集'
  assert.equal(old.value, '我的')
  frame()
  frame()
  assert.equal(exit.value.opacity, 0)
  assert.equal(exit.value.transitionDuration, '220ms')
  frame()
  assert.equal(old.value, undefined)
  tap('mine', 1, false, 'reports')
  tab.value = 'mine'
  assert.equal(old.value, undefined)
  assert.equal(exit.value, undefined)
  callbacks.hide()
  assert.equal(old.value, undefined)
})

test('the independent report route and its header share one clock, including late failure and cancellation', () => {
  const { rememberNativeTab: tap, useSceneMotion, tabHeaderMotion, tabNavigationFailed, callbacks, frame, tasks } = harness()
  tap('reports', 2, false, 'feed')
  const fail = tabNavigationFailed('reports')
  fail()
  const style = useSceneMotion(() => 'reports', { header: true })
  const header = callbacks[tabHeaderMotion]
  callbacks.mount()
  assert.equal(header.value.transform, undefined)
  assert.equal(tasks.size, 0)
  tap('reports', -1, false, 'mine')
  fail()
  callbacks.show()
  assert.equal(style.value.transform, 'translateX(-393px)')
  assert.deepEqual(header.value, style.value)
  frame()
  frame()
  assert.equal(header.value.transitionDuration, '300ms')
  assert.deepEqual(header.value, style.value)
  callbacks.hide()
  assert.equal(tasks.size, 0)
  assert.equal(header.value.transform, undefined)
  tap('reports', 1, false, 'spots')
  tap('', 0)
  callbacks.show()
  assert.equal(tasks.size, 0)
})
