<script setup lang="ts">
defineOptions({ options: { virtualHost:true, styleIsolation:'apply-shared' } })
withDefaults(defineProps<{label:string; leading?:'avatar'|'icon'|'none'|'tree'; status?:boolean; count?:number}>(), {
  leading:'icon', status:false, count:5,
})
const widths=[47,66,54,38,59]
</script>

<template>
  <view class="mobile-list-skeleton" role="status" :aria-label="label">
    <view v-for="index in count" :key="index" class="mobile-list-skeleton__row" :class="{'mobile-list-skeleton__row--last':index===count, 'mobile-list-skeleton__row--tree':leading==='tree'}" aria-hidden="true">
      <view v-if="leading !== 'none'" class="mobile-list-skeleton__shape mobile-list-skeleton__leading"
        :class="{ 'mobile-list-skeleton__leading--tree':leading==='tree', 'mobile-list-skeleton__leading--avatar':leading === 'avatar' }" />
      <view class="mobile-list-skeleton__copy">
        <view class="mobile-list-skeleton__shape mobile-list-skeleton__title" :style="{width:widths[(index-1)%5]+'%'}" />
        <view class="mobile-list-skeleton__shape mobile-list-skeleton__summary" :style="{width:(widths[index%5]-14)+'%'}" />
      </view>
      <view v-if="status" class="mobile-list-skeleton__shape mobile-list-skeleton__status" />
      <!-- #ifdef APP-HARMONY && VUE3-VAPOR -->
      <view v-if="index < count" class="mobile-list-skeleton__divider" />
      <!-- #endif -->
    </view>
  </view>
</template>

<style scoped>
.mobile-list-skeleton {
  display:flex; flex-direction:column; min-width:0;
  border-radius:var(--mobile-workspace-card-radius,16px);
  background-color:var(--mobile-workspace-surface);
}
.mobile-list-skeleton__row {
  display:flex; flex-direction:row; align-items:center; box-sizing:border-box; min-width:0;
  min-height:calc(var(--mobile-touch-min,44px) + var(--mobile-space-4,16px));
  margin:0 var(--mobile-space-3,12px);
  /* #ifdef APP-HARMONY && VUE3-VAPOR */
  /* Vapor adds padding and borders to the minimum height. Centre the
     placeholders in the full row and draw its rule inside that height. */
  position:relative;
  /* #endif */
  /* #ifndef APP-HARMONY && VUE3-VAPOR */
  padding:var(--mobile-space-2,8px) 0;
  border-bottom:var(--mobile-hairline,1px) solid var(--mobile-glass-line,var(--mobile-workspace-line));
  /* #endif */
}
/* #ifdef APP-HARMONY && VUE3-VAPOR */
.mobile-list-skeleton__divider {
  position:absolute; bottom:0; left:0; right:0; height:var(--mobile-hairline,1px);
  background-color:var(--mobile-workspace-line,#d1d1d6);
}
.mobile-list-skeleton__shape { background-color:var(--mobile-workspace-line,#d1d1d6); }
/* #endif */
/* #ifndef APP-HARMONY && VUE3-VAPOR */
.mobile-list-skeleton__row--last { border-bottom:0; }
.mobile-list-skeleton__shape { background-color:var(--mobile-workspace-line,var(--mobile-workspace-accent-surface)); }
/* #endif */
.mobile-list-skeleton__shape { opacity:.48; flex-shrink:0; border-radius:var(--mobile-pill-radius,999px); }
.mobile-list-skeleton__leading {
  /* #ifdef APP-HARMONY && VUE3-VAPOR */
  /* The compact H5 tile token isn't inherited through the native sheet. */
  width:38px; height:38px;
  /* #endif */
  /* #ifndef APP-HARMONY && VUE3-VAPOR */
  width:var(--mobile-icon-tile-size-compact,36px); height:var(--mobile-icon-tile-size-compact,36px);
  /* #endif */
  margin-right:var(--mobile-space-3,12px); border-radius:var(--mobile-control-radius,12px);
}
.mobile-list-skeleton__leading--avatar {
  width:var(--mobile-touch-min,44px); height:var(--mobile-touch-min,44px); border-radius:999px;
}
.mobile-list-skeleton__copy { display:flex; flex-direction:column; flex:1; min-width:0; }
.mobile-list-skeleton__title { height:10px; }
.mobile-list-skeleton__summary { opacity:.32; height:7px; margin-top:var(--mobile-space-2,8px); }
.mobile-list-skeleton__status { width:calc(var(--mobile-space-4,16px) * 2); height:var(--mobile-space-4,16px); }
.mobile-list-skeleton__row--tree { height:64px; padding:0 32px 0 34px; }
.mobile-list-skeleton__leading--tree { width:20px; height:18px; margin-right:10px; border-radius:5px; }
</style>
