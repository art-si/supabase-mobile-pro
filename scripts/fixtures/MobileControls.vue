<script setup lang="ts">
import { computed, ref } from 'vue'
import MobileWorkspace from '@mobile-core/components/MobileWorkspace.vue'
import MobileAction from '@mobile-core/components/MobileAction.vue'
import MobileAppearanceMode from '@mobile-core/components/MobileAppearanceMode.vue'
import MobileBottomNav from '@mobile-core/components/MobileBottomNav.vue'
import MobileBottomSheet from '@mobile-core/components/MobileBottomSheet.vue'
import MobileConfirmDialog from '@mobile-core/components/MobileConfirmDialog.vue'
import MobileField from '@mobile-core/components/MobileField.vue'
import MobileLogin from '@mobile-core/components/MobileLogin.vue'
import MobileSearch from '@mobile-core/components/MobileSearch.vue'
import MobileSegmented from '@mobile-core/components/MobileSegmented.vue'
import MobileTopBar from '@mobile-core/components/MobileTopBar.vue'

const pages = [
  { key: 'controls', label: '控件', icon: 'home' },
  { key: 'login', label: '登录', icon: 'shield' },
  { key: 'records', label: '列表', icon: 'settings' }
]
const states = [
  { value: 'ready', label: '正常' }, { value: 'loading', label: '加载中' }, { value: 'disabled', label: '禁用' }
]
const active = ref('controls')
const state = ref('ready')
const query = ref('')
const input = ref('')
const sheet = ref(false)
const dialog = ref(false)
const message = ref('')
const brand = { name: '移动端工作台', badge: '预览', title: '欢迎登录', description: '本地控件预览' }
// No authentication provider, persistent username or business data.
async function offline() { throw new Error('offline') }
function explain() { return '当前为离线预览，请检查输入后重试' }
const controls = [
  'MobileWorkspace', 'MobileAction', 'MobileAppearanceMode',
  'MobileBottomNav', 'MobileBottomSheet', 'MobileConfirmDialog',
  'MobileField', 'MobileLogin', 'MobileSearch',
  'MobileSegmented', 'MobileTopBar',
]
const visibleControls = computed(() => {
  const term = query.value.trim().toLowerCase()
  return controls.filter(name => name.toLowerCase().includes(term))
})
function navigate(key: string) {
  active.value = key
  query.value = ''
  message.value = ''
}
async function backToControls() {
  navigate('controls')
  // All preview states share one route.
  return false
}
</script>

<template>
  <MobileWorkspace :container-class="['mobile-page', 'appearance-host', 'appearance-indigo']"
    scroll-body-id="preview-body" protect-weixin-capsule>
    <template #header>
      <MobileTopBar v-if="active === 'login'" title="登录预览" show-back capsule="always" :confirm-back="backToControls" />
    </template>
    <view v-if="active === 'login'" class="preview-login">
      <MobileLogin theme-name="indigo" :brand="brand" presentation="workbench" account-label="账号"
        account-placeholder="请勿输入真实账号或密码" remember-key="preview-only" forgot-password-text="仅供预览"
        :authenticate="offline" :explain-error="explain" />
    </view>
    <view v-else class="preview-content">
      <MobileTopBar :title="active === 'records' ? '组件列表' : '控件预览'" show-menu @menu="sheet = true" />
      <view class="preview-body">
        <MobileSearch v-model="query" name="preview-search" label="搜索组件" placeholder="搜索组件" action-label="" liquid live />
        <template v-if="active === 'controls'">
          <view class="preview-block">
            <MobileSegmented v-model="state" label="按钮状态" :options="states" single-row />
          </view>
          <view class="preview-block"><MobileField v-model="input" field="text" label="文本" placeholder="请输入内容" /></view>
          <view class="preview-block"><MobileAppearanceMode style="margin-bottom: 0" /></view>
          <view class="preview-block">
            <MobileAction variant="auth" tone="primary" block :loading="state === 'loading'"
              :disabled="state === 'disabled'" @click="sheet = true">查看详情</MobileAction>
          </view>
          <view class="preview-block">
            <MobileAction variant="auth" block @click="dialog = true">确认操作</MobileAction>
          </view>
          <text v-if="message" class="preview-text" role="status">{{ message }}</text>
        </template>
        <view v-else class="preview-block mobile-group">
          <text v-if="visibleControls.length === 0" class="preview-text">没有匹配的组件</text>
          <view v-for="name in visibleControls" :key="name" class="mobile-row mobile-row--static">
            <text class="mobile-row__label preview-text">@mobile-core/components/{{ name }}.vue</text>
          </view>
        </view>
      </view>
    </view>
    <template #overlay>
      <MobileBottomNav v-if="active !== 'login'" :items="pages" :active="active" in-place liquid @navigate="navigate" />
      <MobileBottomSheet v-model="sheet" title="输入内容" close-label="关闭详情">
        <view class="preview-sheet"><text class="preview-text">{{ input.trim() || '未输入内容' }}</text></view>
      </MobileBottomSheet>
      <MobileConfirmDialog v-model="dialog" title="确认当前操作？" :destructive="false"
        @confirm="message = '已确认'" @cancel="message = '已取消'" />
    </template>
  </MobileWorkspace>
</template>

<style scoped>
.preview-content { display: flex; flex-direction: column; width: 100%; }
.preview-body { padding: 8px 16px calc(112px + var(--mobile-safe-bottom, 0px)); }
.preview-login { padding-bottom: var(--mobile-safe-bottom, 0px); }
.preview-sheet { padding: 12px 16px 16px; }
.preview-block { margin-top: 16px; }
.preview-text { min-width: 0; font-size: var(--mobile-type-body, 16px); color: var(--mobile-workspace-ink, #172033); word-break: break-all; }
</style>
