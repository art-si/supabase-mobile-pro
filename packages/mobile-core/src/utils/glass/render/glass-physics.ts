// Time in seconds, position in tab widths. Match Prism's press/follow
// frequencies, travel damping and 100 ms release projection.
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const spring = (value: number) => ({ value, velocity: 0 })
export type Spring = ReturnType<typeof spring>

// Substep the damped oscillator so a late frame cannot launch the lens offscreen.
export function advance(s: Spring, target: number, stiffness: number, ratio: number, seconds: number) {
  const damping = 2 * Math.sqrt(stiffness) * ratio
  const n = Math.max(1, Math.ceil(seconds * 240))
  const dt = seconds / n
  for (let i = 0; i < n; i++) {
    s.velocity += ((target - s.value) * stiffness - damping * s.velocity) * dt
    s.value += s.velocity * dt
  }
  if (Math.abs(s.value - target) < .001 && Math.abs(s.velocity) < .01) {
    s.value = target
    s.velocity = 0
    return false
  }
  return true
}

export function rubberBand(position: number, last: number) {
  const edge = clamp(position, 0, last)
  return edge + .21 * Math.tanh((position - edge) * .35 / .21)
}

export function releaseTab(position: number, speed: number, last: number) {
  return clamp(Math.round(position + clamp(speed * .1, -.48, .48)), 0, last)
}

// A tap can finish before the first frame. Let travel lift the lens too.
// Limit overhang to the rail's padding, including on narrow three-tab bars.
export function travelScale(width: number, height: number, lift: number, stretch: number) {
  const open = clamp(Math.max(lift, Math.abs(stretch) * 6), 0, 1)
  return {
    sx: 1 + clamp(.08 * open + stretch * .4, -.04, 8 / width),
    sy: 1 + clamp(.15 * open - stretch * .25, 0, 8 / height)
  }
}

export function createLens(index: number) {
  const x = spring(index), lift = spring(0), jelly = spring(0)
  function step(target: number, pressed: boolean, dt: number) {
    const moving = advance(x, target, pressed ? 1024 : 247, pressed ? .9 : .85, dt)
    const rising = advance(lift, pressed ? 1 : 0, 311, .593, dt)
    const speed = Math.abs(x.velocity)
    const braking = (target - x.value) * x.velocity < 0
    const strain = braking ? -.15 * Math.min(1, speed / 3) : .2 * Math.tanh(speed / 3)
    const flexing = advance(jelly, strain, 100, .4, dt)
    return moving || rising || flexing
  }
  return { x, lift, jelly, step }
}
