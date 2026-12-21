/** Coalesce motion work and cancel it using the same API that scheduled it. */
export function createFrameScheduler(render: () => void) {
  let cancel: (() => void) | undefined
  function run() {
    cancel = undefined
    render()
  }
  function schedule() {
    if (cancel) return
    if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function') {
      const id = requestAnimationFrame(run)
      cancel = () => cancelAnimationFrame(id)
    } else {
      const id = setTimeout(run, 16)
      cancel = () => clearTimeout(id)
    }
  }
  return {
    schedule,
    get pending() { return !!cancel },
    cancel() {
      cancel?.()
      cancel = undefined
    }
  }
}
