<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
withDefaults(defineProps<{
  title: string
  description: string
  busy?: boolean
  error?: string
  acceptLabel?: string
  declineLabel?: string
  privacyLabel?: string
  termsLabel?: string
}>(), { acceptLabel: '同意并继续', declineLabel: '暂不使用', privacyLabel: '隐私说明', termsLabel: '用户协议' })
defineEmits<{ agree: []; decline: []; privacy: []; terms: []; retry: [] }>()
</script>

<template>
  <view class="mobile-privacy">
    <view class="mobile-privacy__panel">
      <text class="mobile-privacy__title" role="heading" aria-level="2">{{ title }}</text>
      <text class="mobile-privacy__description">{{ description }}</text>
      <view class="mobile-privacy__links">
        <MobileAction class="mobile-privacy__link" variant="link" @click="$emit('privacy')"><text class="mobile-privacy__link-label">{{ privacyLabel }}</text></MobileAction>
        <MobileAction class="mobile-privacy__link" variant="link" @click="$emit('terms')"><text class="mobile-privacy__link-label">{{ termsLabel }}</text></MobileAction>
      </view>
      <text v-if="error" class="mobile-privacy__error" role="alert">{{ error }}</text>
      <text v-if="busy" class="mobile-privacy__status" role="status">正在读取隐私状态…</text>
      <MobileAction v-if="error" class="mobile-privacy__retry" variant="link" @click="$emit('retry')"><text class="mobile-privacy__link-label">重新检查</text></MobileAction>
      <!-- The actual native button updates the SDK; the host then verifies its state. -->
      <!-- #ifdef APP -->
      <button class="mobile-action mobile-privacy__agree" :class="{ 'mobile-privacy__agree--disabled': busy || !!error }" open-type="agreePrivacyAuthorization" :disabled="(busy || !!error) || undefined" :aria-disabled="(busy || !!error) || undefined" :aria-busy="busy || undefined" hover-class="mobile-action--pressed" @click="$emit('agree')">{{ acceptLabel }}</button>
      <!-- #endif -->
      <!-- #ifndef APP -->
      <MobileAction class="mobile-privacy__agree" tone="primary" block :class="{ 'mobile-privacy__agree--disabled': busy || !!error }" :disabled="busy || !!error" :aria-busy="busy || undefined" @click="$emit('agree')">{{ acceptLabel }}</MobileAction>
      <!-- #endif -->
      <MobileAction class="mobile-privacy__decline" variant="link" block @click="$emit('decline')"><text class="mobile-privacy__decline-label">{{ declineLabel }}</text></MobileAction>
    </view>
  </view>
</template>

<style scoped>
.mobile-privacy { display: flex; flex-direction: column; align-items: center; width: 100%; min-width: 0; padding: 24px 16px; box-sizing: border-box; }
.mobile-privacy__panel { display: flex; flex-direction: column; width: 100%; min-width: 0; max-width: 384px; padding: 24px 20px; box-sizing: border-box; border-radius: 18px; background: var(--mobile-workspace-surface, var(--tms-surface, #ffffff)); }
.mobile-privacy__title { color: var(--mobile-workspace-ink, var(--tms-text-strong, #182d27)); font-size: var(--mobile-type-title, 20px); font-weight: 700; line-height: 1.4; }
.mobile-privacy__description { margin-top: 12px; color: var(--mobile-workspace-ink, var(--tms-text, #182d27)); font-size: var(--mobile-type-body, 16px); line-height: 1.65; }
.mobile-privacy__links { display: flex; flex-direction: row; flex-wrap: wrap; }
/* #ifdef APP && VUE3-VAPOR */
/* Vapor expands gap into unsupported row-gap and column-gap. */
.mobile-privacy__links { margin-right: -8px; }
.mobile-privacy__link { margin-top: 8px; margin-right: 8px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-privacy__links { margin-top: 8px; gap: 8px; }
/* #endif */
.mobile-privacy__link-label { color: var(--mobile-workspace-accent, var(--tms-primary, #0f6b5b)); font-size: var(--mobile-type-action, 15px); line-height: 1.5; }
.mobile-privacy__error { margin-top: 12px; color: var(--tms-red-strong, #b42331); font-size: var(--mobile-type-body, 16px); line-height: 1.55; }
.mobile-privacy__status { margin-top: 12px; color: var(--mobile-workspace-muted, var(--tms-muted, #53665f)); font-size: var(--mobile-type-label, 13px); line-height: 1.5; }
.mobile-privacy__retry, .mobile-privacy__decline { --mobile-action-link-height: 48px; }
.mobile-privacy__retry { min-height: 48px; margin-top: 8px; align-self: flex-start; }
.mobile-privacy__agree { width: 100%; min-height: 48px; margin-top: 20px; border: 0; border-radius: 12px; padding: 12px 16px; background: var(--mobile-workspace-accent, var(--tms-primary, #0f6b5b)); color: var(--mobile-workspace-on-accent, #ffffff); font-size: var(--mobile-type-action, 15px); font-weight: 600; line-height: 1.5; text-align: center; box-shadow: none; }
.mobile-privacy__agree--disabled { opacity: .55; }
.mobile-privacy__decline { min-height: 48px; margin-top: 8px; align-self: stretch; display: flex; align-items: center; justify-content: center; }
.mobile-privacy__decline-label { color: var(--mobile-workspace-ink, var(--tms-text, #182d27)); font-size: var(--mobile-type-action, 15px); line-height: 1.5; text-align: center; }
/* #ifdef APP */
.mobile-privacy__agree { height: var(--tms-control-height, 48px); line-height: var(--tms-control-height, 48px); padding-top: 0; padding-bottom: 0; font-size: var(--mobile-type-action, 15px); }
/* #endif */
</style>
