<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
// #ifdef H5
import { getCurrentInstance, watchEffect } from 'vue'
import { activeSheetSurface } from '../../../composables/overlays/overlay-focus'
import { onPageShow as onWebShow, onPageHide as onWebHide } from '@dcloudio/uni-app'
import { mountGlassControls } from '../../../utils/glass/web/render/web-glass-provider'
import { receiveWorkspaceDisplay } from '../../../composables/appearance/workspace-display'
import { revealGlassPage } from '../../../composables/glass/glass-sweep'
// #endif
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
import { watch } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { nativeDisplayFonts, nativeOperationMetrics, nativeWorkbenchMetrics, nativeWorkbenchRailHeight, nativeWorkspaceLoginMetrics } from '../../../utils/platform/native/native-style-tokens'
// #ifdef APP-ANDROID
import { androidTextAdvances } from '../../../utils/platform/native/native-style-tokens'
declare const __MOBILE_PRO_CJK_ADVANCE__: boolean
// #endif
import { onResize } from '@dcloudio/uni-app'
import { nativeSweepKey } from '../../../composables/glass/glass-sweep'
import type { NativeSweep } from '../../../utils/glass/native/native-glass-wave'
import MobileGlassWaveLayer from '../../glass/surfaces/MobileGlassWaveLayer/index.vue'
// #endif
import { onPageHide, onPageShow } from '@dcloudio/uni-app'
// #endif
import { nativeOverlayHostKey, nextWorkspaceOverlayId } from '../../../composables/overlays/overlay-identity'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { harmonyBackHint, resetRootBack } from '../../../composables/navigation/back/root-back'
import MobilePageReveal from './modules/MobilePageReveal.vue'
import { harmonyWashViewport } from '../../../utils/glass/dock/native-workspace-wash'
import { workspaceScrollBodyKey } from '../../../composables/forms/form-focus'
onPageHide(resetRootBack)
// #endif
// #ifdef APP && VUE3-VAPOR
import MobileWorkspaceWash from './modules/MobileWorkspaceWash.vue'
// #endif
import { createNativeOverlayStack } from '../../../utils/platform/native/overlays/native-overlay-stack'
import { useAppearancePreference, usesManagedWorkspaceAppearance } from '../../../composables/appearance/appearance-preference'
import { compactTypeTokens, displayTokens, useControlGlass, useDisplaySettings } from '../../../stores/appearance/display-settings'
import { THEME_PRESETS, workspacePreset, type ThemePresetId } from '../../../stores/appearance/theme-presets'
import MobileGlassToast from '../../glass/controls/MobileGlassToast/index.vue'
import { usePageNotices } from '../../../composables/overlays/mobile-notice'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
// #ifndef APP && VUE3-VAPOR
import MobileLoadingStatus from '../../feedback/MobileLoadingStatus/index.vue'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
// Mini Program class attributes on the component host don't reach this view.
const props = defineProps<{ containerClass: string | string[]; scrollBodyId?: string; protectWeixinCapsule?: boolean; appearanceManaged?: boolean; brandDisplay?: boolean; workbenchPreset?: ThemePresetId; nativeStyle?: Record<string, string>; refreshable?: boolean; refreshing?: boolean; refreshDisabled?: boolean; reserveBottomNav?: boolean; scrollBehindNav?: boolean }>()
// #ifdef APP && VUE3-VAPOR
const insetInsideScroll = computed(() => {
  // #ifdef APP-HARMONY
  return !!props.reserveBottomNav && !!props.scrollBehindNav
  // #endif
  // #ifndef APP-HARMONY
  return false
  // #endif
})
// #endif
const emit = defineEmits<{ refresh: []; more: [] }>()
function requestRefresh() {
  if (!props.refreshing && !props.refreshDisabled) emit('refresh')
}
const workspaceAppearance = usesManagedWorkspaceAppearance()
const appearance = (props.appearanceManaged || workspaceAppearance) ? useAppearancePreference() : undefined
const display = useDisplaySettings()
// #ifdef H5
if (display && workspaceAppearance) receiveWorkspaceDisplay(display)
// #endif
const displayPreset = computed(() => {
  if (props.workbenchPreset) return props.workbenchPreset
  // An app can share light/dark mode while owning its entire brand palette.
  // Only workspace-managed shells encode a Pro preset in the class suffix.
  if (!workspaceAppearance || !display) return
  if (workspacePreset.value) return workspacePreset.value
  // createUsePageTheme exposes the current preset as a prefixed class on older shells.
  const classes = String(props.containerClass).split(/[ ,]+/)
  return THEME_PRESETS.find(option => classes.some(name => name.endsWith('-' + option.id)))?.id
})
const controlGlass = useControlGlass()
const { message: noticeMessage, notice } = usePageNotices(controlGlass)
const displayClass = computed(() => {
  if (!display) return ''
  if (!displayPreset.value && !props.brandDisplay) return display.settings.glass === '无' ? 'mobile-glass-off' : ''
  const s = display.settings
  return [
    'mobile-display-options',
    s.glass === '无' ? 'mobile-glass-off' : s.glass === '极致' ? 'mobile-glass-ultra' : 'mobile-glass-standard',
    s.motion === '滑动' ? 'mobile-tab-slide' : 'mobile-tab-fade',
    s.icons === '填充' ? 'mobile-leading-filled' : '',
    s.font === '衬线体' ? 'mobile-font-serif' : s.font === '等宽体' ? 'mobile-font-mono' : ''
  ]
})
const appearanceClass = computed(() => {
  const mode = appearance?.modeClass.value || ''
  // #ifdef APP && VUE3-VAPOR
  if (props.workbenchPreset) {
    const scheme = appearance?.isDark.value ? 'dark' : 'light'
    return [mode, 'mobile-workbench-' + props.workbenchPreset + '-' + scheme]
  }
  // #endif
  return mode
})
// #ifdef APP && VUE3-VAPOR || MP-WEIXIN
if (appearance) {
  const { isDark } = appearance
  let visible = false
  function syncStatusBar(dark: boolean) {
    uni.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: dark ? '#1c1c1e' : props.workbenchPreset ? '#f2f2f7' : '#f0f1f3'
    })
  }
  onPageShow(() => {
    visible = true
    syncStatusBar(isDark.value)
  })
  onPageHide(() => { visible = false })
  watch(isDark, dark => { if (visible) syncStatusBar(dark) })
}
// #endif
const systemInsets = useSystemInsets()
// #ifdef APP && VUE3-VAPOR
let showNativeScrollbar = true
// #ifdef APP-HARMONY
showNativeScrollbar = false
// #endif
// #endif
// Native text widgets need the same resolved tokens as their surrounding views.
// Keep the palette supplied by the consumer; Pro only passes its presentation on.
const layoutStyles = computed<Record<string, string>>(() => {
  const styles = { ...systemInsets.value, ...props.nativeStyle }
  // #ifdef MP-WEIXIN
  // The fixed capsule cover and the bar underneath must reserve the same space.
  if (props.protectWeixinCapsule) styles['--mobile-protected-capsule-top'] = styles['--mobile-capsule-top']
  // #endif
  // #ifdef APP && VUE3-VAPOR
  // A consumer may group several class names in one array entry.
  const classes = String(props.containerClass).split(/[ ,]+/)
  // App-owned shells may supply their own appearance class without a workbench preset.
  const dark = classes.includes('mobile-appearance-dark') || (!classes.includes('mobile-appearance-light') && appearance?.isDark.value)
  if (controlGlass.value && !props.workbenchPreset && !styles['--mobile-glass-track']) {
    styles['--mobile-glass-track'] = dark ? '#34353b' : '#c6c5c9'
  }
  if (props.workbenchPreset) {
    // Do not put a var() alias in a native custom property. It prevents
    // Vapor from using the role's value and is not a valid fallback.
    const width = Number.parseFloat(styles['--mobile-window-width'] || '0')
    const height = Number.parseFloat(styles['--mobile-window-height'] || '0')
    const top = Number.parseFloat(styles['--mobile-safe-top'] || '0')
    const bottom = Number.parseFloat(styles['--mobile-safe-bottom'] || '0')
    return {
      ...styles,
      ...nativeWorkbenchMetrics(width, height, top, bottom, styles['--mobile-type-title'], classes.includes('mobile-compact'))
    }
  }
  // The directory palette supplies its own native text colors in both modes.
  if (appearance && !classes.includes('mobile-directory')) {
    // Explicitly reset both colors on light mode. Vapor keeps removed inline
    // variables when a visible page is switched from dark back to light.
    const dark = appearance.isDark.value
    return {
      '--mobile-workspace-ink': dark ? '#f5f5f7' : '#172033',
      '--mobile-workspace-muted': dark ? '#c1c1c8' : '#566174',
      ...styles
    }
  }
  // #endif
  return styles
})
const themedStyles = computed<Record<string, string>>(() => {
  const preset = displayPreset.value
  const classes = String(props.containerClass).split(/[ ,]+/)
  const account = classes.includes('mobile-business-account')
  if (!preset) {
    // Managed pages may obtain their palette from a parent ConfigProvider.
    // Their explicit font preference still applies. Brand shells own their own type.
    const scale = workspaceAppearance && !props.brandDisplay && display?.settings.scale
    return scale ? { ...layoutStyles.value, ...compactTypeTokens(scale, account) } : layoutStyles.value
  }
  // #ifdef APP-HARMONY && VUE3-VAPOR
  const scale = Number(layoutStyles.value['--mobile-text-scale'])
  if (classes.includes('mobile-compact') && Number.isFinite(scale) && scale > 0) {
    const palette: Record<string, string> = display ? displayTokens(display.settings, preset, !!appearance?.isDark.value, account) : {}
    const type = compactTypeTokens(display?.settings.scale || scale * 100, account)
    // Vapor binds the resolved workspace palette to each header. Set the
    // compact metrics here so a theme class cannot restore the 44px placeholder.
    type['--mobile-header-content-height'] = '0px'
    type['--mobile-header-placeholder'] = '0px'
    type['--mobile-header-padding-bottom'] = '4px'
    if (classes.includes('mobile-workbench-auth')) {
      type['--mobile-auth-title-size'] = type['--mobile-type-title']
      type['--mobile-auth-workspace-material'] = controlGlass.value ? '1' : '0'
      const height = parseFloat(layoutStyles.value['--mobile-window-height'] || '0')
      const safe = parseFloat(layoutStyles.value['--mobile-safe-top'] || '0') + parseFloat(layoutStyles.value['--mobile-safe-bottom'] || '0')
      type['--mobile-login-block-gap'] = Math.min(32, Math.max(20, (height - safe) * .035)) + 'px'
      type['--mobile-auth-password-gap'] = '16px'
      type['--mobile-auth-label-ink'] = palette['--mobile-workspace-ink'] || layoutStyles.value['--mobile-workspace-ink']
    }
    return { ...layoutStyles.value, ...palette, ...type, '--mobile-action-text-size': type['--mobile-type-action'] }
  }
  // #endif
  if (!display) return layoutStyles.value
  const tokens = displayTokens(display.settings, preset, !!appearance?.isDark.value, account)
  // #ifdef APP-ANDROID && VUE3-VAPOR
  Object.assign(tokens, {
    '--mobile-group-radius': '24px', '--mobile-workspace-card-radius': '24px',
    '--mobile-workspace-card-padding': '16px', '--mobile-control-radius': '16px',
    '--mobile-action-primary-radius': '24px', '--tms-control-radius': '16px',
    '--mobile-list-border': 'transparent', '--mobile-rail-inset': '12px',
    '--mobile-list-label-size': tokens['--mobile-list-label-size'] || '16px',
    '--mobile-list-detail-size': tokens['--mobile-list-detail-size'] || '14px'
  })
  // #endif
  return { ...layoutStyles.value, ...tokens }
})
declare const __MOBILE_TMS_SC__: number[] | null
declare const __MOBILE_PRO_SC__: boolean
// Resolve the brand and the workbench palette before deriving native materials.
const providedStyles = computed<Record<string, string>>(() => {
  let styles = themedStyles.value
  // #ifdef APP && VUE3-VAPOR
  styles = { ...styles }
  // #ifdef APP-ANDROID
  if (typeof __MOBILE_PRO_CJK_ADVANCE__ !== 'undefined' && __MOBILE_PRO_CJK_ADVANCE__) {
    androidTextAdvances(styles, uni.getWindowInfo().pixelRatio)
  }
  // #endif
  const classes = String(props.containerClass).split(/[ ,]+/)
  const dark = classes.includes('mobile-appearance-dark') || (!classes.includes('mobile-appearance-light') && appearance?.isDark.value)
  styles['--mobile-dock-selection'] = dark ? 'rgba(0,0,0,.34)' : 'rgba(0,0,0,.075)'
  // Native descendants cannot select the H5 feed class through their host.
  // #ifdef APP-ANDROID || APP-HARMONY
  if (controlGlass.value && classes.includes('mobile-scene-feed')) styles['--mobile-scene-feed'] = '1'
  // H5 workbench-material aligns labelled tabs even when the page handles
  // bottom spacing itself or glass is off. Brand shells own their own spacing.
  if (!props.brandDisplay && (workspaceAppearance || props.workbenchPreset)) {
    styles['--mobile-workbench-nav-label'] = '1'
    if (props.reserveBottomNav) {
      const height = nativeWorkbenchRailHeight(styles, display?.settings.dock === '固定')
      styles['--mobile-workbench-nav-space'] = (height + 12) + 'px'
    }
    // The fixed workbench uses the same glass plate even when a consumer
    // handles its bottom inset itself. It has no travelling lens.
    if (controlGlass.value && display?.settings.dock === '固定') styles['--mobile-workbench-rail'] = '1'
  }
  if (controlGlass.value && props.reserveBottomNav && (props.workbenchPreset || classes.includes('workspace-hub'))) {
    styles['--mobile-workbench-rail'] = '1'
  }
  // #endif
  // The native text widgets cannot resolve nested CSS fallback variables.
  // Use the final palette here, after applying the user's display preferences.
  if (classes.includes('mobile-workbench-auth--adaptive')) {
    Object.assign(styles, nativeWorkspaceLoginMetrics(styles, controlGlass.value, true))
  }
  // #ifdef APP-HARMONY
  const compact = classes.includes('mobile-compact')
  if (compact) {
    styles['--mobile-header-accessory-gap'] = '8px'
    // The block button fill must follow the same curve as its glass rim.
    styles['--mobile-action-primary-radius'] = '24px'
    if (!classes.includes('mobile-business-account--detail')) {
      Object.assign(styles, nativeOperationMetrics(styles, classes.includes('mobile-business-account'), classes.includes('mobile-operation-form')))
    }
  }
  // #endif
  // Both Vapor renderers use the same usable viewport as the H5 workbench.
  if (classes.includes('workspace-hub') && classes.includes('mobile-workbench-auth')) {
    // The sign-in backdrop follows 46vw. Register and recovery use fixed artwork.
    Object.assign(styles, nativeWorkspaceLoginMetrics(styles, controlGlass.value, classes.includes('workspace-login')))
  }
  if (classes.includes('workspace-hub')) {
    // The registration stage inherits inline tokens from this root. On
    // Vapor an outer class cannot override their desktop artwork size.
    if (classes.includes('workspace-auth-support') && !classes.includes('mobile-workbench-auth')) {
      const metrics = nativeWorkspaceLoginMetrics(styles, controlGlass.value)
      const landscape = metrics['--mobile-auth-short-landscape'] === '1'
      styles['--mobile-auth-art-width'] = landscape ? '180px' : metrics['--mobile-auth-art-width']
      styles['--mobile-auth-art-height'] = landscape ? '120px' : metrics['--mobile-auth-art-height']
    }
    // Use the workbench danger palette for native illustration paints.
    styles['--mobile-empty-alert-ink'] = dark ? '#ff9daa' : '#b42338'
    // workbench-material caps the floating track at 288px on the web.
    styles['--mobile-rail-max-width'] = '288px'
    styles['--mobile-header-accessory-gap'] = '4px'
    if (classes.includes('lookup-page')) {
      styles['--mobile-header-eyebrow-gap'] = '4px'
      // On the web, the disclosure glyph inherits the row button's text color.
      styles['--mobile-disclosure-color'] = dark ? (styles['--mobile-workspace-muted'] || '#b9c2d1') : '#000000'
      if (styles['--mobile-workspace-accent']) styles['--mobile-status-accent-color'] = styles['--mobile-workspace-accent']
      if (styles['--mobile-workspace-accent-surface']) {
        styles['--mobile-status-accent-background'] = styles['--mobile-workspace-accent-surface']
      }
    }
    const scale = (display?.settings.scale || 100) / 100
    const size = (base: number) => Math.max(12, Math.round(base * scale)) + 'px'
    styles['--mobile-header-title-size'] = size(18)
    const tabbed = props.reserveBottomNav && (classes.includes('mobile-workbench-directory') || classes.includes('mobile-business-account'))
    if (tabbed) {
      // The two main tabs reuse the header. Restore both insets when the
      // 44px menu reappears, including after a swipe back from My Account.
      const mine = classes.includes('mobile-business-account')
      const safeTop = parseFloat(styles['--mobile-safe-top'] || '0')
      styles['--mobile-header-padding-top'] = (safeTop + (mine ? 16 : 14)) + 'px'
      styles['--mobile-header-padding-bottom'] = mine ? '12px' : '10px'
      styles['--mobile-header-content-height'] = mine ? (parseFloat(size(18)) * 1.25) + 'px' : '48px'
    }
    if (tabbed && classes.includes('mobile-business-account')) {
      Object.assign(styles, {
        '--mobile-header-placeholder': '0px',
        '--mobile-account-panel-inset': '1px', '--mobile-account-row-inset': '14px',
        '--mobile-account-detail-gap': '4px', '--mobile-account-accessory-gap': '12px',
        '--mobile-identity-name-size': size(17), '--mobile-account-detail-size': size(13),
        '--mobile-account-initial-size': size(18), '--mobile-list-label-size': size(15),
        '--mobile-list-detail-size': size(13), '--mobile-list-icon-size': '32px',
        '--mobile-group-section-gap': '0px', '--mobile-signout-height': '24px'
      })
    }
  }
  let trackTitle = classes.includes('workspace-hub')
  // #ifdef APP-HARMONY
  trackTitle ||= compact || !!props.brandDisplay
  // #endif
  if (trackTitle) {
    // Resolve the web header's em tracking against the final, scaled title.
    const title = parseFloat(styles['--mobile-header-title-size'] || styles['--mobile-type-title'])
    if (title > 0) {
      styles['--mobile-header-title-spacing'] = -title / 40 + 'px'
      styles['--mobile-header-title-height'] = title * 1.25 + 'px'
    }
  }
  const accent = styles['--mobile-workspace-accent']
  if (controlGlass.value && accent) {
    styles['--mobile-header-background'] = 'transparent'
    styles['--mobile-header-accessory-background'] = dark ? 'rgba(40,40,40,.53)' : 'rgba(255,255,255,.68)'
  }
  styles['--mobile-header-accessory-shadow'] = controlGlass.value
    ? (dark ? '0 3px 8px rgba(0,0,0,.24)' : '0 2px 6px rgba(18,27,48,.08)')
    : 'none'
  styles['--mobile-glass-indicator'] = controlGlass.value && accent && /^#[0-9a-f]{6}$/i.test(accent)
    ? accent + (dark ? '28' : '1a') : styles['--mobile-directory-active-fill'] || 'transparent'
  if (controlGlass.value && accent && /^#[0-9a-f]{6}$/i.test(accent)) {
    // Reading cards show the two upper reflections through a 10% lens.
    // Start their combined falloff halfway across the diagonal, keeping
    // the leading half of the card clear for text.
    const monochrome = display?.settings.style === '单色'
    const lightCard = !dark && !monochrome
    const strength = monochrome ? .024 : dark ? .07 : .08
    // Android replaces the underlying colour with the gradient. Bake the
    // same translucent base into its stops so the shadow cannot show through.
    let base = accent + '00'
    let corner = accent + Math.round(strength * 255).toString(16).padStart(2, '0')
    // #ifdef APP-ANDROID
    const channel = dark ? 40 : 255
    const alpha = dark ? .53 : lightCard ? .96 : .88
    const opacity = alpha * (1 - strength) + strength
    const rgb = [1, 3, 5].map(i => Math.round(channel +
      (parseInt(accent.slice(i, i + 2), 16) - channel) * strength / opacity))
    base = 'rgba(' + [channel, channel, channel, alpha].join(',') + ')'
    corner = 'rgba(' + [...rgb, opacity.toFixed(3)].join(',') + ')'
    // #endif
    const stops = lightCard ? [base, base, corner] : [base, base, base, corner]
    styles['--mobile-glass-corner'] = 'linear-gradient(to top right,' + stops.join(',') + ')'
  } else {
    styles['--mobile-glass-corner'] = 'none'
  }
  // Vapor can retain the light class's fill when switching a mounted page to dark.
  if (controlGlass.value || styles['--mobile-glass-track'] || styles['--mobile-workspace-accent']) {
    styles['--glass-option-highlight'] = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)'
    // The native bottom bar reads this palette directly, outside the CSS cascade.
    const surface = styles['--mobile-workspace-surface'] || (dark ? '#2c2c2e' : '#ffffff')
    styles['--mobile-workspace-surface'] = surface
    // A fixed Vapor action bar cannot blur passing text like the H5 sticky
    // bar. Composite it on the page canvas so the content stays legible.
    styles['--mobile-operation-dock-fill'] = controlGlass.value
      ? styles['--mobile-workspace-canvas'] || surface : surface
    // The hybrid GlassCard face transmits a little of the page canvas.
    // Use the same white point under both the panel and its corner light.
    styles['--mobile-glass-card-paper'] = controlGlass.value && !dark && /^#(?:fff|ffffff)$/i.test(surface)
      ? '#fefefe' : surface
    // A native layer without backdrop blur uses the panel composited over the dark stage.
    styles['--mobile-glass-popup-fill'] = controlGlass.value && dark ? '#29292a' : surface
    styles['--mobile-glass-panel-fill'] = controlGlass.value
      ? (dark ? 'rgba(40,40,40,0.53)' : 'rgba(255,255,255,0.88)')
      : surface
    styles['--mobile-glass-panel-edge'] = !controlGlass.value ? styles['--mobile-workspace-line'] || 'transparent'
      : dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.52)'
    styles['--mobile-glass-field-fill'] = controlGlass.value && dark ? surface : styles['--mobile-glass-panel-fill']
    // Verification fields sit directly on the page wash. Keep the card fill
    // for regular fields, even when they share a page with a login challenge.
    styles['--mobile-glass-auth-field-fill'] = controlGlass.value && !dark
      ? 'rgba(255,255,255,0.24)' : styles['--mobile-glass-field-fill']
    // #ifdef APP-HARMONY
    if (controlGlass.value && !dark && classes.includes('workspace-auth-support')) {
      styles['--mobile-glass-field-fill'] = styles['--mobile-glass-auth-field-fill']
    }
    // #endif
    styles['--mobile-glass-field-edge'] = styles['--mobile-workspace-line'] || styles['--mobile-glass-panel-edge']
    styles['--mobile-glass-card-highlight'] = !controlGlass.value ? 'transparent'
      : dark ? 'rgba(255,255,255,0.16)' : '#ffffff'
    styles['--mobile-glass-control-edge'] = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.36)'
    styles['--mobile-glass-control-reflection'] = dark ? 'rgba(255,255,255,0.17)' : 'rgba(255,255,255,0.52)'
    styles['--mobile-glass-card-elevation'] = !controlGlass.value ? 'none'
      : dark ? '0 2px 8px rgba(0,0,0,0.16)' : '0 2px 8px rgba(18,27,48,0.05)'
  }
  // Follow the same opt-in as the H5 .mobile-display-options class.
  nativeDisplayFonts(styles, displayPreset.value || props.brandDisplay ? display?.settings.font : undefined,
    typeof __MOBILE_TMS_SC__ !== 'undefined' ? __MOBILE_TMS_SC__ : null,
    typeof __MOBILE_PRO_SC__ !== 'undefined' && __MOBILE_PRO_SC__)
  // #endif
  return styles
})
const rootStyles = computed(() => {
  if (!display || !displayPreset.value) return providedStyles.value
  return { ...providedStyles.value, backgroundColor: providedStyles.value['--mobile-workspace-canvas'] }
})
// #ifdef APP && VUE3-VAPOR
// Document padding protects the last action above the gesture bar. A native
// header binds these tokens inline, so forwarding that padding would replace
// its own 4px bottom inset with the page's entire safe area.
const descendantStyles = computed(() => {
  const styles = providedStyles.value
  if (styles.paddingBottom === undefined) return styles
  const inherited = { ...styles }
  delete inherited.paddingBottom
  return inherited
})
provide(systemInsetsKey, descendantStyles)
// #endif
// #ifndef APP && VUE3-VAPOR
provide(systemInsetsKey, providedStyles)
// #endif
// #ifdef APP && VUE3-VAPOR
const pageGlass = computed(() => {
  const styles: Record<string, string> = providedStyles.value
  const classes = String(props.containerClass).split(/[ ,]+/)
  if (!controlGlass.value || !styles['--mobile-workspace-accent']) return
  // H5 radial gradients are relative to the usable viewport. Vapor's
  // edge-to-edge window includes the status bar and gesture inset.
  const top = parseFloat(styles['--mobile-safe-top'] || '0')
  const bottom = parseFloat(styles['--mobile-safe-bottom'] || '0')
  const width = parseFloat(styles['--mobile-window-width'] || '360')
  const height = parseFloat(styles['--mobile-window-height'] || '800')
  let area = { top, width, height: Math.max(1, height - top - bottom) }
  // #ifdef APP-HARMONY
  area = harmonyWashViewport(width, height, top, bottom) ?? area
  // #endif
  return {
    base:styles['--mobile-workspace-canvas'],
    accent:styles['--mobile-workspace-accent'],
    dark:styles['--mobile-glass-track'] === '#34353b',
    tabbed:!!props.reserveBottomNav || classes.includes('mobile-scene-feed'),
    auth:classes.includes('mobile-workbench-auth'),
    ...area
  }
})
// #endif
// Branded shells own their control surfaces. Business tools share their parent panel.
provide('mobile-inline-actions', !props.brandDisplay)
// The branded reading layout includes padding in its H5 control sizes.
provide('mobile-reading-border-box', !!props.brandDisplay)
// #ifdef APP-HARMONY && VUE3-VAPOR
provide(workspaceScrollBodyKey, () => props.scrollBodyId)
// #endif
const overlayHostId = nextWorkspaceOverlayId()
// #ifdef H5
const noticeSurface = computed(() => notice.value && activeSheetSurface())
// A route parameter named "id" can fall through to this view (e.g. id=tenant).
// Bind to this component's own element even when several pages share an id.
const workspace = getCurrentInstance()
function workspaceRoot(): HTMLElement | null {
  const root = workspace?.proxy?.$el
  return root instanceof HTMLElement ? root : document.getElementById(overlayHostId)
}
let leave: (() => void) | undefined
let returning = false
function reveal(direction: number) {
  const host = workspaceRoot()
  if (host?.querySelector('.bottom-nav')) return
  if (host && controlGlass.value) leave = revealGlassPage(host, direction)
}
onWebHide(() => { returning = true; leave?.() })
onWebShow(() => {
  if (returning) void nextTick(() => reveal(-1))
  returning = false
})
onBeforeUnmount(() => leave?.())
onMounted(() => {
  const root = workspaceRoot()
  if (!root) return
  if (controlGlass.value && getCurrentPages().length > 1) reveal(1)
  watchEffect(cleanup => {
    if (controlGlass.value) cleanup(mountGlassControls(root))
  }, { flush: 'post' })
})
// #endif
// #ifdef APP && VUE3-VAPOR
const sweep = ref<NativeSweep>()
let sweepSequence = 0
function cancelSweep() { sweep.value = undefined }
onPageHide(cancelSweep)
onResize(cancelSweep)
watch(controlGlass, enabled => { if (!enabled) cancelSweep() })
provide(nativeSweepKey, (id, from, colors) => {
  if (!controlGlass.value) return
  const { windowWidth: width, windowHeight: height } = uni.getWindowInfo()
  if (!(width > 0 && height > 0)) return
  const native = uni as typeof uni & {
    getElementById?: (id: string) => { getBoundingClientRect(): { left: number; top: number; width: number; height: number } } | null
  }
  const box = from === 'center' ? native.getElementById?.(id)?.getBoundingClientRect() : undefined
  sweep.value = {
    sequence: ++sweepSequence, host: overlayHostId, dark: !!appearance?.isDark.value, from, colors, width, height,
    trigger: box && { x: box.left, y: box.top, w: box.width, h: box.height }
  }
})
const overlayReady = ref(false)
provide(nativeOverlayHostKey, { selector: '#' + overlayHostId, ready: overlayReady, stack: createNativeOverlayStack() })
onMounted(async () => {
  await nextTick()
  overlayReady.value = true
  // #ifdef APP-HARMONY
  // The page can also own a scroll indicator outside the inner scroll-view.
  // Leave its scrolling, refresh gestures and scroll position untouched.
  const pages = getCurrentPages()
  type ScrollHost = { showScrollbar?: boolean }
  type ActivePage = { querySelector?: (selector: string) => ScrollHost | null }
  const page = pages[pages.length - 1] as unknown as ActivePage | undefined
  const viewport = page?.querySelector?.('page')
  if (viewport?.showScrollbar === true) viewport.showScrollbar = false
  // #endif
})
onBeforeUnmount(() => { overlayReady.value = false })
// #endif
</script>

<template>
  <view :id="overlayHostId" class="mobile-workspace" :class="[containerClass, appearanceClass, displayClass, controlGlass ? 'mobile-glass-controls' : '', scrollBodyId ? 'mobile-workspace--scroll-body' : '', refreshable ? 'mobile-workspace--refreshable' : '']" :style="rootStyles">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view class="mobile-workspace__status-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view class="mobile-workspace__gesture-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="protectWeixinCapsule" class="mobile-workspace__capsule-cover" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileWorkspaceWash v-if="pageGlass && pageGlass.base !== '#000000'" :base="pageGlass.base" :accent="pageGlass.accent" :dark="pageGlass.dark" :tabbed="pageGlass.tabbed" :auth="pageGlass.auth" :top="pageGlass.top" :width="pageGlass.width" :height="pageGlass.height" />
    <!-- #endif -->
    <slot name="header" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <scroll-view v-if="scrollBodyId" :id="scrollBodyId" class="mobile-workspace__scroll-body" direction="vertical" :show-scrollbar="showNativeScrollbar"
      :class="{ 'mobile-workspace__scroll-body--above-nav': reserveBottomNav && !insetInsideScroll }"
      :refresher-enabled="refreshable && !refreshDisabled" :refresher-triggered="refreshing"
      :refresher-default-style="appearance?.isDark.value ? 'white' : 'black'" refresher-background="transparent"
      @refresherrefresh="requestRefresh" @scrolltolower="emit('more')">
      <slot />
      <!-- #ifdef APP-HARMONY -->
      <view v-if="insetInsideScroll" class="mobile-workspace__nav-space" aria-hidden="true" />
      <!-- #endif -->
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <scroll-view v-if="refreshable" :id="scrollBodyId" class="mobile-workspace__refresh-body"
      scroll-y enhanced :refresher-enabled="!refreshDisabled" :refresher-triggered="refreshing"
      refresher-default-style="none" refresher-background="transparent" @refresherrefresh="requestRefresh" @scrolltolower="emit('more')">
      <template #refresher>
        <view class="mobile-workspace__refresh-head" :aria-hidden="!refreshing || undefined">
          <MobileLoadingStatus indicator-only label="正在刷新" />
        </view>
      </template>
      <slot />
    </scroll-view>
    <slot v-else />
    <!-- #endif -->
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileGlassWaveLayer v-if="sweep" :key="sweep.sequence" :request="sweep" @done="cancelSweep" />
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <MobilePageReveal v-if="pageGlass" :feed="pageGlass.tabbed" />
    <!-- #endif -->
    <slot name="overlay" />
    <!-- #ifdef H5 -->
    <teleport v-if="notice" :to="noticeSurface || 'body'" :disabled="!noticeSurface">
    <!-- #endif -->
    <MobileGlassToast v-if="notice" v-model="noticeMessage" title="通知"
      :kind="notice.kind" :duration="notice.duration" :sequence="notice.sequence" />
    <!-- #ifdef H5 -->
    </teleport>
    <!-- #endif -->
    <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
    <view v-if="harmonyBackHint" class="mobile-workspace__back-hint" role="status" aria-live="polite">
      <text class="mobile-workspace__back-label">{{ harmonyBackHint }}</text>
    </view>
    <!-- #endif -->
  </view>
</template>

<style lang="scss">
@use '../../../styles/appearance/display-options.scss';
/* #ifndef APP && VUE3-VAPOR */
.mobile-workspace--refreshable {
  display: flex;
  flex-direction: column;
  height: 100vh;
  /* #ifdef H5 */
  height: 100dvh;
  overscroll-behavior-y: contain;
  /* #endif */
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
}
.mobile-workspace__refresh-body {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  width: 100%;
  overscroll-behavior-y: contain;
}
.mobile-workspace__refresh-head {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--mobile-touch-min, 44px);
  --mobile-loading-size: 20px;
  --mobile-loading-gap: 0px;
  pointer-events: none;
}
/* #endif */
/* #ifdef MP-WEIXIN */
@media (prefers-reduced-motion: reduce) {
  .mobile-workspace {
    --mobile-tab-old: 0;
    --mobile-tab-new: 1;
    --mobile-tab-position: none;
  }
}
.mobile-workspace__capsule-cover {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 20;
  height: var(--mobile-capsule-top, 0px);
  background-color: var(--mobile-workspace-canvas, #fff);
  pointer-events: none;
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-workspace__status-cover {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--mobile-safe-top, 0px);
  z-index: 20;
  background-color: var(--mobile-workspace-canvas, #f2f3f6);
  pointer-events: none;
}
.mobile-workspace.mobile-workspace--scroll-body {
  display: flex;
  flex-direction: column;
  height: var(--mobile-window-height, 100%);
  min-height: 0;
  padding-bottom: 0;
}
.mobile-workspace__scroll-body {
  flex: 1;
  min-height: 0;
  width: 100%;
}
/* Reserve the same space exactly once. Floating glass can show the list
   behind the bar until the user scrolls the final row fully into view. */
.mobile-workspace__scroll-body--above-nav {
  margin-bottom: calc(var(--mobile-workbench-nav-space, 76px) + var(--mobile-safe-bottom, 0px));
}
/* #ifdef APP-HARMONY */
.mobile-workspace__nav-space {
  height: calc(var(--mobile-workbench-nav-space, 76px) + var(--mobile-safe-bottom, 0px));
  flex-shrink: 0;
  pointer-events: none;
}
/* #endif */
/* #endif */
/* #ifdef APP-HARMONY && VUE3-VAPOR */
.mobile-workspace__gesture-cover {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: var(--mobile-safe-bottom, 0px);
  z-index: 20;
  background-color: var(--mobile-workspace-canvas, #f2f3f6);
  pointer-events: none;
}
.mobile-workspace__back-hint {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(92px + var(--mobile-safe-bottom, 0px));
  z-index: 30;
  display: flex;
  flex-direction: row;
  justify-content: center;
  pointer-events: none;
}
.mobile-workspace__back-label {
  padding: 10px 18px;
  border-radius: 20px;
  color: #fff;
  background-color: rgba(28, 28, 30, .88);
  font-size: var(--mobile-type-name, 14px);
  line-height: 20px;
  text-align: center;
}
/* #endif */
</style>
