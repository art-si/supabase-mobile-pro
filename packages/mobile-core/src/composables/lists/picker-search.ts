import { computed, ref, watch, type Ref, type WatchSource } from 'vue'
import { isRecord } from '../../utils/data/api-values.ts'
import { UserFacingError } from '../../utils/errors/user-facing-error.ts'
import { useCursorList } from './cursor-list.ts'

// On native platforms the sheet owns the keyboard inset for its search field.
let fitKeyboard = false
// #ifdef H5
fitKeyboard = true
// #endif

type PickerPage<Row> = { records: Row[]; next: number | null }

// A transient read may retain the current page. Never retain options after a
// scope change, a permission error, or a response we cannot validate.
function retryable(cause: unknown) {
  if (!isRecord(cause) || typeof cause.status !== 'number') return false
  return [0, 408, 429].includes(cause.status) || (cause.status >= 500 && cause.status < 600)
}

/** MobileSearch owns the debounce. Invalidate immediately, then read on its search event. */
export function usePickerSearch<Row extends { id: string }>(
  open: Readonly<Ref<boolean>>,
  options: {
    scope: WatchSource[]
    read: (keyword: string, offset: number) => Promise<PickerPage<Row>>
    explain: (cause: unknown) => string
  },
) {
  const term = ref('')
  const keyboard = ref(0)
  const pending = ref(false)
  const refreshing = ref(false)
  const generation = ref(0)
  const list = useCursorList<Row, number>({
    canRead: () => open.value,
    key: row => row.id,
    retryable,
    preserveOnRefreshError: true,
    explain: options.explain,
    async read(cursor) {
      const offset = cursor ?? 0
      const { records, next } = await options.read(term.value.trim(), offset)
      if (!Array.isArray(records) || records.some(row => typeof row?.id !== 'string' || !row.id.trim()) ||
          (next !== null && (!Number.isSafeInteger(next) || next <= offset))) {
        throw new UserFacingError('列表数据不完整，请重新加载')
      }
      return { items: records, next: records.length ? next : null }
    },
  })
  const busy = computed(() => pending.value || (list.loading.value && !list.loadingMore.value))
  const autoKey = computed(() => generation.value + ':' + list.next.value)

  function invalidate() {
    generation.value++
    list.clear()
    refreshing.value = false
  }

  async function reload(manual = false) {
    if (!open.value) return
    const request = ++generation.value
    pending.value = false
    refreshing.value = manual
    try {
      await list.load(false, true)
    } finally {
      if (generation.value === request) refreshing.value = false
    }
  }

  function search(value: string) {
    if (value.trim() !== term.value.trim() || (!pending.value && list.loading.value)) return
    return reload()
  }

  function append(automatic = false) {
    if (!open.value || busy.value || list.error.value) return
    return list.requestMore(automatic)
  }

  watch(() => term.value.trim(), () => {
    invalidate()
    pending.value = open.value
  }, { flush: 'sync' })
  watch([open, ...options.scope], () => {
    keyboard.value = 0
    term.value = ''
    pending.value = false
    invalidate()
    if (open.value) void reload()
  }, { immediate: true })

  return {
    term, keyboard, fitKeyboard, busy, refreshing, autoKey, reload, search, append,
    records: list.items, next: list.next, error: list.error,
    moreBusy: list.loadingMore, moreError: list.moreError,
  }
}
