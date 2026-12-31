<script setup lang="ts">
import { computed, ref } from 'vue'
import { createThemeStore, createUsePageTheme } from '@mobile-core/theme'
import { useAppearancePreference } from '@mobile-core/appearance-preference'
import { showMobileNotice } from '@mobile-core/mobile-notice'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileAppearanceSettings from '@mobile-core/components/MobileAppearanceSettings.vue'
import MobileCalendarDate from '@mobile-core/components/MobileCalendarDate.vue'
import MobileConfirmDialog from '@mobile-core/components/MobileConfirmDialog.vue'
import MobileIcon from '@mobile-core/components/MobileIcon.vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'

const usePageTheme = createUsePageTheme(createThemeStore('mobile-pro.preview.theme'), 'appearance')
const { theme, themeName } = usePageTheme()
const { selectMode } = useAppearancePreference()
const date = ref(Date.now())
const choosing = ref(false)
const resetting = ref(false)
const day = computed(() => new Date(date.value).toLocaleDateString('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
}))

async function restoreDefaults() {
  date.value = Date.now()
  const saved = theme.selectPreset('indigo')
  if (!await selectMode('auto') || !saved) {
    showMobileNotice({ title: '已恢复默认外观，本机暂未保存', kind: 'warning' })
  }
}
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'appearance-host', themeName]" scroll-body-id="preview-body">
    <view class="preview">
      <view class="masthead">
        <view class="mark" aria-hidden="true">
          <MobileIcon name="mobile" size="30px" tone="on-accent" />
        </view>
        <view class="identity">
          <text class="brand" lang="en">Supabase Mobile Pro</text>
          <text class="title" role="heading" aria-level="1">移动组件体验</text>
        </view>
      </view>
      <view class="panel">
        <MobileAppearanceSettings :model-value="theme.preset" :persist-preset="theme.selectPreset" show-mode />
      </view>
      <view class="panel">
        <text class="label">日期选择</text>
        <text class="date" aria-live="polite">{{ day }}</text>
        <MobileAction id="choose-date" block tone="primary" :aria-expanded="choosing" @click="choosing = true">
          选择日期
        </MobileAction>
      </view>
      <MobileAction variant="link" @click="resetting = true">恢复默认设置</MobileAction>
      <view class="links">
        <a class="mobile-action mobile-action--link" href="https://gitee.com/art-si/supabase-mobile-pro">Gitee</a>
        <a class="mobile-action mobile-action--link" href="https://github.com/art-si/supabase-mobile-pro">GitHub</a>
      </view>
    </view>
    <template #overlay>
      <MobileCalendarDate v-model="date" v-model:visible="choosing" title="选择日期" trigger-id="choose-date" />
      <MobileConfirmDialog v-model="resetting" title="恢复默认设置？" confirm-text="恢复" :destructive="false"
        message="显示模式将跟随系统，主题色恢复为经典靛蓝，日期回到今天。" @confirm="restoreDefaults" />
    </template>
  </MobileWorkspace>
</template>

<style scoped>
/* This single-page preview has no page transitions. Skip uni-app's remote transition shadow. */
:global(body::after) { animation-name: none; }
.preview {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  gap: var(--mobile-space-4);
  width: min(100%, 490px);
  margin: 0 auto;
  padding: calc(var(--mobile-safe-top, 0px) + var(--mobile-space-6)) var(--mobile-workspace-inset)
    calc(var(--mobile-safe-bottom, 0px) + var(--mobile-space-4));
  color: var(--mobile-workspace-ink);
}
.masthead, .links { display: flex; align-items: center; gap: var(--mobile-space-3); }
.masthead { padding: var(--mobile-space-2) var(--mobile-space-1); }
.mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 17px;
  background-color: var(--mobile-workspace-accent);
  background-image: linear-gradient(145deg, #ffffff30, transparent 60%);
  box-shadow: inset 0 1px 1px #ffffff52, 0 4px 10px #12122f16;
}
.identity, .panel { display: flex; flex-direction: column; min-width: 0; }
.brand, .label { font-size: var(--mobile-type-action); font-weight: 600; }
.brand { color: var(--mobile-workspace-accent); }
.title { font-size: var(--mobile-type-display); font-weight: var(--mobile-font-bold); }
.panel {
  gap: var(--mobile-space-3);
  padding: var(--mobile-space-4);
  border: 1px solid var(--mobile-workspace-line);
  border-radius: var(--mobile-directory-panel-radius);
  background-color: var(--mobile-workspace-surface);
}
.date { font-size: var(--mobile-type-title, 18px); font-weight: 600; }
.label, .links { color: var(--mobile-workspace-muted); }
.links { justify-content: center; font-size: var(--mobile-type-label); }
.links a { min-height: var(--mobile-touch-min, 44px); padding: 0 10px; color: var(--mobile-workspace-accent); }
.links a:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.links a:active { text-decoration: underline; }
</style>
