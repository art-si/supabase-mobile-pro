import { nextTick } from 'vue'

// The notification region owns keyboard focus only while it contains cards.
// Keep DOM events in the H5 adapter, outside the shared queue.
export function bindToastRegion(root:HTMLElement, hold:(key:string,value:boolean)=>void, dismiss:(id:number)=>void, expand:()=>void) {
  let previous:HTMLElement | null = null
  let shortcut = false
  const cards = () => Array.from(root.querySelectorAll<HTMLElement>('[data-toast-id]:not(.notice-leave-active)'))
  function enter(event:FocusEvent) {
    if (event.relatedTarget instanceof HTMLElement && !root.contains(event.relatedTarget)) previous = event.relatedTarget
  }
  function leave(event:FocusEvent) {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) shortcut = false
  }
  const away = () => hold('page', document.hidden)
  const blur = () => hold('blur', true)
  const resume = () => hold('blur', false)
  const restore = () => {
    shortcut = false
    if (previous?.isConnected) previous.focus({preventScroll:true})
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    previous = null
  }
  // Read focus before Vue patches the list. An action, swipe or the close
  // button can remove the focused toast just as Escape can. Wait until a
  // newly uncovered card is no longer inert before focusing it.
  function beforeChange(ids:number[]) {
    const current = document.activeElement
    if (!current || !root.contains(current)) return
    if (!ids.length) return restore()
    const card = current.closest<HTMLElement>('[data-toast-id]')
    if (!card || ids.includes(Number(card.dataset.toastId))) return
    const index = cards().indexOf(card)
    if (index < 0) return
    const next = ids[Math.min(index,ids.length-1)]
    void nextTick(() => {
      if (!root.isConnected || (document.activeElement !== current && document.activeElement !== document.body)) return
      cards().find(node => Number(node.dataset.toastId) === next)?.focus({preventScroll:true})
    })
  }
  function key(event:KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing) return
    const current = document.activeElement
    const inside = root.contains(current)
    if (event.key === 'F6') {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const first = cards()[0]
      if (!first) return
      event.preventDefault()
      if (inside) return restore()
      previous = current instanceof HTMLElement ? current : null
      shortcut = true
      expand()
      first.focus({preventScroll:true})
    } else if (event.key === 'Escape' && inside) {
      const card = current?.closest<HTMLElement>('[data-toast-id]')
      if (!card || !cards().includes(card)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss(Number(card.dataset.toastId))
    } else if (event.key === 'Tab' && inside && shortcut && previous?.isConnected) {
      const buttons = Array.from(root.querySelectorAll<HTMLElement>('.mobile-action'))
        .filter(node => node.tabIndex >= 0 && !node.closest('[inert],.notice-leave-active'))
      if (event.shiftKey ? current === buttons[0] : current === buttons.at(-1)) {
        event.preventDefault()
        restore()
      }
    }
  }
  root.addEventListener('focusin',enter)
  root.addEventListener('focusout',leave)
  const capture = { capture:true }
  window.addEventListener('keydown',key,capture)
  window.addEventListener('blur',blur)
  window.addEventListener('focus',resume)
  document.addEventListener('visibilitychange',away)
  away()
  function dispose() {
    root.removeEventListener('focusin',enter)
    root.removeEventListener('focusout',leave)
    window.removeEventListener('keydown',key,capture)
    window.removeEventListener('blur',blur)
    window.removeEventListener('focus',resume)
    document.removeEventListener('visibilitychange',away)
  }
  return { beforeChange, dispose }
}
