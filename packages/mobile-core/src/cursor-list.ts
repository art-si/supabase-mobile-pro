import { onScopeDispose, ref, shallowRef } from 'vue'
import { createLatestRequest } from './latest-request.ts'

/** Only an append that can be retried may keep privileged data after failure. */
export function useCursorList<Row, Cursor>(options: {
  read: (cursor: Cursor | null) => Promise<{ items: Row[]; next: Cursor | null }>
  key: (row: Row) => string
  canRead: () => boolean
  retryable: (cause: unknown) => boolean
  explain: (cause: unknown) => string
}) {
  const items = shallowRef<Row[]>([])
  const next = shallowRef<Cursor | null>(null)
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref('')
  const moreError = ref('')
  const requests = createLatestRequest()
  onScopeDispose(requests.invalidate)

  function clear() {
    requests.invalidate()
    items.value = []
    next.value = null
    loading.value = loadingMore.value = false
    error.value = moreError.value = ''
  }

  async function load(more = false, refresh = false) {
    if (!options.canRead()) return clear()
    if ((loading.value && !refresh) || (more && next.value === null)) return
    const current = requests.start()
    loading.value = true
    loadingMore.value = more
    error.value = moreError.value = ''
    try {
      const page = await options.read(more ? next.value : null)
      if (!current()) return
      if (!options.canRead()) return clear()
      const seen = new Set<string>()
      const rows = more ? [...items.value, ...page.items] : page.items
      items.value = rows.filter(row => {
        const key = options.key(row)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      next.value = page.next
    } catch (cause) {
      if (!current()) return
      if (more && options.canRead() && options.retryable(cause)) moreError.value = options.explain(cause)
      else {
        clear()
        error.value = options.explain(cause)
      }
    } finally {
      if (current()) loading.value = loadingMore.value = false
    }
  }

  function requestMore(automatic = false) {
    if (automatic && (error.value || moreError.value)) return
    return load(true)
  }
  return { items, next, loading, loadingMore, error, moreError, clear, load, requestMore }
}
