<script setup lang="ts">
import { showMobileNotice } from '../../../composables/overlays/mobile-notice'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { computed, ref } from 'vue'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileAppearanceChoices from '../MobileAppearanceChoices/index.vue'
// #ifdef APP-HARMONY
import { activateActionKey, preventActionKey } from '../../../utils/forms/action-keyboard'
// #endif
import { parseAppearanceMode, useAppearancePreference } from '../../../composables/appearance/appearance-preference'

// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
// #endif
import { useNativeGlassTabs } from '../../../composables/glass/controls/native-glass-tabs'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
const props = defineProps<{ grouped?: boolean }>()
const { mode, selectMode, isDark } = useAppearancePreference()
const choices = [
  { id: 'auto', label: '跟随系统' }, { id: 'light', label: '亮色' }, { id: 'dark', label: '暗色' },
] as const
let revision = 0
const trying = ref(false)

async function choose(id: string) {
  const value = parseAppearanceMode(id)
  if (!value) return
  const current = ++revision
  trying.value = true
  const ok = await selectMode(value)
  if (current !== revision) return
  trying.value = false
  if (!ok) showMobileNotice({ title: '当前外观已切换，未同步。可再点一次重试。', icon: 'none', duration: 2400 })
}
const glass = useControlGlass()
// #ifdef APP-HARMONY
const activeInk = computed(() => isDark.value ? '#ffffff' : '#171717')
const mutedInk = computed(() => isDark.value ? '#b7b7bc' : '#66666b')
// #endif
const tabs = useNativeGlassTabs(
  () => !props.grouped && glass.value, () => choices.findIndex(item => item.id === mode.value),
  () => choices.length, () => false, index => choose(choices[index].id),
  index => ({label:choices[index].label, size:13, sizeToken:'--mobile-type-label'}),
)
</script>

<template>
  <MobileAppearanceChoices v-if="grouped" class="mobile-appearance-mode" kind="mode" label="显示模式"
    :choices="choices" :model-value="mode" :aria-busy="trying ? 'true' : 'false'" @select="choose" />
  <view v-else class="mobile-appearance-mode mobile-appearance-mode--compact" role="group" aria-label="显示模式" :aria-busy="trying ? 'true' : 'false'">
    <text class="mobile-appearance-mode__title">显示模式</text>
    <view class="mobile-appearance-mode__choices" :id="tabs.id" :style="tabs.trackStyle" @touchstart="tabs.down" @touchmove="tabs.move" @touchend="tabs.end" @touchcancel="tabs.cancel">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <canvas v-if="tabs.enabled" :id="tabs.canvasId" type="2d" class="mobile-tabs__lens" aria-hidden="true" :style="tabs.style" />
      <view v-if="tabs.liveStyle" :style="tabs.liveStyle" aria-hidden="true"><MobileGlassRim traveling :style="tabs.edgeStyle" /></view>
      <!-- #endif -->
      <!-- #ifdef APP-HARMONY -->
      <view v-if="glass && !tabs.moving" class="mode-rail" aria-hidden="true">
        <view class="mode-highlight" :style="{backgroundColor:isDark?'#404040':'#ffffff',transform:'translateX('+(mode==='auto'?0:mode==='light'?100:200)+'%)'}" />
      </view>
      <!-- Keep native text nodes stable while both preference and palette change. -->
      <view :id="tabs.itemId(0)"
        class="mobile-action mobile-appearance-mode__item" :class="{'mobile-appearance-mode__item--selected':mode === choices[0].id}"
        :style="glass ? {backgroundColor:'transparent',boxShadow:'none'} : {}" role="button" tabindex="0" :aria-label="choices[0].label"
        :aria-pressed="mode === choices[0].id" @click="tabs.tap(0)"
        @keydown="preventActionKey" @keyup="activateActionKey($event, () => tabs.tap(0))">
        <text :id="tabs.labelId(0)" class="mobile-appearance-mode__label"
          :style="{color:mode === choices[0].id ? activeInk : mutedInk,fontWeight:'600'}">{{ choices[0].label }}</text>
      </view>
      <view :id="tabs.itemId(1)"
        class="mobile-action mobile-appearance-mode__item" :class="{'mobile-appearance-mode__item--selected':mode === choices[1].id}"
        :style="glass ? {backgroundColor:'transparent',boxShadow:'none'} : {}" role="button" tabindex="0" :aria-label="choices[1].label"
        :aria-pressed="mode === choices[1].id" @click="tabs.tap(1)"
        @keydown="preventActionKey" @keyup="activateActionKey($event, () => tabs.tap(1))">
        <text :id="tabs.labelId(1)" class="mobile-appearance-mode__label"
          :style="{color:mode === choices[1].id ? activeInk : mutedInk,fontWeight:'600'}">{{ choices[1].label }}</text>
      </view>
      <view :id="tabs.itemId(2)"
        class="mobile-action mobile-appearance-mode__item" :class="{'mobile-appearance-mode__item--selected':mode === choices[2].id}"
        :style="glass ? {backgroundColor:'transparent',boxShadow:'none'} : {}" role="button" tabindex="0" :aria-label="choices[2].label"
        :aria-pressed="mode === choices[2].id" @click="tabs.tap(2)"
        @keydown="preventActionKey" @keyup="activateActionKey($event, () => tabs.tap(2))">
        <text :id="tabs.labelId(2)" class="mobile-appearance-mode__label"
          :style="{color:mode === choices[2].id ? activeInk : mutedInk,fontWeight:'600'}">{{ choices[2].label }}</text>
      </view>
      <!-- #endif -->
      <!-- #ifndef APP-HARMONY -->
      <MobileAction v-for="(item, index) in choices" :id="tabs.itemId(index)" :style="tabs.itemStyle(mode === item.id)" :key="item.id" class="mobile-appearance-mode__item"
        :class="mode === item.id ? 'mobile-appearance-mode__item--selected' : ''"
        :aria-pressed="mode === item.id" @click="tabs.tap(index)">
        <text :id="tabs.labelId(index)" :style="tabs.textStyle(mode === item.id,index)" class="mobile-appearance-mode__label"
          :class="mode === item.id ? 'mobile-appearance-mode__label--selected' : ''">{{ item.label }}</text>
      </MobileAction>
      <!-- #endif -->
    </view>
  </view>
</template>

<style scoped>
/* #ifdef APP-HARMONY */
.mode-rail { position:absolute; left:4px; right:4px; top:4px; bottom:4px; pointer-events:none; }
.mode-highlight {
  width:33.3333%; height:100%; border-radius:22px; pointer-events:none;
}
/* #endif */
.mobile-appearance-mode--compact { display:flex; flex-direction:column; gap:var(--mobile-space-2,8px); margin-bottom:var(--mobile-space-3,12px); }
.mobile-appearance-mode__title { font-size:var(--mobile-type-action,14px); color:var(--mobile-workspace-ink,var(--tms-text-strong)); font-weight:650; }
.mobile-appearance-mode__choices {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  padding: var(--mobile-space-1, 4px);
  border-radius: var(--mobile-pill-radius, 999px);
  background-color: var(--mobile-directory-segment-track, var(--tms-surface));
}
.mobile-appearance-mode__item.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; text-align:center; flex:1 1 68px; min-height:var(--mobile-touch-min,44px); padding:var(--mobile-space-2,8px); margin:0; border-radius:var(--mobile-pill-radius,999px); background-color:transparent; }
.mobile-appearance-mode__item--selected.mobile-action { background-color:var(--mobile-directory-active-fill,var(--tms-primary-soft)); }
.mobile-appearance-mode__label { text-align:center; color:var(--mobile-workspace-muted,var(--tms-text-secondary)); font-size:var(--mobile-type-label,13px); line-height:1.4; }
.mobile-appearance-mode__label--selected { color:var(--mobile-workspace-accent,var(--tms-primary)); font-weight:700; }

/* #ifdef APP && VUE3-VAPOR */
.mobile-appearance-mode__choices {
  margin-top: 8px;
  border-radius: 26px;
  background-color: var(--mobile-directory-segment-track, var(--mobile-workspace-surface, #ffffff));
}
.mobile-appearance-mode__item.mobile-action {
  flex: 1; min-width: 0; min-height: 44px; padding: 0 8px;
  box-sizing: border-box; border-radius: 22px;
}
.mobile-appearance-mode__item--selected.mobile-action {
  box-shadow: 0 1px 3px var(--mobile-directory-shadow, transparent);
  background-color: var(--mobile-directory-active-fill, var(--tms-primary-soft, #e4f6ee));
}
/* #endif */
/* #ifdef APP-HARMONY */
/* Keep the expanded lower cap inside the component clipping bounds. */
.mobile-appearance-mode--compact { overflow:visible; padding-bottom:12px; margin-bottom:0; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-tabs__lens { position:absolute; left:-16px; pointer-events:none; }
/* #endif */
</style>
