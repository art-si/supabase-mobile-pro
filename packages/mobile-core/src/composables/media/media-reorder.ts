import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { elementOf, type ElementTarget } from '../forms/form-focus'
type Point = { clientX: number; clientY: number }
type TouchLike = { touches?: ArrayLike<Point>; changedTouches?: ArrayLike<Point>; cancelable?: boolean; preventDefault?: () => void }
type Rect = { left: number; right: number; top: number; bottom: number }

/** Reorders existing references, never their data. By default media thumbnails swap;
 * insertion previews require the caller to move the keyed item from `from` to `to`. */
export function useMediaReorder(options: {
  root: () => ElementTarget
  enabled: () => boolean
  count: () => number
  swap: (from: number, to: number) => void
  itemSelector?: string
  handleSelector?: string
  holdMouse?: boolean
  previewInsert?: boolean
}) {
  const scope = getCurrentInstance()?.proxy
  const itemSelector = options.itemSelector ?? '.mobile-evidence__item'
  const handleSelector = options.handleSelector ?? '.mobile-evidence__preview[data-reorder-index]'
  const from = ref(-1), target = ref(-1), x = ref(0), y = ref(0), announcement = ref(''), settling = ref(false)
  const dragging = computed(() => from.value >= 0)
  let pending: { index: number; point: Point; touch: boolean } | undefined
  let boxes: Rect[] = [], hold: ReturnType<typeof setTimeout> | undefined
  let suppressUntil = 0, version = 0
  let stopDrop = () => {}
  // #ifdef H5
  let scrollHost: HTMLElement | undefined, startScroll = 0, maxScroll = 0, edgeFrame = 0
  function findScrollHost() {
    for (let node = elementOf(options.root())?.parentElement; node; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll|overlay/.test(getComputedStyle(node).overflowY)) return node
    }
  }
  function stopEdge() { cancelAnimationFrame(edgeFrame); edgeFrame = 0 }
  function edge(point: Point) {
    if (!scrollHost) return true
    const bounds = scrollHost.getBoundingClientRect()
    const top = Math.max(0,bounds.top), bottom = Math.min(window.innerHeight,bounds.bottom)
    if (point.clientX < bounds.left || point.clientX > bounds.right || point.clientY < top || point.clientY > bottom) return false
    const zone = Math.min(52, (bottom-top)/5)
    const towardTop = Math.max(0,zone-(point.clientY-top)), towardBottom = Math.max(0,zone-(bottom-point.clientY))
    const speed = zone > 0 ? Math.round(14*(towardBottom-towardTop)/zone) : 0
    if (speed && Math.hypot(x.value,y.value) > 6) edgeFrame = requestAnimationFrame(() => {
      if (!scrollHost || !dragging.value) return
      const previous = scrollHost.scrollTop
      scrollHost.scrollTop = Math.max(0, Math.min(maxScroll, previous + speed))
      if (scrollHost.scrollTop !== previous) update(point)
    })
    return true
  }
  function items() { return Array.from(elementOf(options.root())?.querySelectorAll<HTMLElement>(itemSelector) ?? []) }
  // #endif
  function measured() {
    return boxes.length === options.count() && boxes.every(r => Number.isFinite(r.left) && Number.isFinite(r.right) &&
      Number.isFinite(r.top) && Number.isFinite(r.bottom) && r.right > r.left && r.bottom > r.top)
  }
  function measure() {
    boxes = []
    // #ifdef H5
    boxes = items().map(node => node.getBoundingClientRect())
    return
    // #endif
    // #ifndef H5
    const current = version
    if (scope) uni.createSelectorQuery().in(scope).selectAll(itemSelector).boundingClientRect((result) => {
      if (current === version && Array.isArray(result)) boxes = result.map(r => ({ left: Number(r.left), right: Number(r.right), top: Number(r.top), bottom: Number(r.bottom) }))
    }).exec()
    // #endif
  }
  function reset() {
    version++
    // #ifdef H5
    stopEdge(); scrollHost = undefined
    // #endif
    clearTimeout(hold)
    pending = undefined
    from.value = target.value = -1
    x.value = y.value = 0
  }
  function cancel() { reset(); stopDrop(); settling.value = false }
  function activate() {
    if (!pending || !options.enabled()) return
    // #ifdef H5
    if (options.previewInsert) {
      measure()
      scrollHost = findScrollHost()
      startScroll = scrollHost?.scrollTop ?? 0
      // A translated child must not extend the scroll range beyond the last real row.
      maxScroll = scrollHost ? scrollHost.scrollHeight - scrollHost.clientHeight : 0
    }
    // #endif
    if (options.previewInsert && !measured()) return
    from.value = target.value = pending.index
    suppressUntil = Date.now() + 600
  }
  function begin(index: number, point: Point, touch: boolean) {
    if (!options.enabled() || options.count() < 2 || !Number.isInteger(index) || index < 0 || index >= options.count()) return
    cancel(); pending = { index, point: {clientX: point.clientX, clientY: point.clientY}, touch }; measure()
    if (touch || options.holdMouse) hold = setTimeout(activate, 320)
  }
  function update(point: Point) {
    if (!pending) return
    if (!options.enabled()) { reset(); return }
    const dx = point.clientX - pending.point.clientX, dy = point.clientY - pending.point.clientY
    if (!dragging.value && Math.hypot(dx,dy) > 6) {
      if (pending.touch || options.holdMouse) { reset(); return }
      activate()
    }
    if (!dragging.value) return
    let hitY = point.clientY
    x.value = dx; y.value = dy
    // #ifdef H5
    if (scrollHost) {
      stopEdge()
      const delta = scrollHost.scrollTop - startScroll
      y.value += delta; hitY += delta
      if (!edge(point)) { target.value = -1; return }
    }
    // #endif
    const pad = options.previewInsert ? 0 : 4
    target.value = boxes.findIndex(r => point.clientX >= r.left - pad && point.clientX <= r.right + pad && hitY >= r.top - pad && hitY <= r.bottom + pad)
  }
  function move(a: number, b: number) {
    options.swap(a,b)
    announcement.value = options.previewInsert ? `已将第 ${a+1} 项移至第 ${b+1} 位` : `已交换第 ${a+1} 项和第 ${b+1} 项`
  }
  function end(event?: TouchLike) {
    if (dragging.value) {
      const last = event?.changedTouches?.[0]
      if (options.previewInsert && last && Number.isFinite(last.clientX) && Number.isFinite(last.clientY)) update(last)
      suppressUntil = Date.now() + 500
      const a = from.value, b = target.value
      if (options.enabled() && b >= 0 && b !== a && b < options.count() && (!options.previewInsert || measured())) {
        // #ifdef H5
        if (options.previewInsert) animateDrop()
        // #endif
        move(a,b)
      }
    }
    reset()
  }
  // #ifdef H5
  function animateDrop() {
    const nodes = items()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const starts = reduced ? [] : nodes.map(node => node.getBoundingClientRect())
    const animations: Animation[] = []
    let active = true, frame = 0
    stopDrop = () => { active = false; cancelAnimationFrame(frame); animations.forEach(effect => effect.cancel()); stopDrop = () => {} }
    settling.value = true
    void nextTick(() => {
      if (!active) return
      nodes.forEach((node,index) => {
        const before = starts[index]
        if (!before || !node.isConnected || !node.animate) return
        const after = node.getBoundingClientRect(), dx = before.left-after.left, dy = before.top-after.top
        if (Math.abs(dx)+Math.abs(dy) > 0.5) animations.push(node.animate([
          { transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }
        ], { duration: 160, easing: 'cubic-bezier(.2,.72,.3,1)' }))
      })
      frame = requestAnimationFrame(() => { settling.value = false })
    })
  }
  // #endif
  function pointerMove(event: PointerEvent) {
    if (event.pointerType !== 'touch' && pending && !pending.touch) { update(event); if (dragging.value) event.preventDefault() }
  }
  function startTouch(index: number, event: TouchLike) {
    if (event.touches?.length !== 1) { reset(); return }
    const point = event.touches[0]; if (point) begin(index,point,true)
  }
  function moveTouch(event: TouchLike) {
    if (!pending?.touch) return
    if (event.touches?.length !== 1) { reset(); return }
    const point=event.touches[0]; if (point) { update(point); if (dragging.value && event.cancelable) event.preventDefault?.() }
  }
  function touchStart(index: number, event: TouchLike) {
    // #ifndef H5
    startTouch(index,event)
    // #endif
  }
  function touchMove(event: TouchLike) {
    // #ifndef H5
    moveTouch(event)
    // #endif
  }
  function key(index: number, event: KeyboardEvent) {
    if (event.key === 'Escape' && pending) { event.preventDefault(); suppressUntil=Date.now()+400; reset(); return }
    if (!options.enabled() || !event.altKey || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return
    measure()
    const columns = boxes.filter((r) => Math.abs(r.top - (boxes[0]?.top || 0)) < 5).length || 1
    const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' ? -columns : columns
    const to = index + offset
    event.preventDefault(); event.stopPropagation()
    if (to < 0 || to >= options.count()) return
    move(index,to)
    // #ifdef H5
    void nextTick(() => {
      const handle = Array.from(elementOf(options.root())?.querySelectorAll<HTMLElement>(handleSelector) ?? []).find(node => Number(node.dataset.reorderIndex) === to)
      const focusable = 'button, [tabindex]'
      ;(handle?.matches(focusable) ? handle : handle?.querySelector<HTMLElement>(focusable))?.focus()
    })
    // #endif
  }
  function style(index: number) {
    if (from.value === index) return { transform: `translate(${x.value}px, ${y.value}px)`, zIndex: 10 }
    const a = from.value, b = target.value
    if (!options.previewInsert || a < 0 || b < 0) return {}
    const slot = a < index && index <= b ? index - 1 : b <= index && index < a ? index + 1 : index
    const src = boxes[index], dst = boxes[slot]
    return slot !== index && src && dst ? { transform: `translate(${dst.left - src.left}px, ${dst.top - src.top}px)` } : {}
  }
  function allowClick() { return Date.now() >= suppressUntil }
  function context(event: Event) { if (options.enabled()) event.preventDefault() }
  // Uni buttons normalize template events; keep the real touch/pointer stream,
  // including when the finger leaves its handle. A conditional grid can remount.
  // #ifdef H5
  watch(() => elementOf(options.root()), (root, _old, cleanup) => {
    if (!root) return
    function preview(event: Event) {
      const node=event.target instanceof Element ? event.target.closest<HTMLElement>(handleSelector) : null
      return node && root?.contains(node) ? node : null
    }
    function pointerDown(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return
      const node=preview(event)
      if (!node) return
      begin(Number(node.dataset.reorderIndex),event,false)
      if (pending && !options.holdMouse) node.setPointerCapture?.(event.pointerId)
    }
    function pointerUp(event: PointerEvent) { if (event.pointerType !== 'touch' && pending && !pending.touch) { if (dragging.value) update(event); end() } }
    function pointerCancel(event: PointerEvent) { if (event.pointerType !== 'touch' && !pending?.touch) reset() }
    function touchDown(event: TouchEvent) {
      const node=preview(event)
      if (node) startTouch(Number(node.dataset.reorderIndex),event)
    }
    function touchEnd(event: TouchEvent) {
      if (!pending?.touch) return
      if (dragging.value && event.changedTouches[0]) update(event.changedTouches[0])
      end()
    }
    function keyDown(event: KeyboardEvent) {
      const node=preview(event)
      if (node) key(Number(node.dataset.reorderIndex),event)
    }
    function preventDrag(event: Event) { if (preview(event) && options.enabled()) event.preventDefault() }
    root.addEventListener('pointerdown',pointerDown)
    root.addEventListener('touchstart',touchDown,{passive:true})
    root.addEventListener('dragstart',preventDrag)
    root.addEventListener('contextmenu',context)
    root.addEventListener('keydown',keyDown,true)
    document.addEventListener('pointermove',pointerMove,{passive:false})
    document.addEventListener('pointerup',pointerUp)
    document.addEventListener('pointercancel',pointerCancel)
    document.addEventListener('touchmove',moveTouch,{passive:false})
    document.addEventListener('touchend',touchEnd,true)
    document.addEventListener('touchcancel',reset)
    window.addEventListener('blur',reset)
    window.addEventListener('resize',reset)
    cleanup(() => {
      root.removeEventListener('pointerdown',pointerDown)
      root.removeEventListener('touchstart',touchDown)
      root.removeEventListener('dragstart',preventDrag)
      root.removeEventListener('contextmenu',context)
      root.removeEventListener('keydown',keyDown,true)
      document.removeEventListener('pointermove',pointerMove)
      document.removeEventListener('pointerup',pointerUp)
      document.removeEventListener('pointercancel',pointerCancel)
      document.removeEventListener('touchmove',moveTouch)
      document.removeEventListener('touchend',touchEnd,true)
      document.removeEventListener('touchcancel',reset)
      window.removeEventListener('blur',reset)
      window.removeEventListener('resize',reset)
      cancel()
    })
  }, { flush: 'post', immediate: true })
  // #endif
  watch([options.enabled, options.count],cancel)
  onBeforeUnmount(cancel)
  return { from,target,dragging,settling,announcement,touchStart,touchMove,end,cancel,key,style,allowClick,context }
}
