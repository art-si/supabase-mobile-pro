import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, nextTick, ref, watch } from 'vue'

const read = file => coreSource(file)
function load(source, modules = {}, context = {}) {
  const compilerOptions = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const code = ts.transpileModule(source, { compilerOptions }).outputText
  const api = {}
  Function('exports', 'require', ...Object.keys(context), code)(api, name => modules[name], ...Object.values(context))
  return api
}
function control(name, exposed, modules, context) {
  const script = read('components/MobileGlass' + name + '.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
    .replace(/\/\/ #ifdef APP && VUE3-VAPOR[\s\S]*?\/\/ #endif/g, '')
  const vue = { computed, ref, watch, inject: (_key, fallback) => fallback, onMounted() {}, onBeforeUnmount() {} }
  return load(script + '\nexport { ' + exposed + ' }', { vue, ...modules }, context)
}

test('keyboard movement is confined to enabled menu options and never invokes commands by typing', async () => {
  const listeners = new Map()
  const document = {
    addEventListener(name, fn) { listeners.set(name,fn) },
    removeEventListener(name, fn) { if(listeners.get(name)===fn) listeners.delete(name) },
  }
  const selected = []
  const open = ref(false)
  const items = [
    { id:'a', label:'Save', checked:false }, { id:'b', label:'Share', disabled:true },
    { id:'c', label:'Sort', children:[{ id:'date', label:'Date' }] }, { id:'d', label:'Send' },
    { id:'e', label:'Delete', disabled:true },
  ]
  class Button {
    constructor(id) { this.id = id }
    closest(selector) { return selector === '.glass-menu__list' ? list : null }
    focus() { document.activeElement = this }
  }
  const buttons = items.filter(row => !row.disabled).map(row => new Button(row.id))
  const list = { dataset:{menuAnchor:'test'}, querySelectorAll:selector => selector.includes(':not([aria-disabled="true"])') ? buttons : [] }
  const panel = new Button('test-panel')
  panel.closest = selector => selector === '.mobile-sheet' ? panel : null
  panel.querySelector = selector => selector === '.glass-menu__list' ? list : null
  const menu = control('Menu', 'triggerKey,initialItem,navigate,choose,layers,closing,itemRole', {
    '../select-typeahead': load(read('select-typeahead.ts')),
    '../overlay-focus': { revealSheetItem:button => assert.equal(document.activeElement,button) },
  }, {
    document, HTMLElement:Button, defineModel:() => open, defineEmits:() => (_,id) => selected.push(id),
    defineProps:() => ({ mode:'menu', triggerId:'test', items }),
  })
  const key = (key, extra) => ({ key, preventDefault() {}, ...extra })
  assert.equal(menu.itemRole(items[0]),'menuitemcheckbox')
  assert.equal(menu.itemRole(items[2]),'menuitem')
  assert.equal(menu.itemRole({id:'sort',label:'Date',checked:false,radio:true}),'menuitemradio')
  menu.triggerKey(key('ArrowUp'))
  await nextTick()
  assert.equal(open.value,true)
  assert.equal(menu.initialItem.value,'d')
  const press = (name, extra) => {
    listeners.get('keydown')(key(name,{target:document.activeElement,...extra}))
    return document.activeElement.id
  }
  panel.focus()
  assert.equal(press('Enter'),'test-panel')
  assert.equal(press(' '),'test-panel')
  assert.equal(press('ArrowRight'),'test-panel')
  assert.equal(press('ArrowDown'),'a')
  panel.focus()
  assert.equal(press('ArrowUp'),'d')
  panel.focus()
  assert.equal(press('s'),'a')
  assert.equal(press('PageUp'),'a')
  assert.equal(press('PageDown'),'d')
  assert.equal(press('Home'),'a')
  assert.equal(press('End'),'d')
  assert.equal(press('ArrowDown'),'a')
  assert.equal(press('ArrowUp'),'d')
  assert.equal(press('s',{ isComposing:true }),'d')
  assert.equal(press('s',{ ctrlKey:true }),'d')
  assert.equal(press('s'),'a')
  assert.equal(press('o'),'c')
  press('ArrowRight')
  assert.equal(menu.layers.value[1].title,'Sort')
  menu.navigate(key('ArrowLeft'),1)
  assert.equal(menu.closing.value,1)
  menu.choose(items[1],0)
  assert.deepEqual(selected,[])
  menu.choose(items[0],0)
  assert.equal(open.value,true)
  menu.choose(items[3],0)
  assert.equal(open.value,false)
  await nextTick()
  assert.equal(menu.initialItem.value,undefined)
  assert.equal(listeners.has('keydown'),false)
  assert.deepEqual(selected,['a','d'])
})

test('slider hit testing uses the resting thumb, restores scroll cancellations and ignores other pointers', () => {
  const values = []
  const model = ref(0)
  const props = { min:0, max:100, step:1 }
  const slider = control('Slider','start,move,end,thumbWidth,thumbHeight',{
    '../glass-slider-model':load(read('glass-slider-model.ts')),
  },{
    defineProps:() => props, withDefaults:value => value, defineModel:() => model,
    defineEmits:() => (_,next) => values.push(next),
  })
  assert.deepEqual([slider.thumbWidth,slider.thumbHeight],[49.5,25.5])
  const currentTarget = { getBoundingClientRect:() => ({ left:0,width:200 }), setPointerCapture() {} }
  const event = (clientX,type,pointerId=1) => ({ currentTarget,clientX,type,pointerId,button:0,isPrimary:true,preventDefault() {} })
  slider.start(event(49,'pointerdown'))
  assert.equal(model.value,0)
  slider.end(event(49,'pointerup'))
  slider.start(event(150,'pointerdown'))
  assert.equal(model.value,75)
  slider.move(event(180,'pointermove',2))
  assert.equal(model.value,75)
  slider.end(event(150,'pointercancel'))
  assert.equal(model.value,0)
  assert.deepEqual(values,[])
  slider.start(event(150,'pointerdown'))
  slider.move(event(200,'pointermove'))
  slider.end(event(200,'pointerup'))
  assert.deepEqual(values,[100])
})
