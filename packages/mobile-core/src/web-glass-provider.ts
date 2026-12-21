// Only H5 imports this module. Keep Vue, uni-app and business state out of renderer contracts.
// A Vue implementation can replace the corresponding loader without changing any caller.
import { showPopup } from './web-glass-popup'

type Release = () => void
type Popup = { remove:Release; reopen:() => boolean; close:(done:Release) => boolean }
type Counter = { update:(text:string) => void; remove:Release }

export interface GlassRenderer {
  workspace: () => Promise<(root:HTMLElement) => Release | undefined>
  switch: () => Promise<(host:HTMLElement, commit:(checked:boolean) => void) => { remove:Release } | undefined>
  carousel: () => Promise<(root:HTMLElement) => Release | undefined>
  accordion: () => Promise<(root:HTMLElement, tiles:boolean) => Release>
  dateReel: () => Promise<typeof import('./vendor/liquid-glass/glass-date-reel').mountDateReel>
  counter: () => Promise<(host:HTMLElement) => Counter>
  popup: (trigger:HTMLElement, panel:HTMLElement) => Popup | undefined
  sweep: () => Promise<(trigger:HTMLElement, from:'center'|'bottom'|'top'|'left'|'right', apply:() => Promise<void>, colors?:readonly string[] | null) => boolean>
}

export const glassRenderer: GlassRenderer = {
  workspace: async () => (await import('./web-glass')).attachWebGlass,
  switch: async () => (await import('./web-glass-track')).bindTrack,
  carousel: async () => (await import('./web-glass-carousel')).bindCarousel,
  accordion: async () => (await import('./vendor/liquid-glass/glass-accordion')).bindAccordion,
  dateReel: async () => (await import('./vendor/liquid-glass/glass-date-reel')).mountDateReel,
  counter: async () => (await import('./vendor/liquid-glass/glass-counter')).mountCounter,
  popup: showPopup,
  sweep: async () => {
    const { sweepFrom, sweepPage } = await import('./vendor/liquid-glass/glass-sweep')
    return (trigger, from, apply, colors) => sweepPage({ ...sweepFrom(trigger, from), colors, work:Promise.resolve(), change:apply })
  },
}

// Portals outside the workspace need their own observer. Both roots honour live
// system preference changes and ignore late imports after dismissal.
export function mountGlassControls(root: HTMLElement): Release {
  const preference = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)')
  let remove: (() => void) | undefined
  let generation = 0
  const sync = () => {
    remove?.()
    remove = undefined
    const ticket = ++generation
    if (preference.matches) return
    void glassRenderer.workspace().then(attachWebGlass => {
      if (generation === ticket && root.isConnected) remove = attachWebGlass(root)
    }).catch(() => { /* The solid controls remain available offline. */ })
  }
  preference.addEventListener('change', sync)
  sync()
  return () => { generation++; preference.removeEventListener('change', sync); remove?.() }
}
