<script setup lang="ts">
import MobileAction from '../MobileAction/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'
import type { MobileActionEntry } from '../../../utils/navigation/mobile-action-entry'

defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
defineProps<{ actions:readonly MobileActionEntry[]; label:string; idPrefix?:string }>()
</script>

<template>
  <view v-if="actions.length" class="mobile-group detail-actions" role="group" :aria-label="label">
    <MobileAction v-for="(action, index) in actions" :key="action.key" :id="idPrefix ? idPrefix+action.key : undefined"
      class="mobile-row detail-actions__row" variant="row" wrap :aria-label="action.label" :aria-controls="action.controls"
      :disabled="action.disabled" :tone="action.destructive ? 'danger' : undefined" @click="action.open">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <view v-if="index > 0" class="mobile-row__divider" aria-hidden="true" />
      <!-- #endif -->
      <view class="detail-actions__icon" aria-hidden="true">
        <MobileIcon :name="action.icon" size="19px" :color="action.destructive ? 'var(--tms-red-strong,var(--mobile-action-danger,#b42331))' : 'var(--mobile-workspace-accent)'" />
      </view>
      <text class="mobile-row__body detail-actions__label" :class="{'detail-actions__label--danger':action.destructive}">{{ action.label }}</text>
      <MobileIcon name="chevron" size="14px" color="var(--mobile-workspace-muted)" />
    </MobileAction>
  </view>
</template>

<style scoped lang="scss">
@use '../../../styles/layout/native-layout' as native-layout;
/* #ifndef APP && VUE3-VAPOR */
.detail-actions { margin-top:var(--mobile-space-3,12px); }
.detail-actions__row.mobile-row { flex-direction:row; align-items:center; min-height:48px; }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.detail-actions {
  margin-top: var(--mobile-action-group-top, 12px);
  // Both the action and its row class read this minimum in native layouts.
  --mobile-list-row-height: #{native-layout.inset-minimum(48px, 20px)};
}
// A native action can absorb the minimum into its border box. Anchor it to
// the icon column as well so a single short label has a 48px touch target.
.detail-actions__icon { min-height: var(--mobile-list-row-height, 28px); align-items: center; }
/* #endif */
.detail-actions__icon { display:flex; justify-content:center; align-items:center; flex-shrink:0; width:24px; }
.detail-actions__label {
  flex:1; min-width:0; margin:0 var(--mobile-space-2,8px);
  color:var(--mobile-workspace-ink); font-size:var(--mobile-type-name,15px);
  line-height:1.45; font-weight:var(--mobile-font-medium,500); overflow-wrap:anywhere;
}
.detail-actions__label--danger { color:var(--tms-red-strong,var(--mobile-action-danger,#b42331)); }
</style>
