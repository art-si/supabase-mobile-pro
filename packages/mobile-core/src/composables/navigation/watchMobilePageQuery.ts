// #ifdef H5
import { getCurrentInstance, onBeforeUnmount, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
// #endif

/** H5 onLoad has already decoded the text. A changed hash may retain one encoded layer. */
export function readPageQueryText(value: unknown, fromLocation: boolean) {
  if (typeof value !== 'string') return ''
  // #ifdef H5
  if (!fromLocation) return value.trim()
  // #endif
  try { return decodeURIComponent(value).trim() } catch { return value.trim() }
}

export function watchMobilePageQuery(path: string, onChange: (query: Record<string, unknown>) => void) {
  // #ifdef H5
  const instance = getCurrentInstance()
  if (!instance) return
  const globals = instance.appContext.config.globalProperties
  let active = false
  let previous = ''

  function vueQuery() {
    const route = globals.$route as { path: string; query: Record<string, unknown> } | undefined
    return route?.path === path ? route.query : undefined
  }
  function hashQuery() {
    const route = window.location.hash.slice(1)
    const split = route.indexOf('?')
    if ((split < 0 ? route : route.slice(0, split)) !== path) return
    const query: Record<string, string | string[]> = Object.create(null)
    for (const [name, value] of new URLSearchParams(split < 0 ? '' : route.slice(split + 1))) {
      const old = query[name]
      if (old === undefined) query[name] = value
      else query[name] = Array.isArray(old) ? [...old, value] : [old, value]
    }
    return query
  }
  function key(query: Record<string, unknown>) {
    return JSON.stringify(Object.keys(query).sort().map(name => [name, query[name]]))
  }
  function update() {
    const query = hashQuery() ?? vueQuery()
    if (!active || !query) return
    const next = key(query)
    if (next === previous) return
    previous = next
    onChange(query)
  }
  // The x Web page object and its Vue instance have separate identities. The
  // visibility hooks select the active instance even with a repeated route on the stack.
  onShow(() => {
    if (active) return
    active = true
    previous = key(hashQuery() ?? vueQuery() ?? {})
  })
  onHide(() => { active = false })
  watch(vueQuery, update, { flush: 'post' })
  window.addEventListener('hashchange', update)
  onBeforeUnmount(() => window.removeEventListener('hashchange', update))
  // #endif
}
