import { review } from './render-review.mjs'
// Runs unchanged in the browser on decoded, equally sized RGBA buffers.
// Keep the exact count separate from severity. A small average must never
// hide a missing glyph, a flattened highlight or an off-centre selection.
export function compareRegion(a, b, width, { x, y, w, h }) {
  if (![width, x, y, w, h].every(Number.isSafeInteger) || x < 0 || y < 0 ||
      w <= 0 || h <= 0 || x + w > width || (y + h) * width * 4 > a.length ||
      a.length !== b.length) throw Error('Invalid comparison frame or crop')
  let changed = 0, total = 0, peak = 0
  let left = x + w, right = x, top = y + h, bottom = y
  const histogram = {}
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      const i = (row * width + col) * 4
      let delta = 0
      for (let k = i; k < i + 4; k++) delta = Math.max(delta, Math.abs(a[k] - b[k]))
      if (delta) {
        changed++
        histogram[delta] = (histogram[delta] ?? 0) + 1
        left = Math.min(left, col)
        right = Math.max(right, col)
        top = Math.min(top, row)
        bottom = row
      }
      total += delta
      peak = Math.max(peak, delta)
    }
  }
  const bounds = changed ? { x: left, y: top, w: right - left + 1, h: bottom - top + 1 } : null
  return { changed, pixels: w * h, peak, mean: +(total / (w * h)).toFixed(3), histogram, bounds }
}

// Diagnostic only. Pair every H5 texel with its nearest physical pixel as
// well as the regular filtered resize. A centre cannot represent the rest
// of a high-density pixel footprint, so this never supplies acceptance stats.
export function samplingDiagnostics(reference, resized, original, width, height, columns, rows) {
  if (![width, height, columns, rows].every(n => Number.isSafeInteger(n) && n > 0) ||
    reference.length !== 4 * width * height || resized.length !== reference.length ||
    original.length !== 4 * columns * rows) throw Error('Invalid sampling frame')
  let onlyResized = 0, onlyCentre = 0, both = 0
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y + .5) * rows / height) * columns
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, j = (row + Math.floor((x + .5) * columns / width)) * 4
      let a = false, b = false
      for (let k = 0; k < 4; k++) {
        if (reference[i + k] !== resized[i + k]) a = true
        if (reference[i + k] !== original[j + k]) b = true
      }
      if (a && b) both++
      else if (a) onlyResized++
      else if (b) onlyCentre++
    }
  }
  return { onlyResized, onlyCentre, both, columns, rows }
}

export function emulatorTarget(platform, address, model) {
  const android = platform === 'android' && /^emulator-\d+$/.test(address) && model.trim() === '1'
  const harmony = platform === 'harmony' && /^127\.0\.0\.1:\d+$/.test(address) && model.trim() === 'emulator'
  if (!android && !harmony) throw Error('Expected an explicitly selected local emulator: ' + platform)
}

const platforms = ['android', 'harmony']
const visits = [...review.routes, review.routes[0]].map((route, i) => i + '-' + route.label)

// A partial run must not shrink the denominator. A duplicate capture isn't
// evidence for another tab or another phase of the gesture.
export function frameCoverage(results, phases) {
  const steps = [...visits, ...phases.map(phase => 'motion-' + phase)]
  const expected = platforms.flatMap(platform => steps.map(step => platform + '-' + step))
  const missing = [], duplicates = []
  let exact = 0
  for (const name of expected) {
    const rows = results.filter(frame => frame.name === name)
    if (!rows.length) missing.push(name)
    else if (rows.length > 1) duplicates.push(name)
    else if (rows[0].stats?.page?.changed === 0) exact++
  }
  return { expected: expected.length, exact, missing, duplicates }
}

export function renderPassed({ results, errors, motion, physical }, phases) {
  const { exact, expected } = frameCoverage(results, phases)
  if (!physical?.passed || physical.errors?.length !== 0 ||
    physical.coverage?.expected !== expected || physical.coverage?.exact !== expected) return false
  if (errors.length || exact !== expected || results.length !== expected || motion.length !== 2 * phases.length) return false
  const frames = new Map(results.map(row => [row.name, row]))
  const gestures = new Map(motion.map(row => [row.name, row]))
  for (const platform of platforms) {
    const repeat = frames.get(platform + '-' + visits.at(-1)).repeat
    if (repeat?.h5?.page?.changed !== 0 || repeat?.native?.page?.changed !== 0) return false
    for (const phase of phases) {
      const name = platform + '-motion-' + phase
      if (!gestures.get(name)?.passed) return false
    }
  }
  return true
}

// Keep the complete former verdict reproducible. Only the pair used for the
// pixel comparison changes. Missing DPR 1 images, failed same-renderer resets,
// incomplete timing, a stale build or missing refraction still fail the run.
export function renderVerdicts(report, physical, phases) {
  const legacy = { coverage: frameCoverage(report.results, phases), passed: renderPassed(report, phases) }
  const expected = legacy.coverage.expected
  const evidence = new Map(report.results.map(row => [row.name, row]))
  const results = physical.results.map(({ name, scaled }) =>
    ({ name, stats: scaled?.stats, repeat: evidence.get(name)?.repeat }))
  const motion = report.motion.map(({ name, evidenceErrors }) => ({ name, passed: evidenceErrors?.length === 0 }))
  const complete = report.results.length === expected && !legacy.coverage.missing.length &&
    report.results.every(row => Number.isSafeInteger(row.stats?.page?.changed) && row.stats.page.changed >= 0)
  const scaled = { coverage: frameCoverage(results, phases),
    passed: complete && renderPassed({ ...report, results, motion }, phases) }
  return { legacy, scaled }
}

// Keep the observed offsets with the images. Neither the browser nor a
// simulator can guarantee that a screenshot landed on a given vsync.
export function renderEvidenceTable({ results, motion }) {
  const phases = { press: '按住', drag: '拖动', release: '释放', settle: '复位' }
  const labels = [...review.routes.map(route => route.label), '返回' + review.routes[0].label]
  const rows = results.map(({ name, stats, repeat }, index) => {
    const [target, step, phase] = name.split('-')
    const sample = motion.find(r => r.name === name)
    const platform = target === 'android' ? '安卓' : '鸿蒙'
    const timing = sample?.timing
    const offsets = timing ? timing.reference.offsetMs + ' / ' + timing.frame.offsetMs : '—'
    const reset = repeat ? repeat.h5.page.changed + ' / ' + repeat.native.page.changed :
      phase === 'settle' && sample?.changes ? sample.changes.reference.fromInitial + ' / ' + sample.changes.frame.fromInitial : '—'
    const physical = phase === 'settle' ? sample?.changes?.frame.physicalFromInitial ?? '—' : '—'
    return `<tr><th><a href="#frame-${index}">${platform} · ${phases[phase] ?? labels[step]}</a></th>
      <td>${stats.page.changed} / ${stats.page.pixels}</td><td>${stats.glass.changed} / ${stats.glass.pixels}</td>
      <td>${offsets}</td><td>${reset}</td><td>${physical}</td></tr>`
  }).join('')
  const { exact, expected, missing, duplicates } = frameCoverage(results, Object.keys(phases))
  const absent = missing.length ? '<p>未采集到 ' + missing.join('、') + '</p>' : ''
  const repeated = duplicates.length ? '<p>重复采集 ' + duplicates.join('、') + '</p>' : ''
  return `<h2>独立 DPR 1 历史口径 · 整页零差异 ${exact} / ${expected}</h2>${absent}${repeated}
    <p>采样时间和逻辑像素复位差异按 H5 / 原生排列。返回首页时对比首次进入的整页，松手复位时对比手势前的底栏。最后一列直接检查模拟器原图的底栏。采样时间从各阶段开始计算，四个采样点无法证明整段动画逐帧一致。</p>
    <div style="overflow-x:auto"><table style="white-space:nowrap"><thead><tr><th>画面</th>
    <th>整页差异 / 总像素</th><th>底栏差异 / 总像素</th><th>采样时间（毫秒）</th><th>各自复位差异（逻辑像素）</th><th>原生底栏复位差异（物理像素）</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`
}
