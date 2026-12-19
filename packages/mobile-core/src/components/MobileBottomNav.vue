<script setup lang="ts">
import MobileIcon from './MobileIcon.vue'
import MobileAssistantMark from './MobileAssistantMark.vue'
import { resetRootBack } from '../root-back'
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../action-keyboard'
// #endif
import { computed } from 'vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../system-insets'
const nativeInsets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
const barStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const baseHeight = Math.max(64, 2.5 * Number.parseFloat(nativeInsets.value['--mobile-type-input'] || '16') + 24)
  return { height: `${baseHeight - (props.liquid ? 4 : 9)}px` }
  // #endif
  // #ifndef APP && VUE3-VAPOR
  return {}
  // #endif
})

defineOptions({ options: { styleIsolation: 'apply-shared' } })

interface NavItem {
  key: string
  label: string
  icon: string
  url?: string
  action?: boolean
  iconOnly?: boolean
  prominent?: boolean
}

const props = defineProps<{ active: string; items: readonly NavItem[]; inPlace?: boolean; liquid?: boolean; assistantColor?: string }>()
const emit = defineEmits<{ action: [key: string]; navigate: [key: string] }>()

function go(item: NavItem) {
  resetRootBack()
  if (item.key === props.active) return
  if (item.action) emit('action', item.key)
  else if (props.inPlace) emit('navigate', item.key)
  else if (item.url) uni.reLaunch({ url: item.url })
}
</script>

<template>
  <view class="bottom-nav" :class="{ 'bottom-nav--liquid': liquid }">
    <view class="bottom-nav__bar" :class="{ 'bottom-nav__bar--liquid': liquid }" role="navigation" aria-label="主导航" :style="barStyle">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <MobileAction
        v-for="item in items"
        :key="item.key"
        class="mobile-action bottom-nav__item"
        :class="{
          'bottom-nav__item--active': item.key === props.active,
          'bottom-nav__item--liquid': liquid,
          'bottom-nav__item--liquid-active': liquid && item.key === props.active,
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
        <view class="bottom-nav__content" :class="{ 'bottom-nav__content--liquid': liquid, 'bottom-nav__content--only': item.iconOnly }">
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly }" aria-hidden="true">
            <slot name="icon" :item="item" :active="item.key === props.active">
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="20"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
            </slot>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active, 'bottom-nav__label--liquid': liquid }">{{ item.label }}</text>
        </view>
      </MobileAction>
      <!-- #endif -->
      <!-- #ifndef APP && VUE3-VAPOR -->
      <!-- Keep the styled control in this component's WeChat style scope. -->
      <button
        v-for="item in items"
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
        <view class="bottom-nav__content" :class="{ 'bottom-nav__content--only': item.iconOnly }">
          <view class="mobile-icon-box bottom-nav__icon-box" :class="{ 'bottom-nav__icon-box--action': item.action && !item.iconOnly, 'bottom-nav__icon-box--only': item.iconOnly }" aria-hidden="true">
            <slot name="icon" :item="item" :active="item.key === props.active">
              <MobileAssistantMark v-if="item.icon === 'assistant'" :color="assistantColor" />
              <MobileIcon v-else :name="item.icon" :size="20"
                :tone="item.action ? 'on-accent' : item.key === props.active ? 'accent' : 'muted'" />
            </slot>
          </view>
          <text v-if="!item.iconOnly" class="bottom-nav__label" :class="{ 'bottom-nav__label--active': item.key === props.active }">{{ item.label }}</text>
        </view>
      </button>
      <!-- #endif -->
    </view>
  </view>
</template>

<style scoped lang="scss">
@use '../styles/spacing';
@use '../styles/workbench-material' as material;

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
  max-width: spacing.$rail-width;
  align-items: center;
  border: 1px solid var(--mobile-workspace-line, #d5d9e0);
  border-radius: spacing.$pill;
  @include material.floating-surface(0 2px 6px rgba(0,0,0,.07), var(--mobile-workspace-surface, #fff));
}
/* #endif */
/* #ifdef MP-WEIXIN */
.bottom-nav.bottom-nav--liquid {
  height: calc(#{spacing.$navigation-height} + var(--mobile-safe-bottom, 0px));
  padding: 4px 8px calc(8px + var(--mobile-safe-bottom, 0px));
  background: transparent;
  border: 0;
  overflow: visible;
  pointer-events: none;
}
.bottom-nav__bar.bottom-nav__bar--liquid {
  margin: 0 auto;
  padding: spacing.$control-inset;
  pointer-events: auto;
}
.bottom-nav__bar--liquid .bottom-nav__item { border-radius: spacing.$pill; }
.bottom-nav__bar--liquid .bottom-nav__item--active { background: var(--mobile-directory-active-fill, var(--mobile-workspace-accent-surface)); }
.bottom-nav__bar--liquid .bottom-nav__content { padding: 0; justify-content: center; }
.bottom-nav__bar--liquid .bottom-nav__label { margin-top: 0; }
/* #endif */

/* #ifdef APP && VUE3-VAPOR */
.bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 4px 8px;
  padding-bottom: calc(4px + var(--mobile-safe-bottom, 0px));
  background-color: var(--mobile-workspace-surface, #fff);
  border-top: 1px solid var(--mobile-workspace-line, #d5d9e0);
}
.bottom-nav__bar { display: flex; flex-direction: row; }
.bottom-nav__item { flex: 1; height: 100%; min-height: 44px; border-radius: 12px; align-items: center; }
.bottom-nav__content { box-sizing: border-box; width: 100%; height: 100%; padding-top: 5px; align-items: center; justify-content: flex-start; }
.bottom-nav__icon-box { width: 40px; height: 28px; border-radius: 14px; align-items: center; justify-content: center; }
.bottom-nav__label { margin-top: 3px; font-size: var(--mobile-type-nav, 12px); line-height: 1.12; font-weight: 600; color: var(--mobile-workspace-muted, #566174); }
.bottom-nav__label--active { font-weight: 700; color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__icon-box--action { background-color: var(--mobile-workspace-accent, #4f46e5); }
.bottom-nav__item--pressed { opacity: .75; }
.bottom-nav--liquid {
  align-items: center; background-color: transparent; border-top: 0;
  padding-bottom: calc(8px + var(--mobile-safe-bottom, 0px));
}
.bottom-nav__bar--liquid {
  padding: 0 spacing.$control-inset;
  box-shadow: var(--mobile-rail-elevation, 0 2px 6px rgba(0,0,0,.07));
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
</style>
