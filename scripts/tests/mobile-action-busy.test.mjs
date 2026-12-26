import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileAction.vue', import.meta.url),'utf8').replace(/\r\n/g,'\n')
const implementation = /^function activate\(\) \{[\s\S]*?^\}/m.exec(component)?.[0]

test('Vapor action cards size to their contents with the resolved page inset', () => {
  const card = component.match(/\.mobile-action--card \{[^}]+\}/)?.[0]
  assert.ok(card)
  const native = preprocess(card, { APP: true, VUE3_VAPOR: true }, { type: 'css' })
  assert.match(native, /padding: var\(--mobile-workspace-card-padding, 16px\)/)
  assert.match(native, /min-height: 44px;/)
  assert.doesNotMatch(native, /\s(?:height|max-height|gap):/)
  const web = preprocess(card, { H5: true }, { type: 'css' })
  assert.match(web, /padding: var\(--mobile-action-card-inset, 16px\)/)
  assert.doesNotMatch(web, /min-height:/)
})

test('native card gutters follow wrapping and leave regular control rows alone', () => {
  const control = readFileSync(new URL('../../packages/mobile-core/src/components/MobileControlRow.vue', import.meta.url), 'utf8')
  const card = component.match(/const singleRowCard = computed\(\(\) => (.+)\)/)?.[1]
  const verticalGap = control.match(/const nativeRowGap = computed\(\(\) => (.+)\)/)?.[1]
  assert.ok(card && verticalGap)
  const gap = Function('props', 'singleRowCard', 'return ' + verticalGap)
  const single = Function('props', 'return ' + card)
  for (const [variant, wrap, expected] of [['card', false, 0], ['card', true, 4], ['row', false, 4]]) {
    assert.equal(gap({ gap: 10, rowGap: 4 }, { value: single({ variant, wrap }) }), expected)
  }
  assert.equal(gap({ gap: 12 }, null), 12)
  assert.equal(gap({ gap: 12, rowGap: 0 }, null), 0)
})

test('a loading action ignores repeat pointer and keyboard activation and works again after loading', () => {
  assert.ok(implementation)
  let clicks = 0
  const props = { disabled:false, loading:true }
  const activate = Function('props','emit', implementation+'\nreturn activate')(props, event => {
    assert.equal(event,'click')
    clicks++
  })
  activate(); activate()
  assert.equal(clicks,0)
  props.loading = false
  activate()
  assert.equal(clicks,1)
  props.disabled = true
  activate()
  assert.equal(clicks,1)
})

test('H5 and native mark the busy state and keep the loading-only tab stop', () => {
  for (const tag of ['view', 'button']) {
    const start = component.indexOf('<' + tag + '\n')
    assert.ok(start >= 0)
    const root = component.slice(start, component.indexOf('>', start))
    assert.match(root, /class="mobile-action"/)
    assert.match(root, /:aria-disabled="!!disabled \|\| !!loading"/)
    assert.match(root, /:aria-busy="loading \|\| ariaBusy"/)
    assert.match(root, /:tabindex="disabled \? -1 : 0"/)
    assert.match(root, /@click="activate"/)
    if (tag === 'view') {
      assert.match(root, /@keyup="activateActionKey\(\$event, activate\)"/)
    } else {
      assert.match(root, /@keyup="buttonKeyup"/)
      assert.match(component, /const buttonKeyup = computed\(\(\) => delegateButtonKeys\.value \? undefined :\s*\(event: KeyboardEvent\) => activateActionKey\(event, activate\)\)/)
    }
  }
})
