import { onScopeDispose, ref } from 'vue'
// #ifdef H5
import { onBackPress } from '@dcloudio/uni-app'
// #endif

/** Pair with MobileTopBar's guard-system-back and a MobileConfirmDialog. */
export function useFormLeave(isDirty: () => boolean, isSaving: () => boolean) {
  const leaveOpen = ref(false)
  let pending: ((leave: boolean) => void) | undefined
  let authorized = false

  function confirmBack() {
    if (isSaving() || pending) return Promise.resolve(false)
    if (!isDirty()) return Promise.resolve(true)
    return new Promise<boolean>(resolve => {
      pending = resolve
      leaveOpen.value = true
    })
  }

  function settleLeave(leave: boolean) {
    if (!pending) return
    authorized = leave && !isSaving()
    pending(authorized)
    pending = undefined
    leaveOpen.value = false
  }

  // #ifdef H5
  // Capacitor dispatches system Back through uni.navigateBack. Consume permission
  // once so the confirmed navigation cannot open the same dialog again.
  onBackPress(() => {
    if (authorized) {
      authorized = false
      return false
    }
    if (!isDirty() && !isSaving()) return false
    if (pending) settleLeave(false)
    else void confirmBack().then(leave => { if (leave) uni.navigateBack() })
    return true
  })
  // #endif
  onScopeDispose(() => settleLeave(false))
  return { leaveOpen, confirmBack, settleLeave }
}
