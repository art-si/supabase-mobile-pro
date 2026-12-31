import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const app = name => 'modules/supabase-mobile-' + name + '/src/'

test('business entry pages and shared module shells keep the assistant scoped to its owning app', () => {
  for (const name of ['platform','tms','vms','smis','wms','hr','mdm','mes','fms','scm','pmis','tms-driver','tms-shipper']) {
    const source = read(app(name)+'pages/'+(name === 'smis' ? 'workbench' : 'home')+'/index.vue')
    assert.doesNotMatch(source, /MobileUsageGuide|AI 使用指南|guideOpen|usage-guide|MobilePendingHome/, name)
  }
  assert.doesNotMatch(read(app('tms-shipper')+'pages/order/index.vue'), /MobileUsageGuide|AI 使用指南|usage-guide/)
  for (const component of ['MobileModulePage','MobileModuleWorkbench']) {
    assert.doesNotMatch(coreSource('components/'+component+'.vue'), /MobileUsageGuide|AI 使用指南|assistant-chat/)
  }
})
