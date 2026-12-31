import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick } from 'vue'
import { useFormSteps } from '../../packages/mobile-core/src/composables/forms/form-steps.ts'

function setup(t, steps = ['First', 'Second']) {
  const previous = globalThis.uni
  const scope = effectScope()
  const events = []
  const state = { locked: false }
  globalThis.uni = { pageScrollTo: ({ scrollTop, duration }) => events.push(['scroll', scrollTop, duration]) }
  t.after(() => {
    scope.stop()
    if (previous === undefined) delete globalThis.uni
    else globalThis.uni = previous
  })
  const form = scope.run(() => useFormSteps(steps, {
    locked: () => state.locked,
    validate: (step, context) => context[step] ?? {},
    expand: invalid => events.push(['expand', Object.keys(invalid)]),
    reveal: field => events.push(['reveal', field]),
  }))
  return { ...form, events, scope, state }
}

test('step transitions clear warnings and check earlier steps again before completion', async t => {
  const form = setup(t)
  form.message.value = 'warning'
  assert.equal(form.advance([]), false)
  assert.equal(form.step.value, 1)
  assert.equal(form.message.value, '')
  await nextTick()
  assert.deepEqual(form.events.splice(0), [['scroll', 0, 0]])
  const invalid = [{ a: 'required', b: 'required' }, { c: 'required' }]
  assert.equal(form.advance(invalid), false)
  assert.equal(form.step.value, 0)
  assert.deepEqual(form.errors.value, invalid[0])
  assert.deepEqual(form.events, [['expand', ['a', 'b']]])
  await nextTick()
  assert.deepEqual(form.events.slice(1), [['scroll', 0, 0], ['reveal', 'a']])
  form.revalidate([])
  assert.deepEqual(form.errors.value, {})
  assert.equal(form.advance([]), false)
  assert.equal(form.advance([]), true)
  assert.equal(form.step.value, 1)
})

test('locked and invalid step selections never advance or trigger a submit', async t => {
  const form = setup(t)
  form.go(-1)
  form.go(2)
  form.go(0.5)
  form.state.locked = true
  form.go(1)
  assert.equal(form.advance([]), false)
  assert.equal(form.step.value, 0)
  form.revalidate([{ a: 'required' }])
  assert.deepEqual(form.errors.value, {})
  await nextTick()
  assert.deepEqual(form.events, [])
})

test('an empty list of steps cannot finish', t => {
  assert.equal(setup(t, []).advance([]), false)
})

test('a corrected field, a newer request or a disposed view cancels delayed focus', async t => {
  const form = setup(t, ['Only'])
  assert.equal(form.advance([{ a: 'required' }]), false)
  form.revalidate([])
  await nextTick()
  assert.equal(form.advance([{ b: 'required' }]), false)
  assert.equal(form.advance([{ b: 'required' }]), false)
  await nextTick()
  assert.equal(form.advance([{ c: 'required' }]), false)
  form.scope.stop()
  await nextTick()
  assert.deepEqual(form.events.filter(([event]) => event === 'reveal'), [['reveal', 'b']])
})
