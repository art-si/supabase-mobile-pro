import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

const read = file => coreSource(file)
function extract(source, first, last) {
  const start = source.indexOf(first)
  const end = source.indexOf(last, start)
  assert.ok(start >= 0 && end > start, first)
  return source.slice(start, end)
}
function handler(source, name, context) {
  const js = ts.transpileModule(source, { compilerOptions:{ target:ts.ScriptTarget.ES2022 } }).outputText
  return Function(...Object.keys(context), js + '\nreturn ' + name)(...Object.values(context))
}
function event(key, options) {
  return { key, defaultPrevented:false, preventDefault() { this.defaultPrevented = true }, ...options }
}
const modifiers = ['shiftKey', 'metaKey', 'ctrlKey', 'altKey', 'isComposing']

test('glass radio segments use four directions, preserve native Home/End and ignore modified arrows', () => {
  const props = { keyboardActivation:'radio', options:['a','b','c'].map(value => ({value})) }
  let focused = 1
  let selected = 'b'
  const buttons = props.options.map((_, i) => ({ focus() { focused = i } }))
  const host = { direction:'ltr', querySelectorAll:() => buttons }
  const press = handler(
    extract(read('action-keyboard.ts'), 'function segmentKeyIndex(', 'function consumeActionKey(') +
    extract(read('components/MobileSegmented.vue'), 'function onKeyDown(', 'function onKeyUp('),
    'onKeyDown', { props, preventActionKey:()=>false, group:{value:host}, elementOf:el=>el,
      getComputedStyle:el=>el, select:value=>{ selected = value } })
  for (const e of [event('End'),event('Home'),...modifiers.map(k=>event('ArrowRight',{[k]:true}))]) {
    press(e, focused)
    assert.deepEqual([focused,selected,e.defaultPrevented],[1,'b',false])
  }
  for (const [key,index] of [['ArrowUp',0],['ArrowLeft',2],['ArrowDown',0],['ArrowRight',1]]) {
    const e = event(key)
    press(e, focused)
    assert.deepEqual([focused,selected,e.defaultPrevented],[index,props.options[index].value,true])
  }
  host.direction = 'rtl'
  press(event('ArrowLeft'), focused)
  assert.equal(selected,'c')
  press(event('ArrowDown'), focused)
  assert.equal(selected,'a')
  props.keyboardActivation = 'manual'
  press(event('End'), focused)
  assert.deepEqual([focused,selected],[2,'a'])
})

test('carousel applies the viewport limits only to slides and leaves playback keys alone', () => {
  const source = read('components/MobileGlassCarousel.vue')
  const props = { vertical:false, loop:false, items:[0,1,2] }
  const current = {value:0}, playing = {value:false}
  const host = {direction:'ltr'}
  let focused = 0
  const steps = props.items.map(i=>({contains:target=>target === steps[i],focus(){ focused = i }}))
  const pager = {querySelectorAll:()=>steps}
  const viewport = {}
  const play = {}
  for (const el of [viewport,play,...steps]) {
    el.closest = selector => {
      if (selector === '.glass-carousel') return host
      if (selector === '.glass-carousel__dots' && steps.includes(el)) return pager
      if (selector.includes('.glass-carousel__controls') && el === play) return play
      return null
    }
  }
  const key = handler(extract(source,'function select(index:', 'function changed(') +
    extract(source,'function atLimit(', 'function nativePagerKey(') +
    extract(source,'const ownsArrows =', 'onMounted(() =>'), 'key',
    { current, playing, props, root:{value:host}, elementOf:el=>el, getComputedStyle:el=>el, Element:Object })
  const press = (target, name, options) => {
    const e = event(name,{target,...options})
    key(e)
    return [current.value, focused, e.defaultPrevented]
  }
  assert.deepEqual(press(viewport,'ArrowLeft'),[0,0,true])
  assert.deepEqual(press(viewport,'ArrowDown'),[0,0,false])
  assert.deepEqual(press(play,'End'),[0,0,false])
  for (const k of modifiers) assert.deepEqual(press(steps[0],'ArrowRight',{[k]:true}),[0,0,false])
  assert.deepEqual(press(steps[0],'ArrowUp'),[2,2,true])
  props.vertical = true
  assert.deepEqual(press(viewport,'ArrowDown'),[2,2,true])
  assert.deepEqual(press(steps[2],'ArrowRight'),[0,0,true])
  assert.deepEqual(press(steps[0],'End'),[2,2,true])
  assert.deepEqual(press(steps[2],'Home'),[0,0,true])
  props.loop = true
  assert.deepEqual(press(viewport,'ArrowUp'),[2,0,true])
})
