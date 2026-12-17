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
const account = ref('')
const sheet = ref(false)
const dialog = ref(false)
const message = ref('')
const brand = { name: '移动端工作台', badge: '预览', title: '欢迎登录', description: '本地控件预览' }
// No authentication provider, persistent username or business data.
async function offline() { throw new Error('offline') }
function explain() { return '当前为离线预览，请检查输入后重试' }
const rows = Array.from({ length: 21 }, (_, i) => ({
  id: i + 1,
  name: i === 0 ? '上海市浦东新区张江高科技园区科苑路东侧综合服务中心二楼业务受理窗口'
    : i === 1 ? 'QA-20261215-ABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890123456789' : '业务记录 ' + (i + 1)
}))
const visibleRows = computed(() => rows.filter(row => row.name.includes(query.value.trim())))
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
        account-placeholder="请输入测试账号" remember-key="preview-only" forgot-password-text="仅供预览"
        :authenticate="offline" :explain-error="explain" />
    </view>
    <view v-else class="preview-content">
      <MobileTopBar :title="active === 'records' ? '业务记录' : '控件预览'" show-menu @menu="sheet = true" />
      <view class="preview-body">
        <MobileSearch v-model="query" name="preview-search" label="搜索记录" placeholder="搜索记录" action-label="" liquid live />
        <template v-if="active === 'controls'">
          <view class="preview-block">
            <MobileSegmented v-model="state" label="按钮状态" :options="states" single-row />
          </view>
          <view class="preview-block"><MobileField v-model="account" field="name" label="姓名" placeholder="请输入姓名" /></view>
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
          <text v-if="visibleRows.length === 0" class="preview-text">没有匹配的记录</text>
          <view v-for="row in visibleRows" :key="row.id" class="mobile-row mobile-row--static">
            <text class="mobile-row__label preview-text">{{ row.name }}</text>
          </view>
        </view>
      </view>
    </view>
    <template #overlay>
      <MobileBottomNav v-if="active !== 'login'" :items="pages" :active="active" in-place liquid @navigate="navigate" />
      <MobileBottomSheet v-model="sheet" title="记录详情" close-label="关闭详情">
        <view class="preview-sheet"><text class="preview-text">{{ rows[0].name }}</text></view>
      </MobileBottomSheet>
      <MobileConfirmDialog v-model="dialog" title="确认保留这条记录？" :destructive="false"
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
