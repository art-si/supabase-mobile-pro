/** Opt-in chroming for a preference sheet, never for a picker or editor. */
type PreferenceSheetScope = {
  surfaceVariant?: 'preferences'
  fullscreen?: boolean
  tall?: boolean
  picker?: boolean
  anchored?: boolean
  keyboardHeight?: number
}

export type PreferenceSheetMaterial = { surface?: string; plainClose?: string }

function hexChannels(value: string | undefined): number[] | undefined {
  const hex = typeof value === 'string' ? value.trim() : ''
  if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return undefined
  const digits = hex.slice(1)
  return [0, 1, 2].map(i => Number.parseInt(
    digits.length === 3 ? digits.charAt(i).repeat(2) : digits.slice(2 * i, 2 * i + 2), 16,
  ))
}

function opaqueHex(rgb: number[]): string {
  return '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')
}

function luminance(rgb: number[]): number {
  return rgb.reduce((sum, component, channel) => {
    const value = component / 255
    const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
    return sum + [.2126, .7152, .0722][channel] * linear
  }, 0)
}

function contrast(a: number[], b: number[]): number {
  const l1 = luminance(a), l2 = luminance(b)
  return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05)
}

export function nativePreferenceSheetMaterial(
  scope: PreferenceSheetScope, glass: boolean, tokens: Readonly<Record<string, string | undefined>>,
): PreferenceSheetMaterial | undefined {
  if (scope.surfaceVariant !== 'preferences' || scope.fullscreen || scope.tall ||
      scope.picker || scope.anchored || scope.keyboardHeight) return undefined
  if (!glass) {
    const token = tokens['--mobile-workspace-search-surface']
      || tokens['--tms-surface-soft'] || tokens['--smis-surface-soft']
    const paper = hexChannels(tokens['--mobile-workspace-surface'])
    const ink = hexChannels(tokens['--mobile-workspace-ink'])
    const close = token ? hexChannels(token) : paper && ink
      ? paper.map((channel, i) => .92 * channel + .08 * ink[i]) : undefined
    const icon = hexChannels(tokens['--mobile-workspace-muted'])
    return close && (!icon || contrast(icon, close) >= 3) ? { plainClose: opaqueHex(close) } : undefined
  }
  const paper = hexChannels(tokens['--mobile-workspace-surface'])
  const ink = hexChannels(tokens['--mobile-workspace-ink'])
  if (!paper || !ink) return undefined
  const canvas = hexChannels(tokens['--mobile-workspace-canvas']) ?? paper
  const dark = luminance(paper) < .18
  // The Web preference sheet mixes 40% tint at .6 alpha with 60%
  // theme surface. Resolve the last 16% against a dimmed theme canvas,
  // not live content: native draws one opaque layer, never the inbox.
  const tint = dark ? 0 : 255
  const rgb = paper.map((channel, i) => channel * .60 + tint * .24 + canvas[i] * .68 * .16)
  if (contrast(ink, rgb) < 4.5) return undefined
  return { surface: opaqueHex(rgb) }
}
