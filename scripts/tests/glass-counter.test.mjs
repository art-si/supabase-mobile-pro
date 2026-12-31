import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(name, globals = {}) {
  const { outputText } = ts.transpileModule(coreSource(name + '.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const exports = {}
  runInNewContext(outputText, { ...globals, exports })
  return exports
}
const { createNativeReel } = load('glass-counter-model')

// Drive the original H5 reel without a browser clock. Only the style writes
// are observed. The native renderer has no CSS filter for the side digits.
function webCounter() {
  const node = () => ({
    children: [], style: {},
    appendChild(el) { el.parentElement = this; this.children.push(el) },
    contains(el) { return !!el && (el === this || this.children.some(child => child.contains(el))) },
    replaceWith(el) {
      el.parentElement = this.parentElement
      this.parentElement.children[this.parentElement.children.indexOf(this)] = el
      this.parentElement = null
    },
    replaceChildren() { this.children = [] }
  })
  const root = node()
  let time = 0
  let tick
  const { mountCounter } = load('vendor/liquid-glass/glass-counter', {
    document: { getElementById: () => true, createElement: node },
    getSelection: () => null,
    performance: { now: () => time },
    getComputedStyle: () => ({ fontSize: '44px' }),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: callback => { tick = callback; return 1 },
    cancelAnimationFrame: () => { tick = undefined }
  })
  const reel = mountCounter(root)
  return {
    update(text, at) { time = at; reel.update(text) },
    frame(at) {
      time = at
      tick?.()
      return root.children[0].children.map(column => column.children.slice(1))
    }
  }
}

test('native reel follows upstream positions through grouping, decimal changes and reversals', () => {
  const web = webCounter()
  web.update('52.1', 0)
  const reel = createNativeReel('52.1')
  for (const [value, start, length] of [['2,480',0,410], ['8.4',410,180], ['214',590,315], ['2,480',905,2600]]) {
    web.update(value, start)
    reel.update(value, start, true)
    for (let t = start; t < start + length; t += 16) {
      const expected = web.frame(t)
      const columns = reel.sample(t)
      assert.equal(columns.map(c => c.char).join(''), value)
      for (const [i, col] of columns.entries()) {
        const row = expected[i]
        const visible = row.filter(cell => Number(cell.style.opacity) > 0)
        assert.equal(col.cells.length, visible.length, value + ' at ' + t + ', column ' + i)
        for (const { digit, style } of col.cells) {
          const target = row[digit].style
          assert.equal(style.opacity, Number(target.opacity), value + ' at ' + t + ', digit ' + digit)
          if (target.transform !== 'none') assert.equal(style.transform, target.transform, value + ' at ' + t)
        }
      }
    }
  }
  assert.equal(reel.moving(), false)
})

test('disabled motion settles immediately, including a mid-flight change', () => {
  const reel = createNativeReel('0')
  reel.update('9,999', 0, true)
  reel.sample(225)
  assert.ok(reel.moving())
  reel.update('9,999', 226, false)
  assert.equal(reel.moving(), false)
  assert.equal(reel.sample(227).map(c => c.cells[0]?.digit ?? c.char).join(''), '9,999')
  reel.update('—', 250, true)
  assert.equal(reel.sample(251)[0].cells.length, 0)
  assert.equal(reel.moving(), false)
})
