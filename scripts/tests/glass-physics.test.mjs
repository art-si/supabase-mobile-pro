import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/glass-physics.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
} })
const physics = {}
new Function('exports', js.outputText)(physics)
const { createLens, releaseTab, rubberBand } = physics

test('projection never skips a tab on a short flick and respects both rails', () => {
  for (const last of [2, 3]) {
    assert.equal(releaseTab(.2, 4, last), 1)
    assert.equal(releaseTab(.7, -3, last), 0)
    assert.equal(releaseTab(-1, -40, last), 0)
    assert.equal(releaseTab(last + 1, 40, last), last)
    assert.equal(releaseTab(1, 40, last), 1)
    assert.equal(rubberBand(1.75, last), 1.75)
    assert.ok(rubberBand(-20, last) >= -.21)
    assert.ok(rubberBand(last + 20, last) <= last + .21)
  }
})

test('a moving lens inherits momentum on reversal then comes completely to rest', () => {
  const motion = createLens(0)
  for (let i = 0; i < 4; i++) motion.step(2, true, 1 / 60)
  assert.ok(motion.lift.value > 0 && motion.jelly.value > 0)
  const before = motion.x.value
  motion.step(0, true, .001)
  assert.ok(motion.x.value > before)
  for (let i = 0; i < 240; i++) motion.step(0, false, 1 / 60)
  for (const s of [motion.x, motion.lift, motion.jelly]) assert.deepEqual(s, { value: 0, velocity: 0 })
  assert.equal(motion.step(0, false, .05), false)
})

test('settling remains bounded at 20, 60 and 120 frames per second', () => {
  for (const hz of [20, 60, 120]) {
    const lens = createLens(3)
    for (let i = 0; i < 4 * hz; i++) {
      lens.step(0, false, 1 / hz)
      assert.ok(lens.x.value >= -.05 && lens.x.value <= 3)
    }
    assert.equal(lens.x.value, 0)
    assert.equal(lens.jelly.value, 0)
  }
})
