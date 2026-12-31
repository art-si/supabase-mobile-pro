// WebViews may resize their layout or overlay the keyboard. Subtract only
// the part the OS did not already remove, and keep pixels in logical units.
export function keyboardFrame(baseline: number, current: number, keyboard: number) {
  const height = Math.max(0, Math.min(current, baseline - Math.max(0, keyboard)))
  return { height, bottom: Math.max(0, current - height) }
}

export function editingHeight(baseline: number, layout: number, visual: number, top: number) {
  const loss = Math.round(Math.max(0, baseline - layout) + Math.max(0, layout - visual - top))
  // Ignore toolbar changes. Only measure while an editable control is active.
  return loss > 100 ? loss : 0
}

// Use whole rows even when addresses wrap. A single oversized row must still scroll.
export function suggestionHeight(space: number, ends: readonly number[]) {
  let fit = 0
  for (const end of ends) {
    if (Math.ceil(end) > space) break
    fit = Math.ceil(end)
  }
  return fit || Math.max(0, Math.floor(space))
}
