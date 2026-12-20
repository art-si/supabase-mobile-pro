import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { installWindowTheme } from '../android/window-theme.mjs'

for (const role of ['driver', 'shipper']) {
  test(`Android ${role} registers the window theme once before WebView creation`, t => {
    const main = mkdtempSync(join(tmpdir(), 'android-theme-'))
    t.after(() => rmSync(main, { recursive: true, force: true }))
    const namespace = 'com.artsi.tms.' + role + '.debug'
    const java = join(main, 'java', ...namespace.split('.'))
    mkdirSync(java, { recursive: true })
    mkdirSync(join(main, 'res', 'values'), { recursive: true })
    const activity = join(java, 'MainActivity.java')
    const existing = role === 'driver' ? '' : 'public void onCreate(android.os.Bundle state) { super.onCreate(state); restore(); }'
    writeFileSync(activity, `package ${namespace};\npublic class MainActivity extends BridgeActivity {${existing}}`)
    installWindowTheme(main, namespace)
    installWindowTheme(main, namespace)
    const code = readFileSync(activity, 'utf8')
    assert.equal(code.match(/registerPlugin\(MobileWindowTheme.class\);/g)?.length, 1)
    assert.match(code, /registerPlugin\(MobileWindowTheme.class\);\s*super\.onCreate\(state\)/)
    if (existing) assert.match(code, /restore\(\)/)
    const plugin = readFileSync(join(java, 'MobileWindowTheme.java'), 'utf8')
    assert.ok(plugin.startsWith('package ' + namespace + ';'))
    const styles = readFileSync(join(main, 'res', 'values', 'window_themes.xml'), 'utf8')
    const scss = readFileSync(new URL('../../packages/mobile-core/src/styles/workbench.scss', import.meta.url), 'utf8')
    for (const mode of ['Light', 'Dark']) {
      const color = scss.split('$' + mode.toLowerCase() + ': (')[1].match(/canvas: (#[a-f0-9]{6})/i)[1]
      const style = styles.split('name="MobileWindow' + mode + '"')[1].split('</style>')[0]
      assert.ok(style.toLowerCase().includes(color.toLowerCase()))
    }
  })
}
