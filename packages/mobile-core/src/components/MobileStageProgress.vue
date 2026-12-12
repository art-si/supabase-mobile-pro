<script setup lang="ts">
import { computed, getCurrentInstance } from 'vue'
import MobileIcon from './MobileIcon.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })

const props = defineProps<{ label: string; steps: readonly string[]; current: number }>()
const descriptionId = `mobile-stage-progress-${getCurrentInstance()?.uid}`
const description = computed(() => `${props.steps[props.current]}，第 ${props.current + 1} 阶段，共 ${props.steps.length} 阶段`)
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
    <text :id="descriptionId" hidden>{{ description }}</text>
    <view
      v-for="(step, index) in steps"
      :key="index"
      class="progress__step"
      :class="{
        'progress__step--completed': index < current,
        'progress__step--current': index === current
      }"
      aria-hidden="true"
    >
      <view class="progress__marker">
        <view v-if="index < steps.length - 1" class="progress__rail" :class="{ 'progress__rail--completed': index < current }" />
        <view class="progress__dot mobile-icon-box" :class="{ 'progress__dot--completed': index < current, 'progress__dot--current': index === current }">
          <MobileIcon v-if="index < current" name="check" size="11px" tone="on-accent" />
        </view>
      </view>
      <text class="progress__label" :class="{ 'progress__label--completed': index < current, 'progress__label--current': index === current }">{{ step }}</text>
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
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  display: grid;
  grid-template-columns: repeat(var(--mobile-stage-count), minmax(0, 1fr));
  align-items: start;
/* #endif */
  min-width: 0;
}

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
  font-size: var(--mobile-type-label, 12px);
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
  width: 100%;
/* #endif */
/* #ifndef APP && VUE3-VAPOR */
  inset: calc(50% - 1px) -50% auto 50%;
/* #endif */
  height: 2px;
  background: var(--stage-track);
}
.progress__rail--completed { background: var(--stage-accent); }
.progress__dot {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  border: 2px solid var(--stage-surface);
  border-radius: 50%;
  background: var(--stage-track);
  box-shadow: 0 0 0 1px var(--stage-track);
}
.progress__dot--completed {
  width: 16px;
  height: 16px;
  border: 0;
  color: var(--mobile-workspace-on-accent, #fff);
  background: var(--stage-accent);
}
.progress__dot--current {
  width: 16px;
  height: 16px;
  border: 3px solid var(--stage-surface);
  background: var(--stage-accent);
  box-shadow: 0 0 0 2px var(--stage-accent);
}
</style>
