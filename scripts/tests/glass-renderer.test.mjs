import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { shareGlassRenderer } from '../mobile-runtime.mjs'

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
