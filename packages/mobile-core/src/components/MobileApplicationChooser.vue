<script setup lang="ts">
import { computed } from 'vue'
import { mobileDestination, type DirectoryApplication } from '../application-directory'
import MobileAction from './MobileAction.vue'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileEmptyState from './MobileEmptyState.vue'
import MobileInlineLabel from './MobileInlineLabel.vue'
import MobileIcon from './MobileIcon.vue'

defineOptions({options:{virtualHost:true,styleIsolation:'apply-shared'}})
const shown = defineModel<boolean>({ required: true })
const props = defineProps<{
  apps: DirectoryApplication[]
  active: string
  onReturn?: () => void
}>()
const emit = defineEmits<{ switch: [code:string] }>()
const rows = computed(() => props.apps.filter(row => row.visible && (row.code === props.active || !!mobileDestination(row))))
function select(code?:string) {
  shown.value = false
  if (!code) props.onReturn?.()
  else if (code !== props.active) emit('switch', code)
}
</script>

<template>
  <MobileBottomSheet v-model="shown" title="选择业务平台" close-label="关闭平台选择" root-portal>
    <view class="mobile-action-menu application-choices">
      <MobileAction v-if="onReturn" class="mobile-action-menu__row" aria-label="返回工作台" @click="select()">
        <MobileInlineLabel icon="back" label="返回工作台" icon-size="20px" />
      </MobileAction>
      <MobileAction v-for="item in rows" :key="item.code" block wrap class="application-choice"
        :class="{ 'application-choice--current': active === item.code }" :aria-label="item.name"
        :aria-pressed="active === item.code" @click="select(item.code)">
        <image v-if="item.iconUrl" class="application-choice__mark" :src="item.iconUrl" mode="aspectFit" aria-hidden="true" />
        <view v-else class="application-choice__mark application-choice__default"><MobileIcon name="work" tone="accent" size="20px" /></view>
        <view class="application-choice__labels">
          <text class="application-choice__title">{{ item.name }}</text>
          <text v-if="item.description" class="application-choice__note">{{ item.description }}</text>
        </view>
        <MobileIcon :name="active === item.code ? 'check' : 'chevron'" :tone="active === item.code ? 'accent' : 'muted'" size="16px" />
      </MobileAction>
      <MobileEmptyState v-if="!rows.length" icon="lock" title="暂无其他可用应用" />
    </view>
  </MobileBottomSheet>
</template>

<style scoped>
.application-choices {padding:var(--mobile-space-2) var(--mobile-space-4) var(--mobile-space-4);}
.application-choice.mobile-action {display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:var(--mobile-space-3);padding:var(--mobile-space-3);border-radius:var(--mobile-control-radius);text-align:left;height:auto;min-height:56px;background:transparent;color:var(--mobile-workspace-ink);}
.application-choice--current.mobile-action,.application-choice.mobile-action:active {background:var(--mobile-workspace-accent-soft,var(--mobile-workspace-surface));color:var(--mobile-workspace-accent);}
.application-choice__mark {width:36px;height:36px;border-radius:10px;flex:none;}
.application-choice__default {display:flex;align-items:center;justify-content:center;background:var(--mobile-workspace-canvas);}
.application-choice__labels {display:flex;flex:1;min-width:0;flex-direction:column;overflow-wrap:anywhere;}
.application-choice__title {font-size:var(--mobile-type-name);line-height:1.4;font-weight:var(--mobile-font-bold);}
.application-choice__note {margin-top:2px;font-size:var(--mobile-type-caption);line-height:1.45;font-weight:400;color:var(--mobile-workspace-muted);}
</style>
