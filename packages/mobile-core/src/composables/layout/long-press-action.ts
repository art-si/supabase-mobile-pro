import { inject, provide, onScopeDispose, watch, type InjectionKey, type Ref } from 'vue'

// #ifdef H5
// Use the same explicit capture option when installing and removing listeners.
const capture = { capture: true }
// #endif

const actionGuard: InjectionKey<() => boolean> = Symbol('mobile-long-press-action')
/** Descendant actions can synchronously respect a card's long-press state, including native MP taps. */
export function useLongPressActionGuard() { return inject(actionGuard, () => true) }

/** Pair a native longpress/context menu with a visible action, without also activating its card. */
export function useLongPressAction(
  action: () => void,
  enabled: () => boolean,
  target?: Readonly<Ref<unknown>>
) {
  const inherited = useLongPressActionGuard()
  let held = false, blockedUntil = 0
  let stopReleaseClick = () => {}
  function captureReleaseClick() {
    // #ifdef H5
    if (typeof document === 'undefined') return
    stopReleaseClick()
    const click = (event: Event) => {
      // A busy WebView can dispatch the release click seconds after touchend.
      // Wait for that click or a fresh gesture. Keyboard and AT clicks have no tap count.
      if ((event as MouseEvent).detail === 0) return
      event.preventDefault()
      event.stopImmediatePropagation()
      stopReleaseClick()
    }
    const fresh = () => {
      if (held) return
      reset()
    }
    // Opening a modal retargets a compatibility click to its mask/button, outside the card.
    document.addEventListener('click', click, capture)
    document.addEventListener('pointerdown', fresh, capture)
    document.addEventListener('touchstart', fresh, capture)
    document.addEventListener('keydown', fresh, capture)
    stopReleaseClick = () => {
      document.removeEventListener('click', click, capture)
      document.removeEventListener('pointerdown', fresh, capture)
      document.removeEventListener('touchstart', fresh, capture)
      document.removeEventListener('keydown', fresh, capture)
    }
    // #endif
  }
  function hold(event?: { target?: unknown }) {
    // #ifdef H5
    if ((event?.target as Element | undefined)?.closest?.('[role="dialog"], [data-longpress-ignore]')) return
    // #endif
    if (!enabled() || !inherited()) return
    held = true
    captureReleaseClick()
    action()
  }
  function release() {
    if (!held) return
    held = false
    blockedUntil = Date.now() + 500
  }
  function allowClick() { return inherited() && !held && Date.now() >= blockedUntil }
  provide(actionGuard, allowClick)
  function reset() {
    held = false
    blockedUntil = 0
    // #ifdef H5
    stopReleaseClick()
    // #endif
  }
  let detach = () => {}
  // #ifdef H5
  if (target) watch(target, value => {
    detach()
    const node = value && typeof value === 'object' && '$el' in value ? value.$el : value
    if (!node || typeof (node as HTMLElement).addEventListener !== 'function') return
    const root = node as HTMLElement
    const ignored = (event: Event) => (event.target as Element | null)?.closest?.('[role="dialog"], [data-longpress-ignore]')
    const click = (event: Event) => {
      if ((event as MouseEvent).detail === 0) reset()
      if (ignored(event) || allowClick()) return
      event.preventDefault(); event.stopImmediatePropagation()
    }
    const context = (event: Event) => {
      if (ignored(event) || !enabled()) return
      event.preventDefault(); event.stopImmediatePropagation()
      const touching = held
      hold()
      if (!touching) release()
    }
    root.addEventListener('click', click, capture)
    root.addEventListener('contextmenu', context, capture)
    detach = () => {
      root.removeEventListener('click', click, capture)
      root.removeEventListener('contextmenu', context, capture)
    }
  }, { immediate: true, flush: 'post' })
  // #endif
  onScopeDispose(() => { detach(); stopReleaseClick(); reset() })
  return { hold, release, allowClick, reset }
}
