import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { effectScope, nextTick, ref } from 'vue'
import { usePickerSearch } from '../../packages/mobile-core/src/composables/lists/picker-search.ts'

function createPicker(t, initiallyOpen = false) {
  const open = ref(initiallyOpen)
  const group = ref('a')
  const reads = []
  const scope = effectScope()
  const picker = scope.run(() => usePickerSearch(open, {
    scope: [() => group.value],
    read(term, offset) {
      const { promise, resolve, reject } = Promise.withResolvers()
      reads.push({ term, offset, resolve, reject })
      return promise
    },
    explain: () => 'retry',
  }))
  t.after(() => scope.stop())
  return { ...picker, open, group, reads, scope }
}

test('a new search invalidates old options before the debounced event arrives', async t => {
  const list = createPicker(t, true)
  assert.equal(list.reads.length, 1)
  list.term.value = ' a '
  const query = list.search('a')
  await list.search('a')
  assert.equal(list.reads.length, 2)
  assert.equal(list.reads[1].term, 'a')
  list.term.value = 'ab'
  list.reads[1].resolve({ records: [{ id: '1' }], next: 1 })
  await query
  assert.equal(list.busy.value, true)
  assert.deepEqual(list.records.value, [])
  await list.search('a')
  await list.append(true)
  assert.equal(list.reads.length, 2)
  const updated = list.search('ab')
  list.reads[2].resolve({ records: [{ id: '2' }], next: null })
  await updated
  list.reads[0].reject({ status: 403 })
  await settle()
  list.term.value = ' ab  '
  assert.equal(list.busy.value, false)
  assert.deepEqual(list.records.value, [{ id: '2' }])
  assert.equal(list.error.value, '')
})

test('only authorized rows survive a failed append, with explicit retry and stable ordering', async t => {
  const list = createPicker(t, true)
  list.reads[0].resolve({ records: [{ id: '1' }, { id: '2' }], next: 5 })
  await settle()
  const initialKey = list.autoKey.value
  const more = list.append(true)
  assert.equal(list.reads[1].offset, 5)
  assert.equal(list.moreBusy.value, true)
  assert.equal(list.busy.value, false)
  await list.append(true)
  list.reads[1].reject({ status: 503 })
  await more
  assert.equal(list.moreError.value, 'retry')
  assert.equal(list.records.value.length, 2)
  await list.append(true)
  assert.equal(list.reads.length, 2)
  const retry = list.append()
  assert.equal(list.reads[2].offset, 5)
  list.reads[2].resolve({ records: [{ id: '1', updated: true }, { id: '3' }], next: 8 })
  await retry
  assert.deepEqual(list.records.value, [{ id: '1', updated: true }, { id: '2' }, { id: '3' }])
  assert.notEqual(list.autoKey.value, initialKey)
  const revoked = list.append()
  list.reads[3].reject({ status: 403 })
  await revoked
  assert.deepEqual(list.records.value, [])
  assert.equal(list.next.value, null)
  assert.equal(list.error.value, 'retry')
})

test('switching scope, dismissal and disposal invalidate previous requests and keyboard state', async t => {
  const list = createPicker(t)
  await list.search('')
  await list.reload()
  assert.equal(list.reads.length, 0)
  list.open.value = true
  await nextTick()
  list.keyboard.value = 240
  list.term.value = 'x'
  const previous = list.search('x')
  list.group.value = 'b'
  await nextTick()
  assert.equal(list.reads.length, 3)
  assert.equal(list.keyboard.value, 0)
  assert.equal(list.term.value, '')
  list.reads[1].resolve({ records: [{ id: 'x' }], next: null })
  await previous
  assert.equal(list.busy.value, true)
  list.open.value = false
  await nextTick()
  list.reads[2].resolve({ records: [{ id: 'y' }], next: null })
  list.reads[0].reject({ status: 0 })
  await settle()
  assert.deepEqual(list.records.value, [])
  assert.equal(list.error.value, '')
  assert.equal(list.busy.value, false)
  list.open.value = true
  await nextTick()
  list.scope.stop()
  list.reads[3].resolve({ records: [{ id: 'z' }], next: null })
  await settle()
  assert.deepEqual(list.records.value, [])
})

test('refreshes preserve the active query, replace old pages, and ignore stale completion', async t => {
  const list = createPicker(t, true)
  list.reads[0].resolve({ records: [{ id: '1' }], next: 1 })
  await settle()
  const initialKey = list.autoKey.value
  const interrupted = list.reload(true)
  const current = list.reload(true)
  list.reads[1].resolve({ records: [], next: null })
  await interrupted
  assert.equal(list.refreshing.value, true)
  list.reads[2].reject({ status: 408 })
  await current
  assert.equal(list.refreshing.value, false)
  assert.equal(list.error.value, 'retry')
  assert.deepEqual(list.records.value, [{ id: '1' }])
  await list.append(true)
  assert.equal(list.reads.length, 3)
  const retry = list.reload()
  list.reads[3].resolve({ records: [{ id: '2' }], next: 1 })
  await retry
  assert.notEqual(list.autoKey.value, initialKey)
  assert.equal(list.error.value, '')
  assert.deepEqual(list.records.value, [{ id: '2' }])
})

test('a repeated cursor or invalid row cannot start an infinite chain of loads', async t => {
  const list = createPicker(t, true)
  list.reads[0].resolve({ records: [{ id: '1' }], next: 1 })
  await settle()
  const duplicate = list.append(true)
  list.reads[1].resolve({ records: [{ id: '2' }], next: 1 })
  await duplicate
  assert.equal(list.error.value, 'retry')
  assert.equal(list.next.value, null)
  const invalid = list.reload()
  list.reads[2].resolve({ records: [{ id: ' ' }], next: 4 })
  await invalid
  assert.equal(list.error.value, 'retry')
  const empty = list.reload()
  list.reads[3].resolve({ records: [], next: 5 })
  await empty
  assert.equal(list.next.value, null)
  await list.append(true)
  assert.equal(list.reads.length, 4)
})
