// Keep the React tab bar's motion module intact in source control. Vapor
// only needs these two math functions from the WebGL engine.
import { stepSpring as integrate, type Spring } from '../../../vendor/liquid-glass/controls/glass/physics'

export type { Spring }
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

export function stepSpring(s: Spring, target: number, config: { omega: number; zeta: number }, dt: number) {
  if (!integrate(s, target, config.omega, config.zeta, dt)) return false
  // engine.ts scales both thresholds with the distance to the origin.
  const scale = Math.max(1, Math.abs(target))
  if (Math.abs(s.x - target) >= .0005 * scale || Math.abs(s.v) >= .005 * scale) return true
  s.x = target
  s.v = 0
  return false
}
