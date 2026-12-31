const loginRoute = 'pages/login/index'
const loginUrl = `/${loginRoute}`
let openingLogin = false

// A form swapped for its workbench on the same route keeps the form's
// document offset. Only call this after a new interactive login succeeds.
export function resetInlineLoginScroll() {
  // #ifdef H5
  window.scrollTo(0, 0)
  // #endif
}

export function redirectToLogin() {
  const pages = getCurrentPages()
  if (openingLogin || pages[pages.length - 1]?.route === loginRoute) return
  openingLogin = true

  const finish = () => { openingLogin = false }
  const reset = () => {
    uni.reLaunch({
      url: loginUrl,
      complete: finish,
      fail: () => uni.showToast({ title: '暂时无法打开登录页，请重试', icon: 'none' })
    })
  }

  // #ifdef MP-WEIXIN
  // A root tab has no history to clear. Replacing it avoids restarting the entire page stack.
  if (pages.length === 1) {
    uni.redirectTo({ url: loginUrl, success: finish, fail: reset })
    return
  }
  // #endif
  reset()
}

// A recovery callback can replace the H5 hash while leaving the form in history.
export function returnFromRecovery(enteredViaReset: boolean) {
  const pages = getCurrentPages()
  if (!enteredViaReset && pages[pages.length - 2]?.route === loginRoute) uni.navigateBack()
  else uni.reLaunch({ url: loginUrl })
}

export function showLinkedAccount(label: string, url: string) {
  uni.reLaunch({
    url,
    success: () => uni.showToast({ title: label + '已绑定', icon: 'none' })
  })
}
