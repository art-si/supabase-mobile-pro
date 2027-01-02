import { computed, getCurrentInstance, inject, onBeforeUnmount, ref, watch, type InjectionKey, type Ref } from 'vue'
import { createNativeOverlayStack, type NativeOverlayStack } from '../../utils/platform/native/overlays/native-overlay-stack'
import { resetRootBack } from '../navigation/back/root-back'

export const sheetVisibilityKey: InjectionKey<Readonly<Ref<boolean>>> =
  Symbol('mobile-sheet-visibility')

let dialogSequence = 0

export function nextConfirmMessageId() {
  return `mobile-confirm-message-${++dialogSequence}`
}

export interface NativeOverlayHost {
  selector: string
  ready: Readonly<Ref<boolean>>
  stack: NativeOverlayStack
}
export const nativeOverlayHostKey: InjectionKey<NativeOverlayHost> = Symbol('mobile-native-overlay-host')
let workspaceOverlaySequence = 0
export function nextWorkspaceOverlayId() {
  return `mobile-workspace-overlay-${++workspaceOverlaySequence}`
}
const pageOverlayStacks = new WeakMap<object, NativeOverlayStack>()
// Nested workspaces can present over a dock owned by the outer workspace.
// Suspend backdrop capture across the entire page until the exit has finished.
const pageCovers = new WeakMap<object, Ref<number>>()
export function usePageCovers() {
  const page = getCurrentInstance()?.root
  const count = page && pageCovers.get(page)
  if (count) return count
  const next = ref(0)
  if (page) pageCovers.set(page, next)
  return next
}

export function useNativeOverlayPresentation(open: () => boolean, minimum = () => 40, leaveDuration = () => 240) {
  const covers = usePageCovers()
  const host = inject(nativeOverlayHostKey, undefined)
  const page = getCurrentInstance()?.root
  let stack = host?.stack || (page && pageOverlayStacks.get(page))
  if (!stack) {
    stack = createNativeOverlayStack()
    if (page) pageOverlayStacks.set(page, stack)
  }
  const key = Symbol('mobile-native-overlay')
  const zIndex = ref(minimum())
  const presented = computed(() => open() && (!host || host.ready.value))
  watch(presented, (visible, _, cleanup) => {
    if (!visible) return
    covers.value++
    cleanup(() => setTimeout(() => { covers.value-- }, leaveDuration()))
  }, { immediate: true, flush: 'sync' })
  watch(presented, visible => {
    if (visible) {
      resetRootBack()
      zIndex.value = stack.activate(key, minimum())
    }
    else stack.deactivate(key)
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => stack.deactivate(key))
  return {
    host, presented, zIndex, isTop: () => stack.isTop(key),
    handleBack: (dismiss: () => void) => stack.handleBack(key, dismiss)
  }
}
