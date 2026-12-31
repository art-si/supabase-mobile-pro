import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { mergePageRows } from '../../utils/data/collections/list-rows.ts'
import { createLatestRequest } from '../../utils/data/latest-request.ts'
import { UserFacingError } from '../../utils/errors/user-facing-error.ts'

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
  let loadedThrough = 0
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
    loadedThrough = 0
    busy.value = false
    moreBusy.value = false
    error.value = ''
    moreError.value = ''
  }

  function nextOffset(page: OffsetPage<Row, Overview>, from: number) {
    if (!Number.isSafeInteger(page.total) || page.total < 0 || !Array.isArray(page.records) ||
        page.records.some(row => typeof row?.id !== 'string' || !row.id.trim())) {
      throw new UserFacingError('列表数据不完整，请刷新后重试')
    }
    return page.records.length ? from + (pageSize ?? page.records.length) : from
  }

  function apply(page: OffsetPage<Row, Overview>, next: number, previous: Row[] = []) {
    records.value = mergePageRows(previous, page.records, row => row.id)
    overview.value = page.overview
    total.value = Math.max(page.total, records.value.length)
    loadedThrough = next
    // A stale total must not trigger repeated appends or extend a later resume.
    offset.value = page.records.length ? next : total.value
  }

  async function refresh(preserve: boolean, returning: boolean) {
    if (busy.value && !returning) return
    const until = returning ? loadedThrough : 0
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
      // Revalidate the pages already browsed before swapping rows. Publishing just
      // page one here would clamp the native scroll position on return from detail.
      const rows: Row[] = []
      let next = 0
      do {
        const page = await fetchPage(next, current)
        if (!current() || !page) return
        next = nextOffset(page, next)
        if (!page.records.length || next >= until || next >= page.total) {
          apply(page, next, page.total ? rows : [])
          return
        }
        rows.push(...page.records)
      } while (current())
    } catch (cause) {
      if (!current()) return
      // A detail page may have changed the user's access or the underlying record.
      if (returning) reset()
      error.value = explain(cause, false)
    } finally {
      if (current()) busy.value = false
    }
  }

  const reload = (preserve = false) => refresh(preserve, false)
  const resume = () => refresh(true, true)

  async function append(automatic = false) {
    if (!hasMore.value || busy.value || moreBusy.value || error.value || (automatic && moreError.value)) return
    const current = requests.snapshot()
    const from = offset.value
    moreError.value = ''
    moreBusy.value = true
    try {
      const page = await fetchPage(from, current)
      if (page && current()) apply(page, nextOffset(page, from), records.value)
    } catch (cause) {
      if (current()) moreError.value = explain(cause, true)
    } finally {
      if (current()) moreBusy.value = false
    }
  }

  return { records, overview, total, busy, moreBusy, error, moreError, hasMore, autoKey, reload, resume, append, reset }
}
