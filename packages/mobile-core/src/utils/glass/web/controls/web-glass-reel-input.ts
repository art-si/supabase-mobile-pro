// H5 segmented keyboard input for GlassDateReel. The renderer keeps its
// wheel indices; partial digits live only in the focused segment.
type Options = {
  columns: HTMLElement[]
  order: number
  signal: AbortSignal
  labels: () => string[]
  current: () => number
  raw: () => number | null
  clear: () => void
  typeMinute: (minute: number) => void
  turn: (index: number, commit: boolean) => void
}

const wrap = (n: number, count: number) => ((n % count) + count) % count

export function bindReelInput({ columns, order, signal, labels, current, raw, clear, typeMinute, turn }: Options) {
  const node = columns[order]
  const kind = node.dataset.reel
  const year = kind === 'year'
  const minute = kind === 'minute'
  const length = year ? 4 : 2
  let buffer = ''
  // undefined means the wheel owns the value. null means the user cleared
  // this segment and can type its replacement without losing the other fields.
  let draft: number | null | undefined

  function bounds() {
    const choices = labels()
    const first = parseInt(choices[0], 10)
    const step = minute ? 60 / choices.length : 1
    const last = minute ? 59 : first + choices.length - 1
    return { first, last, step, count: choices.length }
  }
  function show(value: number | null) {
    if (value === null) node.removeAttribute('aria-valuenow')
    else node.setAttribute('aria-valuenow', String(value))
    node.setAttribute('aria-valuetext', value === null ? '' : String(value).padStart(length, '0'))
  }
  function reset() {
    if (draft !== undefined) show(raw())
    buffer = ''
    draft = undefined
  }
  function indexOf(value: number) {
    const { first, step, count } = bounds()
    const at = Math.round((value - first) / step)
    return year ? Math.max(0, Math.min(count - 1, at)) : wrap(at, count)
  }
  function edit(value: number | null, commit: boolean) {
    if (value === null) {
      draft = null
      show(null)
      return
    }
    const at = indexOf(value)
    draft = commit ? undefined : value
    show(commit ? parseInt(labels()[at], 10) : value)
    turn(at, commit)
  }
  function finish() {
    const value = draft
    buffer = ''
    const stored = raw()
    if (value === undefined && minute && stored !== null && stored % bounds().step !== 0) edit(stored, true)
    else if (value == null) reset()
    else edit(value, true)
  }
  function focus(delta: number) {
    columns[order + delta]?.focus({ preventScroll:true })
  }
  function type(digit: string) {
    const { first, last, step } = bounds()
    const max = year ? 9999 : last
    buffer += digit
    if (buffer.length > length || Number(buffer) > max) buffer = digit
    const number = Number(buffer)
    const complete = buffer.length === length || number * 10 > max
    const value = number < (year ? 1 : first) ? null : number
    // A partial year must preserve February 29. Minutes between entries
    // turn the reel to the nearest tick and snap on leaving the segment.
    edit(value, complete && number % step === 0)
    if (complete) {
      if (value == null) clear()
      else if (minute && value % step !== 0) typeMinute(value)
      buffer = ''
      focus(1)
    }
  }
  function stepKey(key: string) {
    const { first, last, count, step } = bounds()
    const page = year ? 5 : kind === 'day' ? 7 : minute && step === 1 ? 15 : 3
    const sign = key === 'ArrowUp' || key === 'PageUp' ? 1 : -1
    const by = sign * (key.startsWith('Page') ? page : 1)
    const at = draft == null ? current() : indexOf(draft)
    buffer = ''
    if (key === 'End' || key === 'Home') {
      const value = key === 'End' ? last : first
      edit(value, value % step === 0)
      if (minute && value % step !== 0) typeMinute(value)
    } else if (draft === null || (draft === undefined && raw() === null)) {
      const now = new Date()
      const start = year ? now.getFullYear() : kind === 'month' ? now.getMonth() + 1
        : kind === 'day' ? Math.min(last, now.getDate()) : sign > 0 ? first : last
      edit(start, true)
    } else {
      const next = year ? Math.max(0, Math.min(count - 1, at + by)) : wrap(at + by, count)
      edit(first + next * step, true)
    }
  }
  node.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
    const { key } = e
    if (key !== 'Shift') delete node.dataset.pressed
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      focus((key === 'ArrowRight') !== (getComputedStyle(node).direction === 'rtl') ? 1 : -1)
    } else if (/^[0-9]$/.test(key)) type(key)
    else if (key === 'Backspace' || key === 'Delete') {
      if (key === 'Backspace' && buffer.length > 1) {
        buffer = buffer.slice(0, -1)
        edit(Number(buffer) || null, false)
      } else if (key === 'Backspace' && (draft === null || raw() === null) && !buffer) focus(-1)
      else {
        buffer = ''
        edit(null, false)
        clear()
      }
    } else if (key === 'Enter') finish()
    else if (['Home','End','ArrowUp','ArrowDown','PageUp','PageDown'].includes(key)) stepKey(key)
    else return
    e.preventDefault()
    e.stopPropagation()
  }, { signal })
  node.addEventListener('blur', () => {
    delete node.dataset.pressed
    finish()
  }, { signal })
  node.addEventListener('pointerdown', () => {
    node.dataset.pressed = ''
    reset()
  }, { signal })
  node.addEventListener('wheel', reset, { signal, passive:true })
  return reset
}
