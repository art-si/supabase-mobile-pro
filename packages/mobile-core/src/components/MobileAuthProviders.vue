<script setup lang="ts">
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{
  items: ReadonlyArray<{ key: string; label: string; iconSrc: string; disabled?: boolean }>
  disabled?: boolean
  busyKey?: string
  hint?: string
}>()
const emit = defineEmits<{ select: [key: string] }>()
</script>

<template>
  <view v-if="items.length" class="mobile-auth-providers">
    <view class="providers-heading">
      <view class="providers-line" aria-hidden="true" />
      <text class="providers-title" role="heading" aria-level="2">其他登录方式</text>
      <view class="providers-line" aria-hidden="true" />
    </view>
    <view class="mobile-auth-providers__choices" role="group" aria-label="其他登录方式">
      <MobileAction v-for="item in items" :key="item.key" class="mobile-auth-providers__choice" wrap
        :aria-label="'使用' + item.label + '登录'" :disabled="disabled || item.disabled || Boolean(busyKey)" :aria-busy="busyKey === item.key"
        @click="emit('select', item.key)">
        <view class="provider-icon mobile-auth-providers__icon" :class="{ 'provider-icon--disabled': disabled || item.disabled || busyKey }" aria-hidden="true">
          <!-- #ifdef H5 -->
          <view v-if="item.iconSrc" class="provider-glyph provider-glyph--mask" :style="{ maskImage: 'url(' + item.iconSrc + ')' }" />
          <!-- #endif -->
          <!-- #ifndef H5 -->
          <image v-if="item.iconSrc" class="provider-glyph" :src="item.iconSrc" mode="aspectFit" alt="" />
          <!-- #endif -->
          <MobileIcon v-if="!item.iconSrc" name="user" size="var(--mobile-control-icon-size)" color="var(--mobile-auth-provider-ink)" />
        </view>
        <text class="provider-label" :class="{ 'provider-label--disabled': disabled || item.disabled || busyKey }">{{ item.label }}</text>
      </MobileAction>
    </view>
    <text v-if="busyKey" class="mobile-auth-providers__hint" role="status">正在打开授权…</text>
    <text v-else-if="hint" class="mobile-auth-providers__hint">{{ hint }}</text>
  </view>
</template>

<style scoped>
.mobile-auth-providers { width: 100%; margin-top: var(--mobile-space-3); }
.providers-heading {
  display: flex; flex-direction: row; align-items: center; gap: var(--mobile-space-3);
  color: var(--mobile-workspace-muted); font-size: var(--mobile-type-label); line-height: 1.5;
}
.providers-title { font-size: var(--mobile-type-label); line-height: 1.5; }
.providers-line { flex: 1; height: var(--mobile-hairline); background-color: var(--mobile-workspace-line); }
.mobile-auth-providers__choices { display: flex; flex-direction: row; justify-content: center; flex-wrap: wrap; margin-top: var(--mobile-space-2); }
.mobile-auth-providers__choice.mobile-action {
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start; flex: 1 1 22%;
  min-width: var(--mobile-touch-min); max-width: 80px; min-height: calc(var(--mobile-touch-min) + var(--mobile-space-5));
  padding: var(--mobile-space-1); border-radius: var(--mobile-control-radius);
}
.provider-icon {
  --mobile-auth-provider-ink: var(--mobile-workspace-accent);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-sizing: border-box;
  width: var(--mobile-icon-tile-size); height: var(--mobile-icon-tile-size); border-radius: var(--mobile-control-radius);
  border: var(--mobile-hairline) solid transparent; background-color: var(--mobile-workspace-accent-surface);
}
.provider-glyph { display: block; width: var(--mobile-control-icon-size); height: var(--mobile-control-icon-size); }
.provider-label {
  margin-top: var(--mobile-space-1); font-size: var(--mobile-type-label); line-height: 1.4; color: var(--mobile-workspace-ink);
  /* #ifndef APP */
  overflow-wrap: anywhere;
  /* #endif */
}
.mobile-auth-providers__choice.mobile-action.mobile-action--disabled { background-color: transparent; opacity: 1; }
.provider-icon--disabled {
  --mobile-auth-provider-ink: var(--mobile-workspace-muted);
  background-color: var(--mobile-auth-provider-idle, var(--mobile-workspace-account-surface)); border-color: var(--mobile-workspace-line);
}
.provider-label--disabled { color: var(--mobile-workspace-muted); }
/* #ifdef APP-HARMONY */
/* Vapor isolates the view from the workbench's descendant selectors. */
.providers-heading { width: 100%; align-self: stretch; }
.providers-line {
  flex-grow: 1;
  height: 1px;
  background-color: var(--mobile-workspace-line, #d1d1d6);
}
.provider-icon {
  width: 44px;
  height: 44px;
  border-radius: 22px;
  border-width: 1px;
  border-style: solid;
  border-color: var(--mobile-workspace-line, #d1d1d6);
  background-color: var(--mobile-workspace-surface, #ffffff);
}
.provider-icon--disabled {
  background-color: var(--mobile-auth-provider-idle, #f5f5fa);
}
/* #endif */
.mobile-auth-providers__hint {
  display: block; margin-top: var(--mobile-space-1); font-size: var(--mobile-type-caption); text-align: center;
  line-height: 1.45; color: var(--mobile-workspace-muted);
}
/* #ifdef H5 */
.provider-glyph--mask { background-color: var(--mobile-auth-provider-ink); mask-repeat: no-repeat; mask-position: center; mask-size: contain; }
/* #endif */
</style>
