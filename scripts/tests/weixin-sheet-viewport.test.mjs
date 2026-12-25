import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as keyboardLayout from '../../packages/mobile-core/src/keyboard-layout.ts'
import * as vue from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

test('an open WeChat sheet uses the resized viewport and avoids the keyboard once', async () => {
  const file = new URL('../../packages/mobile-core/src/components/MobileBottomSheet.vue', import.meta.url)
  const source = parse(readFileSync(file, 'utf8')).descriptor.scriptSetup.content
  const platformScript = preprocess(source, { MP_WEIXIN: true }, { type: 'js' })
  const { descriptor } = parse(`<script setup lang="ts">${platformScript}</script>`)
  const script = compileScript(descriptor, { id: 'sheet-viewport-test' }).content
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const callbacks = new Set()
  let windowInfo = { windowWidth: 320, windowHeight: 740, screenHeight: 740 }
  const uni = {
    getWindowInfo: () => windowInfo,
    onWindowResize: callback => callbacks.add(callback),
    offWindowResize: callback => callbacks.delete(callback)
  }
  const dependencies = {
    vue,
    '../display-settings': { useControlGlass: () => vue.ref(false) },
    '../sheet-stops': { useSheetStops: () => ({ points: vue.ref([.6]), selected: vue.ref(.6), drag: vue.ref(0) }) },
    '../sheet-pull': { useSheetPull: () => ({ transform: vue.ref(''), shade: vue.ref({}) }) },
    '../overlay-identity': { sheetVisibilityKey: Symbol() },
    '../overlay-focus': { useOverlayFocus: () => {} },
    '../system-insets': { systemInsetsKey: Symbol(), useSystemInsets: () => vue.shallowRef({}) },
    '../keyboard-layout': keyboardLayout,
    '../visible-viewport': { useVisibleViewport: () => vue.shallowRef() }
  }
  const exports = {}
  Function('exports', 'require', 'uni', outputText)(exports, name => dependencies[name] ?? {}, uni)
  const keyboardHeight = vue.ref(0)
  let sheet
  const Sheet = {
    ...exports.default,
    setup(props, context) {
      sheet = vue.getCurrentInstance()
      return exports.default.setup(props, context)
    },
    render: () => null
  }
  const renderer = vue.createRenderer({
    createComment: () => ({}),
    insert(node, parent) { node.parent = parent },
    remove(node) { node.parent = null },
    parentNode: node => node.parent,
    nextSibling: () => null
  })
  const app = renderer.createApp({
    render: () => vue.h(Sheet, {
      modelValue: true, title: '钓位评论', closeLabel: '关闭', keyboardHeight: keyboardHeight.value
    })
  })
  app.mount({})
  const popup = () => sheet.setupState.popupStyle
  const resize = value => {
    windowInfo = { ...windowInfo, ...value }
    for (const callback of callbacks) callback()
  }
  try {
    resize({ windowWidth: 740, windowHeight: 320, screenHeight: 320 })
    keyboardHeight.value = 180
    await vue.nextTick()
    assert.match(popup(), /bottom:180px;--mobile-sheet-viewport-height:140px/)
    resize({ windowHeight: 140 })
    await vue.nextTick()
    assert.match(popup(), /bottom:0px;--mobile-sheet-viewport-height:140px/)
    keyboardHeight.value = 0
    resize({ windowHeight: 320 })
    await vue.nextTick()
    assert.doesNotMatch(popup(), /--mobile-sheet-viewport-height:/)
  } finally {
    app.unmount()
  }
  assert.equal(callbacks.size, 0)
})
