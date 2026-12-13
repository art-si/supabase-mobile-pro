<script setup lang="ts">
import { ref } from 'vue'
import MobileAction from './MobileAction.vue'
import { useAppearancePreference, type AppearanceMode } from '../appearance-preference'

const { mode, selectMode } = useAppearancePreference()
const choices = [
  { id: 'auto', label: '跟随系统' }, { id: 'light', label: '亮色' }, { id: 'dark', label: '暗色' },
] as const
let revision = 0
const trying = ref(false)

async function choose(value: AppearanceMode) {
  const current = ++revision
  trying.value = true
  const ok = await selectMode(value)
  if (current !== revision) return
  trying.value = false
  if (!ok) uni.showToast({ title: '当前外观已切换，未同步。可再点一次重试。', icon: 'none', duration: 2400 })
}
</script>

<template>
  <view class="mobile-appearance-mode" role="group" aria-label="显示模式" :aria-busy="trying ? 'true' : 'false'">
    <text class="mobile-appearance-mode__title">显示模式</text>
    <view class="mobile-appearance-mode__choices">
      <MobileAction v-for="item in choices" :key="item.id" class="mobile-appearance-mode__item"
        :class="mode === item.id ? 'mobile-appearance-mode__item--selected' : ''"
        :aria-pressed="mode === item.id" @click="choose(item.id)">
        <text class="mobile-appearance-mode__label"
          :class="mode === item.id ? 'mobile-appearance-mode__label--selected' : ''">{{ item.label }}</text>
      </MobileAction>
    </view>
  </view>
</template>

<style scoped>
.mobile-appearance-mode { display:flex; flex-direction:column; gap:var(--mobile-space-2,8px); margin-bottom:var(--mobile-space-3,12px); }
.mobile-appearance-mode__title { font-size:var(--mobile-type-action,14px); color:var(--mobile-workspace-ink,var(--tms-text-strong)); font-weight:650; }
.mobile-appearance-mode__choices { display:flex; flex-direction:row; flex-wrap:wrap; padding:var(--mobile-space-1,4px); border-radius:calc(var(--mobile-touch-min,44px) / 2 + var(--mobile-space-1,4px)); background-color:var(--mobile-directory-segment-track,var(--tms-surface)); }
.mobile-appearance-mode__item.mobile-action { display:flex; flex-direction:row; align-items:center; justify-content:center; text-align:center; flex:1 1 68px; min-height:var(--mobile-touch-min,44px); padding:var(--mobile-space-2,8px); margin:0; border-radius:var(--mobile-pill-radius,999px); background-color:transparent; }
.mobile-appearance-mode__item--selected.mobile-action { background-color:var(--mobile-directory-active-fill,var(--tms-primary-soft)); }
.mobile-appearance-mode__label { text-align:center; color:var(--mobile-workspace-muted,var(--tms-text-secondary)); font-size:var(--mobile-type-label,13px); line-height:1.4; }
.mobile-appearance-mode__label--selected { color:var(--mobile-workspace-accent,var(--tms-primary)); font-weight:700; }

/* #ifdef APP && VUE3-VAPOR */
.mobile-appearance-mode__choices {
  margin-top: 8px;
  border-radius: 26px;
  background-color: var(--mobile-directory-surface, var(--mobile-workspace-surface, #fff));
}
.mobile-appearance-mode__item.mobile-action {
  flex: 1; min-width: 0; min-height: 44px; padding: 0 8px;
  box-sizing: border-box; border-radius: 22px;
}
.mobile-appearance-mode__item--selected.mobile-action {
  box-shadow: 0 1px 3px var(--mobile-directory-shadow, transparent);
  background-color: var(--mobile-directory-selection, var(--mobile-directory-subtle, var(--mobile-directory-active-fill, var(--mobile-header-pressed-background, #e4f6ee))));
}
/* #endif */
</style>
