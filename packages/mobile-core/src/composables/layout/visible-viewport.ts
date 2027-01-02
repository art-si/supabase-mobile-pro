import { shallowRef, watch } from 'vue'
// #ifdef H5
import { editingHeight, suggestionHeight } from '../../utils/forms/keyboard-layout'
// #endif

export function useVisibleViewport(enabled: () => boolean = () => true) {
  const bounds = shallowRef<{ height: number; top: number; bottom: number }>()
  // #ifdef H5
  watch(enabled, (open, _, cleanup) => {
    if (!open || typeof window === 'undefined') return
    const viewport = window.visualViewport
    const update = () => {
      const layoutHeight = document.documentElement.clientHeight || window.innerHeight
      const top = Math.max(0, viewport?.offsetTop ?? 0)
      bounds.value = viewport && viewport.scale === 1 && viewport.height < layoutHeight - 1
        ? { height: Math.floor(viewport.height), top, bottom: Math.max(0, layoutHeight - viewport.height - top) }
        : undefined
    }
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    update()
    cleanup(() => {
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      bounds.value = undefined
    })
  }, { immediate: true })
  // #endif
  return bounds
}

// #ifdef H5
// Android adjustResize may leave visualViewport.height equal to innerHeight.
// As in Note, keep a pre-edit baseline and forget it on rotation.
export function useEditingViewport(active: () => boolean, change: (height: number) => void) {
  let width = 0, baseline = 0
  watch(active, (editing, _, cleanup) => {
    if (!editing || typeof window === 'undefined') return
    const viewport = window.visualViewport
    let previous = 0
    const update = () => {
      const { innerHeight, innerWidth } = window
      if (width !== innerWidth) baseline = 0
      width = innerWidth
      baseline = Math.max(baseline, innerHeight)
      const height = viewport && viewport.scale !== 1 ? 0 :
        editingHeight(baseline, innerHeight, viewport?.height ?? innerHeight, viewport?.offsetTop ?? 0)
      if (height !== previous) change(height)
      previous = height
    }
    window.addEventListener('resize', update)
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    update()
    cleanup(() => {
      window.removeEventListener('resize', update)
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      if (previous) change(0)
      baseline = 0
    })
  }, { flush: 'sync' })
}

// Bound only the results scroller. Do not resize the map or move the input.
export function fitSuggestionList(list: HTMLElement) {
  const viewport = window.visualViewport
  const rows = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]')).slice(0, 6)
  let frame = 0
  const measure = () => {
    const box = list.getBoundingClientRect()
    if (!box.width || !rows.length) return
    const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight
    // An inline measurement must not expand compact results beyond their
    // 38vh / 320px limit when the keyboard closes.
    const space = Math.min(320, window.innerHeight * .38, bottom - box.top - 16)
    // Row bounds include the leading inset. The trailing inset is 6px on
    // the joined glass surface, while a plain list ends with a border.
    const style = getComputedStyle(list)
    const after = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth)
    const ends = rows.map(row => row.getBoundingClientRect().bottom - box.top + list.scrollTop + after)
    const size = suggestionHeight(space, ends)
    if (size > 0) list.style.maxHeight = size + 'px'
    else list.style.removeProperty('max-height')
  }
  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined
  for (const row of rows) observer?.observe(row)
  window.addEventListener('resize', update)
  viewport?.addEventListener('resize', update)
  viewport?.addEventListener('scroll', update)
  // Pagination reuses the same scroller. Fresh searches mount a new one.
  measure()
  return () => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    window.removeEventListener('resize', update)
    viewport?.removeEventListener('resize', update)
    viewport?.removeEventListener('scroll', update)
    list.style.removeProperty('max-height')
  }
}
// #endif
