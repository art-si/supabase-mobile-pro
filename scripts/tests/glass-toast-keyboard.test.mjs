import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { nextTick } from 'vue'
import { glassScript } from './glass-platform.mjs'

const source = file => coreSource(file)
const { outputText } = ts.transpileModule(source('web-glass-toast.ts'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
})

// Simulate removal before the next Vue tick, retaining the outgoing element
// for its leave animation. The paired browser check covers actual DOM focus.
function fixture(t) {
  const document = new EventTarget()
  const window = new EventTarget()
  const focusEvent = (name, relatedTarget) => Object.assign(new Event(name), { relatedTarget })
  class Element extends EventTarget {
    isConnected = true
    tabIndex = 0
    constructor(parent, id) {
      super()
      this.parent = parent
      if (id) this.dataset = {toastId:String(id)}
    }
    contains(other) {
      return !!other && (other === this || this.contains(other.parent))
    }
    closest(selector) {
      if (selector === '[data-toast-id]') return this.dataset ? this : this.parent?.closest(selector)
      return this.leaving || this.inert ? this : this.parent?.closest(selector)
    }
    focus() {
      if (this.inert || !this.isConnected) return
      const from = document.activeElement
      if (root.contains(from)) root.dispatchEvent(focusEvent('focusout',this))
      document.activeElement = this
      if (root.contains(this)) root.dispatchEvent(focusEvent('focusin',from))
    }
    blur() { document.body.focus() }
  }
  const root = new Element()
  const trigger = new Element()
  const elsewhere = new Element()
  document.body = new Element()
  trigger.focus()
  const cards = [3,2,1].map(id => new Element(root,id))
  const buttons = cards.map(card => new Element(card))
  root.querySelectorAll = selector => {
    if (selector === '.mobile-action') return buttons
    return cards.filter(card => !card.leaving || !selector.includes(':not(.notice-leave-active)'))
  }
  const key = (key, options={}, consumed=false) => {
    const event = Object.assign(new Event('keydown',{cancelable:true}), { key, ...options })
    if (consumed) event.preventDefault()
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  const byId = card => Number(card.dataset.toastId)
  const dismiss = id => {
    const keep = cards.filter(card => !card.leaving && byId(card) !== id)
    binding.beforeChange(keep.map(byId))
    for (const card of cards) card.leaving = !keep.includes(card)
    if (keep.length) keep[0].inert = false
  }
  const exports = {}
  runInNewContext(outputText, {
    exports, window, document, HTMLElement:Element, Node:Element,
    require:() => ({nextTick}),
  })
  const binding = exports.bindToastRegion(root, () => {}, dismiss, () => {})
  t.after(binding.dispose)
  return {root, trigger, elsewhere, cards, buttons, key, dismiss, binding, focused:() => document.activeElement}
}

test('F6 requires an unmodified fresh shortcut and leaves no handler on unmount', t => {
  const {key, cards, trigger, focused, binding} = fixture(t)
  for (const flag of ['repeat','altKey','ctrlKey','shiftKey','metaKey','isComposing']) {
    assert.equal(key('F6',{[flag]:true}), false)
    assert.equal(focused(), trigger)
  }
  key('F6',{},true)
  assert.equal(focused(), trigger)
  assert.equal(key('F6'), true)
  assert.equal(focused(), cards[0])
  assert.equal(key('F6',{repeat:true}), false)
  assert.equal(focused(), cards[0])
  key('F6')
  assert.equal(focused(), trigger)
  binding.dispose()
  assert.equal(key('F6'), false)
})

test('Escape in the middle selects its successor, then its predecessor and finally restores focus', async t => {
  const {key, cards, buttons, trigger, focused} = fixture(t)
  key('F6')
  buttons[1].focus()
  assert.equal(key('Escape'), true)
  await nextTick()
  assert.equal(focused(), cards[2])
  key('Escape')
  await nextTick()
  assert.equal(focused(), cards[0])
  key('Escape')
  assert.equal(focused(), trigger)
  assert.equal(key('F6'), false)
})

test('closing through an action handles covered toasts and respects independent focus changes', async t => {
  const {cards, buttons, elsewhere, focused, dismiss} = fixture(t)
  cards[1].inert = true
  buttons[0].focus()
  dismiss(3)
  await nextTick()
  assert.equal(focused(), cards[1])
  dismiss(2)
  elsewhere.focus()
  await nextTick()
  assert.equal(focused(), elsewhere)
  dismiss(1)
  assert.equal(focused(), elsewhere)
})

test('ordinary Tab entry restores the trigger on close without capturing the Tab boundary', async t => {
  const {buttons, trigger, focused, key, dismiss} = fixture(t)
  buttons[2].focus()
  assert.equal(key('Tab'), false)
  dismiss(3)
  dismiss(2)
  await nextTick()
  assert.equal(focused(), buttons[2])
  dismiss(1)
  assert.equal(focused(), trigger)
})

test('the F6 Tab boundary skips a closing button, then ordinary tabbing remains free', async t => {
  const {key, trigger, buttons, focused, dismiss} = fixture(t)
  key('F6')
  dismiss(1)
  await nextTick()
  buttons[1].focus()
  assert.equal(key('Tab'), true)
  assert.equal(focused(), trigger)
  buttons[0].focus()
  assert.equal(key('Tab',{shiftKey:true}), false)
})

test('the queue hands live ids to the H5 binding before patching the notification list', () => {
  const script = source('components/MobileGlassToast.vue').split('</script>')[0]
  const h5 = glassScript(script,'H5')
  assert.match(h5,/watch\(cards,.*beforeChange\(items\.map\(item => item\.id\)\)/)
  assert.match(h5,/keyboard\?\.dispose\(\)/)
  for (const platform of ['APP_ANDROID','APP_HARMONY']) {
    assert.doesNotMatch(glassScript(script,platform),/bindToastRegion|keyboard\?\.beforeChange/)
  }
})
