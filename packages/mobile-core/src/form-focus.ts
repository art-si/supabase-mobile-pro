import { computed, nextTick, onScopeDispose, ref, watchPostEffect, type ComponentPublicInstance, type Ref } from 'vue'
// #ifdef MP-WEIXIN
import { getCapsuleClearance } from './system-insets'
// #endif
// #ifdef APP && VUE3-VAPOR
import { getSafeTop } from './system-insets'
type NativeScrollElement = {
  getBoundingClientRect(): { top: number };
  scrollBy(x: number, y: number): void;
}
// #endif

export type ElementTarget = HTMLElement | { $el?: unknown } | null | undefined

/** Keep a page-based editor reachable when its native field disables automatic panning. */
export function usePageKeyboardAvoidance(id: string, options: {
  height?: Ref<number>;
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
  if (scrollBodyId) {
    const native = uni as typeof uni & { getElementById?(id: string): NativeScrollElement | null }
    const scrollBody = native.getElementById?.(scrollBodyId)
    const field = native.getElementById?.(id)
    if (scrollBody && field) {
      scrollBody.scrollBy(0, field.getBoundingClientRect().top - scrollBody.getBoundingClientRect().top - 12)
      return
    }
  }
  if (nativeScope) {
    const offset = getSafeTop() + 12
    const query = uni.createSelectorQuery().in(nativeScope)
    query.select(`#${id}`).boundingClientRect()
    query.selectViewport().scrollOffset(() => {})
    query.exec(([target, viewport]: [UniApp.NodeInfo | null, UniApp.NodeInfo | null]) => {
      if (options.when?.() === false) return
      if (typeof target?.top === 'number' && typeof viewport?.scrollTop === 'number') {
        uni.pageScrollTo({ scrollTop: Math.max(0, viewport.scrollTop + target.top - offset), duration: 0 })
      } else uni.pageScrollTo({ selector: `#${id}`, duration: 0, offsetTop: -offset })
    })
    return
  }
  uni.pageScrollTo({ selector: `#${id}`, duration: 0, offsetTop: -(getSafeTop() + 12) })
  // #endif
  // #ifndef APP && VUE3-VAPOR
  uni.pageScrollTo({ selector: `#${id}`, duration: 0 })
  // #endif
  // #endif
}
