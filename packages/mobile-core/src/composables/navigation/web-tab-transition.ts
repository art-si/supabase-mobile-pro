import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
import '../../styles/layout/tab-transition.scss'

// A tab may change in place, mount a new route, or uncover a cached route.
// Only the destination dock knows when the correct page has rendered.
type Arrival = {
  key: string
  source: string
  started: boolean
  ready: (root: HTMLElement) => void
  cancel: () => void
}
let pending: Arrival | undefined

// Before the old frame is captured, the original tab is still selected.
// Tapping it again, leaving the page or opening an action revokes the queued tap.
export function cancelQueuedTab(barId: string) {
  if (pending?.source === barId && !pending.started) pending.cancel()
}

export function useTabArrival(active: () => string, barId: string) {
  const arrive = () => {
    const turn = pending
    if (!turn || active() !== turn.key) return
    void nextTick(() => {
      const root = document.getElementById(barId)?.closest<HTMLElement>('.mobile-workspace')
      if (root && turn === pending && active() === turn.key) turn.ready(root)
    })
  }
  onMounted(arrive)
  onPageShow(arrive)
  onPageHide(() => cancelQueuedTab(barId))
  onBeforeUnmount(() => cancelQueuedTab(barId))
  watch(active, arrive, { flush: 'post' })
}

export function switchWebTab(key: string, delta: number, slide: boolean, navigate: () => void, source: string, inPlace = true) {
  if (pending?.source === source && pending.key === key && !pending.started) return
  pending?.cancel()
  if (!delta || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate()
    return
  }
  const html = document.documentElement
  let destination: HTMLElement | undefined
  let finish: (() => void) | undefined
  let capture: ViewTransition | undefined
  let timer: ReturnType<typeof setTimeout>
  let live = false
  const clear = () => {
    clearTimeout(timer)
    finish?.()
    if (pending !== turn) return
    pending = undefined
    destination?.removeEventListener('animationend', entered)
    destination?.removeAttribute('data-mobile-tab-enter')
    delete html.dataset.mobileTabArrived
    html.style.removeProperty('--mobile-tab-foot')
    delete html.dataset.mobileTabTurn
  }
  const entered = (event: AnimationEvent) => {
    if (event.animationName === (slide ? 'mobile-tab-in' : 'mobile-tab-fade')) clear()
  }
  const turn: Arrival = {
    key, source, started: false,
    cancel() { capture?.skipTransition(); clear() },
    ready(root) {
      if (destination || !turn.started) return
      destination = root
      clearTimeout(timer)
      // The same CSS moves the live title and body even if the browser
      // cannot capture the old viewport. Keep the dock interactive.
      const dock = root.querySelector('.bottom-nav')
      const foot = dock ? Math.max(0, innerHeight - dock.getBoundingClientRect().top) : 0
      html.style.setProperty('--mobile-tab-foot', foot + 'px')
      html.dataset.mobileTabArrived = ''
      root.dataset.mobileTabEnter = ''
      if (live) watchEntry()
      finish?.()
    }
  }
  function watchEntry() {
    destination?.addEventListener('animationend', entered)
    // The page may be hidden or detached before animationend.
    timer = setTimeout(clear, 1000)
  }
  function useLiveEntry() {
    if (pending !== turn || live) return
    live = true
    clearTimeout(timer)
    capture?.skipTransition()
    finish?.()
    if (destination) return watchEntry()
    // A route can mount after capture has timed out. Its dock still owns
    // arrival, and a late update callback must not navigate a second time.
    timer = setTimeout(clear, 2500)
    if (!turn.started) {
      turn.started = true
      navigate()
    }
  }
  pending = turn
  html.dataset.mobileTabTurn = slide ? (delta > 0 ? 'next' : 'previous') : 'fade'
  if (!document.startViewTransition) return useLiveEntry()
  // Don't spend more than a third of the slide waiting for a screenshot.
  // If the first frame is slow, render the same entry on the live page.
  timer = setTimeout(useLiveEntry, 100)
  try {
    capture = document.startViewTransition(() => new Promise<void>(resolve => {
      if (pending !== turn || turn.started) { resolve(); return }
      finish = resolve
      turn.started = true
      // reLaunch removes the outgoing page before mounting its replacement.
      // Once captured, keep that frame until the new dock arrives. Bound the
      // wait in case navigation fails or the target has no dock.
      if (!inPlace) {
        clearTimeout(timer)
        timer = setTimeout(useLiveEntry, 1000)
      }
      navigate()
    }))
  } catch {
    return useLiveEntry()
  }
  void capture.ready.catch(useLiveEntry)
  void capture.finished.then(() => {
    if (!live && pending === turn) {
      if (destination) clear()
      else useLiveEntry()
    }
  }, useLiveEntry)
}
