import { nextTick, onScopeDispose, ref } from 'vue'

type FieldErrors = Record<string, string>
type FormStepOptions<T> = {
  locked: () => boolean
  validate: (step: number, context: T) => FieldErrors
  expand?: (errors: FieldErrors) => void
  reveal: (field: string) => void
}

/** Steps own navigation and error presentation. The caller owns the form and submission. */
export function useFormSteps<T>(steps: readonly string[], options: FormStepOptions<T>) {
  const step = ref(0)
  const errors = ref<FieldErrors>({})
  const message = ref('')
  let revision = 0
  onScopeDispose(() => { revision++ })

  function go(target: number) {
    if (options.locked() || !Number.isInteger(target) || target < 0 || target >= steps.length) return
    const current = ++revision
    step.value = target
    errors.value = {}
    message.value = ''
    void nextTick(() => {
      if (current === revision) uni.pageScrollTo({ scrollTop: 0, duration: 0 })
    })
  }

  // Recheck only after the user has tried to leave the current step.
  function revalidate(context: T) {
    if (Object.keys(errors.value).length) errors.value = options.validate(step.value, context)
  }

  /** Returns true only when every step is valid and the last step is visible. */
  function advance(context: T) {
    if (options.locked() || !steps.length) return false
    revision++
    for (let i = 0; i <= step.value; i++) {
      const invalid = options.validate(i, context)
      const first = Object.keys(invalid)[0]
      if (!first) continue
      if (i !== step.value) go(i)
      errors.value = invalid
      options.expand?.(invalid)
      const current = revision
      void nextTick(() => {
        if (current === revision && errors.value[first]) options.reveal(first)
      })
      return false
    }
    if (step.value === steps.length - 1) {
      errors.value = {}
      return true
    }
    go(step.value + 1)
    return false
  }

  return { step, errors, message, go, revalidate, advance }
}
