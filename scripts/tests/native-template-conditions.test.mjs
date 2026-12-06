import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '@vue/compiler-sfc'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

function conditions(source) {
  const { descriptor } = parse(source, { filename: 'condition.uvue' })
  const result = []
  function visit(node) {
    for (const prop of node.props ?? []) {
      if (prop.type === 7 && ['if', 'else-if', 'show'].includes(prop.name)) result.push(prop.exp.content)
    }
    for (const child of node.children ?? []) visit(child)
  }
  visit(descriptor.template.ast)
  return result
}

test('native conditions preserve Vue truthiness with an actual boolean result', () => {
  const compiled = prepareNativeTemplate('<template><view v-if="value"/><view v-else-if="other"/><view v-show="visible"/></template>', 'condition.uvue')
  const [first, second, shown] = conditions(compiled)
  for (const value of [undefined, null, '', 0, false, 'ready', 2, {}, []]) {
    const result = Function('value', `return ${first}`)(value)
    assert.equal(typeof result, 'boolean')
    assert.equal(result, Boolean(value))
    assert.equal(Function('visible', `return ${shown}`)(value), Boolean(value))
  }
  assert.equal(Function('other', `return ${second}`)([]), true)
})

test('multiline conditions and line comments do not create an ASI return', () => {
  const compiled = prepareNativeTemplate('<template><view v-if="\nvalue // original comment\n"/></template>', 'condition.uvue')
  const [condition] = conditions(compiled)
  assert.equal(Function('value', `return ${condition}`)('loaded'), true)
  assert.equal(Function('value', `return ${condition}`)(''), false)
})

test('condition adaptation retains action text and escaped comparisons', () => {
  const compiled = prepareNativeTemplate('<template><MobileAction v-if="count &gt; 0">继续 {{ count }}</MobileAction></template>', 'condition.uvue')
  assert.match(compiled, /mobile-action__label/)
  const [condition] = conditions(compiled)
  assert.equal(Function('count', `return ${condition}`)(0), false)
  assert.equal(Function('count', `return ${condition}`)(1), true)
})

test('optional native styles always reach the renderer through its array normalization path', () => {
  const input = '<template><view :style="optional"/><MobileAction v-if="shown" v-bind:style="\nextra // optional override\n">继续</MobileAction></template>'
  const compiled = prepareNativeTemplate(input, 'optional-style.uvue')
  const { descriptor } = parse(compiled, { filename: 'optional-style.uvue' })
  const bindings = []
  function visit(node) {
    for (const prop of node.props ?? []) {
      if (prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'style') bindings.push(prop.exp.content)
    }
    for (const child of node.children ?? []) visit(child)
  }
  visit(descriptor.template.ast)
  assert.equal(bindings.length, 2)
  for (const value of [undefined, null, false, '', 'height:24px', { height: '24px' }, [null, { color: '#fff' }]]) {
    const result = Function('optional', `return ${bindings[0]}`)(value)
    assert.ok(Array.isArray(result))
    assert.strictEqual(result[0], value)
  }
  assert.deepEqual(Function('extra', `return ${bindings[1]}`)(undefined), [undefined])
  assert.match(compiled, /mobile-action__label/)
  assert.equal(Function('shown', `return ${conditions(compiled)[0]}`)(true), true)
})
