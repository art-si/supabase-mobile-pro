import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const source = coreSource('components/MobileSheetFrame.vue')
const script = glassScript(source.slice(source.indexOf('defineOptions('), source.indexOf('</script>')), 'H5')
const code = ts.transpileModule(script, { compilerOptions: { target:ts.ScriptTarget.ES2022 } }).outputText

function frame(t, { branch = true, reduced = false } = {}) {
  const scope = effectScope()
  t.after(() => scope.stop())
  t.mock.timers.enable({ apis:['setTimeout'] })
  const events = []
  const props = reactive({ open:false, anchorId:'test', opening:'grow', glass:true })
  const parent = { offsetWidth:176, offsetLeft:109, style:{ removeProperty(name) { delete this[name] } } }
  const anchor = {
    dataset:{}, hasAttribute:name => branch && name === 'data-glass-branch',
    closest:selector => selector.includes('.mobile-sheet-frame--menu') ? parent : null,
    getBoundingClientRect:() => ({ left:115, top:438, bottom:478, right:279, width:164, height:40 }),
  }
  const env = {
    computed, ref, shallowRef, watch, nextTick, onBeforeUnmount:onScopeDispose,
    defineOptions() {}, defineProps:() => props, defineEmits:() => name => events.push(name),
    useDisplaySettings() {}, useOverlayScrollLock() {}, elementOf:el => el,
    glassRenderer:{ popup:() => { events.push('popup') } },
    document:{ getElementById:() => anchor }, HTMLElement:class {},
    window:{ innerWidth:393, innerHeight:853, addEventListener() {}, removeEventListener() {},
      matchMedia:() => ({ matches:reduced }) },
  }
  const setup = Function(...Object.keys(env), code + '\nreturn {surface,placement,presented,raised}')
  const state = scope.run(() => setup(...Object.values(env)))
  state.surface.value = { offsetHeight:132, querySelector:() => null, getBoundingClientRect() {} }
  async function show(open) {
    props.open = open
    // The portal mounts, measures and applies its placement on consecutive Vue ticks.
    for (let i = 0; i < 4; i++) await nextTick()
    assert.equal(state.raised.value,open)
  }
  return { ...state, events, parent, show, tick:ms => t.mock.timers.tick(ms) }
}

test('393px submenu fits both cards and reverses its fade without jumping or closing the parent', async t => {
  const { show, tick, parent, placement, presented, events } = frame(t)
  await show(true)
  assert.match(placement.value,/left:201px;width:176px;/)
  assert.equal(parent.style.translate,'-92px 0')
  tick(149)
  assert.deepEqual(events,[])
  tick(1)
  assert.deepEqual(events,['after-enter'])
  await show(false)
  tick(60)
  assert.equal(parent.style.translate,'-92px 0')
  await show(true)
  tick(150)
  assert.deepEqual(events,['after-enter','after-enter'])
  await show(false)
  tick(99)
  assert.equal(presented.value,true)
  assert.equal(parent.style.translate,'-92px 0')
  tick(1)
  assert.equal(presented.value,false)
  assert.equal(parent.style.translate,undefined)
  assert.deepEqual(events,['after-enter','after-enter','after-leave'])
})

test('reduced motion completes both submenu transitions without waiting', async t => {
  const { show, events, parent } = frame(t,{ reduced:true })
  await show(true)
  await show(false)
  assert.deepEqual(events,['after-enter','after-leave'])
  assert.equal(parent.style.translate,undefined)
})

test('the root menu still uses its own popup renderer and timing', async t => {
  const { show, tick, events } = frame(t,{ branch:false })
  await show(true)
  tick(299)
  assert.deepEqual(events,['popup'])
  tick(1)
  await show(false)
  tick(199)
  assert.deepEqual(events,['popup','after-enter'])
  tick(1)
  assert.deepEqual(events,['popup','after-enter','after-leave'])
})
