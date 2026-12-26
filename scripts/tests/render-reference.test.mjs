import assert from 'node:assert/strict'
import { test } from 'node:test'
import { physicalBounds, physicalGrid, physicalTable } from '../render-reference.mjs'
import { injectedPoints, motionPath } from '../render-motion.mjs'

test('the physical replay uses the same integer command points even if H5 rounded its CSS width differently', () => {
  const target = { scale: 2.625, top: 136, end: 2337 }
  const path = motionPath({ x: 17.5, y: 774.875, width: 101.5, height: 54 })
  const points = injectedPoints(path, target)
  assert.deepEqual(points.start, { x: 179, y: 2241 })
  for (const [key, point] of Object.entries(points)) {
    assert.ok(Math.abs(point.x - path[key].x * target.scale) <= .5)
    assert.ok(Math.abs(point.y - target.top - path[key].y * target.scale) <= .5)
  }
  assert.throws(() => injectedPoints({ start: { x: 8, y: 840 } }, target))
})

test('fractional DPR keeps the whole native body without expanding the screenshot or resampling', () => {
  for (const [w, h, dpr, width, height] of [[1080, 2201, 2.625, 412, 839], [1280, 2598, 3.5, 366, 743]]) {
    const grid = physicalGrid(w, h, dpr)
    assert.deepEqual(grid.viewport, { width, height })
    assert.equal(grid.clip.scale, 1)
    assert.equal(grid.clip.width * dpr, w)
    assert.equal(grid.clip.height * dpr, h)
    assert.deepEqual(physicalBounds({ x: 0, y: 0, width, height }, grid), { x: 0, y: 0, w, h })
    const lens = physicalBounds({ x: width - 80.5, y: height - 52.25, width: 81, height: 58 }, grid)
    assert.equal(lens.x + lens.w, w)
    assert.equal(lens.y + lens.h, h)
    assert.throws(() => physicalBounds({ x: width, y: 0, width, height }, grid))
  }
  assert.throws(() => physicalGrid(1080, 2201.5, 1))
  assert.throws(() => physicalGrid(1080, 2201, NaN))
})

test('direct comparison links each H5 replay to the original simulator PNG', () => {
  const stats = { page: { changed: 88, pixels: 400 }, lens: { changed: 17 }, glass: { changed: 39 } }
  const html = physicalTable({ results: [{ name: 'android-motion-drag', stats, referenceDelta: { changed: 31, pixels: 100 } }],
    coverage: { expected: 18, exact: 0 }, errors: ['missing'] })
  assert.match(html, /0 \/ 18/)
  assert.match(html, /88 \/ 400/)
  assert.match(html, /31 \/ 100/)
  assert.match(html, /不从验收结果中扣除任何像素/)
  assert.match(html, /physical\/android-motion-drag-h5.png/)
  assert.match(html, /href="android-motion-drag-native.png"/)
})
