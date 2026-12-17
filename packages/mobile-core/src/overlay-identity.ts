import { computed, getCurrentInstance, inject, onBeforeUnmount, ref, watch, type InjectionKey, type Ref } from 'vue'
import { createNativeOverlayStack, type NativeOverlayStack } from './native-overlay-stack'
import { resetRootBack } from './root-back'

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
export function useNativeOverlayPresentation(open: () => boolean, minimum = () => 40) {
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
  watch(presented, visible => {
    if (visible) {
      resetRootBack()
      zIndex.value = stack.activate(key, minimum())
    }
    else stack.deactivate(key)
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => stack.deactivate(key))
  return { host, presented, zIndex, isTop: () => stack.isTop(key) }
}
