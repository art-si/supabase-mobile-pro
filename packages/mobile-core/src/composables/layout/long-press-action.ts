import { inject, provide, onScopeDispose, watch, type InjectionKey, type Ref } from 'vue'

// #ifdef H5
// Use the same explicit capture option when installing and removing listeners.
const capture = { capture: true }
// Match uni-h5's longpress recognizer. A busy browser may deliver its timer
// before the touchend of a very short tap.
const holdMs = 350
// #endif
const slop = 10
type Contact = { clientX: number; clientY: number }
type CardTouch = { timeStamp?: number; type?: string; target?: unknown; touches?: ArrayLike<Contact>; changedTouches?: ArrayLike<Contact> }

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
  let touch: { start: number; x: number; y: number; requested: boolean } | undefined
  function begin(event: CardTouch) {
    touch = undefined
    // #ifdef H5
    if ((event.target as Element | undefined)?.closest?.('[role="dialog"], [data-longpress-ignore]')) return
    // #endif
    if (event.touches?.length !== 1 || !enabled() || !inherited()) return
    const { clientX, clientY } = event.touches[0]
    touch = { start: event.timeStamp ?? 0, x: clientX, y: clientY, requested: false }
  }
  function nearStart(point: Contact) {
    return touch && Math.abs(point.clientX - touch.x) <= slop && Math.abs(point.clientY - touch.y) <= slop
  }
  function track(event: CardTouch) {
    if (touch && (event.touches?.length !== 1 || !nearStart(event.touches[0]))) touch = undefined
  }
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
  function hold(event?: { target?: unknown; type?: string }) {
    // #ifdef H5
    if ((event?.target as Element | undefined)?.closest?.('[role="dialog"], [data-longpress-ignore]')) return
    // #endif
    // #ifdef H5 || APP-ANDROID || APP-HARMONY
    // Native lists can signal longpress during a swipe. Wait for the release
    // to distinguish it from a stationary press before showing the dialog.
    if (target && event) {
      if (touch) touch.requested = true
      return
    }
    // #endif
    activate()
  }
  function activate() {
    if (!enabled() || !inherited()) return
    held = true
    captureReleaseClick()
    action()
  }
  function cancel() {
    touch = undefined
    release()
  }
  function release(event?: CardTouch) {
    // #ifdef H5 || APP-ANDROID || APP-HARMONY
    const last = event?.changedTouches?.[0]
    let confirm = touch?.requested && (!last || nearStart(last)) && event?.type !== 'touchcancel'
    // #ifdef H5
    confirm = confirm && !!touch && (event?.timeStamp ?? 0) - touch.start >= holdMs
    // #endif
    if (confirm) activate()
    // #endif
    touch = undefined
    if (!held) return
    held = false
    blockedUntil = Date.now() + 500
  }
  function allowClick() { return inherited() && !held && Date.now() >= blockedUntil }
  provide(actionGuard, allowClick)
  function reset() {
    held = false
    blockedUntil = 0
    touch = undefined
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
      touch = undefined
      const touching = held
      hold()
      if (!touching) release()
    }
    root.addEventListener('click', click, capture)
    root.addEventListener('contextmenu', context, capture)
    detach = () => {
      touch = undefined
      root.removeEventListener('click', click, capture)
      root.removeEventListener('contextmenu', context, capture)
    }
  }, { immediate: true, flush: 'post' })
  // #endif
  onScopeDispose(() => { detach(); stopReleaseClick(); reset() })
  return { hold, release, cancel, allowClick, reset, begin, track }
}
