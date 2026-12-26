import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { mergePageRows } from './list-rows.ts'
import { createLatestRequest } from './latest-request.ts'
import { UserFacingError } from './user-facing-error.ts'

type OffsetPage<Row, Overview> = { records: Row[]; total: number; overview?: Overview }

/** Adapt a server's offset/limit contract to a mobile append-only list. */
export function useOffsetList<Row extends { id: string }, Overview = unknown>(
  fetchPage: (offset: number, current: () => boolean) => Promise<OffsetPage<Row, Overview> | undefined>,
  // Pass the fixed step for page-index APIs, or undefined for a true row offset.
  pageSize: number | undefined,
  explain: (cause: unknown, append: boolean) => string,
) {
  if (pageSize !== undefined && (!Number.isSafeInteger(pageSize) || pageSize <= 0)) {
    throw new RangeError('pageSize must be a positive integer')
  }
  const requests = createLatestRequest()
  const records = shallowRef<Row[]>([])
  const overview = shallowRef<Overview>()
  const total = ref(0)
  const offset = ref(0)
  const generation = ref(0)
  const busy = ref(false)
  const moreBusy = ref(false)
  const error = ref('')
  const moreError = ref('')
  const hasMore = computed(() => offset.value > 0 && offset.value < total.value)
  const autoKey = computed(() => generation.value + ':' + offset.value)
  onScopeDispose(requests.invalidate)

  function reset() {
    requests.invalidate()
    generation.value++
    records.value = []
    overview.value = undefined
    total.value = 0
    offset.value = 0
    busy.value = false
    moreBusy.value = false
    error.value = ''
    moreError.value = ''
  }

  function apply(page: OffsetPage<Row, Overview>, from: number) {
    if (!Number.isSafeInteger(page.total) || page.total < 0 || !Array.isArray(page.records) ||
        page.records.some(row => typeof row?.id !== 'string' || !row.id.trim())) {
      throw new UserFacingError('列表数据不完整，请刷新后重试')
    }
    records.value = mergePageRows(from ? records.value : [], page.records, row => row.id)
    overview.value = page.overview
    total.value = Math.max(page.total, records.value.length)
    // An empty page stops the observer even if the server's total went stale.
    offset.value = !page.records.length ? total.value : from + (pageSize ?? page.records.length)
  }

  async function reload(preserve = false) {
    if (busy.value) return
    if (!preserve) reset()
    else {
      generation.value++
      moreBusy.value = false
      error.value = ''
      moreError.value = ''
    }
    const current = requests.start()
    busy.value = true
    try {
      const page = await fetchPage(0, current)
      if (page && current()) apply(page, 0)
    } catch (cause) {
      if (current()) error.value = explain(cause, false)
    } finally {
      if (current()) busy.value = false
    }
  }

  async function append(automatic = false) {
    if (!hasMore.value || busy.value || moreBusy.value || error.value || (automatic && moreError.value)) return
    const current = requests.snapshot()
    const from = offset.value
    moreError.value = ''
    moreBusy.value = true
    try {
      const page = await fetchPage(from, current)
      if (page && current()) apply(page, from)
    } catch (cause) {
      if (current()) moreError.value = explain(cause, true)
    } finally {
      if (current()) moreBusy.value = false
    }
  }

  return { records, overview, total, busy, moreBusy, error, moreError, hasMore, autoKey, reload, append, reset }
}
