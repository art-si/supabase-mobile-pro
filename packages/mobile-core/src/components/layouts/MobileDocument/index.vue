<script setup lang="ts">
import MobileIcon from '../../base/MobileIcon/index.vue'
import type { MobileIconName } from '../../../assets/icons/icons'
// #ifdef APP && VUE3-VAPOR
import MobileAction from '../../actions/MobileAction/index.vue'
// #endif
// #ifndef APP && VUE3-VAPOR
import { preventActionKey, activateButtonKey } from '../../../utils/forms/action-keyboard'
// #endif
import type { MobileDocumentReference, MobileDocumentSection } from '../../../utils/text/document-content'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineProps<{
  sections: readonly MobileDocumentSection[]
  updatedLabel?: string
  numbered?: boolean
  introduction?: string
  introTitle?: string
  introIcon?: MobileIconName
}>()
defineEmits<{ 'open-reference': [reference: MobileDocumentReference] }>()
</script>

<template>
  <view class="mobile-document">
    <view v-if="numbered && (introduction || updatedLabel)" class="mobile-inline-pair mobile-inline-pair--start mobile-document__intro">
      <view class="mobile-inline-pair__icon" aria-hidden="true">
        <MobileIcon :name="introIcon || 'document'" :size="24" color="var(--mobile-workspace-accent, #0f766e)" />
      </view>
      <view class="mobile-document__intro-copy">
        <text v-if="introTitle" class="mobile-document__heading">{{ introTitle }}</text>
        <text v-if="introduction" class="mobile-document__summary">{{ introduction }}</text>
        <text v-if="updatedLabel" class="mobile-document__summary mobile-document__date">{{ updatedLabel }}</text>
      </view>
    </view>
    <text v-else-if="updatedLabel" class="mobile-document__updated">{{ updatedLabel }}</text>
    <view v-for="(section, index) in sections" :key="section.title" class="mobile-document__section" :class="{ 'mobile-document__section--separated': index > 0 }">
      <view class="mobile-document__title">
        <view v-if="numbered" class="mobile-document__number" aria-hidden="true">
          <text class="mobile-document__index">{{ index + 1 }}</text>
        </view>
        <text class="mobile-document__heading" role="heading" aria-level="2">{{ section.title }}</text>
      </view>
      <text v-for="paragraph in section.paragraphs" :key="paragraph" class="mobile-document__paragraph" :class="{ 'mobile-document__paragraph--numbered': numbered }" selectable>{{ paragraph }}</text>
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
.mobile-document__intro {
  --mobile-inline-pair-gap: 0px;
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  padding: 20px;
  margin-bottom: 28px;
  border-radius: var(--mobile-workspace-card-radius, 24px);
  background-color: var(--mobile-workspace-surface, #fff);
  font-size: var(--mobile-type-body, 16px);
}
.mobile-document__intro-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  margin-left: 16px;
}
.mobile-document__summary {
  color: var(--mobile-workspace-muted, #505764);
  font-size: var(--mobile-type-body, 16px);
  line-height: 1.6;
}
.mobile-document__date {
  font-size: var(--mobile-type-name, 14px);
  /* #ifdef H5 */
  font-size: clamp(14px, .9375rem, 22px);
  text-wrap: balance;
  /* #endif */
}
.mobile-document__title {
  display: flex;
  flex-direction: row;
  align-items: center;
}
.mobile-document__number {
  flex-shrink: 0;
  min-width: 28px;
  min-height: 28px;
  padding: 2px 4px;
  margin-right: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 100px;
  background-color: var(--mobile-workspace-surface, #fff);
}
.mobile-document__index {
  color: var(--mobile-workspace-muted, #505764);
  font-size: var(--mobile-type-label, 13px);
  font-weight: 700;
  line-height: 1.4;
}
.mobile-document__updated {
  margin-bottom: 16px;
  color: var(--mobile-workspace-muted, var(--tms-muted, #53665f));
  font-size: var(--mobile-type-label, 13px);
  font-weight: 400;
  line-height: 1.5;
}
.mobile-document__heading {
  flex-shrink: 1;
  min-width: 0;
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
.mobile-document__paragraph--numbered { line-height: 1.65; }
/* #ifdef APP-ANDROID || APP-HARMONY */
.mobile-document__number {
  padding-top: var(--mobile-document-number-padding-y, 2px);
  padding-bottom: var(--mobile-document-number-padding-y, 2px);
}
.mobile-document__heading { font-weight: var(--mobile-document-heading-weight, 650); }
.mobile-document__paragraph--numbered { line-height: var(--mobile-document-numbered-leading, 1.65); }
/* #endif */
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
