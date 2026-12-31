import type { GlassPopup } from '../../../../vendor/liquid-glass/glass-popup'

// The trigger lives in the page and the panel in a Wot root portal. Key their
// shared springs by the actual element, as the same route can occur twice.
const triggers = new WeakMap<HTMLElement, GlassPopup>()
const surfaces = new WeakMap<GlassPopup, () => void>()

function layer() {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;z-index:-1;max-width:none;pointer-events:none;width:0;height:0'
  return canvas
}

// Grouped menu items share the full padded lens (GlassMenuTrigger asChild).
// Keep the inner button as the keyboard, pointer and portal identity.
function lensHost(trigger: HTMLElement) {
  return trigger.closest<HTMLElement>('.glass-toolbar > .glass-menu') ?? trigger
}

export function bindPopupTrigger(el: HTMLElement, popup: GlassPopup, css: string) {
  if (!document.getElementById('mobile-glass-popup-styles')) {
    const style = document.createElement('style')
    style.id = 'mobile-glass-popup-styles'
    style.textContent = css
    document.head.appendChild(style)
  }
  const canvas = layer()
  const host = lensHost(el)
  if (host !== el && el.hasAttribute('data-glass-fill')) host.dataset.glassFill = ''
  // Match dark date/select fields to the same raised colour as GlassInput.
  // GlassPopup reads its optional fill before making the trigger transparent.
  const field = host === el && el.matches('.mobile-picker-trigger,[data-mobile-popup="select"]') &&
    !el.closest('.paired') && !el.hasAttribute('data-glass-fill')
  const syncFill = () => {
    if (!field) return
    const dark = !!el.closest('.mobile-appearance-dark') || getComputedStyle(el).colorScheme === 'dark'
    el.toggleAttribute('data-glass-fill', dark)
  }
  syncFill()
  host.prepend(canvas)
  triggers.set(el, popup)
  const detach = popup.setTrigger(canvas)
  return {
    refresh() {
      syncFill()
      popup.refresh()
    },
    remove() {
      triggers.delete(el)
      surfaces.get(popup)?.()
      detach()
      if (host !== el || field) delete host.dataset.glassFill
      canvas.remove()
    },
  }
}

export function showPopup(trigger: HTMLElement, panel: HTMLElement) {
  const popup = triggers.get(trigger)
  // Measure the rows inside the 6px surface inset. Including that padding
  // forces fitIn() to shrink the text a second time near rounded corners.
  const list = panel.querySelector<HTMLElement>('.glass-menu__list:not(.glass-menu__list--popover)') ??
    panel.querySelector<HTMLElement>('.mobile-sheet')
  if (!popup || !list || !lensHost(trigger).hasAttribute('data-glass-ready')) return
  surfaces.get(popup)?.()
  const canvas = layer()
  const hold = document.createElement('span')
  const shadow = document.createElement('span')
  hold.dataset.glassHold = ''
  shadow.dataset.glassCardShadow = ''
  hold.setAttribute('aria-hidden', 'true')
  shadow.setAttribute('aria-hidden', 'true')
  panel.prepend(canvas, hold, shadow)
  panel.dataset.glassPopup = ''
  panel.dataset.open = ''
  list.dataset.glassList = ''
  const detach = popup.setPanel(canvas, hold, shadow)
  let ended: (() => void) | undefined
  const settled = () => ended?.()
  hold.addEventListener('animationend', settled)
  function remove() {
    if (surfaces.get(popup!) !== remove) return
    surfaces.delete(popup!)
    hold.removeEventListener('animationend', settled)
    detach()
    for (const node of [canvas, hold, shadow]) node.remove()
    for (const key of ['glassPopup', 'glassArriving', 'glassOff', 'open', 'endingStyle']) delete panel.dataset[key]
    delete list!.dataset.glassList
    for (const key of ['ride-x', 'ride-y', 'zoom', 'clip', 'soft', 'list-lit']) list!.style.removeProperty('--glass-' + key)
    for (const key of ['items', 'out', 'gap', 'fade']) panel.style.removeProperty('--glass-' + key)
    ended = undefined
  }
  surfaces.set(popup, remove)
  return {
    remove,
    reopen() {
      if (surfaces.get(popup) !== remove) return false
      ended = undefined
      delete panel.dataset.endingStyle
      panel.dataset.open = ''
      return true
    },
    close(done: () => void) {
      if (surfaces.get(popup) !== remove || panel.hasAttribute('data-glass-off')) return false
      ended = done
      delete panel.dataset.open
      panel.dataset.endingStyle = ''
      return true
    },
  }
}
