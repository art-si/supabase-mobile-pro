import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const { outputText } = ts.transpileModule(glassScript(coreSource('media-choose.ts'), 'H5'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})

function picker() {
  const inputs = new Set(), window = new EventTarget(), api = {}
  const document = {
    createElement: () => Object.assign(new EventTarget(), {
      files: [], style: {}, click() {}, remove() { inputs.delete(this) }
    }),
    body: { appendChild: input => inputs.add(input) }
  }
  Function('exports', 'require', 'window', 'document', outputText)(api, () => ({}), window, document)
  return { inputs, window, choose: () => api.chooseMediaFiles(2, ['video']) }
}

test('web picker releases an empty selection on cancel or on returning to a silent host', async () => {
  const p = picker()
  for (const event of ['cancel', 'pointerdown', 'keydown', 'pagehide']) {
    const result = p.choose()
    const [input] = p.inputs
    p.window.dispatchEvent(new Event('focus'))
    assert.equal(p.inputs.size, 1)
    const target = event === 'cancel' ? input : p.window
    target.dispatchEvent(new Event(event))
    assert.equal(p.inputs.size, 0)
    assert.deepEqual(await result, [])
  }
})

test('returning to a selected file does not swallow a late change', async () => {
  const p = picker(), result = p.choose()
  const [input] = p.inputs
  input.files = [new Blob(['sample'], { type:'video/mp4' })]
  p.window.dispatchEvent(new Event('pointerdown'))
  assert.equal(p.inputs.size, 1)
  input.dispatchEvent(new Event('change'))
  const files = await result
  assert.equal(p.inputs.size, 0)
  assert.deepEqual(files.map(f => f.kind), ['video'])
  files[0].release()
})
