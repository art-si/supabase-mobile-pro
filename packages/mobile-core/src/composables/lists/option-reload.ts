import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** A result from a dismissed picker must not change the next opening's status. */
export function useOptionReload(
  open: Readonly<Ref<boolean>>,
  props: { reloadOptions?: () => Promise<void> },
  afterReload?: () => void,
) {
  const reloading = ref(false)
  const reloadError = ref(false)
  let revision = 0
  function reset() {
    revision++
    reloadError.value = reloading.value = false
  }
  watch(open, visible => { if (!visible) reset() }, { flush: 'sync' })
  onScopeDispose(reset)
  async function reload() {
    if (!open.value || !props.reloadOptions || reloading.value) return
    const request = ++revision
    reloadError.value = false
    reloading.value = true
    try {
      await props.reloadOptions()
      if (request === revision) afterReload?.()
    } catch {
      if (request === revision) reloadError.value = true
    } finally {
      if (request === revision) reloading.value = false
    }
  }
  return { reloading, reloadError, reload }
}
