import { computed, nextTick, ref, watch } from 'vue'

/** Render an already-authorized local collection in batches without refetching its source. */
export function useLocalList<Row>(source: () => readonly Row[], size = 20) {
  if (!Number.isSafeInteger(size) || size <= 0) throw new RangeError('size must be a positive integer')
  const all = computed(source)
  const limit = ref(size)
  const generation = ref(0)
  const rows = computed(() => all.value.slice(0, limit.value))
  const more = computed(() => limit.value < all.value.length)
  const autoKey = computed(() => generation.value + ':' + limit.value)
  let extending = false
  watch(all, () => { generation.value++; limit.value = size }, { flush: 'sync' })
  function append() {
    if (extending || !more.value) return
    extending = true
    limit.value += size
    void nextTick(() => { extending = false })
  }
  return { rows, more, autoKey, append }
}
