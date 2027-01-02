import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const read = name => coreSource(name)
const dialog = read('components/MobileConfirmDialog.vue').replaceAll('\r\n', '\n')
const section = (first, last) => dialog.slice(dialog.indexOf(first), dialog.indexOf(last))

function load(file, dependencies = {}, clock = Date) {
  const exports = {}
  const code = ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  }).outputText
  Function('require', 'exports', 'Date', code)(name => dependencies[name], exports, clock)
  return exports
}

test('the native glass pane uses the H5 spring stops and reverses from the interrupted scale', () => {
  let now = 0
  let render
  const { animateConfirmScale } = load('native-confirm-motion.ts', {
    './native-glass-wave': load('vendor/liquid-glass/glass-wave-model.ts'),
    './frame-scheduler': { createFrameScheduler: cb => ({
      schedule() { render = cb }, cancel() { render = undefined }
    }) }
  }, { now: () => now })
  const stops = dialog.match(/transition:scale 600ms linear\(([^)]+)\)/)[1].split(',').map(Number)
  let scale = .92
  const paint = v => { scale = v }
  const tick = time => { now = time; const cb = render; render = undefined; cb() }
  animateConfirmScale(true, scale, paint)
  for (let i = 0; i < stops.length; i++) {
    tick(i * 600 / (stops.length - 1))
    assert.ok(Math.abs(scale - (.92 + .08 * stops[i])) < 1e-6)
  }
  assert.equal(render, undefined)
  const cancel = animateConfirmScale(false, scale, paint)
  tick(650)
  assert.ok(scale > .97 && scale < 1)
  cancel()
  assert.equal(render, undefined)
  const interrupted = scale
  animateConfirmScale(true, scale, paint)
  tick(650)
  assert.equal(scale, interrupted)
  tick(1250)
  assert.equal(scale, 1)
  animateConfirmScale(false, scale, paint)
  tick(1400)
  assert.equal(scale, .97)
})

test('Harmony waits for the lazy panel, cancels stale frames and respects reduced motion', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const visible = ref(true), panel = ref(), glass = ref(true), reduced = ref(false)
  const events = []
  const code = glassScript(section('// #ifdef APP && VUE3-VAPOR\nconst panelScale =', 'const noticeLayout ='), 'APP_HARMONY')
  const setup = Function('ref', 'computed', 'watch', 'visible', 'panel', 'glass', 'reduced', 'fluid', 'animateConfirmScale',
    code + '\nreturn { panelScale, fadeDuration }')
  const state = scope.run(() => setup(ref, computed, watch, visible, panel, glass, reduced, true,
    (open, value) => { events.push([open, value]); return () => events.push('cancel') }))
  assert.equal(state.fadeDuration.value, 200)
  assert.deepEqual(events, [])
  panel.value = {}
  await nextTick()
  assert.deepEqual(events, [[true, .92]])
  visible.value = false
  await nextTick()
  assert.equal(state.fadeDuration.value, 150)
  assert.deepEqual(events.slice(1), ['cancel', [false, .92]])
  reduced.value = true
  visible.value = true
  await nextTick()
  assert.equal(state.panelScale.value, 1)
  assert.equal(state.fadeDuration.value, 1)
  assert.equal(events.at(-1), 'cancel')
})

test('both Vapor targets keep a fading scrim over the dock until the mounted panel leaves', () => {
  const visible = ref(true), presented = ref(true), panel = ref({})
  for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
    const source = glassScript(section('// #ifdef APP && VUE3-VAPOR\nconst showScrim =', 'function close(outcome:'), platform)
    const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
    const setup = Function('computed','presented','panel','visible','localDialog','popupZIndex','glass','fluid','reduced','expanded','fadeDuration',
      js + '\nreturn { showScrim, scrimStyle }')
    visible.value = presented.value = true
    const state = setup(computed, presented, panel, visible, ref(false), ref(70), ref(true), true, ref(false), visible, ref(150))
    assert.equal(state.showScrim.value, true)
    assert.equal(state.scrimStyle.value.backgroundColor, 'rgba(0,0,0,.3)')
    assert.equal(state.scrimStyle.value.zIndex, platform === 'APP_ANDROID' ? 70 : 69)
    visible.value = false
    assert.equal(state.showScrim.value, true)
    assert.equal(state.scrimStyle.value.opacity, 0)
    presented.value = false
    assert.equal(state.showScrim.value, false)
  }
})

test('Android keeps a single confirmation frame through font changes and interrupted dismissal', async t => {
  const template = section('<template>', '</template>\n\n<style').replace(/<!-- (#[^>]+?) -->/g, '// $1')
  const android = glassScript(template, 'APP_ANDROID')
  assert.match(android, /class="mobile-confirm-scrim mobile-confirm-frame"[\s\S]*?mobile-confirm-hit-area[\s\S]*?ref="panel"/)
  assert.doesNotMatch(android, /<wd-popup/)
  for (const target of ['APP_HARMONY', 'H5']) {
    const other = glassScript(template, target)
    assert.match(other, /<wd-popup/)
    assert.doesNotMatch(other, /mobile-confirm-hit-area/)
  }
  const code = section('watch([visible, panel]', '// #endif\n\n// #ifdef APP && VUE3-VAPOR\nconst showScrim')
  const scope = effectScope()
  t.after(() => scope.stop())
  const visible = ref(false), panel = ref(), presented = ref(false), reduced = ref(false)
  const events = [], timers = new Map()
  const schedule = (run, delay) => { timers.set(run, delay); return run }
  const finish = () => {
    assert.equal(timers.size, 1)
    const [[run, delay]] = timers
    timers.delete(run)
    run()
    return delay
  }
  const bind = Function('visible','panel','presented','watch','reduced','fadeDuration','emit','afterLeave','setTimeout','clearTimeout', code)
  scope.run(() => bind(visible, panel, presented, watch, reduced, computed(() => reduced.value ? 1 : visible.value ? 200 : 150),
    event => events.push(event), () => { presented.value = false; events.push('after-close') }, schedule, token => timers.delete(token)))
  presented.value = visible.value = true
  await nextTick()
  assert.equal(timers.size, 0)
  panel.value = {}
  await nextTick()
  assert.equal(finish(), 232)
  visible.value = false
  await nextTick()
  visible.value = true
  await nextTick()
  assert.equal(finish(), 232)
  assert.deepEqual(events, ['after-enter', 'after-enter'])
  visible.value = false
  await nextTick()
  assert.equal(finish(), 150)
  panel.value = undefined
  await nextTick()
  assert.equal(timers.size, 0)
  reduced.value = presented.value = visible.value = true
  panel.value = {}
  await nextTick()
  assert.equal(finish(), 1)
  assert.deepEqual(events, ['after-enter', 'after-enter', 'after-close', 'after-enter'])
  visible.value = false
  await nextTick()
  scope.stop()
  assert.equal(timers.size, 0)
})
