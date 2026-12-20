import { isAndroidApp } from './platform'
import { bindWebViewBackReset, confirmRootBack, resetRootBack } from './root-back'

interface AndroidBackPlugin {
  addListener(event: 'backButton', listener: () => Promise<void>): Promise<unknown>
  exitApp(): Promise<void>
}

function dismissDialog() {
  const modal = document.querySelector<HTMLElement>('#u-a-m uni-modal')
  if (modal?.getClientRects().length) {
    // Use the modal's own action so its callback settles (for example, a draft guard).
    const action = modal.querySelector<HTMLElement>('.uni-modal__btn_default') ??
      modal.querySelector<HTMLElement>('.uni-modal__btn_primary')
    action?.click()
    return true
  }

  let topOverlay: HTMLElement | undefined
  let highestZ = -Infinity
  const overlays = document.querySelectorAll<HTMLElement>(
    '.wd-popup-wrapper > .wd-overlay, .mobile-sheet-frame:not([inert]) > .mobile-sheet-frame__scrim'
  )
  for (const overlay of overlays) {
    if (!overlay.getClientRects().length) continue
    const layer = overlay.closest('.mobile-sheet-frame') ?? overlay
    const z = Number(getComputedStyle(layer).zIndex) || 0
    if (z < highestZ) continue
    topOverlay = overlay
    highestZ = z
  }
  // Send Back through the active backdrop so the dialog's dismissal guard still applies.
  topOverlay?.click()
  return Boolean(topOverlay)
}

function dismissPreview() {
  const viewer = document.querySelector('dialog.mobile-image-viewer[open]')
  if (viewer) {
    viewer.dispatchEvent(new Event('cancel', { cancelable: true }))
    return Promise.resolve(true)
  }
  return new Promise<boolean>(resolve => uni.closePreviewImage({
    success: () => resolve(true),
    fail: () => resolve(false)
  }))
}

/** Handle the Capacitor back event on the apps' Uni-app H5 runtime. */
export function createAndroidBackHandler(exitApp: () => Promise<void>) {
  let handling = false

  return async () => {
    if (handling) return
    handling = true
    try {
      if (await dismissPreview() || dismissDialog()) {
        resetRootBack()
        return
      }
      const depth = getCurrentPages().length
      if (depth > 1) {
        resetRootBack()
        // Using Uni-app's stack invokes the page's onBackPress hook before navigating.
        await new Promise<void>(resolve => uni.navigateBack({ complete: () => resolve() }))
        return
      }
      // A reloaded form has no page to pop. Its own Back action handles both
      // unsaved edits and the correct fallback destination after confirmation.
      if (depth === 1) {
        for (const back of document.querySelectorAll<HTMLElement>('[data-mobile-guard-back="true"]')) {
          if (!back.getClientRects().length || back.closest('[inert]')) continue
          resetRootBack()
          back.click()
          return
        }
      }
      if (confirmRootBack()) await exitApp()
    } finally {
      handling = false
    }
  }
}

export function registerAndroidBackHandler(app: AndroidBackPlugin) {
  if (!isAndroidApp()) return
  const back = createAndroidBackHandler(() => app.exitApp())
  bindWebViewBackReset()
  void app.addListener('backButton', back).catch(error => console.error('Android back button:', error))
}
