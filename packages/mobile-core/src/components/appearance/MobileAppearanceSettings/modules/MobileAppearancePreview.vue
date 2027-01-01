<template>
  <view class="preview" aria-hidden="true">
    <view class="phone">
      <view class="bar">
        <view class="title" />
        <view class="dot" />
      </view>
      <view :key="display?.settings.motion" class="chart" :class="display?.settings.motion === '滑动' ? 'chart--slide' : 'chart--fade'">
        <view class="number" />
        <view class="columns">
          <view v-for="(height, index) in heights" :key="index" class="column"
            :class="{ peak: height === 32 }" :style="{ height: height + 'px' }" />
        </view>
      </view>
      <view class="rows">
        <view v-for="index in 2" :key="index" class="row">
          <view class="dot" />
          <view class="line" />
          <view class="switch" :class="{ enabled: index === 1, 'switch--content-box': contentBox }"><view class="knob" /></view>
        </view>
      </view>
      <view class="dock" :class="{ 'dock--fixed': display?.settings.dock === '固定', 'dock--content-box': contentBox && display?.settings.dock !== '固定' }">
        <view class="selected"><view class="dot" /></view>
        <view class="dot muted" />
        <view class="dot muted" />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { useDisplaySettings } from '../../../../stores/appearance/display-settings'
const display = useDisplaySettings()
const contentBox = !inject('mobile-reading-border-box', false)
const heights = [10, 20, 14, 24, 18, 32, 26, 17, 22]
</script>

<style scoped lang="scss">
.preview {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 0;
  background-color: var(--mobile-workspace-surface);
  border-radius: var(--mobile-group-radius, 24px);
}
.phone {
  display: flex;
  flex-direction: column;
  width: 144px;
  box-sizing: border-box;
  padding: 12px 9px 9px;
  border-radius: 24px;
  background-color: var(--mobile-workspace-canvas);
}
.bar, .row, .columns, .switch, .dock, .selected {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.bar { margin: 4px 6px 10px; }
.title, .number, .line { height: 6px; width: 48px; border-radius: 4px; background-color: var(--mobile-workspace-ink); }
.number { width: 32px; height: 8px; }
.line { width: 42px; height: 4px; margin-right: 16px; opacity: .32; }
.dot { width: 9px; height: 9px; border-radius: 5px; background-color: var(--mobile-workspace-accent); }
.chart, .rows, .dock { border-radius: 14px; background-color: var(--mobile-workspace-surface); }
.chart { padding: 10px; }
.columns { margin-top: 6px; align-items: flex-end; }
.column { width: 8px; border-radius: 3px; opacity: .4; background-color: var(--mobile-workspace-accent); }
.peak { opacity: 1; }
.rows { margin-top: 6px; padding: 3px 10px; }
.row { height: 24px; }
.switch { width: 20px; height: 12px; padding: 2px; border-radius: 8px; background-color: var(--mobile-workspace-line); }
.knob { width: 8px; height: 8px; border-radius: 4px; background-color: #fff; }
.enabled { justify-content: flex-end; background-color: var(--mobile-workspace-accent); }
.dock { align-self: center; margin-top: 12px; width: 96px; padding: 3px 12px 3px 3px; }
.selected { width: 32px; height: 20px; justify-content: center; border-radius: 10px; background-color: var(--mobile-workspace-accent-surface); }
.muted { background-color: var(--mobile-workspace-muted); }
/* #ifdef APP && VUE3-VAPOR */
/* H5 workbenches add padding outside the declared size. Reading layouts
   already use border-box, matching Vapor without compensation. */
.switch--content-box { width: 24px; height: 16px; }
.dock--content-box { width: 111px; }
/* #endif */
.dock--fixed { width: 100%; border-radius: 6px; }
 /* #ifdef H5 */
@media (prefers-reduced-motion: no-preference) {
  .chart--slide { animation: preview-slide 260ms ease-out; }
  .chart--fade { animation: preview-fade 220ms ease-out; }
  .dock { transition: width 220ms ease, border-radius 220ms ease; }
  .phone, .dot, .column, .enabled { transition: background-color 220ms ease; }
}
@keyframes preview-slide { from { transform: translateX(14px); opacity: .4; } }
@keyframes preview-fade { from { opacity: 0; } }
/* #endif */
</style>
