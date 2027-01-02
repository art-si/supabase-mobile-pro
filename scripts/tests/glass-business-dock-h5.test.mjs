import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as vue from 'vue'
import ts from 'typescript'

const source = file => coreSource(file + '.ts')
function browserSource(text) {
  const levels = [true]
  return text.split('\n').filter(line => {
    const directive = line.match(/^\s*\/\/\s*#(ifdef|ifndef|endif)\b\s*(.*?)\s*$/)
    if (!directive) return levels.at(-1)
    const [, command, platforms] = directive
    if (command === 'endif') levels.pop()
    else {
      const web = platforms.split(/\s*\|\|\s*/).includes('H5')
      levels.push(levels.at(-1) && (command === 'ifdef' ? web : !web))
    }
    return false
  }).join('\n')
}
function moduleOf(source, imports = {}, globals = {}) {
  const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const exports = {}
  Function('exports', 'require', ...Object.keys(globals), outputText)(exports, name => {
    assert.ok(Object.hasOwn(imports, name), name)
    return imports[name]
  }, ...Object.values(globals))
  return exports
}
const physics=moduleOf(source('glass-physics'))
const vendor='vendor/liquid-glass/', engineSource=source(vendor+'engine')
const springs=moduleOf(engineSource.slice(engineSource.indexOf('export type Spring ='),engineSource.indexOf('\n}',engineSource.indexOf('export function stepSpring('))+2)
  +'\n'+engineSource.match(/^export const clamp = .*$/m)[0])
const officialMotion=moduleOf(source(vendor+'glass-tab-bar-motion'),{'./engine':springs})
function harness({fluid='travel',reduced=false,selected=0}={}) {
  let now=0, pending, dispose
  const actions=[], active=vue.ref(selected)
  const bar=new EventTarget(), win=new EventTarget()
  bar.getBoundingClientRect=()=>({width:360,height:60,left:0})
  const {useLiquidDock}=moduleOf(browserSource(source('use-liquid-dock')), {
    vue:{...vue,onMounted:callback=>callback(),onBeforeUnmount:callback=>dispose=callback},
    './vendor/liquid-glass/glass-tab-bar-motion':officialMotion,
    './glass-filter':{mountGlassFilter(){}}, './glass-physics':physics,
    './frame-scheduler':{createFrameScheduler(callback){
      return {get pending(){return !!pending},schedule(){pending=callback},cancel(){pending=undefined}}
    }}
  }, {
    Date:{now:()=>now},window:win,document:{getElementById:()=>bar},
    matchMedia: query=>Object.assign(new EventTarget(),{matches:query.includes('motion')&&reduced}),
    ResizeObserver: class {observe(){} disconnect(){}}
  })
  const dock=useLiquidDock({fluid,active:()=>active.value,key:()=>String(active.value),count:()=>4,covered:()=>false,
    width:()=>360,height:()=>60,glass:()=>true,enabled:()=>true,isAction:()=>false,
    select:index=>{actions.push(index);active.value=index}
  })
  const point=(i,y=730)=>({clientX:8+(i+.5)*86,clientY:y})
  function mouse(type,i,id=1){now+=7;(type==='pointerdown'?bar:win).dispatchEvent(Object.assign(new Event(type),{...point(i),pointerId:id,pointerType:'mouse',button:0}))}
  return { actions, dock, mouse, win, dispose, point, ticks(count){ for(let i=0;i<count;i++){now+=16;const f=pending;pending=undefined;f?.()} } }
}

test('business H5 travel lands under the finger, while legacy docks retain projection', () => {
  for (const [before,over,landing] of [[.2,1.4,1],[2.9,1.6,2]]) {
    const h=harness(), legacy=harness({fluid:true})
    for(const t of [h,legacy]){
      t.mouse('pointerdown',0);t.mouse('pointermove',before);t.mouse('pointermove',over);t.mouse('pointerup',over)
      assert.equal(t.dock.suppressClick(),true)
      t.dispose()
    }
    assert.deepEqual(h.actions,[landing])
    assert.deepEqual(legacy.actions,[3-landing])
  }
})

test('mouse cancellation is owned by the pressing pointer; blur and touch cancellation do not select', () => {
  for(const cancel of ['owner','foreign','blur','touch']){
    const h=harness()
    if(cancel==='touch'){
      const p=h.point
      h.dock.touchStart({touches:[p(0)]});h.dock.touchMove({touches:[p(2)]})
      h.dock.cancel()
      h.dock.touchEnd({changedTouches:[p(2)]})
    }else{
      h.mouse('pointerdown',0);h.mouse('pointermove',2)
      if(cancel==='blur')h.win.dispatchEvent(new Event('blur'))
      else h.mouse('pointercancel',2,cancel==='owner'?1:2)
      h.mouse('pointerup',2)
    }
    assert.deepEqual(h.actions,cancel==='foreign'?[2]:[],cancel)
    h.dispose()
  }
})
test('both overflow and quick reversal stay in range, and reduced motion does not dispatch drag', () => {
  for(const [selected,end,reduced,wanted] of [[0,4,false,[3]],[3,-1,false,[0]],[0,.2,false,[0]],[0,3,true,[]]]){
    const h=harness({selected,reduced})
    h.mouse('pointerdown',selected);h.mouse('pointermove',2);h.mouse('pointermove',end);h.mouse('pointerup',end)
    assert.deepEqual(h.actions,wanted)
    h.dispose()
  }
})

test('the business H5 dock sends the official lifted geometry and separate opacity and magnification channels to its renderer', () => {
  const h=harness()
  const rest={...h.dock.style.value}
  h.mouse('pointerdown',1)
  h.ticks(100)
  const held=h.dock.style.value
  assert.ok(Number(held['--mobile-dock-up']) > .99)
  assert.ok(Number(held['--mobile-dock-size']) > .99)
  assert.ok(Math.abs(Number(held['--mobile-dock-height'])-Number(rest['--mobile-dock-height'])-16)<.25)
  assert.ok(Math.abs(Number(held['--mobile-dock-width'])-Number(rest['--mobile-dock-width'])-16)<.25)
  h.mouse('pointercancel',1)
  h.ticks(180)
  assert.equal(Number(h.dock.style.value['--mobile-dock-up']),0)
  assert.deepEqual(h.actions,[])
  h.dispose()
})

test('the business travelling lens uses the dedicated tab optics without painting text in the background', () => {
  const renderer=source('web-glass')
  const paint=renderer.slice(renderer.indexOf('function paintDock('),renderer.indexOf('const view: GlassView',renderer.indexOf('function paintDock(')))
  assert.doesNotMatch(paint,/back\.fillText|\[back,\s*front\]/)
  assert.match(paint,/layer\.fillText\(text,/)
  assert.match(paint,/front\.drawImage\(railInk,20,16,width,height\)/)
  assert.match(renderer,/faceOf\('frosted', hx \* 2, hy \* 2, darkSurface\)/)
  assert.match(renderer,/tab: \{ lift: Math\.max\(p,\.0001\), size: swell, zoom: 1 \+ TAB_BAR\.magnify \* swell/)
  assert.ok(renderer.includes("if (rail) view.parts = ['tab', 'lit']"))
})

test('cards request their visible shader before engine.add and only reprepare when the face changes', () => {
  const renderer = source('web-glass')
  const helpers = renderer.slice(renderer.indexOf('function isDarkSurface('), renderer.indexOf('function bind('))
  const registration = renderer.slice(renderer.indexOf('  if (rail) view.parts ='), renderer.indexOf('  const tabLens = tabs'))
  const { mount, refresh } = moduleOf(helpers + `
    export function mount(host, engine, view) {
      const rail = false, fold = false, frosted = true
      ${registration}
    }
    export function refresh(host, engine, view, css) {
      setCardParts(view, engine, cardHasFace(host, isDarkSurface(host, css)))
    }
  `, {}, { getComputedStyle: host => host.css })
  assert.match(renderer, /const face = cardHasFace\(host, dark\)\s+setCardParts\(view, engine, face\)\s+host\.toggleAttribute\('data-glass-face', face\)/)
  assert.match(renderer, /const hybrid = \(frosted && !fold && cardHasFace\(host, darkCard\)\)/)
  const face = ['face', 'lit', 'bend', 'pass']
  const liquid = ['bend', 'pass']
  for (const [surface, scheme, darkClass, first, next] of [
    [undefined, 'light', false, face, liquid],
    [undefined, 'dark', false, liquid, face],
    ['hybrid', 'light', true, liquid, face],
    ['liquid', 'light', false, liquid, liquid],
    ['liquid', 'dark', false, liquid, liquid],
    ['frosted', 'dark', false, face, face],
    ['frosted', 'light', false, face, face],
  ]) {
    const host = { dataset: { surface }, css: { colorScheme: scheme }, darkClass,
      closest(selector) { return this.darkClass && selector === '.mobile-appearance-dark' ? this : null } }
    const view = {}, requests = []
    const engine = { add(v) { requests.push(['add', v.parts]) }, prepare(parts) { requests.push(['prepare', parts]) } }
    mount(host, engine, view)
    refresh(host, engine, view, host.css)
    assert.deepEqual(requests, [['add', first]])
    host.darkClass = false
    const css = { colorScheme: darkClass || scheme === 'dark' ? 'light' : 'dark' }
    refresh(host, engine, view, css)
    refresh(host, engine, view, css)
    assert.deepEqual(view.parts, next)
    assert.deepEqual(requests.slice(1), next === first ? [] : [['prepare', next]])
  }
})

test('clearable fields prepare the measured shader before typing and reuse it across edits', () => {
  const renderer = source('web-glass')
  const helpers = renderer.slice(renderer.indexOf('function setInputParts('), renderer.indexOf('function bind('))
  const { setInputParts } = moduleOf(helpers + 'export { setInputParts }', {}, {})
  const view = { parts: ['face', 'lit'] }
  const requests = []
  const engine = { prepare(...args) { requests.push(args) } }
  for (const [inset, drops, expected] of [
    [true, true, ['lit', 'drops']],
    [true, false, ['lit']],
    [false, true, ['face', 'lit', 'drops']],
    [false, false, ['face', 'lit']],
  ]) {
    setInputParts(view, engine, inset, drops)
    setInputParts(view, engine, inset, drops)
    assert.deepEqual(view.parts, expected)
    assert.deepEqual(requests.splice(0), [[expected]])
  }
  assert.match(renderer, /setInputParts\(view, engine, insetField, separated \|\| canSplit \|\| Boolean\(scopes\)\)/)
})

test('the dock requests the upstream tab program, without unrelated shader features', () => {
  const fragment = engineSource.slice(engineSource.indexOf('const FRAGMENT ='), engineSource.indexOf('function createEngine()'))
  const start = engineSource.slice(engineSource.indexOf('  const PARTS:'), engineSource.indexOf('  const compiled = (program:'))
  const variants = []
  const { make } = moduleOf(fragment + start + '\nexport const make = () => start(whole(PARTS.tab | PARTS.lit))', {}, {
    beside: {}, attr: 0, vs: {},
    compile(_, source) { variants.push(source); return {} },
    gl: { createProgram: () => ({}), attachShader() {}, bindAttribLocation() {}, linkProgram() {} }
  })
  assert.equal(make(), make(), 'one program per requested variant')
  assert.equal(variants.length, 1)
  const [shader] = variants
  assert.match(shader, /^#version 300 es/)
  assert.deepEqual(shader.match(/^#define \w+$/gm), ['#define FACE', '#define TAB', '#define LIT'])
  assert.match(shader, /vec4 tabFace\(/)
  assert.match(shader, /vec3 backdrop\(/)
})

test('pending glass waits for the initial program, releasing on readiness or interaction', () => {
  const gate = engineSource.slice(engineSource.indexOf('  const needFor = (v:'), engineSource.indexOf('  const waitsOn = (v:'))
  const dock = { visible: true, parts: ['tab', 'lit'] }
  const early = new Map(), released = new Map()
  let ready = false
  const { waits, hurry } = moduleOf('let hurried = false;\n' + gate + '\nexport { waits }; export const hurry = () => { hurried = true }', {}, {
    asyncGlass: false, early, released, HOLD: { most: 20000 }, needOfParts: parts => parts, awaited: () => ({}),
    warmed: () => ready, holding: () => early.size > 0, follow() {}
  })
  early.set(dock, { since: 0 })
  assert.equal(waits(dock, 10), true)
  assert.equal(waits(dock, 50), true)
  assert.equal(released.size, 0)
  ready = true
  assert.equal(waits(dock, 100), false)
  assert.ok(released.has(dock))
  ready = false
  early.set(dock, { since: 0 })
  assert.equal(waits(dock, 110), true)
  hurry()
  assert.equal(waits(dock, 120), false)
  assert.equal(early.size, 0)
})

test('mobile pages defer link status as soon as parallel shader compilation is available', () => {
  const start = engineSource.indexOf("const beside = gl.getExtension('KHR_parallel_shader_compile')")
  const end = engineSource.indexOf('const vs = compile(', start)
  assert.ok(start > 0 && end > start)
  for (const extension of [null, { COMPLETION_STATUS_KHR: 0x91b1 }]) {
    const gl = { getExtension(name) { assert.equal(name, 'KHR_parallel_shader_compile'); return extension } }
    const choice = moduleOf(engineSource.slice(start, end) + '\nexport { asyncGlass }', {}, { gl })
    assert.equal(choice.asyncGlass, !!extension)
  }
})

test('asynchronous glass keeps input responsive and releases each ready program independently', () => {
  const startAt = engineSource.indexOf('  const onInput = (e:', engineSource.indexOf('  const released = new Map<GlassView'))
  const endAt = engineSource.indexOf('  const u = ({ at, program }', startAt)
  assert.ok(startAt > 0 && endAt > startAt)
  const early = new Map(), released = new Map(), programs = new Map(), listeners = new Map()
  const target = new EventTarget()
  const dock = {visible: true, parts: 1}, button = {visible: true, parts: 2}
  const flushes = []
  let now = 10
  const observerAt = engineSource.indexOf('  const lifetime = new AbortController()')
  const observerEnd = engineSource.indexOf('  const STIRS = ', observerAt)
  assert.ok(observerAt > 0 && observerEnd > observerAt && observerEnd < startAt)
  const gate = engineSource.slice(observerAt, observerEnd) + engineSource.slice(startAt, endAt)
  const { waits, waitsOn, resumePaint } = moduleOf('let pressed = false, hurried = false;\n' + gate + '\nexport { waits, waitsOn, resumePaint }', {}, {
    early, released, asyncGlass: true, HOLD: { most: 20000 }, performance: { now: () => now },
    Node: EventTarget, hostOf: () => ({ contains: node => node === target }),
    window: {
      addEventListener(type, handler, options) {
        assert.equal(options.passive, true)
        assert.equal(options.capture, true)
        assert.equal(options.signal.aborted, false)
        listeners.set(type, handler)
      },
      removeEventListener: type => listeners.delete(type)
    },
    needOfParts: parts => parts,
    lightest: (key, predicate) => programs.has(key) && predicate(programs.get(key)) ? programs.get(key) : undefined,
    warmed: p => p.ready, holding: () => early.size > 0, follow() {}, wake() {},
    start: key => { programs.set(key, {ready: false}); return true },
    gl: { flush: () => flushes.push(now) },
  })
  programs.set(1, { ready: false })
  programs.set(2, { ready: true })
  early.set(dock, { since: 0 })
  early.set(button, { since: 0 })
  for (const type of ['pointerdown', 'keydown']) {
    listeners.get(type)({type, target})
    assert.equal(waits(dock, now), true)
  }
  assert.equal(waits(button, now), false)
  assert.equal(waitsOn(button, 2), false)
  programs.get(1).ready = true
  assert.equal(waits(dock, ++now), false)
  assert.equal(waitsOn(dock, 1), false)
  assert.equal(waitsOn(dock, 3), true)
  assert.deepEqual(flushes, [now])
  now += 20001
  assert.equal(waits(dock, now), false)
  assert.equal(waitsOn(dock, 3), true)
  assert.equal(early.size, 0)
  dock.dirty = false
  resumePaint()
  assert.equal(dock.dirty, false)
  programs.get(3).ready = true
  resumePaint()
  assert.equal(dock.dirty, true)
  dock.dirty = false
  resumePaint()
  assert.equal(dock.dirty, false)
  assert.equal(waitsOn(dock, 3), false)
})

test('travel docks keep all labels inside the optical rim and leave standalone icons centred', () => {
  const component = coreSource('components/MobileBottomNav.vue')
  assert.match(component, /bottom-nav__bar--tab-travel \.bottom-nav__content:not\(\.bottom-nav__content--only\)\s*\{[^}]*padding: 1px 0 2px;/)
  assert.match(component, /bottom-nav__bar--tab-travel \.bottom-nav__label\s*\{[^}]*position: relative;[^}]*top: -\.25em;/)
  assert.match(component, /\.bottom-nav__content--only\s*\{[^}]*justify-content: center;/)
})
