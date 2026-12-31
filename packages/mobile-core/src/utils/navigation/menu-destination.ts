import type { Ref } from 'vue'

/** Close the action sheet before navigating so Back cannot reopen it. */
export function menuDestination(open: Ref<boolean>, url: string) {
  return () => {
    open.value = false
    uni.navigateTo({ url })
  }
}
