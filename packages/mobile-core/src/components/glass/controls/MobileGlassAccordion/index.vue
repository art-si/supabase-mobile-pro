<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { revealControl } from '../../../../composables/forms/form-focus'
import MobileAction from '../../../actions/MobileAction/index.vue'
import MobileIcon from '../../../base/MobileIcon/index.vue'
import { useControlGlass } from '../../../../stores/appearance/display-settings'
// #ifdef H5
import { getCurrentInstance, onMounted, ref, watch, watchEffect } from 'vue'
import { elementOf, tabStops, type ElementTarget } from '../../../../composables/forms/form-focus'
import { glassRenderer } from '../../../../utils/glass/web/render/web-glass-provider'
// #endif

const glass = useControlGlass()
const props = defineProps<{ items: readonly { id:string; title:string; content:string; separator?:string; disabled?:boolean; icon?:string; iconColor?:string; meta?:string; subtitle?:string; tone?:'warning' }[]; tiles?:boolean; keepMounted?:boolean; listLabel?:string }>()
const opened = defineModel<string>({ default:'' })
const available = computed(() => props.items.filter(item => !item.disabled))
const index = computed(() => available.value.findIndex(item => item.id === opened.value))
function step(delta:number) {
  const target = available.value[index.value + delta]
  if (index.value >= 0 && target) opened.value = target.id
}

// #ifdef APP && VUE3-VAPOR
import { useNativeAccordion } from '../../../../composables/glass/controls/native-glass-accordion'
const { id:nativeId, ink, icons, arrow, frames, titleLimit, cardLimit, controls, surface, face, panel } =
  useNativeAccordion(props,() => opened.value,() => glass.value)
// #endif

// #ifdef H5
const host = ref<ElementTarget>()
const foldId = 'glass-fold-' + getCurrentInstance()?.uid
onMounted(() => {
  const root = elementOf(host.value)
  if (!root) return
  // Vue keeps both faces mounted. During a visibility transition the first
  // focus() can run while the new face is still hidden. Retry on the next
  // paint only if focus has not moved to another control in the meantime.
  watch(opened, (next, previous, cleanup) => {
    const from = document.activeElement
    if (props.tiles || !from || from.closest('[data-glass-accordion]') !== root) return
    if (next && !from.closest('[data-glass-accordion-heading]')) return
    const i = props.items.findIndex(item => item.id === (next || previous))
    const target = document.getElementById(foldId + (next ? '-panel-' : '-trigger-') + i)
    if (!target) return
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement
      if (target.isConnected && (active === from || active === document.body)) {
        target.focus({ preventScroll:true })
      }
    })
    cleanup(() => cancelAnimationFrame(frame))
  })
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

async function revealField(id:string, prefer?:string, scrollBodyId?:string) {
  await nextTick()
  const item = opened.value
  if (!item) return
  // #ifdef H5
  const root = elementOf(host.value)
  const field = root?.querySelector<HTMLElement>('#'+CSS.escape(id))
  const panel = field?.closest<HTMLElement>('[data-glass-accordion-panel]')
  if (field && panel) {
    // A field near the end of an opening tile can already exist but still
    // be clipped. Let it enter the live region, and do not steal focus if
    // the person already closed the tile or moved to a different control.
    const previous = document.activeElement
    const deadline = performance.now() + 850
    let cancelled = false
    await new Promise<void>(resolve => {
      function ready() {
        const active = document.activeElement
        if (!field?.isConnected || opened.value !== item || (active !== previous && active !== document.body)) {
          cancelled = true
          resolve()
        } else if (!panel!.style.height || performance.now() >= deadline) resolve()
        else requestAnimationFrame(ready)
      }
      requestAnimationFrame(ready)
    })
    if (cancelled) return
  }
  // #endif
  // A grouped field may put tabindex=-1 on a Uni-app view, which can be
  // nonfocusable even though the DOM attribute exists. Prefer its real action.
  // #ifdef H5
  if (field) {
    const previousFocus = document.activeElement
    // Center the entire group (label, controls and validation message) after
    // the spring has released the panel height. Centering a child earlier can
    // scroll the clipping element itself, leaving its label out of reach.
    const group = field.closest<HTMLElement>('.mobile-field')
    const anchor = group && panel?.contains(group) ? group : field
    if (panel) panel.scrollTop = 0
    anchor.scrollIntoView({block:'center',inline:'nearest'})
    if (opened.value !== item || !field.isConnected || field.closest('[inert],[aria-hidden="true"]')) return
    if (document.activeElement !== previousFocus && document.activeElement !== document.body) return
    const candidates = tabStops(field)
    const self = field.tabIndex >= 0 && !field.matches(':disabled,[aria-disabled="true"]') ? field : undefined
    const target = (prefer ? candidates.find(control => control.matches(prefer)) : undefined) ?? candidates[0] ?? self
    if (target) {
      target.focus({preventScroll:true})
      return
    }
  }
  // #endif
  await revealControl(id,{scrollBodyId,when:() => opened.value === item})
}
defineExpose({ revealField })
</script>

<template>
  <!-- #ifdef H5 -->
  <!-- GlassAccordion icons, MIT. See vendor/liquid-glass/LICENSE. -->
  <view ref="host" class="glass-fold" data-glass-accordion="" :data-glass-accordion-rich="tiles && !!$slots.default ? '' : undefined"
    :class="{ 'glass-fold--tiles': tiles, 'glass-fold--lit': glass }" @keydown="closeOnEscape">
    <template v-if="tiles">
      <view v-for="(item, i) in items" :key="item.id" class="glass-fold__tile" :data-glass-accordion-item="item.id" :data-accordion-tone="item.tone"
        :data-open="opened === item.id ? '' : undefined">
        <MobileAction :id="foldId + '-trigger-' + i" :aria-controls="foldId + '-panel-' + i"
          class="glass-fold__trigger" :aria-label="$slots.heading || item.subtitle || item.meta ? item.title : undefined" block wrap native-button-keys :disabled="item.disabled" :aria-expanded="opened === item.id"
          @click="opened = opened === item.id ? '' : item.id">
          <view class="glass-fold__title-row">
            <slot name="heading" :item="item">
              <MobileIcon v-if="item.icon" :name="item.icon" :color="item.iconColor" :size="18" aria-hidden="true" />
              <view class="glass-fold__labels">
                <text class="glass-fold__title">{{ item.title }}</text>
                <text v-if="item.subtitle" class="glass-fold__subtitle">{{ item.subtitle }}</text>
              </view>
            </slot>
          </view>
          <text v-if="item.meta" class="glass-fold__meta">{{ item.meta }}</text>
          <view class="glass-fold__arrow"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg></view>
        </MobileAction>
        <view :id="foldId + '-panel-' + i" role="region" :aria-labelledby="foldId + '-trigger-' + i"
          data-glass-accordion-panel="" class="glass-fold__answer" :inert="opened !== item.id || undefined">
          <view class="glass-fold__body"><text v-if="item.content">{{ item.content }}</text><slot :item="item" /></view>
        </view>
      </view>
    </template>
    <template v-else>
      <view class="glass-fold__steps" :class="{ 'glass-fold__shown':index >= 0 }" :inert="index < 0 || undefined">
        <view class="glass-fold__step">
          <MobileAction data-glass-accordion-control="" :glass-pull="false" :glass-material="glass ? 'clear' : undefined" class="glass-fold__control" variant="icon" aria-label="上一项"
            :aria-disabled="index <= 0" @click="step(-1)"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6" /></svg></MobileAction>
        </view>
        <view class="glass-fold__step">
          <MobileAction data-glass-accordion-control="" :glass-pull="false" :glass-material="glass ? 'clear' : undefined" class="glass-fold__control" variant="icon" aria-label="下一项"
            :aria-disabled="index < 0 || index >= available.length-1" @click="step(1)"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg></MobileAction>
        </view>
      </view>
      <view class="glass-fold__list" role="list" :aria-label="listLabel">
        <view v-for="(item, i) in items" :key="item.id" class="glass-fold__piece" role="listitem"
          :data-glass-accordion-item="item.id" :data-disabled="item.disabled ? '' : undefined" :data-open="opened === item.id ? '' : undefined">
          <view data-glass-accordion-clip="" class="glass-fold__clip">
            <view data-glass-accordion-heading="" class="glass-fold__label">
              <MobileAction :id="foldId + '-trigger-' + i" :aria-controls="foldId + '-panel-' + i"
                class="glass-fold__head" :disabled="item.disabled" :aria-expanded="opened === item.id" @click="opened = item.id">
                <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M8 12h8M12 8v8" /></svg>
                <text class="glass-fold__title">{{ item.title }}</text>
              </MobileAction>
            </view>
            <view :id="foldId + '-panel-' + i" role="region" :aria-labelledby="foldId + '-trigger-' + i"
              data-glass-accordion-panel="" class="glass-fold__detail" tabindex="-1" :inert="opened !== item.id || undefined">
              <view class="glass-fold__content">
                <text><text class="glass-fold__title">{{ item.title }}{{ item.separator ?? '。' }}</text>{{ item.content }}</text>
                <slot :item="item" />
              </view>
            </view>
          </view>
        </view>
      </view>
      <view class="glass-fold__close" :class="{ 'glass-fold__shown':index >= 0 }" :inert="index < 0 || undefined">
        <MobileAction data-glass-accordion-control="" :glass-pull="false" :glass-material="glass ? 'clear' : undefined" class="glass-fold__control" variant="icon" aria-label="收起面板" @click="opened = ''">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </MobileAction>
      </view>
    </template>
  </view>
  <!-- #endif -->
  <!-- #ifdef APP && VUE3-VAPOR -->
  <view :id="nativeId" class="fold-native" :class="{ 'fold-native--pills':!tiles }">
    <template v-if="tiles">
      <view v-for="(item,i) in items" :key="item.id" class="fold-native__tile" :class="{ 'fold-native__tile--warning': item.tone === 'warning' }" :style="surface(i)">
        <MobileAction class="fold-native__trigger" :aria-label="$slots.heading || item.subtitle || item.meta ? item.title : undefined" block wrap :disabled="item.disabled" :aria-expanded="opened === item.id"
          :aria-controls="nativeId+'-body-'+i" @click="opened = opened === item.id ? '' : item.id">
          <view class="fold-native__title-row">
            <slot name="heading" :item="item">
              <MobileIcon v-if="item.icon" :name="item.icon" :color="item.iconColor" :size="18" aria-hidden="true" />
              <view class="fold-native__labels" :class="{ 'fold-native__label--after-icon': item.icon }">
                <text class="fold-native__label" :style="{color:ink}">{{ item.title }}</text>
                <text v-if="item.subtitle" class="fold-native__subtitle" :style="{color:ink}">{{ item.subtitle }}</text>
              </view>
            </slot>
          </view>
          <text v-if="item.meta" class="fold-native__meta" :style="{color:ink}">{{ item.meta }}</text>
          <image class="fold-native__arrow" :src="arrow(i)" />
        </MobileAction>
        <view class="fold-native__panel" :class="{ 'fold-native__panel--inactive': opened !== item.id }" :aria-hidden="opened !== item.id"
          :style="panel(i)">
          <view :id="nativeId+'-body-'+i" class="fold-native__answer" :style="{opacity:frames[i]?.content ?? Number(opened === item.id)}">
            <text v-if="item.content" class="fold-native__copy" :style="{color:ink}">{{ item.content }}</text>
            <slot :item="item" />
          </view>
        </view>
      </view>
    </template>
    <template v-else>
      <view class="fold-native__side">
        <view v-for="delta in [-1,1]" :key="delta" class="fold-native__control" :style="controls">
          <MobileAction class="fold-native__hit" :aria-label="delta < 0 ? '上一项' : '下一项'"
            :disabled="index < 0 || index+delta < 0 || index+delta >= available.length" @click="step(delta)">
            <view class="fold-native__disc" :style="surface(-1,index+delta < 0 || index+delta >= available.length)">
              <image class="fold-native__icon" :src="delta < 0 ? icons.previous : icons.next" />
            </view>
          </MobileAction>
        </view>
      </view>
      <view class="fold-native__list">
        <view v-for="(item,i) in items" :key="item.id" class="fold-native__pill"
          :style="surface(i)">
          <view :class="{ 'fold-native__inactive':opened === item.id }" :style="face(i,true,opened === item.id)" :aria-hidden="opened === item.id">
            <view :id="nativeId+'-head-'+i" :style="{maxWidth:titleLimit}">
              <MobileAction class="fold-native__heading" :disabled="item.disabled" :aria-expanded="opened === item.id"
                :aria-controls="nativeId+'-body-'+i" @click="opened = item.id">
                <image class="fold-native__plus" :src="icons.plus" />
                <text class="fold-native__title fold-native__truncate" :style="{color:ink}">{{ item.title }}</text>
              </MobileAction>
            </view>
          </view>
          <view :class="{ 'fold-native__inactive':opened !== item.id }" :style="face(i,false,opened === item.id)" :aria-hidden="opened !== item.id">
            <view :id="nativeId+'-body-'+i" class="fold-native__detail" :style="{maxWidth:cardLimit}">
              <text class="fold-native__paragraph" :style="{color:ink}"><text class="fold-native__title" :style="{color:ink}">{{ item.title }}{{ item.separator ?? '。' }}</text>{{ item.content }}</text>
              <slot :item="item" />
            </view>
          </view>
        </view>
      </view>
      <view class="fold-native__close" :style="controls">
        <MobileAction class="fold-native__hit" aria-label="收起面板" :disabled="index < 0" @click="opened = ''">
          <view class="fold-native__disc" :style="surface(-1)"><image class="fold-native__icon" :src="icons.close" /></view>
        </MobileAction>
      </view>
    </template>
  </view>
  <!-- #endif -->
  <!-- #ifndef H5 -->
  <!-- #ifndef APP && VUE3-VAPOR -->
  <view class="glass-fold" :class="{ 'glass-fold--tiles': tiles, 'glass-fold--lit': glass }">
    <view v-for="item in items" :key="item.id" class="glass-fold__piece" :class="{ 'glass-fold__piece--tile':tiles, 'glass-fold__piece--warning':item.tone==='warning' }">
      <MobileAction class="glass-fold__head" :aria-label="$slots.heading || item.subtitle || item.meta ? item.title : undefined" block wrap :disabled="item.disabled" :aria-expanded="opened === item.id"
        @click="opened = opened === item.id ? '' : item.id">
        <view v-if="!tiles" class="glass-fold__arrow" :class="{ 'glass-fold__arrow--close': opened === item.id }"><MobileIcon name="plus-circle" size="22px" /></view>
        <view class="glass-fold__title-row">
          <slot name="heading" :item="item">
            <MobileIcon v-if="tiles && item.icon" :name="item.icon" :color="item.iconColor" :size="18" aria-hidden="true" />
            <view class="glass-fold__labels">
              <text class="glass-fold__title">{{ item.title }}</text>
              <text v-if="tiles && item.subtitle" class="glass-fold__subtitle">{{ item.subtitle }}</text>
            </view>
          </slot>
        </view>
        <text v-if="tiles && item.meta" class="glass-fold__meta">{{ item.meta }}</text>
        <view v-if="tiles" class="glass-fold__arrow glass-fold__tile-arrow" :class="{ 'glass-fold__arrow--up': opened === item.id }"><MobileIcon name="chevron-down" size="16px" /></view>
      </MobileAction>
      <view v-if="keepMounted || opened === item.id" v-show="opened === item.id" class="glass-fold__detail">
        <text v-if="item.content" class="glass-fold__copy">{{ item.content }}</text>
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
  <!-- #endif -->
</template>
<style scoped>
/* #ifdef APP && VUE3-VAPOR */
.fold-native { position:relative; display:flex; flex-direction:column; width:100%; }
.fold-native--pills { flex-direction:row; align-items:center; }
.fold-native__side { width:44px; margin-left:-4px; margin-right:12px; flex-shrink:0; }
.fold-native__control,.fold-native__close { transition-property:opacity,transform; transition-timing-function:ease-out; }
.fold-native__control { margin:6px 0; }
.fold-native__close { position:absolute; right:-4px; top:-4px; }
.fold-native__hit { width:44px; height:44px; align-items:center; justify-content:center; }
.fold-native__disc { align-items:center; justify-content:center; width:36px; height:36px; border-radius:18px; border:1px solid transparent; box-shadow:0 3px 8px rgba(0,0,0,.07); }
.fold-native__icon { width:20px; height:20px; }
.fold-native__list { flex:1; align-items:flex-start; min-width:0; }
.fold-native__pill { position:relative; overflow:hidden; align-items:flex-start; border-radius:28px; box-shadow:0 1px 2px rgba(0,0,0,.08); }
.fold-native__heading { flex-direction:row; align-items:center; height:56px; padding-left:14px; padding-right:32px; }
.fold-native__plus { width:28px; height:28px; flex-shrink:0; margin-right:12px; }
.fold-native__title { font-size:16px; font-weight:500; line-height:24px; }
.fold-native__truncate { flex-shrink:1; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
.fold-native__inactive { pointer-events:none; }
.fold-native__detail { padding:28px; }
.fold-native__paragraph { font-weight:400; font-size:16px; line-height:24px; }
.fold-native__tile { padding:0 24px; border:1px solid transparent; box-shadow:0 1px 2px rgba(0,0,0,.06); }
.fold-native__tile--warning { padding:0 16px; }
.fold-native__trigger { flex-direction:row; align-items:flex-start; justify-content:space-between; padding:10px 0; min-height:24px; }
.fold-native__title-row { flex:1; min-width:0; flex-direction:row; align-items:center; }
.fold-native__label--after-icon { margin-left:8px; }
.fold-native__meta { flex-shrink:1; max-width:100px; margin-left:8px; opacity:.68; font-size:var(--mobile-type-label, 13px); line-height:22px; text-align:right; }
.fold-native__label { flex-shrink:1; font-size:var(--mobile-type-action, 15px); font-weight:600; line-height:1.5; }
.fold-native__arrow { flex-shrink:0; width:16px; height:16px; margin-left:16px; margin-top:4px; opacity:.6; }
.fold-native__labels { flex:1; min-width:0; flex-direction:column; }
.fold-native__subtitle { font-size:var(--mobile-type-label,13px); line-height:20px; opacity:.72; }
.fold-native__panel { overflow:hidden; }
.fold-native__panel--inactive { pointer-events:none; }
.fold-native__answer { flex-shrink:0; padding-bottom:10px; }
.fold-native__copy { font-size:var(--mobile-type-body, 16px); line-height:1.625; font-weight:400; opacity:.7; }
/* #endif */
.glass-fold__title { color:var(--mobile-workspace-ink); font-size:16px; font-weight:500; }
/* #ifndef APP && VUE3-VAPOR */
.glass-fold__title-row { flex:1; min-width:0; display:flex; align-items:center; gap:8px; }
.glass-fold__title-row > .glass-fold__title { min-width:0; overflow-wrap:anywhere; }
.glass-fold__labels { display:flex; flex-direction:column; min-width:0; flex:1; }
.glass-fold__subtitle { color:var(--mobile-workspace-muted); font-size:var(--mobile-type-label,.8125rem); line-height:1.45; font-weight:400; overflow-wrap:anywhere; }
.glass-fold__meta { flex:0 1 auto; max-width:34%; opacity:.68; font-size:.8125em; line-height:24px; text-align:right; overflow-wrap:anywhere; }
/* #endif */
/* #ifndef H5 */
/* #ifndef APP && VUE3-VAPOR */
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
.glass-fold__piece--tile .glass-fold__head.mobile-action { min-height:44px; gap:8px; }
.glass-fold__piece--tile .glass-fold__title { font-size:var(--mobile-type-action, 15px); }
.glass-fold__piece--warning { background-color:var(--float-soft,var(--mobile-status-warning-background,#fff2dc)); }
.glass-fold__tile-arrow { margin-right:0; flex-shrink:0; }
/* #endif */
/* #endif */
/* #ifdef H5 */
.glass-fold {
  display:flex; position:relative; isolation:isolate; container-type:inline-size; width:100%; align-items:center; gap:16px;
  color:var(--mobile-workspace-ink); font-size:16px; line-height:24px; --fold-color:rgba(255,255,255,.6); --fold-rule:rgba(0,0,0,.08);
}
.glass-fold--lit { --fold-ink:#171717; }
@supports (color:oklch(.205 0 none)) {
  .glass-fold--lit { --fold-ink:oklch(.205 0 none); }
}
:global(.mobile-appearance-dark .glass-fold) { --fold-color:var(--lens-panel,rgba(51,51,51,.7)); --fold-rule:rgba(255,255,255,.08); --fold-ink:#fff; }
.glass-fold--lit :is(.glass-fold__title,.glass-fold__head,.glass-fold__trigger,.glass-fold__detail,.glass-fold__answer) {
  color:var(--fold-ink);
}
.glass-fold__piece,.glass-fold__tile { position:relative; background:var(--mobile-workspace-surface); }
.glass-fold--lit :is(.glass-fold__piece,.glass-fold__tile) {
  background:var(--fold-color); -webkit-backdrop-filter:blur(10.25px) saturate(1.5); backdrop-filter:blur(10.25px) saturate(1.5);
}
.glass-fold__tile[data-accordion-tone="warning"] {
  --fold-warning-fill:var(--float-soft,var(--mobile-status-warning-background,#fff2dc));
  --fold-warning-ink:var(--float,var(--mobile-status-warning-color,#8a4b06));
  padding-inline:var(--mobile-space-4,16px);
  background-color:var(--fold-warning-fill);
  border-color:color-mix(in srgb,var(--fold-warning-ink) 20%,transparent);
}
.glass-fold--lit .glass-fold__tile[data-accordion-tone="warning"]:not([data-glass-paint]) {
  background-color:color-mix(in srgb,var(--fold-warning-fill) 85%,transparent);
}
.glass-fold--lit :is(.glass-fold__piece,.glass-fold__tile)[data-glass-host] {
  isolation:isolate; overflow:clip; overflow-clip-margin:3px;
}
.glass-fold--lit :is(.glass-fold__piece,.glass-fold__tile)[data-glass-paint] {
  background:transparent; border-color:transparent; box-shadow:0 1px 2px rgb(0 0 0 / 5%);
  -webkit-backdrop-filter:none; backdrop-filter:none;
}
.glass-fold__head svg,.glass-fold__arrow { flex:none; }
.glass-fold__arrow { margin-top:4px; opacity:.6; display:flex; }
.glass-fold__piece { width:fit-content; max-width:100%; border-radius:28px; box-shadow:0 0 0 1px var(--fold-rule),0 1px 2px #0001; }
.glass-fold__list,.glass-fold__steps { display:flex; flex-direction:column; align-items:flex-start; gap:12px; }
.glass-fold__list { min-width:0; max-width:calc(100% - 52px); }
.glass-fold__clip { position:relative; overflow:hidden; width:100%; height:100%; border-radius:inherit; }
.glass-fold__label { display:flex; width:max-content; border-radius:inherit; }
.glass-fold__piece[data-open] .glass-fold__label,.glass-fold__detail { position:absolute; inset-inline-start:0; top:0; }
.glass-fold__head.mobile-action {
  display:flex; width:max-content; max-width:min(400px,100cqw - 104px); padding:0 32px 0 14px; gap:12px;
  height:56px; margin:0; font-weight:500; border-radius:inherit; background:transparent; transform-origin:left; align-items:center;
}
.glass-fold__head .glass-fold__title { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.glass-fold__piece[data-open] .glass-fold__head { opacity:0; visibility:hidden; pointer-events:none; }
.glass-fold__detail { width:max-content; max-width:min(400px,100cqw - 80px); border-radius:inherit; visibility:hidden; outline:none; }
.glass-fold__piece[data-open] .glass-fold__detail { position:relative; visibility:visible; }
.glass-fold__content { font-weight:400; display:flex; flex-direction:column; gap:12px; padding:28px; text-wrap:pretty; overflow-wrap:anywhere; opacity:0; }
.glass-fold__piece[data-open] .glass-fold__content { opacity:1; }
.glass-fold__steps { flex-shrink:0; gap:20px; }
.glass-fold__step,.glass-fold__close { display:flex; flex-shrink:0; opacity:0; pointer-events:none; }
.glass-fold__close { position:absolute; top:0; right:0; }
.glass-fold__shown > .glass-fold__step,.glass-fold__close.glass-fold__shown { opacity:1; pointer-events:auto; }
.glass-fold__control.mobile-action { height:36px; width:36px; min-width:36px; min-height:36px; border-radius:50%; padding:0; }
.glass-fold--lit .glass-fold__control.mobile-action {
  /* Only the wrapper fades when the arrows become available. */
  transition-duration:0s !important;
  background:var(--fold-color); backdrop-filter:blur(10.25px) saturate(1.5);
  box-shadow:inset 0 0 0 1px var(--fold-rule),var(--lens-rim),0 3px 8px #0001; color:var(--mobile-workspace-ink);
}
.glass-fold--lit .glass-fold__control.mobile-action[data-glass-paint] { background:transparent; box-shadow:none; backdrop-filter:none; }
.glass-fold__control.mobile-action::before { content:""; position:absolute; inset:-4px; }
.glass-fold__control.mobile-action[aria-disabled=true] { opacity:.4; }
.glass-fold__head:focus-visible,.glass-fold__detail:focus-visible { outline:2px solid #3291ff; outline-offset:-2px; }
.glass-fold--tiles { flex-direction:column; align-items:stretch; gap:0; }
.glass-fold__tile { padding:0 24px; border:1px solid var(--fold-rule); box-shadow:0 1px 2px #0001; }
.glass-fold__tile:first-child,.glass-fold__tile[data-open] + .glass-fold__tile { border-top-left-radius:18px; border-top-right-radius:18px; }
.glass-fold__tile:last-child,.glass-fold__tile:has(+ [data-open]) { border-bottom-left-radius:18px; border-bottom-right-radius:18px; }
.glass-fold__tile[data-open] { margin:10px 0; border-radius:18px; }
.glass-fold__tile:not([data-open]) + .glass-fold__tile:not([data-open]) { margin-top:-1px; }
.glass-fold__trigger.mobile-action { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:10px 0; min-height:44px; font-weight:600; background:transparent; }
/* The tile already responds with the glass light. Do not dim the title
   again while uni-button holds its transient pressed class. */
.glass-fold--lit .glass-fold__tile .glass-fold__trigger.mobile-action[aria-disabled="false"]:is(:active,.mobile-action--pressed) { opacity:1; }
.glass-fold__trigger .glass-fold__title { display:block; white-space:normal; word-break:break-word; overflow:visible; font-size:var(--mobile-type-action, .9375rem); font-weight:600; line-height:1.5; }
.glass-fold__tile[data-accordion-tone="warning"] .glass-fold__trigger.mobile-action { gap:var(--mobile-space-3,12px); }
.glass-fold__title-row .mobile-icon { flex-shrink:0; }
.glass-fold__tile[data-open] .glass-fold__arrow { transform:rotate(180deg); }
.glass-fold__answer { overflow:hidden; overflow:clip; }
/* Keep the vertical reveal, allowing focus and validation outlines to
   extend into the tile padding beside a form. */
@supports (overflow:clip) {
  .glass-fold[data-glass-accordion-rich] .glass-fold__answer { overflow-x:visible; }
}
.glass-fold__body { font-size:var(--mobile-type-body, 1rem); line-height:1.625; padding-bottom:10px; overflow-wrap:anywhere; font-weight:400; color:color-mix(in oklab,currentColor 70%,transparent); }
.glass-fold__tile:not([data-open]) .glass-fold__answer { visibility:hidden; }
@supports not (color:color-mix(in oklab,currentColor 70%,transparent)) {
  .glass-fold__body { opacity:.7; }
}
.glass-fold__tile:not([data-open]) .glass-fold__body { opacity:0; }
.glass-fold:not([data-glass-fold-bound]) .glass-fold__tile:not([data-open]) .glass-fold__answer { height:0; }
/* The app-wide 0.01ms duration still defers visibility by one frame.
   A retained panel must already be focusable when its title disappears. */
@media (prefers-reduced-motion:reduce) {
  .glass-fold :is(.glass-fold__head,.glass-fold__detail,.glass-fold__answer,.glass-fold__body,.glass-fold__arrow,.glass-fold__step,.glass-fold__close) {
    transition-property:none;
  }
}
@media (prefers-reduced-motion:no-preference) {
  .glass-fold--lit { --fold-out:cubic-bezier(0,0,.2,1); --fold-standard:cubic-bezier(.4,0,.2,1); }
  .glass-fold--lit .glass-fold__head { transition:opacity .3s var(--fold-out) .2s,scale .3s var(--fold-out) .2s,visibility 0s var(--fold-out); }
  .glass-fold--lit [data-open] .glass-fold__head { scale:.9; transition:opacity .15s var(--fold-out),scale .15s var(--fold-out),visibility 0s var(--fold-out) .15s; }
  .glass-fold--lit .glass-fold__piece:not([data-open]) .glass-fold__detail { transition:visibility .45s var(--fold-standard); }
  .glass-fold--lit .glass-fold__content { translate:0 16px; transition:opacity .15s var(--fold-out),translate .15s var(--fold-out); }
  .glass-fold--lit [data-open] .glass-fold__content { translate:0 0; transition-duration:.4s; transition-delay:.15s; }
  .glass-fold--lit :is(.glass-fold__step,.glass-fold__close) { scale:.9; transition:opacity .15s var(--fold-out),scale .15s var(--fold-out); }
  .glass-fold--lit :is(.glass-fold__shown > .glass-fold__step,.glass-fold__close.glass-fold__shown) { scale:1; transition-duration:.25s,.15s; }
  .glass-fold--lit .glass-fold__answer { transition:visibility .7s var(--fold-standard); }
  .glass-fold--lit .glass-fold__body { transition:opacity .3s cubic-bezier(.22,1,.36,1),filter .3s cubic-bezier(.22,1,.36,1); }
  .glass-fold--lit .glass-fold__tile:not([data-open]) .glass-fold__body { filter:blur(2px); }
  .glass-fold--lit .glass-fold__arrow { transition:transform .2s var(--fold-standard); }
}
/* #endif */
</style>
