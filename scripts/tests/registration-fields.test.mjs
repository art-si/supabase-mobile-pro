import assert from 'node:assert/strict'
import test from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import * as rules from '../../packages/mobile-core/src/api/auth/register-validation.ts'
import { coreSource } from '../mobile-core-source.mjs'

function load(source, modules) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  Function('exports', 'require', outputText)(exports, name => name === 'vue' ? vue : modules[name])
  return exports
}

const renderer = vue.createRenderer({
  createComment: () => ({}),
  insert(node, parent) { node.parent = parent },
  remove(node) { node.parent = null },
  parentNode: node => node.parent,
  nextSibling: () => null
})

const component = compileScript(parse(coreSource('components/MobileRegistrationFields.vue')).descriptor, {
  id: 'registration-fields'
})

test('each registration block shares only its own field refs and validates the displayed input before submit', async t => {
  const shows = []
  const registration = load(coreSource('registration.ts'), {
    '@dcloudio/uni-app': { onShow: callback => shows.push(callback) },
    './register-validation': rules,
    './form-focus': { nativeFieldOf: control => control }
  })
  const fields = load(component.content, { '../registration': registration }).default
  let requests = 0
  function mount(prefix) {
    let form, state
    const block = {
      ...fields,
      setup(props, context) {
        state = fields.setup(props, context)
        return state
      },
      render: () => null
    }
    const app = renderer.createApp({
      setup() {
        form = registration.useRegistration(
          async () => ({ registration: true }),
          async () => rules.defaultPasswordPolicy,
          () => { requests++ }
        )
        return () => vue.h(block, { fieldPrefix: prefix, noBottomSpace: true })
      }
    })
    app.mount({})
    t.after(() => app.unmount())
    return { form, state }
  }

  const first = mount('first')
  const second = mount('second')
  assert.equal(shows.length, 2)
  for (const key of ['email', 'password', 'confirmation', 'emailControl', 'passwordControl', 'confirmationControl']) {
    assert.equal(first.form[key], first.state[key])
    assert.notEqual(first.form[key], second.state[key])
  }
  await first.form.refreshPolicy()
  first.state.emailControl.value = { value: ' ' }
  first.state.passwordControl.value = { value: 'a' }
  first.state.confirmationControl.value = { value: '' }
  await first.state.submit()
  assert.equal(first.form.password.value, 'a')
  assert.equal(first.state.focusField.value, 'email')
  assert.equal(first.state.validatedEmail.value, '请输入邮箱')
  assert.equal(first.state.passwordHint.value, rules.passwordPolicyHint(rules.defaultPasswordPolicy))
  assert.equal(second.state.submitted.value, false)
  assert.equal(second.state.password.value, '')
  assert.equal(requests, 0)
})
