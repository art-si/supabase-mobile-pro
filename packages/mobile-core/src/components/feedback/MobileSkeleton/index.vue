<script setup lang="ts">
import MobileAvatar from '../../account/MobileAvatar/index.vue'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import { systemInsetsKey, useSystemInsets } from '../../../composables/layout/system-insets'
// #endif
defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const props = withDefaults(defineProps<{
  label: string
  block?: boolean
  bare?: boolean
  row?: 'avatar' | 'text' | 'icon' | 'profile'
  rowHeight?: number
  fieldHeights?: readonly number[]
}>(), { block: true })
// #ifdef APP && VUE3-VAPOR
const insets = inject(systemInsetsKey, useSystemInsets, true)
// #endif
function panelStyle() {
  const rowStyle = props.rowHeight ? { minHeight: props.rowHeight + 'px' } : undefined
  // #ifdef APP && VUE3-VAPOR
  if (props.block && !props.bare) {
    return {
      ...rowStyle,
      padding: insets.value['--mobile-workspace-card-padding'] || '16px',
      borderRadius: insets.value['--mobile-workspace-card-radius'] || '20px',
      backgroundColor: insets.value['--mobile-workspace-surface'] || '#ffffff',
    }
  }
  // #endif
  return rowStyle
}
</script>

<template>
  <view
    class="mobile-skeleton"
    :class="{ 'mobile-skeleton--panel': block && !bare, 'mobile-skeleton--ruled-row': rowHeight, 'mobile-skeleton--icon-row': row === 'icon' }"
    :style="panelStyle()"
    role="status"
    :aria-label="label"
  >
    <view v-if="block && fieldHeights?.length" class="mobile-skeleton__form" aria-hidden="true">
      <view v-for="(height, index) in fieldHeights" :key="index" class="mobile-skeleton__field"
        :class="{ 'mobile-skeleton__field--following': index > 0 }">
        <view class="mobile-skeleton__shape mobile-skeleton__line mobile-skeleton__field-label" />
        <view class="mobile-skeleton__shape mobile-skeleton__field-control" :style="{ height: height + 'px' }" />
      </view>
    </view>
    <view v-else-if="block" class="mobile-skeleton__card" aria-hidden="true">
      <view class="mobile-skeleton__header" :class="{ 'mobile-skeleton__header--row': row, 'mobile-skeleton__header--text': row === 'text' }">
        <MobileAvatar v-if="row === 'avatar'" :size="36" compact />
        <view v-else-if="row === 'icon'" class="mobile-skeleton__shape mobile-skeleton__icon" />
        <view v-else-if="!row || row === 'profile'" class="mobile-skeleton__shape mobile-skeleton__avatar"
          :class="{ 'mobile-skeleton__avatar--profile': row === 'profile' }" />
        <view class="mobile-skeleton__lines" :class="{ 'mobile-skeleton__lines--no-avatar': row === 'text' }">
          <view class="mobile-skeleton__shape mobile-skeleton__line mobile-skeleton__line--title" />
          <view class="mobile-skeleton__shape mobile-skeleton__line mobile-skeleton__line--short" />
        </view>
      </view>
      <slot v-if="!row">
        <view class="mobile-skeleton__shape mobile-skeleton__line" />
        <view class="mobile-skeleton__shape mobile-skeleton__line mobile-skeleton__line--title mobile-skeleton__line--following" />
      </slot>
    </view>
    <view v-else class="mobile-skeleton__shape mobile-skeleton__placeholder" aria-hidden="true" />
  </view>
</template>

<style scoped>
.mobile-skeleton { width: 100%; min-width: 0; box-sizing: border-box; }
.mobile-skeleton--icon-row {
  --mobile-skeleton-row-height: 60px;
  --mobile-skeleton-line-height: 10px;
  --mobile-skeleton-line-gap: 6px;
  --mobile-skeleton-fill: var(--mobile-workspace-line, #dfe1e7);
}
.mobile-skeleton__icon {
  flex: none;
  width: var(--mobile-skeleton-icon-size, 36px);
  height: var(--mobile-skeleton-icon-size, 36px);
  border-radius: var(--mobile-control-radius, 12px);
}
.mobile-skeleton--ruled-row {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  border-bottom: 1px solid var(--mobile-workspace-line, var(--tms-line-subtle, #e5ece8));
}
.mobile-skeleton--panel {
  box-sizing: border-box;
  padding: var(--mobile-workspace-card-padding, 16px);
  border-radius: var(--mobile-workspace-card-radius, 16px);
  background: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface, #fff)));
}
.mobile-skeleton__card, .mobile-skeleton__lines { display: flex; flex-direction: column; min-width: 0; }
.mobile-skeleton__header {
  display: flex;
  flex-direction: row;
  align-items: center;
  margin-bottom: var(--mobile-skeleton-header-margin, 6px);
}
.mobile-skeleton__shape { background-color: var(--mobile-skeleton-fill, var(--tms-surface-muted, var(--smis-surface-muted, #edf2ee))); }
.mobile-skeleton__avatar { flex: none; width: var(--mobile-skeleton-avatar-size, 44px); height: var(--mobile-skeleton-avatar-size, 44px); border-radius: 50%; }
.mobile-skeleton__avatar--profile { width: 48px; height: 48px; }
.mobile-skeleton__lines { flex: 1; }
.mobile-skeleton__line { height: var(--mobile-skeleton-line-height, 12px); border-radius: var(--mobile-skeleton-line-radius, 6px); }
.mobile-skeleton__line--title { width: var(--mobile-skeleton-title-width, 66%); }
.mobile-skeleton__line--short { width: var(--mobile-skeleton-short-width, 40%); }
.mobile-skeleton__placeholder { width: 35%; max-width: 120px; height: 12px; margin: 12px auto; border-radius: 6px; }
.mobile-skeleton__form, .mobile-skeleton__field { display: flex; flex-direction: column; min-width: 0; }
.mobile-skeleton__field--following { margin-top: 24px; }
.mobile-skeleton__field-label { width: 56px; margin-bottom: 8px; }
.mobile-skeleton__field-control { border-radius: var(--tms-control-radius, 14px); }
/* #ifndef APP && VUE3-VAPOR */
.mobile-skeleton__card { gap: var(--mobile-skeleton-card-gap, 10px); }
.mobile-skeleton__lines { gap: var(--mobile-skeleton-line-gap, 10px); }
.mobile-skeleton__header { gap: var(--mobile-skeleton-header-gap, 12px); }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
/* Native layout needs explicit avatar height and gaps to retain the H5 card geometry. */
.mobile-skeleton__card, .mobile-skeleton__header { width: 100%; }
.mobile-skeleton__shape { background-color: var(--mobile-skeleton-fill, #dfe7e4); }
.mobile-skeleton__header {
  flex-shrink: 0;
  min-height: var(--mobile-skeleton-avatar-size, 44px);
  margin-bottom: calc(var(--mobile-skeleton-header-margin, 6px) + var(--mobile-skeleton-card-gap, 10px));
}
.mobile-skeleton__lines { margin-left: var(--mobile-skeleton-header-gap, 12px); }
.mobile-skeleton__lines--no-avatar { flex: none; }
.mobile-skeleton__line { flex-shrink: 0; height: var(--mobile-skeleton-line-height, 12px); }
.mobile-skeleton__line--short { margin-top: var(--mobile-skeleton-line-gap, 10px); }
.mobile-skeleton__line--following { margin-top: var(--mobile-skeleton-card-gap, 10px); }
/* #endif */
.mobile-skeleton__header--row { min-height: var(--mobile-skeleton-row-height, 44px); margin-bottom: 0; }
.mobile-skeleton__lines--no-avatar { margin-left: 0; width: 100%; }
/* #ifdef MP-WEIXIN */
/* Text-only rows need a definite width in WeChat, not a zero-basis flex slot. */
.mobile-skeleton__card { width: 100%; }
.mobile-skeleton__header--text { display: block; width: 100%; }
.mobile-skeleton__lines--no-avatar { display: block; width: 100%; }
.mobile-skeleton__lines { gap: 0; }
.mobile-skeleton__line--short { margin-top: var(--mobile-skeleton-line-gap, 10px); }
/* #endif */
</style>
