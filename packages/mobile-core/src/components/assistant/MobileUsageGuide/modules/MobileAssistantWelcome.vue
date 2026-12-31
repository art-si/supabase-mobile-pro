<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import MobileInlineLabel from '../../../forms/MobileInlineLabel/index.vue'
// #ifdef APP-HARMONY
import { useSystemInsets } from '../../../../composables/layout/system-insets'
const insets = useSystemInsets()
// #endif

const compact = computed(() => {
  // #ifdef APP-HARMONY
  const height = Number.parseFloat(insets.value['--mobile-window-height'] || '0')
  return height > 0 && height <= 700
  // #endif
  // #ifndef APP-HARMONY
  return false
  // #endif
})

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
defineEmits<{ browse: [key: string]; ask: [text: string] }>()
const props = defineProps<{
  greeting: string
  prompt: string
  artwork: string
  groupLabel: string
  groups: readonly { key: string; label: string; icon: string; color?: string; tone?: string }[]
  starters: readonly { text: string; icon: string }[]
  question: string
}>()
const start = ref(0)
watch(() => props.starters, () => { start.value = 0 })
const examples = computed(() => {
  const list = props.starters
  return list.slice(0, 3).map((_, i) => list[(start.value + i) % list.length])
})
function shuffle() {
  start.value = (start.value + 3) % props.starters.length
}
</script>

<template>
  <view id="ai-welcome" class="welcome">
    <view class="welcome-hero" :class="{ 'welcome-hero--compact': compact }">
      <image class="artwork" :src="artwork" mode="aspectFit" aria-hidden="true" alt="" />
      <view class="welcome-intro" role="heading" aria-level="2">
        <text class="hello">{{ greeting }}</text>
        <text class="prompt" :class="{ 'prompt--compact': compact }">{{ prompt }}</text>
      </view>
    </view>
    <view class="group-strip" :class="{ 'group-strip--compact': compact }" role="group" :aria-label="groupLabel">
      <MobileAction v-for="entry in groups" :key="entry.key" class="group-action" :aria-label="entry.label"
        @click="$emit('browse', entry.key)">
        <view class="group-symbol" :class="'group-symbol--' + entry.tone">
          <MobileIcon :name="entry.icon"
            size="22px" :color="entry.color || 'var(--mobile-workspace-accent)'" />
        </view>
        <text class="group-name">{{ entry.label }}</text>
      </MobileAction>
    </view>
    <view class="starter-head" :class="{ 'starter-head--compact': compact }">
      <text class="starter-heading" role="heading" aria-level="3">试试这样问</text>
      <MobileAction v-if="starters.length > 3" variant="link" class="shuffle" aria-label="换一组" @click="shuffle">
        <MobileInlineLabel icon="refresh" label="换一组" label-tone="muted" icon-size="15px" icon-color="var(--mobile-workspace-muted)" />
      </MobileAction>
    </view>
    <view class="starters" aria-live="polite">
      <MobileAction v-for="example in examples" :key="example.text" class="suggestion mobile-card-surface" :aria-label="example.text" wrap block
        :aria-pressed="question === example.text" :class="{ chosen: question === example.text, 'suggestion--compact': compact }"
        @click="$emit('ask', example.text)">
        <view class="symbol"><MobileIcon :name="example.icon" size="20px" color="var(--mobile-workspace-accent)" /></view>
        <text class="suggestion-text">{{ example.text }}</text>
        <view class="symbol">
          <MobileIcon v-if="question === example.text" name="check" size="20px" color="var(--mobile-workspace-accent)" />
          <view v-else class="diagonal"><MobileIcon name="arrow-right" size="17px" color="var(--mobile-workspace-muted)" /></view>
        </view>
      </MobileAction>
    </view>
  </view>
</template>

<style scoped lang="scss">
.welcome { display: flex; flex-direction: column; padding: 0 0 16px; }
.welcome-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 176px;
  box-sizing: border-box;
  /* #ifndef APP */
  min-height: clamp(136px, 23dvh, 228px);
  /* #endif */
}
.artwork {
  position: absolute; right: 0; width: 53%; height: 100%; max-width: 264px; top: 0;
}
.welcome-intro { position: relative; display: flex; flex-direction: column; align-items: flex-start; width: 62%; }
.hello { color: var(--mobile-workspace-accent); font-size: var(--mobile-type-heading); font-weight: 600; line-height: 1.5; }
.prompt { color: var(--mobile-workspace-ink); font-size: 27px; font-weight: 700; line-height: 1.4; margin-top: 4px; }
.group-strip {
  display: flex; flex-direction: row; justify-content: space-around;
  background: var(--mobile-workspace-surface);
  border-radius: 24px;
  padding: 12px 4px;
}
.group-action.mobile-action { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; min-width: 0; min-height: 68px; }
.group-symbol { display: flex; flex-direction: row; justify-content: center; align-items: center; width: 42px; height: 42px; border-radius: 15px; background-color: var(--mobile-workspace-accent-surface); }
.group-symbol--info { background-color: var(--mobile-directory-info-soft, var(--mobile-workspace-canvas)); }
.group-symbol--warning { background-color: var(--mobile-status-warning-background); }
.group-symbol--danger { background-color: var(--tms-red-soft); }
.group-name { font-size: var(--mobile-type-label); font-weight: 500; line-height: 1.45; color: var(--mobile-workspace-ink); margin-top: 7px; text-align: center; }
.starter-head { display: flex; flex-direction: row; align-items: center; justify-content: space-between; margin: 16px 0 6px; }
.starter-heading { font-size: var(--mobile-type-heading); color: var(--mobile-workspace-ink); font-weight: 600; line-height: 1.5; }
.shuffle.mobile-action {
  padding: 0; font-weight: 400; color: var(--mobile-workspace-muted); font-size: var(--mobile-type-label);
  --mobile-inline-label-color: var(--mobile-workspace-muted);
  --mobile-inline-label-size: var(--mobile-type-label);
  --mobile-inline-pair-gap: 5px;
}
.starters { display: flex; flex-direction: column; }
.suggestion.mobile-action {
  display: flex; flex-direction: row; min-height: 56px; margin-bottom: 10px; align-items: center;
  padding: 12px 16px; border-radius: 18px; background-color: var(--mobile-workspace-surface);
}
.suggestion.chosen.mobile-action { background-color: var(--mobile-workspace-accent-surface); }
.symbol, .diagonal { display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex-shrink: 0; }
.suggestion-text { flex: 1; min-width: 0; color: var(--mobile-workspace-ink); font-size: var(--mobile-type-action); font-weight: 400; line-height: 1.55; margin: 0 10px; text-align: left; }
.diagonal { width: 17px; height: 17px; transform: rotate(-45deg); }
/* #ifdef APP-HARMONY */
// Reserve the OS bars and the pinned composer on shorter displays.
.welcome-hero--compact { min-height: 108px; }
.prompt--compact { font-size: 23px; }
.group-strip--compact { padding: 6px 2px; }
.starter-head--compact { margin: 4px 0; }
.suggestion--compact.mobile-action {
  box-sizing: border-box; min-height: 50px; margin-bottom: 8px; padding: 0 16px;
}
/* #endif */
/* #ifdef MP-WEIXIN */
/* Reserve the menu capsule above the sheet without hiding the third prompt. */
.welcome-hero { min-height: 130px; }
.starter-head { margin: 8px 0 4px; }
.group-strip { padding: 8px 4px; }
.suggestion.mobile-action { min-height: 52px; margin-bottom: 8px; padding: 10px 14px; }
/* #endif */
/* #ifdef H5 */
.welcome {
  .group-strip, .suggestion.mobile-action { box-shadow: 0 2px 8px rgba(28,65,62,.035), inset 0 0 0 1px var(--mobile-glass-line,transparent); }
}
@media (max-width: 360px), (max-height: 700px) {
  .welcome-hero { min-height: 128px; }
  .prompt { font-size: 23px; }
  .starter-head { margin-top: 9px; }
  .group-strip { padding: 8px 2px; }
  .suggestion.mobile-action { min-height: 50px; padding: 9px 16px; }
}
@media (max-width: 325px) {
  .suggestion.mobile-action { padding: 9px 12px; }
  .suggestion-text { margin: 0 6px; font-size: var(--mobile-type-name); }
}
@media (max-height: 610px) {
  .welcome-hero { min-height: 82px; }
  .group-strip { padding-block: 4px; }
  .starter-head { margin: 2px 0; }
  .suggestion.mobile-action { min-height: 46px; padding-block: 6px; margin-bottom: 6px; }
}
@media (max-height: 470px) and (orientation: landscape) {
  .welcome-hero { display: none; }
  .group-strip { margin-top: 12px; }
  .starter-head { margin: 4px 0; }
}
@media (prefers-contrast: more) { .artwork { opacity: .55; } }
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .welcome .group-strip, .welcome .suggestion.mobile-action { box-shadow: none; outline: 1px solid var(--mobile-workspace-line); }
}
/* #endif */
</style>
