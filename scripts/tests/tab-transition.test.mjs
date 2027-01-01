import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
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
  const nav = coreSource('components/MobileBottomNav.vue')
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
  const source = coreSource('web-tab-transition.ts')
  const nav = coreSource('components/MobileBottomNav.vue')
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
    replace: key => api.switchWebTab(key, 1, true, () => { props.active = key; events.push(key) }, 'dock', false),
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

test('a captured route keeps the previous frame until the destination mounts or the mount deadline expires', () => {
  for (const late of [false, true]) {
    const { replace, updates, events, timeout, timers, root, arrive } = browserHarness()
    replace('B')
    assert.equal([...timers][0].delay, 100)
    updates[0]()
    assert.deepEqual([...timers].map(fn => fn.delay), [1000])
    if (late) timeout()
    arrive()
    assert.equal(root.dataset.mobileTabEnter, '')
    assert.deepEqual(events, ['B'])
    if (!late) assert.equal(timers.size, 0)
  }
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
function harness(weixin = false, uni, bridge) {
  const callbacks = {}
  const tasks = new Set()
  const settings = { motion: '滑动' }
  const schedule = (fn, delay) => { fn.delay = delay; tasks.add(fn); return fn }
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
    './glass-bridge': bridge,
    './system-insets': { getWindowInfo: () => ({ windowWidth: 393, windowHeight: 852 }) },
  }
  let now = 0
  for (const name of ['vendor/liquid-glass/glass-wave-model', 'native-glass-wave', 'frame-scheduler', 'native-motion']) {
    const source = coreSource(name + '.ts')
    const exports = {}
    // DCloud supplies false for inactive targets. Missing identifiers cause
    // the standalone preprocessor to discard the entire composite condition.
    const target = { MP_WEIXIN: weixin, APP: !weixin, APP_ANDROID: !!bridge, APP_HARMONY: !weixin && !bridge, VUE3_VAPOR: !weixin }
    runInNewContext(compile(preprocess(source, target, { type: 'js' })), {
      exports, uni, require: id => modules[id], setTimeout: schedule, clearTimeout: fn => tasks.delete(fn),
      Date: { now: () => now },
    })
    modules['./' + name] = exports
  }
  function frame(ms = 16) {
    now += ms
    for (const task of [...tasks]) { tasks.delete(task); task() }
  }
  return { ...modules['./native-motion'], callbacks, settings, frame, tasks, advance(ms) { now += ms }, expire: () => { now += 2600 } }
}

const x = style => Number(style.transform.match(/^translateX\(([-.0-9]+)px\)$/)[1])

test('WeChat honors reduced motion in the view and keeps slide and fade fallbacks', () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, settings, frame } = harness(true)
  const tab = ref('feed')
  const panels = useTabPanels(() => tab.value, ['feed', 'mine'])
  callbacks.mount()
  tap('mine', 1, false, 'feed')
  tab.value = 'mine'
  assert.equal(panels.value.mine.style.transform, 'var(--mobile-tab-position, translateX(393px))')
  assert.equal(panels.value.feed.style.opacity, 'var(--mobile-tab-old, 1)')
  frame()
  frame()
  assert.equal(panels.value.mine.style.transitionDuration, '300ms')
  assert.equal(panels.value.feed.style.transform, 'var(--mobile-tab-position, translateX(-393px))')
  settings.motion = '淡入'
  tap('feed', -1, false, 'mine')
  tab.value = 'feed'
  assert.equal(panels.value.feed.style.opacity, 'var(--mobile-tab-new, 0)')
  assert.equal(panels.value.mine.style.opacity, 'var(--mobile-tab-old, 1)')
  frame()
  frame()
  assert.equal(panels.value.feed.style.transitionDuration, '220ms')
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
  assert.equal(style.value.transitionDuration, undefined)
  frame()
  assert.ok(x(style.value) < 393 && x(style.value) > 0)
  tap('first', -4)
  tab.value = 'first'
  assert.equal(style.value.transform, 'translateX(-393px)')
  frame(150)
  // CSS ease-out is approximately 68.46% complete at half duration.
  assert.ok(Math.abs(x(style.value) + 393 * .31536) < .01)
  frame(149)
  assert.ok(x(style.value) < 0)
  frame(1)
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
  frame(110)
  assert.ok(Math.abs(style.value.opacity - .5) < .00001)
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
  frame(150)
  assert.ok(Math.abs(x(panels.value.feed.style) + 393 * .68464) < .01)
  assert.ok(Math.abs(x(panels.value.mine.style) - x(panels.value.feed.style) - 393) < .001)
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

test('Vapor reverses both panels and headers from the rendered position, including a missed first frame', () => {
  for (const motion of ['滑动', '淡入']) {
    const { rememberNativeTab: tap, useTabPanels, callbacks, frame, settings, tasks,
      tabHeaderMotion, departingTabHeader } = harness()
    settings.motion = motion
    const tab = ref('feed')
    const panels = useTabPanels(() => tab.value, ['feed', 'spots'], { header: true })
    const header = callbacks[tabHeaderMotion], oldHeader = callbacks[departingTabHeader]
    callbacks.mount()
    function change(target) {
      tap(target, target === 'spots' ? 1 : -1, false, tab.value)
      tab.value = target
    }
    change('spots')
    change('feed')
    assert.equal(tasks.size, 0)
    assert.equal(panels.value.spots.visible, false)
    assert.equal(oldHeader.value, undefined)
    change('spots')
    frame(95)
    const position = style => motion === '滑动' ? x(style) : style.opacity
    const incoming = position(header.value)
    const outgoing = position(oldHeader.value)
    change('feed')
    assert.equal(tasks.size, 1)
    assert.ok(Math.abs(position(panels.value.feed.style) - outgoing) < .001)
    assert.ok(Math.abs(position(panels.value.spots.style) - incoming) < .001)
    assert.deepEqual(header.value, panels.value.feed.style)
    assert.deepEqual(oldHeader.value, panels.value.spots.style)
    frame(16)
    assert.ok(position(header.value) > outgoing)
    frame(150)
    assert.equal(tasks.size, 0)
    assert.equal(panels.value.spots.visible, false)
    assert.equal(oldHeader.value, undefined)
  }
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
  frame(110)
  assert.ok(Math.abs(panels.value.mine.style.opacity - .5) < .00001)
  assert.equal(panels.value.mine.style.opacity + panels.value.feed.style.opacity, 1)
  frame(109)
  assert.ok(panels.value.feed.visible)
  frame(1)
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

test('the departing header remembers the outgoing brand and shares both body frames', async () => {
  const { rememberNativeTab: tap, useTabPanels, callbacks, frame, settings, departingTabHeader, useDepartingHeader } = harness()
  const tab = ref('feed')
  const panels = useTabPanels(() => tab.value, ['feed', 'mine'], { header: true })
  const exit = callbacks[departingTabHeader]
  const old = useDepartingHeader(exit, () => tab.value === 'feed' ? '钓友集' : '我的')
  callbacks.mount()
  tap('mine', 1, false, 'feed')
  tab.value = 'mine'
  assert.equal(old.value, '钓友集')
  await Promise.resolve()
  assert.equal(exit.value.pointerEvents, 'none')
  assert.deepEqual(exit.value, panels.value.feed.style)
  frame(150)
  assert.equal(old.value, '钓友集')
  assert.ok(Math.abs(x(exit.value) + 393 * .68464) < .01)
  assert.deepEqual(exit.value, panels.value.feed.style)
  settings.motion = '淡入'
  tap('feed', -1, false, 'mine')
  tab.value = 'feed'
  assert.equal(old.value, '我的')
  frame(110)
  assert.ok(Math.abs(exit.value.opacity - .5) < .00001)
  frame(110)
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
  frame(150)
  assert.ok(Math.abs(x(header.value) + 393 * .31536) < .01)
  assert.deepEqual(header.value, style.value)
  callbacks.hide()
  assert.equal(tasks.size, 0)
  assert.equal(header.value.transform, undefined)
  tap('reports', 1, false, 'spots')
  tap('', 0)
  callbacks.show()
  assert.equal(tasks.size, 0)
})

test('Android moves both live panels and headings on the draw clock and reverses from elapsed time', () => {
  const calls = []
  const h = harness(false, {}, { updateTabSlide(...args) { calls.push(args); return 1 } })
  const tab = ref('feed')
  const panels = h.useTabPanels(() => tab.value, ['feed', 'report'], { header: true, panelHost: 'tabs' })
  h.callbacks.mount()
  assert.equal(panels.value.report.id, 'tabs-report')
  assert.equal(h.callbacks[h.tabPanelHost], 'tabs')
  h.rememberNativeTab('report', 1, false, 'feed')
  h.advance(21)
  tab.value = 'report'
  assert.deepEqual(calls[0], ['tabs', 'feed', 'report', 1, 0, 300, 21, 1, false, ''])
  assert.equal(h.tasks.size, 1)
  const [stale] = h.tasks
  assert.equal(stale.delay, 279)
  assert.equal(panels.value.feed.leaving, true)
  assert.equal(panels.value.report.style.transform, undefined)
  assert.equal(h.callbacks[h.tabHeaderMotion].value.transform, undefined)
  h.advance(79)
  h.rememberNativeTab('feed', -1, false, 'report')
  tab.value = 'feed'
  assert.equal(calls[1][3], 0)
  assert.equal(calls[1][7], 1)
  assert.deepEqual(calls[2].slice(0, 4), ['tabs', 'report', 'feed', -1])
  assert.ok(calls[2][4] > .49 && calls[2][4] < .53)
  assert.ok(Math.abs(calls[2][5] - 300 * (1 - calls[2][4])) < .001)
  stale()
  assert.equal(h.callbacks[h.tabPanelMoving].value, true)
  h.callbacks.hide()
  assert.equal(calls[3][3], 0)
  assert.equal(calls[3][7], 2)
  assert.equal(calls[3][8], true)
  assert.equal(h.tasks.size, 0)
  assert.equal(h.callbacks[h.tabPanelMoving].value, false)
  assert.equal(panels.value.report.visible, false)
})

test('Android keeps the departing view until actual layout and uses the last drawn fraction to interrupt', () => {
  const calls = []
  let fraction = 0
  const h = harness(false, {}, {
    updateTabSlide(...args) { calls.push(args); return 1 },
    readTabSlide() { return fraction }
  })
  const tab = ref('feed')
  const panels = h.useTabPanels(() => tab.value, ['feed', 'mine'], { header: true, panelHost: 'tabs' })
  const select = (key, direction) => {
    h.rememberNativeTab(key, direction, false, tab.value)
    tab.value = key
  }
  h.callbacks.mount()
  select('mine', 1)
  h.frame(300)
  assert.equal(panels.value.feed.leaving, true)
  select('feed', -1)
  assert.equal(panels.value.mine.visible, false)
  assert.equal(calls.length, 2)
  assert.equal(calls[1][8], true)
  select('mine', 1)
  h.advance(270)
  fraction = 1 / 3
  select('feed', -1)
  assert.ok(calls.at(-1)[4] > .49 && calls.at(-1)[4] < .53)
  fraction = 1
  h.frame(160)
  assert.equal(calls.at(-1)[8], false)
  assert.equal(panels.value.mine.visible, false)
  assert.equal(h.tasks.size, 0)
})

test('Android skips a never-painted middle page and keeps the actual outgoing header and offset', async () => {
  const calls = []
  const h = harness(false, {}, { updateTabSlide(...args) { calls.push(args); return 1 }, readTabSlide: () => 0 })
  const tab = ref('feed')
  const offsets = { feed: 500, spots: 160, mine: 20 }
  const panels = h.useTabPanels(() => tab.value, Object.keys(offsets), {
    header: true, panelHost: 'tabs', scroll: key => offsets[key]
  })
  const oldTitle = h.useDepartingHeader(h.callbacks[h.departingTabHeader], () => tab.value, true)
  h.callbacks.mount()
  h.rememberNativeTab('spots', 1, false, 'feed')
  tab.value = 'spots'
  await Promise.resolve()
  h.rememberNativeTab('mine', 1, false, 'spots')
  tab.value = 'mine'
  assert.equal(oldTitle.value, 'feed')
  assert.equal(panels.value.feed.leaving, true)
  assert.equal(panels.value.feed.style.top, '-480px')
  assert.equal(panels.value.spots.visible, false)
  assert.equal(calls.at(-1)[1], 'feed')
  assert.equal(calls.at(-1)[9], 'spots')
  assert.equal(h.tasks.size, 1)
  h.callbacks.hide()
})

test('Harmony restores a prepared panel to page flow during activation, reversal and settling', () => {
  for (const motion of ['滑动', '淡入']) {
    const h = harness()
    h.settings.motion = motion
    const tab = ref('feed')
    const panels = h.useTabPanels(() => tab.value, ['feed', 'spots'], {
      header: true, panelHost: 'tabs', prepare: () => true, scroll: key => key === 'feed' ? 84 : 0
    })
    h.callbacks.mount()
    const check = active => {
      const other = active === 'feed' ? 'spots' : 'feed'
      const { style } = panels.value[active]
      assert.equal(style.position, 'relative')
      assert.equal(style.left, '0px')
      assert.equal(style.top, '0px')
      assert.equal(style.pointerEvents, 'auto')
      assert.equal(panels.value[other].style.position, 'absolute')
      assert.equal(panels.value[other].style.pointerEvents, 'none')
    }
    h.frame(120)
    check('feed')
    const select = (next, direction) => {
      h.rememberNativeTab(next, direction, false, tab.value)
      tab.value = next
      check(next)
    }
    select('spots', 1)
    h.frame(80)
    select('feed', -1)
    h.frame(310)
    check('feed')
    select('spots', 1)
    h.frame(310)
    check('spots')
    assert.equal(panels.value.spots.style.minHeight, undefined)
    h.callbacks.unmount()
  }
})

test('a transient tab is prepared again only after its departing form is unmounted', () => {
  const h = harness()
  const tab = ref('feed')
  const panels = h.useTabPanels(() => tab.value, ['feed', 'reports'], {
    header: true, panelHost: 'tabs', prepare: () => true, remount: ['reports']
  })
  h.callbacks.mount()
  const select = (key, direction) => {
    h.rememberNativeTab(key, direction, false, tab.value)
    tab.value = key
  }
  h.frame(120)
  assert.equal(panels.value.reports.prepared, true)
  select('reports', 1)
  h.frame(310)
  assert.equal(panels.value.reports.prepared, undefined)
  select('feed', -1)
  h.frame(100)
  assert.equal(panels.value.reports.leaving, true)
  select('reports', 1)
  h.frame(310)
  assert.equal(panels.value.reports.visible, true)
  select('feed', -1)
  h.frame(310)
  assert.equal(panels.value.reports.visible, false)
  assert.equal(panels.value.reports.prepared, undefined)
  h.frame(120)
  assert.equal(panels.value.reports.prepared, true)
  assert.equal(h.tasks.size, 0)
})

test('Android prepares only opted-in idle panels and retires A on a rapid A to B to C switch', () => {
  const calls = []
  const h = harness(false, {}, { updateTabSlide(...args) { calls.push(args); return 1 }, readTabSlide: () => .4 })
  const tab = ref('feed'), ready = ref(false)
  const panels = h.useTabPanels(() => tab.value, ['feed', 'spots', 'mine'], {
    header: true, panelHost: 'tabs', prepare: () => ready.value
  })
  h.callbacks.mount()
  assert.equal(h.tasks.size, 0)
  ready.value = true
  assert.equal(panels.value.feed.prepared, true)
  assert.equal(panels.value.spots.prepared, undefined)
  ready.value = false
  assert.equal(h.tasks.size, 0)
  ready.value = true
  h.frame(120)
  assert.equal(panels.value.spots.style.position, 'absolute')
  assert.equal(panels.value.spots.style.opacity, 0)
  assert.equal(panels.value.spots.style.pointerEvents, 'none')
  h.rememberNativeTab('spots', 1, false, 'feed')
  tab.value = 'spots'
  assert.equal(panels.value.spots.style.opacity, undefined)
  assert.equal(panels.value.spots.style.position, undefined)
  assert.equal(h.tasks.size, 1)
  h.rememberNativeTab('mine', 1, false, 'spots')
  tab.value = 'mine'
  assert.equal(calls.at(-1)[9], 'feed')
  assert.equal(panels.value.feed.visible, false)
  assert.equal(panels.value.feed.style.opacity, 0)
  assert.equal(panels.value.spots.leaving, true)
  ready.value = false
  h.callbacks.hide()
  assert.equal(h.tasks.size, 0)
})

test('Android without a native panel host uses the elapsed tap time and avoids the bridge for fades', () => {
  let calls = 0
  const h = harness(false, {}, { updateTabSlide() { calls++; return -1 } })
  const tab = ref('feed')
  const panels = h.useTabPanels(() => tab.value, ['feed', 'report'], { header: true, panelHost: 'tabs' })
  h.callbacks.mount()
  h.rememberNativeTab('report', 1)
  h.advance(100)
  tab.value = 'report'
  assert.ok(x(panels.value.feed.style) < -180)
  h.frame(200)
  assert.equal(panels.value.feed.visible, false)
  h.settings.motion = '淡入'
  h.rememberNativeTab('feed', -1)
  tab.value = 'feed'
  assert.equal(panels.value.feed.style.opacity, 0)
  assert.equal(calls, 1)
  h.callbacks.unmount()
  assert.equal(h.tasks.size, 0)
})

test('Vapor keeps only the visible outgoing height until the incoming view settles', () => {
  let reads = 0
  const h = harness(false, {
    getElementById(id) {
      assert.equal(id, 'panels')
      reads++
      return { getBoundingClientRect: () => ({ top: -28, height: 1500 }) }
    }
  })
  const tab = ref('report')
  const panels = h.useTabPanels(() => tab.value, ['feed', 'report'], {
    panelHost: 'panels', scroll: key => key === 'report' ? 100 : 0
  })
  h.callbacks.mount()
  h.rememberNativeTab('feed', -1, false, 'report')
  tab.value = 'feed'
  h.frame(110)
  assert.equal(panels.value.feed.style.minHeight, '780px')
  assert.equal(panels.value.report.style.top, '-100px')
  assert.equal(panels.value.report.style.minHeight, undefined)
  h.frame(190)
  assert.equal(panels.value.feed.style.minHeight, undefined)
  assert.equal(reads, 1)
})

test('the warm header is available on the first frame and updates only after exit', async () => {
  const h = harness()
  const tab = ref('feed')
  h.useTabPanels(() => tab.value, ['feed', 'report'], { header: true })
  const exit = h.callbacks[h.departingTabHeader]
  const artwork = h.useDepartingHeader(exit, () => tab.value, true)
  h.callbacks.mount()
  assert.equal(artwork.value, 'feed')
  assert.equal(exit.value, undefined)
  h.rememberNativeTab('report', 1, false, 'feed')
  tab.value = 'report'
  await Promise.resolve()
  assert.equal(artwork.value, 'feed')
  assert.equal(exit.value.transform, 'translateX(0px)')
  h.frame(300)
  assert.equal(artwork.value, 'report')
  assert.equal(exit.value, undefined)
})
