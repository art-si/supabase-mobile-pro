import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { staticMapSelection } from '../../packages/mobile-core/src/utils/map/amap/amap-static-point.ts'

const center = { latitude: 30.5, longitude: 114.3 }
const frame = { left: 24, top: 370, width: 320, height: 210 }
const at = (x, y, box = frame) => staticMapSelection(center, box, { clientX: x, clientY: y })

test('AMap frame contract remains in sync with the server at zoom 16, scale 1', () => {
  const server = readFileSync(new URL('../../packages/mobile-server/amap-static.ts', import.meta.url), 'utf8')
  assert.match(server, /zoom: '16', size: '640\*420', scale: '1'/)
  const hit = at(184, 475)
  assert.equal(hit.x, 160)
  assert.equal(hit.y, 105)
  assert.ok(Math.abs(hit.point.latitude - center.latitude) < 1e-10)
  assert.equal(hit.point.longitude, center.longitude)
})

test('the same point is selected across pixel ratios, offsets and letterboxed frames', () => {
  const point = at(248, 443).point
  assert.equal(point.longitude, center.longitude + 128 * 360 / 16777216)
  assert.ok(point.latitude > center.latitude && point.latitude - center.latitude < .0014)
  assert.deepEqual(point, at(448, 146, { left: 0, top: 0, width: 640, height: 420 }).point)
  assert.deepEqual(point, at(224, 169, { left: 0, top: 0, width: 320, height: 402 }).point)
  assert.ok(at(165, 500).point.latitude < center.latitude)
  assert.ok(at(165, 500).point.longitude < center.longitude)
})

test('off-image releases, invalid sizes and incomplete touches do not pick a point', () => {
  for (const hit of [at(23, 475), at(186, 581), at(184, NaN), at(184, 475, { ...frame, width: 0 }),
    at(150, 10, { left: 0, top: 0, width: 320, height: 402 })]) assert.equal(hit, undefined)
})
