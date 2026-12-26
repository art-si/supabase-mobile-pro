// Android Vapor 5.38 uses an integer AbsoluteSizeSpan, so full-width glyphs
// lose the fractional part of one physical em on every advance. TextPaint
// accepts fractional tracking. A unitless string preserves physical fractions
// which a positive px or rpx length would round up to one device pixel.
export function androidTextAdvances(styles: Record<string, string>, density: number) {
  if (!Number.isFinite(density) || density <= 0) return
  for (const key of Object.keys(styles)) {
    if (key.endsWith('-advance') || !/^--(?:mobile-type-[\w-]+|[\w-]+-(?:title|text|heading|name|action|caption|label|small|nav|value)-size)$/.test(key)) continue
    const size = styles[key]
    if (!/^\d+(?:\.\d+)?px$/.test(size)) continue
    const physical = Math.round(Number.parseFloat(size) * density * 1e5) / 1e5
    if (physical >= 1) styles[key + '-advance'] = String(Math.round((physical % 1) * 1e5) / 1e5)
  }
}

// Native counterpart of typography.reading-type(). Prefer the explicit
// accessibility scale: the action role also changes with viewport width.
export function nativeReadingMetrics(insets: Readonly<Record<string, string>>, tabbed: boolean) {
  const scale = Number.parseFloat(insets['--mobile-text-scale']) ||
    Number.parseFloat(insets['--mobile-type-input']) / 16 || 1
  const width = Number.parseFloat(insets['--mobile-window-width']) || 360
  const px = (base: number) => Math.round(base * scale * 100) / 100 + 'px'
  const padding = Math.min(16, Math.max(14, width * .04))
  return {
    // reading.tokens() applies typography.tokens() before its reading overrides.
    // Android doesn't install Harmony's system font reader. Ensure every base
    // role can be resolved to a concrete length before exporting page aliases.
    '--mobile-type-input': insets['--mobile-type-input'] || px(16),
    '--mobile-type-name': insets['--mobile-type-name'] || px(14),
    '--mobile-type-label': insets['--mobile-type-label'] || px(13),
    '--mobile-type-caption': insets['--mobile-type-caption'] || px(12),
    '--mobile-type-value': insets['--mobile-type-value'] || px(width <= 360 ? 20 : 22),
    '--mobile-type-title': px(16), '--mobile-type-subtitle': px(15),
    '--mobile-type-heading': px(15), '--mobile-type-body': px(14),
    '--mobile-type-action': px(14), '--mobile-type-nav': px(11),
    '--mobile-header-title-size': px(tabbed ? 18 : 16),
    '--mobile-auth-title-size': px(18),
    '--mobile-empty-description-width': px(210),
    '--mobile-workspace-card-padding': Math.round(padding * 100) / 100 + 'px',
    '--mobile-workspace-card-radius': '28px',
    '--tms-control-height': Math.max(48, Math.ceil(1.45 * 16 * scale + 16)) + 'px'
  }
}

// App CSS variables cannot contain another var(). Resolve app-owned aliases
// against Pro's current numeric/system tokens before binding them to the page.
// Missing inputs remain absent so a consumer's authored fallback can apply.
export function resolveNativeStyleAliases(values: Readonly<Record<string, string>>, aliases: Readonly<Record<string, string>>) {
  const resolved: Record<string, string> = {}
  function read(name: string, visited: Set<string>): string | undefined {
    if (values[name] !== undefined) return values[name]
    if (resolved[name] !== undefined) return resolved[name]
    if (visited.has(name) || aliases[name] === undefined) return undefined
    visited.add(name)
    const value = read(aliases[name], visited)
    if (value !== undefined && !value.includes('var(')) resolved[name] = value
    return resolved[name]
  }
  for (const name of Object.keys(aliases)) read(name, new Set())
  return resolved
}

// Keep native controls and their overlay hosts on the same reading palette.
// Vapor needs concrete color and length values even for aliases inherited on H5.
export function nativeReadingStyle(
  insets: Readonly<Record<string, string>>,
  tabbed: boolean,
  palette: {
    canvas: string; surface: string; subtle: string; ink: string; muted: string; line: string
    accent: string; accentRgb: string; accentSurface: string; onAccent: string
    warning: string; warningSurface: string; danger: string
  }
): Record<string, string> {
  const metrics = nativeReadingMetrics(insets, tabbed)
  const aliases = resolveNativeStyleAliases({ ...insets, ...metrics }, {
    '--mobile-action-link-font-size': '--mobile-type-label',
    '--mobile-segmented-label-size': '--mobile-type-label',
    '--mobile-header-padding-left': '--mobile-page-inset-left',
    '--mobile-header-padding-right': '--mobile-page-inset-right',
    '--mobile-workspace-inset': '--mobile-page-inset-left'
  })
  return {
    ...metrics, ...aliases,
    backgroundColor: palette.canvas, color: palette.ink,
    '--tms-primary-rgb': palette.accentRgb, '--tms-primary': palette.accent, '--tms-primary-strong': palette.accent, '--tms-primary-soft': palette.accentSurface,
    '--tms-orange-strong': palette.warning, '--tms-orange-soft': palette.warningSurface,
    '--mobile-action-link-color': palette.accent,
    '--tms-surface-raised': palette.surface, '--tms-material-regular': palette.surface, '--tms-red-soft': palette.surface,
    '--tms-text-secondary': palette.muted, '--tms-bg': palette.canvas, '--tms-surface': palette.surface, '--tms-surface-soft': palette.subtle, '--tms-surface-muted': palette.subtle,
    '--tms-text': palette.ink, '--tms-text-strong': palette.ink, '--tms-muted': palette.muted,
    '--tms-line': palette.line, '--tms-line-subtle': palette.line, '--tms-red-strong': palette.danger,
    '--mobile-workspace-canvas': palette.canvas, '--mobile-workspace-surface': palette.surface,
    '--mobile-skeleton-avatar-size': '36px', '--mobile-skeleton-header-gap': '10px',
    '--mobile-skeleton-header-margin': '2px', '--mobile-skeleton-line-height': '10px',
    '--mobile-skeleton-line-gap': '8px', '--mobile-skeleton-fill': palette.subtle,
    '--mobile-workspace-ink': palette.ink, '--mobile-workspace-muted': palette.muted,
    '--mobile-workspace-accent': palette.accent, '--mobile-workspace-focus': palette.accent, '--mobile-workspace-on-accent': palette.onAccent,
    '--mobile-workspace-line': palette.line,
    '--mobile-workspace-danger': palette.danger,
    '--mobile-avatar-background': palette.subtle,
    '--mobile-segmented-background': palette.surface, '--mobile-segmented-selection': palette.accentSurface,
    '--mobile-directory-active-fill': palette.accentSurface, '--mobile-workspace-accent-surface': palette.accentSurface,
    '--mobile-segmented-radius': '24px', '--mobile-group-radius': metrics['--mobile-workspace-card-radius'],
    '--mobile-control-radius': '16px',
    '--mobile-action-primary-radius': '24px', '--mobile-list-border': 'transparent',
    '--mobile-stack-gap': '12px', '--mobile-stack-gap-tight': '8px',
    '--mobile-rail-max-width': '480px', '--mobile-rail-inset': '12px',
    '--mobile-target': '44px', '--mobile-reading-inset': '12px', '--mobile-reading-gap': '10px',
    '--mobile-header-min-height': '44px', '--mobile-header-content-height': '44px', '--mobile-header-accessory-size': '44px',
    '--mobile-header-padding-top': (6 + Number.parseFloat(insets['--mobile-safe-top'] || '0')) + 'px',
    '--mobile-header-padding-bottom': '4px',
    '--mobile-segmented-touch-height': '44px',
    '--mobile-header-background': palette.canvas,
    '--mobile-header-foreground': palette.ink, '--mobile-header-meta-color': palette.muted,
    '--mobile-header-accessory-background': tabbed ? palette.accentSurface : palette.surface,
    '--mobile-header-accessory-color': palette.accent,
    '--mobile-header-icon-size': tabbed ? '20px' : '18px',
    '--mobile-header-accessory-border': tabbed ? palette.accentSurface : palette.line,
    '--mobile-header-pressed-background': palette.accentSurface,
    '--mobile-field-background': palette.subtle, '--mobile-field-line': palette.line,
    '--tms-control-radius': '16px', '--mobile-field-focus-radius': '17px',
    '--mobile-field-error': palette.danger,
    '--mobile-field-grouped-textarea-height': `${Math.max(102, Number.parseFloat(insets['--mobile-multiline-content-height'] || '100'))}px`,
    '--mobile-select-options-top': '8px', '--mobile-select-option-border-width': '0px',
    '--mobile-sheet-close-size': '48px'
  }
}

// Resolve workspace.scss's feed-rail color-mix() in sRGB before binding
// Vapor styles. The same paintDock inputs feed the two native optical paths.
export function nativeDockPalette(vars: Readonly<Record<string, string>>, dark: boolean) {
  function color(role: string, fallback: number) {
    const value = vars['--mobile-workspace-' + role] || ''
    return /^#[\da-f]{6}$/i.test(value) ? Number.parseInt(value.slice(1), 16) : fallback
  }
  function mix(a: number, b: number, weight: number) {
    let rgb = 0
    for (const shift of [16, 8, 0]) {
      rgb |= Math.round((a >> shift & 255) * weight + (b >> shift & 255) * (1 - weight)) << shift
    }
    return rgb
  }
  const hex = (value: number) => '#' + value.toString(16).padStart(6, '0')
  const ink = color('ink', dark ? 0xf5f5f7 : 0x172033)
  const muted = color('muted', dark ? 0xc1c1c8 : 0x566174)
  const page = color('canvas', dark ? 0x000000 : 0xffffff)
  const surface = color('surface', dark ? 0x2c2c2e : 0xffffff)
  // The panel contributes .6 * .75 and the solid surface contributes .25.
  const fill = mix(dark ? 0 : 0xffffff, surface, .45 / .7)
  return { page, track: mix(fill, page, .7), fill: hex(fill), muted: hex(mix(ink, muted, .85)), edge: hex(ink) + '1f' }
}

// Runtime counterpart of styles/native-layout.scss for rows whose final border
// is conditional. Preserve the outer minimum AND padding when text grows;
// removing padding instead makes a two-line row shorter than its Web version.
export function nativeInsetRowStyle(minimum: number, padding: number, borderBottom = 1) {
  return {
    minHeight: `${Math.max(0, minimum - padding * 2 - borderBottom)}px`,
    padding: `${padding}px 0px`,
    borderBottomWidth: `${borderBottom}px`
  }
}

// Mirror the H5 workbench's viewport-relative lengths using the actual
// content viewport. The host status and gesture bars are counted once.
export function nativeWorkbenchMetrics(width: number, height: number, top: number, bottom: number, title?: string, compact = false) {
  const usable = Math.max(0, height - top - bottom)
  const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value))
  const inset = compact ? 16 : clamp(14, width * .04, 24)
  return {
    '--mobile-header-title-size': title || (compact || width > 0 && width <= 360 ? '18px' : '20px'),
    '--mobile-header-padding-top': top + (compact ? 12 : 20) + 'px',
    '--mobile-header-padding-left': inset + 'px',
    '--mobile-header-padding-right': inset + 'px',
    '--mobile-workspace-inset': inset + 'px',
    '--mobile-workspace-card-padding': compact ? '12px' : clamp(14, width * .036, 20) + 'px',
    '--mobile-login-top': top + clamp(24, usable * .08, 88) + 'px',
    '--mobile-login-block-gap': compact ? '20px' : clamp(20, usable * 3.5 / 100, 32) + 'px',
    '--mobile-auth-art-top': top + 'px',
    '--mobile-auth-art-width': Math.min(width * .46, 244) + 'px',
    '--mobile-auth-art-height': Math.min(width * .46, 244) * 2 / 3 + 'px'
  }
}

export function nativeMenuRowStyle(last = false) {
  // #ifdef APP && VUE3-VAPOR
  return nativeInsetRowStyle(56, 10, last ? 0 : 1)
  // #endif
}
