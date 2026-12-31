import { createFrameScheduler } from '../../../layout/frame-scheduler'
import { bezierEase } from '../../../glass/native/native-glass-wave'

// The evenly spaced linear() stops and closing curve in MobileConfirmDialog.
// Vapor transforms accept a scale but cannot interpolate a CSS linear() list.
const entrance = [0, .094, .303, .54, .752, .914, 1.02, 1.076, 1.094, 1.089, 1.07, 1.048, 1.027, 1.011, 1, .993, .991, .991, .993, .995, 1]
const exit = bezierEase(.23, 1, .32, 1)

export function animateConfirmScale(open: boolean, from: number, paint: (scale: number) => void) {
  const target = open ? 1 : .97
  const duration = open ? 600 : 150
  const start = Date.now()
  const frame = createFrameScheduler(() => {
    const t = Math.max(0, (Date.now() - start) / duration)
    if (t >= 1) { paint(target); return }
    const position = t * (entrance.length - 1)
    const i = Math.floor(position)
    const progress = open
      ? entrance[i] + (entrance[i + 1] - entrance[i]) * (position - i)
      : exit(t)
    paint(from + (target - from) * progress)
    frame.schedule()
  })
  frame.schedule()
  return frame.cancel
}
