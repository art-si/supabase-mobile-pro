import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

const source = name => coreSource(name + '.ts')
function load(name) {
  const { outputText } = ts.transpileModule(source(name), {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  }})
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}
const { stretchTune, createMenuStretch, stretchRows, createSelectMotion, popupGap } = load('glass-select-motion')
const { bridgeProfile, surfaceDistance, bridgeTop, bridgeHeight, paintSelectBridge } = load('native-select-bridge')
const opening = createMenuStretch(328, 52, 188, false)
const upwards = createMenuStretch(328, 52, 188, true)
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' differs from ' + y)

test('Vapor menu shares the upstream React stretch timing and damping', () => {
  const goo = source('vendor/liquid-glass/engine').split('export const GOOEY = {')[1].split('\n}')[0]
  for (const [key, value] of Object.entries(stretchTune)) {
    const match = goo.match(new RegExp('\\b' + key + ': ([0-9.]+)'))
    assert.equal(Number(match?.[1]), value, key)
  }
  for (const t of [0, .08, .16, .32, .45]) {
    const below = opening(t)
    const above = upwards(t)
    near(below.p, 1 - (1 + 11 * t) * Math.exp(-11 * t))
    near(below.offset, -above.offset)
    near(below.scaleY, above.scaleY)
    assert.ok(below.scaleX >= .6 && below.scaleX <= 1 && below.scaleY > 0)
    assert.ok(below.radius <= below.scaleY * 94 + 1e-6)
  }
})

test('a partial close rewinds at the reference rate and can be interrupted', () => {
  const motion = createSelectMotion()
  const start = motion.step(true, .3)
  const back = motion.step(false, .035)
  near(back.time, start.time - .035 * 26 / 11)
  near(back.out, .5)
  near(motion.step(true, 0).time, back.time)
  assert.equal(motion.step(false, 1).time, 0)
  const end = motion.step(true, 2)
  assert.ok(end.done)
  const frame = upwards(end.time)
  near(frame.scaleX, 1)
  near(frame.scaleY, 1)
  near(frame.offset, 0)
  near(stretchRows(frame.reveal, 15, end.out).opacity, 1)
  near(motion.step(false, .07).out, 0)
})

test('rows reveal successively, capped at the eighth position', () => {
  near(stretchRows(.11, 0, 1).opacity, .5)
  near(stretchRows(.11, 2, 1).opacity, 0)
  near(stretchRows(.53, 7, .4).opacity, .2)
  assert.deepEqual(stretchRows(.53, 7, .4), stretchRows(.53, 24, .4))
})

test('the softened joint spans the facing edges and tapers to a thread before it breaks', () => {
  assert.deepEqual(bridgeProfile(opening(0)), [])
  const wide = opening(.28)
  const neck = opening(.72)
  assert.ok(wide.joined && neck.joined)
  assert.ok(wide.edge > 4 && neck.edge < 2)
  const points = bridgeProfile(neck)
  assert.ok(points.length > 20)
  assert.ok(Math.min(...points.map(p => p.x)) < Math.min(...bridgeProfile(wide).map(p => p.x)) * .65)
  for (const f of [wide, neck]) {
    assert.deepEqual(bridgeProfile(f), bridgeProfile(upwards(f === wide ? .28 : .72)))
    const seam = (f.edge + f.near) / 2
    assert.ok(surfaceDistance(f, 0, seam) < 0)
    assert.ok(surfaceDistance(f, f.width / 2 + 4, seam) > 0)
    assert.equal(surfaceDistance(f, 100, seam), surfaceDistance(f, -100, seam))
  }
  const apart = opening(.86)
  assert.ok(!apart.joined)
  assert.deepEqual(bridgeProfile(apart), [])
  assert.ok(surfaceDistance(apart, 0, (apart.edge + apart.near) / 2) > 0)
})

test('short trigger, tall menu and interrupted release use the measured edges', () => {
  for (const [width, triggerHeight, size] of [[44,44,56], [96,52,192], [320,72,368], [768,54,144]]) {
    const model = createMenuStretch(width, triggerHeight, size, false)
    const motion = createSelectMotion()
    const middle = motion.step(true, .36)
    motion.step(false, .04)
    const reopened = motion.step(true, .04 * stretchTune.closeSpeed / stretchTune.openSpeed)
    near(model(reopened.time).edge, model(middle.time).edge)
    const settled = model(motion.step(true, 2).time)
    near(settled.edge, 0)
    near(settled.near, popupGap)
    near(settled.scaleX, 1)
    assert.deepEqual(bridgeProfile(settled), [])
    near(bridgeTop(200, size, true, popupGap) + bridgeHeight - 10, 200 + size + popupGap)
    near(bridgeTop(200, size, false, popupGap) + 10, 200 - popupGap)
  }
})

test('searchable select uses its 12px offset for the bridge and the resting panel', () => {
  for (const above of [true,false]) {
    const frames = createMenuStretch(256,48,364,above,12)
    const settled = frames(2)
    near(settled.near,12)
    near(settled.far,376)
    near(settled.offset,0)
    const moving = frames(.2)
    near(12 + (above ? -moving.offset : moving.offset) + 182 - moving.scaleY * 182,moving.near)
    assert.ok(bridgeProfile(moving).length > 0)
  }
})

test('a downward and upward render clear the old joint and never read the page', () => {
  const painted = [], transforms = [], stops = []
  let clear = 0
  const ctx = {
    canvas:{width:1008, height:102}, clearRect(){clear++}, save(){}, restore(){},
    translate(){}, scale(x,y){transforms.push([x,y])}, beginPath(){}, closePath(){},
    moveTo(){}, lineTo(x,y){assert.ok(Number.isFinite(x+y))}, fill(){painted.push(this.globalAlpha)},
    createLinearGradient(){return {addColorStop(_, color){stops.push(color)}}}
  }
  for (const f of [opening(.2), upwards(.2), upwards(1)]) paintSelectBridge(ctx, f, '#ffffff')
  assert.equal(clear, 3)
  const white = 'rgba(255,255,255,0.000)'
  assert.deepEqual(stops.slice(0, 4), [white, '#ffffff', '#ffffff', white])
  const { clearPigment } = load('glass-surface')
  assert.equal(clearPigment('#fff'), white)
  assert.equal(clearPigment('#202124'), 'rgba(32,33,36,0.000)')
  assert.deepEqual(painted,[1,1])
  assert.deepEqual(transforms,[[3,3],[3,-3]])
})
