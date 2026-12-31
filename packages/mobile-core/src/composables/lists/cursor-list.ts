import { onScopeDispose, ref, shallowRef } from 'vue'
import { createLatestRequest } from '../../utils/data/latest-request.ts'
import { mergePageRows } from '../../utils/data/collections/list-rows.ts'
import { UserFacingError } from '../../utils/errors/user-facing-error.ts'

/** Preserve previously authorized rows only for retryable reads in the same scope. */
export function useCursorList<Row, Cursor>(options: {
  read: (cursor: Cursor | null) => Promise<{ items: Row[]; next: Cursor | null }>
  key: (row: Row) => string
  canRead: () => boolean
  retryable: (cause: unknown) => boolean
  preserveOnRefreshError?: boolean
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
      const cursor = more ? next.value : null
      const page = await options.read(cursor)
      if (!current()) return
      if (!options.canRead()) return clear()
      if (!Array.isArray(page.items) || page.next === undefined ||
          (more && JSON.stringify(page.next) === JSON.stringify(cursor))) {
        throw new UserFacingError('列表分页异常，请刷新后重试')
      }
      items.value = mergePageRows(more ? items.value : [], page.items, options.key)
      next.value = page.next
    } catch (cause) {
      if (!current()) return
      if (more && options.canRead() && options.retryable(cause)) moreError.value = options.explain(cause)
      else if (refresh && options.preserveOnRefreshError && items.value.length && options.canRead() && options.retryable(cause)) {
        error.value = options.explain(cause)
      }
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
