<script setup lang="ts">
import { ref } from 'vue'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileLoadingStatus from '@mobile-core/components/MobileLoadingStatus.vue'
import MobileAppearanceMode from '@mobile-core/components/MobileAppearanceMode.vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'

const refreshed = ref(false)
function showExample() {
  refreshed.value = !refreshed.value
}
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'appearance-host', 'appearance-indigo']" scroll-body-id="home-body" protect-weixin-capsule>
    <view class="starter-content">
      <text role="heading" aria-level="1" class="starter-heading">移动端起步模板</text>
      <text class="starter-copy">此页面只演示公共布局和控件，不连接任何业务服务。</text>
      <MobileAppearanceMode />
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
  padding: calc(var(--mobile-safe-top, 0px) + var(--mobile-space-6)) var(--mobile-workspace-inset) calc(var(--mobile-safe-bottom, 0px) + var(--mobile-space-6));
  /* #ifdef MP-WEIXIN */
  padding-top: var(--mobile-capsule-top, 48px);
  /* #endif */
}
.starter-heading {
  font-size: var(--mobile-type-display);
  font-weight: var(--mobile-font-bold);
  color: var(--mobile-workspace-ink);
}
.starter-copy {
  font-size: var(--mobile-type-action);
  line-height: 1.5;
  color: var(--mobile-workspace-muted);
}
</style>
