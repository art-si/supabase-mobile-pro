import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

function load(name) {
  const source = coreSource(name + '.ts')
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } })
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}

const { inputMotion, inputShape } = load('glass-input-motion')
const { stepSpring } = load('vendor/liquid-glass/controls/glass/physics')
const joined = { pull: 0, softness: 0, cross: 0, moving: false }
const apart = { pull: 1.25, softness: 0, cross: 1, moving: false }

test('clear lens follows the reference springs through an interrupted separation and merge', () => {
  for (const fps of [30, 60, 90, 120]) {
    const advance = inputMotion(false)
    const reference = { x: 0, v: 0 }
    for (const out of [true, false, true, false]) {
      for (let i = 0; i < fps / 3; i++) {
        stepSpring(reference, Number(out), out ? 5 : 13, out ? .72 : .7, 1 / fps)
        const frame = advance(out, 1 / fps, false)
        assert.equal(frame.pull, Math.max(0, Math.min(1.06, reference.x)) * 1.25)
        assert.ok(frame.cross >= 0 && frame.cross <= 1)
        assert.ok(frame.softness >= 0 && frame.softness <= .34)
      }
    }
    assert.deepEqual(advance(false, 4, false), joined)
  }
})

test('the clear cross waits 150 ms, enters over 300 ms and dissolves over 150 ms', () => {
  const advance = inputMotion(false)
  assert.deepEqual(advance(false, 0, false), joined)
  const delayed = advance(true, .15, false)
  assert.ok(delayed.pull > 0 && delayed.softness > 0)
  assert.equal(delayed.cross, 0)
  const mid = advance(true, .15, false)
  assert.ok(mid.cross > .94 && mid.cross < .96)
  assert.equal(advance(true, .15, false).cross, 1)
  assert.deepEqual(advance(true, 4, false), apart)
  assert.ok(advance(false, .08, false).cross > 0)
  assert.equal(advance(false, .07, false).cross, 0)
  assert.deepEqual(advance(false, 2, false), joined)
})

test('rapid retyping keeps the current cross opacity and both spring coordinates continuous', () => {
  const advance = inputMotion(false)
  const entering = advance(true, .23, false)
  const paused = advance(false, 0, false)
  assert.ok(Math.abs(paused.pull - entering.pull) < 1e-12)
  assert.equal(paused.cross, entering.cross)
  const leaving = advance(false, .07, false)
  assert.ok(leaving.cross < entering.cross)
  const reversed = advance(true, 0, false)
  assert.ok(Math.abs(reversed.pull - leaving.pull) < 1e-12)
  assert.equal(reversed.cross, leaving.cross)
  assert.deepEqual(advance(true, 4, false), apart)
})

test('the neck is limited on the way back and disappears at rest', () => {
  assert.equal(inputShape(0, 0).softness, 0)
  assert.equal(inputShape(.5, 0).softness, .34)
  assert.ok(inputShape(.12, 1).softness < inputShape(.12, 0).softness)
  assert.equal(inputShape(1, 1).softness, 0)
  assert.deepEqual(inputShape(-.1, 0), inputShape(0, 0))
  assert.deepEqual(inputShape(1.3, 1), inputShape(1.06, 1))
})

test('restored values and reduced motion never replay the transition', () => {
  const advance = inputMotion(true)
  assert.deepEqual(advance(true, 0, false), apart)
  advance(false, .055, false)
  assert.deepEqual(advance(false, 0, true), joined)
  assert.deepEqual(advance(true, .001, true), apart)
  assert.deepEqual(advance(true, .001, false), apart)
  assert.deepEqual(advance(false, 0, true), joined)
})