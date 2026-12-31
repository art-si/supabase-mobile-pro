<script setup lang="ts">
import { inject, ref } from 'vue'
import { createThemeStore } from '@mobile-core/theme'
import { brandAsset } from '@mobile-core/static-asset'
import { parseApplicationDirectory } from '@mobile-core/application-directory'
import { workspaceBackAction } from '@mobile-core/application-navigation'
import { useTabPanels } from '@mobile-core/native-motion'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileLoadingStatus from '@mobile-core/components/MobileLoadingStatus.vue'
import MobileAppearanceSettings from '@mobile-core/components/MobileAppearanceSettings.vue'
import MobileBottomNav from '@mobile-core/components/MobileBottomNav.vue'
import MobileRootMenu from '@mobile-core/components/MobileRootMenu.vue'
import MobileTopBar from '@mobile-core/components/MobileTopBar.vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'

const theme = createThemeStore(inject('mobile-display-storage', 'mobile-starter.display.v1') + '.preset')()
const tabs = [
  { key: 'appearance', label: '外观', icon: 'settings' },
  { key: 'controls', label: '组件', icon: 'work' }
]
const active = ref('appearance')
const menuOpen = ref(false)
const returnAction = workspaceBackAction()
const mark = brandAsset('app-mark.png')
const appName = uni.getAppBaseInfo?.().appName || '移动端起步模板'
const apps = parseApplicationDirectory([
  { code: 'starter', name: appName, shortName: appName, available: true, visible: true }
]).map(app => ({ ...app, iconUrl: mark }))
function showAppearance() { active.value = 'appearance' }
const panels = useTabPanels(() => active.value, tabs.map(item => item.key), { header: true })
const refreshed = ref(false)
function showExample() {
  refreshed.value = !refreshed.value
}
</script>

<template>
  <MobileWorkspace :workbench-preset="theme.preset" :container-class="['mobile-page', 'appearance-host', 'appearance-' + theme.preset]" scroll-body-id="home-body" reserve-bottom-nav protect-weixin-capsule>
    <template #header>
      <MobileTopBar capsule="always" :title="active === 'appearance' ? '外观设置' : '组件示例'" :mark-src="active === 'appearance' ? mark : undefined"
        show-menu menu-icon="menu" menu-id="root-menu-starter" :menu-label="returnAction ? '工作台操作' : '切换业务平台'"
        @menu="menuOpen = true" />
    </template>
    <view class="mobile-tab-body" role="main" style="position: relative">
      <view v-if="panels.appearance.visible" :style="panels.appearance.style" :aria-hidden="panels.appearance.leaving" class="starter-content">
        <MobileAppearanceSettings show-mode show-preview :show-hint="false" :model-value="theme.preset" :persist-preset="theme.selectPreset" />
      </view>
      <view v-if="panels.controls.visible" :style="panels.controls.style" :aria-hidden="panels.controls.leaving" class="starter-content">
        <text class="starter-copy">此页面只演示公共布局和控件，不连接任何业务服务。</text>
        <MobileAction tone="primary" :aria-pressed="refreshed" @click="showExample">
          {{ refreshed ? '隐藏加载示例' : '显示加载示例' }}
        </MobileAction>
        <MobileLoadingStatus v-if="refreshed" label="正在加载示例" block />
      </view>
    </view>
    <template #overlay>
      <MobileBottomNav :items="tabs" :active="active" in-place liquid @navigate="active = $event" />
      <MobileRootMenu v-model="menuOpen" active="starter" :apps="apps" :on-return="returnAction" :on-appearance="showAppearance" />
    </template>
  </MobileWorkspace>
</template>

<style scoped>
.appearance-host :deep(.top-bar__brand-mark) { background-color: #fff; }
.starter-content {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-workspace-max-width);
  gap: var(--mobile-space-4);
  padding: var(--mobile-space-3) var(--mobile-workspace-inset) calc(var(--mobile-safe-bottom, 0px) + var(--mobile-space-6));
  /* #ifndef APP && VUE3-VAPOR */
  padding-bottom: calc(var(--mobile-safe-bottom, 0px) + 100px);
  /* #endif */
}
.starter-copy {
  font-size: var(--mobile-type-action);
  line-height: 1.5;
  color: var(--mobile-workspace-muted);
}
</style>
