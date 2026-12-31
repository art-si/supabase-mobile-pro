// Run in a consumer with a square SVG mark. The system masks launcher layers,
// but Harmony displays the start window asset exactly as supplied.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const media = 'harmony-configs/AppScope/resources/base/media'
const svg = readFileSync('src/static/favicon.svg', 'utf8')
const layers = JSON.parse(readFileSync(join(media, 'layered_image.json'), 'utf8'))['layered-image']
const output = { start: 'startIcon' }
for (const part of ['background', 'foreground']) {
  assert.match(layers[part], /^\$media:[a-zA-Z][a-zA-Z0-9_]*$/)
  output[part] = layers[part].slice(7)
}
assert.equal(new Set(Object.values(output)).size, 3)
const checkOnly = process.argv.includes('--check')
const replace = !checkOnly && process.argv.includes('--write')
const artwork = Object.fromEntries(Object.entries(output).map(([part, name]) => {
  const path = join(media, name + '.png')
  return [part, !replace && (checkOnly || existsSync(path)) ? readFileSync(path, 'base64') : null]
}))
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', timeout: 300000, args: ['--disable-gpu'] })
try {
  const page = await browser.newPage()
  const images = await page.evaluate(async ({ source, artwork }) => {
    const images = {}
    for (const part of ['background', 'foreground', 'start']) {
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
      const root = doc.documentElement
      const box = root.viewBox.baseVal
      const bg = root.querySelector(':scope > rect')
      if (!bg || !box.width || box.width !== box.height) throw Error('Expected a square mark with a background rect')
      if (part === 'foreground') bg.remove()
      if (part === 'background') {
        for (const el of [...root.children]) if (el !== bg && el.localName !== 'defs') el.remove()
      }
      const size = part === 'start' ? 256 : 1024
      root.setAttribute('width', String(size))
      root.setAttribute('height', String(size))
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(root))
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      if (part === 'start') {
        ctx.save()
        ctx.roundRect(0, 0, size, size, size * 12 / 64)
        ctx.clip()
      }
      ctx.drawImage(image, 0, 0, size, size)
      if (part === 'start') ctx.restore()
      // Compare decoded pixels instead of PNG bytes. Rasterizers can use
      // different compression and antialiasing for the same source mark.
      if (artwork[part]) {
        const reference = ctx.getImageData(0, 0, size, size).data
        const stored = new Image()
        stored.src = 'data:image/png;base64,' + artwork[part]
        await stored.decode()
        if (stored.width !== size || stored.height !== size) throw Error('Wrong size for ' + part)
        ctx.clearRect(0, 0, size, size)
        ctx.drawImage(stored, 0, 0)
        const rendered = ctx.getImageData(0, 0, size, size).data
        let error = 0
        for (let i = 0; i < reference.length; i++) error += Math.abs(reference[i] - rendered[i])
        if (error / reference.length > 1.5) throw Error('Stale ' + part + ' artwork. Re-run with --write.')
      }
      const pixels = ctx.getImageData(0, 0, size, size).data
      const alpha = (x, y) => pixels[(size * y + x) * 4 + 3]
      for (const edge of [0, size - 1]) {
        for (const y of [0, size - 1]) {
          if (alpha(edge, y) !== (part === 'background' ? 255 : 0)) throw Error('Incorrect corner mask')
        }
        if (part === 'start' && (alpha(edge, size / 2) !== 255 || alpha(size / 2, edge) !== 255)) {
          throw Error('Unexpected launch padding')
        }
      }
      if (part === 'foreground' && !pixels.some((value, i) => i % 4 === 3 && value)) throw Error('Empty foreground')
      if (!artwork[part]) images[part] = canvas.toDataURL('image/png').split(',')[1]
    }
    return images
  }, { source: svg, artwork })
  for (const part of ['background', 'foreground', 'start']) {
    const name = output[part]
    const target = join(media, name + '.png')
    if (images[part]) writeFileSync(target, Buffer.from(images[part], 'base64'), { flag: replace ? 'w' : 'wx' })
    console.log(images[part] ? 'Generated' : 'Verified', target)
  }
} finally {
  await browser.close()
}
