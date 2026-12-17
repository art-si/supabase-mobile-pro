import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'

const file = new URL('../../packages/mobile-core/src/components/MobileNativePointPicker.vue', import.meta.url)
const script = compileScript(parse(readFileSync(file, 'utf8')).descriptor, { id: 'point-picker' }).content
const { outputText } = ts.transpileModule(script, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})
const center = { latitude: 30.5, longitude: 114.3 }
const moved = { latitude: 30.502, longitude: 114.302 }

function fixture() {
  const exports = {}, events = [], reads = []
  let dispose, api
  const dependencies = { vue: { ...vue, onBeforeUnmount: fn => { dispose = fn } } }
  Function('exports', 'require', outputText)(exports, name => dependencies[name] ?? {})
  const props = vue.reactive({ initial: center, allowed: true })
  const scope = vue.effectScope()
  const state = scope.run(() => exports.default.setup(props, {
    expose: actions => { api = actions },
    emit: (...args) => events.push(args)
  }))
  state.surface.value = { getMapContext: () => ({ getCenterLocation(options) { reads.push(options) } }) }
  state.onReady()
  return { state, api, props, reads, events, close() { dispose(); scope.stop() } }
}

test('drag selects the map center on release, keeps pinch zoom and ignores camera updates', () => {
  const h = fixture()
  try {
    h.state.region({ type: 'begin', causedBy: 'gesture' })
    assert.deepEqual(h.events.at(-1), ['moving', true])
    h.state.region({ detail: { type: 'end', causedBy: 'drag', centerLocation: moved, scale: 15 } })
    assert.deepEqual(h.events.slice(-2), [['moving', false], ['pick', moved]])
    h.state.region({ type: 'end', causedBy: 'scale', detail: { centerLocation: moved, scale: 17 } })
    assert.equal(h.state.zoom.value, 17)
    h.api.changeZoom(-1)
    assert.equal(h.state.zoom.value, 16)
    assert.deepEqual(h.state.camera.value, moved)
    h.api.recenter(center)
    h.state.region({ type: 'end', detail: { causedBy: 'update', centerLocation: moved } })
    assert.deepEqual(h.state.camera.value, center)
    assert.equal(h.events.filter(([name]) => name === 'pick').length, 2)
  } finally { h.close() }
})

test('late map reads cannot overwrite a tap, a search, a later gesture or dismissal', () => {
  const h = fixture()
  const read = () => {
    h.state.region({ type: 'end', causedBy: 'drag' })
    return h.reads.at(-1)
  }
  const first = read()
  h.state.tap({ detail: moved })
  first.success(center)
  assert.deepEqual(h.state.camera.value, moved)
  const second = read()
  h.api.recenter(center)
  second.fail()
  const third = read()
  const fourth = read()
  third.success(moved)
  fourth.success(center)
  const last = read()
  h.close()
  last.success(moved)
  assert.deepEqual(h.events.filter(([name]) => name === 'pick' || name === 'failure'),
    [['pick', moved], ['pick', center]])
})

test('revoking permission blocks outstanding reads, taps and zoom commands', async () => {
  const h = fixture()
  try {
    h.state.region({ type: 'end', causedBy: 'drag' })
    h.props.allowed = false
    await vue.nextTick()
    h.reads[0].success(moved)
    h.state.tap({ detail: moved })
    h.api.changeZoom(1)
    assert.equal(h.state.zoom.value, 16)
    assert.equal(h.events.some(([name]) => name === 'pick'), false)
  } finally { h.close() }
})
