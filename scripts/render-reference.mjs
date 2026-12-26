import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium } from 'playwright'
import { compareRegion, frameCoverage } from './render-diff.mjs'
import { captureWeb, motionPhases, motionTiming } from './render-motion.mjs'

export const tabs = ['钓友圈', '找钓位', '举报', '我的']
export const visits = [0, 1, 2, 3, 0]

export async function waitForTab(page, index) {
  await page.locator('.bottom-nav__item--active:visible').filter({ hasText: tabs[index] }).last().waitFor()
  // The two layers of a brand mark can be decoded at a different resolution
  // on a cold page and on return. Request the same decode before each visit,
  // without changing the asset, CSS, DPR or animation clock.
  await page.evaluate(async () => {
    const visible = Array.from(document.images).filter(image => {
      const box = image.getBoundingClientRect()
      return image.currentSrc && box.width && box.height && box.right > 0 && box.left < innerWidth &&
        box.bottom > 0 && box.top < innerHeight
    })
    await Promise.all(visible.map(image => image.decode().catch(error => {
      if (image.isConnected) throw error
    })))
  })
  await pause(1800)
}

export async function openReference(page, root, platform, errors) {
  page.setDefaultTimeout(45000)
  page.on('pageerror', e => errors.push(platform + ': ' + e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const path = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)))
    if (url.origin !== 'http://localhost' || !path.startsWith(root + sep) || !existsSync(path)) return route.abort()
    return route.fulfill({ path })
  })
  await page.goto('http://localhost/#/pages/home/index', { waitUntil: 'domcontentloaded' })
  const items = page.locator('.bottom-nav__item:visible')
  await items.first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  return items
}

// Give Chrome an integer layout viewport covering the whole native body.
// CDP captures exactly the visible physical extent from (0,0) at scale 1.
// This preserves the last partial CSS pixel on a fractional-density display.
export function physicalGrid(columns, rows, density) {
  assert.ok([columns, rows].every(n => Number.isSafeInteger(n) && n > 0))
  assert.ok(Number.isFinite(density) && density > 0)
  const clip = { x: 0, y: 0, width: columns / density, height: rows / density, scale: 1 }
  const viewport = { width: Math.ceil(clip.width), height: Math.ceil(clip.height) }
  return { columns, rows, density, clip, viewport }
}

export function physicalBounds(rect, { columns, rows, density }) {
  const x = Math.max(0, Math.floor(rect.x * density))
  const y = Math.max(0, Math.floor(rect.y * density))
  const w = Math.min(columns, Math.ceil((rect.x + rect.width) * density)) - x
  const h = Math.min(rows, Math.ceil((rect.y + rect.height) * density)) - y
  assert.ok(w > 0 && h > 0, 'Missing physical region')
  return { x, y, w, h }
}

async function readPair({ reference, frame, top, regions, remember, repeat, logical }) {
  const { w, h } = regions.page
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  async function decode(data) {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    return image
  }
  function pixels(image, skip, full) {
    if (image.width !== w || image.height < skip + h || (full && image.height !== h))
      throw Error('Unexpected native-density PNG dimensions')
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(image, 0, -skip)
    return ctx.getImageData(0, 0, w, h).data
  }
  const high = await decode(reference)
  const a = pixels(high, 0, true)
  const b = pixels(await decode(frame), top, false)
  canvas.width = 0
  const compare = (first, second) => Object.fromEntries(Object.entries(regions).map(([name, region]) =>
    [name, window.compareRegion(first, second, w, region)]))
  const stats = compare(a, b)
  // Diagnose the two references independently. Only the actual H5/native
  // arrays above participate in the physical gate or repeat assertions.
  let referenceDelta
  if (logical) {
    const low = await decode(logical)
    const width = low.width, height = low.height
    canvas.width = width * 3
    canvas.height = height
    ctx.drawImage(low, 0, 0)
    ctx.drawImage(high, 0, 0, w, h, width, 0, width, height)
    referenceDelta = window.compareRegion(ctx.getImageData(0, 0, width, height).data,
      ctx.getImageData(width, 0, width, height).data, width, { x: 0, y: 0, w: width, h: height })
    canvas.width = 0
  }
  if (remember) window.physicalInitial = { h5: a, native: b }
  if (!repeat) return { stats, referenceDelta }
  const initial = window.physicalInitial
  window.physicalInitial = undefined
  return { stats, referenceDelta, repeat: { h5: compare(initial.h5, a), native: compare(initial.native, b) } }
}

async function inspect(browser, output, report, platform, result) {
  const source = suffix => join(output, platform + '-' + suffix + '-native.png')
  const first = readFileSync(source('0-' + tabs[0]))
  const { scale, top, end } = report.results.find(item => item.name === platform + '-0-' + tabs[0])
  const grid = physicalGrid(first.readUInt32BE(16), end - top, scale)
  result.grids[platform] = grid
  const { viewport, clip, density } = grid
  const page = await browser.newPage({ viewport, deviceScaleFactor: density, isMobile: true, hasTouch: true })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: density, mobile: true })
    const items = await openReference(page, report.root, platform, result.errors)
    await page.addScriptTag({ content: compareRegion.toString() })
    const measure = async selector => physicalBounds(await page.locator(selector + ':visible').last().boundingBox(), grid)
    const snap = async () => Buffer.from((await cdp.send('Page.captureScreenshot',
      { format: 'png', optimizeForSpeed: true, clip })).data, 'base64')
    const pairs = []
    for (const [step, index] of visits.entries()) {
      const item = items.filter({ hasText: tabs[index] }).last()
      await item.tap({ trial: true })
      if (step) await item.tap()
      await waitForTab(page, index)
      pairs.push({ suffix: step + '-' + tabs[index], png: await snap(),
        glass: await measure('.bottom-nav__bar'), lens: await measure('.bottom-nav__indicator') })
    }
    const home = pairs.at(-1)
    await pause(650)
    pairs.push({ ...home, suffix: 'before-gesture', png: await snap() })
    const gesture = report.gestures[platform]
    const path = Object.fromEntries(Object.entries(gesture.points).map(([key, point]) =>
      [key, { x: point.x / density, y: (point.y - top) / density }]))
    if (gesture.traceError || !gesture.input) result.errors.push(platform + ' missing physical input trace')
    const web = await captureWeb(page, path, platform, gesture.replay, { cdp, clip, density })
    await pause(1200)
    web.times.settle = Date.now()
    web.frames.settle = await snap()
    web.times.settleEnd = Date.now()
    for (const phase of motionPhases) {
      const rect = web.lenses[phase]
      const timing = motionTiming(phase, web.times)
      const optics = rect?.optics
      if (!timing.valid || (phase !== 'settle' && !(optics?.lifted && optics.painted)))
        result.errors.push(platform + ' native-density reference missing ' + phase)
      const lens = rect ? physicalBounds({ ...rect, width: rect.w, height: rect.h }, grid) : home.lens
      pairs.push({ suffix: 'motion-' + phase, png: web.frames[phase], glass: home.glass, lens, timing, optics })
    }
    for (const { suffix, png, glass, lens, timing, optics } of pairs) {
      const name = platform + '-' + suffix
      const regions = { page: { x: 0, y: 0, w: grid.columns, h: grid.rows }, glass, lens }
      const frame = readFileSync(source(suffix))
      assert.equal(frame.readUInt32BE(20), first.readUInt32BE(20), 'Native viewport changed during capture')
      writeFileSync(join(output, 'physical', name + '-h5.png'), png)
      const logical = suffix === 'before-gesture' ? undefined : readFileSync(join(output, name + '-h5.png'), 'base64')
      const { stats, repeat, referenceDelta } = await page.evaluate(readPair, { reference: png.toString('base64'), logical,
        frame: frame.toString('base64'), top, regions,
        remember: suffix.startsWith('0-') || suffix === 'before-gesture',
        repeat: suffix.startsWith('4-') || suffix === 'motion-settle' })
      if (suffix === 'before-gesture') continue
      if (repeat && (repeat.h5.page.changed || repeat.native.page.changed))
        result.errors.push(name + ' native-density reset differs')
      result.results.push({ name, stats, regions, timing, optics, repeat, referenceDelta })
    }
  } finally { await page.close() }
}

export async function auditPhysical(output, report) {
  const result = { grids: {}, results: [], errors: [] }
  mkdirSync(join(output, 'physical'), { recursive: true })
  for (const platform of ['android', 'harmony']) {
    if (!report.gestures?.[platform]?.replay) {
      result.errors.push('Missing gesture: ' + platform)
      continue
    }
    try {
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
        args: ['--disable-partial-raster'] })
      try {
        assert.equal(browser.version(), report.browser.version, 'Browser changed since capture')
        await inspect(browser, output, report, platform, result)
      } finally { await browser.close() }
    } catch (error) { result.errors.push(platform + ': ' + error.message) }
  }
  result.coverage = frameCoverage(result.results, motionPhases)
  result.passed = result.errors.length === 0 && result.coverage.exact === result.coverage.expected
  writeFileSync(join(output, 'physical', 'report.json'), JSON.stringify(result, null, 2))
  return result
}

export function physicalTable({ results, coverage, errors }) {
  const rows = results.map(({ name, stats, repeat, referenceDelta }) => {
    const [platform, stage, label] = name.split('-')
    const phase = { press: '按住', drag: '拖动', release: '释放', settle: '复位' }[label]
    return `<tr><td>${platform === 'android' ? '安卓' : '鸿蒙'} · ${phase || (stage === '4' ? '返回钓友圈' : label)}</td>
      <td>${stats.page.changed} / ${stats.page.pixels}</td><td>${stats.glass.changed}</td><td>${stats.lens.changed}</td>
      <td>${repeat ? repeat.h5.page.changed + ' / ' + repeat.native.page.changed : '—'}</td>
      <td>${referenceDelta ? referenceDelta.changed + ' / ' + referenceDelta.pixels : '—'}</td>
      <td><a href="physical/${name}-h5.png">H5</a>　<a href="${name}-native.png">模拟器</a></td></tr>`
  }).join('')
  return `<details><summary>同密度原图直比 · ${coverage.exact} / ${coverage.expected} 项零差异 · ${errors.length} 项异常</summary>
    <p>H5 使用模拟器密度，按原生可用区域的物理像素尺寸截取。只去掉系统栏，整页逐通道比较，未缩放。动效按同一手势记录重新播放。</p>
    <p>“两份 H5”单独比较 DPR 1 的 H5 与缩到同尺寸的高密度 H5。它包含视口取整、绘制和采样差异，手势帧还包含采集时机差异。该列仅供排查，不从验收结果中扣除任何像素。</p>
    <table><tr><th>画面</th><th>整页差异 / 像素总数</th><th>底栏差异</th><th>镜片差异</th><th>复位差异 H5 / 原生</th><th>两份 H5</th><th>原图</th></tr>${rows}</table>
    <a href="physical/report.json">物理尺寸、时序与差异明细</a></details>`
}
