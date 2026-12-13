import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/iso-calendar-date.ts', import.meta.url),'utf8')
const js = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText
const { isIsoCalendarDate, calendarCursor, localIsoCalendarDate, calendarBounds } = await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))

const now = new Date(2026,11,13,0,20)
test('calendar values are strict dates, never timestamps or normalized impossible days', () => {
  for (const valid of ['1000-01-01','2000-02-29','2028-02-29','9999-12-31']) {
    assert.equal(isIsoCalendarDate(valid),true)
  }
  for (const invalid of [null,undefined,0,{},'','2026-2-1','2026-02-29','2026-09-31','1900-02-29',
    '2026-00-01','2026-01-00','2026-13-01','2026-12-13T00:00:00Z',' 2026-12-13']) {
    assert.equal(isIsoCalendarDate(invalid),false)
  }
})
test('local calendar day survives picker roundtrip and all-day constraints', () => {
  const cursor=(value,min,max)=>localIsoCalendarDate(calendarCursor(value,min,max,now))
  assert.equal(cursor(''),'2026-12-13')
  assert.equal(cursor('invalid'),'2026-12-13')
  assert.equal(cursor('2024-02-29'),'2024-02-29')
  assert.equal(cursor('2026-01-01','2026-05-01'),'2026-05-01')
  assert.equal(cursor('2027-02-01',undefined,'2026-12-31'),'2026-12-31')
  assert.equal(cursor('2026-08-09','2026-08-09','2026-08-09'),'2026-08-09')
})
test('long-term values roundtrip, including dates beyond the ordinary chooser bounds', () => {
  for (const day of ['1860-12-31','2028-02-29','2035-08-09','2200-01-01']) {
    assert.equal(localIsoCalendarDate(calendarCursor(day,undefined,undefined,now)),day)
  }
  assert.equal(calendarCursor('', '2035-01-01','2026-01-01',now),undefined)
  assert.deepEqual(calendarBounds(undefined,undefined,true,now,'2035-03-01'),{min:'1900-01-01',max:'2026-12-13'})
  assert.deepEqual(calendarBounds('2000-06-13','2036-08-09',false,now),{min:'2000-06-13',max:'2036-08-09'})
})
