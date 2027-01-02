import assert from 'node:assert/strict'
import { coreSource } from '../mobile-core-source.mjs'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const login = coreSource('components/MobileLogin.vue')
const field = coreSource('components/MobileField.vue')
const styles = coreSource('styles/workbench-auth.scss')
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

function templateFor(source, target) {
  const native = target !== 'H5'
  const flags = { APP: native, VUE3_VAPOR: native, H5: !native,
    APP_ANDROID: target === 'APP_ANDROID', APP_HARMONY: target === 'APP_HARMONY' }
  const template = source.slice(source.indexOf('<template>'), source.lastIndexOf('</template>'))
  return preprocess(template, flags, { type: 'html' })
}

test('both Vapor targets use the H5 Wot glyphs and keep the existing password controls', () => {
  for (const target of ['H5', 'APP_ANDROID', 'APP_HARMONY']) {
    const form = templateFor(login, target)
    assert.match(form, /<wd-icon :name="glass \? 'close' : 'close-circle'" :size="fieldIconSize"/)
    assert.doesNotMatch(form, /<MobileIcon name="close"/)
    for (const [markup, size] of [[form, ':size="fieldIconSize"'], [templateFor(field, target), 'size="22px"']]) {
      const eyes = markup.match(/<wd-icon\s+:name="passwordVisible \? 'eye' : 'eye-invisible'"[^>]*>/g)
      assert.equal(eyes?.length, 1, target)
      assert.ok(eyes[0].includes(size), target)
      assert.doesNotMatch(markup, /__eye-slash|<MobileIcon name="eye"/)
      assert.equal(markup.match(/@click="togglePassword"/g)?.length, 1, target)
      assert.match(markup, /:aria-pressed="passwordVisible"/)
    }
  }
})

test('login uses the regular TMS face only where native text registration is enabled', () => {
  const definition = login.slice(login.indexOf('const loginInputStyle ='), login.indexOf('const fieldIconSize ='))
  for (const target of ['H5', 'APP_ANDROID', 'APP_HARMONY']) {
    const style = Function('__MOBILE_TMS_SC__', glassScript(definition, target) + '\nreturn loginInputStyle')
    assert.deepEqual(style([400, 500, 700]), target === 'H5' ? {} : { fontFamily: 'TmsSC400' })
    assert.deepEqual(style(null), {})
    const inputs = templateFor(login, target).match(/<input\b[^>]*class="login-form__input"[^>]*>/g)
    assert.equal(inputs?.length, 2)
    assert.match(inputs[0], /:style="accountInputStyle"/)
    assert.match(inputs[1], /:style="loginInputStyle"/)
    const source = login.slice(login.indexOf('const accountInputStyle ='),login.indexOf('const shortWorkbench ='))
    const palette = ref({})
    const account = Function('computed','systemInsets','loginInputStyle',
      glassScript(source, target)+'\nreturn accountInputStyle')(computed,palette,style([400,500,700]))
    for (const family of ['monospace','serif','']) {
      palette.value={'--mobile-display-family':family}
      assert.deepEqual(account.value,target === 'H5' ? {} : {fontFamily:family || 'TmsSC400'})
    }
  }
})

test('the H5 submit button rule stays out of the visible login template', () => {
  const template = login.slice(login.indexOf('<template>'), login.lastIndexOf('</template>'))
  const submitRule = /\.login-form__native-submit\.mobile-action\s*\{/
  assert.ok(template.includes('login-form__native-submit'))
  assert.doesNotMatch(template, submitRule)
  assert.match(login.slice(login.indexOf('<style')), submitRule)
})

test('all workbench logins split one droplet without an app-specific switch or remounting the input', () => {
  assert.doesNotMatch(login, /separateClear|mobile-inline-actions/)
  const script = login.slice(login.indexOf('const separateAccountClear ='), login.indexOf('const password ='))
  const account = ref('')
  const workbench = ref(true)
  const glass = ref(true)
  const split = platform => Function('computed', 'account', 'isWorkbench', 'glass',
    glassScript(script, platform) + '\nreturn separateAccountClear')(computed, account, workbench, glass)
  const web = split('H5')
  const native = ['APP_ANDROID','APP_HARMONY'].map(split)
  for (const state of native) assert.equal(state.value, false)
  for (const value of ['0', 'a-long-remembered-identifier@example.test']) {
    account.value = value
    for (const state of native) assert.equal(state.value, true)
    assert.equal(web.value, false)
  }
  for (const setting of [glass, workbench]) {
    setting.value = false
    for (const state of native) assert.equal(state.value, false)
    setting.value = true
  }
  account.value = ''
  for (const state of native) assert.equal(state.value, false)
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const form = templateFor(login, platform)
    const fields = form.slice(form.indexOf('class="login-account-row"'), form.indexOf('class="login-form__options"'))
    assert.equal(fields.match(/v-model="account"/g)?.length, 1)
    assert.match(fields, /v-if="account && !separateAccountClear"/)
    const row = fields.slice(0, fields.indexOf('class="login-form__field login-account-field"'))
    assert.match(row, /<view[^>]+class="login-account-lenses"[^>]*>\s*<MobileGlassInputLayer[^>]+:apart="separateAccountClear"/,
      "the lens must not be measured inside the flex item that the fallback button shrinks")
    assert.doesNotMatch(fields, /v-if="workspaceMaterial && !?(account|password)Error"/)
    assert.match(fields, /login-form__error-outline--split': accountPainted && separateAccountClear/)
    const bounds = login.split('.login-account-lenses {')[1].split('}')[0]
    for (const edge of ['top', 'right', 'bottom', 'left']) assert.ok(bounds.includes(edge + ': 1px;'))
    assert.match(bounds, /position: absolute;/)
    assert.match(bounds, /pointer-events: none;/)
    assert.match(fields, /<MobileAction v-if="separateAccountClear"[^>]+:disabled="loading"[^>]+@click="clearAccount"/)
    assert.match(fields, /v-model="password"[^>]+\/>\s*<MobileAction[^>]+@click="togglePassword"/)
    assert.doesNotMatch(fields, /<input[^>]+:key=/)
  }
  assert.doesNotMatch(templateFor(login, 'H5'), /class="login-account-clear"|<MobileGlassInputLayer/)
})

function accountEditor(t, target = 'APP_HARMONY', separate = true) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const source = login.slice(login.indexOf('function focusInput('), login.indexOf('function togglePassword('))
  const code = ts.transpile(glassScript(source, target), { target: ts.ScriptTarget.ES2022 })
  const account = ref('remembered@example.test')
  const hooks = {}
  const domFocus = []
  const state = {
    account, focusField: ref(''), loading: ref(false), recoveryVisible: ref(false),
    glass: ref(true), isWorkbench: ref(true),
    separateAccountClear: computed(() => separate && !!account.value),
    accountControl: ref(), passwordControl: ref(), password: ref(''),
    nativeFieldOf: () => ({ focus: () => domFocus.push(account.value) }), syncNativeField() {},
    watch, nextTick, onScopeDispose, onHide: fn => { hooks.hide = fn }, onShow: fn => { hooks.show = fn },
  }
  const api = scope.run(() => Function(...Object.keys(state),
    code + '\nreturn { clearAccount, focusInput, fieldFocused, blurInput, trackAccountInput }')(...Object.values(state)))
  return { ...state, ...api, domFocus, hooks, dispose: () => scope.stop() }
}

test('Harmony clears a remembered account and re-arms focus for consecutive taps on the same editor', async t => {
  const field = accountEditor(t)
  const form = templateFor(login, 'APP_HARMONY')
  assert.match(form, /v-model="account"[^>]*:focus="focusField === 'account'"[^>]*@input="trackAccountInput"/)
  for (const timing of ['remembered', 'before-blur', 'after-blur']) {
    if (timing !== 'remembered') {
      field.fieldFocused('account')
      field.account.value = '1'
      if (timing === 'after-blur') field.blurInput('account')
    }
    field.clearAccount()
    assert.equal(field.account.value, '')
    assert.equal(field.focusField.value, '', timing)
    if (timing === 'before-blur') field.blurInput('account')
    await nextTick()
    assert.equal(field.focusField.value, 'account', timing)
  }
  field.blurInput('account')
  await nextTick()
  assert.equal(field.focusField.value, '')
})

test('Harmony account clear stops requesting focus after a newer edit, password focus, IME, dismissal or loading', async t => {
  for (const interrupt of [
    f => { f.account.value = 'new' },
    f => f.focusInput('password'),
    f => { f.fieldFocused('password'); f.blurInput('password') },
    f => f.trackAccountInput({ detail: { composing: true } }),
    f => { f.loading.value = true; f.loading.value = false },
    f => { f.recoveryVisible.value = true; f.recoveryVisible.value = false },
    f => { f.hooks.hide(); f.hooks.show() },
    f => f.dispose(),
  ]) {
    const field = accountEditor(t)
    field.clearAccount()
    interrupt(field)
    const expected = field.focusField.value
    await nextTick()
    assert.equal(field.focusField.value, expected, String(interrupt))
  }
  const field = accountEditor(t)
  field.loading.value = true
  field.clearAccount()
  assert.equal(field.account.value, 'remembered@example.test')
  field.loading.value = false
  field.trackAccountInput({ detail: { composing: true } })
  field.clearAccount()
  await nextTick()
  assert.equal(field.focusField.value, '')
})

test('H5 focuses the real input before clearing, Android and inline Harmony clear synchronously', async t => {
  for (const target of ['H5', 'APP_ANDROID', 'APP_HARMONY']) {
    const field = accountEditor(t, target, target === 'APP_ANDROID')
    field.clearAccount()
    assert.deepEqual(field.domFocus, target === 'H5' ? ['remembered@example.test'] : [])
    assert.equal(field.account.value, '')
    assert.equal(field.focusField.value, 'account')
    field.focusInput('password')
    await nextTick()
    assert.equal(field.focusField.value, 'password')
  }
})

test('the native inline account clear retains a transparent 44px target and respects loading', () => {
  const native = prepareNativeTemplate(login, 'MobileLogin.vue')
  const clear = native.match(/<MobileAction\b[^>]*class="login-form__affordance"[^>]*aria-label="清除账号"[^>]*>/)?.[0]
  assert.ok(clear)
  assert.match(clear, /variant="icon"[^>]*:disabled="loading"[^>]*@click="clearAccount"/)
  assert.doesNotMatch(clear, /glass-material=|native-round-icon/)
  const style = login.match(/^\.login-form__affordance\s*\{([^}]+)\}/m)?.[1]
  assert.ok(style)
  for (const rule of ['flex-shrink: 0', 'width: 44px', 'height: 44px', 'background-color: transparent']) {
    assert.ok(style.includes(rule), rule)
  }
})

test('only the light Harmony workbench lens omits the extra field border at rest', () => {
  const script = login.slice(login.indexOf('const lightLoginFields ='), login.indexOf('const themeVariables ='))
  const material = ref(true)
  const appearance = { isDark: ref(false) }
  const palette = ref({ '--mobile-glass-track': '#c6c5c9' })
  function enabled(target) {
    const setup = Function('computed', 'workspaceMaterial', 'authAppearance', 'systemInsets',
      glassScript(script, target) + '\nreturn lightLoginFields')
    return setup(computed, material, appearance, palette)
  }
  assert.equal(enabled('APP_ANDROID').value, false)
  assert.equal(enabled('H5').value, false)
  const harmony = enabled('APP_HARMONY')
  assert.equal(harmony.value, true)
  material.value = false
  assert.equal(harmony.value, false)
  material.value = true
  appearance.isDark.value = true
  assert.equal(harmony.value, false)
  appearance.isDark.value = false
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.equal(harmony.value, false)
  for (const name of ['account', 'password']) {
    assert.ok(login.includes(`'login-wb-lens-resting': lightLoginFields && focusField !== '${name}' && !${name}Error`))
  }
})

test('Android opts in to login shadow room without selecting the Harmony border', () => {
  const source = login.slice(login.indexOf('const androidLoginShadow ='), login.indexOf('const themeVariables ='))
  const material = ref(false)
  const enabled = target => Function('computed', 'workspaceMaterial',
    glassScript(source, target) + '\nreturn androidLoginShadow')(computed, material)
  const android = enabled('APP_ANDROID')
  assert.equal(android.value, false)
  material.value = true
  assert.equal(android.value, true)
  assert.equal(enabled('APP_HARMONY').value, false)
  assert.equal(enabled('H5').value, false)
  assert.equal(login.match(/'login-wb-shadow-room': lightLoginFields \|\| androidLoginShadow/g)?.length, 2)
})

test('the two native login groups reserve paint space without changing field or form height', () => {
  assert.equal(login.match(/'login-wb-shadow-room': lightLoginFields/g)?.length, 2)
  const room = styles.match(/\.login-wb-shadow-room\s*\{([^}]+)\}/)?.[1] ?? ''
  const pad = Number(room.match(/padding-bottom:\s*(\d+)px/)?.[1])
  const margin = Number(room.match(/margin-bottom:\s*(-?\d+)px/)?.[1])
  assert.ok(pad > 0)
  assert.equal(pad + margin, 0)
  const frame = styles.match(/\.login-wb-lens-resting\s*\{([^}]+)\}/)?.[1] ?? ''
  assert.match(frame, /border-color:\s*transparent/)
  assert.doesNotMatch(frame, /(?:width|height|padding|margin|border-radius|border):/)
})

test('opening registration or recovery clears secrets without replacing a visible Android glass host', () => {
  const actions = coreSource('login-actions.ts')
  const key = actions.slice(actions.indexOf('const formKey ='), actions.indexOf('const supportBusy ='))
  const reset = login.slice(login.indexOf('function restoreAccount()'), login.indexOf('function saveAccount('))
  for (const target of ['H5', 'APP_HARMONY', 'APP_ANDROID']) {
    const version = ref(0)
    const actual = Function('computed','formVersion',glassScript(key, target) + '\nreturn formKey')(computed, version)
    version.value = 1
    assert.equal(actual.value, target === 'APP_ANDROID' ? 0 : 1, target)
    if (target !== 'APP_ANDROID') assert.doesNotMatch(glassScript(reset, target), /props.resetVersion/)
  }
  const scope = effectScope()
  const state = {
    props: { resetVersion: 0, rememberKey: 'hint' },
    uni: { getStorageSync: key => key === 'hint' ? 'remembered' : undefined },
    onMounted() {}, watch,
    account:ref('typed'), password:ref('unfinished'), passwordVisible:ref(true), focusField:ref('password'),
    remember:ref(false), recoveryVisible:ref(true), accountError:ref('a'), passwordError:ref('b'),
    phoneError:ref('c'), loginError:ref('d'),
  }
  state.props = reactive(state.props)
  try {
    const code = ts.transpileModule(glassScript(reset, 'APP_ANDROID'), { compilerOptions:{ target:ts.ScriptTarget.ES2022 } }).outputText
    scope.run(() => Function(...Object.keys(state), code)(...Object.values(state)))
    state.props.resetVersion++
    assert.equal(state.account.value, 'remembered')
    assert.equal(state.remember.value, true)
    assert.equal(state.passwordVisible.value, false)
    assert.equal(state.recoveryVisible.value, false)
    for (const key of ['password','accountError','passwordError','loginError','phoneError','focusField']) assert.equal(state[key].value, '')
    state.uni.getStorageSync = () => { throw new Error('unavailable') }
    state.password.value = 'unfinished'
    state.props.resetVersion++
    assert.equal(state.account.value, '')
    assert.equal(state.password.value, '')
  } finally { scope.stop() }
})

test('an unavailable binding channel shows a shared explanation and cannot call the user API', async () => {
  const source = coreSource('components/MobileLoginMethods.vue')
  assert.match(source, /<MobileEmptyState v-if="!methods"[^>]+暂未开放第三方登录绑定/)
  const section = source.slice(source.indexOf('async function reload()'), source.indexOf('</script>'))
  const code = ts.transpileModule(section, { compilerOptions:{ target:ts.ScriptTarget.ES2022 } }).outputText
  const api = Function('props', code + '\nreturn { reload, update }')({ methods:null })
  await api.reload()
  await api.update({ channel: { key: 'example' } })
})
