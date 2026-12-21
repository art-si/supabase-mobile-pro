import { nextTick } from 'vue'

// #ifdef H5
import { glassRenderer } from './web-glass-provider'
const restrictedMotion = '(prefers-reduced-motion:reduce),(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)'
const activeTurns = new WeakMap<HTMLElement, () => void>()
let navigation: { direction:number; path:string; at:number } | undefined
export function rememberGlassTab(url:string, direction:number) {
  navigation = { direction, path:url.split('?')[0], at:performance.now() }
}
export function takeGlassTab() {
  const next = navigation
  navigation = undefined
  const pages = getCurrentPages()
  if (next && performance.now() - next.at < 4000 && next.path === '/' + pages[pages.length - 1]?.route) return next.direction
  return pages.length > 1 ? 1 : 0
}

// Route changes can contain account, map or waybill data. Never rasterise
// those pages. Refract live content in a narrow moving strip, with no capture
// and no delay to navigation, focus, gestures or the platform back action.
export function revealGlassPage(root: HTMLElement, direction: number) {
  activeTurns.get(root)?.()
  if (!root.isConnected || !root.classList.contains('mobile-glass-controls') || document.hidden ||
      !root.animate || matchMedia(restrictedMotion).matches || document.documentElement.hasAttribute('data-sweep')) return
  const sign = Math.sign(direction) || 1
  const pane = root.querySelector<HTMLElement>('.mobile-tab-body, .mobile-workspace__refresh-body, [role="main"]')
  const effect = document.createElement('div')
  effect.setAttribute('aria-hidden','true')
  effect.className = 'mobile-glass-turn'
  effect.style.cssText = 'position:fixed;z-index:12;top:-5%;height:110%;width:26%;left:0;pointer-events:none;contain:strict;' +
    'border-radius:50%;backdrop-filter:blur(3px) saturate(135%);-webkit-backdrop-filter:blur(3px) saturate(135%);' +
    'background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--mobile-workspace-accent) 11%,transparent),#ffffff26,transparent);' +
    'mask-image:linear-gradient(90deg,transparent,#000 52%,transparent)'
  root.append(effect)
  const wave = effect.animate([
    { transform:'translateX(' + (sign > 0 ? '-105%' : '390%') + ') scaleX(.45)', opacity:0 },
    { opacity:.96, offset:.28 },
    { transform:'translateX(150%) scaleX(1.3)', offset:.47 },
    { transform:'translateX(' + (sign > 0 ? '390%' : '-105%') + ') scaleX(.55)', opacity:0 }
  ], { duration:420, easing:'cubic-bezier(.25,.68,.36,1)' })
  const shift = root.classList.contains('mobile-tab-fade') ? 0 : 12 * sign
  const content = pane?.animate([
    { opacity:.65, translate: shift + 'px 0', scale:'.99' },
    { opacity:1, translate: (-shift * .06) + 'px 0', scale:'1.002', offset:.74 },
    { opacity:1, translate:'0 0', scale:'1' }
  ], { duration:340, easing:'cubic-bezier(.2,.75,.32,1)' })
  const clear = () => {
    if (activeTurns.get(root) !== clear) return
    activeTurns.delete(root)
    wave.cancel()
    content?.cancel()
    effect.remove()
  }
  activeTurns.set(root, clear)
  wave.onfinish = wave.oncancel = clear
  return clear
}
// #endif

// Only call on a non-sensitive preference or presentation surface. The upstream
// renderer paints the current page locally for the duration of the transition.
export async function changeWithSweep(triggerId: string, change: () => void, from:'center'|'bottom'|'top'|'left'|'right' = 'center', colors?:readonly string[] | null) {
  let applied = false
  const apply = () => {
    if (!applied) { applied = true; change() }
    return nextTick()
  }
  // #ifdef H5
  const trigger = document.getElementById(triggerId)
  const restricted = matchMedia(restrictedMotion)
  if (trigger?.closest('.mobile-glass-controls') && !restricted.matches && !document.querySelector('input[type=password]')) {
    try {
      const sweep = await glassRenderer.sweep()
      if (!trigger.isConnected) return
      if (!restricted.matches && sweep(trigger, from, apply, colors)) return
    } catch { /* Capability loss or an offline chunk must never block the change. */ }
  }
  // #endif
  await apply()
}
