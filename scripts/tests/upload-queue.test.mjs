import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as tick } from 'node:timers/promises'
import { createUploadQueue } from '../../packages/mobile-core/src/utils/media/upload/upload-queue.ts'

test('invalid concurrency cannot stall or silently unbound uploads', () => {
  for (const limit of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => createUploadQueue(assert.fail, limit), RangeError)
  }
})

test('same-tick cancellation skips dispatch and releases the slot for a replacement', async () => {
  const seen = []
  const queue = createUploadQueue(async item => { seen.push(item.path) }, 1)
  queue.enqueue({ key: 'x', path: 'removed' })
  queue.remove('x')
  queue.enqueue({ key: 'x', path: 'cleared' })
  queue.clear()
  queue.enqueue({ key: 'x', path: 'kept' })
  queue.enqueue({ key: 'x', path: 'duplicate' })
  await tick()
  assert.deepEqual(seen, ['kept'])
  assert.deepEqual(queue.clear(), [])
})

test('a broken abort listener cannot block teardown or erase a new job', async () => {
  const events = []
  const queue = createUploadQueue(async (item, signal) => {
    events.push(item.key)
    if (item.key !== 'old') return
    await new Promise(resolve => {
      signal.addEventListener('abort', () => { throw new Error('bridge failure') })
      signal.addEventListener('abort', () => { queue.enqueue({ key: 'new' }); resolve() })
    })
  }, 1)
  queue.enqueue({ key: 'old' })
  queue.enqueue({ key: 'waiting' })
  await tick()
  assert.deepEqual(queue.clear().map(item => item.key), ['old', 'waiting'])
  await tick()
  assert.deepEqual(events, ['old', 'new'])
})
