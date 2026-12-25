import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/glass-physics.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
} })
const physics = {}
new Function('exports', js.outputText)(physics)
const { createLens, releaseTab, rubberBand, travelScale } = physics

test('the traveling lens lifts on a quick tap and settles within the rail', () => {
  for (const width of [80, 120, 156]) {
    const lens = createLens(0)
    let rose = false
    for (let i = 0; i < 180; i++) {
      lens.step(i < 10 ? 2 : 0, false, 1 / 60)
      const { sx, sy } = travelScale(width, 50, lens.lift.value, lens.jelly.value)
      assert.ok(width * sx <= width + 8.001 && 50 * sy <= 58.001)
      if (sy > 1.05) rose = true
    }
    assert.ok(rose)
    assert.deepEqual(travelScale(width, 50, lens.lift.value, lens.jelly.value), { sx: 1, sy: 1 })
  }
})

test('projection never skips a tab on a short flick and respects both rails', () => {
  for (const last of [2, 3]) {
    assert.equal(releaseTab(.2, 4, last), 1)
    assert.equal(releaseTab(.7, -3, last), 0)
    assert.equal(releaseTab(-1, -40, last), 0)
    assert.equal(releaseTab(last + 1, 40, last), last)
    assert.equal(releaseTab(1, 40, last), 1)
    assert.equal(rubberBand(1.75, last), 1.75)
    assert.ok(rubberBand(-20, last) >= -.21)
    assert.ok(rubberBand(last + 20, last) <= last + .21)
  }
})

test('a moving lens inherits momentum on reversal then comes completely to rest', () => {
  const motion = createLens(0)
  for (let i = 0; i < 4; i++) motion.step(2, true, 1 / 60)
  assert.ok(motion.lift.value > 0 && motion.jelly.value > 0)
  const before = motion.x.value
  motion.step(0, true, .001)
  assert.ok(motion.x.value > before)
  for (let i = 0; i < 240; i++) motion.step(0, false, 1 / 60)
  for (const s of [motion.x, motion.lift, motion.jelly]) assert.deepEqual(s, { value: 0, velocity: 0 })
  assert.equal(motion.step(0, false, .05), false)
})

test('settling remains bounded at 20, 60 and 120 frames per second', () => {
  for (const hz of [20, 60, 120]) {
    const lens = createLens(3)
    for (let i = 0; i < 4 * hz; i++) {
      lens.step(0, false, 1 / hz)
      assert.ok(lens.x.value >= -.05 && lens.x.value <= 3)
    }
    assert.equal(lens.x.value, 0)
    assert.equal(lens.jelly.value, 0)
  }
})

const switchSource = readFileSync(new URL('../../packages/mobile-core/src/glass-switch-model.ts', import.meta.url), 'utf8')
const model = {}
new Function('exports', ts.transpileModule(switchSource, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
} }).outputText)(model)

test('Switch keeps a travelling lens after tap, reverses in motion and comes to rest', () => {
  for (const hz of [30,60,120]) {
    const pos = {x:0,v:0}, press = {x:0,v:0}
    const step = target => model.stepSwitch(pos,press,target,false,undefined,.3,1/hz,false)
    for(let i=0;i<hz/8;i++)step(1)
    assert.ok(pos.x>.5 && pos.x<1 && press.x>.7)
    step(0)
    assert.ok(press.x>.7 && pos.x>0)
    for(let i=0;i<hz*2;i++)step(0)
    assert.deepEqual(pos,{x:0,v:0})
    assert.deepEqual(press,{x:0,v:0})
    assert.equal(model.stepSwitch(pos,press,1,false,undefined,.3,1/hz,true),false)
    assert.deepEqual(pos,{x:1,v:0})
    assert.deepEqual(press,{x:0,v:0})
  }
})
test('Reduced motion preserves the resting lens while tracking the finger without lag', () => {
  const pos = {x:0.13,v:1}, press = {x:1.05,v:2}
  for (const offset of [undefined, .57, .16, undefined]) {
    assert.equal(model.stepSwitch(pos,press,1,true,offset,.3,1/60,true),false)
    assert.deepEqual(pos,{x:offset ?? 1,v:0})
    assert.deepEqual(press,{x:0,v:0})
  }
})
test('Switch gesture distinguishes taps, slow releases and short flicks at all three sizes', () => {
  for(const height of Object.values(model.heights)) {
    const unit = height/model.trackHeight
    assert.equal(model.travel,47)
    const tap = model.switchGesture(40,0,true)
    assert.equal(tap.move(38,24,unit),undefined)
    assert.equal(tap.finish(38,40),false)
    const slow = model.switchGesture(40,0,false)
    slow.move(45,250,unit)
    assert.equal(slow.finish(45,270),false)
    const flick = model.switchGesture(40,0,false)
    flick.move(45,20,unit)
    assert.equal(flick.finish(45,30),true)
    const drag = model.switchGesture(40,0,true)
    assert.equal(drag.move(0,100,unit),0)
    assert.equal(drag.finish(0,250),false)
  }
})

test('a second finger cannot take ownership of an active switch gesture', () => {
  const first = {identifier:0,clientX:20,clientY:12}
  const second = {identifier:1,clientX:70,clientY:13}
  assert.equal(model.switchFinger([second,first],0),first)
  assert.equal(model.switchFinger([second],0),undefined)
  assert.equal(model.switchFinger([first],undefined),first)
  assert.equal(model.switchFinger([second,first],undefined),undefined)
  assert.equal(model.switchFinger([],0),undefined)
})

const rangeSource = readFileSync(new URL('../../packages/mobile-core/src/glass-slider-model.ts', import.meta.url),'utf8')
const range = {}
new Function('exports','require',ts.transpileModule(rangeSource, {compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
}}).outputText)(range, name => {
  assert.equal(name,'./glass-switch-model')
  return model
})

test('Range uses the kit thumb, press lead and edge inset for narrow and full width rails', () => {
  const { rangeUnit:unit, rangeGeometry:sample } = range
  for (const width of [96,204,289,353,384]) {
    const length = width / unit
    const resting = sample(.5,0,0,length)
    const held = sample(.5,1,0,length)
    assert.deepEqual([resting.w*unit,resting.h*unit],[49.5,25.5])
    assert.deepEqual([held.w*unit,held.h*unit],[91.875,45])
    assert.ok(Math.abs(held.x*unit - (width/2 - 8.25)) < 1e-6)
    for(const lift of [-1,0,.6,1,2]){
      const left = sample(0,lift,0,length)
      const right = sample(1,lift,0,length)
      assert.ok(left.x<=right.x && left.x>0 && right.x<length)
      assert.ok(Math.abs(left.x+right.x-length)<1e-6)
      assert.ok(left.clear>=0 && left.clear<=1)
    }
  }
})

test('Range moves, stretches and reverses before settling at all refresh rates', () => {
  for(const rate of [30,60,90,120]){
    const position={x:.2,v:0},press={x:0,v:0},stretch={x:0}
    const length=289/range.rangeUnit
    const step=(goal,down,reduced=false)=>range.stepRange(position,press,stretch,goal,down,length,1/rate,reduced)
    for(let i=0;i<rate/10;i++)step(.9,true)
    assert.ok(position.x>.7 && position.x<.9 && press.x>.5)
    assert.ok(stretch.x>0 && stretch.x<=.04)
    for(let i=0;i<rate/5;i++)step(.1,true)
    assert.ok(position.x<.2 && stretch.x<0 && stretch.x>=-.04)
    const g=range.rangeGeometry(position.x,press.x,stretch.x,length)
    assert.ok(g.shiftX>0 && g.stretchX>1 && g.stretchY<1)
    for(let i=0;i<rate*2;i++)step(.1,false)
    assert.equal(step(.1,false),false)
    assert.deepEqual([position.x,press.x,position.v,press.v],[.1,0,0,0])
    step(.8,true)
    assert.equal(step(.4,false,true),false)
    assert.deepEqual([position.x,press.x,stretch.x,position.v,press.v],[.4,0,0,0,0])
  }
})
