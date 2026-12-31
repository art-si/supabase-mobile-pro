import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { shareGlassRenderer } from '../mobile-runtime.mjs'
import { mobileVueGlass } from '../../packages/mobile-core/glass-kit/vite.mjs'

test('the installed Vue kit shares the H5 lens renderer without requiring its viewport atlas', () => {
  const entry = fileURLToPath(import.meta.resolve('@thegw/liquidglass-vue'))
  const chunk = readFileSync(entry, 'utf8').match(/from "(.\/index-[^"]+\.js)"/)?.[1]
  assert.ok(chunk, 'Review the Vue engine entry point when updating the kit')
  const source = readFileSync(join(dirname(entry), chunk), 'utf8')
  const result = shareGlassRenderer(source)
  assert.match(result, /import \{ getGlassEngine as mobileGlassEngine \}/)
  assert.match(result, /return mobileGlassEngine\(\)/)
  assert.doesNotMatch(result, /hasAttribute\("data-glass-viewport"\)/)
  assert.match(result, /"data-glass-viewport": ""/)
  assert.equal(shareGlassRenderer(result), result)
  for (const incomplete of [source.replaceAll('data-glass-viewport', 'unrecognised'), source + source]) {
    assert.equal(shareGlassRenderer(incomplete), incomplete)
  }
})

test('the Vue 3.4 H5 bridge supplies each compiled template ref with its own writable ref', async () => {
  const plugin = mobileVueGlass()
  const entry = fileURLToPath(import.meta.resolve('@thegw/liquidglass-vue'))
  const transformed = plugin.transform('import { useTemplateRef } from "vue"', entry)
  const bridge = 'virtual:mobile-glass-vue-runtime'
  assert.equal(transformed, "import { useTemplateRef } from '" + bridge + "'")

  const asModule = source => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(source)
  const host = asModule("export { shallowRef } from " + JSON.stringify(import.meta.resolve('vue')))
  const source = plugin.load(plugin.resolveId(bridge)).replaceAll("'vue'", JSON.stringify(host))
  const { useTemplateRef } = await import(asModule(source))
  const first = useTemplateRef('root')
  const second = useTemplateRef('root')
  const element = {}
  first.value = element
  assert.equal(first.value, element)
  assert.equal(second.value, null)
})
