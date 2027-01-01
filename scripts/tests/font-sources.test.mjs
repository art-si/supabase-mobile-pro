import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { collectFontHan, fontApplicationSources } from '../font-sources.mjs'

test('font sources follow the declared typography profile and exclude Note', () => {
  const cwd = resolve(import.meta.dirname, '../../templates/starter')
  const apps = [
    { alias: 'new-app', present: true, cwd },
    { alias: 'note', present: true, cwd },
    { alias: 'absent', present: false, cwd },
  ]
  assert.deepEqual(fontApplicationSources('tms-sc', apps), [join(cwd, 'src')])
  assert.deepEqual(fontApplicationSources('noto-sc', apps), [])
})

test('both subsets collect Han characters from the shared source and retain the starting repertoire', () => {
  for (const profile of ['tms-sc', 'noto-sc']) {
    const han = new Set(['A'])
    collectFontHan(profile, han, [])
    for (const expected of 'A登录') assert.ok(han.has(expected), profile + ' ' + expected)
    han.delete('A')
    for (const char of han) assert.match(char, /^\p{Script=Han}$/u)
  }
})
