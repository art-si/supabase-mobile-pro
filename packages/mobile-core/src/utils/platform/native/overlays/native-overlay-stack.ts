// Native fixed layers share a page-level stacking space, including Teleports.
// Keep activation order and Back handling in step with the visible layer.
export function createNativeOverlayStack() {
  const layers = new Map<symbol, number>()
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
    isTop(key: symbol) {
      const own = layers.get(key)
      return own !== undefined && ![...layers.values()].some(value => value > own)
    }
  }
}

export type NativeOverlayStack = ReturnType<typeof createNativeOverlayStack>
