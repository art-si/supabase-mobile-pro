import { nextTick, onMounted, watch } from 'vue'
import { onPageShow } from '@dcloudio/uni-app'
import './styles/tab-transition.scss'

// A tab may change in place, mount a new route, or uncover a cached route.
// Only the destination dock knows when the correct page has rendered.
type Arrival = { key: string; ready: (root: HTMLElement) => void; cancel: () => void }
let pending: Arrival | undefined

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
  watch(active, arrive, { flush: 'post' })
}

export function switchWebTab(key: string, delta: number, slide: boolean, navigate: () => void) {
  pending?.cancel()
  if (!delta || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate()
    return
  }
  const html = document.documentElement
  const direction = delta > 0 ? 1 : -1
  let destination: HTMLElement | undefined
  let finish: (() => void) | undefined
  let skip: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout>
  const clear = () => {
    clearTimeout(timer)
    finish?.()
    if (pending !== turn) return
    pending = undefined
    destination?.removeAttribute('data-mobile-tab-enter')
    delete html.dataset.mobileTabArrived
    html.style.removeProperty('--mobile-tab-foot')
    delete html.dataset.mobileTabTurn
  }
  const turn: Arrival = {
    key,
    cancel() { skip?.(); clear() },
    ready(root) {
      clearTimeout(timer)
      if (finish) {
        // Capture only the departing viewport. Chromium removes a captured
        // destination from hit testing until its transition finishes.
        destination = root
        const dock = root.querySelector('.bottom-nav')
        const foot = dock ? Math.max(0, innerHeight - dock.getBoundingClientRect().top) : 0
        html.style.setProperty('--mobile-tab-foot', foot + 'px')
        html.dataset.mobileTabArrived = ''
        root.dataset.mobileTabEnter = ''
        finish()
        return
      }
      // Older WebViews can move the live destination without duplicating a
      // feed, a map, or any form controls. The bottom bar remains a sibling.
      const body = root.querySelector<HTMLElement>('.mobile-tab-body, .mobile-scene-fade, [role="main"]')
      const animation = body?.animate?.(slide
        ? [{ transform: 'translateX(' + direction * 100 + '%)' }, { transform: 'translateX(0)' }]
        : [{ opacity: 0 }, { opacity: 1 }],
      { duration: slide ? 300 : 220, easing: slide ? 'ease-out' : 'ease-in-out' })
      if (!animation) return clear()
      skip = () => animation.cancel()
      void animation.finished.then(clear, clear)
    }
  }
  pending = turn
  // Do not hold a slow or rejected route open behind a transition.
  timer = setTimeout(turn.cancel, 650)
  if (!document.startViewTransition) {
    html.dataset.mobileTabTurn = 'fallback'
    navigate()
    return
  }
  html.dataset.mobileTabTurn = slide ? (direction > 0 ? 'next' : 'previous') : 'fade'
  // Only the old viewport is a snapshot. The destination and dock remain live.
  const transition = document.startViewTransition(() => new Promise<void>(resolve => {
    finish = resolve
    if (pending !== turn) { resolve(); return }
    navigate()
  }))
  skip = () => transition.skipTransition()
  void transition.ready.catch(() => {})
  void transition.finished.then(clear, clear)
}
