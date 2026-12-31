import { review } from './render-review.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium } from 'playwright'
import { compareRegion, emulatorTarget, renderEvidenceTable, renderVerdicts, samplingDiagnostics } from './render-diff.mjs'
import { auditTabs, tabCoverage, tabTable } from './render-tabs.mjs'
import { auditMotion, motionPhases } from './render-motion.mjs'
import { harmonyStill } from './render-still.mjs'
import { auditPhysical, openReference, physicalTable, tabs as labels, visits, waitForTab } from './render-reference.mjs'

// The offline QA hosts must already be on the first tab. This runner never
// accepts privacy or permission dialogs, installs apps or clears storage.
assert.ok(process.env.MOBILE_RENDER_H5, 'Run prepare:render and set MOBILE_RENDER_H5 to its H5 output')
const root = resolve(process.env.MOBILE_RENDER_H5)
assert.ok(existsSync(join(root, 'index.html')), 'Missing H5 render build: ' + root)
const parent = resolve('artifacts/render-check')
mkdirSync(parent, { recursive: true })
const output = mkdtempSync(join(parent, 'run-'))
console.log(output)
const report = { root, results: [], motion: [], errors: [], snapshotRetries: [], tabTransitions: { results: [], errors: [] } }
const targets = {
  harmony: { serial: process.env.MOBILE_RENDER_HARMONY, pkg: review.packages.harmony },
  android: { serial: process.env.MOBILE_RENDER_ANDROID, pkg: review.packages.android }
}

function device(platform, { serial, pkg }) {
  const android = platform === 'android'
  assert.match(serial || '', android ? /^emulator-\d+$/ : /^127\.0\.0\.1:\d+$/, 'Set emulator address for ' + platform)
  const run = (...args) => execFileSync(android ? 'adb' : 'hdc',
    [android ? '-s' : '-t', serial, ...args], { timeout: 45000, windowsHide: true, maxBuffer: 32 * 1024 * 1024 })
  const shell = command => run('shell', command).toString()
  emulatorTarget(platform, serial, shell(android ? 'getprop ro.kernel.qemu' : 'param get const.product.model'))
  const foreground = (stage = 'static capture') => {
    if (android) assert.ok(shell('dumpsys window | grep mCurrentFocus').includes(' ' + pkg + '/'), 'QA window lost focus at ' + stage)
    else {
      const entry = shell('aa dump -a').split('app name [' + pkg + ']')[1]?.split('AbilityRecord ID')[0]
      const state = entry?.match(/\bstate #(\w+)/)?.[1] ?? 'missing'
      assert.equal(state, 'FOREGROUND', 'QA ability ' + state + ' at ' + stage)
    }
  }
  foreground()
  const display = shell(android ? 'dumpsys window displays' : 'hidumper -s WindowManagerService -a -a')
  if (android) {
    const bars = display.split(/\r?\n/).filter(line => /(?:status|navigation)Bars.*frame=/i.test(line))
    writeFileSync(join(output, 'android-insets.log'), bars.join('\n'))
  }
  const top = Number(android ? display.match(/(?:type|mType)=statusBars (?:frame|mFrame)=\[0,0\]\[\d+,(\d+)\]/)?.[1]
    : display.match(/SCBStatusBar\d+[^\n]*?\[\s*0\s+0\s+\d+\s+(\d+)/)?.[1])
  const end = Number(android ? display.match(/(?:type|mType)=navigationBars (?:frame|mFrame)=\[0,(\d+)\]/)?.[1]
    : display.match(/SCBGestureNavBar\d+[^\n]*?\[\s*0\s+(\d+)/)?.[1])
  const dpi = android ? Number(shell('wm density').trim().split(/\s+/).at(-1)) :
    Number(process.env.MOBILE_RENDER_HARMONY_DPI)
  assert.ok(top >= 0 && end > top && dpi >= 120 && dpi <= 960, 'Cannot establish safe area or display density')
  const scale = dpi / 160
  function receive(path) {
    const file = join(output, path.split('/').at(-1))
    try {
      if (android) run('pull', path, file)
      else run('file', 'recv', path, file)
      return readFileSync(file)
    } finally {
      if (existsSync(file)) unlinkSync(file)
    }
  }
  return {
    top, end, scale, foreground, shell, receive,
    tap(x, y) {
      foreground()
      shell((android ? 'input tap ' : 'uitest uiInput click ') + Math.round(x * scale) + ' ' + Math.round(top + y * scale))
    },
    capture() {
      if (android) {
        foreground()
        return run('exec-out', 'screencap', '-p')
      }
      return harmonyStill({ foreground, shell, receive, retries: report.snapshotRetries })
    }
  }
}

// Page navigation can temporarily clear Android's focused window. Only
// observe until QA regains focus. Never dismiss a system dialog by tapping.
async function settledFrames(page, target, name) {
  const deadline = Date.now() + 45000
  let previous
  do {
    await pause(650)
    try { target.foreground() } catch (error) {
      if (Date.now() >= deadline) throw error
      previous = undefined
      continue
    }
    const frame = target.capture()
    const reference = await page.screenshot({ scale: 'css' })
    // Ignore the clock and system navigation while waiting for two
    // identical app frames. Never mask pixels inside the app.
    const stable = await page.evaluate(async ({ src, top, end }) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = end - top
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, -top)
      const current = new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer)
      const last = window.previousNativeFrame
      window.previousNativeFrame = current
      return last?.length === current.length && current.every((c, i) => c === last[i])
    }, { src: frame.toString('base64'), top: target.top, end: target.end })
    if (stable && previous?.equals(reference)) return { reference, frame }
    if (Date.now() >= deadline) {
      report.errors.push(name + ': unstable frames')
      return { reference, frame }
    }
    previous = reference
  } while (Date.now() < deadline)
  throw Error('No stable pair of foreground QA and H5 frames')
}

async function compare(page, { reference, frame }, target, name, geometry, visit) {
  writeFileSync(join(output, name + '-h5.png'), reference)
  writeFileSync(join(output, name + '-native.png'), frame)
  const result = await page.evaluate(async ({ images, top, end, geometry, visit }) => {
    const [web, app] = await Promise.all(images.map(async src => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + src
      await image.decode()
      return image
    }))
    const { width, height } = web
    if (end > app.height) throw Error('Invalid system insets')
    const canvas = document.createElement('canvas')
    canvas.width = width * 3
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(web, 0, 0)
    ctx.drawImage(app, 0, top, app.width, end - top, width, 0, width, height)
    const a = ctx.getImageData(0, 0, width, height)
    const b = ctx.getImageData(width, 0, width, height)
    const regions = { page: { x: 0, y: 0, w: width, h: height }, ...geometry }
    const stats = {}
    for (const [key, rect] of Object.entries(regions))
      stats[key] = window.compareRegion(a.data, b.data, width, rect)
    const raw = document.createElement('canvas')
    raw.width = app.width
    raw.height = end - top
    const physical = raw.getContext('2d', { willReadFrequently: true })
    physical.drawImage(app, 0, -top)
    const diagnostics = window.samplingDiagnostics(a.data, b.data,
      physical.getImageData(0, 0, raw.width, raw.height).data, width, height, raw.width, raw.height)
    raw.width = 0
    if (diagnostics.onlyResized + diagnostics.both !== stats.page.changed) throw Error('Inconsistent sampling counts')
    // Preserve the actual first visit before writing the magnified diff.
    // A matching pair on return cannot prove either renderer reset properly.
    if (visit === 'initial') window.firstVisit = { h5: a.data.slice(), native: b.data.slice() }
    let repeat
    if (visit === 'return') {
      repeat = {}
      for (const [key, current] of Object.entries({ h5: a.data, native: b.data })) {
        repeat[key] = Object.fromEntries(['page', 'glass', 'lens'].map(area =>
          [area, window.compareRegion(window.firstVisit[key], current, width, regions[area])]))
      }
      delete window.firstVisit
    }
    for (let i = 0; i < a.data.length; i++)
      if (i % 4 !== 3) a.data[i] = Math.min(255, Math.abs(a.data[i] - b.data[i]) * 4)
    ctx.putImageData(a, 2 * width, 0)
    return { width, height, regions, stats, repeat, diagnostics, png: canvas.toDataURL().split(',')[1] }
  }, { images: [reference, frame].map(b => b.toString('base64')), top: target.top, end: target.end, geometry, visit })
  const { png, ...metrics } = result
  writeFileSync(join(output, name + '-comparison.png'), Buffer.from(png, 'base64'))
  const entry = { name, top: target.top, end: target.end, scale: target.scale, ...metrics }
  report.results.push(entry)
  // Keep the complete per-channel distribution in report.json. Serial log
  // consumers should not have to drain thousands of lines between gestures.
  console.log(name, Object.fromEntries(Object.entries(metrics.stats)
    .map(([area, { changed, pixels, peak, mean }]) => [area, { changed, pixels, peak, mean }])))
  return entry
}

async function audit(browser, platform, config) {
  const target = device(platform, config)
  const frame = target.capture()
  assert.equal(frame.toString('ascii', 1, 4), 'PNG')
  target.columns = frame.readUInt32BE(16)
  target.rows = frame.readUInt32BE(20)
  const viewport = { width: Math.round(target.columns / target.scale),
    height: Math.round((target.end - target.top) / target.scale) }
  // A short-lived emulator may disconnect during the long hold gesture.
  // Collect the seven switches first on request, with the same thresholds.
  const tabsFirst = process.argv.includes('--tabs-first')
  async function checkTabs() {
    try {
      await auditTabs({ browser, target, platform, size: viewport, root, output, report: report.tabTransitions })
    } catch (error) {
      report.tabTransitions.errors.push(platform + ': ' + error.message)
      console.error(platform, 'tab transitions', error.message)
      if (tabsFirst) throw error
    }
  }
  if (tabsFirst) await checkTabs()
  // Compare both renderers at one sample per logical pixel.
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  console.log(platform, viewport, 'opening offline reference')
  try {
    const items = await openReference(page, root, platform, report.errors)
    await page.addScriptTag({ content: compareRegion.toString() + '\n' + samplingDiagnostics.toString() })
    for (const [step, index] of visits.entries()) {
      const item = items.filter({ hasText: labels[index] }).last()
      await item.tap({ trial: true })
      const box = await item.boundingBox()
      assert.ok(box?.width >= 44 && box.height >= 44)
      if (step > 0) {
        target.tap(box.x + box.width / 2, box.y + box.height / 2)
        await item.tap()
      }
      await waitForTab(page, index)
      const name = platform + '-' + step + '-' + labels[index]
      const frames = await settledFrames(page, target, name)
      const geometry = {}
      for (const [key, selector] of Object.entries({ glass: '.bottom-nav__bar', lens: '.bottom-nav__indicator',
        ...(index === 0 ? { search: '.mobile-search', tabs: '.mobile-segmented', card: '.mobile-load-error' } : {}) })) {
        const r = await page.locator(selector + ':visible').last().boundingBox()
        assert.ok(r, 'missing ' + key)
        geometry[key] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
      }
      await compare(page, frames, target, name, geometry, index === 0 ? (step === 0 ? 'initial' : 'return') : undefined)
    }
    await auditMotion({ page, target, platform, config, compare, settledFrames, report, output })
  } catch (error) {
    await page.screenshot({ path: join(output, platform + '-failed.png'), timeout: 10000 }).catch(() => {})
    throw error
  } finally { await page.close() }
  if (!tabsFirst) await checkTabs()
}

// Emulator cold boot can outlast the handoff. This wait is outside all sampling windows.
const handoffMinutes = Number(process.env.MOBILE_RENDER_HANDOFF_MINUTES ?? 10)
assert.ok(Number.isInteger(handoffMinutes) && handoffMinutes > 0 && handoffMinutes <= 60,
  'MOBILE_RENDER_HANDOFF_MINUTES must be an integer from 1 to 60')
const order = Object.entries(targets)
if (process.argv.includes('--android-first')) order.reverse()
try {
  for (const [index, [platform, config]] of order.entries()) {
    try {
      if (index && process.argv.includes('--sequential')) {
        const ready = join(output, platform + '.ready')
        console.log('Start', platform, 'QA on the first tab, then create', ready)
        const deadline = Date.now() + handoffMinutes * 60000
        const failed = join(output, platform + '.failed')
        while (!existsSync(ready)) {
          assert.ok(!existsSync(failed), platform + ' QA startup failed before handoff')
          assert.ok(Date.now() < deadline, platform + ' handoff timed out')
          await pause(1000)
        }
      }
      // Repainting just the invalidated tiles changes coverage around the
      // same rounded rail after a transform. Keep Chrome's real GPU, DPR,
      // CSS and animation, rasterizing each dirty tile from scratch.
      const channel = process.env.PLAYWRIGHT_CHANNEL || 'chrome'
      const args = ['--disable-partial-raster']
      const browser = await chromium.launch({ channel, args })
      report.browser = { channel, version: browser.version(), args }
      try { await audit(browser, platform, config) } finally { await browser.close() }
    }
    catch (error) { report.errors.push(platform + ': ' + error.message); console.error(platform, error.message) }
  }
} finally {
  const motionCount = motionPhases.length * order.length
  const stillCount = report.results.filter(r => !r.name.includes('-motion-')).length
  const physical = await auditPhysical(output, report)
  report.physical = { coverage: physical.coverage, errors: physical.errors, passed: physical.passed }
  console.log('Native-density direct comparison', report.physical)
  const { scaled, legacy } = renderVerdicts(report, physical, motionPhases)
  report.scaled = scaled
  report.legacy = legacy
  report.coverage = legacy.coverage // Retain the historical results/coverage contract.
  report.tabTransitions.coverage = tabCoverage(report.tabTransitions)
  report.passed = scaled.passed && report.tabTransitions.coverage.complete
  console.log('Same-source', scaled, 'Independent DPR 1 (legacy)', legacy, 'Tab transitions', report.tabTransitions.coverage)
  writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 2))
  const timingSummary = order.map(([platform]) => {
    const gesture = report.gestures?.[platform]
    const label = platform === 'android' ? '安卓' : '鸿蒙'
    if (!gesture?.input || gesture.traceError)
      return '<li>' + label + '未核实触摸回调，命令时间仅用于排查，动态验收失败。</li>'
    const { down, firstRaw, firstApplied, lastRaw, up, count, submitted } = gesture.input
    const offset = (time, from) => time ? (time - from) + ' ms' : '缺失'
    return '<li>' + label + '记录到 ' + count + ' 次移动。按下至首次移动 ' + (firstRaw - down) +
      ' ms，至超过拖动阈值 ' + (firstApplied - down) + ' ms，最后一次移动至松手 ' + (up - lastRaw) +
      ' ms，松手至发起截屏 ' + (gesture.commands.release - up) + ' ms。' +
      (platform === 'android' ? '原生着色器请求' : '折射纹理写入') + '距按下、有效拖动和松手分别为 ' +
      [offset(submitted.press, down), offset(submitted.drag, firstApplied), offset(submitted.release, up)].join('、') +
      '。这些时间不包含之后的屏幕合成。</li>'
  }).join('')
  const phaseNames = { press: '按住', drag: '拖动', release: '释放', settle: '复位' }
  const sections = report.results.map(({ name, width, height, stats, repeat, diagnostics }, index) => {
    const sample = report.motion.find(r => r.name === name)
    const details = sample?.timing ? '<p>' + phaseNames[sample.phase] + ' · ' + (sample.passed ? '通过' : '未通过') +
      ' · 距阶段起点 H5 ' + sample.timing.reference.offsetMs + ' ms，原生 ' +
      sample.timing.frame.offsetMs + ' ms。截图命令耗时 H5 ' +
      (sample.timing.reference.end - sample.timing.reference.start) + ' ms，原生 ' +
      (sample.timing.frame.end - sample.timing.frame.start) + ' ms</p>' : ''
    const areas = Object.entries(stats).map(([key, { changed, pixels, mean, peak, histogram }]) =>
      '<tr><th>' + key + '</th><td>' + changed + ' / ' + pixels + '</td><td>' + mean +
      '</td><td>' + peak + '</td><td>' + (histogram[1] ?? 0) + '</td></tr>').join('')
    const reset = repeat ? '<p>与各自首次进入首页相比，H5 有 ' + repeat.h5.page.changed +
      ' 个像素变化，原生有 ' + repeat.native.page.changed + ' 个像素变化。其中底栏分别为 ' +
      repeat.h5.glass.changed + ' 和 ' + repeat.native.glass.changed + ' 个。</p>' : ''
    const before = sample?.phase === 'settle' ? `<p>手势前的画面　<a href="${sample.platform}-before-gesture-h5.png">H5 原图</a>　<a href="${sample.platform}-before-gesture-native.png">模拟器原图</a></p>` : ''
    return `<section id="frame-${index}"><h2>${name} · ${width} × ${height}</h2>${details}${reset}${before}
      <p><a href="${name}-h5.png">H5 原图</a>　<a href="${name}-native.png">模拟器原图</a></p>
      <img loading="lazy" alt="左侧 H5，中间原生，右侧色差" src="${name}-comparison.png">
      <table><tr><th>区域</th><th>差异像素 / 总数</th><th>最大通道差的均值</th><th>峰值</th><th>其中仅差 1 级</th></tr>${areas}</table>
      <p>整页采样诊断（不影响判定）　缩放和原图中心均有差异 ${diagnostics.both}，仅缩放后有差异 ${diagnostics.onlyResized}，仅原图中心有差异 ${diagnostics.onlyCentre}。</p></section>`
  }).join('')
  writeFileSync(join(output, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${review.title} · 三端渲染验收</title>
    <style>body{font:16px/1.6 system-ui;margin:32px auto;max-width:1240px;padding:0 16px;color:#172c31}
    img{max-width:100%;height:auto}section{border-top:1px solid #ccd5da;margin:32px 0}
    th,td{text-align:left;padding:4px 24px 4px 0;font-variant-numeric:tabular-nums}a{color:#096859}</style>
    <h1>${review.title} · 同源验收与横向切页${report.passed ? '通过' : '未通过'}</h1>
    <p>同密度原图零差异 ${physical.coverage.exact} / 18 · 同源缩放零差异 ${scaled.coverage.exact} / 18 · 独立 DPR 1 旧版验收${legacy.passed ? '通过' : '未通过'}（${legacy.coverage.exact} / 18）</p>
    <p>离线访客 · 静止画面 ${stillCount} / 10 · 动态画面 ${report.results.length - stillCount} / ${motionCount} · 静态截图写入重试 ${report.snapshotRetries.length} 次 · 执行异常 ${report.errors.length} · <a href="report.json">完整数据</a></p>
    <p>H5 使用完整图块重绘（--disable-partial-raster）。原生触摸时间取自本次 QA 包的事件回调。截图耗时包含调度和编码，无法精确定位显示帧。</p>
    <ul>${timingSummary}</ul>
    ${physicalTable(physical)}
    ${tabTable(report.tabTransitions)}
    ${renderEvidenceTable(report)}
    <p>以下为独立 DPR 1 历史对照，保留旧判定及全部差异。三联图从左到右依次为 H5、原生模拟器和放大 4 倍的色差。正式验收改为同密度原图及同一对原图缩放后均零差异。</p>${sections}</html>`)
  console.log(report.passed ? 'PASS' : 'FAIL', join(output, 'index.html'))
  if (!report.passed) process.exitCode = 1
}
