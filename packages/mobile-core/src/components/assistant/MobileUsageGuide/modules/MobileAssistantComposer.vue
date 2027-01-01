<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileField from '../../../forms/MobileField/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef APP && VUE3-VAPOR
import { inject } from 'vue'
import MobileGlassRim from '../../../glass/surfaces/MobileGlassRim/index.vue'
import { systemInsetsKey } from '../../../../composables/layout/system-insets'
// #endif

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const question = defineModel<string>({ required: true })
const props = defineProps<{
  field: string
  placeholder: string
  limit: number
  focus?: boolean
  busy?: boolean
  sendLabel?: string
  enterToSend?: boolean
}>()
const emit = defineEmits<{ send: []; keyboard: [height: number] }>()
const lines = ref(1)
const glass = useControlGlass()
const sendDisabled = computed(() => !question.value.trim() && !props.busy)
// #ifdef APP && VUE3-VAPOR
const palette = inject(systemInsetsKey, null)
// #endif
const composerStyle = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  const accent = palette?.value['--mobile-workspace-accent']
  const surface = palette?.value['--mobile-workspace-surface']
  if (glass.value && surface && accent && /^#[0-9a-f]{6}$/i.test(accent)) {
    // The same six-percent wash as H5, without relying on CSS color-mix.
    const rgb = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16)).join(',')
    return { backgroundColor: surface, backgroundImage:
      'linear-gradient(to bottom right, rgba(' + rgb + ',0), rgba(' + rgb + ',0.06))' }
  }
  // #endif
  return undefined
})
const sendMaterial = computed(() => {
  // #ifdef APP && VUE3-VAPOR
  // Vapor fades the ink again over an already faded background. Fade only
  // the resting face and keep the disabled semantics on the action itself.
  if (glass.value && sendDisabled.value) return undefined
  // #endif
  return 'tinted' as const
})
const rows = computed(() => question.value ? Math.min(3, lines.value) : 1)
watch(question, value => { if (!value) lines.value = 1 })
function onKey(event: KeyboardEvent) {
  if (!props.enterToSend || event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (question.value.trim() && !props.busy) emit('send')
}
</script>

<template>
  <view class="composer" :class="{ 'composer--glass': glass }" :style="composerStyle">
    <view class="input" @keydown="onKey">
      <MobileField v-model="question" :field="field" label="想咨询的问题" :show-label="false" :placeholder="placeholder"
        plain multiline centered-multiline no-bottom-space :multiline-min-height="44" :multiline-rows="rows" :focus="focus && !busy"
        :maxlength="limit" :disabled="busy" :adjust-position="false" @keyboard="emit('keyboard', $event)"
        @linechange="lines = $event" @confirm="enterToSend && emit('send')" />
    </view>
    <MobileAction variant="icon" :glass-material="sendMaterial" class="send"
      :class="{ 'send--tinted': glass && !sendDisabled }" :aria-label="sendLabel || (busy ? '停止匹配' : '发送问题')"
      :disabled="sendDisabled" @click="emit('send')">
      <!-- #ifdef APP && VUE3-VAPOR -->
      <view v-if="glass && sendDisabled" class="send-rest" aria-hidden="true">
        <MobileGlassRim action tinted />
      </view>
      <!-- #endif -->
      <view class="send-face" :class="{ 'send-face--glass': glass }">
        <view v-if="busy" class="stop" />
        <view v-else class="send-arrow" aria-hidden="true">
          <view class="send-arrow-stem" />
          <view class="send-arrow-wing send-arrow-left" />
          <view class="send-arrow-wing send-arrow-right" />
        </view>
      </view>
    </MobileAction>
  </view>
</template>

<style scoped>
.composer {
  display: flex; flex-direction: row; align-items: center; min-width: 0;
  background-color: var(--mobile-workspace-search-surface);
  border-radius: 28px;
  border: 1px solid var(--mobile-workspace-line);
  padding: 5px 5px 5px 15px;
  --mobile-field-background: transparent;
}
.input {
  flex: 1;
  min-width: 0;
  /* Harmony centres the shorter editor inside the touch area. Applying the
     11px inset inside a 23px TextArea leaves just 1px for its caret. */
  /* #ifndef APP-HARMONY && VUE3-VAPOR */
  --mobile-field-plain-inset: 11px;
  /* #endif */
}
.send.mobile-action { display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 44px; height: 44px; padding: 0; border-radius: 22px; background-color: transparent; }
.send.mobile-action.mobile-action--disabled { background-color: transparent; }
.send-face { display: flex; align-items: center; justify-content: center; background-color: var(--mobile-workspace-accent); width: 40px; height: 40px; border-radius: 20px; }
/* Symmetric strokes avoid the platform font baseline shifting a rotated glyph. */
.send-arrow { position: relative; flex-shrink: 0; width: 16px; height: 20px; }
.send-arrow-stem, .send-arrow-wing { position: absolute; border-radius: 1px; background-color: var(--mobile-workspace-on-accent, #fff); }
.send-arrow-stem { left: 7px; top: 1px; width: 2px; height: 19px; }
.send-arrow-wing { top: 3px; width: 10px; height: 2px; }
.send-arrow-left { left: 0; transform: rotate(-45deg); }
.send-arrow-right { right: 0; transform: rotate(45deg); }
.stop { width: 14px; height: 14px; border-radius: 3px; background-color: var(--mobile-workspace-on-accent); }
/* #ifdef APP && VUE3-VAPOR */
.composer--glass { box-shadow: 0 3px 12px rgba(17,42,50,.06); }
.send.mobile-action.send--tinted { background-color: var(--mobile-workspace-accent); }
.send-rest {
  position: absolute; top: 0; left: 0; right: 0; bottom: 0;
  border-radius: 22px; background-color: var(--mobile-workspace-accent);
  opacity: .4; pointer-events: none;
}
.send-face--glass { background-color: transparent; }
/* #endif */
/* #ifdef H5 */
.composer--glass {
  background-image: linear-gradient(155deg, var(--mobile-workspace-surface), color-mix(in srgb, var(--mobile-workspace-accent) 6%, var(--mobile-workspace-surface)));
}
@media (prefers-reduced-motion: no-preference) {
  .composer--glass { transition: border-color 160ms, box-shadow 180ms; }
  .composer--glass .send-face { transition: scale 230ms cubic-bezier(.2,.88,.23,1.14); }
  .composer--glass .send:not([data-glass-paint],.mobile-action--disabled):active .send-face { scale: .92; }
}
.composer--glass .send[data-material="tinted"] { background-color: var(--mobile-workspace-accent); }
.composer--glass .send[data-glass-paint] .send-face { background: transparent; box-shadow: none; }
.send-face {
  background-image: linear-gradient(145deg, rgba(255,255,255,.18), transparent 55%, rgba(0,0,0,.08));
  box-shadow: inset 0 1px 2px rgba(255,255,255,.35);
}
.composer { box-shadow: 0 3px 12px rgba(17,42,50,.06); }
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .send-face, .composer { box-shadow: none; background-image: none; }
}
/* #endif */
</style>
