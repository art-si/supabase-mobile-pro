<script setup lang="ts">
import MobileAuthMark from './MobileAuthMark.vue'
import MobileAction from './MobileAction.vue'
import MobileWorkspace from './MobileWorkspace.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  containerClass: string[]
  scrollBodyId: string
  title: string
  brandName: string
  brandBadge?: string
  markSrc: string
  remoteMarkSrc?: string
  artSrc?: string
  busy?: boolean
  showBack?: boolean
}>(), { showBack: true })
const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <MobileWorkspace :container-class="[...containerClass, 'mobile-auth-support']" :scroll-body-id="scrollBodyId" protect-weixin-capsule>
    <view class="mobile-auth-support__stage">
      <image v-if="artSrc" class="mobile-auth-support__art" :src="artSrc" mode="scaleToFill" aria-hidden="true" alt="" />
      <view class="mobile-auth-support__content">
        <view v-if="showBack" class="mobile-auth-support__back">
          <MobileAction variant="link" leading-icon="back" icon-size="var(--mobile-auth-back-icon-size, 18px)" label="返回登录" :disabled="busy" @click="emit('back')" />
        </view>
        <view class="mobile-auth-support__brand">
          <MobileAuthMark :fallback="markSrc" :remote="remoteMarkSrc" />
          <view class="mobile-auth-support__identity">
            <text class="mobile-auth-support__brand-name">{{ brandName }}</text>
            <text v-if="brandBadge" class="mobile-auth-support__badge">{{ brandBadge }}</text>
          </view>
        </view>
        <text class="mobile-auth-support__title" role="heading" aria-level="1">{{ title }}</text>
        <slot />
      </view>
    </view>
    <template #overlay><slot name="overlay" /></template>
  </MobileWorkspace>
</template>

<style lang="scss">
@use '../styles/workbench-auth.scss' as auth;
.mobile-page.mobile-auth-support {
  background-color: var(--mobile-auth-canvas, var(--mobile-workspace-canvas));
  --mobile-auth-stage-width: calc(var(--mobile-auth-form-width) + var(--mobile-space-6) + var(--mobile-space-6));
  --auth-form-surface: var(--mobile-workspace-account-surface, var(--mobile-workspace-surface));
  --mobile-skeleton-fill: var(--mobile-workspace-line);
}
.mobile-auth-support__stage {
  position: relative;
  width: 100%;
  align-self: center;
  margin: 0 auto;
  // A slotted submit button cannot rely on its page's scoped selector in WeChat.
  --mobile-workspace-action-height: var(--mobile-auth-submit-height, 50px);
  --mobile-field-background: var(--auth-form-surface);
  --tms-surface-soft: var(--auth-form-surface);
}
.mobile-auth-support__art {
  @include auth.art();
}
.mobile-auth-support__content {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: var(--mobile-auth-stage-width);
  margin: 0 auto;
  padding: calc(var(--mobile-space-5) + var(--mobile-safe-top, 0px)) var(--mobile-space-6) calc(var(--mobile-space-8) + var(--mobile-safe-bottom, 0px));
}
.mobile-auth-support__back {
  display: flex;
  flex-direction: row;
  margin-bottom: var(--mobile-space-2);
}
.mobile-auth-support__brand {
  display: flex;
  align-items: center;
  flex-direction: row;
  gap: var(--mobile-space-2);
  min-width: 0;
}
.mobile-auth-support__identity {
  display: flex; flex: 1; flex-direction: row; flex-wrap: wrap; align-items: center;
  min-width: 0;
}
.mobile-auth-support__brand-name {
  color: var(--mobile-workspace-ink);
  min-width: 0;
  font-size: var(--mobile-type-title);
  font-weight: var(--mobile-font-bold);
  line-height: 1.35;
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-auth-support__badge {
  margin-left: var(--mobile-space-2);
  color: var(--mobile-workspace-muted);
  font-size: var(--mobile-type-label);
  line-height: 1.35;
}
.mobile-auth-support__title {
  margin: var(--mobile-space-6) 0 var(--mobile-space-5);
  color: var(--mobile-workspace-ink);
  font-size: var(--mobile-auth-title-size, var(--mobile-type-display));
  font-weight: var(--mobile-font-bold);
  line-height: 1.25;
}
/* #ifdef APP-HARMONY */
// Give the native stage its own opaque surface and field spacing. Vapor does
// not distribute a flex gap across the slotted form's component boundaries.
.mobile-auth-support__stage {
  min-height: var(--mobile-window-height, 100%);
  background-color: var(--mobile-auth-canvas, #ededf5);
  --mobile-auth-field-gap: 12px;
}
.mobile-auth-support__art { top: var(--mobile-safe-top, 0px); }
.mobile-auth-support__title { font-size: 26px; line-height: 1.25; }
/* #endif */
/* #ifdef H5 */
.mobile-auth-support__content {
  padding-inline: max(var(--mobile-space-6), var(--mobile-safe-left, 0px), var(--mobile-safe-right, 0px));
}
@media (orientation: landscape) and (max-height: 30em) {
  .mobile-auth-support__content { padding-top: calc(var(--mobile-space-3) + var(--mobile-safe-top, 0px)); }
  .mobile-auth-support__title { margin: var(--mobile-space-4) 0; }
}
/* #endif */
/* #ifdef MP-WEIXIN */
.mobile-auth-support__art { top: var(--mobile-capsule-top, 48px); }
.mobile-auth-support__content { padding-top: calc(var(--mobile-space-3) + var(--mobile-capsule-top, 48px)); }
/* #endif */
</style>
