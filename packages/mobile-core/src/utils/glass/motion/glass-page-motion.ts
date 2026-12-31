// Timing and keyframe coordinates shared by the DOM and native compositors.
export const pageMotion = {
  feed: { ms:180, opacity:.78 },
  body: { ms:340, shift:12, opacity:.65, scale:.99, settle:.74, overshoot:1.002 },
  wave: { ms:420, width:.26, from:-1.05, to:3.9, middle:1.5, peak:.28, wide:.47, opacity:.96 },
  ease: [.2,.75,.32,1],
  waveEase: [.25,.68,.36,1]
} as const

export function cssEase(points:readonly number[]) {
  return 'cubic-bezier(' + points.join(',') + ')'
}
