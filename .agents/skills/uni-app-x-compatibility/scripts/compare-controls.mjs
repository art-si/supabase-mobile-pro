import { readFileSync } from 'node:fs'

// Compare rendered rectangles in logical pixels. Normalize the start of this
// group, since the host's status bar and menu capsule can move the whole form.
function readControls(path) {
  const controls = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  if (!Array.isArray(controls) || !controls.length) throw Error('Expected a non-empty list of controls')
  return controls
}

function readGroup(path) {
  const rows = readControls(path).map((item, index) => {
    const { width, height } = item.size ?? item
    const x = item.offset?.left ?? item.x
    const top = item.offset?.top ?? item.top
    const raw = item.radius ?? item.r
    const radius = typeof raw === 'string' && /^\d+(?:\.\d+)?px$/.test(raw) ? parseFloat(raw) : raw
    if (![x, top, width, height, radius].every(Number.isFinite) || width <= 0 || height <= 0 || radius < 0) {
      throw Error(path + ' contains an invalid rectangle or radius at index ' + index)
    }
    return { x, top, width, height, radius: Math.min(radius, height / 2, width / 2) }
  })
  return rows.map(row => ({ ...row, top: row.top - rows[0].top }))
}

// Icon bounds are measured from the center, not the top-left corner.
// Compare within each screen so different viewport widths are allowed.
function checkCenters(file) {
  const items = readControls(file)
  if (items.length < 2) throw Error('Expected a reference and an icon in ' + file)
  const diffs = []
  for (const [index, item] of items.entries()) {
    const { x, y, width, height, axis = 'xy' } = item
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 ||
        !['xy', 'x', 'y'].includes(axis) || (index === 0 && axis !== 'xy')) {
      throw Error(file + ' contains invalid center data at index ' + index)
    }
    for (const key of axis) {
      const delta = item[key] - items[0][key]
      if (Math.abs(delta) > 1) diffs.push({ index, key, delta })
    }
  }
  console.log(JSON.stringify({ file, count: items.length, diffs }))
  if (diffs.length) process.exitCode = 1
}

const [baseFile, ...targets] = process.argv.slice(2)
if (!targets.length) throw Error('Usage: node compare-controls.mjs [--centers | h5.json] target.json [target2.json]')
const baseline = baseFile === '--centers' ? null : readGroup(baseFile)
for (const file of targets) {
  if (!baseline) {
    checkCenters(file)
    continue
  }
  const measured = readGroup(file)
  if (measured.length !== baseline.length) throw Error('Different control counts in ' + file)
  const diffs = []
  for (const [index, control] of baseline.entries()) {
    for (const [key, expected] of Object.entries(control)) {
      const actual = measured[index][key]
      if (Math.abs(actual - expected) > 1) diffs.push({ index, key, expected, actual })
    }
  }
  console.log(JSON.stringify({ file, count: measured.length, diffs }))
  if (diffs.length) process.exitCode = 1
}
