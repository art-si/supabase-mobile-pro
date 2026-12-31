import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import Zip from 'adm-zip'
import { proFontDigests, verifyBundledFonts } from '../check-native-fonts.mjs'

test('Pro font profiles use the same two icon fonts and separate body weights', () => {
  const apk = proFontDigests('android')
  const hap = proFontDigests('harmony')
  const tms = proFontDigests('tms-sc')
  assert.equal(Object.keys(apk).length, 2)
  assert.equal(Object.keys(hap).length, 5)
  assert.equal(Object.keys(tms).length, 11)
  for (const name of ['mobile-pro-icons.ttf', 'wd-icons.ttf']) {
    assert.equal(apk[name], hap[name])
    assert.equal(apk[name], tms[name])
  }
  assert.throws(() => proFontDigests(undefined), /typography profile/)
})

for (const [platform, host] of [['android', 'assets'], ['harmony', 'resources/resfile/uni-app-x']]) {
  test(host + ' checks the exact packaged fonts, not plugins, stale exports or duplicate names', () => {
    const zip = new Zip()
    const prefix = host + '/apps/__UNI__TEST/www/'
    const path = prefix + 'static/fonts/wd-icons.ttf'
    const body = Buffer.from('icon font')
    const expected = { 'wd-icons.ttf': createHash('sha256').update(body).digest('hex') }
    const check = archive => verifyBundledFonts(archive, '__UNI__TEST', expected, platform)
    const backup = new Zip()
    backup.addFile('backup/' + prefix + 'app-service.js', Buffer.from('app'))
    backup.addFile('backup/' + path, body)
    assert.throws(() => check(backup), /one native app-service/)
    zip.addFile(prefix + 'app-service.js', Buffer.from('app'))
    zip.addFile(path.replace('__UNI__TEST', '__UNI__OTHER'), body)
    assert.throws(() => check(zip), /wd-icons.ttf/)
    zip.addFile(path, Buffer.from('old icons'))
    assert.throws(() => check(zip), /stale native font/)
    zip.addFile(path, body)
    assert.deepEqual(check(new Zip(zip.toBuffer())), expected)
    assert.throws(() => check({ getEntries: () => [...zip.getEntries(), zip.getEntry(path)] }), /duplicate/)
    zip.addFile('another/' + prefix + 'app-service.js', Buffer.from('another app'))
    assert.throws(() => check(zip), /one native app-service/)
  })
}
