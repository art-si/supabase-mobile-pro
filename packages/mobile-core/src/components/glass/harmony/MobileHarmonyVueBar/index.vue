<script setup lang="ts">
import MobileGlassRim from '../../surfaces/MobileGlassRim/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
import { useNativeGlassTabs } from '../../../../composables/glass/controls/native-glass-tabs'

const props = defineProps<{ preview?: boolean }>()
const active = defineModel<string>({ required:true })
const glass = useControlGlass()
const items = props.preview ? [
  { label:'预览', icon:'home' }, { label:'设置', icon:'sliders2' },
  { label:'操作', icon:'document' }, { label:'反馈', icon:'message' },
] : [
  { label:'首页', icon:'home' }, { label:'发现', icon:'nav' },
  { label:'减小', icon:'heart' }, { label:'我的', icon:'user' },
]
// This is inline navigation: share the segmented control's touch and spring
// model, without changing the app's route, bottom dock or system back state.
const tabs = useNativeGlassTabs(
  () => glass.value, () => items.findIndex(item => item.label === active.value),
  () => items.length, () => false, i => { active.value = items[i].label },
  i => ({ ...items[i], size:11, sizeToken:'--mobile-type-caption' }), false
)
</script>

<template>
  <view :id="tabs.id" class="bar" :style="tabs.trackStyle" role="tablist" :aria-label="preview ? 'Vue 组件' : '主导航'"
    @touchstart="tabs.down" @touchmove="tabs.move" @touchend="tabs.end" @touchcancel="tabs.cancel">
    <MobileGlassRim v-if="glass" rail />
    <view v-if="tabs.liveStyle" :style="tabs.liveStyle" aria-hidden="true">
      <MobileGlassRim traveling :style="tabs.edgeStyle" />
    </view>
    <view v-for="(item,i) in items" :id="tabs.itemId(i)" :key="item.label" role="tab" :aria-selected="active === item.label"
      :aria-label="item.label" class="item" :class="{ 'item--active':active === item.label && !glass }"
      :style="tabs.itemStyle(active === item.label)" @click="tabs.tap(i)">
      <MobileIcon :name="item.icon" :size="preview ? '20px' : '22px'" :tone="active === item.label ? 'accent' : 'muted'" />
      <text :id="tabs.labelId(i)" class="caption" :class="{ 'caption--active':active === item.label }">{{ item.label }}</text>
    </view>
  </view>
</template>

<style scoped>
.bar { position:relative; width:100%; padding:5px; border-radius:32px; flex-direction:row; background-color:var(--mobile-workspace-surface); box-shadow:0 5px 14px rgba(0,0,0,.09); }
.item { flex:1; min-width:44px; min-height:50px; justify-content:center; align-items:center; border-radius:25px; }
.item--active { background-color:var(--mobile-workspace-accent-surface); }
.caption { font-size:11px; font-weight:600; line-height:15px; margin-top:2px; color:var(--mobile-workspace-muted); }
.caption--active { color:var(--mobile-workspace-accent); }
</style>
