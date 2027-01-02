import { coreSource } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const { outputText } = ts.transpileModule(coreSource('map.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})
const api = {}
runInNewContext(outputText, { exports: api })

function surface() {
  const events = new Map(), changes = [], drops = []
  let capture
  const pin = {
    style: {},
    addEventListener: (name, fn) => events.set(name, fn),
    setPointerCapture: id => { capture = id },
    hasPointerCapture: id => capture === id,
    releasePointerCapture: () => { capture = undefined }
  }
  const map = {
    lngLatToContainer: () => ({ getX: () => 170, getY: () => 330.5 }),
    containerToLngLat: pixel => ({ getLng: () => pixel.x / 10, getLat: () => pixel.y / 20 })
  }
  const sdk = { Pixel: class { constructor(x, y) { this.x = x; this.y = y } } }
  const cancel = api.bindMapPinDrag(pin, map, sdk, [17, 16.525], active => changes.push(active),
    point => drops.push(point && Array.from(point)))
  const fire = (name, clientX, clientY, pointerId = 1) => events.get(name)({
    button: 0, isPrimary: true, pointerId, clientX, clientY, stopPropagation() {}, preventDefault() {}
  })
  return { changes, drops, fire, cancel, pin, map }
}

test('the map tip keeps its grab offset when converting the final displacement', () => {
  const { fire, changes, drops, pin } = surface()
  fire('pointerdown', 164, 308)
  fire('pointermove', 192, 340)
  assert.equal(pin.style.transform, 'translate3d(28px,32px,0)')
  fire('pointerup', 233, 409)
  assert.deepEqual(drops, [[23.9, 21.575]])
  assert.deepEqual(changes, [true, false])
  assert.equal(pin.style.transform, '')
  assert.equal(pin.hasPointerCapture(1), false)
})

test('a tap, unrelated finger or interrupted map drag cannot update a location', () => {
  for (const finish of ['pointercancel', 'lostpointercapture', 'hide']) {
    const { fire, changes, drops, cancel, pin } = surface()
    fire('pointerdown', 122, 311)
    fire('pointerup', 123, 311)
    fire('pointerdown', 140, 280)
    fire('pointerup', 152, 295, 2)
    assert.deepEqual(changes, [])
    fire('pointermove', 173, 302)
    if (finish === 'hide') cancel()
    else fire(finish, 173, 302)
    fire('pointerup', 173, 302)
    assert.deepEqual(drops, [])
    assert.deepEqual(changes, [true, false])
    assert.equal(pin.style.transform, '')
  }
})

test('a projection detached during release ends the drag without inventing coordinates', () => {
  const { fire, map, changes, drops } = surface()
  map.containerToLngLat = () => { throw new Error('detached') }
  fire('pointerdown', 104, 270)
  fire('pointerup', 106, 287)
  assert.deepEqual(drops, [undefined])
  assert.deepEqual(changes, [true, false])
})
