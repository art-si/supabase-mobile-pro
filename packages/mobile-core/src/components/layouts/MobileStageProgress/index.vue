<script setup lang="ts">
import { computed, getCurrentInstance, inject } from 'vue'
import MobileCheckMark from '../../forms/MobileCheckMark/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{ label: string; steps: readonly string[]; current: number }>()
const centeredMarks = inject('mobile-glass-controls', false)
const descriptionId = `mobile-stage-progress-${getCurrentInstance()?.uid}`
const description = computed(() => `${props.steps[props.current]}，第 ${props.current + 1} 阶段，共 ${props.steps.length} 阶段`)
// Vapor's v-for equality selector can retain the previous active item on refresh.
function isCurrent(index: number) {
  return index === props.current
}
</script>

<template>
  <view
    v-if="steps.length"
    class="mobile-stage-progress"
    role="progressbar"
    :aria-label="label"
    :aria-valuemin="0"
    :aria-valuemax="steps.length - 1"
    :aria-valuenow="current"
    :aria-valuetext="description"
    :aria-describedby="descriptionId"
    :style="{ '--mobile-stage-count': steps.length }"
  >
    <text :id="descriptionId" class="progress__description" hidden>{{ description }}</text>
    <view
      v-for="(step, index) in steps"
      :key="index"
      class="progress__step"
      :class="{
        'progress__step--completed': index < current,
        'progress__step--current': isCurrent(index)
      }"
      aria-hidden="true"
    >
      <view class="progress__marker">
        <!-- #ifdef APP && VUE3-VAPOR -->
        <!-- Native cells clip their children. Join the two halves at the cell edge. -->
        <view v-if="index > 0" class="progress__rail progress__rail--leading" :class="{ 'progress__rail--completed': index <= current }" />
        <!-- #endif -->
        <view v-if="index < steps.length - 1" class="progress__rail" :class="{ 'progress__rail--completed': index < current }" />
        <!-- #ifdef APP && VUE3-VAPOR -->
        <!-- Keep native marker geometry fixed during an in-place status update. -->
        <view class="progress__layers">
          <view v-show="index > current" class="progress__dot mobile-icon-box progress__future">
            <view class="progress__center" />
          </view>
          <view v-show="index < current" class="progress__dot mobile-icon-box progress__dot--completed">
            <MobileCheckMark v-if="centeredMarks" size="16px" color="var(--mobile-workspace-on-accent, #fff)" />
            <MobileIcon v-else name="check" size="11px" tone="on-accent" />
          </view>
          <view v-show="isCurrent(index)" class="progress__dot mobile-icon-box progress__dot--current">
            <view class="progress__center progress__center--current" />
          </view>
        </view>
        <!-- #endif -->
        <!-- #ifndef APP && VUE3-VAPOR -->
        <view class="progress__dot mobile-icon-box" :class="{ 'progress__dot--completed': index < current, 'progress__dot--current': index === current }">
          <MobileCheckMark v-if="index < current && centeredMarks" size="16px" color="var(--mobile-workspace-on-accent, #fff)" />
          <MobileIcon v-else-if="index < current" name="check" size="11px" tone="on-accent" />
        </view>
        <!-- #endif -->
      </view>
      <text class="progress__label" :class="{ 'progress__label--completed': index < current, 'progress__label--current': isCurrent(index) }">{{ step }}</text>
    </view>
  </view>
</template>

<style scoped lang="scss">
.mobile-stage-progress {
  --stage-accent: var(--mobile-workspace-accent, var(--tms-primary, var(--smis-primary)));
  --stage-ink: var(--mobile-workspace-muted, var(--tms-text-secondary, var(--smis-text-secondary)));
  --stage-surface: var(--mobile-workspace-surface, var(--tms-surface, var(--smis-surface)));
  --stage-track: var(--mobile-workspace-line, var(--tms-line, var(--smis-line)));
/* #ifdef APP && VUE3-VAPOR */
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  margin-bottom: var(--mobile-transport-card-gap, 0px);
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  display: grid;
  grid-template-columns: repeat(var(--mobile-stage-count), minmax(0, 1fr));
  align-items: start;
/* #endif */
  min-width: 0;
}

.progress__description { display: none; }

/* #ifdef APP && VUE3-VAPOR */
.progress__step { display: flex; flex-direction: column; flex: 1; min-width: 0; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.progress__step { display: grid; min-width: 0; gap: 4px; text-align: center; }
/* #endif */
.progress__label {
  color: var(--stage-ink);
/* #ifdef APP && VUE3-VAPOR */
  text-align: center;
  margin-top: 4px;
  padding: 0 1px;
  font-size: var(--mobile-type-caption, 12px);
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  padding-inline: 1px;
  font-size: max(12px, .75rem);
  overflow-wrap: anywhere;
/* #endif */
  line-height: 1.25;
}
.progress__label--completed { color: var(--stage-accent); font-weight: 650; }
.progress__label--current { color: var(--stage-accent); font-weight: 720; }

/* #ifdef APP && VUE3-VAPOR */
.progress__marker { position: relative; display: flex; align-items: center; justify-content: center; height: 22px; }
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
.progress__marker { position: relative; display: grid; height: 22px; place-items: center; }
/* #endif */
.progress__rail {
  position: absolute;
/* #ifdef APP && VUE3-VAPOR */
  top: 10px;
  left: 50%;
  width: 50%;
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  inset: calc(50% - 1px) -50% auto 50%;
/* #endif */
  height: 2px;
  background-color: var(--stage-track, #e2e8f0);
}
.progress__rail--completed { background-color: var(--stage-accent, #0f766e); }
.progress__dot {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  border: 2px solid var(--stage-surface);
  border-radius: 50%;
  background-color: var(--stage-track, #e2e8f0);
  box-shadow: 0 0 0 1px var(--stage-track);
}
.progress__dot--completed {
  width: 16px;
  height: 16px;
  border: 0;
  color: var(--mobile-workspace-on-accent, #fff);
  background-color: var(--stage-accent, #0f766e);
}
.progress__dot--current {
  width: 16px;
  height: 16px;
  border: 3px solid var(--stage-surface);
  background-color: var(--stage-accent, #0f766e);
  box-shadow: 0 0 0 2px var(--stage-accent);
}

/* #ifdef APP && VUE3-VAPOR */
/* Resolve the palette directly on the native marker. Nested section aliases
   can otherwise leave a white check mark on a transparent background. */
.progress__rail--leading { left: 0; }
.progress__layers { position: relative; width: 20px; height: 20px; }
.progress__label { color: var(--mobile-workspace-muted, #566174); }
.progress__label--completed, .progress__label--current { color: var(--mobile-workspace-accent, #0f766e); }
.progress__rail, .progress__dot { background-color: var(--mobile-workspace-line, #e2e8f0); }
.progress__dot {
  position: absolute;
  border: 1px solid var(--mobile-workspace-line, #d1d1d6);
  border-radius: 10px;
  background-color: var(--mobile-workspace-surface, #fff);
  box-shadow: none;
}
.progress__center { width: 5px; height: 5px; border-radius: 3px; background-color: var(--mobile-workspace-line, #d1d1d6); }
.progress__center--current { width: 10px; height: 10px; border-radius: 5px; background-color: var(--mobile-workspace-accent, #0f766e); }
.progress__future { top: 5px; left: 5px; }
.progress__dot--completed { top: 2px; left: 2px; border-width: 0; }
.progress__rail--completed, .progress__dot--completed { background-color: var(--mobile-workspace-accent, #0f766e); }
.progress__dot--current {
  top: 0;
  left: 0;
  width: 20px;
  height: 20px;
  border-width: 2px;
  border-style: solid;
  border-color: var(--mobile-workspace-accent, #0f766e);
  background-color: var(--mobile-workspace-surface, #fff);
}
/* #endif */
</style>
