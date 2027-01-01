import { computed, nextTick, onScopeDispose, ref } from 'vue'
import { createLatestRequest } from '../../utils/data/latest-request.ts'
import {
  defaultPasswordPolicy, passwordConfirmationError, passwordPolicyError,
  passwordPolicyHint, recoveryTitle, registrationEmailError, type PlatformPasswordPolicy,
} from '../../api/auth/register-validation.ts'
import { getUserFacingErrorMessage } from '../../utils/errors/supabase-errors.ts'

export interface RecoveryValues {
  email: string
  password: string
  confirmation: string
}

type Mode = 'send' | 'reset'
type FieldError = { field: keyof RecoveryValues; message: string }

interface RecoveryActions {
  canSend: () => boolean
  loadRules: () => Promise<PlatformPasswordPolicy>
  sendLink: (email: string) => Promise<unknown>
  resetPassword: (password: string, token: string) => Promise<unknown>
  clearSession: () => void
  validate?: (mode: Mode, values: RecoveryValues, rules: PlatformPasswordPolicy) => FieldError | undefined
  failureMessage?: (cause: unknown) => string
}

function validate(mode: Mode, values: RecoveryValues, rules: PlatformPasswordPolicy): FieldError | undefined {
  if (mode === 'send') {
    if (registrationEmailError(values.email.trim())) return { field: 'email', message: '请输入正确的平台邮箱' }
    return
  }
  const password = passwordPolicyError(values.password, rules)
  if (password) return { field: 'password', message: password }
  const confirmation = passwordConfirmationError(values.password, values.confirmation)
  if (confirmation) return { field: 'confirmation', message: confirmation }
}

export function usePasswordRecoveryForm(actions: RecoveryActions) {
  const email = ref('')
  const mode = ref<Mode>('send')
  const sent = ref(false)
  const complete = ref(false)
  const showForm = computed(() => !complete.value && !sent.value)
  const screenTitle = computed(() => recoveryTitle(complete.value, sent.value, mode.value === 'reset'))
  const busy = ref(false)
  const rulesBusy = ref(false)
  const loadedRules = ref<PlatformPasswordPolicy>()
  const rules = computed(() => loadedRules.value ?? defaultPasswordPolicy)
  const invalid = ref<keyof RecoveryValues>()
  const errorText = ref('')
  const enteredViaReset = ref(false)
  const canSend = computed(actions.canSend)
  const passwordHint = computed(() => passwordPolicyHint(rules.value))
  let token = ''
  let active = true
  // A new callback invalidates previous requests. Editing only invalidates deferred field focus.
  const callbacks = createLatestRequest()
  const validation = createLatestRequest()
  onScopeDispose(() => {
    active = false
    callbacks.invalidate()
    validation.invalidate()
    token = ''
  })

  async function loadRules(current: () => boolean) {
    rulesBusy.value = true
    try {
      const policy = await actions.loadRules()
      if (current()) loadedRules.value = policy
    } catch {
      if (current()) errorText.value = '暂时无法读取密码规则，请重试'
    } finally {
      if (current()) rulesBusy.value = false
    }
  }

  function beginReset(state: { token: string; error: string }) {
    if (!active) return
    const current = callbacks.start()
    clearError()
    busy.value = false
    rulesBusy.value = false
    sent.value = false
    complete.value = false
    loadedRules.value = undefined
    enteredViaReset.value = true
    token = state.token
    mode.value = token ? 'reset' : 'send'
    if (!token) {
      errorText.value = state.error || '重置链接已失效，请重新获取'
      return
    }
    return loadRules(current)
  }

  function clearError() {
    validation.invalidate()
    invalid.value = undefined
    errorText.value = ''
  }

  async function submit(values: RecoveryValues) {
    if (!active || busy.value || rulesBusy.value || sent.value || complete.value || (mode.value === 'send' && !canSend.value)) return
    clearError()
    const current = callbacks.snapshot()
    const unchanged = validation.snapshot()
    if (mode.value === 'reset' && !loadedRules.value) {
      await loadRules(current)
      if (!unchanged() || !loadedRules.value) return
    }
    const issue = (actions.validate || validate)(mode.value, values, rules.value)
    if (issue) {
      errorText.value = issue.message
      await nextTick()
      if (unchanged()) invalid.value = issue.field
      return
    }
    if (mode.value === 'reset' && !token) {
      errorText.value = '重置链接已失效，请重新获取'
      return
    }
    busy.value = true
    try {
      if (mode.value === 'reset') {
        await actions.resetPassword(values.password, token)
        if (!current()) return
        token = ''
        actions.clearSession()
        complete.value = true
      } else {
        await actions.sendLink(values.email)
        if (current()) sent.value = true
      }
    } catch (cause) {
      if (current()) errorText.value = actions.failureMessage?.(cause) ?? getUserFacingErrorMessage(cause, '操作未完成，请重试')
    } finally {
      if (current()) busy.value = false
    }
  }

  return {
    email, mode, sent, complete, showForm, screenTitle, busy, rulesBusy, rules, invalid, errorText, enteredViaReset,
    canSend, passwordHint, beginReset, clearError, submit,
  }
}
