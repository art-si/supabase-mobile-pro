// Native fixed layers share a page-level stacking space, including Teleports.
// Keep activation order and Back handling in step with the visible layer.
export function createNativeOverlayStack() {
  const layers = new Map<symbol, number>()
  function isTop(key: symbol) {
    const own = layers.get(key)
    return own !== undefined && ![...layers.values()].some(value => value > own)
  }
  return {
    activate(key: symbol, minimum: number) {
      const current = layers.get(key)
      if (current !== undefined) return current
      const next = Math.max(minimum, ...[...layers.values()].map(value => value + 10))
      layers.set(key, next)
      return next
    },
    deactivate(key: symbol) { layers.delete(key) },
    hasActive() { return layers.size > 0 },
    isTop,
    handleBack(key: symbol, dismiss: () => void) {
      if (!isTop(key)) return false
      // Vapor invokes the page's Back hooks in one pass. A controlled sheet
      // can open a discard dialog when dismissed. Finish this pass before the
      // dialog becomes eligible for Back, and ignore layers already gone.
      void Promise.resolve().then(() => {
        if (isTop(key)) dismiss()
      })
      return true
    }
  }
}

export type NativeOverlayStack = ReturnType<typeof createNativeOverlayStack>
