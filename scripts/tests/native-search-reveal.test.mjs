import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { suggestionHeight } from '../../packages/mobile-core/src/utils/forms/keyboard-layout.ts'

const read = name => coreSource(name + '.ts')
function compile(source) {
  const compilerOptions = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const {outputText} = ts.transpileModule(source, {compilerOptions})
  return new Function('exports','require','Date','uni','performance',outputText)
}
const native = compile(read('native-search-reveal'))
const physics = {}, wave = {}
compile(read('glass-switch-model'))(physics)
compile(read('vendor/liquid-glass/glass-wave-model'))(wave)

// Exercise the same H5 controller and physics as the painted search without
// importing its browser canvas, WebGL or global event handlers.
const engine = read('vendor/liquid-glass/engine')
const start = engine.indexOf('export function stepSpring(')
const spring = {}, timing = {}
compile(engine.slice(start, engine.indexOf('\n}',start) + 2))(spring)
compile(read('search-reveal-motion'))(timing)
const createWeb = compile(read('web-glass-search'))
test('the active floating glass result shares the web icon and the inset light and dark highlight', () => {
  const source = coreSource('components/MobileSearch.vue')
  const body = source.slice(source.indexOf('const floatingSelection ='), source.indexOf('const resultViewport ='))
  const selection = Function('props', 'computed', 'systemInsets', body + '\nreturn floatingSelection')
  const props = { floatingSuggestions:true, liquid:true }
  const insets = { value:{} }
  const style = selection(props, fn => fn, insets)
  assert.equal(style().backgroundColor, 'rgba(24,27,34,.10)')
  insets.value['--mobile-glass-track'] = '#34353b'
  assert.equal(style().backgroundColor, 'rgba(255,255,255,.10)')
  for (const change of [{layered:true},{liquid:false},{floatingSuggestions:false}]) {
    assert.equal(selection({...props,...change}, fn => fn, insets)(), undefined)
  }
  assert.match(source, /:style="active === index \? floatingSelection : undefined"/)
  assert.match(source, /:name="suggestionIcon"\s+:tone="active === index \? 'accent' : 'muted'"/)
  assert.match(source, /\.mobile-search__suggestion--floating-glass\s*\{[^}]*margin-left: 6px;[^}]*margin-right: 6px;[^}]*border-radius: 14px;/)
})

function webReveal(offset, height) {
  let time = 0
  const web = {}
  createWeb(web, key => key === './search-reveal-motion' ? timing : spring,
    undefined, undefined, { now: () => time })
  const css = new Map([['--mobile-search-body-height', 48 + offset + height + 'px']])
  const style = {getPropertyValue:k=>css.get(k), setProperty:(k,v)=>css.set(k,v)}
  const glass = web.searchDroplets({offsetHeight:48, parentElement:{style}, querySelectorAll:()=>[]}, true)
  glass.measure()
  return ms => {
    time += ms
    glass.measure()
    glass.step(ms / 1000, false)
    return parseFloat(css.get('--search-reveal'))
  }
}

function setup({reduce = false, offset = 0, compact = false, room = 320, fitRows = false, mountedRows = Infinity} = {}) {
  let time = 0, rows = [], next, dispose, update, mounted = true
  const top = 48 + offset + (compact ? 4 : 0)
  const uni = { getElementById(id) {
    if (!mounted) return null
    if (id === 'places-control') return {getBoundingClientRect:() => ({top:0,bottom:48})}
    if (id === 'places') return {getBoundingClientRect:() => ({top,bottom:top + room})}
    const index = Number(id.slice('places-'.length))
    if (!rows[index] || index >= mountedRows) return null
    const start = top + rows.slice(0,index).reduce((a,b)=>a+b,0)
    return {getBoundingClientRect:() => ({top:start,bottom:start + rows[index]})}
  } }
  const vue = {
    ref: value => ({ value }),
    computed: read => ({ get value() { return read() } }),
    watch: (read, changed) => { update = () => changed(read()); update() },
    onScopeDispose: callback => { dispose = callback }
  }
  const modules = {
    vue,
    './search-reveal-motion': timing,
    './glass-switch-model': physics,
    './native-glass-wave': wave,
    './glass-binding': { bindGlass: () => reduce ? 0 : 1 },
    './keyboard-layout': { suggestionHeight },
    './frame-scheduler': { createFrameScheduler: draw => ({
      schedule: () => { next = draw }, cancel: () => { next = undefined }
    }) }
  }
  const api = {}
  native(api, key => modules[key], { now: () => time }, uni)
  const state = api.useNativeSearchReveal(() => true, () => rows.length ? {
    count: rows.length, limit: room, estimate: 69 * rows.length, compact, fitRows,
  } : undefined, () => 'places')
  return {
    change(...heights) { rows = heights.filter(Boolean); update() },
    wrap(...heights) { rows = heights },
    mount(value) { mounted = value },
    canSelect: state.canSelect,
    centeredOffset: state.centeredOffset,
    tick(ms) { time += ms; const fn = next; next = undefined; fn?.() },
    get height() { return parseFloat(state.clip.value.height) },
    get limit() { return state.clip.value.maxHeight },
    get leaving() { return state.leaving.value },
    get scheduled() { return !!next },
    dispose
  }
}

test('compact places stop at a complete address, release short lists and respect reduced motion', () => {
  for (const reduce of [false, true]) {
    const r = setup({ compact:true, offset:62, room:299, fitRows:true, reduce })
    r.change(68.5, 89.5, 88, 68.5, 68.5)
    for (let i=0; i<90 && r.scheduled; i++) r.tick(16)
    assert.equal(r.limit, '246px')
    assert.equal(r.scheduled, false)
    r.change(68.5, 68.5, 68.5)
    for (let i=0; i<90 && r.scheduled; i++) r.tick(16)
    assert.equal(r.limit, undefined)
    r.change(347, 110)
    r.tick(16)
    assert.equal(r.limit, '299px')
    r.dispose()
    assert.equal(r.scheduled, false)
  }
})

test('compact search can size the visible rows before distant results mount', () => {
  for (const reduce of [false, true]) {
    const r = setup({ compact:true, offset:62, room:300, fitRows:true, mountedRows:4, reduce })
    r.mount(false)
    r.change(88.4, 68.7, 88.4, 68.7, 68.7, 88.4, 68.7, 68.7, 68.7, 68.7)
    for (let i=0; i<4; i++) r.tick(16)
    r.mount(true)
    for (let i=0; i<90 && r.scheduled; i++) r.tick(16)
    assert.equal(r.limit, '246px')
    assert.equal(r.scheduled, false)
    r.dispose()
  }
})

test('returned places use final text wrapping and center the chosen result by its measured height', () => {
  const r = setup({ compact:true, offset:62, room:300, fitRows:true })
  r.change(100, 76, 100, 100, 100)
  r.tick(16)
  assert.equal(r.limit, '276px')
  r.wrap(88.4, 68.7, 68.7, 88.4, 68.7)
  for (let i=0; i<120 && r.scheduled; i++) r.tick(16)
  assert.equal(r.limit, '226px')
  assert.equal(r.centeredOffset(0), 0)
  assert.equal(r.centeredOffset(3), 120)
  r.mount(false)
  assert.equal(r.centeredOffset(3), undefined)
  r.dispose()
})

test('search reveal clips rows during entry, then yields to their natural height', () => {
  const r = setup()
  r.change(79)
  r.tick(32)
  assert.ok(r.height > 0 && r.height < 79)
  r.tick(188)
  assert.ok(r.height < 79, 'one late frame must not finish the spring')
  for (let i=0; i<90 && r.scheduled; i++) r.tick(16)
  assert.ok(Number.isNaN(r.height))
  assert.equal(r.scheduled, false)
  r.change(0)
  assert.equal(r.leaving, true)
  r.tick(220)
  assert.equal(r.leaving, false)
})

test('an interrupted reveal restarts from the rendered height and releases its frame', () => {
  const r = setup()
  r.change(210)
  for (let i=0; i<10; i++) r.tick(16)
  const halfway = r.height
  r.change(0)
  assert.equal(r.height, halfway)
  r.tick(32)
  assert.ok(r.height < halfway)
  const closing = r.height
  r.change(79)
  assert.equal(r.leaving, false)
  r.tick(16)
  assert.ok(Math.abs(r.height - closing) < .001)
  r.tick(16)
  assert.ok(r.height > closing && r.height < 79)
  r.dispose()
  assert.equal(r.scheduled, false)
})

test('reduced motion shows and removes all results immediately', () => {
  const r = setup({reduce:true})
  r.change(79)
  assert.equal(r.scheduled, false)
  assert.ok(Number.isNaN(r.height))
  assert.equal(r.canSelect(0), true)
  r.change(0)
  assert.equal(r.leaving, false)
})

test('Harmony follows the painted H5 spring including filters, padding, wrapped rows and the viewport cap', () => {
  for (const [offset, rows, room] of [[62,[64],264], [58,[64],264], [62,[67,67,67],264], [96,[108,95,84],168]]) {
    const r = setup({offset,compact:true,room})
    const extent = Math.min(room, rows.reduce((a,b)=>a+b,0))
    const advance = webReveal(offset,extent + 10)
    r.change(...rows)
    for (const ms of [16,32,17,105,16,30,...Array(90).fill(16)]) {
      r.tick(ms)
      const visible = Math.max(.1, Math.min(extent, advance(ms) - offset - 4))
      const actual = r.scheduled ? r.height : extent
      assert.ok(Math.abs(actual - visible) < .001, [offset,rows.length,ms,actual,visible].join('/'))
    }
    assert.equal(r.scheduled, false)
  }
})

test('a stalled frame cannot leave either renderer stuck with a clipped results list', () => {
  for (const frames of [[16, 32, 4500], Array(11).fill(150)]) {
    const r = setup({offset:62,compact:true})
    const advance = webReveal(62,211)
    r.change(67,67,67)
    let painted
    for (const ms of frames) {
      r.tick(ms)
      painted = advance(ms)
    }
    assert.equal(painted,273)
    assert.equal(r.scheduled,false)
    assert.ok(Number.isNaN(r.height))
    assert.equal(r.canSelect(2),true)
    r.change(0)
    r.tick(200)
    r.change(67)
    r.tick(16)
    assert.equal(r.scheduled,true)
    assert.equal(r.canSelect(0),false)
  }
})

test('unpainted and clipped rows cannot be selected, and leaving immediately disowns them', () => {
  const r = setup({compact:true,offset:62})
  r.change(67,67,67)
  for (let i=0; i<6; i++) r.tick(16)
  assert.equal(r.canSelect(0), false)
  for (let i=0; i<30 && r.height < 75; i++) r.tick(16)
  assert.ok(r.height >= 75 && r.height < 134)
  assert.equal(r.canSelect(0), true)
  assert.equal(r.canSelect(2), false)
  assert.equal(r.canSelect(-1), false)
  r.change(0)
  assert.equal(r.canSelect(0), false)
  r.tick(199)
  assert.equal(r.leaving, true)
  r.tick(1)
  assert.equal(r.leaving, false)
  assert.equal(r.scheduled, false)
})

test('missing native metrics cannot leave the list trapped at the first frame', () => {
  const r = setup()
  r.mount(false)
  r.change(69)
  r.tick(16)
  assert.equal(r.canSelect(0), false)
  for (let i=0; i<100 && r.scheduled; i++) r.tick(16)
  assert.ok(Number.isNaN(r.height))
  assert.equal(r.scheduled, false)
})
