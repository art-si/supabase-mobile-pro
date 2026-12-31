import assert from 'node:assert/strict'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { coreSourcePath } from '../mobile-core-source.mjs'

const { calendarHours } = await import(pathToFileURL(coreSourcePath('glass-preview.ts')))
const { useGlassPreview } = await import(pathToFileURL(coreSourcePath('useGlassPreview.ts')))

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
