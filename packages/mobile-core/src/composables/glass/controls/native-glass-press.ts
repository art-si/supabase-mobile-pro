import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { createFrameScheduler } from '../../../utils/layout/frame-scheduler'
import { glassButtonMotion, pressShadow, type PressLight } from '../../../utils/glass/motion/glass-button-motion'
import { bindGlass } from '../../../utils/glass/render/glass-binding'

type Point = { clientX: number; clientY: number; identifier: number }
type Rect = { left: number; top: number; width: number; height: number }
type Contact = { touches: ArrayLike<Point>; currentTarget?: object | null }
export type NativeGlassPressFrame = { x:number; y:number; sx:number; sy:number; light:number }
export type NativeGlassPressListener = (frame:NativeGlassPressFrame | undefined, initial:boolean) => void

// Feedback only. Never capture the event, synthesize a click, or stop a
// parent scroll view. The native button owns activation and accessibility.
export function useNativeGlassPress(
  enabled: () => boolean, pull: () => boolean, tinted: () => boolean = () => false,
  shadowScale: () => number = () => 1, observe?: NativeGlassPressListener
) {
  const pressStyle = shallowRef<{ transform: string; boxShadow: string }>()
  const gleam = shallowRef<PressLight>()
  const frames = createFrameScheduler(render)
  let motion: ReturnType<typeof glassButtonMotion> | undefined
  let origin: Rect | undefined
  let pointer: number | undefined
  let last = 0
  let reporting = false
  function leave() {
    if (!reporting) return
    reporting = false
    observe?.(undefined, false)
  }
  function clear() {
    frames.cancel()
    motion = origin = pointer = pressStyle.value = gleam.value = undefined
    last = 0
    leave()
  }
  function render(initial = false) {
    if (!motion || !origin || !enabled()) return clear()
    const now = Date.now()
    const frame = motion.step(last ? (now - last) / 1000 : 1 / 60)
    last = now
    if (!frame.moving && pointer === undefined) return clear()
    gleam.value = motion.lighting(tinted())
    pressStyle.value = {
      boxShadow: pressShadow(origin.height * shadowScale(), gleam.value.lift),
      transform: 'translate(' + frame.x.toFixed(2) + 'px,' + frame.y.toFixed(2) +
        'px) scale(' + frame.sx.toFixed(4) + ',' + frame.sy.toFixed(4) + ')'
    }
    if (frame.moving) frames.schedule()
    else last = 0
    if (reporting) observe?.(frame, initial)
  }
  function startPress(event: Contact) {
    if (!enabled() || event.touches.length !== 1) return clear()
    const target = event.currentTarget as { getBoundingClientRect?: () => Rect } | null | undefined
    const rect = target?.getBoundingClientRect?.()
    if (rect) startAt(event.touches[0], rect)
  }
  function startAt(point: Point, rect: Rect) {
    if (!rect.width || !rect.height || bindGlass('', '', false) === 0) {
      if (observe) clear()
      return
    }
    origin = rect
    pointer = point.identifier
    const u = Math.max(0, Math.min(rect.width, point.clientX - rect.left))
    const v = Math.max(0, Math.min(rect.height, point.clientY - rect.top))
    if (!motion) motion = glassButtonMotion()
    motion.down(rect.width, rect.height, u, v, pull())
    last = 0
    reporting = !!observe
    render(true)
  }
  function movePress(event: Contact) {
    if (!origin || !motion || pointer === undefined) return
    if (event.touches.length !== 1 || pointer !== event.touches[0].identifier) return cancelPress()
    motion.move(event.touches[0].clientX - origin.left, event.touches[0].clientY - origin.top)
    frames.schedule()
  }
  function finish(cancelled: boolean) {
    if (!motion) return
    pointer = undefined
    motion.release(cancelled)
    frames.schedule()
    if (cancelled) leave()
  }
  function endPress() { finish(false) }
  function cancelPress() { finish(true) }
  watch(enabled, active => { if (!active) clear() })
  onBeforeUnmount(clear)
  return { pressStyle, gleam, startAt, startPress, movePress, endPress, cancelPress }
}
