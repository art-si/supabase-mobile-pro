<script setup lang="ts">
import { computed, inject } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { nextTick } from 'vue'
import { onBackPress } from '@dcloudio/uni-app'
import { nativeOverlayHostKey } from '../../../composables/overlays/overlay-identity'
import { departingTabHeader, tabPanelHost, useDepartingHeader } from '../../../composables/layout/native-motion'
import { hybridActionShadow } from '../../../utils/glass/native/native-glass-surface'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
// #ifndef APP && VUE3-VAPOR
import { useWechatGlassPress } from '../../../composables/glass/controls/wechat-glass-press'
import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
// #endif
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
import { tabHeaderMotion } from '../../../composables/layout/native-motion'
// #endif
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })

const props = withDefaults(
  defineProps<{
    title: string
    markSrc?: string
    eyebrow?: string
    subtitle?: string
    showBack?: boolean
    sticky?: boolean
    showMenu?: boolean
    menuId?: string
    menuIcon?: string
    menuLabel?: string
    backFallback?: string
    backLabel?: string
    backAction?: () => void
    confirmBack?: () => Promise<boolean>
    guardSystemBack?: boolean
    capsule?: 'with-meta' | 'always' | 'none'
  }>(),
  {
    showBack: false,
    backLabel: '返回上一页',
    showMenu: false,
    menuIcon: 'menu',
    menuLabel: '打开更多操作',
    capsule: 'with-meta'
  }
)

const emit = defineEmits<{ menu: [] }>()
const glass = useControlGlass()
let slideHost = ''
// #ifdef APP-ANDROID && VUE3-VAPOR
slideHost = inject(tabPanelHost, '')
// #endif
// #ifndef APP && VUE3-VAPOR
const leading = useWechatGlassPress('.top-bar__icon--leading', () => !!props.showBack && glass.value)
const trailing = useWechatGlassPress('.top-bar__icon--trailing', () => !!props.showMenu && glass.value)
// #endif
const systemInsets = inject(systemInsetsKey, useSystemInsets, true)
// #ifdef MP-WEIXIN || APP && VUE3-VAPOR
const tabMotion = inject(tabHeaderMotion, undefined)
// #endif
// #ifdef APP && VUE3-VAPOR
const exitMotion = inject(departingTabHeader, undefined)
const departing = useDepartingHeader(exitMotion, () => props.showBack || props.sticky ? undefined : ({
  title: props.title, mark: props.markSrc, eyebrow: props.eyebrow, subtitle: props.subtitle,
  icon: props.showMenu ? props.menuIcon : undefined
}), true)
const departingStyle = computed(() => ({
  ...headerInsets(), position: 'absolute' as const, left: '0px', top: '0px',
  width: '100%', pointerEvents: 'none' as const, opacity: exitMotion?.value ? 1 : 0,
  ...exitMotion?.value
}))
// Keep the clear rim and resting shadow on the departing icon, without
// registering a second button, focus target or press handler.
const roundIcon = computed(() => glass.value && systemInsets.value['--mobile-glass-track'] !== '#34353b')
const departingIconStyle = computed(() => roundIcon.value ? {
  borderWidth: '0px', borderColor: 'transparent',
  backgroundColor: systemInsets.value['--mobile-workspace-canvas'] || '#f2f3f6',
  boxShadow: hybridActionShadow
} : {})
// #endif
function headerInsets() {
  const styles = systemInsets.value
  // A pinned title must cover the text beneath it even when the workspace
  // makes normal headers transparent to show its background wash.
  // #ifdef H5 || MP-WEIXIN
  if (props.sticky) return { ...styles, backgroundColor: 'var(--mobile-workspace-canvas, var(--mobile-workspace-surface))' }
  // #endif
  // #ifdef APP && VUE3-VAPOR
  if (props.sticky) {
    const backgroundColor = styles['--mobile-workspace-canvas'] || styles['--mobile-workspace-surface'] || '#f2f3f6'
    return { ...styles, backgroundColor }
  }
  // The workspace also provides its opaque root fill. It must not cover
  // the page gradient when the header requests a transparent surface.
  if (styles['--mobile-header-background'] === 'transparent') {
    return { ...styles, backgroundColor: 'transparent' }
  }
  // #endif
  return styles
}
const headerStyle = computed(() => {
  const styles = headerInsets()
  // #ifdef MP-WEIXIN || APP && VUE3-VAPOR
  if (tabMotion) return { ...styles, ...tabMotion.value }
  // #endif
  return styles
})

// #ifdef APP && VUE3-VAPOR
if (props.guardSystemBack) {
  const host = inject(nativeOverlayHostKey, undefined)
  onBackPress((options) => {
    // Leave native sheets and dialogs in charge of their own Back event.
    if (options?.from === 'navigateBack' || host?.stack.hasActive()) return false
    // Let the other Back handlers finish before opening a new confirmation.
    void nextTick(back)
    return true
  })
}
// #endif

async function back() {
  if (props.confirmBack && !(await props.confirmBack())) return
  if (props.backAction) return props.backAction()
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
    return
  }
  uni.reLaunch({ url: props.backFallback || '/pages/home/index' })
}

function menu() {
  emit('menu')
}
</script>

<template>
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view v-if="departing" :id="slideHost ? slideHost + '-old-title' : undefined" :flatten="false" class="top-bar" :style="departingStyle" aria-hidden="true">
    <view class="top-bar__copy">
      <text v-if="departing.eyebrow" class="top-bar__eyebrow">{{ departing.eyebrow }}</text>
      <slot name="departing-title" :title="departing.title">
        <view v-if="departing.mark" class="top-bar__brand">
          <image :src="departing.mark" class="top-bar__brand-mark" mode="aspectFit" alt="" />
          <text class="top-bar__title">{{ departing.title }}</text>
        </view>
        <text v-else class="top-bar__title">{{ departing.title }}</text>
      </slot>
      <text v-if="departing.subtitle" class="top-bar__subtitle">{{ departing.subtitle }}</text>
    </view>
    <view v-if="departing.icon" class="top-bar__icon top-bar__icon--trailing" :style="departingIconStyle">
      <MobileGlassRim v-if="glass" action field :round-icon="roundIcon" />
      <MobileIcon :name="departing.icon" size="var(--mobile-header-icon-size, 38rpx)" tone="accent" />
    </view>
  </view>
  <!-- #endif -->
  <view
    class="top-bar"
    :id="slideHost ? slideHost + '-title' : undefined"
    :flatten="false"
    :style="headerStyle"
    :class="{
      'top-bar--sticky': sticky,
      'top-bar--capsule-row': capsule !== 'none' && !!systemInsets['--mobile-capsule-row-top'],
      'top-bar--with-meta': capsule === 'with-meta' && (eyebrow || subtitle),
      'top-bar--reserve-capsule': capsule === 'always' || (capsule === 'with-meta' && !eyebrow && !subtitle && !!systemInsets['--mobile-capsule-top'])
    }"
  >
    <view class="top-bar__glow" aria-hidden="true" />
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileAction
      v-if="showBack"
      class="mobile-action mobile-action--icon top-bar__icon top-bar__icon--leading"
      variant="icon" glass-material="clear" native-round-icon
      :aria-label="backLabel"
      native-hover-class="top-bar__icon--pressed"
      role="button"
      tabindex="0"
      @click="back"
    >
      <MobileIcon name="back" size="var(--mobile-header-icon-size, 20px)" :color="systemInsets['--mobile-header-back-color'] || ''" />
    </MobileAction>
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <button
      v-if="showBack"
      class="mobile-action mobile-action--icon top-bar__icon top-bar__icon--leading"
      :data-mobile-guard-back="guardSystemBack ? 'true' : undefined"
      :aria-label="backLabel"
      :hover-class="leading.active ? 'none' : 'top-bar__icon--pressed'"
      :style="leading.style"
      @touchstart="leading.start" @touchmove="leading.move" @touchend="leading.end" @touchcancel="leading.cancel"
      role="button"
      tabindex="0"
      @click="back"
      @keydown="preventActionKey"
      @keyup="activateButtonKey"
    >
      <MobileIcon name="back" size="var(--mobile-header-icon-size, 20px)" color="var(--mobile-header-back-color, var(--mobile-header-accessory-color, #fff))" />
    </button>
    <!-- #endif -->
    <view v-else class="top-bar__spacer" />
    <view class="top-bar__copy">
      <text v-if="eyebrow" class="top-bar__eyebrow">{{ eyebrow }}</text>
      <slot name="title">
        <view v-if="markSrc" class="top-bar__brand">
          <image :src="markSrc" class="top-bar__brand-mark" mode="aspectFit" alt="" aria-hidden="true" />
          <text class="top-bar__title" role="heading" aria-level="1">{{ title }}</text>
        </view>
        <text v-else class="top-bar__title" role="heading" aria-level="1">{{ title }}</text>
      </slot>
      <text v-if="subtitle" class="top-bar__subtitle">{{ subtitle }}</text>
    </view>
    <!-- #ifdef APP && VUE3-VAPOR -->
    <MobileAction
      v-if="showMenu"
      :id="menuId"
      class="mobile-action mobile-action--icon top-bar__icon top-bar__icon--trailing"
      variant="icon" glass-material="clear" native-round-icon
      :aria-label="menuLabel"
      native-hover-class="top-bar__icon--pressed"
      role="button"
      tabindex="0"
      @click="menu"
    >
      <MobileIcon :name="menuIcon" size="var(--mobile-header-icon-size, 38rpx)" tone="accent" />
    </MobileAction>
    <!-- #endif -->
    <!-- #ifndef APP && VUE3-VAPOR -->
    <button
      v-if="showMenu"
      :id="menuId"
      class="mobile-action mobile-action--icon top-bar__icon top-bar__icon--trailing"
      :aria-label="menuLabel"
      :hover-class="trailing.active ? 'none' : 'top-bar__icon--pressed'"
      :style="trailing.style"
      @touchstart="trailing.start" @touchmove="trailing.move" @touchend="trailing.end" @touchcancel="trailing.cancel"
      role="button"
      tabindex="0"
      @click="menu"
      @keydown="preventActionKey"
      @keyup="activateButtonKey"
    >
      <MobileIcon :name="menuIcon" size="var(--mobile-header-icon-size, 38rpx)" tone="accent" />
    </button>
    <!-- #endif -->
    <view v-else class="top-bar__spacer" />
  </view>
</template>

<style scoped lang="scss">
.top-bar__brand {
  display:flex; flex-direction:row; align-items:center; min-width:0;
  /* #ifndef APP && VUE3-VAPOR */
  max-width:100%;
  /* #endif */
}
.top-bar__brand-mark { flex-shrink:0; width:var(--mobile-space-6, 24px); height:var(--mobile-space-6, 24px); margin-right:var(--mobile-space-2, 8px); border-radius:var(--mobile-space-1, 4px); }
/* #ifndef APP && VUE3-VAPOR */
.top-bar {
  --top-bar-ease: var(--tms-apple-ease, var(--smis-apple-ease));
  --top-bar-standard-duration: var(--tms-apple-duration-standard, var(--smis-apple-duration-standard));
  position: relative;
  min-height: var(--mobile-header-min-height, 176rpx);
  padding: var(--mobile-header-padding, calc(34rpx + var(--mobile-safe-top, 0px)) 30rpx 28rpx);
  color: var(--mobile-header-foreground, #fff);
  overflow: hidden;
  background: var(--mobile-header-background, var(--tms-hero-gradient, var(--smis-hero-gradient)));
  display: grid;
  grid-template-columns: var(--mobile-header-columns, max(88rpx, 44px) minmax(0, 1fr) max(88rpx, 44px));
  align-items: center;
  gap: var(--mobile-header-gap, 18rpx);
}

/* #ifdef H5 */
/* Focus restoration must not scroll the header into its glass overhang. */
@supports (overflow:clip) {
  .top-bar { overflow:clip; }
}
/* #endif */

/* #ifdef H5 || MP-WEIXIN */
.top-bar.top-bar--sticky {
  position: sticky;
  top: 0;
  z-index: 10;
}
/* #endif */

/* #ifdef MP-WEIXIN */
.top-bar--with-meta,
.top-bar--reserve-capsule {
  min-height: var(--mobile-header-min-height, 250rpx);
}

// Page content scrolls beneath the native status bar and capsule.
.top-bar--with-meta::before,
.top-bar--reserve-capsule::before {
  position: fixed;
  z-index: 3;
  inset: 0 0 auto;
  width: 100%;
  max-width: var(--mobile-workspace-max-width, 560px);
  height: var(--mobile-capsule-top);
  margin-inline: auto;
  background: var(--mobile-workspace-canvas, #f2f3f6);
  content: '';
  pointer-events: none;
}

.top-bar--with-meta {
  padding-top: max(var(--mobile-capsule-top, 0px), var(--mobile-header-capsule-top, calc(110rpx + var(--mobile-safe-top, 0px))));
}

.top-bar--reserve-capsule {
  padding-top: max(var(--mobile-capsule-top, 0px), var(--mobile-header-capsule-top, max(124rpx, calc(68rpx + var(--mobile-safe-top, 0px)))));
}

// Keep a full touch target on the menu centreline. A wrapped title can grow down.
.top-bar.top-bar--capsule-row {
  box-sizing: border-box;
  min-height: 0;
  padding-top: var(--mobile-capsule-row-top);
  padding-right: max(var(--mobile-capsule-end), var(--mobile-safe-right, 0px));
  grid-template-rows: minmax(44px, auto);
}

// Paint the controls above both fixed capsule covers, without raising page content.
.top-bar--capsule-row .top-bar__icon,
.top-bar--capsule-row .top-bar__copy {
  z-index: 21;
}
.top-bar--capsule-row .top-bar__copy { overflow: hidden; }
/* #endif */

.top-bar::after {
  display: var(--mobile-header-decoration, block);
  position: absolute;
  right: -110rpx;
  top: -170rpx;
  width: 390rpx;
  height: 390rpx;
  content: '';
  border: 1rpx solid rgba(255, 255, 255, 0.11);
  border-radius: 50%;
  box-shadow: 0 0 0 58rpx rgba(255, 255, 255, 0.025);
  pointer-events: none;
}

.top-bar__glow {
  display: var(--mobile-header-decoration, block);
  position: absolute;
  left: 48%;
  bottom: -170rpx;
  width: 420rpx;
  height: 260rpx;
  border-radius: 50%;
  background: rgba(var(--tms-primary-rgb, var(--smis-primary-rgb)), 0.2);
  filter: blur(72rpx);
  pointer-events: none;
}

.top-bar__copy {
  position: relative;
  z-index: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: var(--mobile-header-align, center);
}

.top-bar__eyebrow {
  margin-bottom: 4rpx;
  font-size: var(--mobile-type-caption, max(22rpx, 12px));
  font-weight: 600;
  color: var(--mobile-header-meta-color, inherit);
  opacity: var(--mobile-header-meta-opacity, 0.76);
}

.top-bar__title {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: var(--mobile-header-title-wrap, nowrap);
  overflow-wrap: anywhere;
  font-size: var(--mobile-header-title-size, var(--mobile-type-title, 20px));
  letter-spacing: var(--mobile-header-title-spacing, normal);
  font-weight: 700;
  line-height: 1.25;
}

.top-bar__subtitle {
  max-width: 100%;
  margin-top: 5rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: var(--mobile-header-subtitle-wrap, nowrap);
  overflow-wrap: anywhere;
  font-size: var(--mobile-type-caption, max(22rpx, 12px));
  font-weight: 600;
  color: var(--mobile-header-meta-color, inherit);
  opacity: var(--mobile-header-meta-opacity, 0.7);
}

.top-bar__icon,
.top-bar__spacer {
  position: relative;
  z-index: 1;
  width: var(--mobile-header-accessory-size, 88rpx);
  height: var(--mobile-header-accessory-size, 88rpx);
}

.top-bar__spacer {
  width: var(--mobile-header-placeholder, 88rpx);
  min-width: var(--mobile-header-placeholder, 44px);
  height: var(--mobile-header-placeholder, 88rpx);
  min-height: var(--mobile-header-placeholder, 44px);
}

.mobile-action.top-bar__icon {
  color: var(--mobile-header-accessory-color, #fff);
  background: var(--mobile-header-accessory-background, rgba(255, 255, 255, 0.13));
  backdrop-filter: blur(16rpx);
  -webkit-backdrop-filter: blur(16rpx);
  border: 1rpx solid var(--mobile-header-accessory-border, rgba(255, 255, 255, 0.18));
  border-radius: 50%;
  transition:
    background-color var(--top-bar-standard-duration) var(--top-bar-ease),
    border-color var(--top-bar-standard-duration) var(--top-bar-ease);
}

.top-bar__icon--leading { margin-inline-end: var(--mobile-header-accessory-gap, 0px); }
.top-bar__icon--trailing { margin-inline-start: var(--mobile-header-accessory-gap, 0px); }

.top-bar__icon--pressed {
  background: var(--mobile-header-pressed-background, rgba(255, 255, 255, 0.22));
}

.top-bar__icon:focus-visible {
  outline: 4rpx solid var(--mobile-header-accessory-focus, rgba(255, 255, 255, 0.84));
  outline-offset: 3rpx;
}

@media (prefers-reduced-transparency: reduce) {
  .top-bar__icon {
    background: rgba(255, 255, 255, 0.28);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.top-bar {
  display: flex;
  flex-direction: row;
  align-items: center;
  min-height: var(--mobile-header-content-height, 48px);
  padding-top: var(--mobile-header-padding-top, calc(14px + var(--mobile-safe-top, 24px)));
  padding-right: var(--mobile-header-padding-right, 16px);
  padding-bottom: var(--mobile-header-padding-bottom, 10px);
  padding-left: var(--mobile-header-padding-left, 16px);
}
.top-bar__copy { flex: 1; min-width: 0; min-height: var(--mobile-header-content-height, 48px); justify-content: center; }
.top-bar__title { flex-shrink: 1; min-width: 0; font-size: var(--mobile-header-title-size, var(--mobile-type-title, 20px)); font-weight: 700; color: var(--mobile-workspace-ink, #172033); }
.top-bar__eyebrow, .top-bar__subtitle { font-size: var(--mobile-type-caption, 14px); color: var(--mobile-workspace-muted, #566174); }
/* #ifdef APP-HARMONY */
.top-bar__title {
  letter-spacing: var(--mobile-header-title-spacing, 0px);
  line-height: var(--mobile-header-title-height);
}
// The query header has shorter native line boxes. Keep the two lines centred as a unit.
.top-bar__eyebrow { margin-bottom: var(--mobile-header-eyebrow-gap, 0px); }
/* #endif */
.top-bar__icon {
  width: var(--mobile-header-accessory-size, 44px);
  height: var(--mobile-header-accessory-size, 44px);
  border-radius: 999px;
  border: 1px solid var(--mobile-header-accessory-border, transparent);
  box-shadow: var(--mobile-header-elevation, 0 0 0 transparent);
  border-color: var(--mobile-glass-panel-edge, var(--mobile-workspace-line, #d1d1d6));
  align-items: center;
  justify-content: center;
  background-color: var(--mobile-header-accessory-background, var(--mobile-workspace-surface, #fff));
  color: var(--mobile-header-accessory-color, var(--mobile-workspace-accent, #4f46e5));
}
.top-bar__icon--leading { margin-right: var(--mobile-header-accessory-gap, 8px); }
.top-bar__icon--trailing { margin-left: var(--mobile-header-accessory-gap, 8px); }
.top-bar__icon--pressed { background-color: var(--mobile-header-pressed-background, var(--mobile-workspace-surface, #fff)); }
/* #endif */
/* #ifdef MP-WEIXIN || APP */
.top-bar__icon {
  box-shadow: var(--mobile-header-accessory-shadow, 0 0 0 transparent);
}
/* #endif */
</style>
