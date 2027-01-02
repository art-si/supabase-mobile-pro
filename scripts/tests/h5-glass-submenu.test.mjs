import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const source = coreSource('components/MobileSheetFrame.vue')
const script = glassScript(source.slice(source.indexOf('defineOptions('), source.indexOf('</script>')), 'H5')
const code = ts.transpileModule(script, { compilerOptions: { target:ts.ScriptTarget.ES2022 } }).outputText

function frame(t, { branch = true, reduced = false, search = false } = {}) {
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
  if (search) {
    props.opening = 'stretch'
    anchor.dataset.mobilePopup = 'select'
    anchor.offsetWidth = 280
    anchor.getBoundingClientRect = () => ({ left:20, top:240, bottom:288, right:300, width:280, height:48 })
  }
  const listeners = new Map()
  const env = {
    computed, ref, shallowRef, watch, nextTick, onBeforeUnmount:onScopeDispose, popupGap:6,
    defineOptions() {}, defineProps:() => props, defineEmits:() => name => events.push(name),
    useDisplaySettings() {}, useOverlayScrollLock() {}, elementOf:el => el,
    glassRenderer:{ popup:() => {
      events.push('popup')
      if (search) return { remove:() => events.push('removed'), close:() => false }
    } },
    getComputedStyle:() => ({ fontFamily:'system-ui', color:'#222' }),
    document:{ getElementById:() => anchor }, HTMLElement:class {},
    window:{ innerWidth:search?320:393, innerHeight:search?640:853,
      addEventListener:(event,handler) => listeners.set(event,handler),
      removeEventListener:(event,handler) => { if (listeners.get(event)===handler) listeners.delete(event) },
      matchMedia:() => ({ matches:reduced }) },
  }
  const setup = Function(...Object.keys(env), code + '\nreturn {surface,placement,presented,raised}')
  const state = scope.run(() => setup(...Object.values(env)))
  state.surface.value = {
    offsetHeight:search?347:132, style:{ setProperty() {} }, getBoundingClientRect() {},
    querySelector:selector => search && selector==='.mobile-select__option-list--search' ? {} : null,
  }
  async function show(open) {
    props.open = open
    // The portal mounts, measures and applies its placement on consecutive Vue ticks.
    for (let i = 0; i < 4; i++) await nextTick()
    assert.equal(state.raised.value,open)
  }
  return { ...state, events, parent, props, anchor, listeners, viewport:env.window, show, tick:ms => t.mock.timers.tick(ms) }
}

test('plain selects place the menu one shared 6px gap from either edge of the field', async t => {
  const { show, placement, props, listeners, anchor } = frame(t, { branch:false })
  props.opening = 'stretch'
  anchor.dataset.mobilePopup = 'select'
  anchor.offsetWidth = 164
  await show(true)
  assert.match(placement.value, /top:484px;left:115px;width:164px;/)
  anchor.getBoundingClientRect = () => ({ left:115, top:733, bottom:773, right:279, width:164, height:40 })
  listeners.get('resize')()
  assert.match(placement.value, /top:595px;left:115px;width:164px;/)
})

test('a narrow searchable select uses the available space without flipping sides on filter', async t => {
  const { show, placement, surface, listeners, anchor } = frame(t,{ branch:false, search:true })
  await show(true)
  // Below the field there are 316 px including the search field, rule and insets.
  assert.match(placement.value,/--glass-select-list-height:257px;/)
  assert.match(placement.value,/top:300px;left:20px;width:280px;/)
  anchor.getBoundingClientRect = () => ({ left:20, top:362, bottom:410, right:300, width:280, height:48 })
  listeners.get('resize')()
  assert.match(placement.value,/--glass-select-list-height:243px;/)
  assert.match(placement.value,/top:48px;/)
  surface.value.offsetHeight = 99
  listeners.get('resize')()
  assert.match(placement.value,/top:251px;/)
})

test('a picker opened over a keyboard gets its first lens once the anchor returns', async t => {
  const { show, placement, props, events, tick } = frame(t,{ branch:false, search:true })
  props.anchorId = undefined
  await show(true)
  assert.equal(placement.value,'')
  assert.deepEqual(events,[])
  props.anchorId = 'test'
  await nextTick()
  tick(200)
  await nextTick()
  assert.match(placement.value,/--glass-select-list-height:257px;/)
  assert.deepEqual(events,['popup'])
})

test('a short landscape window restores one lens without changing anchorId', async t => {
  const { show, placement, events, listeners, viewport, anchor } = frame(t,{ branch:false, search:true })
  await show(true)
  viewport.innerHeight = 280
  anchor.getBoundingClientRect = () => ({ left:20, top:116, bottom:164, right:300, width:280, height:48 })
  listeners.get('resize')()
  assert.equal(placement.value,'')
  assert.deepEqual(events,['popup','removed'])
  viewport.innerHeight = 640
  listeners.get('resize')()
  await nextTick()
  listeners.get('resize')()
  assert.match(placement.value,/top:176px;left:20px;width:280px;/)
  assert.deepEqual(events,['popup','removed','popup'])
})

test('the keyboard can unanchor and restore the same search field without a layout resize', async t => {
  const { show, placement, props, listeners, events, tick } = frame(t,{ branch:false, search:true })
  await show(true)
  props.anchorId = undefined
  await nextTick()
  assert.equal(placement.value,'')
  assert.deepEqual(events,['popup','removed'])
  props.anchorId = 'test'
  await nextTick()
  tick(199)
  listeners.get('resize')()
  assert.equal(placement.value,'')
  tick(1)
  await nextTick()
  assert.match(placement.value,/top:300px;left:20px;width:280px;/)
  assert.deepEqual(events,['popup','removed','popup'])
  props.anchorId = undefined
  await nextTick()
  props.anchorId = 'test'
  await nextTick()
  await show(false)
  tick(500)
  await nextTick()
  assert.equal(listeners.size,0)
  assert.equal(placement.value,'')
  assert.deepEqual(events,['popup','removed','popup','removed','after-leave'])
})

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
