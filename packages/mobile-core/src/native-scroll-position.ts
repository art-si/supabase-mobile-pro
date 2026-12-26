type ScrollBody = {
  scrollTop: number
  scrollTo(x: number, y: number): void
}

// Embedded Vapor lists scroll inside MobileWorkspace, independently of the page.
// Look up the body on each operation because the renderer can replace it on return.
export function createNativeScrollPosition(id: string) {
  const runtime = uni as typeof uni & { getElementById?(id: string): ScrollBody | null }
  let saved: number | undefined

  function remember() {
    saved = runtime.getElementById?.(id)?.scrollTop
  }

  function clear() {
    saved = undefined
  }

  function restore() {
    if (saved === undefined) return
    const top = saved
    clear()
    runtime.getElementById?.(id)?.scrollTo(0, Math.max(0, top))
  }

  function reset() {
    clear()
    runtime.getElementById?.(id)?.scrollTo(0, 0)
  }

  return { remember, clear, restore, reset }
}
