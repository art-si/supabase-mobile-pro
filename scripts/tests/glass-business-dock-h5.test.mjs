import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as vue from 'vue'
import ts from 'typescript'

const source = file => readFileSync(new URL('../../packages/mobile-core/src/' + file + '.ts', import.meta.url), 'utf8')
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
  assert.ok(renderer.includes("if (rail) engine.prepare('tab')"))
})

test('the small tab shader includes only the original texture and tab optics functions', () => {
  const body = engineSource.slice(engineSource.indexOf('const FRAGMENT ='), engineSource.indexOf('function createEngine()'))
  const { shader, full } = moduleOf(body + '\nexport const shader=tabFragment(), full=FRAGMENT')
  const tab = full.indexOf('float tabProfile(')
  assert.ok(shader.includes(full.slice(tab,full.indexOf('\n#endif',tab))))
  assert.match(shader,/^#version 300 es/)
  assert.match(shader,/outColor = tabFace\(/)
  assert.match(shader,/vec3 backdrop\(/)
  assert.doesNotMatch(shader,/uNear|uGlow|uFrostPass|#ifdef/)
  assert.ok(shader.length < full.length / 4)
  for (const uniform of new Set(shader.match(/\bu[A-Z]\w+/g))) {
    assert.ok(new RegExp('uniform [^;]*\\b'+uniform+'\\b').test(shader), uniform)
  }
})

test('a pending tab never requests synchronous link status, paints plain or claims a successful frame', () => {
  const select = engineSource.slice(engineSource.indexOf('const parallel = gl.getExtension'), engineSource.indexOf('const u = (name: string)'))
  const draw = engineSource.slice(engineSource.indexOf('const wanted = face'), engineSource.indexOf('v.drawn?.()'))
  assert.match(draw, /facedOf\(r\?\.tab/)
  assert.match(draw, /if \(r\?\.tab && wanted === plain\) \{[^}]*return/)
  for (const linked of [false, true]) {
    let checks = 0, warnings = 0, complete = false, refresh = 0
    const frames = []
    const { choose } = moduleOf('let drawing; const programs={tab:{started:1},face:{started:2}};' + select + '\nexport const choose = facedOf', {}, {
      plain: 'plain', dead:false, prepare(){}, drawingOf:()=> 'tab',
      console:{warn(){ warnings++ }}, requestAnimationFrame:fn=>frames.push(fn), invalidateAll(){refresh++},
      gl:{LINK_STATUS:35714,getExtension:()=>({COMPLETION_STATUS_KHR:37297}), getProgramParameter(program,key){
        if (key===37297) return program===1 && complete
        assert.equal(program,1)
        assert.equal(key,35714)
        checks++
        return linked
      },getAttachedShaders:()=>[]}
    })
    assert.equal(choose('tab'), 'plain')
    assert.equal(choose('tab'), 'plain')
    assert.equal(frames.length,1)
    frames.shift()()
    assert.equal(refresh,0)
    assert.equal(choose('face'),'plain')
    assert.equal(checks,0)
    complete = true
    frames.shift()()
    assert.equal(refresh,1)
    assert.equal(choose('tab'),linked ? 'tab' : 'plain')
    assert.equal(choose('tab'),linked ? 'tab' : 'plain')
    assert.equal(choose('face'),'plain')
    assert.equal(warnings,Number(!linked))
    assert.equal(checks,1)
  }
})

test('mixed icon-only business docks keep the real label inside the optical rim', () => {
  const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileBottomNav.vue', import.meta.url), 'utf8')
  assert.match(component, /bottom-nav__bar--tab-travel:has\(\.bottom-nav__content--only\) \.bottom-nav__label\s*\{[^}]*top: -\.25em;/)
})
