// From Pro, run via the offline pair server (ports may be overridden there):
// node artifacts/glass-405/serve.mjs audit-glass-badge-motion [light|dark] [glass-badge-inline ...]
// React 2107a389: glass-badge.tsx, glass-card-basic.tsx, glass-layer.tsx.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const labels = {
  'glass-badge-basic': ['New'],
  'glass-badge-colors': ['Beta', 'Live', 'Pro'],
  'glass-badge-palette': ['Open', 'Sale', 'Soon', 'Beta', 'Pro', 'New'],
  'glass-badge-product': ['Sale'],
  'glass-badge-dock': ['New'],
  'glass-badge-tint': ['Sold out'],
  'glass-badge-inline': ['Popular'],
  'glass-card-basic': [],
}
// Check the context around each moving badge as well as its painted word.
const captions = {
  'glass-badge-basic': ['Sliders, switches and checkboxes, now in liquid glass.'],
  'glass-badge-colors': ['Notes', 'Radio', 'Studio'],
  'glass-badge-palette': ['bg-emerald-600', 'bg-rose-600', 'bg-amber-400', 'bg-sky-500', 'bg-violet-600', 'bg-neutral-900'],
  'glass-badge-product': ['Night Drive LP', '$26', '$18'],
  'glass-badge-tint': ['Colour Fields', 'Tonight, 21:00 · Hall B'],
  'glass-badge-inline': [
    'Starter', 'One project, community support', '$0',
    'Team', 'Unlimited projects, shared library', '$24',
    'Scale', 'Audit log, SSO and priority support', '$96',
  ],
}
const args = process.argv.slice(2)
const themes = ['light', 'dark'].includes(args[0]) ? [args.shift()] : ['light', 'dark']
const demos = args.length ? args : Object.keys(labels)
for (const demo of demos) assert.ok(Object.hasOwn(labels, demo), 'Unknown demo ' + demo)
const origin = 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780)
const kit = 'http://127.0.0.1:' + (process.env.GLASS_KIT_PORT || 18774)
const timeout = Number(process.env.GLASS_TIMEOUT || 90000)
const output = join(process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls'), 'badge-motion')
mkdirSync(output, { recursive: true })

// Observe the actual pre-refraction text and pigment, after the engine has
// stepped. Neither the app nor React has to expose a test-only phase variable.
// Frame timestamps come from the browser timeline, not time spent in Playwright.
function installProbe(words) {
  const samples = window.badgeSamples = Object.fromEntries(words.map(word => [word, []]))
  const proto = CanvasRenderingContext2D.prototype
  const { fillText, fillRect } = proto
  const pigment = new WeakMap()
  const latest = new WeakMap()
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const colors = new Map()
  function rgba(value) {
    if (!colors.has(value)) {
      swatch.clearRect(0, 0, 1, 1)
      swatch.fillStyle = value
      fillRect.call(swatch, 0, 0, 1, 1)
      colors.set(value, [...swatch.getImageData(0, 0, 1, 1).data])
    }
    return colors.get(value)
  }
  window.rgba = rgba
  // Reading pixels repeatedly from a live accelerated canvas can switch
  // its backing store. Take every sample through the same CPU surface.
  const reader = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  window.signature = canvas => {
    if (!canvas?.width || !canvas.height) throw Error('Canvas not mounted')
    if (reader.canvas.width !== canvas.width) reader.canvas.width = canvas.width
    if (reader.canvas.height !== canvas.height) reader.canvas.height = canvas.height
    reader.globalCompositeOperation = 'copy'
    reader.drawImage(canvas, 0, 0)
    const bytes = reader.getImageData(0, 0, canvas.width, canvas.height).data
    let hash = 0, painted = false
    for (let i = 0; i < bytes.length; i += 4) {
      if (bytes[i + 3]) painted = true
      hash = Math.imul(hash ^ (bytes[i] << 24 | bytes[i + 1] << 16 | bytes[i + 2] << 8 | bytes[i + 3]), 16777619)
    }
    if (!painted) throw Error('Blank canvas')
    return hash
  }
  if (!words.length) return
  proto.fillRect = function (x, y, w, h) {
    if (x === -6 && y === -8 && this.globalAlpha < 1) {
      pigment.set(this, { paint: rgba(this.fillStyle), tint: this.globalAlpha })
    } else if (w === 4 && h === 4 && latest.has(this)) {
      latest.get(this).dot = rgba(this.fillStyle)
    }
    return fillRect.apply(this, arguments)
  }
  proto.fillText = function (word, x, y) {
    const rows = samples[word]
    if (Array.isArray(rows) && y === 11.5 && this.textBaseline === 'middle') {
      const time = document.timeline.currentTime
      if (rows.at(-1)?.time !== time) {
        const period = this.measureText(word).width + 12
        const row = { time, x, y, align: this.textAlign, period, ink: rgba(this.fillStyle),
          phase: ((6 - x) / period % 1 + 1) % 1, ...pigment.get(this) }
        latest.set(this, row)
        rows.push(row)
        if (rows.length > 64) rows.shift()
      }
    }
    return fillText.apply(this, arguments)
  }
}

// Both shipped engines cap a frame step at 1/30s. Account for that cap even
// when a slow compositor can only present a few frames per second.
function checkSpeed(rows, speed, target, name) {
  const rates = []
  for (let i = 1; i < rows.length; i++) {
    const dt = Math.min((rows[i].time - rows[i - 1].time) / 1000, 1 / 30)
    assert.ok(dt > 0)
    const loops = (rows[i].phase - rows[i - 1].phase + 1) % 1
    rates.push({ dt, rate: loops / dt / speed })
  }
  assert.ok(rates.length >= 6, name + ' too few frames')
  const errors = rates.slice(1).map(({ rate, dt }, i) => {
    const previous = rates[i].rate
    return Math.abs(rate - (previous + (target - previous) * dt * 1.6))
  })
  // Allow a missed paint. A frozen neighbour, a wrong target or a constant
  // speed on entry also has to satisfy the independent rest and hover checks.
  assert.ok(errors.filter(error => error < .01).length >= errors.length - 1, name + ' ' + JSON.stringify(rates))
  return { first: rates[0].rate, last: rates.at(-1).rate, target, errors, rates }
}

async function sampleBadges(root, options) {
  return root.evaluate(async (scene, { names, local, still, focus, timeout, initial }) => {
    const hosts = [...scene.querySelectorAll(local ? '.glass-badge' : 'span[data-glass-host]')]
    const rect = el => {
      const r = el.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height]
    }
    const frame = () => new Promise(requestAnimationFrame)
    const ready = () => hosts.length === names.length && names.every((word, i) =>
      window.badgeSamples[word]?.length && hosts[i].hasAttribute(local ? 'data-glass-moving' : 'data-glass-ready'))
    const start = performance.now()
    while (!ready()) {
      if (performance.now() - start > timeout) throw Error('Badges never painted ' + names)
      await frame()
    }
    await frame()
    await frame()
    // Both renderers cache the backdrop for 500 ms. The first canvas may
    // precede the async background/image snapshot even on the React side.
    // Let that snapshot finish once, before measuring rest, never on hover.
    if (still && initial) {
      await Promise.allSettled([...scene.querySelectorAll('img')].map(image => image.decode()))
      await new Promise(resolve => setTimeout(resolve, 550))
      for (let i = 0; i < 4; i++) await frame()
    }
    const since = document.timeline.currentTime
    const hashes = hosts.map(() => new Set())
    const capture = () => hosts.forEach((el, i) => hashes[i].add(window.signature(el.querySelector(':scope > canvas'))))
    capture()
    for (let i = 0; i < (still ? 6 : 12); i++) {
      await frame()
      if (still || i === 3 || i === 11) capture()
    }
    return hosts.map((host, i) => {
      const parent = host.offsetParent
      const word = local ? host.getAttribute('aria-label') : host.querySelector('.sr-only')?.textContent
      const rows = window.badgeSamples[word] || []
      return { word, box: rect(host), parent: rect(parent), mouse: parent.matches(':hover'),
        pointer: getComputedStyle(host).pointerEvents, hashes: [...hashes[i]], focus,
        latest: rows.at(-1), frames: rows.filter(r => r.time > since) }
    })
  }, options)
}

function checkBadges(phase, rows, names, still, focus) {
  assert.deepEqual(rows.map(r => r.word), names)
  for (const [i, { word, box, mouse, latest, pointer, hashes, frames }] of rows.entries()) {
    const name = phase + ' ' + word
    const width = word === 'Popular' ? 72 : word === 'Sold out' ? 96 : 64
    assert.deepEqual(box.slice(2), [width, 22], name)
    assert.equal(pointer, 'none', name + ' decorative badge')
    assert.equal(mouse, i === focus, name + ' positioned parent hover')
    assert.ok(Math.abs(latest.tint - (word === 'Sold out' ? .35 : .82)) < .001, name + ' tint')
    assert.ok(latest.paint && latest.ink)
    if (still) {
      assert.equal(hashes.length, 1, name + ' moved under reduced motion')
      for (const paint of [latest, ...frames]) {
        assert.deepEqual([paint.align, paint.x, paint.y], ['center', width / 2, 11.5], name)
      }
    } else {
      assert.ok(hashes.length > 1, name + ' frozen output')
      assert.equal(latest.align, 'left', name)
      assert.ok(latest.dot, name + ' missing separator')
      const trace = rows[i].motion = checkSpeed(frames, word === 'Sold out' ? .25 : .4, i === focus ? 3.5 : 1, name)
      if (phase === 'rest') assert.ok(Math.abs(trace.last - 1) < .01, name + ' idle speed')
      if (i === focus) assert.ok(trace.last > 1.1, name + ' did not accelerate')
      delete rows[i].frames
    }
  }
}

async function dock(page, scene, box, badge) {
  const state = () => scene.evaluate(root => [...root.querySelectorAll('[aria-label="Dock"] [aria-label]')]
    .filter(el => el.matches('button,[role="button"]'))
    .map(el => ({ label: el.getAttribute('aria-label'), color: window.rgba(getComputedStyle(el).color),
      background: window.rgba(getComputedStyle(el).backgroundColor) })))
  const initial = await state()
  assert.deepEqual(initial.map(b => b.label), ['Home', 'Search', 'Library', 'Store'])
  assert.deepEqual(initial.map(b => b.background[3] > 0), [true, false, false, false])
  await scene.evaluate(root => {
    window.dockClicks = []
    root.addEventListener('click', e => window.dockClicks.push(e.target.closest('button,[role="button"]')?.getAttribute('aria-label')), true)
  })
  // Only the lower-left portion of the decorative badge overlaps the round
  // Store button. The rest deliberately extends beyond its hit target.
  const [x, y, , h] = badge.box
  await page.mouse.click(box.x + x + 9, box.y + y + h - 3)
  assert.deepEqual(await scene.evaluate(() => window.dockClicks), ['Store'])
  assert.deepEqual(await state(), initial)
  for (const { label } of initial) {
    await scene.getByRole('button', { name: label, exact: true }).tap()
    assert.deepEqual(await state(), initial, 'Static Dock changed after ' + label)
  }
  const clicks = await scene.evaluate(() => window.dockClicks)
  assert.deepEqual(clicks, ['Store', 'Home', 'Search', 'Library', 'Store'])
  return { initial, clicks }
}

async function badges(page, side, result) {
  const { demo, still } = result
  const { root, box, local, data } = side
  const names = labels[demo]
  const sample = async (name, focus = -1) => {
    const rows = data[name] = await sampleBadges(root, { names, local, still, focus, timeout, initial:name === 'rest' })
    checkBadges(name, rows, names, still, focus)
    return rows
  }
  await page.mouse.move(1, 1)
  const rest = await sample('rest')
  if (captions[demo]) {
    const text = data.caption = (await root.innerText()).replace(/\s+/g, ' ')
    let start = 0
    for (const caption of captions[demo]) {
      const at = text.indexOf(caption, start)
      assert.ok(at >= 0, demo + ' missing or out of order: ' + caption)
      start = at + caption.length
    }
  }
  for (const [i, item] of rest.entries()) {
    const [x, y, w, h] = item.parent
    await page.mouse.move(box.x + x + w / 2, box.y + y + h / 2)
    const hover = await sample('hover-' + item.word, i)
    assert.deepEqual(hover.map(r => r.box), rest.map(r => r.box), 'Badge moved on hover')
  }
  await page.mouse.move(1, 1)
  const leave = await sample('leave')
  assert.deepEqual(leave.map(r => r.box), rest.map(r => r.box), 'Badge moved after hover')
  if (demo === 'glass-badge-dock') data.dock = await dock(page, root, box, rest[0])
}

function near(a, b, tolerance = .5) {
  assert.ok(a?.length && a.length === b?.length && a.every((v, i) => Math.abs(v - b[i]) <= tolerance),
    JSON.stringify({ actual: a, expected: b, tolerance }))
}

function compareBadges(a, b, still) {
  for (const [i, ref] of a.rest.entries()) {
    const pro = b.rest[i]
    near(pro.box, ref.box)
    near(pro.parent, ref.parent)
    near(pro.latest.paint, ref.latest.paint, 2)
    near(pro.latest.ink, ref.latest.ink, 2)
    near([pro.latest.period], [ref.latest.period])
    if (!still) near(pro.latest.dot, ref.latest.dot, 1)
  }
  if (a.dock) {
    for (const [i, button] of a.dock.initial.entries()) {
      near(b.dock.initial[i].color, button.color, 2)
      near(b.dock.initial[i].background, button.background, 2)
    }
  }
}

// CSS animations run on the compositor clock. Seek both real animations to
// identical times after checking they were actually running. The glass engine
// keeps ticking on the browser clock and must repaint the changed backdrop.
async function cards(page, { root, local, box, data }, width, still) {
  const count = width - 40 >= 452 ? 2 : 1
  const faces = root.locator(local ? '.glass-card:visible' : 'div[data-glass-host]:visible')
  await faces.nth(count - 1).locator(':scope > canvas').waitFor()
  const sample = async (time, first) => root.evaluate(async (scene, { time, first, local, still }) => {
    const rows = [...scene.querySelectorAll(local ? '.strip' : '[data-glass-marquee]')]
    const cards = [...scene.querySelectorAll(local ? '.glass-card' : 'div[data-glass-host]')]
      .filter(el => el.getBoundingClientRect().width)
    const rect = el => {
      const r = el.getBoundingClientRect()
      return [r.x, r.y, r.width, r.height]
    }
    const animations = rows.map(el => {
      const animations = el.getAnimations()
      if (animations.length !== (still ? 0 : 1)) throw Error('Unexpected number of running marquees: ' + animations.length)
      if (still) return null
      const animation = animations[0]
      if (first && animation.playState !== 'running') throw Error('Marquee did not start')
      const { duration, direction, iterations } = animation.effect.getTiming()
      animation.pause()
      animation.currentTime = time
      return { duration, direction, infinite: iterations === Infinity, easing: getComputedStyle(el).animationTimingFunction }
    })
    for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame)
    return {
      width: innerWidth, animations,
      rows: rows.map(el => ({
        box: rect(el),
        pills: [...el.querySelectorAll(local ? '.pill' : 'span')].map(pill => ({
          color: window.rgba(getComputedStyle(pill).backgroundColor), box: rect(pill),
        })),
      })),
      cards: cards.map(el => ({ box: rect(el), hash: window.signature(el.querySelector(':scope > canvas')),
        text: el.innerText.replace(/\s/g, ''), radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
        interactive: el.matches('button,a,[role="button"],[tabindex]') })),
    }
  }, { time, first, local, still })
  const start = data.start = await sample(1250, true)
  assert.equal(start.width, width)
  assert.equal(start.cards.length, count)
  assert.equal(start.cards[0].text, 'Istanbul16°CloudyH:19°L:15°')
  if (count === 2) assert.match(start.cards[1].text, /^.+\d{1,2}Designreview10:00·StudioTeamstandup14:30·Room4$/)
  assert.equal(start.rows.length, 2)
  for (const [i, item] of start.cards.entries()) {
    assert.deepEqual(item.box.slice(2), [i ? 256 : 176, 176])
    assert.equal(item.radius, 28)
    assert.equal(item.interactive, false)
  }
  if (count === 2) near([start.cards[1].box[0] - start.cards[0].box[0] - 176], [20])
  const end = data.end = await sample(3250, false)
  for (const [i, row] of start.rows.entries()) {
    assert.equal(row.pills.length, 24)
    assert.deepEqual(row.box.slice(2), [2592, 48])
    for (const [j, pill] of row.pills.entries()) {
      near(pill.box, [row.box[0] + j * 108, row.box[1], 96, 48])
      assert.deepEqual(pill.color, row.pills[j % 6].color)
    }
    if (!still) assert.deepEqual(start.animations[i], {
      duration: i ? 48000 : 40000, direction: i ? 'reverse' : 'normal', infinite: true, easing: 'linear',
    })
    near([end.rows[i].box[0] - row.box[0]], [still ? 0 : i ? 54 : -64.8], .1)
  }
  for (const [i, card] of start.cards.entries()) {
    near(card.box, end.cards[i].box, .01)
    if (!still) assert.notEqual(card.hash, end.cards[i].hash, 'Live card did not repaint at ' + width)
    const [x, y, w, h] = card.box
    await page.mouse.move(box.x + x + w / 2, box.y + y + h / 2)
    const hover = await faces.nth(i).evaluate(async el => {
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
      const r = el.getBoundingClientRect()
      return { over: el.matches(':hover'), box: [r.x, r.y, r.width, r.height] }
    })
    assert.ok(hover.over)
    near(hover.box, card.box, .01)
    card.hover = hover
  }
  await page.mouse.move(1, 1)
}

function compareCards(a, b) {
  for (const key of ['start', 'end']) {
    for (const [i, item] of a[key].cards.entries()) {
      near(b[key].cards[i].box, item.box)
      assert.equal(b[key].cards[i].text, item.text)
    }
    for (const [i, row] of a[key].rows.entries()) {
      const local = b[key].rows[i]
      near(local.box, row.box)
      assert.deepEqual(local.pills.map(pill => pill.color), row.pills.map(pill => pill.color))
    }
  }
}

const browser = await chromium.launch({ ...(process.env.GLASS_CHROME ? { channel: 'chrome' } : {}), timeout })
let failed = 0
try {
  for (const colorScheme of themes) for (const demo of demos) for (const still of [false, true]) {
    const reducedMotion = still ? 'reduce' : 'no-preference'
    const name = [demo, colorScheme, reducedMotion].join('-')
    const result = { demo, colorScheme, still, errors: [], views: [], passed: false }
    const page = await browser.newPage({ viewport: { width: 1140, height: 1080 }, hasTouch: true,
      colorScheme, reducedMotion, serviceWorkers: 'block' })
    try {
      page.setDefaultTimeout(timeout)
      page.on('pageerror', e => result.errors.push(e.message))
      await page.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (request.method() === 'GET' && [origin, kit].includes(url.origin)) return route.continue()
        return route.abort()
      })
      await page.context().routeWebSocket(/.*/, socket => socket.close())
      await page.addInitScript(installProbe, labels[demo])
      const card = demo === 'glass-card-basic'
      await page.goto(origin + '/?demo=' + demo + (card ? '#card' : '#badge'), { waitUntil: 'domcontentloaded' })
      const left = page.frameLocator('#left').locator('#root')
      const right = page.frameLocator('#right').locator('.paired.' + demo)
      await right.waitFor()
      await left.locator(':scope > *').first().waitFor({ state: 'attached' })
      assert.equal(await left.evaluate(() => location.hash), '#' + demo)
      for (const width of card ? [393, 491, 492] : [393]) {
        if (width !== 393) {
          // The fixture has 20px gutters on each side. Exercise the exact
          // 451px -> 452px content-width breakpoint without touching app CSS.
          await page.addStyleTag({ content: 'main{max-width:none}iframe{width:' + width + 'px}' })
        }
        const view = { width, react: {}, h5: {} }
        result.views.push(view)
        for (const [id, root, data] of [['left', left, view.react], ['right', right, view.h5]]) {
          const box = await page.locator('#' + id).boundingBox()
          assert.equal(box.width, width)
          const media = await root.evaluate(async () => {
            await document.fonts.ready
            return [matchMedia('(prefers-color-scheme:dark)').matches, matchMedia('(prefers-reduced-motion:reduce)').matches]
          })
          assert.deepEqual(media, [colorScheme === 'dark', still])
          const side = { root, box, local: id === 'right', data }
          if (card) await cards(page, side, width, still)
          else await badges(page, side, result)
        }
        if (card) compareCards(view.react, view.h5)
        else compareBadges(view.react, view.h5, still)
        const start = await page.locator('#left').boundingBox()
        const end = await page.locator('#right').boundingBox()
        view.image = name + '-' + width + '.png'
        await page.screenshot({ path: join(output, view.image),
          clip: { x: start.x, y: start.y, width: end.x - start.x + width, height: 560 } })
        if (card && !still) {
          for (const root of [left, right]) await root.evaluate(scene => {
            for (const row of scene.querySelectorAll('.strip,[data-glass-marquee]')) {
              for (const animation of row.getAnimations()) animation.play()
            }
          })
        }
      }
      assert.deepEqual(result.errors, [])
      result.passed = true
      console.log('PASS', name, result.views.map(v => v.width).join('/'))
    } catch (error) {
      failed++
      result.error = error.stack
      console.error('FAIL', name, error.message)
      await page.screenshot({ path: join(output, name + '-failure.png') }).catch(() => {})
    } finally {
      writeFileSync(join(output, name + '.json'), JSON.stringify(result, null, 2))
      await page.close()
    }
  }
} finally {
  await browser.close()
}
assert.equal(failed, 0, failed + ' badge or card profile(s) failed, see ' + output)
