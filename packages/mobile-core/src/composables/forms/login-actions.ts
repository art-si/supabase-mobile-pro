import { computed, ref, watch, type Ref } from 'vue'
import type { PasswordAttempt, PublicLoginPolicy } from '../../api/auth/login-policy.ts'
import { UserFacingError } from '../../utils/errors/user-facing-error.ts'

interface LoginActions<Policy extends PublicLoginPolicy> {
  signIn: (identifier: string, password: string, attempt: PasswordAttempt<Policy>) => Promise<unknown>
  isActive: () => boolean
  authorizing: () => boolean
  beforeAction?: () => void
}

// Consumers retain their admission checks, session handling and destination routes.
export function useLoginActions<Policy extends PublicLoginPolicy>(
  options: Ref<Policy | undefined>,
  actions: LoginActions<Policy>,
) {
  const signingIn = ref(false)
  const openingSupport = ref(false)
  const callbackError = ref('')
  const captchaToken = ref('')
  const captchaResetVersion = ref(0)
  const formVersion = ref(0)
  // Replacing the entire form during navigateTo attaches the new Android
  // glass hosts to a covered page. Reset inputs in place on that renderer.
  const formKey = computed(() => {
    // #ifdef APP-ANDROID && VUE3-VAPOR
    return 0
    // #endif
    // #ifndef APP-ANDROID && VUE3-VAPOR
    return formVersion.value
    // #endif
  })
  const supportBusy = computed(() => signingIn.value || openingSupport.value || actions.authorizing())

  watch(() => options.value?.captcha ? options.value.captchaSiteKey : undefined, () => {
    captchaToken.value = ''
  }, { flush: 'sync' })

  async function submitPassword(identifier: string, password: string, policy: Policy) {
    if (!actions.isActive()) throw new UserFacingError('登录已取消')
    if (supportBusy.value) throw new UserFacingError('正在处理授权，请稍后再试')
    if (policy.captcha && !captchaToken.value) throw new UserFacingError('请先完成人机验证')
    signingIn.value = true
    try {
      actions.beforeAction?.()
      callbackError.value = ''
      await actions.signIn(identifier, password, {
        isActive: actions.isActive,
        onPolicy: latest => { if (actions.isActive()) options.value = latest },
        captchaSiteKey: policy.captchaSiteKey,
        captchaToken: captchaToken.value,
      })
    } finally {
      signingIn.value = false
      // A challenge is single use, including after a failed submission.
      if (policy.captcha) {
        captchaToken.value = ''
        captchaResetVersion.value++
      }
    }
  }

  function openSupport(path: string) {
    if (!actions.isActive() || supportBusy.value || options.value?.maintenance) return
    actions.beforeAction?.()
    openingSupport.value = true
    callbackError.value = ''
    captchaToken.value = ''
    // Opening registration or recovery must discard the unfinished password.
    formVersion.value++
    if (options.value?.captcha) captchaResetVersion.value++
    const fail = () => { if (actions.isActive()) callbackError.value = '页面未打开，请重试' }
    const complete = () => { openingSupport.value = false }
    try {
      uni.navigateTo({ url: path, fail, complete })
    } catch {
      fail()
      complete()
    }
  }

  return {
    signingIn, openingSupport, supportBusy, callbackError, captchaToken, captchaResetVersion,
    formKey, formVersion, submitPassword, openSupport,
  }
}
