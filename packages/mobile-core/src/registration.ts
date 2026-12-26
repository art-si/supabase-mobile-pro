import { onShow } from '@dcloudio/uni-app'
import { getUserFacingErrorMessage } from './supabase-errors'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { nativeFieldOf, type ElementTarget } from './form-focus'
import { passwordConfirmationError, passwordPolicyError, registrationEmailError, type PlatformPasswordPolicy } from './register-validation'

interface RegistrationPolicy {
  registration: boolean
  captcha: boolean
  maintenance: boolean
  maintenanceMessage?: string
}

export function useRegistration<T extends RegistrationPolicy>(
  readLoginOptions: () => Promise<T>,
  loadPasswordRules: () => Promise<PlatformPasswordPolicy>,
  registerPlatformAccount: (email: string, password: string) => Promise<unknown>,
  revealConsent?: () => void
) {
  const options = shallowRef<T>()
  const passwordPolicy = ref<Awaited<ReturnType<typeof loadPasswordRules>>>()
  const policyLoading = ref(false)
  const policyError = ref('')
  const sending = ref(false)
  const registered = ref(false)
  const submitError = ref('')
  const submitted = ref(false)
  const privacyVisible = ref(false)
  const emailControl = ref<ElementTarget>()
  const passwordControl = ref<ElementTarget>()
  const confirmationControl = ref<ElementTarget>()
  const email = ref('')
  const password = ref('')
  const confirmation = ref('')
  const accepted = ref(false)
  const focusField = ref<'email' | 'password' | 'confirmation'>()
  const validatedEmail = computed(() => registrationEmailError(email.value.trim()))
  const validatedPassword = computed(() => passwordPolicy.value ? passwordPolicyError(password.value, passwordPolicy.value) : '')
  const validatedConfirmation = computed(() => passwordConfirmationError(password.value, confirmation.value))
  const consentError = computed(() => submitted.value && !accepted.value ? '请先阅读并同意注册隐私说明' : '')
  const passwordHint = computed(() => {
    const policy = passwordPolicy.value
    if (!policy) return ''
    return policy.complex
      ? `至少 ${policy.minLength} 位，含大小写字母、数字和特殊字符`
      : `至少 ${policy.minLength} 位`
  })
  const unavailable = computed(() => {
    const policy = options.value
    if (!policy) return ''
    if (policy.maintenance) return policy.maintenanceMessage || '系统维护中，请稍后再试'
    if (!policy.registration) return '平台当前未开放注册'
    if (policy.captcha) return '平台已启用人机验证，移动端暂不能提交注册'
    return ''
  })
  const registrationAvailable = computed(() => Boolean(options.value && passwordPolicy.value && !unavailable.value))

  async function refreshPolicy() {
    if (policyLoading.value) return
    policyLoading.value = true
    policyError.value = ''
    try {
      const loginOptions = await readLoginOptions()
      if (loginOptions.registration && !loginOptions.captcha && !loginOptions.maintenance) {
        passwordPolicy.value = await loadPasswordRules()
      }
      options.value = loginOptions
    } catch {
      options.value = undefined
      policyError.value = '无法读取注册配置，请重试'
    } finally {
      policyLoading.value = false
    }
  }

  onShow(() => {
    if (!options.value && !policyError.value) void refreshPolicy()
  })

  watch([email, password, confirmation, accepted], () => { submitError.value = '' })

  async function submit() {
    if (!registrationAvailable.value || sending.value || registered.value) return
    // #ifdef H5
    // A keyboard submit may precede Uni's throttled model update.
    email.value = nativeFieldOf(emailControl.value)?.value ?? email.value
    password.value = nativeFieldOf(passwordControl.value)?.value ?? password.value
    confirmation.value = nativeFieldOf(confirmationControl.value)?.value ?? confirmation.value
    // #endif
    submitted.value = true
    submitError.value = ''
    const invalidField = validatedEmail.value ? 'email' :
      validatedPassword.value ? 'password' :
        validatedConfirmation.value ? 'confirmation' : undefined
    if (invalidField) {
      focusField.value = undefined
      await nextTick()
      focusField.value = invalidField
      return
    }
    if (consentError.value) {
      revealConsent?.()
      return
    }

    sending.value = true
    try {
      await registerPlatformAccount(email.value.trim(), password.value)
      password.value = ''
      confirmation.value = ''
      registered.value = true
    } catch (error) {
      submitError.value = getUserFacingErrorMessage(error, '暂时无法完成注册，请稍后重试')
    } finally {
      sending.value = false
    }
  }

  return {
    options, sending, registered, policyError, unavailable, refreshPolicy, emailControl, email,
    focusField, submitted, validatedEmail, passwordControl, password, validatedPassword, passwordHint,
    confirmationControl, confirmation, validatedConfirmation, submit, accepted, consentError, privacyVisible, submitError
  }
}
