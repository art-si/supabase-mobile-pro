<script setup lang="ts">
// #ifdef APP && VUE3-VAPOR
import MobileAction from './MobileAction.vue'
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../action-keyboard'
// #endif
import type { MobileDocumentReference, MobileDocumentSection } from '../document-content'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{ sections: readonly MobileDocumentSection[]; updatedLabel?: string }>()
defineEmits<{ 'open-reference': [reference: MobileDocumentReference] }>()
</script>

<template>
  <view class="mobile-document">
    <text v-if="updatedLabel" class="mobile-document__updated">{{ updatedLabel }}</text>
    <view v-for="(section, index) in sections" :key="section.title" class="mobile-document__section" :class="{ 'mobile-document__section--separated': index > 0 }">
      <text class="mobile-document__heading" role="heading" aria-level="2">{{ section.title }}</text>
      <text v-for="paragraph in section.paragraphs" :key="paragraph" class="mobile-document__paragraph" selectable>{{ paragraph }}</text>
      <view v-if="section.references?.length" class="mobile-document__references">
        <view v-for="reference in section.references" :key="reference.url" class="mobile-document__reference">
          <!-- #ifdef H5 -->
          <a class="mobile-document__reference-link" :href="reference.url" target="_blank" rel="noopener noreferrer"><text class="mobile-document__reference-label">{{ reference.label }}</text></a>
          <!-- #endif -->
          <!-- #ifndef H5 -->
          <!-- #ifdef APP && VUE3-VAPOR -->
          <MobileAction variant="link" class="mobile-document__reference-action" @click="$emit('open-reference', reference)"><text class="mobile-document__reference-label">{{ reference.label }}</text></MobileAction>
          <!-- #endif -->
          <!-- #ifndef APP && VUE3-VAPOR -->
          <button class="mobile-action mobile-action--link mobile-document__reference-action" hover-class="mobile-action--pressed" @click="$emit('open-reference', reference)" @keydown="preventActionKey" @keyup="activateButtonKey"><text class="mobile-document__reference-label">{{ reference.label }}</text></button>
          <!-- #endif -->
          <!-- #endif -->
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.mobile-document, .mobile-document__section, .mobile-document__references, .mobile-document__reference {
  display: flex;
  flex-direction: column;
  min-width: 0;
  width: 100%;
}
.mobile-document__section--separated { margin-top: 28px; }
.mobile-document__updated {
  margin-bottom: 16px;
  color: var(--mobile-workspace-muted, var(--tms-muted, #53665f));
  font-size: var(--mobile-type-label, 13px);
  font-weight: 400;
  line-height: 1.5;
}
.mobile-document__heading {
  color: var(--mobile-workspace-ink, var(--tms-text-strong, #182d27));
  font-size: var(--mobile-type-heading, 16px);
  font-weight: 650;
  line-height: 1.4;
}
.mobile-document__paragraph {
  margin-top: 12px;
  color: var(--mobile-workspace-ink, var(--tms-text, #182d27));
  font-size: var(--mobile-type-body, 16px);
  font-weight: 400;
  line-height: 1.8;
}
.mobile-document__references { margin-top: 8px; }
.mobile-document__reference-action { align-self: flex-start; min-height: 48px; }
.mobile-document__reference-label {
  color: var(--mobile-workspace-accent, var(--tms-primary, #0f6b5b));
  font-size: var(--mobile-type-action, 15px);
  font-weight: 500;
  line-height: 1.5;
}
/* #ifdef H5 */
.mobile-document__reference-link { display: flex; align-items: center; min-height: 48px; text-decoration: none; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.mobile-document__paragraph, .mobile-document__reference-label { overflow-wrap: anywhere; }
/* #endif */
</style>
