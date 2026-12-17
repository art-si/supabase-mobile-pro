import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { createRequire } from 'node:module'
import { normalizeScopedWxss, prepareWeixinView } from '../mobile-weixin-view.mjs'

test('wcsc accepts scoped child selectors without changing declarations or scope', () => {
  const require = createRequire(import.meta.url)
  const { parse } = createRequire(require.resolve('vite/package.json'))('postcss')
  const source = '.filters>*.data-v-123,.other > *.data-v-123{flex:1 1 calc(var(--unit) * 10);content:"*.data-v-test"}'
  const expected = source.replaceAll('*.data-v-123', '.data-v-123')
  assert.equal(normalizeScopedWxss(source, parse), expected)
  assert.equal(normalizeScopedWxss('.a>*{color:red}', parse), '.a>*{color:red}')
})

const compile = (source, file = 'src/pages/sample.vue') => prepareWeixinView(source, file, parse)
const page = (setup, condition) =>
  `<script setup lang="ts">\n${setup}\n</script>\n<template><view ${condition} /></template>`

test('WeChat rejects raw theme and store conditions before setData traverses them', () => {
  const theme = 'const theme = computed(() => ready.value ? usePageTheme() : undefined)'
  assert.throws(() => compile(page(theme, 'v-if="theme"')), /sample.vue:4 .*setData/)
  assert.throws(() => compile(page('const profile = useProfileStore()', 'v-show="profile"')), /setData/)
  assert.doesNotThrow(() => compile(page(theme, 'v-if="theme?.preset"')))
  assert.doesNotThrow(() => compile(page('const id = useProfileStore().id', 'v-if="id"')))
})

test('isolated action styles cross the virtual host only when scoped', () => {
  const input = `<script setup>defineOptions({options:{styleIsolation: 'apply-shared'}})</script>
<template><MobileAction class="try" /></template>
<style scoped>.try.mobile-action { display: flex; }</style>`
  assert.match(compile(input), /styleIsolation: 'shared'/)
  assert.equal(compile(input.replace('style scoped','style')), undefined)
  assert.equal(compile(input + '<style>.button { color: red }</style>'), undefined)
  assert.equal(compile(input, 'src/uni_modules/button.vue'), undefined)
  assert.equal(compile(input, 'src/Test.vue?type=template'), undefined)
  assert.equal(compile(input.replace('.mobile-action', '.other')), undefined)
})

test('primary pending buttons stay readable and keep real disabled semantics', () => {
  const component = name => readFileSync(new URL('../../packages/mobile-core/src/components/' + name + '.vue', import.meta.url), 'utf8')
  const source = component('MobileAction')
  assert.match(source, /:disabled="disabled \|\| undefined"/)
  assert.match(source, /mobile-action--disabled\.mobile-action--primary\s*\{[^}]*background-color: var\(--mobile-action-primary-fill/)
  assert.match(source, /mobile-action--disabled\.mobile-action--busy\s*\{ opacity: 1/)
  assert.match(compile(component('MobileAssistantWelcome')), /styleIsolation: 'shared'/)
  assert.match(compile(component('MobileLogin')), /styleIsolation: 'shared'/)
  assert.match(component('MobileLoadingStatus'), /mobile-loading-status--stacked\s*\{\s*flex-direction: column/)
})

test('WeChat slotted auth actions and conversation prompts retain their H5 styles', () => {
  const component = name => readFileSync(new URL('../../packages/mobile-core/src/components/' + name + '.vue', import.meta.url), 'utf8')
  assert.match(component('MobileAuthSupport'), /\.mobile-auth-support__stage\s*\{[^}]*--mobile-workspace-action-height:\s*var\(--mobile-auth-submit-height/)
  const conversation = component('MobileConversation')
  assert.match(compile(conversation) ?? conversation, /styleIsolation: 'shared'/)
  assert.doesNotMatch(conversation, /--mobile-header-accessory-background:\s*transparent/)
})
