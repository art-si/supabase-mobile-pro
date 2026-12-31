import { asciiBase64 } from '../glass/native/native-glass-glyph'

export type ThemeHsv = { h: number; s: number; v: number }

export function normalizeHex(input: string) {
  const digits = input.trim().replace(/^#/, '')
  return /^[0-9a-f]{6}$/i.test(digits) ? '#' + digits.toUpperCase() : ''
}

// Keep fractional values when editing a hex color. Only round the visible labels.
export function hexToHsv(hex: string, previousHue = 0): ThemeHsv {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  let h = previousHue
  if (delta) {
    const sector = max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
    h = (sector * 60 + 360) % 360
  }
  return { h, s: max ? delta * 100 / max : 0, v: max * 100 / 255 }
}

export function hsvToHex(h: number, s: number, v: number) {
  function channel(n: number) {
    const k = (n + h / 60) % 6
    const fraction = 1 - s / 100 * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(255 * v / 100 * fraction).toString(16).padStart(2, '0')
  }
  return ('#' + channel(5) + channel(3) + channel(1)).toUpperCase()
}

// A neutral row followed by dark, vivid and pastel variations of twelve hues.
const hues = [199, 222, 251, 278, 319, 355, 18, 34, 48, 59, 84, 134]
export const colorGrid = [
  hues.map((_, i) => hsvToHex(0, 0, 100 - i * 100 / (hues.length - 1))),
  ...Array.from({ length: 9 }, (_, i) => hues.map(h =>
    hsvToHex(h, Math.min(100, 100 - (i - 4) * 21), Math.min(100, 40 + i * 15))))
]

export function gridImage() {
  const tiles = colorGrid.map((row, y) => row.map((hex, x) =>
    `<rect x="${x}" y="${y}" width="1.01" height="1.01" fill="${hex}"/>`).join('')).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="600" viewBox="0 0 12 10" preserveAspectRatio="none">${tiles}</svg>`
  return 'data:image/svg+xml;base64,' + asciiBase64(svg)
}
