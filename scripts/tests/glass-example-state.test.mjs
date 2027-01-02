import { pathToFileURL } from 'node:url'
import { coreSource, coreSourcePath } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'

const preview = await import(pathToFileURL(coreSourcePath('glass-preview.ts')))
const source = coreSource('glass-example-state.ts')
const { outputText } = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
function fixture(t, example, messages) {
  t.mock.timers.enable({apis:['setTimeout']})
  const exports = {}
  const sweeps = []
  const modules = {
    './glass-preview': preview,
    vue:{ ...vue, onBeforeUnmount:vue.onScopeDispose },
    './glass-sweep':{ useGlassSweep:() => async (id, change, direction, colors, work) => {
      sweeps.push({id,direction,colors})
      await work
      change()
    } },
  }
  runInNewContext(outputText, {
    exports, setTimeout, clearTimeout, setInterval, clearInterval,
    require:name => modules[name],
  })
  const scope = vue.effectScope()
  const state = scope.run(() => exports.useGlassExampleState(example, messages))
  const stop = () => scope.stop()
  t.after(stop)
  return { ...state, sweeps, stop, advance:ms => t.mock.timers.tick(ms) }
}

test('the date reel first announces a changed value and never its default', async t => {
  const { dateISO, timeISO, when } = fixture(t, 'glass-date-reel-basic')
  await vue.nextTick()
  assert.equal(when.value, '')
  dateISO.value = '2027-01-04'
  timeISO.value = '10:15'
  await vue.nextTick()
  assert.equal(when.value, preview.previewDateTime('2027-01-04', '10:15'))
  timeISO.value = ''
  await vue.nextTick()
  assert.equal(when.value, '')
})

test('an alert remembers the opt-out only after confirmation, never after cancel', t => {
  const { removeSample, confirmRemoval, editing, removed, suppress } = fixture(t,'glass-dialog-alert')
  removeSample()
  assert.equal(editing.value,true)
  suppress.value = true
  editing.value = false
  removeSample()
  assert.equal(editing.value,true)
  assert.equal(removed.value,false)
  suppress.value = false
  confirmRemoval()
  editing.value = false
  assert.equal(removed.value,true)
  removeSample()
  assert.equal(removed.value,false)
  removeSample()
  assert.equal(editing.value,true)
  suppress.value = true
  confirmRemoval()
  editing.value = false
  removeSample()
  removeSample()
  assert.equal(removed.value,true)
  assert.equal(editing.value,false)
})

test('board rename applies required to the raw input, then trims the submitted name', t => {
  const { board, draft, editing, saveBoard } = fixture(t,'glass-dialog-basic')
  editing.value = true
  draft.value = ''
  saveBoard()
  assert.equal(board.value,'Untitled')
  assert.equal(editing.value,true)
  draft.value = '   '
  saveBoard()
  assert.equal(board.value,'')
  assert.equal(editing.value,false)
  editing.value = true
  draft.value = '  Holiday launch  '
  saveBoard()
  assert.equal(board.value,'Holiday launch')
  assert.equal(editing.value,false)
})

test('notification hints and control tips cycle independently', t => {
  const basic = fixture(t,'glass-toast-basic')
  const notifications = [
    ['First notification', 'Tap to expand the stack.', 'Close'],
    ['Second notification', 'Swipe to dismiss this item.', 'Close'],
    ['Third notification', 'Show less collapses the list.', 'Close'],
    ['Fourth notification', 'Clear removes all the items.', 'Close'],
  ]
  for (const expected of [...notifications, notifications[0]]) {
    basic.notify()
    assert.deepEqual([basic.notice.value,basic.details.value,basic.retryLabel.value],expected)
  }
  const messages = ['Swipe control', 'Text input', 'Card preview']
  for (const [i, name] of [...messages, messages[0]].entries()) {
    basic.receive()
    assert.equal(basic.sender.value,i % messages.length)
    assert.equal(basic.notice.value,name)
  }
})

test('custom comparison copy stays inside its mounted instance', t => {
  const messages = { ...preview.previewMessages, title: 'Before', success: 'After' }
  const { board, notice, showType, advance } = fixture(t, 'glass-toast-types', messages)
  assert.equal(board.value, 'Before')
  showType(4)
  advance(2000)
  assert.equal(notice.value, 'After')
  assert.equal(preview.createGlassPreview().messages.title, 'Untitled')
  assert.equal(preview.createGlassPreview().messages.success, 'Transition complete')
})

test('two quick transitions and Info publish independent completions in attempt order', t => {
  const { showType, sequence, notice, toastKind, retryLabel, details, advance, stop } = fixture(t,'glass-toast-types')
  const current = () => [sequence.value,toastKind.value,notice.value,retryLabel.value]
  showType(4)
  assert.deepEqual(current(),[1,'loading','Playing transition…',''])
  advance(10)
  showType(4)
  assert.deepEqual(current(),[2,'loading','Playing transition…',''])
  showType(1)
  advance(1989)
  assert.deepEqual(current(),[3,'info','Information preview',''])
  advance(1)
  assert.deepEqual(current(),[1,'success','Transition complete',''])
  assert.equal(details.value,'The progress indicator has finished.')
  advance(10)
  assert.deepEqual(current(),[2,'error','Retry preview','Retry'])
  assert.equal(details.value,'Tap Retry to replay the effect.')
  showType(4)
  assert.deepEqual(current(),[4,'loading','Playing transition…',''])
  advance(2000)
  assert.deepEqual(current(),[4,'success','Transition complete',''])
  showType(4)
  stop()
  advance(2000)
  assert.deepEqual(current(),[5,'loading','Playing transition…',''])
})

test('the Kit shader and the four editable Kit swatches remain distinct after editing', async t => {
  const { chosenPalette, waveCode, waveColors, selectPalette, setWaveColor, playWave, sweeps, advance } =
    fixture(t,'glass-sweep-options')
  assert.equal(chosenPalette.value,2)
  selectPalette(0)
  const kit = Array.from(waveColors.value)
  assert.equal(chosenPalette.value,0)
  assert.equal(waveCode.value,'null')
  const first = playWave()
  setWaveColor(0,'#123456')
  assert.equal(chosenPalette.value,-1)
  setWaveColor(0,'#35D6F2')
  assert.equal(chosenPalette.value,-1)
  assert.equal(waveCode.value,"['#35d6f2', '#2f7dff', '#5a4bff', '#9a4dff']")
  assert.equal(sweeps[0].colors,null)
  advance(300)
  await first
  const second = playWave()
  setWaveColor(1,'#123456')
  assert.deepEqual(Array.from(sweeps[1].colors),kit)
  selectPalette(0)
  assert.deepEqual(Array.from(waveColors.value),kit)
  selectPalette(1)
  setWaveColor(2,'#123456')
  assert.equal(chosenPalette.value,-1)
  setWaveColor(2,'#86d44a')
  assert.equal(chosenPalette.value,1)
  advance(300)
  await second
})

for(const [id,action,success,delay] of [
  ['glass-action-button-basic','deploy','deployed',1400],
  ['glass-sweep-basic','playTransition','played',600],
]){
  test(id+' starts only one request for repeated clicks, including after success',async t=>{
    const state=fixture(t,id)
    state[action]()
    state[action]()
    assert.equal(state.sweeps.length,1)
    state.advance(delay)
    await new Promise(resolve=>setImmediate(resolve))
    assert.ok(state[success].value)
    state[action]()
    assert.equal(state.sweeps.length,1)
  })
  test(id+' ignores a completion after leaving the example',async t=>{
    const state=fixture(t,id)
    state[action]()
    state.stop()
    state.advance(delay)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(state[success].value,false)
  })
}

test('cart holds the rendered success for 2400 ms and ignores duplicate presses', async t => {
  const state = fixture(t,'glass-action-button-reset')
  state.cart()
  state.advance(800)
  state.cart()
  state.advance(100)
  assert.equal(state.added.value,true)
  state.advance(120)
  await vue.nextTick()
  state.cart()
  assert.equal(state.adding.value,false)
  state.advance(2399)
  assert.equal(state.added.value,true)
  state.advance(1)
  assert.equal(state.added.value,false)
  state.cart()
  assert.equal(state.adding.value,true)
})

test('the wave ignores a second play while work is pending and can then play back', async t => {
  const { playWave, turned, direction, sweeps, waveColors, advance } = fixture(t,'glass-sweep-options')
  const first = playWave()
  const duplicate = playWave()
  advance(299)
  assert.equal(turned.value,false)
  assert.equal(sweeps.length,1)
  assert.equal(sweeps[0].id,'custom-wave')
  assert.equal(sweeps[0].direction,'top')
  assert.deepEqual(Array.from(sweeps[0].colors),Array.from(waveColors.value))
  advance(1)
  await Promise.all([first,duplicate])
  assert.equal(turned.value,true)
  direction.value = 'center'
  const back = playWave()
  advance(300)
  await back
  assert.equal(sweeps.length,2)
  assert.equal(sweeps[1].direction,'center')
  assert.equal(turned.value,false)
})

test('subscription keeps its accessible error after the visual hint fades until corrected', t => {
  const { email, subscribe, subscribed, message, advance } = fixture(t,'glass-input-basic')
  email.value = '   '
  subscribe()
  assert.equal(message.value,'Enter your email address.')
  advance(2000)
  for (const invalid of ['demo','a b@example.com','a@-example.com','a@example-.com','a@example..com']) {
    email.value = invalid
    subscribe()
    assert.equal(subscribed.value,false)
    assert.equal(message.value,'Enter a valid email address.')
  }
  advance(2700)
  assert.equal(message.value,'Enter a valid email address.')
  assert.equal(subscribed.value,false)
  for (const valid of ['demo@office','  demo+tag@example.test  ']) {
    email.value = valid
    subscribe()
    assert.equal(subscribed.value,true)
    assert.equal(message.value,'')
  }
})
