// #ifdef H5
// uni-h5 leaves its legacy copy textarea in <body> after both outcomes. It
// remains reachable by Tab and screen readers long after leaving the page.
// Only opt in on clients that do not read uni's fallback clipboard cache.
function releaseCopyField() {
  const field = document.getElementById('#clipboard')
  if (!(field instanceof HTMLTextAreaElement) || field.parentNode !== document.body ||
      field.inputMode !== 'none' || field.style.position !== 'fixed') return
  field.value = ''
  field.remove()
}

export function installWebClipboardCleanup() {
  uni.addInterceptor('setClipboardData', { complete: releaseCopyField })
}
// #endif
