<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from "./MobileAction.vue"
// #endif

import { activateActionKey, preventActionKey } from '../action-keyboard'
import MobileBottomSheet from './MobileBottomSheet.vue'
import MobileControlRow from './MobileControlRow.vue'
import type { MapProvider } from '../map-links'
defineOptions({ options: { styleIsolation: 'apply-shared' } })
const visible = defineModel<boolean>({ required: true })
withDefaults(defineProps<{ place: string; hint?: string; fallback?: boolean; message?: string; title?: string }>(), { title: '在地图中查看' })
defineEmits<{ open: [provider: MapProvider, webOnly: boolean]; copy: [] }>()
</script>
<template>
  <MobileBottomSheet v-model="visible" :title="title" close-label="关闭地图选择" :z-index="60">
    <view class="mobile-map-chooser">
      <text class="mobile-map-chooser__place">{{ place }}</text>
      <text v-if="hint" class="mobile-map-chooser__note">{{ hint }}</text>
      <MobileControlRow class="mobile-map-chooser__providers" :field-basis="136" :action-basis="136" :field-grow="1" :action-grow="1" :gap="8" stretch>
        <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','amap',false)"  ><text class="mobile-map-chooser__label">高德地图</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','amap',false)" @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('open','amap',false))"><text class="mobile-map-chooser__label">高德地图</text></button>
<!-- #endif -->
        <template #action><!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','baidu',false)"  ><text class="mobile-map-chooser__label">百度地图</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','baidu',false)" @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('open','baidu',false))"><text class="mobile-map-chooser__label">百度地图</text></button>
<!-- #endif --></template>
      </MobileControlRow>
      <text v-if="message" class="mobile-map-chooser__note" role="status">{{ message }}</text>
      <template v-if="fallback">
        <MobileControlRow class="mobile-map-chooser__fallback" :field-basis="136" :action-basis="136" :field-grow="1" :action-grow="1" :gap="8" stretch>
          <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','amap',true)"  ><text class="mobile-map-chooser__label">高德网页版</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','amap',true)" @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('open','amap',true))"><text class="mobile-map-chooser__label">高德网页版</text></button>
<!-- #endif -->
          <template #action><!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','baidu',true)"  ><text class="mobile-map-chooser__label">百度网页版</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-map-chooser__action" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('open','baidu',true)" @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('open','baidu',true))"><text class="mobile-map-chooser__label">百度网页版</text></button>
<!-- #endif --></template>
        </MobileControlRow>
      </template>
      <!-- #ifdef APP && VUE3-VAPOR -->
<MobileAction class="mobile-action mobile-map-chooser__copy" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('copy')"  ><text class="mobile-map-chooser__label">复制地点</text></MobileAction>
<!-- #endif -->
<!-- #ifndef APP && VUE3-VAPOR -->
<button class="mobile-action mobile-map-chooser__copy" role="button" tabindex="0" hover-class="mobile-action--pressed" @click="$emit('copy')" @keydown="preventActionKey" @keyup="activateActionKey($event, () => $emit('copy'))"><text class="mobile-map-chooser__label">复制地点</text></button>
<!-- #endif -->
    </view>
  </MobileBottomSheet>
</template>
<style scoped>
.mobile-map-chooser { display: flex; flex-direction: column; padding: 16px; min-width: 0; }
.mobile-map-chooser__place { color: var(--tms-text); font-size: var(--mobile-type-heading, 1rem); font-weight: 600; line-height: 1.5; }
.mobile-map-chooser__note { color: var(--tms-muted); font-size: var(--mobile-type-label, .875rem); line-height: 1.5; }
.mobile-map-chooser__action.mobile-action { display: flex; align-items: center; justify-content: center; min-width: 0; width: 100%; min-height: var(--tms-control-height, 48px); padding: 12px; border-radius: 14px; background: var(--tms-primary-soft); color: var(--tms-primary); font-weight: 600; text-align: center; }
.mobile-map-chooser__copy.mobile-action { display: flex; align-items: center; justify-content: center; min-height: var(--tms-control-height,48px); padding: 8px; font-size: var(--mobile-type-action, 1rem); line-height: 1.5; color: var(--tms-primary); }
.mobile-map-chooser__label { min-width: 0; color: var(--tms-primary); font-weight: 600; line-height: 1.45; text-align: center; }
/* #ifndef APP && VUE3-VAPOR */
.mobile-map-chooser { gap: 16px; }
.mobile-map-chooser__place, .mobile-map-chooser__note { overflow-wrap: anywhere; }
.mobile-map-chooser__label { font-size: var(--mobile-type-action, .9375rem); }
/* #endif */
/* #ifdef APP && VUE3-VAPOR */
.mobile-map-chooser__action.mobile-action { min-height: calc(var(--tms-control-height, 48px) - 24px); }
.mobile-map-chooser__copy.mobile-action { min-height: calc(var(--tms-control-height, 48px) - 16px); }
.mobile-map-chooser__place { font-size: var(--mobile-type-heading, 16px); }
.mobile-map-chooser__note { font-size: var(--mobile-type-label, 13px); }
.mobile-map-chooser__label { font-size: var(--mobile-type-action, 15px); }
.mobile-map-chooser__note, .mobile-map-chooser__providers, .mobile-map-chooser__fallback, .mobile-map-chooser__copy { margin-top: 16px; }
/* #endif */
</style>
