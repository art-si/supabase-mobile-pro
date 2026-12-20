<script setup lang="ts">
import { useDisplaySettings } from '../display-settings'
import MobileAccountIdentity from './MobileAccountIdentity.vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import MobileLoadError from './MobileLoadError.vue'
import MobileSectionHeading from './MobileSectionHeading.vue'
import MobileSkeleton from './MobileSkeleton.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const display = useDisplaySettings()
defineProps<{
  name: string
  detail?: string
  avatarUrl?: string
  initials?: boolean
  loading?: boolean
  error?: string
  appearanceLabel?: string
  themeName: string
  themeColor: string
  canOpenProfile?: boolean
  canManageLogins?: boolean
  canSignOut?: boolean
  signOutLabel?: string
}>()
const emit = defineEmits<{ retry: []; profile: []; appearance: []; 'login-methods': []; 'sign-out': [] }>()
</script>

<template>
  <view class="mobile-account-overview">
    <view v-if="loading" class="mobile-group mobile-account-overview__identity-loading">
      <MobileSkeleton label="正在读取个人资料" row="avatar" />
    </view>
    <MobileAction v-else-if="canOpenProfile" class="mobile-account-overview__identity mobile-business-account__summary" block wrap aria-label="查看个人资料"
      @click="emit('profile')">
      <MobileAccountIdentity :name="name" :detail="detail" :avatar-url="avatarUrl" :initials="initials">
        <template #action>
          <MobileIcon class="mobile-account-overview__chevron" name="chevron" size="16px" tone="muted" aria-hidden="true" />
        </template>
      </MobileAccountIdentity>
    </MobileAction>
    <view v-else class="mobile-account-overview__identity mobile-business-account__summary">
      <MobileAccountIdentity :name="name" :detail="detail" :avatar-url="avatarUrl" :initials="initials">
        <template #details><slot name="identity-details" /></template>
      </MobileAccountIdentity>
    </view>

    <MobileLoadError v-if="error" class="mobile-account-overview__error" inline title="未能读取个人资料" :message="error" @retry="emit('retry')" />

    <slot name="services" />

    <view class="mobile-account-overview__section mobile-group-section">
      <MobileSectionHeading title="设置与账号" />
      <view class="mobile-group">
        <MobileAction class="mobile-row mobile-business-account__row"
          @click="emit('appearance')">
          <view class="mobile-row__icon" aria-hidden="true"><MobileIcon name="settings" size="17px" tone="accent" /></view>
          <view class="mobile-row__body"><text class="mobile-row__label">{{ appearanceLabel || "主题配色" }}</text></view>
          <view class="mobile-account-overview__theme mobile-row__trailing">
            <view class="mobile-account-overview__swatch" :style="{ backgroundColor: display?.settings.color || themeColor }" aria-hidden="true" />
            <text class="mobile-row__detail">{{ display?.settings.color ? '自定义' : themeName }}</text>
          </view>
          <MobileIcon class="mobile-row__chevron" name="chevron" size="14px" tone="muted" aria-hidden="true" />
        </MobileAction>
        <MobileAction v-if="canManageLogins" class="mobile-row mobile-business-account__row" @click="emit('login-methods')">
          <!-- #ifdef APP && VUE3-VAPOR -->
          <view class="mobile-row__divider" aria-hidden="true" />
          <!-- #endif -->
          <view class="mobile-row__icon" aria-hidden="true"><MobileIcon name="shield" size="17px" tone="accent" /></view>
          <view class="mobile-row__body"><text class="mobile-row__label">登录方式</text></view>
          <MobileIcon class="mobile-row__chevron" name="chevron" size="14px" tone="muted" aria-hidden="true" />
        </MobileAction>
        <slot name="settings" />
      </view>
    </view>

    <view v-if="canSignOut" class="mobile-account-overview__logout mobile-group mobile-settings-danger-row">
      <MobileAction class="mobile-row mobile-row--danger" tone="danger" @click="emit('sign-out')">
        <text class="mobile-row__label mobile-account-overview__signout-label">{{ signOutLabel || "退出登录" }}</text>
      </MobileAction>
    </view>
  </view>
</template>

<style>
.mobile-account-overview { display:flex; flex-direction:column; min-width:0; width:100%; }
.mobile-account-overview__identity.mobile-action {
  display:flex; flex-direction:column; align-items:stretch; justify-content:flex-start;
  min-width:0; margin:0; padding:0; border:0; border-radius:var(--mobile-workspace-card-radius); background:transparent;
  text-align:start; white-space:normal;
}
.mobile-account-overview__identity.mobile-action:focus-visible {
  outline:2px solid var(--mobile-workspace-focus);
  outline-offset:2px;
}
.mobile-account-overview__chevron { flex:none; }
.mobile-account-overview__section { margin-top:var(--mobile-business-account-stack); margin-bottom:0; }
.mobile-account-overview__error { margin-top:var(--mobile-space-3); }
.mobile-account-overview__logout { margin-top:var(--mobile-space-4); }
/* #ifdef APP && VUE3-VAPOR */
.mobile-account-overview__signout-label { color:var(--tms-red-strong, #b42318); }
/* #endif */
.mobile-account-overview__theme { display:flex; flex-direction:row; align-items:center; justify-content:flex-end; min-width:0; }
.mobile-account-overview__swatch { width:var(--mobile-space-2); height:var(--mobile-space-2); flex:none; border-radius:var(--mobile-pill-radius, 999px); margin-right:var(--mobile-space-2); }
/* #ifdef H5 */
.mobile-account-overview__identity .mobile-account-identity__name,
.mobile-account-overview__identity .mobile-account-identity__detail {
  overflow:hidden; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow-wrap:anywhere;
}
/* #endif */
</style>
