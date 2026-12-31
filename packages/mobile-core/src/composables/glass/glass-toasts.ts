import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

export type GlassNotice = {
  description?: string
  actionLabel?: string
  kind?: 'success' | 'info' | 'warning' | 'error' | 'loading'
  // Advance for each new event, even if the message is identical. Without a
  // sequence the original v-model contract remains a single replaceable notice.
  sequence?: number
  duration?: number
}
type Item = GlassNotice & { id:number; text:string; remaining:number }

// Each host has a private queue. A promise settling updates its own entry
// instead of pushing a second card or resetting a different entry's clock.
export function useGlassToasts(message:Ref<string>, options:Readonly<GlassNotice>) {
  const items = ref<Item[]>([])
  const listed = ref(false)
  const cards = computed(() => items.value.slice(0,3))
  const holds = new Set<string>()
  let id = 0
  let latest = -Infinity
  let tick = 0
  let timer:ReturnType<typeof setTimeout> | undefined
  function stop() {
    clearTimeout(timer)
    if (!tick) return
    const elapsed = Date.now() - tick
    for (const card of cards.value) card.remaining -= elapsed
    tick = 0
  }
  function schedule() {
    if (cards.value.length < 2) listed.value = false
    if (!cards.value.length) {
      holds.clear()
      message.value = ''
      return
    }
    if (holds.size) return
    const delay = Math.min(...cards.value.map(card => card.remaining))
    if (!Number.isFinite(delay)) return
    tick = Date.now()
    timer = setTimeout(() => {
      stop()
      items.value = items.value.filter(card => card.remaining > 0)
      schedule()
    }, Math.max(0,delay))
  }
  function hold(key:string, paused:boolean) {
    stop()
    if (paused) holds.add(key)
    else holds.delete(key)
    schedule()
  }
  function dismiss(key?:number) {
    stop()
    items.value = key === undefined ? [] : items.value.filter(item => item.id !== key)
    schedule()
  }
  watch(() => [message.value, options.sequence, options.kind, options.description, options.actionLabel] as const,
    ([text,sequence,kind,description,actionLabel]) => {
      if (!text) { dismiss(); return }
      const previous = items.value.find(item => item.sequence === sequence)
      // A late promise may update its own card but cannot revive a dismissed notification.
      if (sequence !== undefined) {
        if (!previous && sequence <= latest) return
        latest = Math.max(latest, sequence)
      }
      stop()
      const duration = options.duration ?? 5000
      const remaining = kind === 'loading' || duration <= 0 ? Infinity : duration
      const fields = { text, sequence, kind, description, actionLabel, remaining }
      if (previous) Object.assign(previous, fields)
      else items.value.unshift({ ...fields, id:++id })
      schedule()
    }, { immediate:true })
  onBeforeUnmount(stop)
  return { cards, listed, hold, dismiss }
}
