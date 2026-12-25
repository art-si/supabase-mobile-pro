import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as vue from 'vue'
import ts from 'typescript'
import { prepareTabBarMotion } from '../mobile-x-project.mjs'

const src = name => readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
function moduleOf(source, deps = {}, globals = {}) {
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  const get = name => {
    if (!(name in deps)) throw Error('Unexpected dependency ' + name)
    return deps[name]
  }
  Function('exports', 'require', ...Object.keys(globals), outputText)(api, get, ...Object.values(globals))
  return api
}
const base = 'vendor/liquid-glass/'
const model = src(base + 'glass-tab-bar-motion')
const engine = src(base + 'engine')
const springs = moduleOf(engine.slice(engine.indexOf('export type Spring ='), engine.indexOf('\n}', engine.indexOf('export function stepSpring(')) + 2)
  + '\n' + engine.match(/^export const clamp = .*$/m)[0])
const reference = moduleOf(model, { './engine': springs })
const portable = moduleOf(prepareTabBarMotion(model), {
  '../../native-dock-spring': moduleOf(src('native-dock-spring'), {
    './vendor/liquid-glass/controls/glass/physics': moduleOf(src(base + 'controls/glass/physics'))
  })
})

test('Vapor follows the upstream tab model frame for frame through a tap, interruption, reversal and release', () => {
  for (const hz of [20, 60, 90, 120]) for (const [width, height, count] of [[296,58,5], [336,58,4], [416,66,3], [480,82,2]]) {
    const w = (width - 10) / count
    const size = { w:width, h:height, slots:Array.from({length:count}, (_,i) => ({x:5+(i+.5)*w, w})) }
    const paths = [reference,portable].map(m => m.createTabBarMotion(size, 0))
    let last
    const drive = (seconds, fn) => {
      for (let i=0; i<Math.round(seconds*hz); i++) {
        for (const m of paths) fn?.(m, i / (seconds * hz))
        const expected = paths[0].step(1/hz)
        last = paths[1].step(1/hz)
        assert.deepEqual(last, expected)
      }
    }
    for (const m of paths) {
      m.press({ x:size.slots.at(-1).x, y:height/2 })
      m.release(true)
    }
    drive(.15)
    assert.ok(last.up > .8 && last.lens.grow > 10)
    for (const m of paths) m.press({ x:size.slots.at(-1).x, y:height/2 })
    drive(.33, (m,t) => m.move({ x:(1-t)*width-20, y:height/2-8 }))
    drive(.21, (m,t) => m.move({ x:t*width+30, y:height+20 }))
    for (const m of paths) m.release(false)
    drive(2.5)
    assert.equal(last.moving,false)
    assert.equal(last.up,0)
    assert.equal(last.lens.x,size.slots.at(-1).x)
  }
})

// Run the native gesture adapter with a deterministic frame clock. The
// browser-only event bindings are inside onMounted, never invoked here.
function harness(command = -1) {
  let callback, now=0
  const active=vue.ref(0), covered=vue.ref(false), selected=[]
  const { useLiquidDock } = moduleOf(src('use-liquid-dock'), {
    vue:{...vue, onMounted(){}, onBeforeUnmount(){}},
    './glass-physics':moduleOf(src('glass-physics')),
    './vendor/liquid-glass/glass-tab-bar-motion':portable,
    './glass-filter':{}, './glass-binding':{},
    './frame-scheduler':{ createFrameScheduler(render) {
      return {get pending(){return !!callback},schedule(){callback=render},cancel(){callback=undefined}}
    }}
  }, {Date:{now:()=>now},uni:{getWindowInfo:()=>({windowWidth:360})}})
  const dock=useLiquidDock({
    fluid:'travel', active:()=>active.value, key:()=>String(active.value),
    covered:()=>covered.value, count:()=>4, width:()=>336,height:()=>60,
    isAction:i=>i===command,enabled:()=>true,glass:()=>true,
    select:i=>{selected.push(i);active.value=i}
  })
  const point=(x,y=730)=>({clientX:x,clientY:y})
  return {dock, selected, covered,
    start:x=>dock.touchStart({touches:[point(x)]}),
    move:(x,y)=>dock.touchMove({touches:[point(x,y)]}),
    end:x=>dock.touchEnd({changedTouches:[point(x)]}),
    run(n){for(let i=0;i<n;i++){now+=16;const frame=callback;callback=undefined;frame?.()}},
    get pending(){return !!callback}
  }
}
test('a dock follows and magnifies the moving tab, then lands under the finger with a single navigation', async () => {
  const h=harness()
  const rest=h.dock.railTransform.value
  h.start(57)
  h.run(14)
  assert.notEqual(h.dock.railTransform.value,rest)
  assert.match(h.dock.inkStyle(0).transform,/scale\(1\.15/)
  h.move(302)
  h.run(6)
  h.move(219)
  h.end(219)
  await vue.nextTick()
  assert.deepEqual(h.selected,[2])
  assert.equal(h.dock.suppressClick(),true)
  h.run(140)
  assert.equal(h.pending,false)
  assert.equal(h.dock.refracting.value,false)
  assert.equal(h.dock.railTransform.value,rest)
  assert.match(h.dock.style.value.transform,/translateX\(163px\) scaleX\(1\) scaleY\(1\)/)
})
test('tap-only actions, vertical scroll, cancellation and a covering sheet never trigger a drag route', async () => {
  for (const reason of ['action','scroll','cancel','sheet']) {
    const h=harness(2)
    h.start(57)
    h.run(9)
    if (reason==='scroll') h.move(58,620)
    else h.move(221)
    if (reason==='cancel') h.dock.cancel()
    if (reason==='sheet') {h.covered.value=true;await vue.nextTick()}
    h.end(221)
    h.run(160)
    assert.deepEqual(h.selected,[],reason)
    assert.equal(h.dock.refracting.value,false)
    assert.equal(h.pending,false)
    assert.match(h.dock.style.value.transform,/translateX\(0px\) scaleX\(1\) scaleY\(1\)/)
  }
})
