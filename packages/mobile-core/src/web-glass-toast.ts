// The notification region owns keyboard focus only while it contains cards.
// Keep DOM events in the H5 adapter, outside the shared queue.
export function bindToastRegion(root:HTMLElement, hold:(key:string,value:boolean)=>void, dismiss:(id:number)=>void, expand:()=>void) {
  let previous:HTMLElement | null = null
  const cards = () => Array.from(root.querySelectorAll<HTMLElement>('[data-toast-id]:not([aria-hidden="true"])'))
  const away = () => hold('page', document.hidden)
  const blur = () => hold('blur', true)
  const resume = () => hold('blur', false)
  const restore = () => {
    if (previous?.isConnected) previous.focus({preventScroll:true})
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    previous = null
  }
  function key(event:KeyboardEvent) {
    const current = document.activeElement
    const inside = root.contains(current)
    if (event.key === 'F6') {
      event.preventDefault()
      if (inside) return restore()
      previous = current instanceof HTMLElement ? current : null
      expand()
      cards()[0]?.focus({preventScroll:true})
    } else if (event.key === 'Escape' && inside) {
      const card = current?.closest<HTMLElement>('[data-toast-id]')
      if (!card) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const next = cards().find(node => node !== card)
      if (next) next.focus({preventScroll:true})
      else restore()
      dismiss(Number(card.dataset.toastId))
    } else if (event.key === 'Tab' && inside && previous) {
      const buttons = Array.from(root.querySelectorAll<HTMLElement>('.mobile-action')).filter(node => !node.closest('[inert]'))
      if (event.shiftKey ? current === buttons[0] : current === buttons.at(-1)) {
        event.preventDefault()
        restore()
      }
    }
  }
  window.addEventListener('keydown',key,true)
  window.addEventListener('blur',blur)
  window.addEventListener('focus',resume)
  document.addEventListener('visibilitychange',away)
  away()
  return () => {
    window.removeEventListener('keydown',key,true)
    window.removeEventListener('blur',blur)
    window.removeEventListener('focus',resume)
    document.removeEventListener('visibilitychange',away)
  }
}
