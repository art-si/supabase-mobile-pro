import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(name) {
  const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}
const motion = load('glass-button-motion')
const { glassButtonMotion } = motion
const { glassGrowth } = load('glass-growth')
const { paintNativeSurface, paintPressLight } = load('native-glass-surface')
const { stepSpring, PRESS } = load('vendor/liquid-glass/controls/glass/physics')

test('cast shadow grows with the pressed bevel using H5 design units', () => {
  assert.equal(motion.pressShadow(48, 0), '0 4.40px 8.16px rgba(0,0,0,0.066)')
  assert.equal(motion.pressShadow(48, 1), '0 8.80px 13.60px rgba(0,0,0,0.120)')
  assert.equal(motion.pressShadow(44, .5), '0 6.05px 9.97px rgba(0,0,0,0.093)')
})

test('native press tuning follows the React example without loading the DOM engine', () => {
  const source = readFileSync(new URL('../../packages/mobile-core/src/vendor/liquid-glass/engine.ts', import.meta.url), 'utf8')
  const ast = ts.createSourceFile('engine.ts', source, ts.ScriptTarget.Latest, true)
  for (const name of ['GLOW', 'GLOW_SMALL', 'PULL', 'LIGHT']) {
    const literal = ast.statements.filter(ts.isVariableStatement).flatMap(s => s.declarationList.declarations)
      .find(d => d.name.getText() === name)?.initializer
    assert.ok(literal && ts.isObjectLiteralExpression(literal))
    for (const [key, value] of Object.entries(motion[name])) {
      const entry = literal.properties.find(p => p.name?.getText() === key)
      assert.equal(value, Number(entry?.initializer?.getText()), name + '.' + key)
    }
  }
})

test('icon, intermediate and wide flash have separate spread, hold and pointer-light springs', () => {
  for (const [width, rise, start, distance] of [[48,24,.7,.7],[105.6,42,1.175,1.85],[328,60,1.65,3]]) {
    const lens = glassButtonMotion(), light = {x:0,v:0}, spread = {x:0,v:0}, shine = {x:0,v:0}
    lens.down(width,48,10,24,true)
    for (let i = 0; i < 96; i++) {
      if (i === 30) lens.release()
      lens.step(1/60)
      stepSpring(light, i < 30 ? 1 : 0, i < 30 ? rise : 5.5, 1, 1/60)
      stepSpring(spread, i < 30 || light.x > .004 ? 1 : 0, 5, 1, 1/60)
      stepSpring(shine, i < 30 ? 1 : 0, 2*Math.PI/(i < 30 ? .24 : .42), i < 30 ? .8 : 1, 1/60)
      const frame = lens.lighting(false)
      assert.ok(Math.abs(frame.reach-48*(start+distance*spread.x)) < 1e-8)
      assert.ok(Math.abs(frame.amount-(light.x>.004?3.55*light.x:0)) < 1e-8)
      assert.ok(Math.abs(frame.shine-Math.min(1,shine.x)) < 1e-8)
      assert.equal(lens.lighting(true).shine,0)
      assert.ok(lens.lighting(true).amount<=.16)
    }
  }
})

test('successive presses keep spreading and the local highlight covers only the control', () => {
  const lens=glassButtonMotion()
  for (let n=0;n<5;n++) {
    lens.down(48,48,12,20,true)
    for (let i=0;i<12;i++) lens.step(1/60)
    lens.release()
  }
  const lit=lens.lighting(false)
  assert.ok(lit.amount>7.1 && lit.amount<=10.65 && lit.reach>62)
  const stops=[]
  const ctx={
    createRadialGradient(x,y,r,cx,cy,end) {
      assert.deepEqual([x,y,r,cx,cy],[lit.x,lit.y,0,lit.x,lit.y])
      assert.ok(end<=Math.hypot(48,48))
      return {addColorStop(_,color){stops.push(color)}}
    },
    fillRect(...args){assert.deepEqual(args,[0,0,48,48])}
  }
  paintPressLight(ctx,48,48,lit,false,false,'')
  assert.equal(stops.length,13)
  for(const c of stops)assert.match(c,/^rgba\(\d+,\d+,\d+,[01]\.\d{3}\)$/)
})

test('Harmony draws light at logical control size without reading content', () => {
  const frames = []
  const gradient = () => {
    const stops = []
    frames.push(stops)
    return { addColorStop(_, color) { stops.push(color) } }
  }
  const ctx = {
    canvas: { width: 984, height: 144 }, scale(x, y) { assert.deepEqual([x, y], [3, 3]) },
    save() {}, restore() {}, beginPath() {}, stroke() {}, clearRect() {}, closePath() {},
    arc() {}, translate() {}, fill() {}, fillRect() {},
    createLinearGradient: gradient, createRadialGradient: gradient
  }
  const draw = (role, dark) => {
    frames.length = 0
    assert.equal(paintNativeSurface(ctx, 328, 48, role, dark, '#FFAB70'), true)
    return frames.map(stops => [...stops])
  }
  const clear = draw({ field: true }, false)
  assert.equal(clear.length, 3)
  assert.equal(clear[0].length, 7)
  for (const end of clear.slice(1)) assert.match(end.at(-1), /,0\.000\)$/)
  for (const color of clear.flat()) assert.match(color, /^rgba\(\d+,\d+,\d+,[01]\.\d{3}\)$/)
  assert.notDeepEqual(draw({ field: true, area: true }, false), clear)
  assert.notDeepEqual(draw({ tinted: true }, false), clear)
  assert.notDeepEqual(draw({ search: true }, false), clear)
  const night = draw({ field: true }, true)
  assert.notDeepEqual(night, clear)
  assert.ok(Number(night[0].at(-1).split(',').pop().slice(0, -1)) < .06)
  const card = draw({ card: true }, true)
  assert.equal(card[0][0], '#FFAB70')
  assert.equal(card[0][1], 'rgba(255,171,112,0.000)')
  assert.deepEqual(card[1], ['#FFAB70', '#FFAB70', 'rgba(255,171,112,0.000)'])
  assert.deepEqual(night[1], night[2])
  assert.equal(night[1].at(-1), 'rgba(255,255,255,0.000)')
  assert.equal(paintNativeSurface(ctx, 0, 48, {}, false, ''), false)
  assert.equal(paintNativeSurface(ctx, 328, 48, {card: true}, false, ''), false)
})

test('touch growth follows the reference spring at every frame for both icons and actions', () => {
  for (const width of [44, 145, 320, 540]) {
    const lens = glassButtonMotion(), reference = { x: 1, v: 0 }
    lens.down(width, 44, width / 2, 22, true)
    assert.equal(glassGrowth(width, true), 1 + Math.min(.08, 12 / width))
    for (let i = 0; i < 150; i++) {
      if (i === 27) lens.release()
      stepSpring(reference, i < 27 ? glassGrowth(width, true) : 1, PRESS.omega, PRESS.zeta, 1/60)
      const frame = lens.step(1/60)
      assert.equal(frame.sx, reference.x)
      assert.equal(frame.sy, reference.x)
      if (i === 149) assert.equal(frame.moving, false)
    }
  }
})

test('small buttons follow the finger, large buttons only pull past the edge and a cancelled pull settles', () => {
  for (const width of [44, 320]) {
    const lens = glassButtonMotion()
    lens.down(width, 44, 10, 22, true)
    lens.move(31, 22)
    assert.equal(lens.step(.03).x > 0, width === 44)
    lens.move(width + 122, 22)
    const frame = lens.step(.04)
    assert.ok(frame.x > 0 && frame.x < 11 && frame.sx > frame.sy)
    lens.release(true)
    for (let i = 0; i < 180; i++) lens.step(1/60)
    assert.deepEqual(lens.step(.016), { x: 0, y: 0, sx: 1, sy: 1, light: 0, moving: false })
  }
})

test('a tap lights even when pull is off and a second press can interrupt release', () => {
  const lens = glassButtonMotion()
  lens.down(48, 48, 12, 14, false)
  lens.move(60, 24)
  const tapped = lens.step(.016)
  assert.equal(tapped.x, 0)
  lens.release()
  assert.ok(lens.step(.05).light > tapped.light)
  lens.down(48, 48, 24, 24, true)
  assert.ok(lens.step(.05).sx > 1)
})
