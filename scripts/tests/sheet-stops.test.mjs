import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

import { effectScope, nextTick, ref, watch, computed } from 'vue'

function load(name, globals = {}) {
  const { outputText } = ts.transpileModule(coreSource(name + '.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const exports = {}
  runInNewContext(outputText, { ...globals, exports })
  return exports
}

test('calendar and time wheels open above the footer and fit the bottom inset', () => {
  const { fittedSheetStop: fit } = load('sheet-stops', { require: () => ({}) })
  assert.equal(fit(755, 560), .75)
  assert.equal(fit(755, 560 + 34), .79)
  assert.equal(fit(640, 560), .9)
  assert.equal(fit(393, 560), .9)
  assert.equal(fit(852, 560), .66)
  assert.equal(fit(1024, 560), .55)
  assert.equal(fit(1480, 560), .38)
  assert.equal(fit(852, 176), .21)
  assert.equal(fit(640, 176), .28)
  assert.equal(fit(1024, 176), .2)
  assert.equal(fit(755, 420), .56)
  assert.equal(fit(0, 560), .75)
})

function fixture(motion = false, viewport, opening = .5) {
  const open = ref(true)
  const changes = []
  const scope = effectScope()
  let cleanup
  const vue = { ref, computed, watch, onBeforeUnmount: fn => { cleanup = fn } }
  const physics = load('glass-physics')
  const { useSheetStops } = load('sheet-stops', {
    require: name => name === 'vue' ? vue : physics,
    uni: { getWindowInfo: () => ({ windowHeight: 800 }) },
    setTimeout, clearTimeout,
  })
  const sheet = scope.run(() => useSheetStops(() => open.value, () => [.9, .5, .75, .75, -1, 1.1],
    () => undefined, point => changes.push(point), () => { open.value = false }, () => opening, () => motion, viewport))
  const touch = y => ({ touches: [{ clientY: y }] })
  const pull = (y, end = true) => {
    sheet.begin(touch(500))
    sheet.move(touch(y))
    if (end) sheet.finish()
  }
  return { open, changes, sheet, pull, dispose() { cleanup(); scope.stop() } }
}

test('an opening height between fixed stops uses the closest height', t => {
  const { sheet, dispose } = fixture(false, undefined, .7)
  t.after(dispose)
  assert.equal(sheet.selected.value, .75)
})

test('the grip moves by the pointer distance inside a reduced content viewport', t => {
  const { sheet, pull, dispose } = fixture(false, height => height - 80)
  t.after(dispose)
  pull(320, false)
  assert.equal(sheet.drag.value, .75)
})

test('sheet grip sorts and deduplicates stops, cycles on tap, and resets on reopening', async t => {
  const { open, changes, sheet, pull, dispose } = fixture()
  t.after(dispose)
  assert.deepEqual([...sheet.points.value], [.5, .75, .9])
  for (const y of [495, 500, 500]) pull(y)
  assert.deepEqual(changes, [.75, .9, .5])
  pull(310)
  assert.equal(sheet.selected.value, .75)
  pull(890)
  assert.equal(open.value, false)
  await nextTick()
  open.value = true
  await nextTick()
  assert.equal(sheet.selected.value, .5)
})

test('a second touch or a close interrupts an in-flight sheet spring', async t => {
  const { open, sheet, pull, dispose } = fixture(true)
  t.after(dispose)
  pull(350)
  assert.ok(sheet.drag.value > .5)
  sheet.begin({ touches: [{ clientY: 0 }, { clientY: 1 }] })
  assert.equal(sheet.drag.value, 0)
  pull(580, false)
  assert.ok(sheet.drag.value > 0)
  open.value = false
  await nextTick()
  assert.equal(sheet.drag.value, 0)
})

test('pulling beyond the top stop does not cycle the drawer back to the bottom', t => {
  const { sheet, pull, dispose } = fixture()
  t.after(dispose)
  pull(100)
  pull(410)
  assert.equal(sheet.selected.value, .9)
  pull(500)
  assert.equal(sheet.selected.value, .5)
})
