<script setup lang="ts">
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileAppearanceHeading from '../MobileAppearanceHeading/index.vue'
import MobileAppearanceThumbnail from './modules/MobileAppearanceThumbnail.vue'
import MobileGlassCard from '../../glass/surfaces/MobileGlassCard/index.vue'
import MobileSelectionMark from '../../forms/MobileSelectionMark/index.vue'

defineOptions({ options: { styleIsolation: 'apply-shared' } })
defineProps<{
  kind: 'mode' | 'black' | 'dock' | 'motion' | 'glass' | 'icons'
  label: string
  choices: readonly { id: string; label: string }[]
  modelValue: string
}>()
const emit = defineEmits<{ select: [value: string] }>()
</script>

<template>
  <view class="appearance-choices" role="group" :aria-label="label">
    <MobileAppearanceHeading :kind="kind" :label="label" />
    <MobileGlassCard class="appearance-choices__card" grouped surface="liquid">
      <MobileAction v-for="(choice, index) in choices" :key="choice.id"
        class="appearance-choice mobile-row" :aria-label="choice.label"
        :aria-pressed="modelValue === choice.id" @click="emit('select', choice.id)">
        <view v-if="index > 0" class="appearance-choice__line" aria-hidden="true" />
        <MobileAppearanceThumbnail :kind="kind" :value="choice.id" />
        <text class="appearance-choice__label">{{ choice.label }}</text>
        <MobileSelectionMark :selected="modelValue === choice.id" />
      </MobileAction>
    </MobileGlassCard>
  </view>
</template>

<style scoped>
.appearance-choices { display: flex; flex-direction: column; min-width: 0; }
/* #ifdef APP && VUE3-VAPOR */
/* Keep the shadow outside the group while the card clips its own contents. */
.appearance-choices { overflow: visible; }
/* #endif */
.appearance-choice.mobile-row.mobile-action {
  position: relative; display: flex; flex-direction: row; align-items: center; text-align: left;
  min-height: 52px; padding: 0 16px; margin: 0; box-sizing: border-box;
  /* #ifndef APP */
  gap: 0;
  /* #endif */
}
/* #ifndef APP */
.mobile-group > .appearance-choice.mobile-row + .appearance-choice.mobile-row::before { content: none; }
/* #endif */
.appearance-choice__line {
  position: absolute; top: 0; left: 76px; right: 16px; height: 1px;
  background-color: var(--mobile-workspace-line, #ddd); pointer-events: none;
}
.appearance-choice__label {
  flex: 1; min-width: 0; margin: 8px 12px 8px 16px; text-align: left;
  color: var(--mobile-workspace-ink, #172033); font-size: var(--mobile-type-body, 16px);
  line-height: 1.4; font-weight: 500;
}
</style>
