<script setup lang="ts">
import { computed, inject } from 'vue'
import { systemInsetsKey } from '../../../composables/layout/system-insets'
import MobileNativeReelColumn from './modules/MobileNativeReelColumn.vue'

const props=defineProps<{ columns:readonly (readonly string[])[]; labels:readonly string[]; values:readonly number[]; compact?:boolean; yearFirst?:boolean; intro?:boolean }>()
const emit=defineEmits<{change:[next:number[]]}>()
const palette=inject(systemInsetsKey,null)
const dark=computed(()=>palette?.value['--mobile-glass-track']==='#34353b')
// H5 date columns measure 56, 54 and 36px. The extra 8px on each
// outside edge keeps the visible band centered and the day target 44px wide.
const dateOnly=computed(()=>props.yearFirst && props.columns.length===3)
const width=computed(()=>dateOnly.value ? '162px' : props.columns.length*(props.yearFirst ? 52 : 44)+'px')
function change(column:number,index:number) {
  const next=[...props.values]
  next[column]=index
  emit('change',next)
}
</script>
<template>
  <view class="native-reel-frame">
    <view class="native-reel" :style="{height:compact?'132px':'242px',width:width}">
      <view class="native-reel__band" :class="{'native-reel__band--date':dateOnly}" aria-hidden="true" :style="{backgroundColor:dark?'rgba(255,255,255,.10)':'rgba(0,0,0,.05)'}" />
      <MobileNativeReelColumn v-for="(items,i) in columns" :key="labels[i]" :label="labels[i]" :value="values[i]"
        :options="items" :bounded="yearFirst && i===0" :date-column="dateOnly ? i : undefined"
        :intro-order="intro ? i : undefined" @change="change(i,$event)" />
    </view>
  </view>
</template>
<style scoped>
.native-reel-frame { display:flex; flex-direction:row; width:100%; justify-content:center; }
.native-reel { display:flex; flex-direction:row; position:relative; flex-shrink:1; }
.native-reel__band { position:absolute; top:50%; margin-top:-18px; left:0; right:0; height:36px; border-radius:12px; pointer-events:none; }
.native-reel__band--date { left:8px; right:8px; }
</style>
