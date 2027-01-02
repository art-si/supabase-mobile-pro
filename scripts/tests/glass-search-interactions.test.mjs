import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { glassScript } from './glass-platform.mjs'

const read = name => coreSource(name)
function load(source, modules = {}, context = {}) {
  const compilerOptions = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const api = {}
  const { outputText } = ts.transpileModule(source, { compilerOptions })
  Function('exports', 'require', ...Object.keys(context), outputText)(api, name => modules[name], ...Object.values(context))
  return api
}
const model = load(read('glass-search-model.ts'))

test('H5 measures an open search sheet after its palette settles, even without a resize', () => {
  const source = read('web-glass.ts')
  const observers = []
  const frames = new Map()
  const colours = []
  let palette = 'light'
  class Element {
    constructor(classes) {
      this.classList = { contains: name => classes.includes(name) }
      this.dataset = {}
    }
    matches() { return false }
  }
  const root = new Element(['mobile-workspace'])
  const panel = new Element(['mobile-sheet--portal-glass'])
  const search = new Element(['mobile-search'])
  root.contains = () => true
  root.querySelectorAll = () => [search]
  const { attachWebGlass } = load(source.slice(source.indexOf('export function attachWebGlass(')), {}, {
    HTMLElement: Element, window: { CanvasRenderingContext2D: { prototype: { roundRect() {} } } },
    CSS: { supports: () => true }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    segments: '', button: '', clearAction: '', dock: '', tracks: '', badge: '', action: '',
    group: '', accordion: '', overlayPanel: '.mobile-sheet--portal-glass', field: '', popup: '',
    getGlassEngine: () => ({}), isClearAction: () => false,
    bind: () => ({ refresh: () => colours.push(palette), remove() {} }),
    MutationObserver: class {
      constructor(fn) { this.fire = fn }
      observe(_, options) { observers.push({ ...options, fire: this.fire }) }
      disconnect() {}
    },
    requestAnimationFrame(fn) { frames.set(0, fn); return 0 },
    cancelAnimationFrame(id) { frames.delete(id) }
  })
  const release = attachWebGlass(root)
  const mutate = target => {
    for (const observer of observers) if (target === root || observer.subtree) {
      observer.fire([{ type: 'attributes', target, attributeName: 'class' }])
    }
  }
  mutate(root)
  assert.deepEqual(colours, [])
  palette = 'dark'
  mutate(panel)
  assert.equal(frames.size, 1)
  const paint = frames.get(0)
  frames.clear()
  paint()
  assert.deepEqual(colours, ['dark'])
  mutate(new Element(['unrelated']))
  assert.equal(frames.size, 0)
  mutate(panel)
  assert.equal(frames.size, 1)
  release()
  assert.equal(frames.size, 0)
})

test('H5 recovers lost lenses once per root without replacing functional tracks', () => {
  const source = read('web-glass.ts')
  const frames = new Map()
  let frame = 0
  let renderer = {}
  const mounted = []
  const tracks = []
  const removed = []
  const host = kind => ({
    dataset: {}, kind,
    matches: selector => selector.includes(kind),
  })
  const controls = [host('.input'), host('.tab'), host('.track')]
  const root = { contains: el => controls.includes(el), querySelectorAll: () => controls }
  const { attachWebGlass } = load(source.slice(source.indexOf('export function attachWebGlass(')), {}, {
    window: { CanvasRenderingContext2D: { prototype: { roundRect() {} } } },
    CSS: { supports: () => true }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    segments: '.tab', button: '', clearAction: '', dock: '', tracks: '.track', badge: '', action: '',
    group: '', accordion: '', overlayPanel: '', field: '.input', popup: '',
    getGlassEngine: () => renderer, isClearAction: () => false,
    bind(el, engine, _static, _card, lost) {
      mounted.push({ el, engine, lost })
      return { remove: () => removed.push(el.kind) }
    },
    bindTrack(el) {
      tracks.push(el)
      return { remove: () => removed.push(el.kind) }
    },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame(fn) { frames.set(frame, fn); return frame++ },
    cancelAnimationFrame(id) { frames.delete(id) }
  })
  const release = attachWebGlass(root)
  assert.equal(mounted.length, 2)
  assert.equal(tracks.length, 1)
  for (const { lost } of mounted) lost()
  assert.equal(frames.size, 1)
  assert.deepEqual(removed, [])
  renderer = {}
  const paint = frames.get(0)
  frames.clear()
  paint()
  assert.deepEqual(removed, ['.input', '.tab'])
  assert.equal(mounted.length, 4)
  assert.ok(mounted.slice(2).every(row => row.engine === renderer))
  assert.equal(tracks.length, 1)
  mounted[3].lost()
  release()
  assert.equal(frames.size, 0)
  assert.deepEqual(removed.sort(), ['.input', '.input', '.tab', '.tab', '.track'])
})

class Key {
  constructor(key, composing) { this.key = key; this.isComposing = composing }
  preventDefault() { this.prevented = true }
  stopPropagation() {}
}
function setup(t, name, props, expose, { emit, query, input, uni, platform = 'APP_ANDROID', hooks = {} }) {
  const scope = vue.effectScope()
  hooks.dispose = () => scope.stop()
  t.after(() => scope.stop())
  const source = read('components/' + name + '.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
  const code = glassScript(source, uni ? platform : 'H5')
  return scope.run(() => load(code + '\nexport { ' + expose + ' }', {
    vue:uni ? { ...vue, getCurrentInstance:() => ({ uid:1, proxy:{} }),
      inject:key => key === 'insets' ? vue.ref({}) : key === 'moving' ? hooks.moving : null } : vue,
    '@dcloudio/uni-app': { onHide:fn => { hooks.hide = fn }, onShow:fn => { hooks.show = fn } },
    '../system-insets': { systemInsetsKey:'insets' },
    '../native-motion': { tabPanelMoving:'moving' },
    '../native-search-reveal': { useNativeSearchReveal:() => ({ clip:vue.ref({}), leaving:vue.ref(false) }) },
    '../display-settings': { useControlGlass:() => vue.ref(true) },
    '../form-focus': { elementOf:() => undefined, useNativeFieldAttributes:(_, __, editable) => { editable.value = input } },
    '../visible-viewport': { useEditingViewport() {} },
    '../web-search-scopes': { useSearchScopes:() => ({ focus() {} }) },
    '../glass-search-model': model,
  }, {
    uni, document:input?.ownerDocument, KeyboardEvent:Key, defineOptions() {}, defineModel:() => query, defineEmits:() => emit,
    defineProps:() => props, withDefaults:(provided, defaults) => Object.assign(provided, { ...defaults, ...provided }),
  }))
}

test('H5 clears stale Uni text from the empty state without replacing a field cleared by typing', async t => {
  const props = vue.reactive({ modelValue:'NO-MATCH', live:true })
  const requests = []
  const handlers = {}
  const input = {
    ownerDocument:{ activeElement:null }, value:'NO-MATCH', focusCount:0,
    addEventListener:(key, fn) => { handlers[key] = fn },
    removeEventListener:key => { delete handlers[key] },
    focus() { this.focusCount++ },
  }
  const emit = (name, value) => {
    if (name === 'search') requests.push(value)
    if (name === 'update:modelValue') props.modelValue = value
  }
  const { inputVersion, clear } = setup(t, 'MobileSearch', props, 'inputVersion, clear', { emit, input })
  props.modelValue = ''
  await vue.nextTick()
  assert.equal(inputVersion.value, 1)
  assert.equal(input.focusCount, 0)
  assert.deepEqual(requests, [''])

  input.ownerDocument.activeElement = input
  props.modelValue = input.value = 'a'
  await vue.nextTick()
  props.modelValue = input.value = ''
  await vue.nextTick()
  assert.equal(inputVersion.value, 1)
  props.modelValue = input.value = 'zh'
  await vue.nextTick()
  handlers.compositionstart()
  props.modelValue = ''
  await vue.nextTick()
  assert.equal(inputVersion.value, 1)
  input.value = '中'
  handlers.compositionend()
  await vue.nextTick()
  input.ownerDocument.activeElement = null
  await clear()
  assert.equal(inputVersion.value, 2)
  assert.equal(input.focusCount, 1)
  assert.deepEqual(requests, ['', '', ''])
})

function nativeClear(t, platform, settings) {
  const props = vue.reactive({ modelValue:'1', ...settings })
  const events = []
  const hooks = { moving:vue.ref(false) }
  const emit = (name, value) => {
    events.push([name,value])
    if (name === 'update:modelValue') props.modelValue = value
  }
  const api = setup(t, 'MobileSearch', props, 'clear, clearFocus, blurClearInput, trackNativeInput, managesClearFocus',
    { emit, hooks, uni:{}, platform })
  return { ...api, props, events, hooks }
}

for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
  test(platform + ' clear restores the choice, directory or floating map editor after touch-down blur', async t => {
    for (const options of [{fitKeyboard:true, clearFocusActive:true}, {separateClear:true},
      {floatingSuggestions:true, fitKeyboard:false, clearFocusActive:true}]) {
      const field = nativeClear(t, platform, options)
      for (const query of ['1','鱼']) {
        field.props.modelValue = query
        await vue.nextTick()
        field.blurClearInput()
        field.events.length = 0
        const pending = field.clear()
        assert.equal(field.clearFocus.value, false)
        await pending
        assert.equal(field.clearFocus.value, true)
        assert.equal(field.props.modelValue, '')
        assert.deepEqual(field.events.map(event => event[0]), ['update:modelValue','clear','search'])
        field.blurClearInput()
        assert.equal(field.clearFocus.value, false)
        if (options.fitKeyboard) assert.deepEqual(field.events.at(-1), ['keyboard',0])
      }
    }
  })

  test(platform + ' never returns clear focus after dismissal, navigation, composition or a newer edit', async t => {
    for (const interrupt of [
      ({ props }) => { props.clearFocusActive = false; props.clearFocusActive = true },
      ({ props }) => { props.disabled = true; props.disabled = false },
      ({ hooks }) => { hooks.hide(); hooks.show() },
      ({ hooks }) => { hooks.moving.value = true; hooks.moving.value = false },
      ({ hooks }) => hooks.dispose(),
      ({ props }) => { props.modelValue = '新' },
      field => field.trackNativeInput({ detail:{ composing:true, cursor:1 } })
    ]) {
      const field = nativeClear(t, platform, { fitKeyboard:true, clearFocusActive:true })
      const pending = field.clear()
      interrupt(field)
      await pending
      assert.equal(field.clearFocus.value, false, String(interrupt))
    }
    const composing = nativeClear(t, platform, { separateClear:true })
    composing.trackNativeInput({ detail:{ composing:true } })
    composing.blurClearInput()
    await composing.clear()
    assert.equal(composing.clearFocus.value, false)
    const disabled = nativeClear(t, platform, { separateClear:true, disabled:true })
    await disabled.clear()
    assert.deepEqual(disabled.events, [])
  })

  test(platform + ' ordinary search, menu, trigger and layered editors keep their own focus semantics', async t => {
    for (const options of [{}, { fitKeyboard:true }, { floatingSuggestions:true }, { clearFocusActive:true },
      { separateClear:true, menuList:'menu' }, { separateClear:true, nativeTrigger:true },
      { separateClear:true, layered:true }]) {
      const field = nativeClear(t, platform, options)
      assert.ok(!field.managesClearFocus.value)
      await field.clear()
      assert.equal(field.clearFocus.value, false)
    }
  })
}

test('H5 reopens a dismissed live query on Down even if the host released its rows', async t => {
  const props = vue.reactive({ modelValue:'', live:true, debounce:0, autoSelectFirst:true, suggestions:[] })
  const handlers = {}, searches = []
  const input = {
    get value() { return props.modelValue },
    addEventListener:(type, fn) => { handlers[type] = fn },
    removeEventListener:type => { delete handlers[type] },
  }
  const emit = (name, value) => {
    if (name === 'search') {
      searches.push(value)
      props.suggestions = [{ id:'lake', label:'Lake' }]
    }
    if (name === 'dismiss') props.suggestions = []
  }
  const { expanded, active } = setup(t, 'MobileSearch', props, 'expanded,active', { emit, input })
  await vue.nextTick()
  props.modelValue = 'lake'
  await vue.nextTick()
  assert.equal(expanded.value,true)
  handlers.keydown(new Key('Escape'))
  await vue.nextTick()
  assert.equal(expanded.value,false)
  handlers.keydown(new Key('ArrowDown',true))
  assert.deepEqual(searches,['lake'])
  handlers.keydown(new Key('ArrowDown'))
  await vue.nextTick()
  assert.deepEqual(searches,['lake','lake'])
  assert.equal(expanded.value,true)
  assert.equal(active.value,0)
})

test('layered search completes from the top result and Escape clears text before its layer', async t => {
  const props = vue.reactive({ modelValue:'no', live:false, layered:true, inlineCompletion:true,
    allowEmptySuggestions:true, clearable:false, autoSelectFirst:true, suggestions:[] })
  const handlers = {}
  const input = {
    get value() { return props.modelValue },
    addEventListener:(key, fn) => { handlers[key] = fn },
    removeEventListener:key => { delete handlers[key] },
    focus() {}, setSelectionRange() {},
  }
  let cleared = 0
  const emit = (name, value) => {
    if (name === 'update:modelValue') props.modelValue = value
    if (name === 'clear') { cleared++; props.allowEmptySuggestions = false }
  }
  const { bestGlyph, completion } = setup(t, 'MobileSearch', props, 'bestGlyph, completion', { emit, input })
  props.suggestions = [{ id:'notes', label:'Notes', glyph:'LayoutGrid' }]
  await vue.nextTick()
  handlers.focus()
  assert.equal(completion.value, 'tes')
  handlers.keydown(new Key('Tab'))
  await vue.nextTick()
  assert.equal(props.modelValue, 'Notes')
  assert.equal(completion.value, '')
  assert.equal(bestGlyph.value, 'LayoutGrid')
  handlers.keydown(new Key('Escape', true))
  assert.equal(props.modelValue, 'Notes')
  handlers.keydown(new Key('Escape'))
  await vue.nextTick()
  assert.equal(props.modelValue, '')
  assert.equal(cleared, 0)
  assert.equal(bestGlyph.value, 'LayoutGrid')
  handlers.keydown(new Key('Escape'))
  await vue.nextTick()
  assert.equal(cleared, 1)
  assert.equal(bestGlyph.value, undefined)
})

for (const platform of ['APP_ANDROID','APP_HARMONY']) {
  test(platform + ' inline search keeps composing text, accepts a hint separately from submitting a result', async t => {
    t.mock.timers.enable({ apis:['setTimeout'] })
    const props = vue.reactive({ modelValue:'no', live:false, layered:true, inlineCompletion:true,
      autoSelectFirst:true, clearable:false, suggestions:[] })
    const picked = []
    const emit = (name, value) => {
      if (name === 'update:modelValue') props.modelValue = value
      if (name === 'select') picked.push(value)
    }
    const search = setup(t,'MobileSearch',props,
      'focusNativeSearch,trackNativeInput,nativeCompletionKey,completion,completionGlyph,acceptNativeCompletion,nativeCursor,editing,confirm',
      { emit, uni:{}, platform })
    props.suggestions = [{ id:'notes', label:'Notes', glyph:'LayoutGrid' }]
    await vue.nextTick()
    assert.equal(search.completion.value,'')
    search.focusNativeSearch(true)
    assert.equal(search.completion.value,'tes')
    assert.equal(search.completionGlyph.value,'LayoutGrid')
    search.trackNativeInput({detail:{cursor:2,composing:true}})
    assert.equal(search.completion.value,'')
    search.nativeCompletionKey(new Key('Tab'))
    search.confirm({detail:{value:'no'}})
    assert.deepEqual(picked,[])
    search.trackNativeInput({detail:{cursor:1}})
    search.nativeCompletionKey(new Key('ArrowRight'))
    search.nativeCompletionKey(new Key('Tab',true))
    search.nativeCompletionKey(Object.assign(new Key('Tab'),{shiftKey:true}))
    search.nativeCompletionKey(Object.assign(new Key('Tab'),{currentTarget:{value:'old'}}))
    assert.equal(props.modelValue,'no')
    search.trackNativeInput({detail:{cursor:2}})
    const right = new Key('ArrowRight')
    search.nativeCompletionKey(right)
    assert.equal(right.prevented,true)
    assert.equal(props.modelValue,'Notes')
    assert.equal(search.nativeCursor.value,5)
    assert.equal(search.completion.value,'')
    props.modelValue = 'no'
    props.maxlength = 3
    assert.equal(search.completion.value,'')
    props.maxlength = 64
    search.nativeCompletionKey(new Key('Tab'))
    assert.equal(props.modelValue,'Notes')
    props.modelValue = 'no'
    search.focusNativeSearch(false)
    t.mock.timers.tick(160)
    assert.equal(search.completion.value,'')
    search.focusNativeSearch(true)
    search.focusNativeSearch(false)
    props.suggestions = [{id:'notebook',label:'Notebook',glyph:'LayoutGrid'}]
    search.acceptNativeCompletion()
    assert.equal(props.modelValue,'no')
    props.suggestions = [{id:'notes',label:'Notes',glyph:'LayoutGrid'}]
    search.focusNativeSearch(true)
    search.focusNativeSearch(false)
    t.mock.timers.tick(50)
    search.acceptNativeCompletion()
    assert.equal(props.modelValue,'Notes')
    assert.equal(search.editing.value,true)
    assert.deepEqual(picked,[])
    props.suggestions = [...props.suggestions]
    await vue.nextTick()
    search.confirm({detail:{value:'Notes'}})
    assert.deepEqual(picked,['notes'])
  })
}

test('native layer choices wait for focus and ignore a late measurement after typing', async t => {
  t.mock.timers.enable({ apis:['setTimeout'] })
  let deliver
  const uni = { createSelectorQuery:() => ({
    in() { return this }, select() { return this },
    boundingClientRect(fn) { deliver = fn; return this }, exec() {},
  }) }
  const layers = ['Apps','Files','People','Actions'].map(label => ({ id:label, label }))
  const query = vue.ref('')
  const search = setup(t, 'MobileGlassSearch', vue.reactive({ layers }),
    'focused, nativeBuds, fieldStyle, filter, layer, showFilters', { query, emit() {}, uni })
  search.focused.value = true
  await vue.nextTick()
  t.mock.timers.tick(1999)
  assert.equal(deliver, undefined)
  t.mock.timers.tick(1)
  query.value = 'n'
  await vue.nextTick()
  deliver({width:344})
  assert.equal(search.nativeBuds.value.length,0)
  query.value = ''
  await vue.nextTick()
  t.mock.timers.tick(2000)
  deliver({width:320})
  assert.equal(search.nativeBuds.value.length,3)
  assert.equal(search.fieldStyle.value.width,'152px')
  search.focused.value = false
  await vue.nextTick()
  t.mock.timers.tick(50)
  assert.equal(search.nativeBuds.value.length,3)
  search.filter('Files')
  await vue.nextTick()
  assert.equal(search.nativeBuds.value.length,0)
  assert.equal(search.fieldStyle.value,undefined)
  assert.equal(search.layer.value,'Files')
  assert.equal(search.showFilters.value,false)
})

test('the gallery waits for the file layer before showing an empty result and retains a picked scope', async t => {
  let answer
  const files = { id:'files', label:'Files', search:() => new Promise(resolve => { answer = resolve }) }
  const props = vue.reactive({ layers:[files], retainLayer:true, emptyLabel:'No results', pendingLabel:'' })
  const query = vue.ref('none')
  const selected = []
  const emit = (name, id) => { if (name === 'select') { selected.push(id); query.value = '' } }
  const search = setup(t, 'MobileGlassSearch', props, 'filter, layer, pick, results, status', { query, emit })
  await Promise.resolve()
  assert.equal(search.status.value, '')
  answer([])
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(search.status.value, 'No results')
  search.filter('files')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(search.status.value, '')
  answer([{ id:'doc', label:'Friday notes' }])
  await new Promise(resolve => setImmediate(resolve))
  search.pick(search.results.value[0].id)
  assert.deepEqual(selected, ['doc'])
  assert.equal(search.layer.value, 'files')
  assert.equal(query.value, '')
  props.retainLayer = false
  search.pick(search.results.value[0].id)
  assert.equal(search.layer.value, '')
})
