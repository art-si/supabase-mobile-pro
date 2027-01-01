import { ref } from 'vue'
import type { LoginAvailability } from '../../api/auth/login-policy'
import type { PlatformPasswordPolicy } from '../../api/auth/register-validation'
import { revealControl } from './form-focus'
import { useRegistration } from './registration'
// #ifdef APP-ANDROID && VUE3-VAPOR
import { watch } from 'vue'
import { onHide, onResize } from '@dcloudio/uni-app'
import { usePageKeyboardAvoidance } from './form-focus'
import { keyboardFrame } from '../../utils/forms/keyboard-layout'
import { getSafeTop } from '../layout/system-insets'
// #endif

// Register the keyboard and page lifecycle hooks in the page, not in a slotted child.
export function useRegistrationPage<T extends LoginAvailability>(
  prefix: string,
  scrollBodyId: string,
  readLoginOptions: () => Promise<T>,
  loadPasswordRules: () => Promise<PlatformPasswordPolicy>,
  registerPlatformAccount: (email: string, password: string) => Promise<unknown>
) {
  const formId = prefix + '-form'
  const consentId = prefix + '-consent'
  const form = useRegistration(readLoginOptions, loadPasswordRules, registerPlatformAccount,
    () => { void revealControl(consentId, { scrollBodyId }) })
  const keyboardInset = ref(0)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  const { registered, privacyVisible, submitted, consentError, submitError } = form
  let resting = uni.getWindowInfo()
  let keyboardHeight = 0
  let visibleBottom = resting.windowHeight
  const formKeyboard = usePageKeyboardAvoidance(formId, {
    scrollBodyId,
    visibleFrame: () => ({ top: getSafeTop(), bottom: visibleBottom }),
    active: () => !registered.value && !privacyVisible.value
  })

  function positionForm() {
    const current = uni.getWindowInfo()
    if (current.windowWidth !== resting.windowWidth || current.screenHeight !== resting.screenHeight) {
      resting = current
    }
    const frame = keyboardFrame(resting.windowHeight, current.windowHeight, keyboardHeight)
    keyboardInset.value = keyboardHeight ? frame.bottom : 0
    visibleBottom = frame.height
    void formKeyboard.update(keyboardHeight)
  }

  onResize(positionForm)
  onHide(() => onRegistrationKeyboard(0))
  watch([privacyVisible, registered], ([privacy, done]) => {
    if (privacy || done) onRegistrationKeyboard(0)
  })
  watch([submitted, consentError, submitError], positionForm, { flush: 'post' })
  // #endif

  function onRegistrationKeyboard(height: number) {
    // #ifdef APP-ANDROID && VUE3-VAPOR
    // Keep MobileField's default adjustPosition. Disabling it emits a synthetic
    // zero on blur even when the next field uses the same unchanged keyboard.
    keyboardHeight = privacyVisible.value || registered.value ? 0 : height
    positionForm()
    // #endif
  }

  return { ...form, prefix, formId, consentId, keyboardInset, onRegistrationKeyboard }
}
