import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { prepareNativeTemplate, prepareTabBarMotion } from '../mobile-x-project.mjs'

const read = path => coreSource(path)
function load(source, deps = {}, globals = {}) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', ...Object.keys(globals), outputText)(api, name => deps[name], ...Object.values(globals))
  return api
}
const springs = load(read('native-dock-spring.ts'), {
  './vendor/liquid-glass/controls/glass/physics': load(read('vendor/liquid-glass/controls/glass/physics.ts'))
})
const model = load(prepareTabBarMotion(read('vendor/liquid-glass/glass-tab-bar-motion.ts')), {
  '../../native-dock-spring': springs
})
const filename = 'MobileNativeGlassTabBar.vue'
const { descriptor, errors } = parse(prepareNativeTemplate(read('components/' + filename), filename), { filename })
assert.deepEqual(errors, [])
const source = descriptor.scriptSetup.content + '\nexport { active, down, move, end, cancel, select, press, ink, lens, pill, transform, projection, painted }'

function bar(t, liquid = false) {
  const scope = vue.effectScope()
  const bounds = { width: 336, left: 83, top: 119 }
  const focused = [], frames = []
  let now = 0, pending, hide, show, unmount, reduced = false
  const api = scope.run(() => load(source, {
    vue: { ...vue, inject: () => vue.ref({}), getCurrentInstance: () => ({ uid: 5 }),
      onMounted(fn) { fn() }, onBeforeUnmount(fn) { unmount = fn } },
    '@dcloudio/uni-app': { onPageHide(fn) { hide = fn }, onPageShow(fn) { show = fn } },
    '../system-insets': { systemInsetsKey:Symbol('insets') },
    '../display-settings': { useControlGlass: () => vue.ref(true) },
    '../frame-scheduler': { createFrameScheduler(render) {
      return { schedule() { pending = render }, cancel() { pending = undefined }, get pending() { return !!pending } }
    } },
    '../glass-binding': { bindGlass: () => reduced ? 0 : 1 },
    '../use-liquid-dock': model,
    '../glass-switch-model': load(read('glass-switch-model.ts')),
    '../native-dock-face': { ...load(read('native-dock-face.ts')), paintDockFace() { frames.push('frosted'); return true } },
    '../native-glass-tracks': { beginTrack: () => 1, openTrackCanvas(_id, _owner, ready) { ready({}) } },
    '../native-glass-vector': { paintVectorLens() { frames.push('liquid'); return true } },
  }, {
    Date: { now: () => now }, defineProps: () => ({ liquid }),
    uni: { getElementById: id => ({ getBoundingClientRect: () => bounds, focus: () => focused.push(id) }) }
  }))
  t.after(() => { unmount(); scope.stop() })
  const point = (x, y = 31) => ({ identifier: 1, clientX: bounds.left + x, clientY: bounds.top + y })
  return {
    ...api, focused, frames, bounds, hide, show,
    start(x) { api.down({ touches: [point(x)] }) },
    drag(x, y) { api.move({ touches: [point(x, y)] }) },
    release(x) { api.end({ touches: [], changedTouches: [point(x)] }) },
    reduce() { reduced = true },
    tick(n = 1) {
      for (let i = 0; i < n; i++) {
        const draw = pending
        pending = undefined
        now += 16
        draw?.()
      }
      return !!pending
    }
  }
}

for (const material of ['liquid', 'frosted']) test(material + ' demo lifts immediately, stretches and lands on the last finger position', t => {
  const b = bar(t, material === 'liquid')
  assert.deepEqual(b.pill.value, { left: '4px', top: '4px', width: '88px', height: '54px' })
  b.start(48)
  b.tick()
  assert.ok(b.lens.value.up > 0)
  b.tick(16)
  assert.ok(b.painted.value)
  assert.deepEqual([...new Set(b.frames)], [material])
  assert.equal(b.ink(0), '#171717')
  assert.notEqual(b.projection(0, false).transform, b.projection(0, true).transform)
  assert.equal(b.projection(3, false).transform, 'scale(1)')
  b.drag(470)
  b.tick(14)
  assert.match(b.transform.value, /^translateX\([1-9]/)
  b.release(470)
  assert.equal(b.active.value, 3)
  b.select(0) // delayed native click on the touch origin
  assert.equal(b.active.value, 3)
  b.tick(3)
  b.start(288)
  b.drag(-40)
  b.tick(3)
  b.release(128)
  assert.equal(b.active.value, 1)
  assert.equal(b.tick(160), false)
  assert.equal(b.ink(1), '#0055b3')
  assert.equal(b.pill.value.left, '84px')
  assert.equal(b.transform.value, 'scale(1)')
})

test('scroll and cancellation preserve the selection, and hidden pages release the clock', t => {
  const b = bar(t)
  b.start(128)
  b.drag(130, 85)
  b.release(130)
  b.select(1)
  assert.equal(b.active.value, 0)
  b.start(128)
  b.drag(288)
  b.cancel()
  b.release(288)
  assert.equal(b.active.value, 0)
  b.start(208)
  b.tick(4)
  b.hide()
  assert.equal(b.tick(), false)
  assert.equal(b.lens.value.up, 0)
  b.bounds.width = 296
  b.show()
  assert.equal(b.pill.value.width, '78px')
})

test('keyboard slides the resting pill, and reduced motion accepts ordinary clicks without animation', t => {
  const b = bar(t)
  b.press({ key: 'ArrowLeft' }, 0)
  assert.equal(b.active.value, 3)
  assert.deepEqual(b.focused, ['glass-tab-bar-5-3'])
  b.tick(3)
  assert.ok(b.lens.value.x > 48 && b.lens.value.x < 288)
  assert.equal(b.lens.value.up, 0)
  b.reduce()
  b.start(128)
  b.release(128)
  b.select(1)
  assert.equal(b.tick(), false)
  assert.equal(b.active.value, 1)
  assert.equal(b.pill.value.left, '84px')
})
