import { coreSource } from '../mobile-core-source.mjs'
// Exercise real target-preprocessed setup functions and Vue reactivity. The
// host callbacks, storage, bounds and keyboard here are simulated, not UI runs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import ts from 'typescript'
import * as vue from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const read = file => coreSource(file)
const setup = name => read('components/Mobile' + name + '.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
const targets = {
  WeChat: { MP: true, MP_WEIXIN: true },
  'Android Vapor': { APP: true, VUE3_VAPOR: true, APP_ANDROID: true },
  'HarmonyOS Vapor': { APP: true, VUE3_VAPOR: true, APP_HARMONY: true }
}

function host(flags, saved = new Map()) {
  let dark = false
  let refresh
  const bounds = []
  const uni = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    getStorageSync: key => saved.get(key),
    setStorageSync: (key, value) => saved.set(key, structuredClone(value)),
    createSelectorQuery: () => ({
      in() { return this },
      select(selector) { assert.equal(selector, '.color-track'); return this },
      boundingClientRect(callback) { bounds.push(callback); return this },
      exec() {}
    }),
    ...(flags.APP ? {
      getDeviceInfo: () => ({ osTheme: dark ? 'dark' : 'light' }),
      onOsThemeChange: callback => { refresh = callback }
    } : {
      getAppBaseInfo: () => ({ hostTheme: dark ? 'dark' : 'light' }),
      onHostThemeChange: callback => { refresh = callback }
    })
  }
  const modules = {
    vue: {
      ...vue, getCurrentInstance: () => ({ proxy: {} }), onBeforeUnmount() {},
      inject: (key, fallback) => key === 'mobile-display-storage' ? 'appearance.test' : fallback
    }
  }
  function load(id) {
    if (modules[id]) return modules[id]
    const path = id.replace(/^\.\.?\//, '')
    return modules[path] ??= run(read(path + '.ts'))
  }
  function run(source, bindings = {}) {
    const exports = {}
    const context = { exports, require: load, uni, defineOptions() {}, ...bindings }
    const js = ts.transpileModule(preprocess(source, flags, { type: 'js' }), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    }).outputText
    new Function(...Object.keys(context), js)(...Object.values(context))
    return exports
  }
  function component(name, expose, props, emit, model) {
    return run(setup(name) + '\nexport { ' + expose + ' }', {
      defineEmits: () => emit, defineModel: () => model, defineProps: () => props, withDefaults: value => value
    })
  }
  const display = load('display-settings').useDisplaySettings()
  const mode = load('appearance-preference').useAppearancePreference()
  return { saved, display, mode, bounds, component, run, load, system(value) { dark = value; refresh() } }
}

for (const [platform, flags] of Object.entries(targets)) {
  test(platform + ' guest mode, HEX, delayed drag, cancellation, keyboard and reset scopes', async () => {
    const env = host(flags)
    const { mode, display, bounds, component } = env
    env.system(true)
    assert.equal(mode.isDark.value, true)
    assert.equal(await mode.selectMode('light'), true)
    assert.equal(mode.isDark.value, false)
    env.system(false)
    assert.equal(await mode.selectMode('dark'), true)
    assert.equal(mode.isDark.value, true)
    const visible = vue.ref(true)
    const sheet = component('ThemeColorSheet', 'draft, input, apply, pick, error, hsv, keyboard',
      { color: '#5145BF' }, (event, color) => {
        assert.equal(event, 'apply')
        display.update({ color })
      }, visible)
    sheet.input('#F00')
    sheet.apply()
    assert.match(sheet.error.value, /六位色值/)
    assert.equal(visible.value, true)
    assert.equal(display.settings.color, '')
    sheet.input('c3ff22')
    assert.equal(sheet.error.value, '')
    assert.deepEqual(Object.values(sheet.hsv.value).map(Math.round), [76, 87, 100])
    const track = component('ColorTrack', 'touchStart, touchMove, cancel',
      { kind: 'hue', get h() { return sheet.hsv.value.h }, get s() { return sheet.hsv.value.s }, get v() { return sheet.hsv.value.v } },
      (event, value) => { assert.equal(event, 'change'); sheet.pick(value) })
    const contact = x => ({ identifier: 9, clientX: x, clientY: 24 })
    const frame = { width: 228, height: 44, left: 10, top: 2 }
    track.touchStart({ touches: [contact(24)] })
    track.cancel()
    bounds.shift()(frame)
    assert.equal(sheet.draft.value, 'c3ff22')
    track.touchStart({ touches: [contact(24)] })
    track.touchMove({ changedTouches: [contact(124)] }, true)
    bounds.shift()([frame])
    assert.equal(sheet.hsv.value.h, 180)
    const draft = sheet.draft.value
    track.touchStart({ touches: [contact(34)] })
    bounds.shift()(frame)
    track.touchMove({ touches: [contact(174)] }, false)
    assert.equal(sheet.hsv.value.h, 270)
    track.cancel()
    assert.equal(sheet.draft.value, draft)
    const events = setup('Field').match(/function (?:focusField|setFieldFocused|reportKeyboard)\([\s\S]*?\n\}/g)
    const focus = vue.ref(false)
    const handlers = env.run(events.join('\n') + '\nexport { focusField, setFieldFocused, reportKeyboard }', {
      props: { adjustPosition: false }, fieldFocused: vue.ref(false), reportFocus: undefined, focus, slots: {},
      emit: (event, height) => { assert.equal(event, 'keyboard'); sheet.keyboard.value = height }
    })
    if (flags.APP_HARMONY) {
      handlers.focusField()
      assert.equal(focus.value, true)
    }
    handlers.setFieldFocused(true)
    handlers.reportKeyboard({ detail: { height: 306 } })
    const { keyboardFrame } = env.load('keyboard-layout')
    assert.deepEqual(keyboardFrame(810, 810, sheet.keyboard.value), { height: 504, bottom: 306 })
    assert.deepEqual(keyboardFrame(810, 504, sheet.keyboard.value), { height: 504, bottom: 0 })
    handlers.setFieldFocused(false)
    assert.equal(focus.value, false)
    assert.equal(sheet.keyboard.value, 0)
    visible.value = false
    await vue.nextTick()
    assert.equal(display.settings.color, '')
    visible.value = true
    await vue.nextTick()
    assert.equal(sheet.draft.value, '#5145BF')
    sheet.input('c3ff22')
    sheet.apply()
    assert.equal(visible.value, false)
    display.update({ scale: 115, motion: '淡入', glass: '极致' })
    const reopened = host(flags, env.saved)
    assert.equal(reopened.mode.mode.value, 'dark')
    const { settings } = reopened.display
    assert.equal(settings.color, '#C3FF22')
    assert.equal(settings.glass, '极致')
    const options = reopened.component('AppearanceSettings', 'requestReset, reset', {})
    options.requestReset('palette')
    assert.equal(settings.color, '#C3FF22')
    options.reset()
    assert.equal(settings.color, '')
    assert.equal(settings.scale, 115)
    assert.equal(settings.motion, '淡入')
    options.requestReset('scale')
    options.reset()
    assert.equal(settings.scale, 0)
    assert.equal(settings.glass, '极致')
    options.requestReset('display')
    options.reset()
    assert.deepEqual(settings, env.load('display-settings').defaults)
    assert.equal(reopened.mode.mode.value, 'dark')
  })
}
