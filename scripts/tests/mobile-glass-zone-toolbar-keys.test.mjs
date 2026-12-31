import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
const source=(p)=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')
const group=source('packages/mobile-core/src/components/glass/actions/MobileGlassButtonGroup/index.vue')
const consumer=source('modules/supabase-mobile-fishing/src/components/location/ZoneMapPreview/index.vue')
const implementation=source('packages/mobile-core/src/components/actions/MobileAction/index.vue')

test('the real range-map toolbar explicitly chooses the existing one-owner button policy',()=>{
  const toolbar=consumer.match(/<MobileGlassButtonGroup\b(?:[^>"']|"[^"]*"|'[^']*')*>/)?.[0]||''
  assert.match(toolbar,/native-button-keys/)
  assert.match(toolbar,/label="调整范围地图"/)
  assert.match(group,/nativeButtonKeys\?:boolean/)
  assert.match(group,/<MobileAction[\s\S]*?:native-button-keys="nativeButtonKeys"/)
  assert.match(implementation,/computed\(\(\) => uniOwnsActionKeys && props\.nativeButtonKeys\)/)
})

test('the shared toolbar forwards rather than adding activation keys, leaving disabled gates and roving focus intact',()=>{
  assert.match(group,/:disabled="item\.disabled"/)
  assert.match(group,/@click="\$emit\('action',item\.id\)"/)
  assert.doesNotMatch(group,/@key(?:down|up)/)
  assert.match(group,/bindGlassToolbar/)
  assert.match(consumer,/Math\.max\(8, Math\.min\(19, map\.getZoom\(\) \+ delta\)\)/)
})
