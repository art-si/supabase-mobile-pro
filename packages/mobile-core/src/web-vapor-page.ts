import { getCurrentInstance, onBeforeMount } from 'vue'

/** HBuilderX 5.34 registers page hooks in Web Vapor, but skips the H5 page options initializer. */
export function useWebVaporPageLifecycle() {
  const current = getCurrentInstance()
  if (!current) return
  const page = current as typeof current & { $pageInstance?: typeof current; __isVisible?: boolean }
  if (page.$pageInstance !== current) return
  onBeforeMount(() => {
    if (page.__isVisible) return
    // H5's own initializer supplies the route query and handles preloaded pages and dialogs.
    const initialize = page.appContext.config.globalProperties.$applyOptions
    if (typeof initialize === 'function') initialize({ mpType: 'page' }, page, page.proxy)
  })
}
