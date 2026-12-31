import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, watch } from 'vue'
import { useOffsetList } from '../../packages/mobile-core/src/composables/lists/offset-list.ts'

function mount(t, read, size) {
  const scope = effectScope()
  t.after(() => scope.stop())
  return scope.run(() => useOffsetList(read, size, String))
}

test('a returning list publishes one complete window and keeps the correct next offset', async t => {
  const offsets = []
  const rows = Array.from({ length: 65 }, (_, i) => ({ id: String(i) }))
  const list = mount(t, async from => {
    offsets.push(from)
    return { records: rows.slice(from, from + 20), total: rows.length }
  }, 20)
  await list.reload()
  await list.append()
  await list.append()
  const counts = []
  t.after(watch(list.records, rows => counts.push(rows.length), { flush: 'sync' }))
  rows[59] = { id: '59', updated: true }
  await list.resume()
  assert.equal(list.records.value[59].updated, true)
  await list.append()
  assert.deepEqual(offsets, [0, 20, 40, 0, 20, 40, 60])
  assert.deepEqual(counts, [60, 65])
  rows.splice(22)
  await list.resume()
  assert.equal(list.records.value.length, 22)
  assert.equal(list.hasMore.value, false)
  await list.reload(true)
  assert.equal(list.records.value.length, 20)
  assert.equal(list.hasMore.value, true)
})

test('resume supersedes an old append and a filter change cancels a later page', async t => {
  const oldAppend = Promise.withResolvers(), lateReturn = Promise.withResolvers()
  let calls = 0
  const list = mount(t, async from => {
    if (++calls === 2) return oldAppend.promise
    if (calls === 6) return lateReturn.promise
    return { records: [{ id: String(from) }], total: 3, overview: calls }
  })
  await list.reload()
  const old = list.append()
  await list.resume()
  oldAppend.resolve({ records: [{ id: 'stale' }], total: 3 })
  await old
  assert.equal(list.records.value.length, 1)
  assert.equal(list.overview.value, 3)
  await list.append()
  const pending = list.resume()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls, 6)
  list.reset()
  lateReturn.resolve({ records: [{ id: 'late' }], total: 3 })
  await pending
  assert.equal(list.records.value.length, 0)
  assert.equal(list.busy.value, false)
})

test('access loss midway through a return clears old rows and summaries', async t => {
  for (const failure of ['denied', 'error']) {
    let checking = false
    const list = mount(t, async from => {
      if (checking && from) {
        if (failure === 'error') throw new Error('revoked')
        return { records: [], total: 0, overview: 'denied' }
      }
      return { records: [{ id: String(from) }], total: 2, overview: 'old' }
    }, 1)
    await list.reload()
    await list.append()
    checking = true
    await list.resume()
    assert.deepEqual(list.records.value, [])
    assert.equal(list.total.value, 0)
    assert.equal(list.busy.value, false)
    assert.equal(list.overview.value, failure === 'denied' ? 'denied' : undefined)
    assert.equal(!!list.error.value, failure === 'error')
  }
})
