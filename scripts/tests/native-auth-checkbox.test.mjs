import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coreSource } from '../mobile-core-source.mjs'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

const read = name => coreSource(name + '.ts')
function load(name) {
  const script = glassScript(read(name), 'APP_HARMONY')
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}

const { paintCheck, trackLight, trackTokens } = load('native-glass-tracks')
const auth = { '--mobile-auth-workspace-material': '1' }
const accent = '#5145bf'
const density = 3.5
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

function draw(progress, press, palette = auth, square = false) {
  const rings = [], stack = [], shades = []
  const ctx = {
    canvas: { width: 139, height: 200 }, globalAlpha: 1,
    clearRect() {}, beginPath() {}, closePath() {}, clip() {}, moveTo() {}, lineTo() {},
    save() { stack.push(this.globalAlpha) },
    restore() { this.globalAlpha = stack.pop() },
    arc(x, y, radius) { this.radius = radius },
    stroke() {
      if (this.strokeStyle === accent || this.strokeStyle === trackTokens(false).well) {
        rings.push({ color: this.strokeStyle, alpha: this.globalAlpha, outer: this.radius + this.lineWidth / 2 })
      }
    },
    createLinearGradient() { return { addColorStop() {} } },
    createRadialGradient(x, y, r, cx, cy, outer) {
      const stops = new Map()
      return { outer, stops, addColorStop(t, color) { stops.set(t, color) } }
    },
    fill() { if (this.fillStyle.stops) shades.push(this.fillStyle) }
  }
  assert.ok(paintCheck(ctx, .22, progress, press, square, accent, palette, trackLight()))
  assert.equal(stack.length, 0)
  return { rings, shades }
}

test('the light Harmony login well and selected pigment reach the same moving rim', () => {
  for (const press of [0, .5, 1]) for (const progress of [0, .5, 1]) {
    const { rings, shades } = draw(progress, press)
    assert.equal(rings.length, progress === .5 ? 2 : 1)
    if (progress < 1) assert.equal(rings[0].color, trackTokens(false).well)
    if (progress > 0) {
      assert.equal(rings.at(-1).color, accent)
      assert.equal(rings.at(-1).alpha, progress)
    }
    assert.equal(shades.length, 1)
    for (const { outer } of [...rings, ...shades]) near(2 * outer / density, 26.4 + 4.752 * press)
    const { stops } = shades[0]
    if (progress === 0) assert.equal(stops.get(0), 'rgba(0,0,0,0.065)')
    if (progress === 1) assert.equal(stops.get(0), 'rgba(0,0,0,0.000)')
    assert.notEqual(stops.get(.8), stops.get(0))
  }
})

test('no login shading leaks to dark mode, squares, other pages or other platforms', () => {
  for (const progress of [0, 1]) {
    for (const { rings, shades } of [draw(progress, 0, {}), draw(progress, 0, { ...auth, '--mobile-glass-track': '#34353b' }), draw(progress, 0, auth, true)]) {
      assert.equal(shades.length, 0)
      assert.ok(rings.every(ring => ring.color === accent))
    }
  }
  for (const platform of ['H5', 'APP_ANDROID']) {
    assert.doesNotMatch(glassScript(read('native-glass-tracks'), platform), /--mobile-auth-workspace-material/)
  }
})
