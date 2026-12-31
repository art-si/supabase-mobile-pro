import type { InjectionKey, Ref } from 'vue'

export const mobileFieldContext: InjectionKey<Readonly<Ref<{
  describedBy?: string
  invalid: boolean
}>>> = Symbol('mobile-field')

export const mobileFieldFocusReporter: InjectionKey<(focused: boolean) => void> = Symbol('mobile-field-focus-reporter')
