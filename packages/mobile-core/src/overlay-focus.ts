import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'
import { elementOf, tabStops, type ElementTarget } from './form-focus'
// #ifdef MP-WEIXIN
import { useWeixinBackLayer } from './root-back'
// #endif

type Options = {
  panel: () => ElementTarget
  cancel: () => void
  initial?: string
  trigger?: () => HTMLElement | null
}

// #ifdef H5
type Layer = { panel: () => HTMLElement | undefined; visible: Readonly<Ref<boolean>> }
const layers: Layer[] = []
const topLayer = () => layers[layers.length - 1]

// scrollIntoView can move a sheet's parent workspace. Move only the sheet
// body, and keep the current position when the whole row is already visible.
export function revealSheetItem(item: HTMLElement) {
  const body = item.closest<HTMLElement>('.mobile-sheet__body .uni-scroll-view')
  if (!body || body.scrollHeight <= body.clientHeight) return
  const bounds = body.getBoundingClientRect()
  const rect = item.getBoundingClientRect()
  if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
    body.scrollTop += (rect.top + rect.bottom - bounds.top - bounds.bottom) / 2
  }
}

// A modal sheet can occupy the browser top layer. A page notice must
// share that surface to stay clickable and inside the keyboard scope.
export function activeSheetSurface() {
  const top = topLayer()
  const root = top?.visible.value ? top.panel() : undefined
  return root?.isConnected && root.matches('.glass-sheet-frame, .mobile-sheet') ? root : undefined
}

/** The kit owns its focus trap. Register its complete frame (including the
 * footer) so underlying drawers cannot handle keys or join its glass. */
export function registerDrawerSurface(frame: HTMLElement, visible: Readonly<Ref<boolean>>) {
  const layer: Layer = { panel: () => frame, visible }
  layers.push(layer)
  return () => {
    const index = layers.indexOf(layer)
    if (index >= 0) layers.splice(index, 1)
  }
}

/** A body portal and the page behind it share a WebGL engine, not a press surface. */
export function inActiveOverlay(host: HTMLElement) {
  const top = topLayer()
  return !top || !!top.panel()?.contains(host)
}
// #endif

/** Apply one keyboard scope to each Wot overlay, including overlays opened inside a sheet. */
export function useOverlayFocus(visible: Readonly<Ref<boolean>>, options: Options) {
  // #ifdef MP-WEIXIN
  useWeixinBackLayer(() => visible.value, options.cancel)
  // #endif
  // #ifdef H5
  let trigger: HTMLElement | null = null
  let openedIn: Layer | undefined
  let frame: number | undefined

  function getPanel() {
    return elementOf(options.panel())
  }

  const layer = { panel: getPanel, visible }

  function handleKeydown(event: KeyboardEvent) {
    if (topLayer() !== layer || event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      options.cancel()
    } else if (event.key === 'Tab') {
      const panel = getPanel()
      const controls = panel ? tabStops(panel) : []
      const first = controls[0]
      const last = controls[controls.length - 1]
      const current = document.activeElement
      if (controls.some((element) => element === current) && current !== (event.shiftKey ? first : last)) return
      event.preventDefault()
      const next = (event.shiftKey ? last : first) ?? panel
      next?.focus()
    }
  }

  function focusPanel(attempts = 20) {
    frame = undefined
    if (!visible.value || topLayer() !== layer) return
    const panel = getPanel()
    if (panel?.getClientRects().length) {
      const controls = tabStops(panel)
      // Lazy mounting must not replace a focus choice made inside the panel meanwhile.
      if (controls.some(control => control === document.activeElement)) return
      const { initial } = options
      const preferred = initial && controls.find((item) => item.matches(initial))
      const target = preferred || controls[0] || panel
      if (preferred && target.closest('.mobile-sheet__body')) {
        target.focus({ preventScroll: true })
        revealSheetItem(target)
      } else target.focus()
      if (document.activeElement === target) return
    }
    // Lazy Wot content appears after the model changes, even without transitionend.
    if (attempts > 0) frame = requestAnimationFrame(() => focusPanel(attempts - 1))
  }

  function stop() {
    if (typeof document === 'undefined') return
    const index = layers.indexOf(layer)
    if (index >= 0) layers.splice(index, 1)
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    document.removeEventListener('keydown', handleKeydown, true)
  }

  watch(visible, (open, _, onCleanup) => {
    if (typeof document === 'undefined') return
    if (!open) {
      stop()
      if (!trigger) return
      // Reversing a Wot transition can skip after-leave; the model owns focus.
      let pending = true
      onCleanup(() => { pending = false })
      void nextTick(() => {
        if (!pending || visible.value) return
        const target = trigger
        trigger = null
        const outer = openedIn
        openedIn = undefined
        const top = topLayer()
        if (!target?.isConnected || (outer && !outer.visible.value) || (top && !top.panel()?.contains(target))) return
        target.focus({ preventScroll: true })
      })
      return
    }
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body && !getPanel()?.contains(active)) trigger = active
    trigger = options.trigger?.() ?? trigger
    openedIn = topLayer()
    layers.push(layer)
    document.addEventListener('keydown', handleKeydown, true)
    focusPanel()
  }, { immediate: true })
  onBeforeUnmount(stop)
  // #endif
}
