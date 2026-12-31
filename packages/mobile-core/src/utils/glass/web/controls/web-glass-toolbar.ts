// GlassButtonGroup and GlassReveal, bilalgursen/liquid-glass eb79ea7.
// One toolbar owns focus and touch timing, including its nested menu trigger.
const actions = '.glass-buttons__item[role="button"],.glass-menu__trigger[role="button"]'
const reveals = '.glass-buttons__item--reveal'
const hold = 1200

export function bindGlassToolbar(root:HTMLElement, loop:()=>boolean) {
  const events = new AbortController()
  const listen = { signal:events.signal }
  const holds = new Map<HTMLElement,number>()
  const words = new Set<HTMLElement>()
  let current:HTMLElement | undefined
  const buttons = () => Array.from(root.querySelectorAll<HTMLElement>(actions))
    .filter(el => el.closest('[role="toolbar"]') === root)
  function select(target?:HTMLElement) {
    const items = buttons()
    if (target && items.includes(target)) current = target
    if (!current || !items.includes(current)) current = items[0]
    // Disabled actions stay reachable like the upstream toolbar. MobileAction
    // continues to guard both click and keyboard activation.
    for (const el of items) {
      const stop = el === current ? 0 : -1
      if (el.tabIndex !== stop) el.tabIndex = stop
    }
  }
  root.addEventListener('focusin', e => {
    if (e.target instanceof HTMLElement) select(e.target)
  },listen)
  root.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
    const vertical = root.getAttribute('aria-orientation') === 'vertical'
    const [back,forward] = vertical ? ['ArrowUp','ArrowDown'] :
      getComputedStyle(root).direction === 'rtl' ? ['ArrowRight','ArrowLeft'] : ['ArrowLeft','ArrowRight']
    if (![back,forward,'Home','End'].includes(e.key)) return
    const items = buttons()
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (index < 0) return
    e.preventDefault()
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length-1 : index+(e.key===back ? -1 : 1)
    const target = loop() ? (next + items.length) % items.length : next
    items[target]?.focus()
  },listen)

  // A fractional word width affects the centring of *all* neighbouring lenses.
  // Measure the inner text at layout size, unaffected by a pressed transform.
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) {
      const text = entry.target as HTMLElement
      const button = text.closest<HTMLElement>(reveals)
      if (button) measure(button,text)
    }
  })
  function measure(button:HTMLElement,text:HTMLElement) {
    const css = getComputedStyle(text)
    // uni-text uses content-box, the reference span uses border-box.
    const gap = css.boxSizing === 'content-box' ? parseFloat(css.paddingInlineStart) : 0
    const width = parseFloat(css.width) + gap
    if (width > 0) button.style.setProperty('--word-width',width+'px')
  }
  function sync() {
    select()
    for (const [button,timer] of holds) {
      if (!root.contains(button)) {
        clearTimeout(timer)
        holds.delete(button)
      }
    }
    for (const text of words) {
      if (root.contains(text)) continue
      resize.unobserve(text)
      words.delete(text)
    }
    for (const text of root.querySelectorAll<HTMLElement>('.glass-buttons__word > *')) {
      if (words.has(text)) continue
      words.add(text)
      resize.observe(text)
    }
  }
  const changes = new MutationObserver(sync)
  changes.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['tabindex']})
  sync()

  function turn(e:Event) {
    const button = e.target
    if (!(button instanceof HTMLElement) || !button.matches(reveals) || !buttons().includes(button)) return
    if (e.type === 'focus' && !button.matches(':focus-visible')) return
    clearTimeout(holds.get(button))
    holds.delete(button)
    const show = e.type === 'pointerenter' || e.type === 'focus'
    if (show && button.getAttribute('aria-disabled') === 'true' && e.type !== 'focus') return
    const change = () => {
      holds.delete(button)
      if (show) {
        const text = button.querySelector<HTMLElement>('.glass-buttons__word > *')
        if (text) measure(button,text)
      }
      button.toggleAttribute('data-revealed',show)
      button.closest('[data-glass-host="group"]')?.dispatchEvent(new Event('glass-follow'))
    }
    if (e.type === 'pointerleave' && (e as PointerEvent).pointerType === 'touch') {
      holds.set(button,window.setTimeout(change,hold))
    } else change()
  }
  for (const type of ['pointerenter','pointerleave','focus','blur']) {
    root.addEventListener(type,turn,{...listen,capture:true})
  }
  return () => {
    events.abort()
    changes.disconnect()
    resize.disconnect()
    holds.forEach(timer=>clearTimeout(timer))
    holds.clear()
    words.clear()
  }
}
