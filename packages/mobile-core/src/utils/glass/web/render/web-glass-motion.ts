import { SPRINGS, stepSpring } from '../../../../vendor/liquid-glass/engine'

import { glassGrowth } from '../../models/glass-growth'
export { glassGrowth }

// No WebGL2. Keep the original surface and typography, but give the same
// spring to a press and a real mouse hover. Never synthesise hover on tap.
export function bindGlassMotion(host: HTMLElement, disabled: string) {
  const events = new AbortController()
  const options = { signal: events.signal }
  const scale = { x: 1, v: 0 }
  const original = host.style.scale
  let target = 1, frame = 0, previous = 0
  let mouse = false, pointer = -1
  const draw = (now: number) => {
    const moving = stepSpring(scale, target, SPRINGS.press, Math.max(0, (now - previous) / 1000))
    previous = now
    host.style.scale = scale.x === 1 ? original : scale.x.toFixed(4)
    frame = moving ? requestAnimationFrame(draw) : 0
  }
  const update = () => {
    const active = mouse || pointer >= 0
    target = active ? glassGrowth(host.offsetWidth, pointer >= 0) : 1
    if (!active) host.style.removeProperty('--glass-light-point')
    if (!frame && target !== scale.x) {
      previous = performance.now()
      frame = requestAnimationFrame(draw)
    }
  }
  const reset = () => {
    mouse = false
    pointer = -1
    update()
  }
  const light = (e: PointerEvent) => {
    if (!e.isPrimary || host.matches(disabled)) return
    if (e.pointerType === 'mouse' && !mouse) {
      mouse = true
      update()
    }
    if (!mouse && pointer !== e.pointerId) return
    const rect = host.getBoundingClientRect()
    if (rect.width && rect.height) host.style.setProperty('--glass-light-point',
      ((e.clientX - rect.left) * 100 / rect.width).toFixed(1) + '% ' +
      ((e.clientY - rect.top) * 100 / rect.height).toFixed(1) + '%')
  }
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return
    pointer = -1
    update()
  }
  host.dataset.mobileGlassMotion = ''
  host.addEventListener('pointerenter', light, options)
  host.addEventListener('pointermove', light, options)
  host.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || host.matches(disabled)) return
    pointer = e.pointerId
    light(e)
    update()
  }, options)
  host.addEventListener('pointerleave', reset, options)
  window.addEventListener('pointerup', release, options)
  window.addEventListener('pointercancel', release, options)
  window.addEventListener('blur', reset, options)
  function refresh() {
    if (!host.matches(disabled)) return
    reset()
    cancelAnimationFrame(frame)
    frame = scale.v = 0
    scale.x = 1
    host.style.scale = original
  }
  const changes = new MutationObserver(refresh)
  changes.observe(host, { attributes: true, attributeFilter: ['disabled','aria-disabled','aria-busy','class'] })
  return {
    refresh,
    remove() {
      changes.disconnect()
      events.abort()
      cancelAnimationFrame(frame)
      host.style.scale = original
      host.style.removeProperty('--glass-light-point')
      delete host.dataset.mobileGlassMotion
    }
  }
}
