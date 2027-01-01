import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { computed, ref } from 'vue'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const action = coreSource('components/MobileAction.vue')

test('the neutral clear block keeps its press transform and owns only its vertical border', () => {
  const source = action.slice(action.indexOf('const neutralClear ='), action.indexOf('const singleRowCard ='))
  const read = Function('props', 'lens', 'palette', 'pressStyle', 'computed',
    source + '\nreturn { lightFrost, actionStyle }')
  const palette = ref({ '--mobile-glass-track': '#c6c5c9' })
  const press = ref({ transform: 'scale(1.05)', boxShadow: '0 4px 8px #0001' })
  const enabled = ref(true)
  const props = { block:true, glassMaterial:'clear' }
  const {lightFrost, actionStyle} = read(props, enabled, palette, press, computed)
  assert.equal(lightFrost.value, true)
  assert.deepEqual(actionStyle.value, {
    borderTopWidth: '0px', borderBottomWidth: '0px', borderColor: 'transparent',
    backgroundColor: '#ffffff', ...press.value
  })
  const inline = read({...props, block:false}, enabled, palette, press, computed)
  assert.equal(inline.lightFrost.value, true)
  assert.deepEqual(inline.actionStyle.value, {backgroundColor:'rgba(255,255,255,.36)', ...press.value})
  const floating = read({...props, block:false, glassBackdrop:true}, enabled, palette, press, computed)
  assert.deepEqual(floating.actionStyle.value, {
    backgroundColor:'rgba(255,255,255,.42)', backdropFilter:'blur(6px)', ...press.value,
  })
  const cap = read({...props, block:false, nativeSearchClearDiameter:48}, enabled, palette, press, computed)
  assert.equal(cap.actionStyle.value.backgroundColor,'#ffffff')
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.equal(lightFrost.value, false)
  assert.equal(actionStyle.value.backgroundColor, undefined)
  assert.equal(inline.lightFrost.value, false)
  assert.deepEqual(inline.actionStyle.value, press.value)
  palette.value['--mobile-glass-track'] = '#c6c5c9'
  enabled.value = false
  assert.equal(lightFrost.value, false)
  assert.deepEqual(actionStyle.value, press.value)
  enabled.value = true
  for (const change of [{variant:'card'}, {variant:'link'}, {tone:'primary'}, {glassMaterial:'tinted'}, {glassTint:0}, {tone:'danger'}]) {
    const other = read({...props,...change}, enabled, palette, press, computed)
    assert.equal(other.lightFrost.value, false)
    assert.deepEqual(other.actionStyle.value, press.value)
  }
  assert.doesNotMatch(action, /mobile-action__frost/)
  assert.match(action, /<MobileGlassRim\b[^>]*:frost="lightFrost && !glassBackdrop"/)
  const rim = coreSource('components/MobileGlassRim.vue')
  assert.match(rim, /\.glass-rim,\s*\.glass-rim__inner\s*\{[^}]*pointer-events:\s*none/)
})

test('destructive native links keep the same type as adjacent text actions', () => {
  for (const content of ['移除', '<text>移除</text>']) {
    const source = '<template><MobileAction variant="link" tone="danger">' + content + '</MobileAction></template>'
    const output = prepareNativeTemplate(source, 'Remove.vue')
    assert.match(output, /mobile-action__label--link mobile-action__label--danger/)
    assert.doesNotMatch(output, /glass-material=/)
  }
})

test('the time picker cancel action gets the H5 accent while keeping disabled and danger states', () => {
  const picker = coreSource('components/MobileTimePicker.vue')
  const template = prepareNativeTemplate(picker, 'MobileTimePicker.vue')
  assert.match(template, /class="mobile-action__label mobile-action__label--secondary">取消<\/text>/)
  assert.match(template, /class="mobile-action__label mobile-action__label--primary">确定<\/text>/)
  const danger = '<template><MobileAction block glass-material="clear" tone="danger" :disabled="busy">删除</MobileAction></template>'
  const output = prepareNativeTemplate(danger, 'Danger.vue')
  assert.match(output, /mobile-action__label--danger/)
  assert.match(output, /mobile-action__label--disabled/)
  assert.doesNotMatch(output, /mobile-action__label--secondary/)
})

test('explicit native text receives only the clear block default, before authored scoped styling', () => {
  const source = `<template>
    <MobileAction block glass-material="clear">
      <MobileIcon name="search" :size="18" />
      <text class="caption">按名称搜索</text>
      <text style="font-weight:400">轻字重</text>
      <text :style="typed">动态字重</text>
      <view><text>嵌套说明</text></view>
    </MobileAction>
  </template>
  <style scoped>.caption { color:var(--ink); font-size:16px; } .caption + text { font-weight:400; }</style>`
  const native = prepareNativeTemplate(source, 'action.vue')
  const {descriptor, errors} = parse(native)
  assert.deepEqual(errors, [])
  assert.match(descriptor.template.content, /class="mobile-clear-block-label caption"/)
  assert.equal(descriptor.template.content.match(/mobile-clear-block-label/g)?.length, 1)
  assert.match(descriptor.template.content, /style="font-weight:400"/)
  assert.match(descriptor.styles[0].content, /^\.mobile-clear-block-label \{ font-weight: 600; \}$/)
  assert.match(descriptor.styles[1].content, /\.caption \{ color:var\(--ink\); font-size:16px; \}/)
  assert.match(descriptor.styles[1].content, /font-weight:400/)
  const weighted = prepareNativeTemplate(source.replace('font-size:16px;', 'font-weight:450;'), 'action.vue')
  assert.ok(weighted.indexOf('font-weight:450;') > weighted.indexOf('font-weight: 600;'))
  for (const attributes of ['block', 'glass-material="clear"', 'block glass-material="tinted"',
    'block glass-material="clear" variant="row"', 'block glass-material="clear" :tone="tone"']) {
    const custom = `<template><MobileAction ${attributes}><text>更多</text></MobileAction></template>`
    assert.equal(prepareNativeTemplate(custom, 'action.vue'), custom)
  }
})
