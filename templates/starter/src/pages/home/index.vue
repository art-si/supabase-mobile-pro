<script setup lang="ts">
import { inject, ref } from 'vue'
import { createThemeStore } from '@mobile-core/theme'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileLoadingStatus from '@mobile-core/components/MobileLoadingStatus.vue'
import MobileAppearanceSettings from '@mobile-core/components/MobileAppearanceSettings.vue'
import MobileTopBar from '@mobile-core/components/MobileTopBar.vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'

const theme = createThemeStore(inject('mobile-display-storage', 'mobile-starter.display.v1') + '.preset')()
const refreshed = ref(false)
function showExample() {
  refreshed.value = !refreshed.value
}
</script>

<template>
  <MobileWorkspace :workbench-preset="theme.preset" :container-class="['mobile-page', 'appearance-host', 'appearance-' + theme.preset]" scroll-body-id="home-body" protect-weixin-capsule>
    <template #header>
      <MobileTopBar title="移动端起步模板" />
    </template>
    <view class="starter-content">
      <text class="starter-copy">此页面只演示公共布局和控件，不连接任何业务服务。</text>
      <MobileAppearanceSettings show-mode show-preview :show-hint="false" :model-value="theme.preset" :persist-preset="theme.selectPreset" />
      <MobileAction tone="primary" :aria-pressed="refreshed" @click="showExample">
        {{ refreshed ? '隐藏加载示例' : '显示加载示例' }}
      </MobileAction>
      <MobileLoadingStatus v-if="refreshed" label="正在加载示例" block />
    </view>
  </MobileWorkspace>
</template>

<style scoped>
.starter-content {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-workspace-max-width);
  gap: var(--mobile-space-4);
  padding: var(--mobile-space-3) var(--mobile-workspace-inset) calc(var(--mobile-safe-bottom, 0px) + var(--mobile-space-6));
}
.starter-copy {
  font-size: var(--mobile-type-action);
  line-height: 1.5;
  color: var(--mobile-workspace-muted);
}
</style>
