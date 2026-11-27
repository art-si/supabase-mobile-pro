import type { InjectionKey, Ref } from 'vue'

export const sheetVisibilityKey: InjectionKey<Readonly<Ref<boolean>>> =
  Symbol('mobile-sheet-visibility')

let dialogSequence = 0

export function nextConfirmMessageId() {
  return `mobile-confirm-message-${++dialogSequence}`
}
