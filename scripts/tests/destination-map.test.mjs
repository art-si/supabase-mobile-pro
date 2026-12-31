import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pointMapFrame, project } from '../../packages/mobile-core/src/utils/map/map-tiles.ts'

const destinationTiles = (longitude, latitude, width, height) =>
  pointMapFrame([{ longitude, latitude }], width, height).tiles

test('the destination stays under the centre dot without a second GCJ-02 conversion', () => {
  const { x, y } = project(0, 0, 15)
  assert.deepEqual([x, y], [4194304, 4194304])
  for (const [lon, lat] of [[114.18, 30.61], [120.47, 30.31]]) {
    for (const width of [320, 393, 428, 768]) {
      const tiles = destinationTiles(lon, lat, width, 184)
      const expected = project(lon, lat, 15)
      let area = 0
      const ids = new Set()
      for (const { id, style, url } of tiles) {
        const { searchParams, protocol, hostname } = new URL(url)
        assert.equal(protocol, 'https:')
        assert.match(hostname, /^webrd0[1-4]\.is\.autonavi\.com$/)
        const left = parseInt(style.left, 10)
        const top = parseInt(style.top, 10)
        assert.ok(Math.abs(expected.x - Number(searchParams.get('x')) * 256 + left - width / 2) <= 0.5)
        assert.ok(Math.abs(expected.y - Number(searchParams.get('y')) * 256 + top - 92) <= 0.5)
        const w = Math.min(width, left + 256) - Math.max(0, left)
        const h = Math.min(184, top + 256) - Math.max(0, top)
        assert.ok(w > 0 && h > 0)
        area += w * h
        ids.add(id)
      }
      assert.equal(ids.size, tiles.length)
      assert.equal(area, width * 184)
    }
  }
})

test('invalid points produce no requests and the date line wraps at the edge of the world', () => {
  for (const [lon, lat] of [[0, NaN], [181, 30], [114, 90], [Infinity, 30]]) {
    assert.deepEqual(destinationTiles(lon, lat, 393, 184), [])
  }
  const columns = destinationTiles(180, 0, 393, 184).map(tile => new URL(tile.url).searchParams.get('x'))
  assert.deepEqual([...new Set(columns)], ['32767', '0'])
})

test('multiple stops fit inside the clipped card and retain their original order', () => {
  const points = [{ longitude: 114.18, latitude: 30.61 }, { longitude: 120.47, latitude: 30.31 }]
  const { markers, tiles } = pointMapFrame(points, 320, 184)
  assert.equal(tiles.length > 0, true)
  assert.deepEqual(markers.map(m => m.id), ['1', '2'])
  const [start, end] = markers.map(m => parseInt(m.style.left, 10))
  assert.ok(start > 40 && start < end && end < 320 - 40 - 22)
  assert.deepEqual(pointMapFrame([], 393, 184), { markers: [], tiles: [] })
})
