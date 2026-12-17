// Run from a QA directory containing miniprogram-automator. The caller opens
// a long page with overlays dismissed in its own DevTools automation project.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const [port, last, bar, output] = process.argv.slice(2)
if (!/^\d+$/.test(port) || !last || !bar || !output) {
  throw Error('Usage: weixin-page-scroll.mjs <port> "<last row>" "<fixed bar>" <screenshot directory>')
}
const require = createRequire(resolve('package.json'))
const automator = require('miniprogram-automator')
const client = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + port })
try {
  const page = await client.currentPage()
  const { windowWidth, windowHeight } = await client.evaluate(() => wx.getWindowInfo())
  await mkdir(output, { recursive: true })
  // Each space crosses one component boundary. @-1 selects the last match.
  async function rect(path) {
    let element = page
    for (const part of path.trim().split(/\s+/)) {
      const [selector, index] = part.split('@')
      element = index === undefined ? await element.$(selector) : (await element.$$(selector)).at(Number(index))
      assert.ok(element, 'Missing ' + part + ' in ' + path)
    }
    const { top, left } = await element.offset()
    const { width, height } = await element.size()
    assert.ok(width > 0 && height > 0 && left >= -1 && left + width <= windowWidth + 1, 'Invalid width or hidden ' + path)
    return { top, bottom: top + height }
  }
  async function measure(label, scrollTop) {
    await client.callWxMethod('pageScrollTo', { scrollTop, duration: 0 })
    await wait(550)
    const item = await rect(last)
    const dock = await rect(bar)
    await client.screenshot({ path: resolve(output, label + '.png') })
    const result = { item, dock, gap: dock.top - item.bottom }
    console.log(page.path, label, JSON.stringify(result))
    assert.ok(dock.top >= 0 && dock.bottom <= windowHeight + 1, 'Bar outside the viewport')
    return result
  }
  // DevTools can report scrollTop=0 and a successful API call even for
  // different visible positions. Compare the rendered row against the dock.
  const start = await measure('start', 0)
  const end = await measure('end', 1000000)
  const back = await measure('return', 0)
  assert.ok(start.gap < 0, 'Use a long enough list or a shorter viewport')
  assert.ok(end.gap > start.gap + 1, 'Page did not move')
  assert.ok(end.item.top >= 0 && end.gap >= 8, 'Last item clipped or covered by the bar')
  assert.ok([end, back].every(r => Math.abs(r.dock.top - start.dock.top) <= 1), 'Bar drifted')
  assert.ok(Math.abs(back.item.top - start.item.top) <= 1, 'Top position not restored')
} finally {
  client.disconnect()
}
