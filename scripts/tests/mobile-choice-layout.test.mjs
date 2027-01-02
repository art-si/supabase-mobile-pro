import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextTick, ref, watch } from 'vue'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

test('the city footer uses the same centered full-width clear action on web and Vapor', () => {
  const source = coreSource('components/MobileCityPicker.vue')
  const buttons = [...source.matchAll(/<MobileAction\b[^>]*class="mobile-city-picker__clear"[^>]*>[\s\S]*?<\/MobileAction>/g)]
  assert.equal(buttons.length, 2)
  assert.equal(buttons[0][0], buttons[1][0])
  assert.match(buttons[0][0], /variant="link"[^>]+\bblock\b[^>]+@click="choose\(''\)"/)
  assert.match(source, /\.mobile-city-picker__clear\.mobile-action\s*\{[^}]*justify-content:\s*center;[^}]*min-height:\s*48px/)
  assert.doesNotMatch(source, /\.mobile-city-picker__clear\.mobile-action\s*\{[^}]*justify-content:\s*flex-start/)
})

test('a city list requests the first row again after each level change or search, unless dismissed', async () => {
  const source = coreSource('components/MobileCityPicker.vue')
  const code = source.slice(source.indexOf('const listId'), source.indexOf('const districtMode'))
  const bind = Function('ref', 'watch', 'nextTick', 'provinceId', 'cityId', 'keyword', 'opened', 'triggerId',
    code + '\nreturn scrollTarget')
  const province = ref(''), city = ref(''), query = ref(''), open = ref(true)
  const target = bind(ref, watch, nextTick, province, city, query, open, 'region')
  const changes = []
  watch(target, value => changes.push(value), { flush:'sync' })
  const reset = async (field, value) => {
    field.value = value
    await nextTick()
    await nextTick()
  }
  await reset(province, 'province-a')
  await reset(city, 'city-a')
  await reset(query, 'term')
  await reset(query, '')
  assert.deepEqual(changes, ['region-options', '', 'region-options', '', 'region-options', '', 'region-options'])
  city.value = ''
  await nextTick()
  open.value = false
  await nextTick()
  assert.equal(target.value, '')
  assert.equal(source.match(/:body-scroll-target="scrollTarget"/g).length, 2)
  assert.equal(source.match(/:id="listId"/g).length, 2)
})

test('pairs in dynamically mounted cards wrap using both live flex bases, without a first-frame width query', () => {
  const source = coreSource('components/MobileActionPair.vue')
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const script = glassScript(source.split('</script>')[0], target)
    assert.doesNotMatch(script, /createSelectorQuery/)
    assert.match(script, /import MobileControlRow /)
  }
  assert.match(source, /:has-action="!single"/)
  for (const column of ['field', 'action']) {
    const basis = source.match(new RegExp(':' + column + '-basis="([^"]+)"'))[1]
    const pixels = Function('compact', 'return ' + basis)
    assert.equal(pixels(false), 136)
    assert.equal(pixels(true), 96)
  }
  assert.match(source, /:field-grow="1" :action-grow="1"/)
})
