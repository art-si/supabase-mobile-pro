// Inline before the app entry so this UI still works if the module graph cannot load.
;(() => {
  let failed = false
  function offerRetry() {
    const root = document.querySelector('[data-mobile-boot-root]')
    if (!root) return // The framework has already replaced the startup markup.
    const message = root.querySelector('[data-mobile-boot-message]')
    const button = root.querySelector('[data-mobile-boot-retry]')
    if (!message || !button) return
    root.dataset.bootState = failed ? 'failed' : 'slow'
    message.textContent = failed
      ? '页面未能加载，请检查网络后重试。'
      : '加载时间较长，可以继续等候，也可以重新加载。'
    button.hidden = false
    button.onclick = () => window.location.reload()
  }
  function showFailure() {
    failed = true
    offerRetry()
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', offerRetry, { once: true })
  }
  function isAppModule(script) {
    return script instanceof HTMLScriptElement && script.type === 'module' && script.src &&
      new URL(script.src, location.href).origin === location.origin && !script.src.includes('/@vite/client')
  }
  window.addEventListener('error', event => {
    // Resource errors target the script; an uncaught entry exception targets the window.
    if (isAppModule(event.target) || (event.target === window && event.filename &&
        Array.from(document.scripts).some(script => isAppModule(script) && script.src === event.filename)))
      showFailure()
  }, true)
  window.addEventListener('vite:preloadError', showFailure)
  window.setTimeout(() => { if (!failed) offerRetry() }, 15000)
})()
