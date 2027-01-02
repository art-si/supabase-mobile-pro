import { computed, nextTick, onScopeDispose, ref, watch, watchPostEffect, type ComponentPublicInstance, type Ref } from 'vue'
// #ifdef MP-WEIXIN
import { getCapsuleClearance } from '../layout/system-insets'
// #endif
// #ifdef APP && VUE3-VAPOR
import { getSafeTop } from '../layout/system-insets'
type NativeScrollElement = {
  getBoundingClientRect(): { top: number; bottom: number };
  scrollBy(x: number, y: number): void;
}
// #endif

export type ElementTarget = HTMLElement | { $el?: unknown } | null | undefined
export const workspaceScrollBodyKey = Symbol('workspace-scroll-body')

export function useFieldKeyboard(open: () => boolean, adjustPosition: boolean) {
  const keyboardHeight = ref(0)
  const target = ref('')
  function fieldKeyboard(height: number, field: string) {
    if (adjustPosition || !open()) return
    // A late blur from the previous field must not collapse the current one.
    if (!height && target.value !== field) return
    keyboardHeight.value = height
    target.value = height ? field : ''
  }
  watch(open, visible => {
    if (visible) return
    keyboardHeight.value = 0
    target.value = ''
  })
  return { adjustPosition, keyboardHeight, target, fieldKeyboard }
}

/** Native editors need a fresh focus transition even when the same field fails twice. */
export function useInvalidFieldFocus(open: () => boolean) {
  const requestedFocus = ref('')
  // #ifndef H5
  watch(open, active => { if (!active) requestedFocus.value = '' })
  // #endif
  async function focusInvalid(id: string) {
    // #ifdef H5
    await revealControl(id, { when: open })
    // #endif
    // #ifndef H5
    requestedFocus.value = ''
    await nextTick()
    if (open()) requestedFocus.value = id
    // #endif
  }
  return { requestedFocus, focusInvalid }
}

/** A measured sheet can keep a visible field, its label and its error in place. */
export function useSheetFieldKeyboard(open: () => boolean, scrollBodyId?: string) {
  let pan = !scrollBodyId
  // #ifdef APP && VUE3-VAPOR
  pan = false
  // #endif
  const { adjustPosition, keyboardHeight, target, fieldKeyboard } = useFieldKeyboard(open, pan)
  const { requestedFocus, focusInvalid } = useInvalidFieldFocus(open)
  const bodyScrollTarget = computed(() => {
    if (!scrollBodyId) return target.value ? `${target.value}-field-label` : undefined
    // #ifndef H5 || APP-ANDROID
    return target.value || requestedFocus.value
    // #endif
    return undefined
  })
  // #ifdef APP-ANDROID && VUE3-VAPOR
  function reveal(id: string) {
    const native = uni as typeof uni & { getElementById?(id: string): NativeScrollElement | null }
    const body = scrollBodyId && native.getElementById?.(scrollBodyId)
    const input = native.getElementById?.(id)
    if (!body || !input) return
    const bounds = body.getBoundingClientRect()
    const room = bounds.bottom - bounds.top
    const editor = input.getBoundingClientRect()
    let start = native.getElementById?.(id + '-field-label')?.getBoundingClientRect().top ?? editor.top
    let end = native.getElementById?.(id + '-error')?.getBoundingClientRect().bottom ?? editor.bottom
    if (room <= 0 || editor.bottom <= editor.top) return
    // At large type or in landscape, give the editor priority over extra
    // padding, then over the validation message and finally over the label.
    if (end - start > room) end = editor.bottom
    if (end - start > room) start = editor.top
    const inset = Math.min(12, Math.max(0, (room - (end - start)) / 2))
    const above = start - bounds.top - inset
    const below = end - bounds.bottom + inset
    const distance = above < 0 ? above : Math.min(above, Math.max(0, below))
    if (Math.abs(distance) > .5) body.scrollBy(0, distance)
  }
  if (scrollBodyId) watch([target, keyboardHeight, requestedFocus, open], ([field, height, invalid, active], _, cleanup) => {
    const id = invalid || (height ? field : '')
    if (!active || !id) return
    // Wait for the keyboard frame and any validation text to be laid out.
    const timer = setTimeout(() => { if (open()) reveal(id) }, 80)
    cleanup(() => clearTimeout(timer))
  }, { flush: 'post' })
  // #endif
  if (scrollBodyId) watch(target, field => {
    if (field && field !== requestedFocus.value) requestedFocus.value = ''
  })
  return { adjustPosition, keyboardHeight, bodyScrollTarget, fieldKeyboard, requestedFocus, focusInvalid }
}

/** Pair with a keyboard-height spacer at the end of a page-scrolling form. */
export function usePageFieldKeyboard(
  open: () => boolean,
  options: {
    dockId?: string
    scrollBodyId?: string
    group?: { headingId?: string; startId: string; endId: string }
  } = {}
) {
  let pan = true
  // #ifdef APP-HARMONY && VUE3-VAPOR
  pan = false
  // #endif
  // #ifdef H5
  if (options.group) pan = false
  // #endif
  const { adjustPosition, keyboardHeight, target, fieldKeyboard } = useFieldKeyboard(open, pan)
  const keyboardInset = computed(() => {
    if (!keyboardHeight.value) return 0
    // #ifdef H5
    const viewport = window.visualViewport
    return viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
    // #endif
    // #ifndef H5
    // The form already reserves the gesture area below its last action.
    const { safeAreaInsets, safeArea, screenHeight } = uni.getWindowInfo()
    const bottom = safeAreaInsets?.bottom ?? (safeArea ? screenHeight - safeArea.bottom : 0)
    return Math.max(0, keyboardHeight.value - Math.max(0, bottom))
    // #endif
  })
  // #ifdef H5
  if (options.group) {
    const { headingId, startId, endId } = options.group
    watch([target, keyboardHeight], ([field, height], _, onCleanup) => {
      if (!field || !height) return
      const frame = requestAnimationFrame(() => {
        const viewport = window.visualViewport
        if (viewport && viewport.scale !== 1) return
        const origin = viewport?.offsetTop ?? 0
        const top = origin + 12
        const dock = options.dockId ? document.getElementById(options.dockId)?.getBoundingClientRect() : undefined
        const viewportBottom = origin + (viewport?.height ?? window.innerHeight)
        const space = Math.min(viewportBottom, dock?.height ? dock.top : viewportBottom) - top - 12
        if (space <= 0) return
        const end = document.getElementById(endId)?.getBoundingClientRect()
        const groupStart = [headingId, startId].map(id => id && document.getElementById(id))
          .find(el => el && end && end.bottom - el.getBoundingClientRect().top <= space)
        const start = groupStart || document.activeElement?.closest<HTMLElement>('.mobile-field')
        if (!start) return
        const bounds = start.getBoundingClientRect()
        const bottom = groupStart && end ? end.bottom : bounds.bottom
        if (bounds.top >= top && bottom <= top + space) return
        start.style.scrollMarginTop = top + 'px'
        start.scrollIntoView({ block: 'start', inline: 'nearest' })
        start.style.removeProperty('scroll-margin-top')
      })
      onCleanup(() => cancelAnimationFrame(frame))
    }, { flush: 'post' })
  }
  // #endif
  // #ifdef APP-HARMONY && VUE3-VAPOR
  // Window panning moves the fixed status cover too. Keep visible fields still
  // and use the same page scroll path as validation for obscured fields.
  watch([target, keyboardHeight], ([field, height], _, onCleanup) => {
    if (!field || !height) return
    const { dockId, scrollBodyId, group } = options
    const timer = setTimeout(() => {
      const native = uni as typeof uni & {
        getElementById?(id: string): { getBoundingClientRect(): { top: number; bottom: number } } | null
      }
      const label = native.getElementById?.(field + '-field-label')?.getBoundingClientRect()
      const input = native.getElementById?.(field)?.getBoundingClientRect()
      const dock = dockId ? native.getElementById?.(dockId)?.getBoundingClientRect() : undefined
      const visibleBottom = Math.min(dock?.top ?? Infinity, uni.getWindowInfo().windowHeight - height)
      const when = () => target.value === field && open()
      // Keep a short form and its action together. Larger forms follow the active field.
      if (group) {
        const end = native.getElementById?.(group.endId)?.getBoundingClientRect()
        const top = getSafeTop() + 12
        for (const id of [group.headingId, group.startId]) {
          if (!id || !end) continue
          const start = native.getElementById?.(id)?.getBoundingClientRect()
          if (!start || end.bottom - start.top > visibleBottom - top - 12) continue
          if (start.top < top - 1 || end.bottom > visibleBottom - 12) {
            void revealControl(id, { focus: false, scrollBodyId, when })
          }
          return
        }
      }
      if (label && input && label.top >= getSafeTop() + 8 &&
          input.bottom <= visibleBottom - 16) return
      void revealField(field, { focus: false, scrollBodyId, when })
    }, 60)
    onCleanup(() => clearTimeout(timer))
  }, { flush: 'post' })
  // #endif
  return { adjustPosition, keyboardInset, fieldKeyboard }
}

/** Keep a page-based editor reachable when its native field disables automatic panning. */
export function usePageKeyboardAvoidance(id: string, options: {
  height?: Ref<number>;
  visibleFrame?: () => { top: number; bottom: number };
  active?: () => boolean;
  nativeScope?: ComponentPublicInstance | null;
  scrollBodyId?: string;
} = {}) {
  const height = options.height ?? ref(0)
  const spacerStyle = computed(() => ({ height: `${height.value}px`, flexShrink: 0 }))
  let revision = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  async function update(value: number) {
    const current = ++revision
    clearTimeout(timer)
    height.value = options.active?.() === false || !Number.isFinite(value) ? 0 : Math.max(0, value)
    // #ifdef APP && VUE3-VAPOR
    const currentReveal = () => current === revision && height.value > 0 && options.active?.() !== false
    const reveal = () => {
      if (!currentReveal()) return
      if (options.visibleFrame && options.scrollBodyId) {
        const native = uni as typeof uni & { getElementById?(id: string): NativeScrollElement | null }
        const field = native.getElementById?.(id)?.getBoundingClientRect()
        const body = native.getElementById?.(options.scrollBodyId)
        if (!field || !body) return
        const frame = options.visibleFrame()
        // Keep a short form together without hiding the heading just above it.
        // Leave a form taller than the visible area to native focus panning.
        if (field.bottom - field.top > frame.bottom - frame.top - 24) return
        const distance = field.bottom > frame.bottom - 12 ? field.bottom - frame.bottom + 12
          : Math.min(0, field.top - frame.top - 12)
        if (Math.abs(distance) > .5) body.scrollBy(0, distance)
        return
      }
      return revealControl(id, { focus: false, nativeScope: options.nativeScope, scrollBodyId: options.scrollBodyId, when: currentReveal })
    }
    if (height.value <= 0) return
    await nextTick()
    await reveal()
    if (current === revision && height.value > 0) timer = setTimeout(() => { void reveal() }, 250)
    // #endif
  }
  onScopeDispose(() => { revision++; clearTimeout(timer) })
  return { height, spacerStyle, update }
}

export function elementOf(target: ElementTarget) {
  if (typeof HTMLElement === 'undefined') return undefined
  if (target instanceof HTMLElement) return target
  return target?.$el instanceof HTMLElement ? target.$el : undefined
}

export function nativeFieldOf(target: ElementTarget) {
  const element = elementOf(target)
  if (!element) return undefined
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) return element
  return element.querySelector<HTMLInputElement | HTMLTextAreaElement>('input,textarea')
}

// Password managers can fill the DOM without notifying Uni. Sync its internal
// value before focus or password visibility changes can erase the fill.
export function syncNativeField(target: ElementTarget, value: string) {
  // #ifdef H5
  const input = nativeFieldOf(target)
  if (input?.value && input.value !== value) input.dispatchEvent(new Event('input'))
  // #endif
}

const controlSelector = 'button,input,select,textarea,a[href],[tabindex],[contenteditable="true"]'

export function tabStops(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(controlSelector)).filter((element) =>
    element.tabIndex >= 0 &&
    !element.matches(':disabled,[type="hidden"],[aria-disabled="true"]') &&
    !element.closest('[inert],[aria-hidden="true"]') &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible'
  )
}

/** Uni-app exposes some input attributes on its wrapper instead of the editable element. */
export function useNativeFieldAttributes(
  read: () => Record<string, string | undefined>,
  fieldRoot?: Ref<ElementTarget>,
  editable?: Ref<HTMLInputElement | HTMLTextAreaElement | undefined>
) {
  const control = ref<ElementTarget>()
  // #ifdef H5
  watchPostEffect((onCleanup) => {
    const attributes = read()
    const field = elementOf(fieldRoot?.value)
    const target = control.value
    const apply = () => {
      const input = nativeFieldOf(field) ?? nativeFieldOf(target)
      if (editable) editable.value = input ?? undefined
      if (!input) return
      // Only the browser knows when a password manager has filled the editor
      // without an input event. Let it paint the hint instead of Uni's overlay.
      if ('placeholder' in attributes) {
        const hint = input.parentElement?.querySelector<HTMLElement>('.uni-input-placeholder, .uni-textarea-placeholder')
        if (hint) hint.hidden = true
      }
      for (const [name, value] of Object.entries(attributes)) {
        if (value === undefined) input.removeAttribute(name)
        else input.setAttribute(name, value)
      }
    }
    apply()
    // Web Vapor can mount Uni's editable input after the first template ref is delivered.
    // #ifdef VUE3-VAPOR
    if (field && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(apply)
      observer.observe(field, { childList: true, subtree: true })
      onCleanup(() => observer.disconnect())
    }
    // #endif
  })
  // #endif
  return control
}

/** Use for validation on a MobileField with a visible label. Native scroll
 * aligns the target's top edge, whereas H5 needs the focusable control. */
export function revealField(id: string, options?: Parameters<typeof revealControl>[1]) {
  // #ifdef APP && VUE3-VAPOR
  id = `${id}-field-label`
  // #endif
  return revealControl(id, options)
}

export async function revealControl(id: string, options: { focus?: boolean; nativeScope?: ComponentPublicInstance | null; scrollBodyId?: string; when?: () => boolean } = {}) {
  const { focus = true, nativeScope, scrollBodyId } = options
  await nextTick()
  if (options.when?.() === false) return
  // #ifdef H5
  const field = document.getElementById(id)
  if (!field) return
  field.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' })
  if (focus) {
    const target = field.matches(controlSelector) && !field.matches(':disabled,[aria-disabled="true"]')
      ? field
      : tabStops(field)[0]
    target?.focus({ preventScroll: true })
  }
  // #endif
  // #ifdef MP-WEIXIN
  const offset = getCapsuleClearance() + 12
  if (nativeScope) {
    const query = uni.createSelectorQuery().in(nativeScope)
    query.select(`#${id}`).boundingClientRect()
    query.selectViewport().scrollOffset(() => {})
    query.exec(([target, viewport]: [UniApp.NodeInfo | null, UniApp.NodeInfo | null]) => {
      if (typeof target?.top === 'number' && typeof viewport?.scrollTop === 'number') {
        uni.pageScrollTo({ scrollTop: Math.max(0, viewport.scrollTop + target.top - offset), duration: 0 })
      }
    })
    return
  }
  uni.pageScrollTo({ selector: `#${id}`, duration: 0, offsetTop: -offset })
  // #endif
  // #ifndef H5 || MP-WEIXIN
  // #ifdef APP && VUE3-VAPOR
  const native = uni as typeof uni & { getElementById?(id: string): NativeScrollElement | null }
  // Keep the field name and required marker above the first invalid control.
  const labelId = id + '-field-label'
  const targetId = native.getElementById?.(labelId) ? labelId : id
  if (scrollBodyId) {
    const scrollBody = native.getElementById?.(scrollBodyId)
    const field = native.getElementById?.(targetId)
    if (scrollBody && field) {
      scrollBody.scrollBy(0, field.getBoundingClientRect().top - scrollBody.getBoundingClientRect().top - 12)
      return
    }
  }
  if (nativeScope) {
    const offset = getSafeTop() + 12
    const query = uni.createSelectorQuery().in(nativeScope)
    query.select(`#${targetId}`).boundingClientRect()
    query.selectViewport().scrollOffset(() => {})
    query.exec(([target, viewport]: [UniApp.NodeInfo | null, UniApp.NodeInfo | null]) => {
      if (options.when?.() === false) return
      if (typeof target?.top === 'number' && typeof viewport?.scrollTop === 'number') {
        uni.pageScrollTo({ scrollTop: Math.max(0, viewport.scrollTop + target.top - offset), duration: 0 })
      } else uni.pageScrollTo({ selector: `#${targetId}`, duration: 0, offsetTop: -offset })
    })
    return
  }
  uni.pageScrollTo({ selector: `#${targetId}`, duration: 0, offsetTop: -(getSafeTop() + 12) })
  // #endif
  // #ifndef APP && VUE3-VAPOR
  uni.pageScrollTo({ selector: `#${id}`, duration: 0 })
  // #endif
  // #endif
}
