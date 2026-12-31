import { LIGHT, type PressLight } from '../motion/glass-button-motion'

// The same light profile feeds native Canvas and WeChat's CSS gradient.
// Compute stops only during interaction and never sample page contents.
export function pressGradient(width: number, height: number, press: PressLight,
  dark: boolean, tinted: boolean, accent: string) {
  const rgb = tinted && /^#[0-9a-f]{6}$/i.test(accent)
    ? [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16) / 255)
    : dark ? [.13, .14, .15] : [.93, .93, .95]
  const luminance = Math.max(.0001, .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2])
  const reach = Math.max(1, press.reach)
  const span = Math.max(1, press.span)
  const radius = Math.min(Math.max(reach * 2.8, span), Math.hypot(width, height))
  const stops: string[] = []
  const strength = dark ? LIGHT.strengthDark : LIGHT.strength
  for (let i = 0; i <= 12; i++) {
    const distance = i * radius / 12
    const glow = press.amount * Math.exp(-((distance / reach) ** 2))
    const gain = Math.pow(luminance, 1 / (1 + glow) - 1)
    const white = strength * press.shine * Math.max(0, 1 - distance / span)
    const output = rgb.map(c => Math.min(1, c * gain * (1 - white) + white))
    const alpha = Math.max(...output.map((c, j) => (c - rgb[j]) / Math.max(.001, 1 - rgb[j])))
    const color = output.map((c, j) => Math.round(255 * Math.min(1, rgb[j] + (c - rgb[j]) / Math.max(.001, alpha))))
    stops.push('rgba(' + color.join(',') + ',' + alpha.toFixed(3) + ')')
  }
  return { radius, stops }
}
