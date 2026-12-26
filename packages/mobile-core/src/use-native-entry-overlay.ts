import { onMounted, ref, watch, type Ref } from 'vue'

// Android Vapor can lose fixed descendants inserted after a privacy gate.
// Only the replacement page should mount the navigation and its native effects.
// The consumer owns the route and any tab or deep-link parameters.
export function useNativeEntryOverlay(ready: Readonly<Ref<boolean>>, destination: () => string) {
  const visible = ref(ready.value)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  if (!visible.value) {
    onMounted(() => {
      const depth = getCurrentPages().length
      function restore() {
        const url = destination()
        const pages = getCurrentPages()
        const reveal = () => { visible.value = true }
        // The native bridge can return fresh JS wrappers on every call.
        if (pages.length !== depth || pages.at(-1)?.route !== url.split('?')[0].replace(/^\//, '')) {
          reveal()
          return
        }
        // A gated root has no previous page. Preserve a nested page's history.
        if (pages.length === 1) uni.reLaunch({ url, fail: reveal })
        else uni.redirectTo({ url, fail: reveal })
      }
      if (ready.value) restore()
      else watch(ready, accepted => { if (accepted) restore() }, { once: true, flush: 'post' })
    })
  }
  // #endif
  // #ifndef APP-ANDROID && VUE3-VAPOR
  return ready
  // #endif
  return visible
}
