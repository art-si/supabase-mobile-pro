import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { computed, ref } from 'vue'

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
const { actionPaper, paintNativeSurface, paintPressLight } = load('native-glass-surface')
const { paintRoundIcon } = load('native-glass-icon')
const { stepSpring, PRESS } = load('vendor/liquid-glass/controls/glass/physics')

test('cast shadow grows with the pressed bevel using H5 design units', () => {
  assert.equal(motion.pressShadow(48, 0), '0 4.40px 8.16px rgba(0,0,0,0.066)')
  assert.equal(motion.pressShadow(48, 1), '0 8.80px 13.60px rgba(0,0,0,0.120)')
  assert.equal(motion.pressShadow(44, .5), '0 6.05px 9.97px rgba(0,0,0,0.093)')
})

test('only the opted-in clear header icons replace the default border and hover with a lens', () => {
  const component = name => readFileSync(new URL('../../packages/mobile-core/src/components/' + name + '.vue', import.meta.url), 'utf8')
  const header = component('MobileTopBar')
  const buttons = header.match(/<MobileAction\b[^>]+>/g)
  assert.equal(buttons.length, 2)
  for (const button of buttons) {
    assert.match(button, /variant="icon" glass-material="clear" native-round-icon/)
    assert.match(button, /native-hover-class="top-bar__icon--pressed"/)
    assert.doesNotMatch(button, /\shover-class=/)
  }
  const action = component('MobileAction')
  const read = Function('props', 'lens', 'palette', 'pressStyle', 'computed', 'pressShadow',
    action.slice(action.indexOf('const neutralClear ='), action.indexOf('const singleRowCard =')) +
    '\nreturn { roundIcon, actionStyle }')
  const enabled = ref(true), press = ref()
  const palette = ref({ '--mobile-header-accessory-size': '44px', '--mobile-workspace-canvas': '#eaedf1' })
  const make = props => read({ nativeRoundIcon:true, variant:'icon', glassMaterial:'clear', ...props },
    enabled, palette, press, computed, motion.pressShadow)
  const headerIcon = make()
  const rest = headerIcon.actionStyle.value
  assert.equal(rest.backgroundColor, '#eaedf1')
  assert.equal(rest.borderWidth, '0px')
  assert.equal(rest.boxShadow, motion.pressShadow(44, 0))
  press.value = { transform:'scale(1.08)', boxShadow: motion.pressShadow(44, 1) }
  assert.deepEqual(headerIcon.actionStyle.value, { ...rest, ...press.value })
  for (const change of [{nativeRoundIcon:false}, {variant:'link'}, {tone:'primary'}, {glassMaterial:'tinted'}, {glassTint:0}, {block:true}]) {
    const icon = make(change)
    assert.equal(icon.roundIcon.value, false)
    assert.deepEqual(icon.actionStyle.value, press.value)
  }
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.equal(headerIcon.roundIcon.value, false)
  palette.value['--mobile-glass-track'] = '#c6c5c9'
  enabled.value = false
  assert.equal(headerIcon.roundIcon.value, false)
  assert.match(action, /<MobileGlassRim[^>]*:round-icon="roundIcon"/)
})

test('one circular bevel keeps its logical size and lights the actual contact across densities', () => {
  function draw(density, press, paper) {
    const layers = [], arcs = []
    let fills = 0
    function gradient(...points) {
      const stops = []
      layers.push({ points, stops })
      return { addColorStop(offset, color) {
        assert.ok(offset >= (stops.at(-1)?.offset ?? 0) && offset <= 1)
        stops.push({ offset, color })
      } }
    }
    const ctx = {
      canvas: { width: 44*density, height: 44*density },
      save() {}, restore() {}, clip() {}, beginPath() {}, clearRect() {}, stroke() {}, fillRect() { fills++ },
      scale(x, y) { assert.deepEqual([x, y], [density, density]) },
      arc(x, y, r) { assert.deepEqual([x, y], [22, 22]); arcs.push(r) },
      createLinearGradient: gradient, createRadialGradient: gradient
    }
    assert.equal(paintRoundIcon(ctx, 44, 44, press, paper), true)
    assert.ok(fills <= 5, 'vector press and fallback must keep constant bridge work')
    return { layers, arcs, line: ctx.lineWidth }
  }
  const rest = draw(1)
  assert.deepEqual(draw(2.625), rest)
  assert.equal(rest.arcs[0], 22)
  assert.ok(rest.arcs[1] + rest.line/2 < 22)
  const lens = glassButtonMotion()
  lens.down(44, 44, 34, 13, true)
  lens.step(.04)
  const contact = lens.lighting(false), active = draw(3, contact, '#f2f3f7')
  assert.deepEqual(active.layers.at(-1).points.slice(0, 2), [contact.x, contact.y])
  assert.notDeepEqual(active.layers[1], rest.layers[1])
  lens.release()
  lens.step(.016)
  draw(3, lens.lighting(false), '#f2f3f7')
  assert.deepEqual(draw(3, undefined, 'var(--surface)'), rest)
  assert.deepEqual(draw(3), rest)
})

test('resting circular glass preserves the logical light, coverage and paper on each native backing size', () => {
  function render(width, height, paper, side = 44) {
    const image = new Uint8ClampedArray(width * height * 4)
    const colors = new Set()
    let fills = 0, color
    const ctx = {
      canvas: { width, height },
      save() {}, restore() {}, clearRect() { image.fill(0) },
      getImageData() { assert.fail('native pixels must stay private') },
      putImageData() { assert.fail('Android can drop native image writes') },
      set fillStyle(value) {
        assert.ok(!colors.has(value))
        colors.add(value)
        color = value.slice(5, -1).split(',').map(Number)
        color[3] = Math.round(color[3] * 255)
      },
      fillRect(x, y, w, h) {
        fills++
        assert.ok([x, y, w, h].every(Number.isInteger))
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height)
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
          const p = (j * width + i) * 4
          assert.equal(image[p + 3], 0)
          image.set(color, p)
        }
      }
    }
    assert.equal(paintRoundIcon(ctx, side, side, undefined, paper), true)
    assert.ok(fills < side * side && colors.size < fills / 2)
    const pixel = (x, y) => {
      const i = Math.floor((x + .5) * width / side), j = Math.floor((y + .5) * height / side)
      const p = 4 * (j * width + i)
      return Array.from(image.subarray(p, p + 4))
    }
    return Array.from({ length: side }, (_, y) => Array.from({ length: side }, (_, x) => pixel(x, y)))
  }
  const paper = '#f2f3f7'
  const reference = render(44, 44, paper)
  assert.deepEqual(reference[0][0], [0, 0, 0, 0])
  assert.deepEqual(reference[1][13], [184, 185, 194, 122])
  assert.deepEqual(reference[16][2], [233, 234, 244, 255])
  assert.deepEqual(reference[16][6], [196, 197, 207, 255])
  assert.deepEqual(reference[16][16], [216, 217, 228, 255])
  assert.deepEqual(reference[16][40], [255, 255, 255, 255])
  assert.deepEqual(render(116, 115, paper), reference)
  assert.deepEqual(render(154, 154, paper), reference)
  assert.notDeepEqual(render(44, 44, '#e9f0ff')[16][16], reference[16][16])
  assert.deepEqual(render(144, 144, paper, 48), render(48, 48, paper, 48))
  assert.deepEqual(render(44, 44, paper), reference)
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

test('clear glass finds the painted ancestor outside its own rim, ignoring transparent wrappers', () => {
  const layer = (value, parentElement) => ({
    parentElement, style: { getPropertyValue: name => name === 'background-color' && value }
  })
  const canvas = ancestor => layer('transparent', layer('#123456', layer('#ffffff', ancestor)))
  const page = layer('#f2f3f7', null)
  assert.equal(actionPaper(canvas(layer('rgba(0, 0, 0, 0)', layer('transparent', page)))), '#f2f3f7')
  assert.equal(actionPaper(canvas(layer('rgba(255, 255, 255, 0.85)', page))), 'rgb(255,255,255)')
  assert.equal(actionPaper(canvas(layer('#21233300', page))), '#f2f3f7')
  assert.equal(actionPaper(canvas({ get style() { throw Error('unmounted') } })), undefined)
  assert.equal(actionPaper(null), undefined)
})

test('light action material follows the GlassLayer attenuation and keeps press light over the same pigment', () => {
  function paint(height, tinted, press) {
    const passes = [], arcs = []
    function gradient() {
      const stops = []
      passes.push(stops)
      return { addColorStop(t, value) {
        assert.ok(t >= (stops.at(-1)?.[0] ?? 0) && t <= 1)
        assert.match(value, /^rgba\(\d+,\d+,\d+,[01]\.\d{3}\)$/)
        stops.push([t, ...value.slice(5, -1).split(',').map(Number)])
      } }
    }
    const ctx = {
      canvas: { width: 960, height: height * 3 }, scale() {}, save() {}, restore() {},
      clearRect() {}, fillRect() {}, createLinearGradient: gradient, createRadialGradient: gradient,
      beginPath() {}, stroke() {},
      arc(x, y, r, start, end) {
        assert.ok(r > 0 && r < height / 2)
        assert.equal(y, height / 2)
        assert.equal(end - start, Math.PI)
        arcs.push(x)
      }
    }
    assert.equal(paintNativeSurface(ctx, 320, height,
      { action: true, tinted, frost: !tinted }, false, '#0F6B5B', press), true)
    const count = tinted ? 3 : 2
    assert.deepEqual(arcs, [...Array(count).fill(height / 2), ...Array(count).fill(320 - height / 2)])
    assert.equal(ctx.globalAlpha, 1)
    return passes
  }
  for (const height of [36, 48, 64, 96]) for (const tinted of [true, false]) {
    const rest = paint(height, tinted)
    const bands = rest.slice(0, -4)
    for (const [index, band] of bands.entries()) {
      assert.equal(band.length, 5)
      if (index) assert.deepEqual(band[0].slice(1), bands[index - 1].at(-1).slice(1))
    }
    const body = bands.flatMap((band, index) => band.map(([t, ...rgba]) => [(index + t) / bands.length, ...rgba]))
    const middle = body.find(([t]) => t === .5)
    const top = (1 - (.05 / .8) ** 2 * (3 - 2 * .05 / .8)) * .18 + .02
    const dim = 1 - (1 - top * (tinted ? .8 : 1)) ** (1 / 2.2)
    assert.ok(Math.abs(middle[4] - dim) < .001)
    assert.equal(middle[1], 0)
    assert.equal(middle[2], 0)
    assert.ok(middle[3] > 0)
    assert.ok(body[0][4] > middle[4])
    assert.ok(body.find(([t]) => t >= .75)[4] < middle[4])
    for (const recess of [rest.at(-4), rest.at(-2)]) assert.equal(recess.at(-1)[4], 0)
    for (const line of [rest.at(-3), rest.at(-1)]) {
      assert.equal(line[0][4], 0)
      assert.ok(line[4][4] > 0, 'the lower edge must continue around the end')
      if (tinted) assert.ok(line[2][4] > line[1][4] && line[2][4] > line[3][4])
      else assert.deepEqual(line[4].slice(1), [255, 255, 255, 1])
    }
    if (tinted) assert.ok(rest.at(-1)[2][4] > rest.at(-3)[2][4])
    else assert.deepEqual(rest.at(-1)[2].slice(1), [255, 255, 255, 1])
    const held = paint(height, tinted, { lift: .7, amount: .1, shine: .1, x: 50, y: 20, reach: 85, span: 120 })
    assert.notDeepEqual(held[0], rest[0])
    assert.equal(held.length, rest.length + 1)
    assert.deepEqual(paint(height, tinted), rest)
  }
})

test('clear actions add the lower rim to the paper on two logical rows at every backing density', () => {
  function render(height, physical, paper, tint) {
    const strips = [], strokes = []
    function gradient() {
      const stops = []
      return { stops, addColorStop(offset, value) { stops.push(value) } }
    }
    const ctx = {
      canvas: { width: 320 * physical / height, height: physical },
      clearRect() {}, scale() {}, save() {}, restore() {}, beginPath() {},
      createLinearGradient: gradient, createRadialGradient: gradient,
      fillRect(x, y, w, h) {
        if (typeof this.fillStyle !== 'string' || !x) return
        assert.equal(x, height / 2)
        assert.equal(w, 320 - height)
        const start = Math.round(physical * y / height), end = Math.round(physical * (y + h) / height)
        assert.ok(end > start)
        assert.equal(end, strips.at(-1)?.start ?? physical)
        strips.push({ start, end, value: this.fillStyle })
      },
      arc(x, y, radius) { this.radius = radius },
      stroke() { strokes.push({ radius: this.radius, width: this.lineWidth, alpha: this.globalAlpha, stops: this.strokeStyle.stops }) }
    }
    assert.equal(paintNativeSurface(ctx, 320, height,
      { action: true, tinted: !!tint, frost: !tint }, false, tint || '', undefined, paper), true)
    return { strips, strokes }
  }
  for (const [height, physical] of [[44, 44], [44, 115], [44, 116], [48, 126], [48, 168], [64, 224]]) {
    for (const paper of ['#ffffff', '#f2f3f7', 'rgb(242,243,247)']) {
      const { strips, strokes } = render(height, physical, paper)
      assert.equal(strips.length, 4)
      const white = strips.filter(s => s.value === 'rgba(255,255,255,1.000)')
      assert.deepEqual(white, strips.slice(1, 3))
      assert.equal(white[0].end, Math.round((height - 1) * physical / height))
      assert.equal(white[1].start, Math.round((height - 3) * physical / height))
      const [shoulder, centre] = strokes.slice(-2)
      assert.equal(centre.radius, shoulder.radius)
      assert.equal(centre.width * 2, shoulder.width)
      assert.ok(centre.alpha > shoulder.alpha)
      assert.equal(centre.stops.at(-1), white[0].value)
    }
  }
  const cool = render(48, 126, undefined, '#0f6b5b')
  const warm = render(48, 126, undefined, '#c14b13')
  assert.notDeepEqual(cool.strips, warm.strips)
  assert.notDeepEqual(cool.strokes, warm.strokes)
  for (const { strips, strokes } of [cool, warm]) {
    assert.ok(strips.every(s => !s.value.endsWith(',1.000)')))
    const shoulder = strokes.at(-2), centre = strokes.at(-1)
    assert.equal(centre.radius, 24 - 1.8 * 1.1)
    assert.equal(shoulder.width, 2 * 1.6 * 1.1)
    assert.ok(centre.stops[2] !== 'rgba(255,255,255,1.000)')
  }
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
