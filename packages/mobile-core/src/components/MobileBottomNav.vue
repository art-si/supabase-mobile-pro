<script setup lang="ts">
import { useDisplaySettings } from '../display-settings'
import MobileIcon from './MobileIcon.vue'
// #ifdef APP-HARMONY
import MobileGlassRim from './MobileGlassRim.vue'
// #endif
import MobileAssistantMark from './MobileAssistantMark.vue'
import { resetRootBack } from '../root-back'
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
import { usePageCovers } from '../overlay-identity'
const covers = usePageCovers()
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../action-keyboard'
// #endif
import { computed, inject } from 'vue'
// #ifndef MP-WEIXIN
import { useLiquidDock } from '../use-liquid-dock'
// #endif
// #ifdef H5
import { nextTick } from 'vue'
import { rememberGlassTab, revealGlassPage } from '../glass-sweep'
// #endif
// #ifdef APP && VUE3-VAPOR
import { systemInsetsKey, useSystemInsets } from '../system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
// #ifndef MP-WEIXIN
const barStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const baseHeight = railHeight.value + 4
  return { ...glassStyle.value, height: `${baseHeight - (floating.value ? 4 : 9)}px` }
  // #endif
  // #ifdef H5
  if (moving.value && fluid === 'travel') return { transform: dock.railTransform.value }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return {}
  // #endif
})

// #endif
defineOptions({ options: { styleIsolation: 'apply-shared' } })

interface NavItem {
  key: string
  label: string
  icon: string
  /** Optical size cap for square glyphs mixed with wider brand artwork. */
  iconSize?: number
  iconLayers?: readonly string[]
  url?: string
  action?: boolean
  iconOnly?: boolean
  prominent?: boolean
}

const props = defineProps<{ active: string; items: readonly NavItem[]; inPlace?: boolean; liquid?: boolean; assistantColor?: string }>()
const display = useDisplaySettings()
const floating = computed(() => props.liquid && display?.settings.dock !== '固定')
const navIconSize = computed(() => floating.value && props.items.every(item => !item.action && !item.iconOnly) ? 28 : 20)
function itemIconSize(item: NavItem) {
  return item.iconSize ? Math.min(item.iconSize, navIconSize.value) : navIconSize.value
}
const index = computed(() => props.items.findIndex(item => item.key === props.active))
// #ifndef MP-WEIXIN
const fluid = inject<boolean | 'travel'>('mobile-fluid-motion', false)
const moving = computed(() => fluid && floating.value && index.value >= 0)
const railHeight = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  return Math.max(64, 2.5 * Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16') + 24) - 4
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return 60
  // #endif
})
const railWidth = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const vars = nativeInsets.value
  const width = parseFloat(vars['--mobile-window-width'] || '0') || uni.getWindowInfo().windowWidth
  return Math.min(width - 2 * parseFloat(vars['--mobile-rail-inset'] || '12'), parseFloat(vars['--mobile-rail-max-width'] || '480'))
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return 360
  // #endif
})
const dock = useLiquidDock({
  fluid,
  isAction: i => !!props.items[i]?.action,
  covered: () => {
    // #ifdef APP && VUE3-VAPOR
    return covers.value > 0
    // #endif
    // #ifndef APP && VUE3-VAPOR
    return false
    // #endif
  },
  active: () => index.value, key: () => props.active, count: () => props.items.length,
  enabled: () => moving.value, glass: () => display?.settings.glass !== '无',
  width: () => railWidth.value, height: () => railHeight.value,
  select: i => { if (props.items[i]) go(props.items[i], true) }
})
const { style: indicator, preview, optical, refracting } = dock
const traveling = computed(() => fluid === 'travel' && refracting.value)
function navInk(index: number) {
  // #ifdef APP-HARMONY
  return dock.inkStyle(index)
  // #endif
}
// #ifdef APP && VUE3-VAPOR
const glassStyle = computed(() => {
  if (!moving.value) return {}
  const vars = nativeInsets.value
  const fill = vars['--mobile-workspace-surface'] || '#ffffff'
  const level = display?.settings.glass || '标准'
  let alpha = level === '极致' ? 'b8' : 'df'
  // #ifdef APP-HARMONY
  alpha = level === '极致' ? '99' : 'c4'
  // #endif
  return {
    // #ifdef APP-HARMONY
    transform: dock.railTransform.value,
    // #endif
    width: railWidth.value + 'px',
    backgroundColor: level !== '无' && /^#[0-9a-f]{6}$/i.test(fill) ? fill + alpha : fill,
    borderColor: level === '无' ? vars['--mobile-workspace-line'] : vars['--mobile-glass-control-edge'] || 'rgba(255,255,255,.36)'
  }
})
// Vapor's backdrop pass and Android's RenderEffect cannot share a render node.
// Keep the capture below the interactive rail so Teleport can repaint above it.
const frostStyle = computed(() => ({
  // #ifdef APP-HARMONY
  transform: dock.railTransform.value,
  // #endif
  width: railWidth.value + 'px',
  height: railHeight.value + 'px',
  left: ((Number.parseFloat(nativeInsets.value['--mobile-window-width']) || uni.getWindowInfo().windowWidth) - railWidth.value) / 2 + 'px',
  backdropFilter: display?.settings.glass === '极致' ? 'blur(22px)' : 'blur(14px)'
}))
// #endif
// #endif
const emit = defineEmits<{ action: [key: string]; navigate: [key: string] }>()

function isPreview(i: number) {
  // #ifdef H5
  return moving.value && preview.value === i
  // #endif
  return false
}

function go(item: NavItem, gesture = false) {
  // #ifndef MP-WEIXIN
  if (!gesture && dock.suppressClick()) return
  // #endif
  resetRootBack()
  if (item.key === props.active) return
  if (item.action) emit('action', item.key)
  else if (props.inPlace) {
    // #ifdef H5
    const direction = props.items.indexOf(item) - index.value
    // #endif
    emit('navigate', item.key)
    // #ifdef H5
    void nextTick(() => {
      const root = document.getElementById(dock.barId)?.closest<HTMLElement>('.mobile-workspace')
      if (root && props.active === item.key) revealGlassPage(root, direction)
    })
    // #endif
  }
  else if (item.url) {
    // #ifndef MP-WEIXIN
    dock.remember(item.key)
    // #endif
    // #ifdef H5
    if (display && display.settings.glass !== '无') rememberGlassTab(item.url, props.items.indexOf(item) - index.value)
    // #endif
    uni.reLaunch({ url: item.url })
  }
}
</script>

<template>
  <view class="bottom-nav" :class="{ 'bottom-nav--liquid': floating, 'bottom-nav--fixed': !!display && !floating }">
    <!-- #ifdef APP && VUE3-VAPOR -->
    <view v-if="moving && optical" v-show="!covers" class="bottom-nav__frost" :style="frostStyle" aria-hidden="true" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': floating }" role="navigation" aria-label="主导航">
      <view v-if="floating && index >= 0" class="bottom-nav__track" aria-hidden="true">
        <view class="bottom-nav__selection" :style="{width:100/items.length+'%', transform:'translateX('+index*100+'%)'}" />
      </view>
    <!-- #endif -->
    <!-- #ifndef MP-WEIXIN -->
    <view :id="dock.barId" class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': floating, 'bottom-nav__bar--spring': moving, 'bottom-nav__bar--tab-travel': moving && fluid === 'travel' }"
      @touchstart="dock.touchStart" @touchmove="dock.touchMove" @touchend="dock.touchEnd" @touchcancel="dock.cancel" role="navigation" aria-label="主导航" :style="barStyle">
    <!-- #endif -->
      <!-- #ifdef APP && VUE3-VAPOR -->
      <!-- #ifdef APP-HARMONY -->
      <MobileGlassRim v-if="moving && optical" rail />
      <!-- #endif -->
      <view v-if="moving" :id="dock.id" class="bottom-nav__indicator" :class="{ 'bottom-nav__indicator--travel': traveling }" :style="indicator" aria-hidden="true">
        <!-- #ifdef APP-HARMONY -->
        <MobileGlassRim v-if="optical" :rail="!traveling" :traveling="traveling" />
        <!-- #endif -->
      </view>
      <MobileAction
        v-for="(item, i) in items"
        :key="item.key"
        class="mobile-action bottom-nav__item"
        :class="{
          'bottom-nav__item--active': item.key === props.active,
          'bottom-nav__item--liquid': floating,
          'bottom-nav__item--liquid-active': !moving && floating && item.key === props.active,
          'bottom-nav__item--action': item.action,
          'bottom-nav__item--prominent': item.prominent
        }"
        :aria-label="item.label"
        :aria-current="item.key === props.active ? 'page' : undefined"
        :role="item.action ? 'button' : 'link'"
        tabindex="0"
        hover-class="bottom-nav__item--pressed"
        @click="go(item)"
      >
        <view class="bottom-nav__content" :class="{ 'bottom-nav__content--preview': moving && preview === i, 'bottom-nav__content--liquid': floating, 'bottom-nav__content--only': item.iconOnly }"
          :style="navInk(i)"
        >
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly }" aria-hidden="true">
            <view v-if="item.iconLayers?.length" class="bottom-nav__art">
              <image v-for="src in item.iconLayers" :key="src" class="bottom-nav__layer" :src="src" mode="aspectFit" />
            </view>
            <slot v-else name="icon" :item="item" :active="item.key === props.active" :size="itemIconSize(item)">
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="itemIconSize(item)"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
            </slot>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active, 'bottom-nav__label--liquid': floating }">{{ item.label }}</text>
        </view>
      </MobileAction>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <!-- Keep the styled control in this component's WeChat style scope. -->
      <button
        v-for="(item, i) in items"
        :key="item.key"
        class="mobile-action bottom-nav__item"
        :class="{
          'bottom-nav__item--active': item.key === props.active,
          'bottom-nav__item--action': item.action,
          'bottom-nav__item--prominent': item.prominent
        }"
        :aria-label="item.label"
        :aria-current="item.key === props.active ? 'page' : undefined"
        :role="item.action ? 'button' : 'link'"
        tabindex="0"
        hover-class="bottom-nav__item--pressed"
        @click="go(item)"
        @keydown="preventActionKey"
        @keyup="activateButtonKey"
      >
        <view class="bottom-nav__content" :class="{ 'bottom-nav__content--preview': isPreview(i), 'bottom-nav__content--only': item.iconOnly }">
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly }" aria-hidden="true">
            <view v-if="item.iconLayers?.length" class="bottom-nav__art">
              <image v-for="src in item.iconLayers" :key="src" class="bottom-nav__layer" :src="src" mode="aspectFit" />
            </view>
            <template v-else>
              <!-- Render the fallback directly in WXML so the loop keeps its item scope. -->
              <!-- #ifndef MP-WEIXIN -->
              <slot name="icon" :item="item" :active="item.key === props.active" :size="itemIconSize(item)">
              <!-- #endif -->
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="itemIconSize(item)"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
              <!-- #ifndef MP-WEIXIN -->
              </slot>
              <!-- #endif -->
            </template>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active }">{{ item.label }}</text>
        </view>
      </button>
      <!-- #ifdef H5 -->
      <view v-if="moving" :id="dock.id" class="bottom-nav__indicator" :class="{ 'bottom-nav__indicator--clear': !optical, 'bottom-nav__indicator--travel': traveling }" :style="indicator" aria-hidden="true" />
      <!-- #endif -->
      <!-- #endif -->
    <!-- #ifndef MP-WEIXIN -->
    </view>
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    </view>
    <!-- #endif -->
  </view>
</template>

<style scoped lang="scss">
@use '../styles/spacing';
@use '../styles/workbench-material' as material;

.bottom-nav__art { position: relative; width: 24px; height: 24px; }
.bottom-nav__layer { position: absolute; top: 0; left: 0; width: 24px; height: 24px; }

/* #ifndef APP */
.bottom-nav {
  --bottom-nav-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  --bottom-nav-tint: var(--tms-primary-soft, var(--smis-primary-soft));
  --bottom-nav-line: var(--mobile-workspace-line, var(--tms-line-subtle, var(--smis-line-subtle)));

  position: fixed;
  inset: auto 0 0;
  z-index: 20;
  width: 100%;
  max-width: var(--mobile-workspace-max-width, 560px);
  /* #ifdef H5 */
  width: auto;
  inset-inline-end: var(--mobile-overlay-scroll-gap, 0px);
  /* #endif */
  height: var(--mobile-nav-height, calc(64px + var(--mobile-safe-bottom, 0px)));
  margin-inline: auto;
  padding: 4px max(8px, var(--mobile-safe-right, 0px)) calc(4px + var(--mobile-safe-bottom, 0px))
    max(8px, var(--mobile-safe-left, 0px));
  box-sizing: border-box;
  overflow: hidden;
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  border-top: 1px solid var(--bottom-nav-line);
}

.bottom-nav__bar {
  display: flex;
  width: 100%;
  height: 100%;
  background: transparent;
}

.bottom-nav__item {
  flex: 1 1 0;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  min-width: 0;
  min-height: 44px;
  color: var(--mobile-workspace-muted, #566174);
  font-weight: 600;
  line-height: 1.12;
}

/* #ifdef H5 */
/* At narrow widths, give longer labels a share of the shorter labels' spare
   space before wrapping. Keep text scaling and the whole button hit area. */
@media (max-width: 360px) {
  .bottom-nav__item {
    flex: 1 1 auto;
    min-width: 44px;
    padding-inline: 4px;
    box-sizing: border-box;
  }
}
/* #endif */

.bottom-nav__item--pressed,
.bottom-nav__item:active {
  background: var(--bottom-nav-tint);
  opacity: 1;
}

.bottom-nav__item--active {
  color: var(--bottom-nav-accent);
  font-weight: 700;
}

.bottom-nav__content {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding-top: 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
}

.bottom-nav__icon-box {
  flex: none;
  width: 40px;
  height: 28px;
  border-radius: 14px;
}

.bottom-nav__label {
  flex: none;
  max-width: 100%;
  font-size: var(--mobile-type-nav, max(11px, .75rem));
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}

.bottom-nav__item--prominent:not(.bottom-nav__item--active) .bottom-nav__icon-box {
  box-shadow: inset 0 0 0 1px var(--bottom-nav-line);
}

.bottom-nav__item--action .bottom-nav__icon-box--action {
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--bottom-nav-accent);
}

.bottom-nav__item:focus-visible {
  outline: 2px solid var(--bottom-nav-accent);
  outline-offset: -2px;
}

@media (hover: hover) {
  .bottom-nav__item:not(.bottom-nav__item--active):not(:active):hover {
    background: rgba(var(--tms-primary-rgb, var(--smis-primary-rgb)), 0.05);
  }
}

/* #endif */

/* #ifdef MP-WEIXIN || APP */
.bottom-nav__bar--liquid {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-rail-max-width, #{spacing.$rail-width});
  align-items: center;
  border: 1px solid var(--mobile-workspace-line, #d5d9e0);
  border-radius: spacing.$pill;
  @include material.floating-surface(0 2px 6px rgba(0,0,0,.07), var(--mobile-workspace-surface, #fff));
}
/* #endif */
/* #ifdef MP-WEIXIN */
.bottom-nav.bottom-nav--liquid {
  height: calc(#{spacing.$navigation-height} + var(--mobile-safe-bottom, 0px));
  padding: 4px var(--mobile-rail-inset, 8px) calc(8px + var(--mobile-safe-bottom, 0px));
  background: transparent;
  border: 0;
  overflow: visible;
  pointer-events: none;
}
.bottom-nav__bar.bottom-nav__bar--liquid {
  position: relative;
  margin: 0 auto;
  padding: spacing.$control-inset;
  pointer-events: auto;
}
.bottom-nav__bar--liquid .bottom-nav__item { border-radius: spacing.$pill; }
.bottom-nav__track { position:absolute; inset:spacing.$control-inset; pointer-events:none; }
.bottom-nav__selection {
  height:100%; border-radius:spacing.$pill;
  background:var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface));
  box-shadow:0 1px 4px rgba(0,0,0,.08);
}
@media (prefers-reduced-motion:no-preference) {
  .bottom-nav__selection { transition:transform 320ms cubic-bezier(.2,.8,.2,1); }
}
.bottom-nav__bar--liquid .bottom-nav__content { padding: 0; justify-content: center; }
.bottom-nav__bar--liquid .bottom-nav__label { margin-top: 0; }
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 4px 8px;
  padding-bottom: calc(4px + var(--mobile-safe-bottom, 0px));
  background-color: var(--mobile-workspace-surface, #fff);
  border-top: 1px solid var(--mobile-workspace-line, #d5d9e0);
}
.bottom-nav__bar { display: flex; flex-direction: row; position: relative; }
.bottom-nav__indicator {
  position: absolute;
  top: 4px;
  left: 4px;
  border-radius: 32px;
  background-color: var(--mobile-directory-active-fill, #e1eeec);
  border: 1px solid rgba(255,255,255,.32);
  /* #ifdef APP-HARMONY */
  background-color: var(--mobile-glass-indicator, var(--mobile-directory-active-fill, #e1eeec));
  border-color: var(--mobile-glass-control-edge, transparent);
  box-shadow: 0 1px 5px rgba(18,42,40,.09);
  /* #endif */
  pointer-events: none;
}
.bottom-nav__item { flex: 1; height: 100%; min-height: 44px; border-radius: 12px; align-items: center; }
.bottom-nav__content { box-sizing: border-box; width: 100%; height: 100%; padding-top: 5px; align-items: center; justify-content: flex-start; }
.bottom-nav__icon-box { width: 40px; height: 28px; border-radius: 14px; align-items: center; justify-content: center; }
.bottom-nav__label { margin-top: 3px; font-size: var(--mobile-type-nav, 12px); line-height: 1.12; font-weight: 600; color: var(--mobile-workspace-muted, #566174); }
.bottom-nav__label--active { font-weight: 700; color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__icon-box--action { background-color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__item--pressed { opacity: .75; }
.bottom-nav--liquid {
  align-items: center; background-color: transparent; border-top: 0;
  padding-left: var(--mobile-rail-inset, 8px);
  padding-right: var(--mobile-rail-inset, 8px);
  padding-bottom: calc(8px + var(--mobile-safe-bottom, 0px));
}
.bottom-nav__bar--liquid {
  padding: 0 spacing.$control-inset;
  box-shadow: var(--mobile-rail-elevation, 0 2px 6px rgba(0,0,0,.07));
  /* #ifdef APP-HARMONY */
  box-shadow: var(--mobile-glass-card-elevation, 0 2px 6px rgba(0,0,0,.07));
  /* #endif */
}
.bottom-nav__item--liquid { height: calc(100% - 8px); border-radius: spacing.$pill; }
// Balance the icon's top inset against the label's smaller baseline inset.
.bottom-nav__content--liquid { padding: 0 0 2px; justify-content: center; }
.bottom-nav__label--liquid { margin-top: 0; }
.bottom-nav__item--liquid-active {
  box-shadow: 0 0 3px var(--mobile-directory-shadow, rgba(28,28,30,.13));
  background-color: var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface, #eef5f2));
}
/* #endif */
/* The baseline adjustment for labelled items would shift a standalone icon. */
.bottom-nav__content--only { padding: 0; justify-content: center; }
.bottom-nav__icon-box--only { width: 44px; height: 44px; border-radius: 22px; }
/* #ifdef H5 */
.bottom-nav__bar.bottom-nav__bar--spring {
  position: relative;
  touch-action: pan-y;
  user-select: none;
  overflow: visible;
  gap: 0;
  padding: 4px !important;
  &::before { display: none !important; }
  .bottom-nav__item { flex: 1 1 0; background: transparent !important; box-shadow: none !important; }
}
.bottom-nav__bar.bottom-nav__bar--tab-travel {
  // The reference's 62px track leaves the magnified label clear of the bevel.
  box-sizing: border-box; height: max(62px, calc(2rem + 30px));
  padding: 4px 7px !important; align-self: center;
}
.bottom-nav__bar--tab-travel .bottom-nav__content { justify-content:center; padding:1px 0 0; gap:1px; }
/* The centered icon-only action leaves the adjacent short-label slots at
   their compact icon size. Keep their ink inside the clear part of the
   magnifying lens, in both the real DOM and the foreground snapshot. */
.bottom-nav__bar--tab-travel:has(.bottom-nav__content--only) .bottom-nav__label {
  position: relative;
  top: -.25em;
}
.bottom-nav__indicator {
  position: absolute;
  pointer-events: none;
  z-index: 4;
  top: 4px;
  left: 4px;
  border-radius: 999px;
  // GlassTabBar has a neutral resting pill; only the active ink carries the brand.
  background: rgb(0 0 0 / 7.5%);
  box-shadow: none;
  will-change: transform;
}
.mobile-appearance-dark .bottom-nav__indicator { background: rgb(0 0 0 / 34%); }
.bottom-nav__indicator--clear { box-shadow: none; }
.bottom-nav__indicator--travel {
  background-image: linear-gradient(155deg, rgba(255,255,255,.36), transparent 36%, transparent 69%, rgba(255,255,255,.2));
  box-shadow: inset 0 0 0 1px var(--glass-light, rgba(255,255,255,.75)),
    inset 1px 2px 3px rgba(255,255,255,.45), inset -1px -2px 3px var(--glass-shade, rgba(0,0,0,.12)),
    0 3px 8px var(--glass-shade, rgba(0,0,0,.12));
}
@media (prefers-reduced-motion: no-preference) {
  // Only the optical layer magnifies the ink. The DOM hit target and its label stay still.
  .bottom-nav__bar:not([data-glass-host='dock']) .bottom-nav__content--preview { transform: scale(1.06); }
}
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.bottom-nav__indicator--travel {
  background-color: rgba(255,255,255,.14);
  border-color: var(--mobile-glass-control-reflection, rgba(255,255,255,.64));
  box-shadow: 0 2px 5px rgba(0,0,0,.12);
}
.bottom-nav__frost {
  position: absolute;
  top: 4px;
  border-radius: 999px;
  overflow: hidden;
  pointer-events: none;
}
.bottom-nav__content--preview { transform: scale(1.06); }
/* #endif */
</style>
