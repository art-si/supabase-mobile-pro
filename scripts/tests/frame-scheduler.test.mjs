import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrameScheduler } from '../../packages/mobile-core/src/utils/layout/frame-scheduler.ts'

test('repeated requests coalesce, rendering can schedule its next frame, unmount cancels it', async () => {
  let calls = 0
  let ready
  const rendered = new Promise(resolve => { ready = resolve })
  const frame = createFrameScheduler(() => {
    calls++
    if (calls === 1) frame.schedule()
    ready()
  })
  frame.schedule()
  frame.schedule()
  assert.equal(frame.pending, true)
  await rendered
  assert.equal(frame.pending, true)
  frame.cancel()
  assert.equal(frame.pending, false)
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(calls, 1)
})

test('cancel uses the browser API even for a zero frame handle', () => {
  const requested = []
  let cancelled
  globalThis.requestAnimationFrame = fn => requested.push(fn) - 1
  globalThis.cancelAnimationFrame = id => { cancelled = id }
  try {
    const frame = createFrameScheduler(() => {})
    frame.schedule()
    frame.schedule()
    assert.equal(requested.length, 1)
    frame.cancel()
    assert.equal(cancelled, 0)
  } finally {
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  }
})
