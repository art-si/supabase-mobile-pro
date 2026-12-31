<script setup lang="ts">
import { computed } from 'vue'
import { addUnit } from '../../common/util'
import { iconProps } from './types'
import { glyphs } from './glyphs'

defineOptions({ name: 'wd-icon', styleIsolation: 'app-and-page', externalClasses: ['custom-class'] })
const props = defineProps(iconProps)
const emit = defineEmits(['click', 'touch'])
const image = computed(() => !props.cssIcon && props.name.includes('/'))
const custom = computed(() => props.cssIcon || props.classPrefix !== 'wd-icon')
const iconClass = computed(() => typeof props.cssIcon === 'string' && props.cssIcon
  ? props.cssIcon : props.cssIcon ? props.name : props.classPrefix + '-' + props.name)
const size = computed(() => props.size == null ? '' : addUnit(props.size))
const box = computed(() => size.value ? { width: size.value, height: size.value } : {})
const ink = computed(() => ({
  ...(props.color ? { color: props.color } : {}),
  ...(size.value ? { fontSize: size.value } : {})
}))
const glyph = computed(() => Object.prototype.hasOwnProperty.call(glyphs, props.name) ? glyphs[props.name] : '')
</script>

<template>
  <image v-if="image" :src="props.name" :class="['wd-icon', 'wd-icon--image', props.customClass]"
    :style="[box, props.customStyle]" @click="emit('click', $event)" />
  <view v-else-if="custom" :class="['wd-icon', props.cssIcon ? 'wd-icon--css' : props.classPrefix, iconClass, props.customClass]"
    :style="[box, ink, props.customStyle]" @click="emit('click', $event)" />
  <text v-else :class="['wd-icon', 'wd-icon__glyph', iconClass, props.customClass]"
    :style="[ink, props.customStyle]" @click="emit('click', $event)">{{ glyph }}</text>
</template>

<style>
.wd-icon { flex-shrink: 0; }
.wd-icon--image, .wd-icon--css { width: 16px; height: 16px; }
.wd-icon__glyph {
  font-family: 'wd-icons';
  font-size: var(--wot-icon-font-size, 16px);
  color: var(--mobile-workspace-ink, #172033);
  line-height: 1;
  text-align: center;
}
</style>
