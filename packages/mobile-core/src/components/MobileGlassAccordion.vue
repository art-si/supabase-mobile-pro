<script setup lang="ts">
import { computed } from 'vue'
import MobileAction from './MobileAction.vue'
import MobileIcon from './MobileIcon.vue'
import { useControlGlass } from '../display-settings'
// #ifdef H5
import { onMounted, ref, watchEffect } from 'vue'
import { elementOf, type ElementTarget } from '../form-focus'
import { glassRenderer } from '../web-glass-provider'
// #endif

const glass = useControlGlass()
const props = defineProps<{ items: readonly { id:string; title:string; content:string; separator?:string; disabled?:boolean }[]; tiles?:boolean }>()
const opened = defineModel<string>({ default:'' })
const available = computed(() => props.items.filter(item => !item.disabled))
const index = computed(() => available.value.findIndex(item => item.id === opened.value))
function step(delta:number) {
  const target = available.value[index.value + delta]
  if (index.value >= 0 && target) opened.value = target.id
}

// #ifdef H5
const host = ref<ElementTarget>()
onMounted(() => {
  const root = elementOf(host.value)
  if (!root) return
  watchEffect(cleanup => {
    const tiles = !!props.tiles
    if (!glass.value) return
    let disposed = false
    let release: (() => void) | undefined
    cleanup(() => { disposed = true; release?.() })
    void glassRenderer.accordion().then(bind => {
      if (!disposed && root.isConnected) release = bind(root, tiles)
    }).catch(() => { /* Static panels remain operable if the animation chunk is unavailable. */ })
  }, { flush:'post' })
})
function closeOnEscape(event:KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented && opened.value && !props.tiles) {
    event.preventDefault()
    event.stopPropagation()
    opened.value = ''
  }
}
// #endif
</script>

<template>
  <!-- #ifdef H5 -->
  <view ref="host" class="glass-fold" data-glass-accordion=""
    :class="{ 'glass-fold--tiles': tiles, 'glass-fold--lit': glass }" @keydown="closeOnEscape">
    <template v-if="tiles">
      <view v-for="item in items" :key="item.id" class="glass-fold__tile" :data-glass-accordion-item="item.id"
        :data-open="opened === item.id ? '' : undefined">
        <MobileAction class="glass-fold__trigger" block wrap :disabled="item.disabled" :aria-expanded="opened === item.id"
          @click="opened = opened === item.id ? '' : item.id">
          <text class="glass-fold__title">{{ item.title }}</text>
          <view class="glass-fold__arrow"><MobileIcon name="chevron-down" size="16px" tone="muted" /></view>
        </MobileAction>
        <view data-glass-accordion-panel="" class="glass-fold__answer" :inert="opened !== item.id || undefined">
          <view class="glass-fold__body"><text>{{ item.content }}</text><slot :item="item" /></view>
        </view>
      </view>
    </template>
    <template v-else>
      <view class="glass-fold__steps" :class="{ 'glass-fold__shown':index >= 0 }" :inert="index < 0 || undefined">
        <MobileAction data-glass-accordion-control="" class="glass-fold__control" variant="icon" aria-label="上一项"
          :disabled="index <= 0" @click="step(-1)"><MobileIcon name="chevron-up" size="20px" /></MobileAction>
        <MobileAction data-glass-accordion-control="" class="glass-fold__control" variant="icon" aria-label="下一项"
          :disabled="index < 0 || index >= available.length-1" @click="step(1)"><MobileIcon name="chevron-down" size="20px" /></MobileAction>
      </view>
      <view class="glass-fold__list" role="list">
        <view v-for="item in items" :key="item.id" class="glass-fold__piece" role="listitem"
          :data-glass-accordion-item="item.id" :data-disabled="item.disabled ? '' : undefined" :data-open="opened === item.id ? '' : undefined">
          <view data-glass-accordion-clip="" class="glass-fold__clip">
            <view data-glass-accordion-heading="" class="glass-fold__label">
              <MobileAction class="glass-fold__head" :disabled="item.disabled" :aria-expanded="opened === item.id" @click="opened = item.id">
                <MobileIcon name="plus-circle" size="24px" />
                <text class="glass-fold__title">{{ item.title }}</text>
              </MobileAction>
            </view>
            <view data-glass-accordion-panel="" class="glass-fold__detail" tabindex="-1" :inert="opened !== item.id || undefined">
              <view class="glass-fold__content">
                <text><text class="glass-fold__title">{{ item.title }}{{ item.separator ?? '。' }}</text>{{ item.content }}</text>
                <slot :item="item" />
              </view>
            </view>
          </view>
        </view>
      </view>
      <view class="glass-fold__close" :class="{ 'glass-fold__shown':index >= 0 }" :inert="index < 0 || undefined">
        <MobileAction data-glass-accordion-control="" class="glass-fold__control" variant="icon" aria-label="收起面板" @click="opened = ''">
          <MobileIcon name="close" size="20px" />
        </MobileAction>
      </view>
    </template>
  </view>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <view class="glass-fold" :class="{ 'glass-fold--tiles': tiles, 'glass-fold--lit': glass }">
    <view v-for="item in items" :key="item.id" class="glass-fold__piece" :class="{ 'glass-fold__piece--tile':tiles }">
      <MobileAction class="glass-fold__head" block wrap :disabled="item.disabled" :aria-expanded="opened === item.id"
        @click="opened = opened === item.id ? '' : item.id">
        <view class="glass-fold__arrow" :class="{ 'glass-fold__arrow--close': !tiles && opened === item.id, 'glass-fold__arrow--up': tiles && opened === item.id }"><MobileIcon :name="tiles ? 'chevron-down' : 'plus-circle'" size="22px" /></view>
        <text class="glass-fold__title">{{ item.title }}</text>
      </MobileAction>
      <view v-if="opened === item.id" class="glass-fold__detail">
        <text class="glass-fold__copy">{{ item.content }}</text>
        <slot :item="item" />
      </view>
    </view>
    <view v-if="!tiles && index >= 0" class="glass-fold__steps">
      <MobileAction variant="link" :disabled="index <= 0" @click="step(-1)">上一项</MobileAction>
      <MobileAction variant="link" @click="opened = ''">收起面板</MobileAction>
      <MobileAction variant="link" :disabled="index >= available.length-1" @click="step(1)">下一项</MobileAction>
    </view>
  </view>
  <!-- #endif -->
</template>
<style scoped>
.glass-fold__title { color:var(--mobile-workspace-ink); font-size:16px; font-weight:500; }
/* #ifndef H5 */
.glass-fold,.glass-fold__piece { display:flex; flex-direction:column; }
.glass-fold__piece { border-radius:28px; background-color:var(--mobile-workspace-surface); margin:6px 0; }
.glass-fold__piece--tile { border-radius:18px; margin:1px 0; }
.glass-fold__head.mobile-action,.glass-fold__steps { display:flex; flex-direction:row; align-items:center; justify-content:space-between; min-height:48px; padding:0 16px; }
.glass-fold__detail { padding:0 16px 16px; }
.glass-fold__copy { color:var(--mobile-workspace-muted); font-size:16px; line-height:24px; }
.glass-fold__head.mobile-action { min-height:56px; justify-content:flex-start; }
.glass-fold__arrow { margin-right:12px; }
.glass-fold__arrow--close { transform:rotate(45deg); }
.glass-fold__arrow--up { transform:rotate(180deg); }
/* #endif */
/* #ifdef H5 */
.glass-fold {
  display:flex; position:relative; isolation:isolate; container-type:inline-size; width:100%; align-items:center; gap:16px;
  color:var(--mobile-workspace-ink); font-size:16px; line-height:24px; --fold-color:rgba(255,255,255,.6); --fold-rule:rgba(0,0,0,.08);
}
:global(.mobile-appearance-dark .glass-fold) { --fold-color:rgba(0,0,0,.6); --fold-rule:rgba(255,255,255,.26); }
.glass-fold__piece,.glass-fold__tile { position:relative; background:var(--mobile-workspace-surface); }
.glass-fold--lit :is(.glass-fold__piece,.glass-fold__tile) {
  background:var(--fold-color); -webkit-backdrop-filter:blur(10.25px) saturate(1.5); backdrop-filter:blur(10.25px) saturate(1.5);
}
.glass-fold__piece { width:fit-content; max-width:100%; border-radius:28px; box-shadow:0 0 0 1px var(--fold-rule),0 1px 2px #0001; }
.glass-fold__list,.glass-fold__steps { display:flex; flex-direction:column; align-items:flex-start; gap:12px; }
.glass-fold__list { min-width:0; max-width:calc(100% - 52px); }
.glass-fold__clip { position:relative; overflow:hidden; width:100%; height:100%; border-radius:inherit; }
.glass-fold__label { display:flex; width:max-content; border-radius:inherit; }
.glass-fold__piece[data-open] .glass-fold__label,.glass-fold__detail { position:absolute; inset-inline-start:0; top:0; }
.glass-fold__head.mobile-action {
  display:flex; width:max-content; max-width:min(400px,100cqw - 104px); padding:0 32px 0 16px; gap:14px;
  height:56px; margin:0; border-radius:inherit; background:transparent; transform-origin:left; align-items:center;
}
.glass-fold__head .glass-fold__title { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.glass-fold__piece[data-open] .glass-fold__head { opacity:0; visibility:hidden; pointer-events:none; }
.glass-fold__detail { width:max-content; max-width:min(400px,100cqw - 104px); border-radius:inherit; visibility:hidden; outline:none; }
.glass-fold__piece[data-open] .glass-fold__detail { position:relative; visibility:visible; }
.glass-fold__content { display:flex; flex-direction:column; gap:12px; padding:28px; text-wrap:pretty; overflow-wrap:anywhere; opacity:0; }
.glass-fold__piece[data-open] .glass-fold__content { opacity:1; }
.glass-fold__steps,.glass-fold__close { flex-shrink:0; gap:20px; opacity:0; pointer-events:none; }
.glass-fold__close { position:absolute; top:0; right:0; }
.glass-fold__shown { opacity:1; pointer-events:auto; }
.glass-fold__control.mobile-action { height:36px; width:36px; min-width:36px; min-height:36px; border-radius:50%; padding:0; }
.glass-fold--lit .glass-fold__control.mobile-action {
  background:var(--fold-color); backdrop-filter:blur(10.25px) saturate(1.5);
  box-shadow:inset 0 0 0 1px var(--fold-rule),var(--lens-rim),0 3px 8px #0001; color:var(--mobile-workspace-ink);
}
.glass-fold__control.mobile-action::before { content:""; position:absolute; inset:-4px; }
.glass-fold__control.mobile-action[aria-disabled=true] { opacity:.4; }
.glass-fold__head:focus-visible,.glass-fold__detail:focus-visible { outline:2px solid #3291ff; outline-offset:-2px; }
.glass-fold--tiles { flex-direction:column; align-items:stretch; gap:0; }
.glass-fold__tile { padding:0 24px; border:1px solid var(--fold-rule); box-shadow:0 1px 2px #0001; }
.glass-fold__tile:first-child,.glass-fold__tile[data-open] + .glass-fold__tile { border-top-left-radius:18px; border-top-right-radius:18px; }
.glass-fold__tile:last-child,.glass-fold__tile:has(+ [data-open]) { border-bottom-left-radius:18px; border-bottom-right-radius:18px; }
.glass-fold__tile[data-open] { margin:10px 0; border-radius:18px; }
.glass-fold__tile:not([data-open]) + .glass-fold__tile:not([data-open]) { margin-top:-1px; }
.glass-fold__trigger.mobile-action { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:10px 0; min-height:44px; background:transparent; }
.glass-fold__trigger .glass-fold__title { font-weight:600; line-height:24px; }
.glass-fold__tile[data-open] .glass-fold__arrow { transform:rotate(180deg); }
.glass-fold__answer { overflow:hidden; }
.glass-fold__body { line-height:26px; padding-bottom:10px; overflow-wrap:anywhere; opacity:.7; }
.glass-fold__tile:not([data-open]) .glass-fold__answer { visibility:hidden; }
.glass-fold__tile:not([data-open]) .glass-fold__body { opacity:0; }
.glass-fold:not([data-glass-fold-bound]) .glass-fold__tile:not([data-open]) .glass-fold__answer { height:0; }
@media (prefers-reduced-motion:no-preference) {
  .glass-fold--lit .glass-fold__head { transition:opacity .3s ease-out .2s,scale .3s ease-out .2s,visibility 0s; }
  .glass-fold--lit [data-open] .glass-fold__head { scale:.9; transition:opacity .15s ease-out,scale .15s ease-out,visibility 0s .15s; }
  .glass-fold--lit .glass-fold__detail { transition:visibility .45s; }
  .glass-fold--lit .glass-fold__content { translate:0 16px; transition:opacity .15s ease-out,translate .15s ease-out; }
  .glass-fold--lit [data-open] .glass-fold__content { translate:0 0; transition-duration:.4s; transition-delay:.15s; }
  .glass-fold--lit :is(.glass-fold__steps,.glass-fold__close) { scale:.9; transition:opacity .15s ease-out,scale .15s ease-out; }
  .glass-fold--lit .glass-fold__shown { scale:1; transition-duration:.25s,.15s; }
  .glass-fold--lit .glass-fold__answer { transition:visibility .7s; }
  .glass-fold--lit .glass-fold__body { transition:opacity .3s cubic-bezier(.22,1,.36,1),filter .3s cubic-bezier(.22,1,.36,1); }
  .glass-fold--lit .glass-fold__tile:not([data-open]) .glass-fold__body { filter:blur(2px); }
  .glass-fold--lit .glass-fold__arrow { transition:transform .2s; }
}
/* #endif */
</style>
