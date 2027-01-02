import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const source = coreSource('web-clipboard.ts')
test('only H5 removes the completed uni copy helper and its text', () => {
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    assert.doesNotMatch(glassScript(source, platform), /document|addInterceptor/)
  }
  const body = {}
  class Textarea {
    parentNode = body
    inputMode = 'none'
    style = { position:'fixed' }
    value = 'clipboard example'
    remove() { this.parentNode = null }
  }
  let field, hooks
  const api = { addInterceptor(name, handlers) { assert.equal(name, 'setClipboardData'); hooks = handlers } }
  const doc = { body, getElementById(id) { assert.equal(id, '#clipboard'); return field } }
  const exports = {}
  const compiled = ts.transpileModule(glassScript(source, 'H5'), {
    compilerOptions:{ target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS }
  })
  Function('document','HTMLTextAreaElement','uni','exports',compiled.outputText)(doc, Textarea, api, exports)
  exports.installWebClipboardCleanup()
  hooks.complete()
  for (const override of [{ parentNode:{} }, { inputMode:'text' }, { style:{ position:'relative' } }]) {
    field = Object.assign(new Textarea(), override)
    hooks.complete()
    assert.ok(field.parentNode)
    assert.equal(field.value, 'clipboard example')
  }
  for (const outcome of ['ok', 'fail']) {
    field = new Textarea()
    hooks.complete({ errMsg:'setClipboardData:' + outcome })
    assert.equal(field.value, '')
    assert.equal(field.parentNode, null)
  }
})
