import assert from 'node:assert/strict'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { coreSource, coreSourcePath, mobileCoreFiles } from '../mobile-core-source.mjs'

const { calendarHours, createGlassPreview, previewDateTime } = await import(pathToFileURL(coreSourcePath('glass-preview.ts')))
const { useGlassPreview } = await import(pathToFileURL(coreSourcePath('useGlassPreview.ts')))

test('calendar previews show the local weekday when a native formatter ignores the options', () => {
  const day = new Date(2027, 0, 1, 12)
  day.toLocaleDateString = () => 'Fri Jan 01 2027'
  assert.equal(createGlassPreview(day).card.label, '星期五')
  day.setDate(3)
  day.toLocaleDateString = () => '2027/1/3'
  assert.equal(createGlassPreview(day).card.label, '星期日')
  day.toLocaleDateString = () => 'dimanche'
  assert.equal(createGlassPreview(day).card.label, 'dimanche')
})

test('Vapor gallery mounts and formats the reel without a locale API', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'uni')
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'uni', descriptor)
    else delete globalThis.uni
  })
  const today = new Date(2027, 0, 1, 12)
  today.toLocaleDateString = () => 'Fri Jan 01 2027'
  globalThis.uni = {}
  assert.equal(createGlassPreview(today).card.label, '星期五')
  assert.ok(previewDateTime('2027-01-01', '12:15'))
  assert.equal(previewDateTime('', '12:15'), '')
  assert.equal(previewDateTime('2027-01-01', ''), '')
  t.mock.method(Date.prototype, 'toLocaleString', () => 'Mon Jan 04 2027 09:00:00 GMT+0800 (CST)')
  t.mock.method(Date.prototype, 'toLocaleDateString', () => 'Mon Jan 04 2027')
  assert.equal(previewDateTime('2027-01-04', '09:00'), '1月4日星期一 9:00')
  globalThis.uni = { getAppBaseInfo: () => ({ appLanguage: 'en-US' }) }
  assert.equal(previewDateTime('2027-01-04', '09:00'), 'Monday, January 4 at 9:00 AM')
  today.toLocaleDateString = () => { throw Error('unsupported formatter') }
  assert.equal(createGlassPreview(today).card.label, 'Friday')
  globalThis.uni = { getAppBaseInfo: () => { throw Error('bridge unavailable') } }
  assert.equal(createGlassPreview(today).card.label, '星期五')
  assert.ok(previewDateTime('2027-01-01', '12:15'))
})

test('upstream comparison content is kept out of the shipped control source', async () => {
  const { reactExampleContent } = await import('../fixtures/glass/react-documentation.ts')
  const { messages, palette, transition } = reactExampleContent
  const labels = [messages.title, messages.tips[0][0], messages.successHint, palette.hint, transition.hint]
  assert.ok(labels.every(label => typeof label === 'string' && label.length > 8))
  for (const id of mobileCoreFiles().keys()) {
    if (id.startsWith('vendor/') || !/\.(?:ts|u?vue|js)$/.test(id)) continue
    const source = coreSource(id)
    assert.ok(!labels.some(label => source.includes(label)), 'Comparison text in ' + id)
  }
})

test('the preview counter uses the current calendar, including leap days and year rollover', () => {
  assert.deepEqual(calendarHours(new Date(2024, 1, 29)), {
    day: '24', week: '168', month: '696', year: '8784',
  })
  assert.equal(calendarHours(new Date(2025, 1, 1)).month, '672')
  assert.equal(calendarHours(new Date(2025, 11, 31)).month, '744')
  assert.equal(calendarHours(new Date(2025, 11, 31)).year, '8760')
})

test('preview input stays in its own instance and the volume control respects its limits', () => {
  const a = useGlassPreview()
  a.name.value = '标题'
  a.destination.value = '杭州'
  const b = useGlassPreview()
  assert.equal(b.name.value, '')
  assert.equal(b.destination.value, '')
  a.volume.value = 99
  a.changeVolume('增大')
  assert.equal(a.volume.value, 100)
  a.volume.value = 1
  a.changeVolume('减小')
  assert.equal(a.volume.value, 0)
  a.changeVolume('重置')
  assert.equal(a.volume.value, b.volume.value)
})

test('gallery cards and counter use the same local date at month and year boundaries', () => {
  for (const date of [new Date(2024, 1, 29), new Date(2025, 11, 31), new Date(2026, 0, 1)]) {
    const { counter, card, ring, bar } = createGlassPreview(date)
    assert.deepEqual(counter.values, calendarHours(date))
    assert.equal(counter.unit, 'h')
    assert.equal(card.title, 'Calendar')
    assert.equal(card.value, String(date.getDate()))
    assert.equal(card.note, [date.getFullYear(), date.getMonth() + 1].join(' · '))
    assert.equal(card.label, date.toLocaleDateString(undefined, { weekday: 'long' }))
    assert.equal(Number(ring.value) / Number(ring.max), 0.7)
    assert.equal(bar.value, '38%')
  }
})
