import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'

const source = coreSource('glass-toasts.ts')
const { outputText } = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
function fixture(t) {
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1})
  const exports = {}
  runInNewContext(outputText, {
    exports, Date, setTimeout, clearTimeout,
    require:() => ({...vue,onBeforeUnmount:vue.onScopeDispose})
  })
  const scope = vue.effectScope()
  const message = vue.ref('')
  const props = vue.reactive({sequence:0,duration:5000})
  const queue = scope.run(()=>exports.useGlassToasts(message,props))
  const send = async text => {
    props.sequence++
    message.value = text
    await vue.nextTick()
  }
  t.after(()=>scope.stop())
  return {...queue,send,props,message,advance:ms=>t.mock.timers.tick(ms)}
}

test('repeated copies stack independently, queued cards wait for a visible slot',async t=>{
  const {cards,send,advance,dismiss}=fixture(t)
  for(let i=0;i<4;i++) await send('same')
  assert.deepEqual(Array.from(cards.value,c=>c.id),[4,3,2])
  advance(4200)
  dismiss(3)
  assert.deepEqual(Array.from(cards.value,c=>c.id),[4,2,1])
  advance(800)
  assert.deepEqual(Array.from(cards.value,c=>c.id),[1])
  advance(4200)
  assert.equal(cards.value.length,0)
})
test('overlapping uploads update their own card and never revive a dismissed one', async t => {
  const { cards, send, message, props, dismiss, advance } = fixture(t)
  props.kind = 'loading'
  await send('Upload A')
  await send('Upload B')
  props.kind = 'info'
  await send('A new version is ready')
  props.kind = 'success'
  props.sequence = 1
  message.value = 'Photos uploaded'
  await vue.nextTick()
  assert.deepEqual(Array.from(cards.value, card => [card.id,card.text]), [
    [3,'A new version is ready'], [2,'Upload B'], [1,'Photos uploaded']
  ])
  dismiss(2)
  props.sequence = 2
  props.kind = 'error'
  message.value = 'Upload failed'
  await vue.nextTick()
  assert.deepEqual(Array.from(cards.value, card => card.id), [3,1])
  advance(5000)
  assert.equal(cards.value.length,0)
})
test('hover and focus pause independently without renewing a five-second timer',async t=>{
  const {cards,send,advance,hold}=fixture(t)
  await send('Ready')
  advance(3000)
  hold('mouse',true)
  hold('focus',true)
  advance(20000)
  hold('mouse',false)
  advance(9000)
  hold('focus',false)
  advance(1999)
  assert.equal(cards.value.length,1)
  advance(1)
  assert.equal(cards.value.length,0)
})
test('loading updates in place, preserves action identity and clears the whole queue',async t=>{
  const {cards,send,advance,props,message,dismiss,listed}=fixture(t)
  props.kind='loading'
  await send('Working')
  advance(12000)
  assert.equal(cards.value.length,1)
  props.kind='success'
  message.value='Sent'
  await vue.nextTick()
  assert.equal(cards.value[0].id,1)
  assert.equal(cards.value[0].text,'Sent')
  await send('Second')
  listed.value=true
  dismiss(1)
  assert.equal(listed.value,false)
  assert.equal(cards.value[0].text,'Second')
  dismiss()
  assert.equal(message.value,'')
  assert.equal(cards.value.length,0)
})

test('business feedback follows the foreground page and falls back when glass is off', async () => {
  function compile(file) {
    const source = coreSource(file + '.ts')
    return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  }
  const api = {}, system = [], host = {}
  const uni = { showToast: item => system.push(item.title), hideToast: () => system.pop() }
  runInNewContext(compile('notice-host'), { exports: host, uni })
  let events
  runInNewContext(compile('mobile-notice'), {
    exports: api, uni,
    require: name => name === './notice-host' ? host : name === 'vue'
      ? { ...vue, onMounted: fn => { events.mount = fn }, onBeforeUnmount: vue.onScopeDispose }
      : { onPageShow: fn => { events.show = fn }, onPageHide: fn => { events.hide = fn } }
  })
  function page() {
    const hooks = events = {}
    const enabled = vue.ref(true)
    const scope = vue.effectScope()
    const state = scope.run(() => api.usePageNotices(enabled))
    hooks.mount()
    return { ...state, ...hooks, enabled, scope }
  }
  const first = page()
  const saved = { title: '已保存', icon: 'success', duration: 2400 }
  api.showMobileNotice(saved)
  assert.equal(first.notice.value.kind, 'success')
  assert.equal(first.notice.value.duration, 2400)
  api.showMobileNotice(saved)
  assert.equal(first.notice.value.sequence, 2)
  const second = page()
  first.hide()
  assert.equal(first.message.value, '')
  api.showMobileNotice({ title: '操作失败', kind: 'error' })
  assert.equal(second.notice.value.kind, 'error')
  api.hideMobileNotice()
  assert.equal(second.notice.value, undefined)
  assert.equal(second.message.value, '')
  first.show()
  second.scope.stop()
  api.showMobileNotice(saved)
  assert.equal(first.message.value, saved.title)
  first.enabled.value = false
  await vue.nextTick()
  assert.equal(first.notice.value, undefined)
  api.showMobileNotice({ title: '即将打开确认框' })
  api.hideMobileNotice()
  assert.deepEqual(system, [])
  api.showMobileNotice({ title: '普通模式' })
  first.scope.stop()
  api.showMobileNotice({ title: '页面未加载' })
  assert.deepEqual(system, ['普通模式', '页面未加载'])
})
