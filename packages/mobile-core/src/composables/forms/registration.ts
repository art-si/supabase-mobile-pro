import { onShow } from '@dcloudio/uni-app'
import { getUserFacingErrorMessage } from '../../utils/errors/supabase-errors'
import { computed, inject, nextTick, provide, ref, shallowRef, watch } from 'vue'
import { nativeFieldOf, type ElementTarget } from './form-focus'
import { passwordConfirmationError, passwordPolicyError, passwordPolicyHint, registrationEmailError, type PlatformPasswordPolicy } from '../../api/auth/register-validation'
import type { LoginAvailability } from '../../api/auth/login-policy'

const registrationFieldsKey = Symbol('mobile-registration-fields')

export function useRegistrationFields() {
  const fields = inject<ReturnType<typeof useRegistration>>(registrationFieldsKey)
  if (!fields) throw new Error('MobileRegistrationFields requires useRegistration() in its parent')
  return fields
}

export function useRegistration<T extends LoginAvailability>(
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
  const passwordHint = computed(() => passwordPolicy.value ? passwordPolicyHint(passwordPolicy.value) : '')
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

  const form = {
    options, sending, registered, policyError, unavailable, refreshPolicy, emailControl, email,
    focusField, submitted, validatedEmail, passwordControl, password, validatedPassword, passwordHint,
    confirmationControl, confirmation, validatedConfirmation, submit, accepted, consentError, privacyVisible, submitError
  }
  // Keep input refs local to this form. H5 reads them before a delayed model update.
  provide(registrationFieldsKey, form)
  return form
}
