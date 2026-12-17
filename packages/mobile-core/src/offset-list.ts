import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { createLatestRequest } from './latest-request'

type OffsetPage<Row> = { records: Row[]; total: number }

/** Adapt a server's fixed offset/limit contract to a mobile append-only list. */
export function useOffsetList<Row extends { id: string }>(
  fetchPage: (offset: number) => Promise<OffsetPage<Row>>,
  pageSize: number,
  explain: (cause: unknown, append: boolean) => string,
) {
  const requests = createLatestRequest()
  const records = shallowRef<Row[]>([])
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
    total.value = 0
    offset.value = 0
    busy.value = false
    moreBusy.value = false
    error.value = ''
    moreError.value = ''
  }

  function apply(page: OffsetPage<Row>, from: number) {
    const byId = new Map((from ? records.value : []).map(row => [row.id, row]))
    for (const row of page.records) byId.set(row.id, row)
    records.value = [...byId.values()]
    total.value = Math.max(page.total, records.value.length)
    // An empty page stops the observer even if the server's total went stale.
    offset.value = !page.records.length ? total.value : from + pageSize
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
      const page = await fetchPage(0)
      if (current()) apply(page, 0)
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
      const page = await fetchPage(from)
      if (current()) apply(page, from)
    } catch (cause) {
      if (current()) moreError.value = explain(cause, true)
    } finally {
      if (current()) moreBusy.value = false
    }
  }

  return { records, total, busy, moreBusy, error, moreError, hasMore, autoKey, reload, append, reset }
}
