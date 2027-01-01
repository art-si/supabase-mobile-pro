<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import { computed } from 'vue'
import { huaweiAccountIcon, huaweiAccountPath } from '../../../assets/icons/huawei-account-icon'
import { providerIcon } from '../../../utils/account/login/provider-icon'
// #ifdef APP && VUE3-VAPOR
import MobileGlassRim from '../../glass/surfaces/MobileGlassRim/index.vue'
import authIconPaths from '../../../assets/icons/auth/auth-icon-paths.json'
import { inject, ref } from 'vue'
import { asciiBase64 } from '../../../utils/glass/native/native-glass-glyph'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import { useControlGlass } from '../../../stores/appearance/display-settings'
import { pressShadow } from '../../../utils/glass/motion/glass-button-motion'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
type Provider = { key: string; label: string; icon?: string; iconSrc?: string; iconPath?: string; disabled?: boolean; pending?: boolean }
const props = defineProps<{
  items: ReadonlyArray<Provider>
  disabled?: boolean
  busyKey?: string
  hint?: string
  workbench?: boolean
}>()
const emit = defineEmits<{ select: [key: string] }>()
// Resolve both renderers from the same channel. Consumers supply availability only.
function providerAssets(item: Provider) {
  if (item.key === 'huawei') return { ...item, iconSrc: huaweiAccountIcon, iconPath: huaweiAccountPath }
  const icon = item.icon || ''
  return {
    ...item,
    iconSrc: item.iconSrc || providerIcon(icon),
    // #ifdef APP && VUE3-VAPOR
    iconPath: item.iconPath || (authIconPaths as Record<string, string>)[icon],
    // #endif
  }
}
const choices = computed(() => props.items.map(providerAssets))
const pendingNames = computed(() => props.items.filter(item => item.pending).map(item => item.label).join('、'))

// #ifdef APP && VUE3-VAPOR
// H5 masks the provider image with the theme's ink. Vapor draws a filled path instead.
const palette = inject(systemInsetsKey, null)
const glass = useControlGlass()
// #endif
// Keep the workbench tile radius on the native view across theme overrides.
function providerStyle(item: Provider) {
  // #ifdef APP && VUE3-VAPOR
  if (!props.workbench) return
  const raised = glass.value && !props.disabled && !item.disabled && !props.busyKey
  // The glass face paints its own contour. Solid tiles keep the native border.
  return { borderRadius: '12px', boxShadow: raised ? pressShadow(44, 0) : 'none', borderWidth: glass.value ? '0px' : '1px' }
  // #endif
}
// #ifdef APP && VUE3-VAPOR
const failed = ref<string[]>([])
function providerGlyph(item: ReturnType<typeof providerAssets>) {
  const muted = props.disabled || item.disabled || props.busyKey
  const ink = palette?.value[muted ? '--mobile-workspace-muted' : '--mobile-workspace-accent']
  const path = item.iconPath
  if (!ink || !/^#[0-9a-f]{6}$/i.test(ink) || !path || !/^[Mm][MLHVCSQTAZmlhvcsqtaz0-9+.,e\s-]+$/.test(path)
    || failed.value.includes(item.iconSrc)) return item.iconSrc
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">'
    + '<path fill="' + ink + '" d="' + path + '"/></svg>'
  return 'data:image/svg+xml;base64,' + asciiBase64(svg)
}
function useFallback(src: string) {
  if (!failed.value.includes(src)) failed.value.push(src)
}
// #endif
</script>

<template>
  <view v-if="items.length" class="mobile-auth-providers">
    <view class="providers-heading">
      <view class="providers-line" aria-hidden="true" />
      <text class="providers-title" :class="{ 'providers-title--workbench': workbench }" role="heading" aria-level="2">其他登录方式</text>
      <view class="providers-line" aria-hidden="true" />
    </view>
    <view class="mobile-auth-providers__choices" role="group" aria-label="其他登录方式">
      <MobileAction v-for="item in choices" :key="item.key" class="mobile-auth-providers__choice" wrap
        :aria-label="item.pending ? item.label + '登录待开通' : '使用' + item.label + '登录'" :disabled="disabled || item.disabled || Boolean(busyKey)" :aria-busy="busyKey === item.key"
        @click="emit('select', item.key)">
        <view class="provider-icon mobile-auth-providers__icon" :style="providerStyle(item)"
          data-material="clear" :aria-disabled="disabled || item.disabled || Boolean(busyKey)"
          :class="{ 'provider-icon--disabled': disabled || item.disabled || busyKey }" aria-hidden="true">
          <!-- #ifdef H5 -->
          <view v-if="item.iconSrc" class="provider-glyph provider-glyph--mask" :style="{ maskImage: 'url(' + item.iconSrc + ')' }" />
          <!-- #endif -->
          <!-- #ifndef H5 -->
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileGlassRim v-if="glass && workbench" action field frost :radius="12" />
          <image v-if="item.iconSrc" class="provider-glyph" :src="providerGlyph(item)" mode="aspectFit" alt="" @error="useFallback(item.iconSrc)" />
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <image v-if="item.iconSrc" class="provider-glyph" :src="item.iconSrc" mode="aspectFit" alt="" />
          <!-- #endif -->
          <!-- #endif -->
          <MobileIcon v-if="!item.iconSrc" name="user" size="var(--mobile-control-icon-size)" color="var(--mobile-auth-provider-ink)" />
        </view>
        <text class="provider-label" :class="{ 'provider-label--disabled': disabled || item.disabled || busyKey }">{{ item.label }}</text>
      </MobileAction>
    </view>
    <text v-if="busyKey" class="mobile-auth-providers__hint" role="status">正在打开授权…</text>
    <text v-else-if="pendingNames" class="mobile-auth-providers__hint">{{ pendingNames }}登录待开通{{ disabled ? '，请用账号密码登录' : '' }}</text>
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
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start; flex: 1 1 20%;
  min-width: var(--mobile-touch-min); max-width: 80px; min-height: calc(var(--mobile-touch-min) + var(--mobile-space-5));
  padding: var(--mobile-space-1) 0; background-color: transparent; border-width: 0;
}
.provider-icon {
  --mobile-auth-provider-ink: var(--mobile-workspace-accent);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-sizing: border-box;
  width: 44px; height: 44px; border-radius: 12px;
  border: var(--mobile-hairline) solid transparent; background-color: var(--mobile-workspace-accent-surface);
}
/* #ifdef H5 */
.provider-icon[data-glass-host="button"] {
  position: relative;
  isolation: isolate;
  overflow: clip;
  overflow-clip-margin: 16px;
}
.provider-icon[data-glass-paint] { box-shadow: none !important; }
/* #endif */
.provider-glyph { display: block; width: var(--mobile-control-icon-size, 24px); height: var(--mobile-control-icon-size, 24px); }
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
/* #ifdef APP && VUE3-VAPOR */
/* Vapor isolates the view from the workbench's descendant selectors. */
.providers-heading { width: 100%; align-self: stretch; }
.providers-title { margin: 0 12px; color: var(--mobile-workspace-muted, #566174); }
.providers-line {
  flex-grow: 1;
  height: 1px;
  background-color: var(--mobile-workspace-line, #d1d1d6);
}
.provider-icon {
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
@media (forced-colors: active) {
  /* A mask uses its fill as ink. Map that fill to the user's text colour. */
  .provider-glyph--mask { forced-color-adjust: none; background-color: CanvasText; }
  .provider-icon--disabled .provider-glyph--mask { background-color: GrayText; }
}
/* #endif */
</style>
